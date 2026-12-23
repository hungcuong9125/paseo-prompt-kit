import { describe, expect, it } from "vitest";
import { resolveAnswerLanguage } from "../../server/rewrite-engine/answer-language.js";
import { listLanguages, resolveLanguage } from "../../shared/language-registry/registry.js";

const VIETNAMESE = "em kiểm tra lại giúp anh 1 lượt, giờ anh phải ra ngoài và giao lại cho em nhé";
const others = listLanguages().filter((language) => language.id !== "vi");

describe("the language a rewrite must be in", () => {
  // Fails if a draft to translate is again met only with "do not retranslate", which left it as it was.
  it.each(others.map((language) => [language.id, language] as const))("tells the model to translate a Vietnamese draft into %s", (id, language) => {
    const answer = resolveAnswerLanguage(language, VIETNAMESE)!;
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(id)!;
    expect(answer.id).toBe(id);
    expect(answer.instruction.startsWith(language.instruction)).toBe(true);
    expect(answer.instruction).toContain(`This draft is in Vietnamese, not in ${name}: translate every sentence`);
  });

  // Fails if a draft already in the wanted language is told to be translated.
  it("adds nothing when the draft is already in it, chosen or not", () => {
    expect(resolveAnswerLanguage(resolveLanguage("vi")!, VIETNAMESE)).toEqual(resolveLanguage("vi"));
    expect(resolveAnswerLanguage(null, VIETNAMESE)).toEqual(resolveLanguage("vi"));
  });

  it("claims nothing about a draft whose language is unclear", () => {
    expect(resolveAnswerLanguage(null, "fix login bug")).toBeNull();
    expect(resolveAnswerLanguage(resolveLanguage("ko")!, "fix login bug")).toEqual(resolveLanguage("ko"));
  });
});
