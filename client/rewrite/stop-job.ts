import type { PluginClientContext } from "@getpaseo/plugin/client";
import { rewriteCancelRpc } from "../../shared/rpc.js";

const TELL_AGAIN_MS = 1_000;

/**
 * Tells the daemon to stop a job until it answers, across dropped connections. `onAnswer` gets
 * whether this stopped the job, or it had ended by itself. Returns a function that stops telling.
 */
export function stopJob(
  client: Pick<PluginClientContext, "rpc">,
  jobId: string,
  onAnswer: (stopped: boolean) => void,
): () => void {
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function tell(): Promise<void> {
    let answer: { stopped: boolean };
    try {
      answer = await client.rpc(rewriteCancelRpc, { jobId });
    } catch {
      if (!over) timer = setTimeout(() => void tell(), TELL_AGAIN_MS);
      return;
    }
    if (!over) onAnswer(answer.stopped);
  }

  void tell();
  return () => {
    over = true;
    clearTimeout(timer);
  };
}
