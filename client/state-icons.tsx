import { ActivityIndicator, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginIconProps } from "@getpaseo/plugin";

/** React Native's small spinner is 20 px on iOS and takes no size there. */
const SPINNER_PX = 20;

/** Paseo draws a control's icon in its muted colour; these keep the colour the state calls for. */
export function stateIcons(colors: { accent: string; warning: string }) {
  return {
    Busy: ({ size, color }: PluginIconProps) => (
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="small" color={color} style={{ transform: [{ scale: size / SPINNER_PX }] }} />
      </View>
    ),
    Warning: ({ size }: PluginIconProps) => <Icon name="TriangleAlert" size={size} color={colors.warning} />,
    Dot: ({ size }: PluginIconProps) => (
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <View
          style={{ width: size / 2, height: size / 2, borderRadius: size / 4, backgroundColor: colors.accent }}
        />
      </View>
    ),
  };
}
