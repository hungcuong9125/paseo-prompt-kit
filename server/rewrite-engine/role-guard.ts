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

const linesOf = (text: string): string[][] =>
  text.normalize("NFC").split("\n").map((line) => line.split(/\s+/).filter((part) => part !== ""));

const CAPITAL = /^\p{Lu}/u;
/** Words whose object may stand at the start of the next line ("báo cho", then "anh"). */
const WANTS_OBJECT = new RegExp(`^${word("cho|với|giúp|thay|hộ|báo|gửi|nhắn|gọi|hỏi|đưa|nói|lời|nhận|lại")}$`, "iu");
const STARTS_WITH_KIN = new RegExp(`^${KIN}`, "iu");

/** Neighbouring words that either text holds on one line: a break between them is only wrapping. */
function neighbours(texts: readonly string[][][]): ReadonlySet<string> {
  const pairs = new Set<string>();
  for (const line of texts.flat()) line.slice(1).forEach((next, at) => pairs.add(`${line[at]} ${next}`));
  return pairs;
}

/** One line of text, with a full stop where a line break ended a sentence. */
function unwrapped(lines: readonly string[][], together: ReadonlySet<string>): string {
  let text = "";
  let last = "";
  let blank = false;
  for (const line of lines) {
    const first = line[0];
    if (first === undefined) {
      blank = true;
      continue;
    }
    const opens = blank || CAPITAL.test(first) || (STARTS_WITH_KIN.test(first) && !WANTS_OBJECT.test(last));
    const wrapped = together.has(`${last} ${first}`) || !opens;
    text += `${text === "" ? "" : wrapped ? " " : ". "}${line.join(" ")}`;
    last = line[line.length - 1]!;
    blank = false;
  }
  return text;
}

/** Drops anh/chị/em where they name a third person ("anh Tú", "chị ấy") or a group ("anh em"). */
function addressOnly(text: string): string {
  return text
    .replace(new RegExp(`${word("anh em|chị em|anh chị em|anh chị")}`, "giu"), "họ")
    .replace(new RegExp(`(?<!\\p{L})(?:[Aa]nh|[Cc]hị|[Ee]m)\\s+(?=\\p{Lu})(?!(?:Anh|Chị|Em)(?!\\p{L}))`, "gu"), "")
    .replace(new RegExp(`${word("anh|chị|em")}\\s+${word("ấy|ta|kia")}`, "giu"), "họ")
    .replace(new RegExp(`${word("các|mấy|những|hai|bọn")}\\s+${KIN}`, "giu"), "họ");
}

interface Favour {
  readonly doer: string;
  readonly receiver: string;
  /** At most four words. */
  readonly deed: readonly string[];
}

function favours(text: string): Favour[] {
  return [...text.matchAll(FAVOUR)].map((found) => ({
    doer: found[1]!.toLowerCase(),
    receiver: found[3]!.toLowerCase(),
    deed: [...new Set(found[2]!.toLowerCase().split(/\s+/).filter((part) => part !== "" && !HELPER_WORDS.has(part)))].sort(),
  }));
}

/** Every choice of one or more words of a deed. */
const partsOf = (deed: readonly string[]): string[] =>
  deed.reduce<string[]>((parts, next) => [...parts, next, ...parts.map((part) => `${part} ${next}`)], []);

/**
 * Who does a deed for whom in `asked`. One deed names the other, whole ("trực" and "trực tiếp");
 * a shared verb alone is not enough. Looked up by words, so a long draft is not read again per favour.
 */
function directionsIn(asked: readonly Favour[]): (deed: readonly string[]) => ReadonlySet<string> {
  const whole = new Map<string, Set<string>>();
  const within = new Map<string, Set<string>>();
  const add = (index: Map<string, Set<string>>, key: string, direction: string): void => {
    index.set(key, (index.get(key) ?? new Set()).add(direction));
  };
  for (const { doer, receiver, deed } of asked) {
    add(whole, deed.join(" "), `${doer} ${receiver}`);
    for (const part of partsOf(deed)) add(within, part, `${doer} ${receiver}`);
  }
  return (deed) => new Set([...(within.get(deed.join(" ")) ?? []), ...partsOf(deed).flatMap((part) => [...(whole.get(part) ?? [])])]);
}

function people(text: string, pattern: RegExp): Set<string> {
  return new Set([...text.matchAll(pattern)].map((found) => found[1]!.toLowerCase()));
}

/** The first role the output turned round, or null. */
export function findTurnedRole(draft: string, output: string): TurnedRole | null {
  const texts = [linesOf(draft), linesOf(output)] as const;
  const together = neighbours(texts);
  const before = addressOnly(unwrapped(texts[0], together));
  const after = addressOnly(unwrapped(texts[1], together));
  const terms = people(before, new RegExp(`(${KIN})`, "giu"));
  if (!terms.has("em") || terms.size < 2) return null;

  if (!ANY_AUTHOR_WORD.test(before) && OTHER_AUTHOR_WORD.test(after)) return "author_word";

  const directionsOf = directionsIn(favours(before));
  for (const { doer, receiver, deed } of favours(after)) {
    if (doer === receiver) continue;
    const asked = directionsOf(deed);
    if (asked.has(`${receiver} ${doer}`) && !asked.has(`${doer} ${receiver}`)) return "favour";
  }

  // A report added for someone else may be fair; one taken from its receiver is not.
  const sentBefore = people(before, SENT);
  const sentAfter = people(after, SENT);
  const moved = [...people(before, REPORT)].some((receiver) => !sentAfter.has(receiver));
  if (moved && [...people(after, REPORT)].some((receiver) => !sentBefore.has(receiver))) return "report";
  return null;
}
