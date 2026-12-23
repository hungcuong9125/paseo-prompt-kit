import type { PluginServerContext, PluginSettings, PluginSettingsState } from "@getpaseo/plugin/server";
import { promptKitSettings } from "../shared/settings.js";
import { RewriteDeadline } from "./rewrite-engine/deadline.js";

/** Added to the longest model call, this stays under the host's own limit on a plugin call. */
const READ_MS = 2_000;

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
  return state.status === "ready" ? state : unreadable(state.error);
}

function unreadable(reason: string): SettingsRead {
  return { status: "unreadable", error: `PromptKit's settings can't be read: ${reason}` };
}

/** Throws when the store fails or does not answer in time; an invalid document is an answer. */
export async function readStoredSettings(settings: StoredSettings, signal?: AbortSignal): Promise<SettingsRead> {
  const deadline = new RewriteDeadline(READ_MS, signal);
  try {
    return describeSettings(await deadline.wait(settings.read()));
  } catch (error) {
    if (deadline.signal.aborted) throw new Error("Paseo gave no answer in time.");
    throw error;
  } finally {
    deadline.dispose();
  }
}

/** The same read, with a failure as something to show instead of an exception. */
export async function tryStoredSettings(settings: StoredSettings, signal: AbortSignal): Promise<SettingsRead> {
  try {
    return await readStoredSettings(settings, signal);
  } catch (error) {
    return unreadable(error instanceof Error ? error.message : String(error));
  }
}
