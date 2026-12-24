import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import type { PluginTheme } from "@getpaseo/plugin";
import { SettingsAction, SettingsCard, SettingsSection, SettingsSelect } from "@getpaseo/plugin/client/ui";
import { TextInput } from "@getpaseo/plugin/client/react-native";
import type { ActionSummary } from "../../../shared/rpc.js";
import { ACTION_SAMPLES } from "../action-samples.js";
import { formatPack, freeActionId, parseCustomAction, removeCustomAction, storeCustomAction } from "../custom-actions.js";
import type { PartDraft } from "../draft.js";
import { Button } from "../ui/button.js";
import type { SaveBarAt } from "../ui/save-bar.js";
import { RADIUS, SPACE, textStyles } from "../ui/tokens.js";

export interface CustomActionsSectionProps {
  theme: PluginTheme;
  children?: ReactNode;
  /** Null while the registry has not answered yet. */
  actions: readonly ActionSummary[] | null;
  draft: PartDraft;
  bar: SaveBarAt;
}

interface Editing {
  /** The stored prompt this text replaces; null for a new one. */
  readonly id: string | null;
  readonly text: string;
  /** The id in the text, once the text is a prompt that can be stored. */
  readonly packId: string | null;
}

const COPY_PREFIX = "copy:";
const EDITOR = "editor";

/** Custom actions as JSON: pick a sample or an existing action, edit it, Save. */
export function CustomActionsSection({ theme, actions, draft, bar, children }: CustomActionsSectionProps) {
  const { values, dirty, saving, discards } = draft;
  const [open, setEditing] = useState<Editing | null>(null);
  // Once saved, the text belongs to the prompt it was stored as.
  const saved = draft.row === EDITOR && !dirty;
  const editing = open !== null && saved && open.packId !== null ? { ...open, id: open.packId } : open;
  useEffect(() => setEditing(null), [discards]);
  useEffect(() => {
    if (!dirty && editing?.id != null && !values.customActions.some((pack) => pack.id === editing.id)) setEditing(null);
  }, [values.customActions, editing?.id, dirty]);
  const text = useMemo(() => textStyles(theme), [theme]);
  const busy = saving || actions === null;

  const takenIds = (except: string | null): Set<string> =>
    new Set((actions ?? []).map((action) => action.id).filter((id) => id !== except));

  const write = (id: string | null, next: string) => {
    if (actions === null) return;
    const parsed = parseCustomAction(next, takenIds(id));
    setEditing({ id, text: next, packId: parsed.ok ? parsed.pack.id : null });
    if (parsed.ok) draft.replace(EDITOR, (current) => storeCustomAction(current, actions, parsed.pack, id), null);
    else draft.replace(EDITOR, null, parsed.error);
  };

  const startFrom = (choice: string) => {
    const copy = choice.startsWith(COPY_PREFIX)
      ? values.customActions.find((pack) => pack.id === choice.slice(COPY_PREFIX.length))
      : undefined;
    const base = copy ?? ACTION_SAMPLES.find((sample) => sample.key === choice)?.pack;
    if (base === undefined) return;
    write(null, formatPack({ ...base, id: freeActionId(base.id, takenIds(null)) }));
  };

  const remove = (id: string) => {
    draft.replace(EDITOR, (current) => removeCustomAction(current, id), null);
    setEditing(null);
  };

  const startOptions = [
    ...ACTION_SAMPLES.map((sample) => ({ label: sample.label, value: sample.key })),
    ...values.customActions
      .filter((pack) => pack.id !== editing?.packId)
      .map((pack) => ({ label: `Copy of ${pack.title}`, value: `${COPY_PREFIX}${pack.id}` })),
  ];

  const box = {
    height: 280,
    padding: SPACE.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: editing !== null && dirty && draft.problem !== null ? theme.colors.statusDanger : theme.colors.border,
    backgroundColor: theme.colors.surface1,
    color: theme.colors.foreground,
    fontFamily: "monospace",
    fontSize: 12,
    textAlignVertical: "top" as const,
  };

  return (
    <SettingsSection
      title="Prompts"
      info="Edit General directly without adding another prompt. Add a prompt for a separate action: edit its JSON, then Save. Core rules apply to every prompt."
    >
      <SettingsCard>
        {children}
        {values.customActions
          .filter((pack) => editing === null || editing.id !== null || pack.id !== editing.packId)
          .map((pack) => (
            <SettingsAction
              key={pack.id}
              label={pack.title}
              hint={`Custom · ${pack.description}`}
              actionLabel="Edit"
              disabled={busy || editing !== null || dirty}
              onPress={() => setEditing({ id: pack.id, text: formatPack(pack), packId: pack.id })}
            />
          ))}
        {editing === null ? (
          <SettingsAction
            label="Add prompt"
            hint="Opens a sample to edit."
            actionLabel="Add"
            disabled={busy || dirty}
            onPress={() => startFrom(ACTION_SAMPLES[0]!.key)}
            testID="prompt-kit-custom-add"
          />
        ) : editing.id === null ? (
          <SettingsSelect
            label="Start from"
            hint="Not saved yet. A sample replaces the JSON below."
            value=""
            options={[{ label: "Choose a sample…", value: "" }, ...startOptions]}
            onValueChange={(choice) => {
              if (choice !== "") startFrom(choice);
            }}
            disabled={busy}
          />
        ) : null}
      </SettingsCard>

      {editing !== null ? (
        <View style={{ gap: SPACE.md, marginTop: SPACE.md }}>
          <TextInput
            multiline
            value={editing.text}
            onChangeText={(next) => write(editing.id, next)}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            editable={!busy}
            style={box}
            testID="prompt-kit-custom-json"
          />
          {bar(EDITOR)}
          {dirty && editing.id === null ? null : (
            <View style={{ flexDirection: "row", gap: SPACE.md }}>
              {editing.id !== null ? (
                <Button theme={theme} label="Delete" onPress={() => remove(editing.id!)} disabled={busy} testID="prompt-kit-custom-delete" />
              ) : null}
              <View style={{ flex: 1 }} />
              {dirty ? null : <Button theme={theme} label="Close editor" onPress={() => setEditing(null)} testID="prompt-kit-custom-close" />}
            </View>
          )}
        </View>
      ) : draft.row === EDITOR ? (
        <View style={{ marginTop: SPACE.md }}>{bar(EDITOR)}</View>
      ) : null}
    </SettingsSection>
  );
}
