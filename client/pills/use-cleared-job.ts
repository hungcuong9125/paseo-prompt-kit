import { useEffect, useRef } from "react";
import type { Job } from "../rewrite/job.js";
import type { Rewrites } from "../rewrite/rewrites.js";

function belongsTo(job: Job, text: string): boolean {
  if (job.phase === "running") return text === job.source;
  if (job.phase === "ready") return text === job.original || text === job.rewrite;
  return false;
}

/**
 * Ends an agent's job when its prompt is sent or emptied. A Composer that is empty when it opens
 * proves neither, so the job waits for the first text there and ends only if that is a new prompt.
 */
export function useClearedJob(
  rewrites: Rewrites,
  lastTexts: Map<string, string>,
  agentId: string,
  prompt: string | null,
): void {
  const before = useRef<string | null>(null);
  const openedEmpty = useRef(false);
  useEffect(() => {
    if (prompt === null) return;
    const previous = before.current;
    before.current = prompt;
    if (prompt === "") {
      if (previous === null) openedEmpty.current = true;
      else if (previous !== "") rewrites.cleared(agentId);
      return;
    }
    const job = rewrites.get(agentId);
    const isNew = job !== null && prompt !== lastTexts.get(agentId) && !belongsTo(job, prompt);
    if (openedEmpty.current && isNew) rewrites.cleared(agentId);
    openedEmpty.current = false;
    lastTexts.set(agentId, prompt);
  }, [rewrites, lastTexts, agentId, prompt]);
}
