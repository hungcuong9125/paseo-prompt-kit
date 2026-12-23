import { belongsTo, type Job } from "../rewrite/job.js";
import type { Rewrites } from "../rewrite/rewrites.js";
import { likeness } from "./likeness.js";

/** A rewrite older than this is not what the person came back for. */
const RECENT_MS = 60 * 60 * 1_000;
/** From here on, a text is the kept one with edits in it. */
const EDITED = 0.6;

export type DraftContext = "draft" | "new-workspace";

const prefix = (context: DraftContext): string => `${context}/`;

/** The time leads, so an id also says how old its seat is. */
export function newDraftSeatId(context: DraftContext): string {
  return `${prefix(context)}${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function bornAt(seatId: string): number {
  return Number(seatId.slice(seatId.indexOf("/") + 1).split("-")[0]);
}

function waits(job: Job): boolean {
  if (job.phase === "ready") return job.placed === "none" && job.why !== "cleared";
  return job.phase !== "failed";
}

/** Whether `text` is what this job left in the Composer, with the person's edits in it. */
function isEdited(job: Job, text: string): boolean {
  return job.phase === "ready" && job.placed !== "none" && likeness(job[job.placed], text) >= EDITED;
}

/**
 * Finds the rewrite of a Composer without an agent. Paseo names no such Composer, so it is known
 * by its text, edited or not; failing that, by being the latest that still waits for someone, unless another
 * Composer on screen has it.
 */
export function findDraftSeat(rewrites: Rewrites, context: DraftContext, prompt: string): string | null {
  const seats = rewrites.entries().filter(([id]) => id.startsWith(prefix(context))).reverse();
  const free = ([id]: readonly [string, Job]) => {
    const composer = rewrites.attached(id);
    return composer === null || composer.prompt === prompt;
  };
  const blank = prompt.trim() === "";
  const same = blank ? undefined : seats.find((seat) => free(seat) && belongsTo(seat[1], prompt));
  const edited = blank ? undefined : seats.find((seat) => free(seat) && isEdited(seat[1], prompt));
  const waiting = seats.find(
    (seat) => free(seat) && waits(seat[1]) && Date.now() - bornAt(seat[0]) < RECENT_MS,
  );
  return (same ?? edited ?? waiting)?.[0] ?? null;
}
