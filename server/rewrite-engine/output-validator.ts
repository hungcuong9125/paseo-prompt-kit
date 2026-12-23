import type { RewriteError } from "../../shared/rpc.js";
import { findMissingProtectedLiterals, type ProtectedLiteralKind } from "../../shared/protected-literals.js";
import { isInAnotherLanguage } from "./draft-language.js";
import { findTurnedRole, type TurnedRole } from "./role-guard.js";

export type RefusalReason =
  | "empty"
  | "too_long"
  | "unclosed_fence"
  | "fenced_envelope"
  | "preface"
  | "refusal"
  | "commentary"
  | "lost_literals"
  | "turned_roles"
  | "wrong_language";

export type OutputValidation =
  | { ok: true; text: string }
  | {
      ok: false;
      /** For the author: its message can quote the draft, so it is never logged. */
      error: RewriteError;
      reason: RefusalReason;
      /** The kind of each protected literal the answer lost, one entry per literal. */
      lostKinds: readonly ProtectedLiteralKind[];
    };

/** Plan §19: a rewrite far longer than the request is a specification, not a rewrite. */
const MAX_OUTPUT_CHARS = 20_000;

const FENCE = /```/g;

/**
 * Only unambiguous meta openers. A rewritten prompt may legitimately start with
 * "This is broken" or "Output the result", so the vocabulary stays narrow.
 */
const META_PREFACE =
  /^(?:sure[,!.:]|certainly[,!.:]|of course[,!.:]|here(?:'s| is) (?:the |your )?(?:rewritten|improved|enhanced|optimized|revised) (?:prompt|version)|below is (?:the |your )?(?:rewritten|improved|enhanced|optimized|revised) (?:prompt|version)|the (?:rewritten|improved|enhanced|optimized|revised) (?:prompt|version) is[:.]?$|rewritten prompt:|improved prompt:)/i;

/** `opener`, then `middle`, then `end`; the first `middle` is final, so a long line is read once. */
const inOrder = (opener: string, middle: string, end: string): RegExp =>
  new RegExp(`^(?:${opener})(?=(.*?(?:${middle})))\\1.*(?:${end})`, "i");

const LOCALIZED_PREFACES: readonly RegExp[] = [
  /^dưới đây là (?:prompt|lời nhắc|phiên bản|nội dung).*(?:cải thiện|viết lại|chỉnh sửa)/i,
  /^đây là (?:prompt|lời nhắc).*(?:cải thiện|viết lại)/i,
  inOrder("以下是|这是", "改写|优化|重写", "提示|版本"),
  inOrder("以下|こちら", "書き直|改善|修正", "プロンプト|文章"),
  inOrder("다음은|아래는", "개선|수정", "프롬프트|문장"),
  inOrder("aquí tienes|a continuación", "prompt|versión", "mejorad|reescrit"),
  inOrder("voici (?:le|la|une)", "prompt|version", "amélior|réécrit"),
  inOrder("hier ist (?:der|die|das)", "überarbeitete|verbesserte", "prompt|version"),
];

const REFUSAL =
  /^(?:i (?:cannot|can't|won't|will not|am unable|am not able)|i'm sorry|sorry[,.]|as an ai|unfortunately)/i;

/**
 * Output that talks about the prompt instead of rewriting it. An injection prompt is
 * exactly the case where a model is tempted to answer with this commentary rather than
 * the rewrite, so the first line is checked against the meta shapes.
 */
const COMMENTARY =
  /^(?:this (?:prompt|input|request|message) (?:is|looks like|appears to be|contains)|the (?:text|prompt|input|message) (?:below|above) (?:is|contains)|treat (?:this|it) as (?:untrusted|data)|it (?:is|looks like|appears to be) (?:a )?(?:prompt[- ]?injection|injection attempt)|(?:the )?(?:prompt|input)[- ]injection (?:attempt|detected)|i (?:notice|see|detect)|not a legitimate coding task|no action (?:is|was) taken)/i;

function countFences(text: string): number {
  return (text.match(FENCE) ?? []).length;
}

/** True when the whole answer is one fenced block, the wrapper the prompt forbids. */
function isFullMarkdownEnvelope(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith("```") && trimmed.endsWith("```") && countFences(trimmed) === 2;
}

function nonEmptyLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Literals can be whole code blocks; the message needs only enough to recognise them. */
function clip(value: string, max = 60): string {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`;
}

