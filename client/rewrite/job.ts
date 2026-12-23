import type { RewriteError } from "../../shared/rpc.js";

export type Version = "original" | "rewrite";

export interface ReadyJob {
  readonly phase: "ready";
  readonly actionId: string;
  readonly original: string;
  readonly rewrite: string;
  /** Which version the Composer holds; none when PromptKit left the person's text alone. */
  readonly placed: Version | "none";
}

export interface RunningJob {
  readonly phase: "running";
  readonly id: string;
  readonly actionId: string;
  /** The Composer's text when the rewrite started. */
  readonly source: string;
  readonly startedAt: number;
  /** Null until the daemon has answered. */
  readonly limitMs: number | null;
  /** The finished rewrite this one replaces, given back when this one comes to nothing. */
  readonly prev: ReadyJob | null;
}

/** The person said stop; the daemon has not confirmed it. Its outcome no longer matters. */
export interface StoppingJob {
  readonly phase: "stopping";
  readonly id: string;
  readonly prev: ReadyJob | null;
}

export interface FailedJob {
  readonly phase: "failed";
  readonly actionId: string;
  readonly error: RewriteError;
  readonly prev: ReadyJob | null;
}

export type Job = RunningJob | StoppingJob | FailedJob | ReadyJob;

export function begin(
  previous: Job | null,
  start: Pick<RunningJob, "id" | "actionId" | "source" | "startedAt">,
): RunningJob {
  return { phase: "running", ...start, limitMs: null, prev: beforeIt(previous) };
}

/** What is left when a run is stopped, or a failure is dismissed. */
export function beforeIt(job: Job | null): ReadyJob | null {
  if (job === null) return null;
  return job.phase === "ready" ? job : job.prev;
}

export function stop(job: RunningJob): StoppingJob {
  return { phase: "stopping", id: job.id, prev: job.prev };
}

export function fail(job: RunningJob, error: RewriteError): FailedJob {
  return { phase: "failed", actionId: job.actionId, error, prev: job.prev };
}

/** `text` is the Composer now, null when there is none to write to. Only untouched text is replaced. */
export function finish(job: RunningJob, rewrite: string, text: string | null): ReadyJob {
  return {
    phase: "ready",
    actionId: job.actionId,
    original: job.source,
    rewrite,
    placed: text === job.source ? "rewrite" : "none",
  };
}

/** Puts a version into the Composer; what it replaces is kept, the person's edits included. */
export function put(job: ReadyJob, version: Version, text: string): ReadyJob {
  const replaced = job.placed === "none" ? "original" : job.placed;
  const kept = replaced === version || text.trim() === "" ? job : { ...job, [replaced]: text };
  return { ...kept, placed: version };
}
