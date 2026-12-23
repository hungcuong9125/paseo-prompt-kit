import type { RewriteOutcome } from "../../shared/rpc.js";
import { rewriteCancelled } from "./deadline.js";
import type { RewriteControl } from "./engine.js";

/** How long an outcome waits for a phone that was away. */
const KEEP_MS = 60 * 60 * 1_000;
/** How long a cancelled id is remembered: longer than any start call can still be on its way. */
const KEEP_CANCELLED_MS = 60 * 1_000;
/** Ended jobs kept at once; the oldest go first. */
export const MAX_ENDED = 50;

export interface RewriteJobs {
  /** Runs `run` under `jobId`, once. Resolves when its target is settled or it has ended. */
  start(jobId: string, run: (control: Required<RewriteControl>) => Promise<RewriteOutcome>): Promise<void>;
  /**
   * Leaves nothing running under `jobId`, now or for a start still on its way, and drops any
   * outcome. False when the job had already ended by itself.
   */
  cancel(jobId: string): boolean;
  /** Null for an id this daemon does not hold. */
  outcome(jobId: string): Promise<RewriteOutcome> | null;
  close(): void;
}

interface Job {
  controller: AbortController;
  settled: Promise<void>;
  outcome: Promise<RewriteOutcome>;
  ended: "no" | "itself" | "cancelled";
}

/** The rewrites this daemon process is running or has finished, in memory only. */
export function createRewriteJobs(): RewriteJobs {
  const jobs = new Map<string, Job>();
  /** One per ended job, oldest first. */
  const expiries = new Map<string, ReturnType<typeof setTimeout>>();
  let closed = false;

  function forget(jobId: string): void {
    clearTimeout(expiries.get(jobId));
    expiries.delete(jobId);
    jobs.delete(jobId);
  }

  function expire(jobId: string, afterMs: number): void {
    if (closed) return;
    clearTimeout(expiries.get(jobId));
    expiries.delete(jobId);
    const timer = setTimeout(() => forget(jobId), afterMs);
    (timer as unknown as { unref?: () => void }).unref?.();
    expiries.set(jobId, timer);
    for (const oldest of expiries.keys()) {
      if (expiries.size <= MAX_ENDED) break;
      forget(oldest);
    }
  }

  return {
    start(jobId, run) {
      if (closed) return Promise.reject(new Error("PromptKit has stopped."));
      const known = jobs.get(jobId);
      if (known) return known.settled;
      const controller = new AbortController();
      let onTarget!: () => void;
      const target = new Promise<void>((resolve) => { onTarget = resolve; });
      const stopped = new Promise<RewriteOutcome>((resolve) => {
        controller.signal.addEventListener("abort", () => resolve(rewriteCancelled()), { once: true });
      });
      const ran = run({ signal: controller.signal, onTarget }).catch((): RewriteOutcome => ({
        status: "error",
        error: { code: "generation_failed", message: "The rewrite could not complete. Check the provider configuration." },
      }));
      const outcome = Promise.race([stopped, ran]);
      const settled = Promise.race([target, outcome.then(() => undefined)]);
      const job: Job = { controller, settled, outcome, ended: "no" };
      jobs.set(jobId, job);
      void outcome.then(() => {
        if (job.ended !== "no") return;
        job.ended = "itself";
        expire(jobId, KEEP_MS);
      });
      return settled;
    },
    cancel(jobId) {
      const job = jobs.get(jobId);
      if (job === undefined) {
        if (!closed) {
          jobs.set(jobId, {
            controller: new AbortController(),
            settled: Promise.resolve(),
            outcome: Promise.resolve(rewriteCancelled()),
            ended: "cancelled",
          });
          expire(jobId, KEEP_CANCELLED_MS);
        }
        return true;
      }
      if (job.ended === "cancelled") return true;
      expire(jobId, KEEP_CANCELLED_MS);
      if (job.ended === "itself") {
        job.outcome = Promise.resolve(rewriteCancelled());
        return false;
      }
      job.ended = "cancelled";
      job.controller.abort();
      return true;
    },
    outcome: (jobId) => jobs.get(jobId)?.outcome ?? null,
    close() {
      closed = true;
      for (const job of jobs.values()) job.controller.abort();
      for (const timer of expiries.values()) clearTimeout(timer);
      jobs.clear();
      expiries.clear();
    },
  };
}
