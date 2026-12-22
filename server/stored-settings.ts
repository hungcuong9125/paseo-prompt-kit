import type { PluginServerContext, PluginSettings, PluginSettingsState } from "@getpaseo/plugin/server";
import { promptKitSettings } from "../shared/settings.js";

type Schema = typeof promptKitSettings.schema;
export type StoredSettings = PluginSettings<Schema>;
export type StoredSettingsState = PluginSettingsState<Schema>;

export type SettingsRead =
  | Extract<StoredSettingsState, { status: "ready" }>
  | { status: "unreadable"; error: string };

export function registerStoredSettings(server: PluginServerContext): StoredSettings {
  return server.registerSettings(promptKitSettings);
}

/** An invalid document is unreadable too: PromptKit never runs on defaults nobody chose. */
export function describeSettings(state: StoredSettingsState): SettingsRead {
  return state.status === "ready"
    ? state
    : { status: "unreadable", error: `PromptKit's settings can't be read: ${state.error}` };
}

export async function readStoredSettings(settings: StoredSettings): Promise<SettingsRead> {
  try {
    return describeSettings(await settings.read());
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { status: "unreadable", error: `PromptKit's settings can't be read: ${reason}` };
  }
}
