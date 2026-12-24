import type { PluginClientContext } from "@getpaseo/plugin/client";
import { enabledActionsWatch, type ActionChoice } from "../../shared/rpc.js";

const ASK_AGAIN_MS = 5_000;

export type Choices =
  | {
      readonly status: "ready";
      readonly actions: readonly ActionChoice[];
      readonly needsModel: boolean;
      readonly runningEffect: boolean;
    }
  /** Nothing has been read yet; `reason` says why. */
  | { readonly status: "unknown"; readonly reason: string };

/** The choices made in Settings, as last read. A failed read never takes known ones away. */
export interface ChoicesSource {
  get(): Choices;
  subscribe(listener: () => void): () => void;
  close(): void;
}

export function watchChoices(client: Pick<PluginClientContext, "subscribe">): ChoicesSource {
  let choices: Choices = {
    status: "unknown",
    reason: "PromptKit is still reading its settings. Try again in a moment.",
  };
  let closed = false;
  let release: () => void = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function set(next: Choices): void {
    if (next.status === "unknown" && choices.status === "ready") return;
    choices = next;
    for (const listener of [...listeners]) listener();
  }

  function ask(): void {
    let asking = true;
    const askAgain = (error?: Error) => {
      if (closed || !asking) return;
      asking = false;
      if (error) set({ status: "unknown", reason: `PromptKit can't reach its settings: ${error.message}` });
      timer = setTimeout(ask, ASK_AGAIN_MS);
    };
    const handle = client.subscribe(
      enabledActionsWatch,
      {},
      (event) => {
        if (closed) return;
        set(event.status === "ready" ? event : { status: "unknown", reason: event.error });
      },
      { onClosed: ({ error }) => askAgain(error) },
    );
    release = handle;
    handle.ready.catch(askAgain);
  }

  ask();
  return {
    get: () => choices,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      closed = true;
      clearTimeout(timer);
      release();
      listeners.clear();
    },
  };
}
