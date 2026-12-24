import type { PluginNewWorkspaceItemProps } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import type { PromptKitClient } from "../prompt-kit-client.js";
import { useStateIcons } from "../state-icons.js";

/**
 * Says on a phone's New workspace screen that a rewrite runs, while the sheet with its control is closed.
 * Paseo gives this item no Composer, so it stands for any prompt of that screen.
 */
export function createNewWorkspaceRunning({ rewrites, seats }: PromptKitClient) {
  return function NewWorkspaceRunning({ theme, layout }: PluginNewWorkspaceItemProps) {
    const running = useSyncExternalStore(rewrites.subscribe, () => seats.running("new-workspace"));
    const { Busy } = useStateIcons(theme);
    const { foreground, foregroundMuted } = theme.colors;
    if (!layout.compact || !running) return null;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 4 }}>
        <Busy size={16} color={foregroundMuted} />
        <Text style={{ color: foreground, fontSize: 15, lineHeight: 21 }}>Rewriting…</Text>
      </View>
    );
  };
}
