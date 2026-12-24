import type { PluginNewWorkspaceItemProps } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useSyncExternalStore } from "react";
import { enabledActions, type PromptKitClient } from "../prompt-kit-client.js";
import { useMemory } from "../rewrite/memory.js";

/** Draws nothing. Says once per phone where PromptKit is, since nothing beside that prompt can show it. */
export function createNewWorkspaceTip(client: PromptKitClient) {
  const { choices, habits, memory } = client;
  return function NewWorkspaceTip({ layout, host }: PluginNewWorkspaceItemProps) {
    const toast = useToast();
    useSyncExternalStore(choices.subscribe, choices.get);
    const loaded = useSyncExternalStore(memory.subscribe, memory.loaded);
    const tipped = useSyncExternalStore(habits.subscribe, () => habits.get().tipped);
    useMemory(memory, host.id);
    const due = layout.compact && loaded && !tipped && enabledActions(client).length > 0;
    useEffect(() => {
      if (!due) return;
      toast.show("To rewrite this prompt, tap the model button.", { durationMs: 6_000 });
      habits.tipShown();
    }, [due]);
    return null;
  };
}
