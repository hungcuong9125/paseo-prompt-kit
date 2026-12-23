import { describe, expect, it } from "vitest";
import { detectLanguage, isInAnotherLanguage } from "../../server/rewrite-engine/draft-language.js";
import { validateRewriteOutput } from "../../server/rewrite-engine/output-validator.js";
import { EVAL_CASES } from "../eval/cases.js";

describe("the language of a draft", () => {
  it.each([
    ["en", "review the checkout flow for bugs, report only; don't fix anything"],
    ["en", 'change the button text to "Đăng nhập" please'],
    ["vi", "em xem lại giúp anh phần thanh toán, don't change the DB schema"],
    ["vi", "sua loi dang nhap cho toi, dung doi api"],
    ["ja", "注文一覧にページネーションを追加して、don't change DB schema"],
    ["ko", "로그인 페이지를 고쳐 주세요, don't change the API"],
    ["zh", "登录页面又坏了，帮我看看"],
    ["de", "bitte den Fehler beheben, aber nicht das Schema ändern"],
    ["fr", "corrige le bug de connexion mais ne change pas l'API"],
    ["es", "corrige el error del login, pero no toques la API"],
  ])("is %s for: %s", (id, draft) => expect(detectLanguage(draft)).toBe(id));

  // Fails if a guess replaces "unclear": a wrong name would force the wrong language on the rewrite.
  it.each([
    "fix login bug",
    "`npm run gate`",
    "rename the label Đăng nhập to Login",
    "translate the label ログイン to English",
    "đổi text nút thành Please try again when you have time",
  ])("is left open for: %s", (draft) => expect(detectLanguage(draft)).toBeNull());
});

describe("a rewrite in another language than the one asked for", () => {
  const draft = "review the checkout flow for bugs, report only; don't fix anything";
  const vietnamese = "Hãy xem xét lại quy trình thanh toán để tìm lỗi. Chỉ báo cáo, không sửa bất cứ điều gì.";

  // Fails if an English draft can come back in Vietnamese again.
  it("is refused, and the draft kept", () => {
    expect(validateRewriteOutput({ originalPrompt: draft, output: vietnamese, answerLanguage: "en" })).toMatchObject({
      ok: false,
      reason: "wrong_language",
    });
  });

  it("is let through when that language was chosen", () => {
    expect(validateRewriteOutput({ originalPrompt: draft, output: vietnamese, answerLanguage: "vi" }).ok).toBe(true);
  });

  // Fails if a draft that was to be translated can come back untranslated.
  it("is refused when the chosen language was ignored", () => {
    const own = "Em kiểm tra lại giúp anh một lượt nhé. Anh phải ra ngoài nên giao lại cho em.";
    expect(validateRewriteOutput({ originalPrompt: own, output: own, answerLanguage: "ko" })).toMatchObject({ reason: "wrong_language" });
  });

  it("is never claimed for a language it cannot tell", () => {
    expect(isInAnotherLanguage(vietnamese, "xx")).toBe(false);
  });

  it.each(EVAL_CASES.map((entry) => [entry.id, entry] as const))(
    "does not refuse the faithful rewrite of %s",
    (_id, entry) => {
      const checked = validateRewriteOutput({ originalPrompt: entry.draft, output: entry.pass, answerLanguage: entry.outputLanguage ?? detectLanguage(entry.draft) });
      expect(checked.ok).toBe(true);
    },
  );
});
