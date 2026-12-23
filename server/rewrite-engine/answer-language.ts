import { resolveLanguage } from "../../shared/language-registry/registry.js";
import type { OutputLanguage } from "../../shared/language-registry/schema.js";
import { detectLanguage } from "./draft-language.js";

/** Decides which language a rewrite must be in, with the instruction that tells the model so. */
export interface AnswerLanguage {
  readonly id: string;
  readonly instruction: string;
}

const ENGLISH_NAMES = new Intl.DisplayNames(["en"], { type: "language" });

/** The chosen language, else the draft's own; null when neither is known. */
export function resolveAnswerLanguage(chosen: OutputLanguage | null, draft: string): AnswerLanguage | null {
  const own = detectLanguage(draft);
  if (chosen === null) return own === null ? null : (resolveLanguage(own) ?? null);
  if (own === null || own === chosen.id) return chosen;
  const from = ENGLISH_NAMES.of(own);
  const to = ENGLISH_NAMES.of(chosen.id);
  // Told only to leave its own language alone, a small model can return the draft untranslated.
  return {
    id: chosen.id,
    instruction: [
      chosen.instruction,
      `This draft is in ${from}, not in ${to}: translate every sentence of it into ${to} and leave no ${from} word in the message except names and technical literals.`,
      `The draft's words for the author and the agent are ${from} words too, so do not keep them: the author becomes the first person ${to} normally uses, the agent becomes the person spoken to, and either may be left out where ${to} normally does.`,
      "It is still the author speaking to the agent, and who does each thing and who receives each report stay as in the draft.",
    ].join(" "),
  };
}
