import { resolveLanguage } from "../../shared/language-registry/registry.js";
import type { OutputLanguage } from "../../shared/language-registry/schema.js";

/**
 * Tells which bundled language a text is written in, or null when that is not clear.
 * Null is a normal answer: the rewrite contract's own language rule then applies alone.
 */
const COMMON_WORDS: Readonly<Record<string, ReadonlySet<string>>> = {
  en: new Set("the to for and with that this these don't doesn't isn't can't from not you your please should only when what then before after any anything have has my i i'm but if it's are while because".split(" ")),
  // Also without diacritics, the way many people type.
  vi: new Set("cho thêm của và không thì là này nhé nha em anh chị bạn mình tôi giúp lại được để rồi với trong một những các nhưng đang sửa lỗi kiểm chạy thử hãy làm gì nào hỏi khong duoc cua giup lam nhe voi sua nao roi toi loi".split(" ")),
  de: new Set("der die das und nicht bitte mit für ist ein eine auf den dem wir ich aber noch wenn".split(" ")),
  fr: new Set("le les des et pas pour dans est une du avec sur je vous tu mais ce cette que".split(" ")),
  es: new Set("el los las para que una por con del está pero como esto esta lo y".split(" ")),
};

/** Letters only Vietnamese uses among the bundled languages. */
const VIETNAMESE_ONLY = /[ăđơưạ-ỹ]/i;

/** Code, paths, links and quoted text say nothing about the language around them. */
function proseOf(text: string): string {
  return text
    .normalize("NFC")
    .replace(/’/g, "'")
    .replace(/```[\s\S]*?```|`[^`]*`|"[^"]*"|“[^”]*”|«[^»]*»|「[^」]*」/g, " ")
    .replace(/[\w.~-]*[/\\][\w./\\~:?#=&%-]+/g, " ");
}

const count = (text: string, pattern: RegExp): number => (text.match(pattern) ?? []).length;

export function detectLanguage(text: string): string | null {
  const prose = proseOf(text);
  const kana = count(prose, /[\u3040-\u30FF]/g);
  const hangul = count(prose, /[\uAC00-\uD7AF]/g);
  const han = count(prose, /[\u4E00-\u9FFF]/g);
  // One such character carries about as much as two Latin letters.
  if (2 * (kana + hangul + han) > count(prose, /\p{Script=Latin}/gu)) {
    if (hangul > kana + han) return "ko";
    return kana > 0 ? "ja" : han > 0 ? "zh" : null;
  }

  const words = new Set(prose.toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? []);
  const [best, next] = Object.entries(COMMON_WORDS)
    .map(([id, common]) => ({ id, hits: [...words].filter((word) => common.has(word)).length }))
    .sort((a, b) => b.hits - a.hits);
  if (best === undefined || next === undefined || best.hits === 0 || best.hits < 2 * next.hits) return null;
  // Words of another script or of Vietnamese in the prose make a mixed text: leave it to the contract's rule.
  const mixed = kana + hangul + han > 0 || VIETNAMESE_ONLY.test(prose);
  return best.id !== "vi" && mixed ? null : best.id;
}

const DETECTED: ReadonlySet<string> = new Set([...Object.keys(COMMON_WORDS), "ja", "ko", "zh"]);

/** True only when the text is clearly in another language than `id`; a language this module cannot tell never is. */
export function isInAnotherLanguage(text: string, id: string): boolean {
  const found = DETECTED.has(id) ? detectLanguage(text) : null;
  return found !== null && found !== id;
}

/** The bundled language of a draft, whose instruction names it to the model. */
export function draftLanguage(draft: string): OutputLanguage | null {
  const id = detectLanguage(draft);
  return id === null ? null : (resolveLanguage(id) ?? null);
}
