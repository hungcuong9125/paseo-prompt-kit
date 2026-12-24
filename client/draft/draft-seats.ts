import type { PluginComposer } from "@getpaseo/plugin/client";
import { belongsTo, type Job } from "../rewrite/job.js";
import type { Rewrites } from "../rewrite/rewrites.js";
import { grewFrom } from "../rewrite/likeness.js";

/** Paseo keeps this with a draft while the app runs, and takes it away once the prompt is sent. */
const SEAT_KEY = "prompt-kit.seat";

export type DraftContext = "draft" | "new-workspace";

/** Which rewrite belongs to which Composer without an agent. */
export interface DraftSeats {
  /** A seat nothing was started from yet. */
  next(context: DraftContext): string;
  /** The seat noted on this Composer. */
  heldBy(composer: PluginComposer): string | null;
  /** Notes the seat on the Composer, so that from now on no other one can have it. */
  hold(composer: PluginComposer, seatId: string): Promise<void>;
  /** After the app was closed the note is gone: a seat of an earlier run is known by its exact text alone. */
  find(context: DraftContext, prompt: string): string | null;
  /** Whether a rewrite runs for any Composer there. */
  running(context: DraftContext): boolean;
}

export function createDraftSeats(rewrites: Rewrites): DraftSeats {
  const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  let seats = 0;
  /** Seats of earlier runs that a Composer has by now. */
  const taken = new Set<string>();
  const heldBy = ({ agent }: PluginComposer) => {
    const note = agent.metadata[SEAT_KEY];
    return typeof note === "string" ? note : null;
  };
  return {
    next: (context) => `${context}/${run}-${++seats}`,
    heldBy,
    async hold(composer, seatId) {
      if (heldBy(composer) === seatId) return;
      if (!seatId.includes(`/${run}-`)) taken.add(seatId);
      await composer.setMetadata({ [SEAT_KEY]: seatId });
    },
    find(context, prompt) {
      if (prompt.trim() === "") return null;
      const seats = rewrites.entries().filter(
        ([id, job]) =>
          id.startsWith(`${context}/`) && !id.includes(`/${run}-`) && !taken.has(id) && belongsTo(job, prompt),
      );
      return seats.at(-1)?.[0] ?? null;
    },
    running: (context) => rewrites.entries().some(([id, { phase }]) => id.startsWith(`${context}/`) && phase === "running"),
  };
}

/** Whether the Composer went on to another prompt while nothing of PromptKit was there to see it. */
export function movedOn(job: Job | null, prompt: string): boolean {
  if (job?.phase !== "ready" || job.placed === "none" || prompt.trim() === "") return false;
  return !grewFrom(job, prompt);
}
