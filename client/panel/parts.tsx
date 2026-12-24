import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

export interface PartProps {
  readonly theme: PluginTheme;
}

export interface SizedProps extends PartProps {
  /** Whether it is drawn on a phone. */
  readonly compact: boolean;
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

/** As tall as a thumb on a phone, as Paseo's own buttons elsewhere. */
export const controlHeight = (compact: boolean): number => (compact ? 44 : 32);

/** A button as wide as its label; the main one of a pair takes the accent colour. */
export function Button({
  theme,
  compact,
  label,
  icon,
  main = false,
  onPress,
}: SizedProps & { label: string; icon?: string; main?: boolean; onPress(): void }) {
  const { accent, accentForeground, foreground, surface2, border } = theme.colors;
  const color = main ? accentForeground : foreground;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexShrink: 1,
        minHeight: controlHeight(compact),
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: compact ? 10 : 8,
        borderWidth: 1,
        borderColor: main ? accent : border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: main ? accent : surface2,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {icon === undefined ? null : <Icon name={icon} size={14} color={color} />}
      <Text style={{ color, fontSize: compact ? 14 : 13, lineHeight: 18, fontWeight: "500", textAlign: "center", flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A quiet button that is only its icon, at the far end from the others so that no thumb hits it by mistake. */
export function IconButton({ theme, compact, label, icon, onPress }: SizedProps & { label: string; icon: string; onPress(): void }) {
  const side = controlHeight(compact);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: side,
        height: side,
        marginRight: "auto",
        borderRadius: compact ? 10 : 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? theme.colors.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={compact ? 18 : 16} color={theme.colors.foregroundMuted} />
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
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8, paddingHorizontal: EDGE, paddingVertical: 10 }}>
      {children}
    </View>
  );
}
