import { describe, expect, it } from "vitest";
import { detectLanguage } from "../../server/rewrite-engine/draft-language.js";
import { validateRewriteOutput } from "../../server/rewrite-engine/output-validator.js";
import { findTurnedRole } from "../../server/rewrite-engine/role-guard.js";
import { findMissingProtectedLiterals } from "../../shared/protected-literals.js";

const fill = (unit: string, length: number): string => unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
const LONGEST_DRAFT = 50_000;
const LONGEST_OUTPUT = 20_000;
const RUNS = 5;
/** Five runs take a few milliseconds each when a check reads the text once, and 365 or more when it rereads it. */
const LIMIT_MS = 300;

function elapsed(run: () => void): number {
  const start = performance.now();
  for (let i = 0; i < RUNS; i += 1) run();
  return performance.now() - start;
}

describe("the time of every check on the longest draft", () => {
  it.each([
    ["ordinary characters without a slash", "a"],
    ["dots", "."],
    ["names joined by dashes", "a-"],
    ["unclosed curly quotes", "“"],
    ["unclosed corner quotes", "「"],
    ["unclosed guillemets", "«"],
    ["unclosed code fences", "```"],
    ["broken inline code", "` ``"],
    ["inline code", "`a` "],
    ["tool names on one line", "Read "],
    ["model names on one line", "opus "],
    ["spaces", " "],
    ["line breaks", "anh\n"],
    ["requests between people", "em xem giúp anh, báo cho em "],
  ])("does not grow faster than the draft: %s", (_name, unit) => {
    const draft = fill(unit, LONGEST_DRAFT);
    const people = fill(`em làm giúp anh, báo cho em ${draft}`, LONGEST_DRAFT);
    expect(elapsed(() => detectLanguage(draft)), "language").toBeLessThan(LIMIT_MS);
    expect(elapsed(() => findMissingProtectedLiterals(draft, "")), "literals").toBeLessThan(LIMIT_MS);
    expect(elapsed(() => findTurnedRole(people, people)), "people").toBeLessThan(LIMIT_MS);
  });

  it.each([
    ["Chinese", "以下是", "改写"],
    ["Japanese", "以下", "改善"],
    ["Spanish", "aquí tienes ", "prompt "],
    ["French", "voici la ", "version "],
  ])("does not grow faster than the answer: a line like a %s preface", (_name, opener, unit) => {
    const output = opener + fill(unit, LONGEST_OUTPUT - opener.length);
    expect(elapsed(() => validateRewriteOutput({ originalPrompt: "x", output }))).toBeLessThan(LIMIT_MS);
  });
});
