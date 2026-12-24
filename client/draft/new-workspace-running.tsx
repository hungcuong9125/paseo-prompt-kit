import type { PluginNewWorkspaceItemProps } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import type { PromptKitClient } from "../prompt-kit-client.js";
import { RunningFace } from "../running/running-face.js";
import { useRunningLook } from "../running/running-look.js";
import { useStateIcons } from "../state-icons.js";

const SAYS = "Rewriting…";

/**
 * Says on a phone's New workspace screen that a rewrite runs, while the sheet with its control is closed.
 * Paseo gives this item no Composer, so it stands for any prompt of that screen.
 */
export function createNewWorkspaceRunning(client: PromptKitClient) {
  const { rewrites, seats } = client;
  return function NewWorkspaceRunning({ theme, layout }: PluginNewWorkspaceItemProps) {
    const running = useSyncExternalStore(rewrites.subscribe, () => seats.running("new-workspace"));
    const look = useRunningLook(client, theme);
    const { Busy } = useStateIcons(theme);
    const { foreground, foregroundMuted } = theme.colors;
    if (!layout.compact || !running) return null;
    if (look !== null) return <RunningFace theme={theme} look={look} label={SAYS} style={{ alignSelf: "flex-start" }} />;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 4 }}>
        <Busy size={16} color={foregroundMuted} />
        <Text style={{ color: foreground, fontSize: 15, lineHeight: 21 }}>{SAYS}</Text>
      </View>
    );
  };
}
