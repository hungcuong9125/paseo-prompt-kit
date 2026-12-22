import type { RewriteOutcome } from "../../shared/rpc.js";
import type { RewriteControl } from "./engine.js";

/** How long an outcome waits for a phone that was away. */
const KEEP_MS = 60 * 60 * 1_000;

export interface RewriteJobs {
  /** Runs `run` under `jobId`, once. Resolves when its target is settled or it has ended. */
  start(jobId: string, run: (control: Required<RewriteControl>) => Promise<RewriteOutcome>): Promise<void>;
  cancel(jobId: string): void;
  /** Null for an id this daemon does not hold. */
  outcome(jobId: string): Promise<RewriteOutcome> | null;
  close(): void;
}

interface Job {
  controller: AbortController;
  settled: Promise<void>;
  outcome: Promise<RewriteOutcome>;
}

/** The rewrites this daemon process is running or has finished, in memory only. */
export function createRewriteJobs(): RewriteJobs {
  const jobs = new Map<string, Job>();
  const expiries = new Set<ReturnType<typeof setTimeout>>();

  function expire(jobId: string): void {
    const timer = setTimeout(() => {
      expiries.delete(timer);
      jobs.delete(jobId);
    }, KEEP_MS);
    (timer as unknown as { unref?: () => void }).unref?.();
    expiries.add(timer);
  }

  return {
    start(jobId, run) {
      const known = jobs.get(jobId);
      if (known) return known.settled;
      const controller = new AbortController();
      let onTarget!: () => void;
      const target = new Promise<void>((resolve) => { onTarget = resolve; });
      const outcome = run({ signal: controller.signal, onTarget }).catch((): RewriteOutcome => ({
        status: "error",
        error: { code: "generation_failed", message: "The rewrite could not complete. Check the provider configuration." },
      }));
      const settled = Promise.race([target, outcome.then(() => undefined)]);
      jobs.set(jobId, { controller, settled, outcome });
      void outcome.then(() => expire(jobId));
      return settled;
    },
    cancel(jobId) {
      jobs.get(jobId)?.controller.abort();
    },
    outcome: (jobId) => jobs.get(jobId)?.outcome ?? null,
    close() {
      for (const job of jobs.values()) job.controller.abort();
      for (const timer of expiries) clearTimeout(timer);
      jobs.clear();
      expiries.clear();
    },
  };
}
