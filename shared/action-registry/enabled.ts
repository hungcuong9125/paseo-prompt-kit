import type { PromptKitSettings } from "../settings.js";

/** The most actions the Composer offers at once. */
export const MAX_ENABLED_ACTIONS = 6;

type Switchable = { readonly id: string; readonly enabledByDefault: boolean };
type Switches = Pick<PromptKitSettings, "actionEnabled">;

export function isActionEnabled(action: Switchable, settings: Switches): boolean {
  return Object.hasOwn(settings.actionEnabled, action.id)
    ? settings.actionEnabled[action.id] === true
    : action.enabledByDefault;
}

/** The loaded actions the person has enabled, in registry order. */
export function enabledActions<Action extends Switchable>(
  actions: readonly Action[],
  settings: Switches,
): readonly Action[] {
  return actions.filter((action) => isActionEnabled(action, settings));
}

/** Why the enabled set cannot be saved, or null. */
export function describeEnabledLimit(actions: readonly Switchable[], settings: Switches): string | null {
  const count = enabledActions(actions, settings).length;
  return count > MAX_ENABLED_ACTIONS
    ? `${count} actions are enabled; turn some off to keep at most ${MAX_ENABLED_ACTIONS}.`
    : null;
}
