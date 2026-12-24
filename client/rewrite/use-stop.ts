import { useToast } from "@getpaseo/plugin/client/ui";
import type { PromptKitClient } from "../prompt-kit-client.js";
import type { Stopped } from "./stop-job.js";

const SAID: Record<Stopped, string> = {
  stopped: "Stopped. Your text is unchanged.",
  ended: "The rewrite had already ended. Your text is unchanged.",
  unconfirmed: "Paseo couldn't be reached. The rewrite won't be used, and your text is unchanged.",
};

/** Stops a seat's rewrite and says so, unless another Composer is on screen by then. */
export function useStop({ rewrites, onScreen }: PromptKitClient, seatId: string): () => void {
  const toast = useToast();
  return () => rewrites.stop(seatId, (stopped) => {
    if (onScreen.has(seatId)) toast.show(SAID[stopped]);
  });
}
