import type { PluginServerContext } from "@getpaseo/plugin/server";
import { enabledActions } from "../shared/action-registry/enabled.js";
import { summarizeActions } from "../shared/action-registry/registry.js";
import { enabledActionsWatch, type EnabledActions } from "../shared/rpc.js";
import { takesComposerModel } from "../shared/settings.js";
import { describeSettings, readStoredSettings, type SettingsRead, type StoredSettings } from "./stored-settings.js";

function choices(stored: SettingsRead): EnabledActions {
  if (stored.status === "unreadable") return stored;
  const { actions } = summarizeActions(stored.values.customActions, stored.values.actionOverrides);
  return {
    status: "ready",
    needsModel: takesComposerModel(stored.values),
    runningEffect: stored.values.runningEffect,
    actions: enabledActions(actions, stored.values).map(({ id, title, description, icon }) => ({
      id,
      title,
      description,
      icon,
    })),
  };
}

/** Keeps every open Paseo client told which actions are enabled, and whether a running one is highlighted. */
export function serveEnabledActions(server: PluginServerContext, settings: StoredSettings): void {
  server.handle(enabledActionsWatch, async (_input, { push }) => {
    let changed = false;
    const stop = settings.subscribe((state) => {
      changed = true;
      return push(choices(describeSettings(state)));
    });
    try {
      const stored = await readStoredSettings(settings);
      // A change that arrived during the read is newer than what the read returned.
      if (!changed) await push(choices(stored));
      return stop;
    } catch (error) {
      await stop();
      throw error;
    }
  });
}
