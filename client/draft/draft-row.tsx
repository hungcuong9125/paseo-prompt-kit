import type { PluginIconProps, PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { ComponentType } from "react";
import { Pressable, Text, View } from "react-native";

/** A card like Paseo's own in the phone's Agent settings, with a second line that says where things stand. */
export function DraftRow({
  theme,
  icon: Glyph,
  title,
  detail,
  disabled,
  onPress,
}: {
  theme: PluginTheme;
  icon: string | ComponentType<PluginIconProps>;
  title: string;
  detail: string;
  disabled: boolean;
  onPress(): void;
}) {
  const { border, foreground, foregroundMuted, surface1 } = theme.colors;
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
        backgroundColor: surface1,
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      {typeof Glyph === "string" ? (
        <Icon name={Glyph} size={20} color={foregroundMuted} />
      ) : (
        <Glyph size={20} color={foregroundMuted} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: foreground, fontSize: 15, lineHeight: 21 }}>{title}</Text>
        <Text style={{ color: foregroundMuted, fontSize: 13, lineHeight: 18 }}>{detail}</Text>
      </View>
      <Icon name="ChevronRight" size={18} color={foregroundMuted} />
    </Pressable>
  );
}
