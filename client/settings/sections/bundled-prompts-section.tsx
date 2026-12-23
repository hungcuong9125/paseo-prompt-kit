import { useState } from "react";
import { Text, View } from "react-native";
import { TextInput } from "@getpaseo/plugin/client/react-native";
import { SettingsAction } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import type { ActionSummary } from "../../../shared/rpc.js";
import type { PromptKitSettings } from "../../../shared/settings.js";
import { REWRITE_CONTRACT } from "../../../shared/action-registry/rewrite-contract.js";
import type { SettingsPatch } from "../draft.js";
import { Button } from "../ui/button.js";
import { RADIUS, SPACE, textStyles } from "../ui/tokens.js";

/** Edits bundled instructions inside the Settings transaction without changing action identity. */
export function BundledPromptsSection({ actions, values, patch, disabled, theme }: {
  actions: readonly ActionSummary[] | null;
  values: PromptKitSettings;
  patch(update: SettingsPatch): void;
  disabled: boolean;
  theme: PluginTheme;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const selected = actions?.find((action) => action.id === editing && !action.custom);
  const instructions = selected ? values.actionOverrides[selected.id] ?? { system: selected.system, task: selected.task } : null;
  const change = (field: "system" | "task", text: string) => {
    if (!selected || !instructions) return;
    patch((current) => ({ actionOverrides: {
      ...current.actionOverrides,
      [selected.id]: { ...(current.actionOverrides[selected.id] ?? instructions), [field]: text },
    } }));
  };
  const reset = () => {
    if (!selected) return;
    patch((current) => {
      const { [selected.id]: _removed, ...actionOverrides } = current.actionOverrides;
      return { actionOverrides };
    });
    setConfirmReset(false);
    setEditing(null);
  };
  const text = textStyles(theme);
  const style = { padding: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.foreground, backgroundColor: theme.colors.surface1, minHeight: 100, textAlignVertical: "top" as const };
  return <>
      {actions?.filter((action) => !action.custom).map((action) => <SettingsAction key={action.id} label={action.title}
        hint={values.actionOverrides[action.id] ? "Default · Modified" : "Default · Bundled instructions"}
        actionLabel="Edit" disabled={disabled} onPress={() => { setEditing(action.id); setConfirmReset(false); }} />)}
    {selected && instructions ? <View style={{ gap: SPACE.md, padding: SPACE.lg }} testID="prompt-kit-default-editor">
      <Text style={text.body}>Rewrite instructions</Text>
      <TextInput multiline value={instructions.system} onChangeText={(text) => change("system", text)} editable={!disabled} style={{ ...style, minHeight: 280 }} testID="prompt-kit-default-system" />
      <Text style={text.body}>Task instruction</Text>
      <TextInput multiline value={instructions.task} onChangeText={(text) => change("task", text)} editable={!disabled} style={style} testID="prompt-kit-default-task" />
      <Text style={text.muted}>Use Save or Discard above. Core rules below are always applied and cannot be edited here.</Text>
      <Text selectable style={text.muted}>{REWRITE_CONTRACT}</Text>
      {values.actionOverrides[selected.id] ? <Button theme={theme} label={confirmReset ? "Confirm reset to bundled default" : "Reset to bundled default"} disabled={disabled}
        onPress={() => confirmReset ? reset() : setConfirmReset(true)} testID="prompt-kit-default-reset" /> : null}
      <Button theme={theme} label="Close editor" onPress={() => { setEditing(null); setConfirmReset(false); }} />
    </View> : null}
  </>;
}
