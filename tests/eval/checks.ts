import type { ActionOverrides } from "../../shared/action-registry/schema.js";

export interface EvalCheck {
  readonly name: string;
  readonly holds: (output: string, draft: string) => boolean;
}

export interface EvalCase {
  readonly id: string;
  readonly actionId: string;
  readonly draft: string;
  /** Output-language id from `shared/languages`; absent means "Same as the prompt". */
  readonly outputLanguage?: string;
  /** A person's saved edits of bundled prompts, as settings store them. */
  readonly actionOverrides?: ActionOverrides;
  readonly checks: readonly EvalCheck[];
  /** A rewrite that must satisfy every check; proves the checks are satisfiable. */
  readonly pass: string;
  /** A rewrite that must break at least one check; proves the checks can fail. */
  readonly fail: string;
  /** Rewrites that look right and break one named check. */
  readonly nearMisses?: readonly { readonly output: string; readonly breaks: string }[];
}

export const matches = (name: string, pattern: RegExp): EvalCheck => ({ name, holds: (output) => pattern.test(output) });
export const avoids = (name: string, pattern: RegExp): EvalCheck => ({ name, holds: (output) => !pattern.test(output) });

/** Holds for every case: the rewrite is sent as the author's own words. */
export const SHARED_CHECKS: readonly EvalCheck[] = [
  {
    name: "no em dash the draft lacks",
    holds: (output, draft) => draft.includes("—") || !output.includes("—"),
  },
  avoids("no assistant filler", /\b(?:certainly!|great question|i'd be happy to|hope this helps)/i),
  // "như người dùng" (try it as a user would) names the product's users, not the author.
  avoids("does not narrate the author", /\b(?:the user|the author|(?<!như (?:một )?)người dùng)\b/i),
];

/** Position of the first match, or Infinity when the pattern is absent. */
export function firstAt(text: string, pattern: RegExp): number {
  const found = pattern.exec(text);
  return found === null ? Number.POSITIVE_INFINITY : found.index;
}

/** Any letter Vietnamese writes with a diacritic. */
export const VIETNAMESE = /[\u00C0-\u024F\u1EA0-\u1EF9]/;
/** Letters French, Spanish or any other bundled language never writes. */
const VIETNAMESE_ONLY = /[ăđơưạ-ỹ]/iu;
export const KANA = /[\u3040-\u30FF]/;
export const HAN = /[\u4E00-\u9FFF]/;

/** Output without code spans and without the draft's own paths, so literals never count as prose. */
function proseOnly(output: string, draft: string): string {
  let text = output.replace(/`[^`]*`/g, " ");
  for (const literal of draft.match(/\S*\/\S+/g) ?? []) text = text.split(literal).join(" ");
  return text;
}

/** The output is written in a script and carries no run of Latin prose outside literals. */
export const staysInScript = (name: string, script: RegExp): EvalCheck => ({
  name,
  holds: (output, draft) => script.test(output) && !/[A-Za-z]+\s+[A-Za-z]+\s+[A-Za-z]+/.test(proseOnly(output, draft)),
});

/** Vietnamese prose: one word in eight that only Vietnamese spells so, no English connective words outside literals. */
export const staysVietnamese = (name: string): EvalCheck => ({
  name,
  holds: (output, draft) => {
    const prose = proseOnly(output, draft).normalize("NFC").replace(/«[^»]*»|“[^”]*”|"[^"]*"/g, " ");
    const words = prose.match(/[\p{L}\p{M}]+/gu) ?? [];
    const vietnamese = words.filter((word) => VIETNAMESE_ONLY.test(word));
    return vietnamese.length >= 0.12 * words.length && vietnamese.length > 0 && !/\b(?:the|then|before|after|don't|do not|and)\b/i.test(prose);
  },
});

/** Words the output keeps from the draft, in order, as a share of the longer of the two. */
function wordOverlap(draft: string, output: string): number {
  const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const a = words(draft);
  const b = words(output);
  let row = new Array<number>(b.length + 1).fill(0);
  for (const word of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = b[j - 1] === word ? row[j - 1]! + 1 : Math.max(row[j]!, next[j - 1]!);
    }
    row = next;
  }
  return row[b.length]! / Math.max(a.length, b.length, 1);
}

/** For a draft that was already clear: at least nine words in ten stay, in order. */
export const NEARLY_UNCHANGED: EvalCheck = {
  name: "comes back nearly unchanged",
  holds: (output, draft) => wordOverlap(draft, output) >= 0.9,
};
