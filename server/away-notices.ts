import type { PluginNotifications } from "@getpaseo/plugin/server";
import type { RewriteOutcome } from "../shared/rpc.js";
import { pluginLog } from "./log.js";

/** An app that someone is looking at has shown the rewrite well within this. */
const SEEN_WITHIN_MS = 4_000;

export interface EndedRewrite {
  readonly jobId: string;
  readonly agentId: string | null;
  /** The agent's own title, for the notice; Paseo may have taken it from the first message. */
  readonly title: string | null;
  readonly status: RewriteOutcome["status"];
}

/** Tells a person who is not looking that their rewrite has ended. */
export interface AwayNotices {
  ended(rewrite: EndedRewrite): void;
  /** Someone has seen it end in some app, or nobody waits for it any more. */
  drop(jobId: string): void;
  close(): void;
}

export function createAwayNotices(notifications: PluginNotifications): AwayNotices {
  const waiting = new Map<string, ReturnType<typeof setTimeout>>();

  function drop(jobId: string): void {
    clearTimeout(waiting.get(jobId));
    waiting.delete(jobId);
  }

  return {
    ended({ jobId, agentId, title, status }) {
      const notify = () => {
        drop(jobId);
        void notifications
          .send({
            title: title ?? "PromptKit",
            body: status === "ok" ? "Your rewrite is ready." : "The rewrite didn't finish. Tap to try again.",
            key: jobId,
            ...(agentId === null ? {} : { open: { type: "agent", agentId } }),
          })
          .catch((error: unknown) => {
            pluginLog.error({ reason: error instanceof Error ? error.name : "unknown" }, "rewrite notice failed");
          });
      };
      drop(jobId);
      waiting.set(jobId, setTimeout(notify, SEEN_WITHIN_MS));
    },
    drop,
    close() {
      for (const jobId of [...waiting.keys()]) drop(jobId);
    },
  };
}
