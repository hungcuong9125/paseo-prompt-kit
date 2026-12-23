import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef } from "react";
import type { PromptKitClient } from "../prompt-kit-client.js";
import type { Job } from "./job.js";
import { failureTitle } from "./timing.js";

/** Says how a rewrite ended, only to someone who watched it run and has no panel open that shows it. */
export function useEndingToast({ watched }: PromptKitClient, seatId: string, job: Job | null): void {
  const toast = useToast();
  const last = useRef<Job | null>(job);
  useEffect(() => {
    const before = last.current;
    last.current = job;
    if (before?.phase !== "running" || job === null || job === before || watched.has(seatId)) return;
    if (job.phase === "failed") toast.error(`${failureTitle(job)}. Your text is unchanged.`);
    if (job.phase === "ready" && job.why !== "cleared") {
      toast.show(job.placed === "rewrite" ? "Rewritten" : "Rewrite ready. Your text was left alone.");
    }
  }, [job, toast, watched, seatId]);
}
