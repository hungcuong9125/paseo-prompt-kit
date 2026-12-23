/**
 * Finds a rewrite that turned the people of a Vietnamese draft round. Only drafts that
 * address people as anh/chị with em are read; anything it cannot tell apart passes.
 */
export type TurnedRole = "author_word" | "favour" | "report";

const word = (alternatives: string): string => `(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`;

const KIN = word("anh|chị|em");
/** One to four words of a clause, none of them a term of address. */
const BETWEEN = `(?:(?!${KIN})[\\p{L}\\p{N}]+\\s+)`;
const FAVOUR = new RegExp(`(${KIN})\\s+${BETWEEN}{1,4}(?:giúp|thay|hộ)\\s+(?:cho\\s+)?(${KIN})`, "giu");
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

function favours(text: string): Set<string> {
  return new Set([...text.matchAll(FAVOUR)].map((found) => `${found[1]}>${found[2]}`.toLowerCase()));
}

function receivers(text: string, pattern: RegExp): Set<string> {
  return new Set([...text.matchAll(pattern)].map((found) => found[1]!.toLowerCase()));
}

/** The first role the output turned round, or null. */
export function findTurnedRole(draft: string, output: string): TurnedRole | null {
  const before = addressOnly(draft);
  const after = addressOnly(output);
  const terms = receivers(before, new RegExp(`(${KIN})`, "giu"));
  if (!terms.has("em") || terms.size < 2) return null;

  if (!ANY_AUTHOR_WORD.test(before) && OTHER_AUTHOR_WORD.test(after)) return "author_word";

  const favoursBefore = favours(before);
  for (const favour of favours(after)) {
    const [doer, receiver] = favour.split(">");
    if (doer !== receiver && !favoursBefore.has(favour) && favoursBefore.has(`${receiver}>${doer}`)) return "favour";
  }

  if (receivers(before, REPORT).size > 0) {
    const sentBefore = receivers(before, SENT);
    for (const receiver of receivers(after, REPORT)) if (!sentBefore.has(receiver)) return "report";
  }
  return null;
}
