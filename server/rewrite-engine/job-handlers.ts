import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  rewriteCancelRpc,
  rewriteReceivedRpc,
  rewriteStartRpc,
  rewriteWatch,
  type RewriteOutcome,
} from "../../shared/rpc.js";
import { TIMEOUT_MS, effectiveTimeoutMs } from "../../shared/settings.js";
import { createAwayNotices } from "../away-notices.js";
import type { PaseoApi } from "../paseo-types.js";
import { tryStoredSettings, type StoredSettings } from "../stored-settings.js";
import { createRewriteJobs } from "./jobs.js";
import type { ActionRunner } from "./run-action.js";

const JOB_LOST: RewriteOutcome = {
  status: "error",
  error: { code: "job_lost", message: "Paseo no longer has this rewrite. Your text is unchanged; try again." },
};

async function agentTitle(paseo: PaseoApi, agentId: string | null): Promise<string | null> {
  if (agentId === null) return null;
  try {
    return (await paseo.agents.ref(agentId).refresh())?.agent.title ?? null;
  } catch {
    return null;
  }
}

/** Serves start, watch, received and cancel over one set of rewrite jobs. Returns its cleanup. */
export function serveRewriteJobs(
  server: PluginServerContext,
  settings: StoredSettings,
  runAction: ActionRunner,
): () => void {
  const jobs = createRewriteJobs();
  const notices = createAwayNotices(server.notifications);

  server.handle(rewriteStartRpc, async ({ jobId, ...request }, { paseo }) => {
    let limitMs: number = TIMEOUT_MS.runCapMs;
    await jobs.start(jobId, async (control) => {
      const title = agentTitle(paseo, request.agentId);
      const stored = await tryStoredSettings(settings, control.signal);
      let outcome: RewriteOutcome;
      if (stored.status === "unreadable") {
        outcome = { status: "error", error: { code: "settings_unreadable", message: stored.error } };
      } else {
        limitMs = effectiveTimeoutMs(stored.values.timeoutMs);
        outcome = await runAction(paseo, { ...request, settings: stored.values }, control);
      }
      if (!control.signal.aborted) {
        const { agentId } = request;
        notices.ended({ jobId, agentId, title: await Promise.race([title, null]), status: outcome.status });
      }
      return outcome;
    });
    return { limitMs };
  });

  server.handle(rewriteCancelRpc, ({ jobId }) => {
    notices.drop(jobId);
    return { stopped: jobs.cancel(jobId) };
  });

  server.handle(rewriteReceivedRpc, ({ jobId, away }) => {
    notices.received(jobId, away);
    return {};
  });

  server.handle(rewriteWatch, async ({ jobId }, { push }) => {
    await push((await jobs.outcome(jobId)) ?? JOB_LOST);
  });

  return () => {
    notices.close();
    jobs.close();
  };
}
