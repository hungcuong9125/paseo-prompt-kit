/**
 * Tells which bundled language a text is written in, or null when that is not clear.
 * Null is a normal answer: a language outside the bundled ones, or thin evidence, is never guessed at.
 */

/** Words that mark one bundled language; one that a neighbour (Portuguese, Italian, Dutch, ...) shares is left out. */
const MARKERS: Readonly<Record<string, ReadonlySet<string>>> = {
  en: new Set("the and with that this these those not you your please should would could only when what which then before after anything because while from into until every are has but if it's i'm don't doesn't isn't aren't can't won't didn't".split(" ")),
  // Also without diacritics, the way many people type.
  vi: new Set("cho thêm của và không thì là này nhé nha em anh chị bạn mình tôi giúp lại được để rồi với trong một những các nhưng đang sửa lỗi kiểm chạy thử hãy làm gì nào hỏi khong duoc cua giup nhe voi lam chay dang loi".split(" ")),
  de: new Set("der das und nicht bitte für ist eine einen auf wir ich aber wenn auch nur oder werden wird sich zum zur bei kein keine".split(" ")),
  fr: new Set("pas pour dans une avec sur vous mais cette est sont aux être sans aussi leur quand".split(" ")),
  es: new Set("el los las y pero esto eso muy también cuando donde sin hay ahora hasta hacer".split(" ")),
};

/** Request verbs that back up one English marker, and only as the first word: developers borrow them everywhere. */
const ENGLISH_VERBS = new Set("add change check fix keep make move remove rename review run show test update use write".split(" "));

const MIN_MARKERS = 2;
/** Markers among all words; below it a long text in another language only happens to hold some. */
const MIN_SHARE = 0.08;
const MIN_CJK_CHARACTERS = 4;

/** Letters only Vietnamese uses among the bundled languages. */
const VIETNAMESE_ONLY = /[ăđơưạ-ỹ]/i;
const ACCENTED = /[^\x00-\x7F]/;
const ACCENTED_LETTER = /(?![A-Za-z])\p{L}/u;
/** Characters Japanese does not write: Han alone may also be a Japanese heading. */
const CHINESE_ONLY = /[们这个为说对时过还让给请问题错误页档测试检报级络现设计认证务单开关动运录两进换变处实击钮户订购发应该么吗呢吧你您她哪這們嗎麼檔檢]/;

/** Code, paths, links and quoted text say nothing about the language around them. */
function proseOf(text: string): string {
  return text
    .normalize("NFC")
    .replace(/’/g, "'")
    .replace(/```[\s\S]*?```|`[^`]*`|"[^"]*"|“[^“”]*”|«[^«»]*»|「[^「」]*」/g, " ")
    .replace(/(?<![\w.~-])[\w.~-]*[/\\][\w./\\~:?#=&%-]+/g, " ");
}

const count = (text: string, pattern: RegExp): number => (text.match(pattern) ?? []).length;

interface Evidence {
  readonly id: string;
  /** Different markers found. */
  readonly markers: number;
  /** Words of the text that are markers. */
  readonly words: number;
}

function evidenceFor(id: string, words: readonly string[]): Evidence {
  const markers = MARKERS[id]!;
  const hits = words.filter((word) => markers.has(word));
  // One Vietnamese marker beside a letter no other language has makes every accented word count.
  const vietnamese = id === "vi" && hits.length > 0 && words.some((word) => VIETNAMESE_ONLY.test(word));
  const found = vietnamese ? words.filter((word) => markers.has(word) || ACCENTED.test(word)) : hits;
  const backed = id === "en" && hits.length > 0 && ENGLISH_VERBS.has(words[0]!) ? 1 : 0;
  return { id, markers: new Set(found).size + backed, words: found.length + backed };
}

export function detectLanguage(text: string): string | null {
  const prose = proseOf(text);
  const latin = count(prose, /\p{Script=Latin}/gu);
  const hiragana = count(prose, /[\u3040-\u309F]/g);
  const katakana = count(prose, /[\u30A0-\u30FF]/g);
  const hangul = count(prose, /[\uAC00-\uD7AF]/g);
  const han = count(prose, /[\u4E00-\u9FFF]/g);
  const cjk = hiragana + katakana + hangul + han;
  const others = count(prose, /\p{L}/gu) - latin - cjk;
  if (2 * others > latin + 2 * cjk) return null;
  // One such character carries about as much as two Latin letters.
  if (2 * cjk > latin) {
    if (cjk < MIN_CJK_CHARACTERS) return null;
    if (hangul > cjk - hangul) return "ko";
    const chinese = CHINESE_ONLY.test(prose);
    // Hiragana carries Japanese grammar; katakana alone may be a name inside Chinese.
    if (hiragana > 0) return chinese ? null : "ja";
    return chinese && katakana + hangul === 0 ? "zh" : null;
  }

  const words = prose.toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? [];
  const [best, next] = Object.keys(MARKERS)
    .map((id) => evidenceFor(id, words))
    .sort((a, b) => b.markers - a.markers);
  if (best === undefined || next === undefined) return null;
  if (best.markers < MIN_MARKERS || best.markers < 2 * next.markers || best.words < MIN_SHARE * words.length) return null;
  // Foreign letters inside the prose make a mixed text: leave it to the contract's rule.
  const mixed = cjk + others > 0 || (best.id === "en" ? ACCENTED_LETTER : VIETNAMESE_ONLY).test(prose);
  return best.id !== "vi" && mixed ? null : best.id;
}

const DETECTED: ReadonlySet<string> = new Set([...Object.keys(MARKERS), "ja", "ko", "zh"]);

/** True only when the text is clearly in another language than `id`; a language this module cannot tell never is. */
export function isInAnotherLanguage(text: string, id: string): boolean {
  const found = DETECTED.has(id) ? detectLanguage(text) : null;
  return found !== null && found !== id;
}
