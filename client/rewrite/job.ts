import type { RewriteError } from "../../shared/rpc.js";

export type Version = "original" | "rewrite";

/** Why neither version is in the Composer. */
export type Unplaced =
  /** The person went on typing. */
  | "typed"
  /** The Composer could not be written to when the rewrite came. */
  | "away"
  /** The prompt was sent or emptied. */
  | "cleared";

export interface ReadyJob {
  readonly phase: "ready";
  readonly actionId: string;
  readonly original: string;
  readonly rewrite: string;
  /** Which version the Composer holds. */
  readonly placed: Version | "none";
  readonly why: Unplaced | null;
}

export interface RunningJob {
  readonly phase: "running";
  readonly id: string;
  readonly actionId: string;
  /** What is being rewritten. */
  readonly source: string;
  /** The Composer's text when the rewrite started; it tells later whether the person went on typing. */
  readonly snapshot: string;
  /** The original once more, while its rewrite is in the Composer. */
  readonly again: boolean;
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
  readonly snapshot: string;
  readonly again: boolean;
  readonly error: RewriteError;
  readonly limitMs: number | null;
  readonly prev: ReadyJob | null;
}

export type Job = RunningJob | StoppingJob | FailedJob | ReadyJob;

/** `text` is the Composer now. */
export function begin(
  previous: Job | null,
  start: Pick<RunningJob, "id" | "actionId" | "startedAt" | "again"> & { text: string },
): RunningJob {
  const { text, again, ...run } = start;
  const ready = asItStands(beforeIt(previous), text);
  const prev = ready !== null && ready.placed !== "none" ? { ...ready, [ready.placed]: text } : ready;
  return {
    phase: "running",
    ...run,
    source: again && prev !== null ? prev.original : text,
    snapshot: text,
    again,
    limitMs: null,
    prev,
  };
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
  const { actionId, snapshot, again, limitMs, prev } = job;
  return { phase: "failed", actionId, snapshot, again, error, limitMs, prev };
}

/** `text` is the Composer now, null when it can't be reached. Only untouched text is replaced. */
export function finish(job: RunningJob, rewrite: string, text: string | null): ReadyJob {
  const done = { phase: "ready", actionId: job.actionId, original: job.source, rewrite } as const;
  if (text === job.snapshot || text === rewrite) return { ...done, placed: "rewrite", why: null };
  return { ...done, placed: "none", why: text === null || text === "" ? "away" : "typed" };
}

/** The job as the Composer shows it: Paseo or the person can put the other version back unasked. */
export function asItStands<J extends Job | null>(job: J, text: string | null): J {
  if (job?.phase !== "ready" || job.placed === "none") return job;
  const other = job.placed === "rewrite" ? "original" : "rewrite";
  return text === job[other] && text !== job[job.placed] ? { ...job, placed: other } : job;
}

/** Puts a version into the Composer; what it replaces is kept, the person's edits included. */
export function put(stored: ReadyJob, version: Version, text: string): ReadyJob {
  const job = asItStands(stored, text);
  const replaced = job.placed === "none" ? "original" : job.placed;
  const kept = replaced === version || text.trim() === "" ? job : { ...job, [replaced]: text };
  return { ...kept, placed: version, why: null };
}

/** The Composer was sent or emptied: a finished rewrite stays within reach, anything else is over. */
export function emptied(job: Job): ReadyJob | null {
  const ready = beforeIt(job);
  return ready === null ? null : { ...ready, placed: "none", why: "cleared" };
}

/** A version's text now: the Composer's own while that version is in it. */
export function versionText(job: ReadyJob, version: Version, text: string | null): string {
  return job.placed === version && text !== null ? text : job[version];
}

/** Whether `text` is one this job started from or produced. */
export function belongsTo(job: Job, text: string): boolean {
  const ready = beforeIt(job);
  if (ready !== null && (text === ready.original || text === ready.rewrite)) return true;
  if (job.phase === "running") return text === job.snapshot || text === job.source;
  return job.phase === "failed" && text === job.snapshot;
}
