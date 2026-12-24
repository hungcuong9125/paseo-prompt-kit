import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Text, View, type ViewStyle } from "react-native";
import { PLUGIN_ICON } from "../icon.js";
import { RunningGround } from "./running-ground.js";
import type { RunningLook } from "./running-look.js";

export interface RunningFaceProps {
  theme: PluginTheme;
  look: RunningLook;
  /** Without one it is a round button's face: the star alone. */
  label?: string;
}

/** Paseo's pill, `components/ui/pill.tsx`. */
const PILL = { minHeight: 32, paddingHorizontal: 12, paddingVertical: 4, gap: 8 } as const;

/** Paseo's pill or round button as it looks while a rewrite runs. */
export function RunningFace({ theme, look, label, style }: RunningFaceProps & { style?: ViewStyle }) {
  return (
    <View
      style={{
        ...(label === undefined ? { justifyContent: "center" } : PILL),
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderRadius: 16,
        borderColor: look.border,
        backgroundColor: theme.colors.surface1,
        ...style,
      }}
    >
      <RunningGround look={look} radius={15} />
      <View style={{ width: 16, height: 16, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>
        <Icon name={PLUGIN_ICON} size={label === undefined ? 16 : 14} color={look.ink} />
      </View>
      {label === undefined ? null : (
        <Text numberOfLines={1} style={{ flexShrink: 1, color: look.ink, fontSize: theme.fontSize?.sm ?? 12 }}>
          {label}
        </Text>
      )}
    </View>
  );
}
