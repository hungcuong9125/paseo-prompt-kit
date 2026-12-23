import type { PluginServerContext } from "@getpaseo/plugin/server";
import { rewriteCancelRpc, rewriteStartRpc, rewriteWatch, type RewriteOutcome } from "../../shared/rpc.js";
import { TIMEOUT_MS, effectiveTimeoutMs } from "../../shared/settings.js";
import { tryStoredSettings, type StoredSettings } from "../stored-settings.js";
import { createRewriteJobs } from "./jobs.js";
import type { ActionRunner } from "./run-action.js";

const JOB_LOST: RewriteOutcome = {
  status: "error",
  error: { code: "job_lost", message: "Paseo restarted before the rewrite was done. Your text is unchanged; try again." },
};

/** Serves start, cancel and watch over one set of rewrite jobs. Returns its cleanup. */
export function serveRewriteJobs(
  server: PluginServerContext,
  settings: StoredSettings,
  runAction: ActionRunner,
): () => void {
  const jobs = createRewriteJobs();

  server.handle(rewriteStartRpc, async ({ jobId, ...request }, { paseo }) => {
    let limitMs: number = TIMEOUT_MS.runCapMs;
    await jobs.start(jobId, async (control) => {
      const stored = await tryStoredSettings(settings, control.signal);
      if (stored.status === "unreadable") {
        return { status: "error", error: { code: "settings_unreadable", message: stored.error } };
      }
      limitMs = effectiveTimeoutMs(stored.values.timeoutMs);
      return runAction(paseo, { ...request, settings: stored.values }, control);
    });
    return { limitMs };
  });

  server.handle(rewriteCancelRpc, ({ jobId }) => ({ stopped: jobs.cancel(jobId) }));

  server.handle(rewriteWatch, async ({ jobId }, { push }) => {
    await push((await jobs.outcome(jobId)) ?? JOB_LOST);
  });

  return () => jobs.close();
}
