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
  /** Whether the kept rewrite has the person's own changes in it. */
  readonly edited: boolean;
  /** What the Composer held when it could not be written to; the rewrite still belongs in its place. */
  readonly replaces: string | null;
}

export interface RunningJob {
  readonly phase: "running";
  readonly id: string;
  readonly actionId: string;
  /** What is being rewritten. */
  readonly source: string;
  /** The Composer's text when the rewrite started; it tells later whether the person went on typing. */
  readonly snapshot: string;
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
  readonly error: RewriteError;
  readonly limitMs: number | null;
  readonly prev: ReadyJob | null;
}

export type Job = RunningJob | StoppingJob | FailedJob | ReadyJob;

/** `text` is the Composer now. */
export function begin(
  previous: Job | null,
  start: Pick<RunningJob, "id" | "actionId" | "startedAt"> & { text: string },
): RunningJob {
  const { text, ...run } = start;
  const ready = asItStands(beforeIt(previous), text);
  return {
    phase: "running",
    ...run,
    source: ready === null ? text : sourceFor(ready, text),
    snapshot: text,
    limitMs: null,
    prev: ready === null ? null : holding(ready, text),
  };
}

/** The person's own latest words: the original only while nothing was written since its rewrite. */
function sourceFor(ready: ReadyJob, text: string): string {
  const untouched = ready.placed === "rewrite" && !changedSince(ready, text);
  return untouched || text.trim() === "" ? ready.original : text;
}

/** Whether the rewrite in the Composer is no longer the one the model gave: the person wrote in it. */
export function changedSince(job: ReadyJob, text: string): boolean {
  return job.placed === "rewrite" && text.trim() !== "" && (job.edited || text.trim() !== job.rewrite.trim());
}

/** The job with the Composer's text as the version that is in there, the person's changes included. */
function holding(job: ReadyJob, text: string): ReadyJob {
  if (job.placed === "none" || text.trim() === "") return job;
  return { ...job, [job.placed]: text, edited: job.edited || changedSince(job, text) };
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
  const { actionId, snapshot, limitMs, prev } = job;
  return { phase: "failed", actionId, snapshot, error, limitMs, prev };
}

/** `text` is the Composer now, null when it can't be reached. Only untouched text is replaced. */
export function finish(job: RunningJob, rewrite: string, text: string | null): ReadyJob {
  const { actionId, source: original, snapshot } = job;
  const done = { phase: "ready", actionId, original, rewrite, edited: false, replaces: null } as const;
  if (text === snapshot || text === rewrite) return { ...done, placed: "rewrite", why: null };
  return text === null || text === "" ? outOfReach(done, snapshot) : { ...done, placed: "none", why: "typed" };
}

/** A finished rewrite whose Composer can't be written to now. */
export function outOfReach(job: Omit<ReadyJob, "placed" | "why">, replaces: string): ReadyJob {
  return { ...job, placed: "none", why: "away", replaces };
}

/** Whether the rewrite can go in unasked: it came while it could not, and nothing changed since. */
export function stillFits(job: Job | null, text: string | null): boolean {
  return job?.phase === "ready" && job.why === "away" && job.replaces === text;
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
  const placed = job.placed === "none" ? "original" : job.placed;
  const asKept = placed === version || stillFits(job, text);
  return { ...(asKept ? job : holding({ ...job, placed }, text)), placed: version, why: null, replaces: null };
}

/** The Composer was sent or emptied: a finished rewrite stays within reach, anything else is over. */
export function emptied(job: Job): ReadyJob | null {
  const ready = beforeIt(job);
  return ready === null ? null : { ...ready, placed: "none", why: "cleared", replaces: null };
}

/** A version's text now: the Composer's own while that version is in it. */
export function versionText(job: ReadyJob, version: Version, text: string | null): string {
  return job.placed === version && text !== null ? text : job[version];
}

/** Whether `text` is one this job started from or produced. */
export function belongsTo(job: Job, text: string): boolean {
  const ready = beforeIt(job);
  if (ready !== null && [ready.original, ready.rewrite, ready.replaces].includes(text)) return true;
  if (job.phase === "running") return text === job.snapshot || text === job.source;
  return job.phase === "failed" && text === job.snapshot;
}
