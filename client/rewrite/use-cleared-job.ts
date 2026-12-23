import { useEffect, useRef } from "react";
import { belongsTo } from "./job.js";
import { grewFrom } from "./likeness.js";
import type { Rewrites } from "./rewrites.js";

/**
 * Notices that a prompt was sent or emptied, which ends its rewrite. A Composer that is empty when
 * it opens proves neither, so the job waits for the first text there and ends only if that is new.
 * `seatId` is null where the Composer has no seat of its own.
 */
export function useClearedJob(rewrites: Rewrites, seatId: string | null, prompt: string | null): void {
  const before = useRef<string | null>(null);
  const openedEmpty = useRef(false);
  useEffect(() => {
    if (prompt === null || seatId === null) return;
    const previous = before.current;
    before.current = prompt;
    if (prompt === "") {
      if (previous === null) openedEmpty.current = true;
      else if (previous !== "") rewrites.cleared(seatId);
      return;
    }
    const job = rewrites.get(seatId);
    if (openedEmpty.current && job !== null && !belongsTo(job, prompt) && !grewFrom(job, prompt)) rewrites.cleared(seatId);
    openedEmpty.current = false;
  }, [rewrites, seatId, prompt]);
}
