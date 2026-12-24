import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import {
  MAX_PROMPT_CHARS,
  rewriteSeenRpc,
  rewriteStartRpc,
  type DraftModel,
  type RewriteOutcome,
} from "../../shared/rpc.js";
import { TIMEOUT_MS } from "../../shared/settings.js";
import {
  asItStands,
  beforeIt,
  begin,
  emptied,
  fail,
  finish,
  outOfReach,
  put,
  stop,
  type FailedJob,
  type Job,
  type ReadyJob,
  type RunningJob,
  type Version,
} from "./job.js";
import { stopJob, type Stopped } from "./stop-job.js";
import { watchOutcome } from "./watch-outcome.js";

/** How long to keep asking about a job whose start call failed: the daemon may have it anyway. */
const UNSURE_MS = 20_000;
/** Past a job's limit by this much, the daemon has ended it, whether or not it could be told to. */
const SURELY_OVER_MS = 5_000;
/** Seats whose job is kept; the ones untouched longest go first. */
export const MAX_SEATS = 20;

type Host = Pick<PluginClientContext, "rpc" | "subscribe" | "composers">;
type SeatComposer = Pick<PluginComposer, "prompt" | "setPrompt">;

/** One Composer. A running agent's is known by its agent; one without an agent, by `draftSeatId`. */
export interface Seat {
  readonly id: string;
  readonly agentId: string | null;
  readonly workspaceId: string | null;
  /** What the new agent is set to run with, while there is none. */
  readonly draftModel?: DraftModel | undefined;
}

export interface RewritesOptions {
  /** Tells the person how it ended; false when nobody in front of this app could be told. */
  tell(seatId: string, job: ReadyJob | FailedJob): boolean;
  /** A rewrite was done after `waitedMs`. */
  onRewritten(waitedMs: number): void;
}

/** Every rewrite on this client, by seat. It belongs to the plugin, so no screen can take it away. */
export interface Rewrites {
  get(seatId: string): Job | null;
  entries(): readonly (readonly [seatId: string, job: Job])[];
  subscribe(listener: (seatId: string) => void): () => void;
  /**
   * Rewrites the Composer's text, or the original once more while its rewrite is there untouched.
   * Throws, with a message for the person, when there is nothing to rewrite here.
   */
  start(seat: Seat, actionId: string): void;
  /** `onStopped` runs once that is certain. */
  stop(seatId: string, onStopped: (stopped: Stopped) => void): void;
  /** Puts a failure away. */
  dismiss(seatId: string): void;
  /** Deletes a finished rewrite and its original, here and on the device. The Composer keeps its text. */
  remove(seatId: string): void;
  put(seatId: string, version: Version): void;
  /** The Composer was sent or emptied. */
  cleared(seatId: string): void;
  /** Lets go of every finished rewrite, also of those that running ones would give back. */
  forget(): void;
  /** Lends the Composer of a seat without an agent, which nothing else can reach, until released. */
  attach(seatId: string, composer: SeatComposer): () => void;
  attached(seatId: string): SeatComposer | null;
  /** Takes back what an earlier run of the app kept, except where this one has begun its own. */
  restore(saved: Readonly<Record<string, Job>>): void;
  close(): void;
}

function newJobId(): string {
  const random = () => Math.random().toString(36).slice(2, 12);
  return `${Date.now().toString(36)}-${random()}${random()}`;
}

