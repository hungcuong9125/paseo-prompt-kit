import type { RewriteOutcome } from "../../shared/rpc.js";
import { rewriteCancelled } from "./deadline.js";
import type { RewriteControl } from "./engine.js";

/** How long an outcome waits for a phone that was away. */
const KEEP_MS = 60 * 60 * 1_000;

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
  const expiries = new Set<ReturnType<typeof setTimeout>>();
  let closed = false;

  function expire(jobId: string): void {
    if (closed) return;
    const timer = setTimeout(() => {
      expiries.delete(timer);
      jobs.delete(jobId);
    }, KEEP_MS);
    (timer as unknown as { unref?: () => void }).unref?.();
    expiries.add(timer);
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
        if (job.ended === "no") job.ended = "itself";
        expire(jobId);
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
          expire(jobId);
        }
        return true;
      }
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
      for (const timer of expiries) clearTimeout(timer);
      jobs.clear();
      expiries.clear();
    },
  };
}
