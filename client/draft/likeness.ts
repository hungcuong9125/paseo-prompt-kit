const SLICE = 3;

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
