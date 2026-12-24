import type { PluginClientContext } from "@getpaseo/plugin/client";
import { rewriteCancelRpc } from "../../shared/rpc.js";

const TELL_AGAIN_MS = 1_000;

/** `unconfirmed`: Paseo never answered, and by now the time limit has ended the call. */
export type Stopped = "stopped" | "ended" | "unconfirmed";

/**
 * Tells the daemon to stop a job until it answers, across dropped connections, or until
 * `giveUpAt`, when there is nothing left to stop. Returns a function that stops telling.
 */
export function stopJob(
  client: Pick<PluginClientContext, "rpc">,
  jobId: string,
  giveUpAt: number,
  onAnswer: (answer: Stopped) => void,
): () => void {
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function end(answer: Stopped): void {
    if (over) return;
    release();
    onAnswer(answer);
  }

  function release(): void {
    over = true;
    clearTimeout(timer);
    clearTimeout(limit);
  }

  async function tell(): Promise<void> {
    try {
      const { stopped } = await client.rpc(rewriteCancelRpc, { jobId });
      end(stopped ? "stopped" : "ended");
    } catch {
      if (!over) timer = setTimeout(() => void tell(), TELL_AGAIN_MS);
    }
  }

  const limit = setTimeout(() => end("unconfirmed"), Math.max(0, giveUpAt - Date.now()));
  void tell();
  return release;
}
