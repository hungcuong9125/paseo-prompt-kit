/**
 * Finds a rewrite that turned the people of a Vietnamese draft round. Only drafts that
 * address people as anh/chị with em are read; anything it cannot tell apart passes.
 */
export type TurnedRole = "author_word" | "favour" | "report";

const word = (alternatives: string): string => `(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`;

const KIN = word("anh|chị|em");
/** One to four words of a clause, none of them a term of address. */
const BETWEEN = `(?:(?!${KIN})[\\p{L}\\p{N}]+\\s+)`;
const FAVOUR = new RegExp(`(${KIN})\\s+(${BETWEEN}{1,4})(?:giúp|thay|hộ)\\s+(?:cho\\s+)?(${KIN})`, "giu");
/** Words around a verb that do not say what is done. */
const HELPER_WORDS = new Set("sẽ đã đang vẫn cũng hãy cứ phải cần nhớ lại tiếp luôn".split(" "));
const REPORT = new RegExp(`${word("báo")}\\s+${BETWEEN}{0,4}?(?:cho|với)\\s+(${KIN})`, "giu");
/** Any way a draft may already send something to a person. */
const SENT = new RegExp(`${word("báo|gửi|nhắn|gọi|hỏi|đưa|nói|trả lời|xác nhận")}\\s+${BETWEEN}{0,6}(${KIN})`, "giu");
const OTHER_AUTHOR_WORD = new RegExp(word("tôi|tớ"), "iu");
const ANY_AUTHOR_WORD = new RegExp(word("tôi|tớ|mình"), "iu");

/** Drops anh/chị/em where they name a third person ("anh Tú", "chị ấy") or a group ("anh em"). */
function addressOnly(text: string): string {
  return text
    .normalize("NFC")
    .replace(new RegExp(`${word("anh em|chị em|anh chị em|anh chị")}`, "giu"), "họ")
    .replace(/(?<!\p{L})(?:[Aa]nh|[Cc]hị|[Ee]m)\s+(?=\p{Lu})/gu, "")
    .replace(new RegExp(`${word("anh|chị|em")}\\s+${word("ấy|ta|kia")}`, "giu"), "họ")
    .replace(new RegExp(`${word("các|mấy|những|hai|bọn")}\\s+${KIN}`, "giu"), "họ");
}

interface Favour {
  readonly doer: string;
  readonly receiver: string;
  readonly deed: ReadonlySet<string>;
}

function favours(text: string): Favour[] {
  return [...text.matchAll(FAVOUR)].map((found) => ({
    doer: found[1]!.toLowerCase(),
    receiver: found[3]!.toLowerCase(),
    deed: new Set(found[2]!.toLowerCase().split(/\s+/).filter((part) => part !== "" && !HELPER_WORDS.has(part))),
  }));
}

/** One deed names the other, whole ("trực" and "trực tiếp"); a shared verb alone is not enough. */
function sameDeed(a: Favour, b: Favour): boolean {
  const [small, large] = a.deed.size <= b.deed.size ? [a.deed, b.deed] : [b.deed, a.deed];
  return small.size > 0 && [...small].every((part) => large.has(part));
}

function people(text: string, pattern: RegExp): Set<string> {
  return new Set([...text.matchAll(pattern)].map((found) => found[1]!.toLowerCase()));
}

/** The first role the output turned round, or null. */
export function findTurnedRole(draft: string, output: string): TurnedRole | null {
  const before = addressOnly(draft);
  const after = addressOnly(output);
  const terms = people(before, new RegExp(`(${KIN})`, "giu"));
  if (!terms.has("em") || terms.size < 2) return null;

  if (!ANY_AUTHOR_WORD.test(before) && OTHER_AUTHOR_WORD.test(after)) return "author_word";

  const asked = favours(before);
  for (const now of favours(after)) {
    if (now.doer === now.receiver) continue;
    const same = asked.filter((then) => sameDeed(then, now));
    const turned = same.some((then) => then.doer === now.receiver && then.receiver === now.doer);
    if (turned && !same.some((then) => then.doer === now.doer && then.receiver === now.receiver)) return "favour";
  }

  // A report added for someone else may be fair; one taken from its receiver is not.
  const sentBefore = people(before, SENT);
  const sentAfter = people(after, SENT);
  const moved = [...people(before, REPORT)].some((receiver) => !sentAfter.has(receiver));
  if (moved && [...people(after, REPORT)].some((receiver) => !sentBefore.has(receiver))) return "report";
  return null;
}
