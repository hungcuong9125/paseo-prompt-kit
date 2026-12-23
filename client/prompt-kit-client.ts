import type { ActionChoice } from "../shared/rpc.js";
import type { DraftSeats } from "./draft/draft-seats.js";
import type { Presence } from "./presence.js";
import type { ChoicesSource } from "./rewrite/choices.js";
import type { Endings } from "./rewrite/endings.js";
import type { Habits } from "./rewrite/habits.js";
import type { Memory } from "./rewrite/memory.js";
import type { Rewrites } from "./rewrite/rewrites.js";

/** What everything PromptKit draws beside a Composer shares, for the plugin's lifetime. */
export interface PromptKitClient {
  readonly rewrites: Rewrites;
  readonly choices: ChoicesSource;
  readonly habits: Habits;
  readonly memory: Memory;
  readonly seats: DraftSeats;
  readonly endings: Endings;
  /** Seats whose Composer is on screen. */
  readonly onScreen: Presence;
  /** Seats whose panel is open: it shows how a rewrite ends, so no toast has to say it. */
  readonly watched: Presence;
}

const NONE: readonly ActionChoice[] = [];

export function enabledActions(client: PromptKitClient): readonly ActionChoice[] {
  const choices = client.choices.get();
  return choices.status === "ready" ? choices.actions : NONE;
}
