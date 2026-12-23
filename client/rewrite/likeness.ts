import { beforeIt, type Job } from "./job.js";

const SLICE = 3;
/** From here on, a text is the kept one with edits in it. */
const EDITED = 0.6;
/** A shorter text turns up inside unrelated ones. */
const TELLING_CHARS = 12;

/** Slices rather than words: not every language puts spaces between them. */
function slices(text: string): Set<string> {
  const found = new Set<string>();
  for (let at = 0; at + SLICE <= text.length; at += 1) found.add(text.slice(at, at + SLICE));
  return found;
}

/** How much two texts share, from 0 to 1. Two different prompts about one thing stay under a half. */
export function likeness(one: string, other: string): number {
  if (one === other) return 1;
  const a = slices(one);
  const b = slices(other);
  if (a.size + b.size === 0) return 0;
  let shared = 0;
  for (const slice of a) if (b.has(slice)) shared += 1;
  return (2 * shared) / (a.size + b.size);
}

function holds(whole: string, part: string): boolean {
  return part.trim().length >= TELLING_CHARS && whole.includes(part);
}

/** Whether `text` is one of this job's texts with something changed in it, added to it or cut from it. */
export function grewFrom(job: Job, text: string): boolean {
  const ready = beforeIt(job);
  const own = ready === null ? [] : [ready.original, ready.rewrite];
  if (job.phase === "running" || job.phase === "failed") own.push(job.snapshot);
  return own.some((kept) => holds(text, kept) || holds(kept, text) || likeness(kept, text) >= EDITED);
}
