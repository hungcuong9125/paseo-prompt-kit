import { useMemo } from "react";
import { ActivityIndicator, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginIconProps, PluginTheme } from "@getpaseo/plugin";

/** React Native's small spinner is 20 px on iOS and takes no size there. */
const SPINNER_PX = 20;

/** The icons of a control's states; Paseo hands them its muted colour, which a warning and a dot do not take. */
export function useStateIcons({ colors: { accent, statusWarning } }: PluginTheme) {
  return useMemo(
    () => ({
      Busy: ({ size, color }: PluginIconProps) => (
        <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="small" color={color} style={{ transform: [{ scale: size / SPINNER_PX }] }} />
        </View>
      ),
      Warning: ({ size }: PluginIconProps) => <Icon name="TriangleAlert" size={size} color={statusWarning} />,
      Dot: ({ size }: PluginIconProps) => (
        <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: size / 2, height: size / 2, borderRadius: size / 4, backgroundColor: accent }} />
        </View>
      ),
    }),
    [accent, statusWarning],
  );
}