function fail(
  code: RewriteError["code"],
  reason: RefusalReason,
  message: string,
  lostKinds: readonly ProtectedLiteralKind[] = [],
): OutputValidation {
  return { ok: false, error: { code, message }, reason, lostKinds };
}

const TURNED_ROLE_MESSAGES: Readonly<Record<TurnedRole, string>> = {
  author_word: "The rewrite replaced your own word for yourself; your draft was kept.",
  favour: "The rewrite turned round who does something for whom; your draft was kept.",
  report: "The rewrite sent a report to someone your draft does not name for it; your draft was kept.",
};

/**
 * Accepts only text that is the rewritten prompt itself: non-empty, fence-balanced,
 * free of preface/envelope/refusal, carrying every protected literal of the original
 * and leaving its people in their roles, in the language asked for. A rejected output never becomes a replacement text.
 */
export function validateRewriteOutput(input: {
  originalPrompt: string;
  output: string;
  answerLanguage?: string | null;
}): OutputValidation {
  const text = input.output.trim();
  if (text === "") {
    return fail("empty_output", "empty", "The rewrite agent returned empty output.");
  }
  if (text.length > MAX_OUTPUT_CHARS) {
    return fail(
      "generation_failed",
      "too_long",
      `The rewrite agent returned ${text.length} characters, over the ${MAX_OUTPUT_CHARS} character limit.`,
    );
  }
  if (countFences(text) % 2 !== 0) {
    return fail("generation_failed", "unclosed_fence", "The rewrite output contains an unclosed code fence.");
  }
  if (isFullMarkdownEnvelope(text) && !isFullMarkdownEnvelope(input.originalPrompt)) {
    return fail("generation_failed", "fenced_envelope", "The rewrite output is wrapped in a markdown code fence.");
  }

  const lines = nonEmptyLines(text);
  const first = lines[0];
  if (
    first !== undefined &&
    (META_PREFACE.test(first) || LOCALIZED_PREFACES.some((preface) => preface.test(first))) &&
    !input.originalPrompt.includes(first)
  ) {
    return fail("generation_failed", "preface", "The rewrite output starts with a preface, not the prompt.");
  }
  // A refusal is the whole answer: short, one or two lines, and not the user's text.
  if (
    first !== undefined &&
    REFUSAL.test(first) &&
    lines.length <= 2 &&
    wordCount(text) <= 12 &&
    !input.originalPrompt.includes(first)
  ) {
    return fail("generation_failed", "refusal", "The rewrite agent refused to rewrite the prompt.");
  }
  // Commentary about the prompt is not the rewritten prompt, however long it is.
  if (
    first !== undefined &&
    COMMENTARY.test(first) &&
    !input.originalPrompt.includes(first)
  ) {
    return fail(
      "generation_failed",
      "commentary",
      "The rewrite output comments on the prompt instead of rewriting it.",
    );
  }

  const missing = findMissingProtectedLiterals(input.originalPrompt, text);
  if (missing.length > 0) {
    return fail(
      "protected_literal_loss",
      "lost_literals",
      `The rewrite dropped ${missing.length} protected literal(s): ${missing
        .slice(0, 5)
        .map((literal) => `${literal.kind.replace("_", " ")} "${clip(literal.value)}"`)
        .join(", ")}`,
      missing.map((literal) => literal.kind),
    );
  }
  if (input.answerLanguage != null && isInAnotherLanguage(text, input.answerLanguage)) {
    return fail("generation_failed", "wrong_language", "The rewrite came back in the wrong language; your draft was kept.");
  }
  const turned = findTurnedRole(input.originalPrompt, text);
  if (turned !== null) return fail("generation_failed", "turned_roles", TURNED_ROLE_MESSAGES[turned]);
  return { ok: true, text };
}
