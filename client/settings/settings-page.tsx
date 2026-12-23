import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { View } from "react-native";
import type { Memory } from "../rewrite/memory.js";
import { KeptPromptsSection } from "./sections/kept-prompts-section.js";
import { PromptKitSettingsScreen } from "./settings-screen.js";
import { SPACE } from "./ui/tokens.js";

/** The host's settings, then what this device alone keeps. */
export function createSettingsPage(memory: Memory) {
  return function SettingsPage(props: PluginSurfaceProps) {
    return (
      <View style={{ gap: SPACE.lg }}>
        <PromptKitSettingsScreen {...props} />
        <KeptPromptsSection memory={memory} hostId={props.host.id} />
      </View>
    );
  };
}
