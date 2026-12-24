import type { useToast } from "@getpaseo/plugin/client/ui";
import type { Presence } from "../presence.js";
import type { FailedJob, ReadyJob } from "./job.js";
import { failureToast } from "./timing.js";

type Toast = ReturnType<typeof useToast>;

function readyHere({ placed, why }: ReadyJob): string {
  if (placed === "rewrite") return "Rewritten";
  // Not "left alone": it still goes in when the text it was made from shows up in the Composer.
  if (why === "away") return "Rewrite ready. It isn't in your Composer yet.";
  return "Rewrite ready. Your text was left alone.";
}

export interface EndingsOptions {
  isLooking(): boolean;
  /** Seats whose Composer is on screen. */
  readonly onScreen: Presence;
  /** Seats whose panel is open: it shows the end itself. */
  readonly watched: Presence;
}

/** Tells the person in front of this app, once, how a rewrite ended, whatever screen is open. */
export interface Endings {
  /** Lends a mounted component's messages. They belong to the app, so they work after it is gone. */
  lend(toast: Toast): void;
  /** False when it could not be told here: then a notice has to. */
  tell(seatId: string, job: ReadyJob | FailedJob): boolean;
}

export function createEndings({ isLooking, onScreen, watched }: EndingsOptions): Endings {
  let toast: Toast | null = null;
  return {
    lend(lent) {
      toast = lent;
    },
    tell(seatId, job) {
      if (!isLooking()) return false;
      if (watched.has(seatId)) return true;
      if (toast === null) return false;
      if (job.phase === "failed") toast.error(failureToast(job));
      else if (!onScreen.has(seatId)) toast.show("Rewrite ready. It waits where you started it.", { durationMs: 5_000 });
      else toast.show(readyHere(job));
      return true;
    },
  };
}
