import type { PluginTheme } from "@getpaseo/plugin";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { PartDraft } from "../draft.js";
import { Button } from "./button.js";
import { Notice } from "./notice.js";
import { SPACE } from "./tokens.js";

export interface SaveBarProps {
  theme: PluginTheme;
  compact: boolean;
  /** Names the part in test ids. */
  part: string;
  draft: PartDraft;
  /** What saving brings, when the draft can be saved. */
  note?: string;
  onDiscard?(): void;
}

/** Says under the row changed last that the part is unsaved, with Save and Discard, and then that it was saved. */
function SaveBar({ theme, compact, part, draft, note, onDiscard }: SaveBarProps) {
  const { dirty, saving, problem, saveError } = draft;
  const reason = problem ?? saveError ?? note;
  return (
    <View style={{ padding: SPACE.md }}>
      <Notice
        theme={theme}
        compact={compact}
        tone={!dirty ? "success" : problem !== null || saveError !== null ? "danger" : "warning"}
        title={!dirty ? "Saved" : problem !== null ? "Unsaved changes · cannot save yet" : saveError !== null ? "Unsaved changes · save failed" : "Unsaved changes"}
        lines={dirty && reason !== undefined ? [reason] : []}
        testID={`prompt-kit-unsaved-${part}`}
        trailing={
          dirty ? (
            <>
              <Button
                theme={theme}
                label="Discard"
                onPress={() => {
                  draft.discard();
                  onDiscard?.();
                }}
                disabled={saving}
                testID="prompt-kit-discard"
              />
              <Button
                theme={theme}
                label={saving ? "Saving…" : "Save"}
                variant="primary"
                onPress={draft.save}
                disabled={saving || problem !== null}
                testID="prompt-kit-save"
              />
            </>
          ) : undefined
        }
      />
    </View>
  );
}

/** Gives the bar to the one row it belongs under. */
export type SaveBarAt = (row: string) => ReactNode;

/** A null instead of an empty element, because Paseo's card draws a line around every child it is given. */
export function saveBarAt(props: SaveBarProps): SaveBarAt {
  return (row) => (props.draft.row === row ? <SaveBar key={`save:${row}`} {...props} /> : null);
}
