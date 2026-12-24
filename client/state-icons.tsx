import { useMemo } from "react";
import { ActivityIndicator, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginIconProps, PluginTheme } from "@getpaseo/plugin";

/** React Native's small spinner is 20 px on iOS and takes no size there. */
const SPINNER_PX = 20;

/** Paseo draws a control's icon in its muted colour; these keep the colour the state calls for. */
export function useStateIcons({ colors: { accent, statusSuccess, statusWarning, surface1 } }: PluginTheme) {
  return useMemo(
    () => ({
      // A filled disc, since a thin spinner this small hardly shows its colour. Not in the accent: that is
      // under 3:1 on Paseo's default dark, and plain text colour in a custom theme without one.
      Busy: ({ size }: PluginIconProps) => (
        <View
          style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: statusSuccess }}
        >
          <ActivityIndicator size="small" color={surface1} style={{ transform: [{ scale: (size * 0.7) / SPINNER_PX }] }} />
        </View>
      ),
      Warning: ({ size }: PluginIconProps) => <Icon name="TriangleAlert" size={size} color={statusWarning} />,
      Dot: ({ size }: PluginIconProps) => (
        <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: size / 2, height: size / 2, borderRadius: size / 4, backgroundColor: accent }} />
        </View>
      ),
    }),
    [accent, statusSuccess, statusWarning, surface1],
  );
}