export function createRewrites(client: Host, { tell, onRewritten }: RewritesOptions): Rewrites {
  /** Least recently changed first. */
  const jobs = new Map<string, Job>();
  const touched = new Set<string>();
  const lent = new Map<string, readonly { composer: SeatComposer }[]>();
  const listeners = new Set<(seatId: string) => void>();
  /** Per running job id: stops following it. */
  const follows = new Map<string, () => void>();
  /** Per job id being stopped, whether or not a Composer still shows it: gives up telling the daemon. */
  const stops = new Map<string, () => void>();

  function set(seatId: string, job: Job | null): void {
    jobs.delete(seatId);
    if (job !== null) jobs.set(seatId, job);
    for (const [oldest, { phase }] of [...jobs]) {
      if (jobs.size <= MAX_SEATS) break;
      if (phase === "ready" || phase === "failed") jobs.delete(oldest);
    }
    for (const listener of [...listeners]) listener(seatId);
  }

  function change(seatId: string, job: Job | null): void {
    touched.add(seatId);
    set(seatId, job);
  }

  function running(seatId: string, id: string): RunningJob | null {
    const job = jobs.get(seatId);
    return job?.phase === "running" && job.id === id ? job : null;
  }

  function attached(seatId: string): SeatComposer | null {
    return lent.get(seatId)?.at(-1)?.composer ?? null;
  }

  function composerOf(seatId: string): SeatComposer | null {
    return attached(seatId) ?? client.composers({ agentId: seatId })[0] ?? null;
  }

  /** Puts a rewrite into its Composer where that is possible and overwrites nothing. */
  function land(seatId: string, job: RunningJob, rewrite: string): ReadyJob {
    const composer = composerOf(seatId);
    const done = finish(job, rewrite, composer?.prompt ?? null);
    if (done.placed === "none") return done;
    try {
      composer?.setPrompt(done.rewrite);
      return done;
    } catch {
      return outOfReach(done, job.snapshot);
    }
  }

  function receive(seatId: string, id: string, outcome: RewriteOutcome): void {
    follows.delete(id);
    const job = running(seatId, id);
    if (job === null) return;
    if (outcome.status === "ok") onRewritten(outcome.durationMs);
    const ended = outcome.status === "ok" ? land(seatId, job, outcome.rewrittenPrompt) : fail(job, outcome.error);
    change(seatId, ended);
    if (tell(seatId, ended)) void client.rpc(rewriteSeenRpc, { jobId: id }).catch(() => {});
  }

  /** `starting` is the start call, null for a job an earlier run of the app started. */
  function follow(seatId: string, id: string, starting: Promise<{ limitMs: number }> | null): void {
    let stopped = false;
    let stopWatching: () => void = () => {};
    let unsure: ReturnType<typeof setTimeout> | undefined;

    const watch = () => {
      if (stopped) return;
      stopWatching = watchOutcome(client, id, (outcome) => {
        clearTimeout(unsure);
        receive(seatId, id, outcome);
      });
    };
    follows.set(id, () => {
      stopped = true;
      follows.delete(id);
      clearTimeout(unsure);
      stopWatching();
    });
    if (starting === null) return watch();
    starting.then(
      ({ limitMs }) => {
        const job = running(seatId, id);
        if (job !== null) change(seatId, { ...job, limitMs });
        watch();
      },
      (error: unknown) => {
        if (stopped) return;
        unsure = setTimeout(() => {
          stopWatching();
          const message = error instanceof Error ? error.message : String(error);
          receive(seatId, id, { status: "error", error: { code: "job_lost", message } });
        }, UNSURE_MS);
        watch();
      },
    );
  }

  function endOnDaemon(job: RunningJob, onStopped: (stopped: Stopped) => void): void {
    follows.get(job.id)?.();
    const limit = job.startedAt + (job.limitMs ?? TIMEOUT_MS.runCapMs);
    const giveUpAt = Math.max(limit, Date.now()) + SURELY_OVER_MS;
    stops.set(job.id, stopJob(client, job.id, giveUpAt, (stopped) => {
      stops.delete(job.id);
      onStopped(stopped);
    }));
  }

  return {
    get: (seatId) => jobs.get(seatId) ?? null,
    entries: () => [...jobs],
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start(seat, actionId) {
      const previous = jobs.get(seat.id) ?? null;
      if (previous?.phase === "running" || previous?.phase === "stopping") return;
      const composer = composerOf(seat.id);
      if (composer === null) throw new Error("This prompt can't be reached right now.");
      const id = newJobId();
      const job = begin(previous, { id, actionId, text: composer.prompt, startedAt: Date.now() });
      if (job.source.trim() === "") throw new Error("Write a prompt first.");
      if (job.source.length > MAX_PROMPT_CHARS) {
        throw new Error(`This prompt is too long to rewrite (over ${MAX_PROMPT_CHARS} characters).`);
      }
      const { agentId, workspaceId, draftModel } = seat;
      change(seat.id, job);
      follow(
        seat.id,
        id,
        client.rpc(rewriteStartRpc, {
          jobId: id,
          actionId,
          agentId,
          workspaceId,
          draftModel,
          originalPrompt: job.source,
        }),
      );
    },
    stop(seatId, onStopped) {
      const job = jobs.get(seatId);
      if (job?.phase !== "running") return;
      const stopping = stop(job);
      change(seatId, stopping);
      endOnDaemon(job, (stopped) => {
        if (jobs.get(seatId) !== stopping) return;
        change(seatId, stopping.prev);
        onStopped(stopped);
      });
    },
    dismiss(seatId) {
      const job = jobs.get(seatId);
      if (job?.phase === "failed") change(seatId, beforeIt(job));
    },
    remove(seatId) {
      if (jobs.get(seatId)?.phase === "ready") change(seatId, null);
    },
    put(seatId, version) {
      const job = jobs.get(seatId);
      const composer = composerOf(seatId);
      if (job?.phase !== "ready") return;
      if (composer === null) throw new Error("This prompt can't be reached right now.");
      if (asItStands(job, composer.prompt).placed === version) return;
      const next = put(job, version, composer.prompt);
      composer.setPrompt(next[version]);
      change(seatId, next);
    },
    cleared(seatId) {
      const job = jobs.get(seatId);
      if (job === undefined) return;
      if (job.phase === "running") endOnDaemon(job, () => {});
      change(seatId, emptied(job));
    },
    forget() {
      for (const [seatId, job] of [...jobs]) {
        if (job.phase === "ready" || job.phase === "failed") change(seatId, null);
        else change(seatId, { ...job, prev: null });
      }
    },
    attach(seatId, composer) {
      const loan = { composer };
      lent.set(seatId, [...(lent.get(seatId) ?? []), loan]);
      return () => {
        const left = (lent.get(seatId) ?? []).filter((other) => other !== loan);
        if (left.length === 0) lent.delete(seatId);
        else lent.set(seatId, left);
      };
    },
    attached,
    restore(saved) {
      for (const [seatId, job] of Object.entries(saved)) {
        if (touched.has(seatId) || jobs.has(seatId)) continue;
        set(seatId, job);
        if (job.phase === "running") follow(seatId, job.id, null);
      }
    },
    close() {
      // Paseo has cut this client off by now, so no cancel can leave; the daemon's limit ends the call.
      for (const unfollow of [...follows.values()]) unfollow();
      for (const giveUp of stops.values()) giveUp();
      stops.clear();
      jobs.clear();
      lent.clear();
      listeners.clear();
    },
  };
}
