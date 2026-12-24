import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { TextInput } from "@getpaseo/plugin/client/react-native";
import { SettingsAction } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import type { ActionSummary } from "../../../shared/rpc.js";
import { REWRITE_CONTRACT } from "../../../shared/action-registry/rewrite-contract.js";
import type { PartDraft } from "../draft.js";
import { Button } from "../ui/button.js";
import type { SaveBarAt } from "../ui/save-bar.js";
import { RADIUS, SPACE, textStyles } from "../ui/tokens.js";

/** Edits the instructions of bundled prompts; each stays the same action. */
export function BundledPromptsSection({ actions, draft, bar, theme }: {
  /** With the bundled instructions, whatever the person has made of them. */
  actions: readonly ActionSummary[] | null;
  draft: PartDraft;
  bar: SaveBarAt;
  theme: PluginTheme;
}) {
  const { values, saving: disabled, patch } = draft;
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => setEditing(null), [draft.discards]);
  const [confirmReset, setConfirmReset] = useState(false);
  const selected = actions?.find((action) => action.id === editing && !action.custom);
  const instructions = selected ? values.actionOverrides[selected.id] ?? { system: selected.system, task: selected.task } : null;
  const row = (part: "system" | "task" | "reset") => `${editing}.${part}`;
  const change = (field: "system" | "task", text: string) => {
    if (!selected || !instructions) return;
    patch(row(field), (current) => ({ actionOverrides: {
      ...current.actionOverrides,
      [selected.id]: { ...(current.actionOverrides[selected.id] ?? instructions), [field]: text },
    } }));
  };
  const reset = () => {
    if (!selected) return;
    patch(row("reset"), (current) => {
      const { [selected.id]: _removed, ...actionOverrides } = current.actionOverrides;
      return { actionOverrides };
    });
    setConfirmReset(false);
  };
  const text = textStyles(theme);
  const style = { padding: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.foreground, backgroundColor: theme.colors.surface1, minHeight: 100, maxHeight: 280, textAlignVertical: "top" as const };
  return <>
      {actions?.filter((action) => !action.custom).map((action) => <SettingsAction key={action.id} label={action.title}
        hint={draft.dirty && action.id !== editing ? "Save or discard the prompt you are editing first." : values.actionOverrides[action.id] ? "Default · Modified" : "Default · Bundled instructions"}
        actionLabel="Edit" disabled={disabled || (draft.dirty && action.id !== editing)} onPress={() => { setEditing(action.id); setConfirmReset(false); }} />)}
    {selected && instructions ? <View style={{ gap: SPACE.md, padding: SPACE.lg }} testID="prompt-kit-default-editor">
      <Text style={text.body}>Rewrite instructions</Text>
      <TextInput multiline value={instructions.system} onChangeText={(text) => change("system", text)} editable={!disabled} style={{ ...style, minHeight: 280 }} testID="prompt-kit-default-system" />
      {bar(row("system"))}
      <Text style={text.body}>Task instruction</Text>
      <TextInput multiline value={instructions.task} onChangeText={(text) => change("task", text)} editable={!disabled} style={style} testID="prompt-kit-default-task" />
      {bar(row("task"))}
      <Text style={text.muted}>Core rules below are always applied and cannot be edited here.</Text>
      <Text selectable style={text.muted}>{REWRITE_CONTRACT}</Text>
      {values.actionOverrides[selected.id] ? <Button theme={theme} label={confirmReset ? "Confirm reset to bundled default" : "Reset to bundled default"} disabled={disabled}
        onPress={() => confirmReset ? reset() : setConfirmReset(true)} testID="prompt-kit-default-reset" /> : null}
      {/* The text above is long, so Save and what came of it are at its end too. */}
      {draft.row?.startsWith(`${editing}.`) ? <View>{bar(draft.row)}</View> : null}
      {draft.dirty ? null : <Button theme={theme} label="Close editor" onPress={() => { setEditing(null); setConfirmReset(false); }} />}
    </View> : null}
  </>;
}
