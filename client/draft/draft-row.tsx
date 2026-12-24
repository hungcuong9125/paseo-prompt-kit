import type { PluginIconProps, PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { ComponentType } from "react";
import { Pressable, Text, View } from "react-native";
import { RunningGround } from "../running/running-ground.js";
import type { RunningLook } from "../running/running-look.js";

/** A card like Paseo's own in the phone's Agent settings, with a second line that says where things stand. */
export function DraftRow({
  theme,
  look,
  icon: Glyph,
  title,
  detail,
  disabled,
  onPress,
}: {
  theme: PluginTheme;
  /** While a rewrite runs. */
  look: RunningLook | null;
  icon: string | ComponentType<PluginIconProps>;
  title: string;
  detail: string;
  disabled: boolean;
  onPress(): void;
}) {
  const { colors } = theme;
  const border = look?.border ?? colors.border;
  const strong = look?.ink ?? colors.foreground;
  const muted = look?.ink ?? colors.foregroundMuted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        paddingHorizontal: 16,
        paddingVertical: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderWidth: 1,
        borderColor: border,
        borderRadius: 12,
        backgroundColor: look?.surface ?? colors.surface1,
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      {look === null ? null : <RunningGround look={look} radius={11} />}
      {typeof Glyph === "string" ? (
        <Icon name={Glyph} size={20} color={muted} />
      ) : (
        <Glyph size={20} color={muted} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: strong, fontSize: 15, lineHeight: 21 }}>{title}</Text>
        <Text style={{ color: muted, fontSize: 13, lineHeight: 18 }}>{detail}</Text>
      </View>
      <Icon name="ChevronRight" size={18} color={muted} />
    </Pressable>
  );
}
