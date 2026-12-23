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
    ["a favour returned with the same verb", "em viết test giúp anh, anh viết doc hộ nhé", "Em viết test giúp anh. Anh viết doc hộ em nhé."],
    ["a report the draft words differently", "em chạy test giúp anh, bạn nào xong báo cho em, tối nhắn anh", "Em chạy test giúp anh. Bạn nào xong thì báo cho em. Tối em báo lại cho anh."],
    ["a draft without terms of address", "hỏi khách rồi báo lại", "Hỏi khách rồi báo lại cho tôi."],
  ])("does not refuse %s", (_name, draft, output) => {
    expect(findTurnedRole(draft, output)).toBeNull();
  });

  // Fails if translating on purpose is taken for turning the people round.
  it.each([
    ["en", "I will be out from now on, so I leave it to you. You keep watch for me until 5 pm. Message the ones still running and have them report to you."],
    ["ja", "これから外出するので、あとは任せます。17時まで私の代わりに見ていてください。まだ作業中の人には、そちらに報告するよう伝えてください。"],
    ["ko", "저는 지금 나가야 해서 맡길게요. 오후 5시까지 저 대신 봐 주세요. 아직 작업 중인 분들께는 그쪽으로 보고하라고 전해 주세요."],
    ["zh", "我现在要出去，就交给你了。请替我值班到下午5点。还在跑的人，请让他们向你汇报。"],
    ["de", "Ich muss jetzt los und übergebe an dich. Du hältst bis 17 Uhr für mich die Stellung. Die anderen sollen dir berichten."],
    ["fr", "Je dois sortir, je te laisse la suite. Tu assures la garde pour moi jusqu'à 17 h. Les autres te font leur rapport."],
    ["es", "Tengo que salir, así que te lo dejo. Tú haces la guardia por mí hasta las 17 h. Que los demás te informen a ti."],
  ])("does not refuse an anh/em draft rewritten into %s", (id, output) => {
    expect(validateRewriteOutput({ originalPrompt: DRAFT, output, answerLanguage: id }).ok).toBe(true);
  });
});

describe("a draft written by em to anh", () => {
  // Fails if the check assumes that anh is always the one speaking.
  it.each([
    [
      "asks anh to stand in",
      "Anh sẽ trông hộ em tới 3h chiều nhé, giờ em phải đi họp nên nhờ anh. bạn Minh còn chạy job thì anh nhắn, bảo bạn ấy báo lại cho anh. xem lại giúp em 1 lượt nữa.",
      "Anh sẽ trông hộ em tới 3h chiều nhé, vì giờ em phải đi họp nên nhờ anh. Nếu bạn Minh còn chạy job, anh nhắn bảo bạn ấy báo lại cho anh. Anh xem lại giúp em 1 lượt nữa.",
    ],
    [
      "helped anh and asks for help back",
      "em sửa giúp anh phần login rồi, anh xem lại hộ nhé, xong anh cho em biết",
      "Em sửa giúp anh phần login rồi. Anh xem lại hộ em nhé. Xong anh báo lại cho em.",
    ],
    [
      "promises tests and a report",
      "anh ơi tối nay em viết test, bạn Lan xong thì báo lại cho anh, em cũng báo anh sau",
      "Anh ơi, tối nay em viết test. Bạn Lan xong thì báo lại cho anh. Em cũng sẽ báo lại cho anh sau.",
    ],
  ])("is let through when it %s", (_name, draft, output) => {
    expect(findTurnedRole(draft, output)).toBeNull();
  });

  it("is still refused when the roles are turned", () => {
    expect(findTurnedRole("Anh sẽ trông hộ em tới 3h nhé, em đi họp.", "Em sẽ trông hộ anh tới 3h nhé, em đi họp.")).toBe("favour");
  });
});
