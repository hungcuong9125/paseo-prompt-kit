import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { ActionChoice } from "../../shared/rpc.js";
import { EDGE, Muted, type PartProps } from "./parts.js";

/** Which of the enabled actions to rewrite with. */
export function Chooser({
  theme,
  actions,
  lastActionId,
  onChoose,
}: PartProps & {
  actions: readonly ActionChoice[];
  lastActionId: string | null;
  onChoose(actionId: string): void;
}) {
  const { foreground, foregroundMuted, accent, border, surface2 } = theme.colors;
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={{ paddingHorizontal: EDGE, paddingTop: 12, paddingBottom: 6 }}>
        <Muted theme={theme}>How should it be rewritten?</Muted>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
        {actions.map((action, index) => (
          <Pressable
            key={action.id}
            accessibilityRole="button"
            accessibilityLabel={action.title}
            onPress={() => onChoose(action.id)}
            style={({ pressed }) => ({
              minHeight: 60,
              paddingHorizontal: EDGE,
              paddingVertical: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: border,
              backgroundColor: pressed ? surface2 : "transparent",
            })}
          >
            <Icon name={action.icon} size={20} color={foregroundMuted} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: foreground, fontSize: 15, lineHeight: 21, fontWeight: "500" }}>{action.title}</Text>
              <Text style={{ color: foregroundMuted, fontSize: 13, lineHeight: 18 }}>{action.description}</Text>
            </View>
            {action.id === lastActionId ? <Text style={{ color: accent, fontSize: 12 }}>Last used</Text> : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
