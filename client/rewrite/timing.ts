import { useEffect, useState } from "react";
import type { FailedJob, RunningJob } from "./job.js";

/** Counting and Stop appear only after this: a rewrite that takes a second would make them flash. */
const CALM_MS = 2_000;
/** Past the daemon's own limit by this much, the answer is late because Paseo can't be reached. */
const LATE_MS = 3_000;
/** Past the usual wait by this much, the person is told that it is slower than usual. */
const SLOWER_MS = 3_000;

export function seconds(ms: number): number {
  return Math.max(0, Math.floor(ms / 1_000));
}

export function failureTitle({ error, limitMs }: FailedJob): string {
  if (error.code !== "timeout") return "The rewrite didn't work";
  return limitMs === null ? "No answer in time" : `No answer after ${seconds(limitMs)} seconds`;
}

/** For someone who sees no panel: that nothing was lost, and why there is no rewrite. */
export function failureToast(job: FailedJob): string {
  if (job.error.code === "timeout") return `${failureTitle(job)}. Your text is unchanged.`;
  return `Your text is unchanged. ${job.error.message}`;
}

export interface Wait {
  readonly waitedMs: number;
  /** Too soon to show numbers. */
  readonly calm: boolean;
  readonly slow: boolean;
  /** The daemon must have ended it by now, so only the connection can be missing. */
  readonly unreachable: boolean;
}

/** How a running rewrite's wait looks now, kept current while it runs. */
export function useWait(job: RunningJob | null, usualMs: number | null): Wait | null {
  const [, tick] = useState(0);
  const startedAt = job?.startedAt ?? null;
  useEffect(() => {
    if (startedAt === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        tick((count) => count + 1);
        next();
      }, 1_000 - ((Date.now() - startedAt) % 1_000));
    };
    next();
    return () => clearTimeout(timer);
  }, [startedAt]);
  if (job === null) return null;
  const waitedMs = Date.now() - job.startedAt;
  return {
    waitedMs,
    calm: waitedMs < CALM_MS,
    slow: usualMs !== null && waitedMs > usualMs + SLOWER_MS,
    unreachable: job.limitMs !== null && waitedMs > job.limitMs + LATE_MS,
  };
}
