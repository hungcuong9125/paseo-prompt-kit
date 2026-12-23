import { describe, expect, it } from "vitest";
import { findTurnedRole } from "../../server/rewrite-engine/role-guard.js";
import { validateRewriteOutput } from "../../server/rewrite-engine/output-validator.js";
import { EVAL_CASES } from "../eval/cases.js";

const DRAFT =
  "Em sẽ trực giúp anh tới 5h chiều nhé, giờ anh phải ra ngoài nên giao lại cho em. mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em.";

describe("a rewrite that turns the draft's people round", () => {
  // Fails if a promise turned round, a report sent elsewhere or a replaced "anh" reaches the Composer.
  it.each([
    ["favour", "Anh sẽ trực giúp em tới 5h chiều nhé. Giờ anh phải ra ngoài nên giao lại cho em. Mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em."],
    ["report", "Em sẽ trực giúp anh tới 5h chiều nhé. Giờ anh phải ra ngoài nên giao lại cho em. Mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho anh."],
    ["author_word", "Em trực tới 5h chiều nhé. Giờ tôi phải ra ngoài nên giao lại cho em. Mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em."],
  ])("is refused: %s", (kind, output) => {
    expect(findTurnedRole(DRAFT, output)).toBe(kind);
    expect(validateRewriteOutput({ originalPrompt: DRAFT, output })).toMatchObject({
      ok: false,
      reason: "turned_roles",
      error: { code: "generation_failed" },
    });
  });

  // Fails if the check starts refusing rewrites that keep the roles.
  it.each(EVAL_CASES.map((entry) => [entry.id, entry] as const))("lets the faithful rewrite of %s through", (_id, entry) => {
    expect(findTurnedRole(entry.draft, entry.pass)).toBeNull();
  });

  it.each([
    ["a favour in each direction", "em viết test giúp anh, anh duyệt PR giúp em", "Em viết test giúp anh. Anh duyệt PR giúp em."],
    ["a named third person", "em xem lại giúp anh, anh Tú báo gì thì báo lại cho em nhé", "Em xem lại giúp anh. Anh Tú báo gì thì báo lại cho em nhé."],
    ["a report the draft words differently", "em chạy test giúp anh, bạn nào xong báo cho em, tối nhắn anh", "Em chạy test giúp anh. Bạn nào xong thì báo cho em. Tối em báo lại cho anh."],
    ["a draft without terms of address", "hỏi khách rồi báo lại", "Hỏi khách rồi báo lại cho tôi."],
    ["another output language", DRAFT, "I have to step out. Message the ones still running and have them report to you."],
  ])("does not refuse %s", (_name, draft, output) => {
    expect(findTurnedRole(draft, output)).toBeNull();
  });
});
