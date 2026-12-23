import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import {
  MAX_PROMPT_CHARS,
  rewriteStartRpc,
  type RewriteOutcome,
} from "../../shared/rpc.js";
import { beforeIt, begin, fail, finish, put, stop, type Job, type Version } from "./job.js";
import { stopJob } from "./stop-job.js";
import { watchOutcome } from "./watch-outcome.js";

/** How long to keep asking about a job whose start call failed: the daemon may have it anyway. */
const UNSURE_MS = 20_000;

type Host = Pick<PluginClientContext, "rpc" | "subscribe" | "composers">;

export interface ComposerSeat {
  readonly agentId: string;
  readonly workspaceId: string;
}

/** Every rewrite on this client, by agent. It belongs to the plugin, so no screen can take it away. */
export interface Rewrites {
  get(agentId: string): Job | null;
  subscribe(listener: () => void): () => void;
  /** Throws, with a message for the person, when there is nothing to rewrite here. */
  start(seat: ComposerSeat, actionId: string): void;
  /** `onStopped` runs when the daemon has confirmed it: false when the rewrite had already ended. */
  stop(agentId: string, onStopped: (stopped: boolean) => void): void;
  /** Puts a failure away. */
  dismiss(agentId: string): void;
  put(agentId: string, version: Version): void;
  /** The Composer was sent or emptied. */
  cleared(agentId: string): void;
  close(): void;
}

function newJobId(): string {
  const random = () => Math.random().toString(36).slice(2, 12);
  return `${Date.now().toString(36)}-${random()}${random()}`;
}

export function createRewrites(client: Host): Rewrites {
  const jobs = new Map<string, Job>();
  const listeners = new Set<() => void>();
  /** Per running job id: stops following it. */
  const follows = new Map<string, () => void>();
  /** Per job id being stopped, whether or not a Composer still shows it: gives up telling the daemon. */
  const stops = new Map<string, () => void>();

  function set(agentId: string, job: Job | null): void {
    if (job === null) jobs.delete(agentId);
    else jobs.set(agentId, job);
    for (const listener of [...listeners]) listener();
  }

  function running(agentId: string, id: string) {
    const job = jobs.get(agentId);
    return job?.phase === "running" && job.id === id ? job : null;
  }

  function composerOf(agentId: string): PluginComposer | null {
    return client.composers({ agentId })[0] ?? null;
  }

  function receive(agentId: string, id: string, outcome: RewriteOutcome): void {
    follows.delete(id);
    const job = running(agentId, id);
    if (job === null) return;
    if (outcome.status === "error") return set(agentId, fail(job, outcome.error));
    const composer = composerOf(agentId);
    const done = finish(job, outcome.rewrittenPrompt, composer?.prompt ?? null);
    if (done.placed === "none") return set(agentId, done);
    try {
      composer?.setPrompt(done.rewrite);
      set(agentId, done);
    } catch {
      set(agentId, { ...done, placed: "none" });
    }
  }

  function follow(agentId: string, id: string, starting: Promise<{ limitMs: number }>): void {
    let stopped = false;
    let stopWatching: () => void = () => {};
    let unsure: ReturnType<typeof setTimeout> | undefined;

    const watch = () => {
      if (stopped) return;
      stopWatching = watchOutcome(client, id, (outcome) => {
        clearTimeout(unsure);
        receive(agentId, id, outcome);
      });
    };
    follows.set(id, () => {
      stopped = true;
      follows.delete(id);
      clearTimeout(unsure);
      stopWatching();
    });
    starting.then(
      ({ limitMs }) => {
        const job = running(agentId, id);
        if (job !== null) set(agentId, { ...job, limitMs });
        watch();
      },
      (error: unknown) => {
        if (stopped) return;
        unsure = setTimeout(() => {
          stopWatching();
          const message = error instanceof Error ? error.message : String(error);
          receive(agentId, id, { status: "error", error: { code: "job_lost", message } });
        }, UNSURE_MS);
        watch();
      },
    );
  }

  function endOnDaemon(id: string, onStopped: (stopped: boolean) => void): void {
    follows.get(id)?.();
    stops.set(id, stopJob(client, id, (stopped) => {
      stops.delete(id);
      onStopped(stopped);
    }));
  }

  return {
    get: (agentId) => jobs.get(agentId) ?? null,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start({ agentId, workspaceId }, actionId) {
      const previous = jobs.get(agentId) ?? null;
      if (previous?.phase === "running" || previous?.phase === "stopping") return;
      const composer = composerOf(agentId);
      if (composer === null) throw new Error("This agent's prompt can't be reached right now.");
      const source = composer.prompt;
      if (source.trim() === "") throw new Error("Write a prompt first.");
      if (source.length > MAX_PROMPT_CHARS) {
        throw new Error(`This prompt is too long to rewrite (over ${MAX_PROMPT_CHARS} characters).`);
      }
      const id = newJobId();
      set(agentId, begin(previous, { id, actionId, source, startedAt: Date.now() }));
      follow(
        agentId,
        id,
        client.rpc(rewriteStartRpc, { jobId: id, actionId, agentId, workspaceId, originalPrompt: source }),
      );
    },
    stop(agentId, onStopped) {
      const job = jobs.get(agentId);
      if (job?.phase !== "running") return;
      const stopping = stop(job);
      set(agentId, stopping);
      endOnDaemon(job.id, (stopped) => {
        if (jobs.get(agentId) !== stopping) return;
        set(agentId, stopping.prev);
        onStopped(stopped);
      });
    },
    dismiss(agentId) {
      const job = jobs.get(agentId);
      if (job?.phase === "failed") set(agentId, beforeIt(job));
    },
    put(agentId, version) {
      const job = jobs.get(agentId);
      const composer = composerOf(agentId);
      if (job?.phase !== "ready" || job.placed === version) return;
      if (composer === null) throw new Error("This agent's prompt can't be reached right now.");
      const next = put(job, version, composer.prompt);
      composer.setPrompt(next[version]);
      set(agentId, next);
    },
    cleared(agentId) {
      const job = jobs.get(agentId);
      if (job === undefined) return;
      if (job.phase === "running") endOnDaemon(job.id, () => {});
      set(agentId, null);
    },
    close() {
      // Paseo has cut this client off by now, so no cancel can leave; the daemon's limit ends the call.
      for (const unfollow of [...follows.values()]) unfollow();
      for (const giveUp of stops.values()) giveUp();
      stops.clear();
      jobs.clear();
      listeners.clear();
    },
  };
}
