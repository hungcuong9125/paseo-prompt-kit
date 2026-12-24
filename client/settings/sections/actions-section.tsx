import { SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import type { ActionSummary, ActionsListOutput } from "../../../shared/rpc.js";
import { MAX_ENABLED_ACTIONS, describeEnabledLimit, enabledActions } from "../../../shared/action-registry/enabled.js";
import type { SettingsDocument } from "../document.js";

export interface ActionsSectionProps {
  /** Null while the registry has not answered yet. */
  actions: readonly ActionSummary[] | null;
  /** Packs the registry refused, e.g. a custom action reusing a bundled id. */
  rejected: ActionsListOutput["rejected"];
  error: string | null;
  document: SettingsDocument;
  reload(): void;
}

function hintFor(action: ActionSummary): string {
  return action.custom ? `Custom · ${action.description}` : action.description;
}

/** A switch for every stored action, saved as it is flipped, at most `MAX_ENABLED_ACTIONS` on; a lone action has no switch. */
export function ActionsSection({ actions, rejected, error, document, reload }: ActionsSectionProps) {
  const values = document.shown;
  const enabledCount = actions === null ? 0 : enabledActions(actions, values).length;
  const tooMany = actions === null ? null : describeEnabledLimit(actions, values);
  return (
    <SettingsSection
      title="Actions"
      info={`With one enabled action, Rewrite runs it at once; with two or more it asks which. Up to ${MAX_ENABLED_ACTIONS} can be on. Add your own under Prompts.`}
    >
      <SettingsCard>
        {error !== null ? (
          <SettingsAction
            label="Could not load actions"
            error={error}
            actionLabel="Retry"
            onPress={reload}
          />
        ) : actions === null ? (
          <SettingsRow label="Loading actions…" />
        ) : actions.length === 0 ? (
          <SettingsRow
            label="No action pack is loaded"
            hint="Add one under Prompts below."
          />
        ) : actions.length === 1 && enabledCount === 1 ? (
          <SettingsRow label={actions[0]!.title} hint={`Always on · ${hintFor(actions[0]!)}`} />
        ) : (
          actions.map((action) => {
            const on = enabledActions([action], values).length === 1;
            const full = !on && enabledCount >= MAX_ENABLED_ACTIONS;
            return (
              <SettingsSwitch
                key={action.id}
                label={action.title}
                {...document.row(`action:${action.id}`, full ? `${MAX_ENABLED_ACTIONS} actions are on; turn one off first.` : hintFor(action))}
                value={on}
                disabled={full}
                onValueChange={(next) =>
                  document.choose(`action:${action.id}`, (current) => ({
                    actionEnabled: { ...current.actionEnabled, [action.id]: next },
                  }))
                }
              />
            );
          })
        )}
        {tooMany !== null ? <SettingsRow label="Too many actions are on" error={tooMany} /> : null}
        {actions !== null && actions.length > 0 && enabledCount === 0 ? (
          <SettingsRow label="No action is on" error="The Composer shows no Rewrite pill until you switch one on." />
        ) : null}
        {rejected.map((entry) => (
          <SettingsRow key={`rejected-${entry.source}-${entry.reason}`} label={`Not loaded: ${entry.source}`} error={entry.reason} />
        ))}
      </SettingsCard>
    </SettingsSection>
  );
}
