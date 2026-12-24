import type { PluginClientContext } from "@getpaseo/plugin/client";
import { rewriteWatch, type RewriteOutcome } from "../../shared/rpc.js";

const ASK_AGAIN_MS = 1_000;

/**
 * Asks the daemon for a job's outcome until it has one, across dropped connections and plugin
 * restarts. Returns a function that stops asking.
 */
export function watchOutcome(
  client: Pick<PluginClientContext, "subscribe">,
  jobId: string,
  onOutcome: (outcome: RewriteOutcome) => void,
): () => void {
  let over = false;
  let release: () => void = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;

  function ask(): void {
    let asking = true;
    const askAgain = () => {
      if (over || !asking) return;
      asking = false;
      timer = setTimeout(ask, ASK_AGAIN_MS);
    };
    const handle = client.subscribe(
      rewriteWatch,
      { jobId },
      (outcome) => {
        if (over) return;
        over = true;
        onOutcome(outcome);
      },
      { onClosed: askAgain },
    );
    release = handle;
    handle.ready.catch(askAgain);
  }

  ask();
  return () => {
    over = true;
    clearTimeout(timer);
    release();
  };
}
