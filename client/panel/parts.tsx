import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

export interface PartProps {
  readonly theme: PluginTheme;
}

export const EDGE = 16;

export function Heading({ theme, children }: PartProps & { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={{ color: theme.colors.foreground, fontSize: 20, lineHeight: 25, fontWeight: "600" }}>
      {children}
    </Text>
  );
}

export function Muted({ theme, children }: PartProps & { children: ReactNode }) {
  return <Text style={{ color: theme.colors.foregroundMuted, fontSize: 14, lineHeight: 20 }}>{children}</Text>;
}

/** A quiet box for what the person should know but need not act on. */
export function Note({ theme, children }: PartProps & { children: ReactNode }) {
  return (
    <View style={{ marginHorizontal: EDGE, padding: 12, borderRadius: 12, backgroundColor: theme.colors.surface2 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

/** One thumb-sized button; the main one of a pair takes the accent colour. */
export function BigButton({
  theme,
  label,
  icon,
  main = false,
  onPress,
}: PartProps & { label: string; icon?: string; main?: boolean; onPress(): void }) {
  const { accent, accentForeground, foreground, surface2, border } = theme.colors;
  const color = main ? accentForeground : foreground;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 52,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: main ? accent : border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: main ? accent : surface2,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {icon === undefined ? null : <Icon name={icon} size={16} color={color} />}
      <Text style={{ color, fontSize: 15, lineHeight: 18, fontWeight: "500", textAlign: "center", flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A view as tall as it needs; on a small phone what is above its footer scrolls, so no button is cut off. */
export function WithFooter({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <View style={{ flexShrink: 1, minHeight: 0 }}>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>{children}</ScrollView>
      <Footer>{footer}</Footer>
    </View>
  );
}

/** Stays under the thumb while what is above it scrolls. */
export function Footer({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: EDGE, paddingVertical: 12 }}>{children}</View>;
}
