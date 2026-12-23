import type { PluginNotifications } from "@getpaseo/plugin/server";
import type { RewriteOutcome } from "../shared/rpc.js";
import { pluginLog } from "./log.js";

/** An app that is open picks its rewrite up well within this. */
const PICK_UP_MS = 4_000;

export interface EndedRewrite {
  readonly jobId: string;
  readonly agentId: string | null;
  /** The agent's own title, for the notice; never prompt text. */
  readonly title: string | null;
  readonly status: RewriteOutcome["status"];
}

/** Tells a person who is not looking that their rewrite has ended. */
export interface AwayNotices {
  ended(rewrite: EndedRewrite): void;
  /** An app has the outcome; `away` when nobody was looking at that app. */
  received(jobId: string, away: boolean): void;
  /** Nobody waits for this one any more. */
  drop(jobId: string): void;
  close(): void;
}

export function createAwayNotices(notifications: PluginNotifications): AwayNotices {
  const waiting = new Map<string, { timer: ReturnType<typeof setTimeout>; notify(): void }>();

  function drop(jobId: string): void {
    clearTimeout(waiting.get(jobId)?.timer);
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
      waiting.set(jobId, { timer: setTimeout(notify, PICK_UP_MS), notify });
    },
    received(jobId, away) {
      if (away) waiting.get(jobId)?.notify();
      else drop(jobId);
    },
    drop,
    close() {
      for (const jobId of [...waiting.keys()]) drop(jobId);
    },
  };
}
