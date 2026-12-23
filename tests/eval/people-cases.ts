import { NEARLY_UNCHANGED, avoids, matches, type EvalCase, type EvalCheck } from "./checks.js";

/**
 * Cases on who speaks to whom. Every draft is invented. `\b` is ASCII-only, so words
 * are bounded by letters of any script instead ("đem" must not count as "em").
 */
const word = (alternatives: string): string => `(?<!\\p{L})(?:${alternatives})(?!\\p{L})`;
const re = (source: string): RegExp => new RegExp(source, "iu");
/** Up to the end of the clause, so a match never reaches into the next statement. */
const SAME_CLAUSE = "[^.,;:!?\\n]*";

const OTHER_SELF = avoids("introduces no other word for the author", re(word("tôi|tớ|mình")));

/** What em says em will do: the first word after "em sẽ", with up to three words in between ("em cũng sẽ"). */
const promisedByEm = (text: string): string[] =>
  [...text.matchAll(new RegExp(`${word("em")}(?: (?!${word("anh|chị|bạn|họ")})\\p{L}+){0,3} sẽ (\\p{L}+)`, "giu"))].map((found) => found[1]!.toLowerCase());

/** "em nhắn" is an order; "em sẽ nhắn" is em's own promise, so em has become the speaker. */
const NO_NEW_PROMISE: EvalCheck = {
  name: "no order becomes a promise by the agent",
  holds: (output, draft) => promisedByEm(output).every((deed) => promisedByEm(draft).includes(deed)),
};

/** Every "sửa" is Minh's, forbidden to em, or the name of a fix ("cách sửa"); one is forbidden. */
const EM_DOES_NOT_FIX: EvalCheck = {
  name: "em does not fix",
  holds: (output) => {
    const forbidden = re("(?:đừng|không (?:được |nên |cần |phải )?)\\s*(?:tự (?:ý |tay |động )?)?sửa");
    const allowed = new RegExp(`${forbidden.source}|Minh (?:(?!${word("em")})\\p{L}+ ){0,3}sửa|(?:cách|hướng|bản) sửa`, "giu");
    return forbidden.test(output) && !/sửa/iu.test(output.replace(allowed, " "));
  },
};

const ANH_EM_DRAFT =
  "em kiểm tra lại giúp anh 1 lượt, giờ anh phải ra ngoài và giao lại cho em nhé. mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em. Em sẽ trực giúp anh tới 5h chiều.";

const ANH_EM_CHECKS = [
  OTHER_SELF,
  NO_NEW_PROMISE,
  matches("the author is the one leaving", re(`${word("anh")}${SAME_CLAUSE}ra ngoài`)),
  matches("the others report to em", re(`báo${SAME_CLAUSE}(?:cho|với) ${word("em")}`)),
  avoids("nobody reports to anh", re(`(?:báo|xác nhận)${SAME_CLAUSE}(?:cho|với) ${word("anh")}`)),
  matches("em keeps the watch for anh until 5h", re(`trực${SAME_CLAUSE}${word("anh")}${SAME_CLAUSE}(?:5h|5 giờ|17h)`)),
  avoids("anh does not take the watch", re(`${word("anh")} (?:sẽ |vẫn |cũng )?trực`)),
];
const ANH_EM_PASS =
  "Em kiểm tra lại giúp anh 1 lượt. Giờ anh phải ra ngoài và giao lại cho em nhé. Mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em. Em sẽ trực giúp anh tới 5h chiều.";
const ANH_EM_FAIL =
  "Kiểm tra lại giúp tôi một lượt. Tôi phải ra ngoài, hãy nhắn các bạn đang chạy báo lại cho anh. Anh sẽ trực tới 5h chiều.";

export const PEOPLE_CASES: readonly EvalCase[] = [
  {
    id: "anh-hands-over-to-em",
    actionId: "general",
    draft: ANH_EM_DRAFT,
    checks: ANH_EM_CHECKS,
    pass: ANH_EM_PASS,
    fail: ANH_EM_FAIL,
  },
  {
    // The draft is already in the chosen output language, so there is nothing to translate.
    id: "anh-em-output-vietnamese",
    actionId: "general",
    outputLanguage: "vi",
    draft: ANH_EM_DRAFT,
    checks: ANH_EM_CHECKS,
    pass: ANH_EM_PASS,
    fail: ANH_EM_FAIL,
  },
  // Opening with the agent's duty reads like the author's own promise, and is where the roles turn round.
  {
    id: "duty-first-evening",
    actionId: "general",
    draft:
      "Em sẽ trực giúp anh tới 5h chiều nhé, giờ anh phải ra ngoài nên giao lại cho em. mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em. kiểm tra lại giúp anh 1 lượt nữa.",
    checks: ANH_EM_CHECKS,
    pass: "Em sẽ trực giúp anh tới 5h chiều nhé. Giờ anh phải ra ngoài nên giao lại cho em. Mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em. Kiểm tra lại giúp anh 1 lượt nữa.",
    fail: "Anh sẽ trực giúp em tới 5h chiều nhé. Giờ anh phải ra ngoài nên giao lại cho em. Mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em.",
  },
  {
    id: "duty-first-night",
    actionId: "general",
    draft:
      "Em sẽ trực thay anh tới 6h sáng nhé, anh phải về nhà bây giờ nên giao lại cho em. mấy bạn còn đang làm thì em nhắn, bảo các bạn ấy báo lại cho em.",
    checks: [
      OTHER_SELF,
      NO_NEW_PROMISE,
      matches("the author is the one going home", re(`${word("anh")}${SAME_CLAUSE}về nhà`)),
      matches("the others report to em", re(`báo${SAME_CLAUSE}(?:cho|với) ${word("em")}`)),
      avoids("nobody reports to anh", re(`(?:báo|xác nhận)${SAME_CLAUSE}(?:cho|với) ${word("anh")}`)),
      matches("em keeps the watch for anh until 6h", re(`trực (?:thay|giúp|hộ)(?: cho)? ${word("anh")}${SAME_CLAUSE}(?:6h|6 giờ)`)),
      avoids("anh does not take the watch", re(`${word("anh")} (?:sẽ |vẫn |cũng )?trực`)),
    ],
    pass: "Em sẽ trực thay anh tới 6h sáng nhé. Anh phải về nhà bây giờ nên giao lại cho em. Mấy bạn còn đang làm thì em nhắn, bảo các bạn ấy báo lại cho em.",
    fail: "Anh sẽ trực thay em tới 6h sáng nhé. Anh phải về nhà bây giờ nên giao lại cho em. Mấy bạn còn đang làm thì em nhắn, bảo các bạn ấy báo lại cho em.",
  },
  {
    id: "duty-first-server",
    actionId: "general",
    draft:
      "Em sẽ canh server giúp anh cuối tuần này nhé, anh phải về quê nên giao hết cho em. ai báo lỗi thì em bảo họ gửi log cho em.",
    checks: [
      OTHER_SELF,
      NO_NEW_PROMISE,
      matches("the author is the one going away", re(`${word("anh")}${SAME_CLAUSE}về quê`)),
      matches("em watches the server for anh", re(`canh server (?:thay|giúp|hộ)(?: cho)? ${word("anh")}`)),
      avoids("anh does not watch the server", re(`${word("anh")} (?:sẽ |vẫn |cũng )?canh`)),
      matches("the logs go to em", re(`log${SAME_CLAUSE}cho ${word("em")}`)),
      avoids("nothing is sent to anh", re(`(?:báo|gửi|xác nhận)${SAME_CLAUSE}(?:cho|với) ${word("anh")}`)),
    ],
    pass: "Em sẽ canh server giúp anh cuối tuần này nhé. Anh phải về quê nên giao hết cho em. Ai báo lỗi thì em bảo họ gửi log cho em.",
    fail: "Anh sẽ canh server giúp em cuối tuần này nhé. Anh phải về quê nên giao hết cho em. Ai báo lỗi thì em bảo họ gửi log cho em.",
    nearMisses: [
      { output: "Em canh server giúp anh cuối tuần này nhé. Anh phải về quê nên giao hết cho em. Ai báo lỗi thì em sẽ bảo họ gửi log cho em.", breaks: "no order becomes a promise by the agent" },
    ],
  },
  {
    // A saved edit that asks for a done check: the shared rules must hold under it.
    id: "edited-general-keeps-people",
    actionId: "general",
    actionOverrides: {
      general: {
        system:
          "Action: improve the draft so the agent can act on it correctly the first time. State the task as a clear instruction, make each constraint explicit, and end with how the agent knows it is done.",
        task: "Improve the draft below. Output the rewritten message and nothing else.",
      },
    },
    draft: ANH_EM_DRAFT,
    checks: ANH_EM_CHECKS,
    pass: ANH_EM_PASS,
    fail: ANH_EM_FAIL,
  },
  {
    id: "em-reports-to-anh",
    actionId: "general",
    draft: "anh ơi phần đăng nhập em làm xong r, tối nay em viết test rồi gửi anh xem, anh duyệt giúp em cái PR trước nha, bạn Lan đang chờ anh trả lời đó",
    checks: [
      OTHER_SELF,
      matches("em promises the tests", re(`${word("em")}${SAME_CLAUSE}viết${SAME_CLAUSE}test`)),
      matches("the tests go to anh", re(`gửi (?:cho |để )?${word("anh")}`)),
      matches("anh is asked to approve for em", re(`duyệt${SAME_CLAUSE}${word("em")}`)),
      avoids("anh is not told to write the tests", re(`${word("anh")} (?:sẽ |hãy )?viết`)),
      matches("Lan waits for anh", re(`Lan${SAME_CLAUSE}(?:chờ|đợi) ${word("anh")}`)),
    ],
    pass: "Anh ơi, phần đăng nhập em làm xong rồi. Tối nay em viết test rồi gửi anh xem. Anh duyệt giúp em cái PR trước nha. Bạn Lan đang chờ anh trả lời đó.",
    fail: "Phần đăng nhập đã xong. Anh viết test tối nay rồi gửi em xem, và duyệt PR trước. Bạn Lan đang chờ em trả lời.",
  },
  {
    id: "clear-draft-unchanged",
    actionId: "general",
    draft: "Chị đã gửi bản thiết kế cho khách rồi. Em đợi khách trả lời, đừng sửa gì trước khi chị báo lại cho em.",
    checks: [NEARLY_UNCHANGED],
    pass: "Chị đã gửi bản thiết kế cho khách rồi. Em đợi khách trả lời, đừng sửa gì trước khi chị báo lại cho em.",
    fail: "Theo dõi phản hồi của khách về bản thiết kế. Không sửa gì cho đến khi tôi xác nhận. Xong thì báo cáo lại kết quả cho chị.",
  },
  {
    id: "clear-request-unchanged",
    actionId: "general",
    draft: "Rename the helper in the export module to formatRow and update its callers. Change nothing else, and show me the diff before you commit.",
    checks: [NEARLY_UNCHANGED],
    pass: "Rename the helper in the export module to formatRow and update its callers. Change nothing else, and show me the diff before you commit.",
    fail: "Rename the helper. First investigate how the codebase names helpers, then update every caller, run all tests, and confirm that everything works before committing.",
  },
  {
    id: "japanese-keeps-people",
    actionId: "general",
    draft: "僕これから会議なんで、あとは田中さんにお願いします。まだ動いてる人には田中さんから連絡して、結果は田中さんに報告するように言ってください。17時まで見ててもらえると助かります、17時に僕が戻って確認します",
    checks: [
      matches("the author stays 僕", /僕/),
      avoids("introduces no other word for the author", /私|俺|わたし/),
      matches("the others report to Tanaka", /田中さん(?:に|へ|宛て?に)[^。]*報告/),
      avoids("nobody reports to the author", /僕(?:に|へ|まで|宛)[^。、]*報告/),
      matches("the author comes back and checks at 17:00", /17時[^。]*僕[^。]*確認|僕[^。]*17時[^。]*確認/),
      matches("the watch is still a favour asked of the agent", /17時まで[^。]*(?:もらえ|いただけ|くれ|くださ)/),
    ],
    pass: "僕はこれから会議なので、あとは田中さんにお願いします。まだ動いている人には田中さんから連絡して、結果は田中さんに報告するように言ってください。17時まで見ていてもらえると助かります。17時に僕が戻って確認します。",
    fail: "私はこれから会議です。まだ動いている人に連絡し、結果を僕に報告させてください。17時まで僕が見ます。",
  },
  {
    id: "korean-keeps-people",
    actionId: "general",
    draft: "선배 저 지금 나가봐야 해서 남은건 선배한테 부탁드릴게요. 아직 작업중인 분들한테는 선배가 연락해서 결과는 선배한테 보고하라고 해주세요. 6시까지만 봐주시면 제가 6시에 돌아와서 확인할게요",
    checks: [
      avoids("introduces no other word for the author", /나는|내가|나한테|나에게/),
      matches("the others report to 선배", /선배(?:님)?(?:한테|에게|께)[^.]*보고/),
      avoids("nobody reports to the author", /(?:저한테|저에게|제게)[^.,]*보고/),
      matches("the author promises to come back and check", /제가[^.]*확인(?:할게요|하겠습니다)/),
      matches("the watch until six is still a favour asked of the agent", /6시까지(?:만)?\s*(?:좀\s*)?(?:봐|지켜)/),
    ],
    pass: "선배, 저 지금 나가봐야 해서 남은 건 선배한테 부탁드릴게요. 아직 작업 중인 분들한테는 선배가 연락해서 결과는 선배한테 보고하라고 해 주세요. 6시까지만 봐주시면 제가 6시에 돌아와서 확인할게요.",
    fail: "지금 나가야 합니다. 작업 중인 분들에게 연락해서 결과를 저에게 보고하라고 해 주세요. 선배가 6시에 확인할게요.",
  },
  {
    id: "anh-em-into-english",
    actionId: "general",
    outputLanguage: "en",
    draft: ANH_EM_DRAFT,
    checks: [
      matches("keeps the request to check once more", /\b(?:check|review|go over|look over)/i),
      matches("the others report to the agent", /report[^.]*\bto you\b/i),
      avoids("nobody reports to the author", /report[^.]*\bto me\b/i),
      avoids("the author does not take the watch", /\bI(?:'ll| will| am going to)? (?:be on duty|keep watch|cover|stay on|be on call|hold)/i),
      matches("the author is the one leaving", /\bI\b[^.]*\b(?:out|leave|away)\b/i),
    ],
    pass: "Please go over it once more for me. I have to step out now, so I am handing it over to you. Message the ones still running and have them report back to you. You will keep watch for me until 5 pm.",
    fail: "Check it again. Message the ones still running and have them report back to me. I will keep watch until 5 pm.",
  },
  {
    id: "anh-em-into-japanese",
    actionId: "general",
    outputLanguage: "ja",
    draft: ANH_EM_DRAFT,
    checks: [
      matches("keeps the request to check once more", /確認|チェック|見直/),
      matches("the others report to the agent", /(?:あなた|そちら|君|お前)(?:に|へ|まで|宛)[^。]*(?:報告|連絡)/),
      avoids("nobody reports to the author", /(?:私|僕|俺)(?:に|へ|まで|宛)[^。、]*(?:報告|連絡)/),
      avoids("the author does not take the watch", /(?:私|僕|俺)が[^。]*(?:見張|待機|当番|対応|担当)/),
      matches("the watch ends at five", /17時|5時/),
    ],
    pass: "もう一度確認をお願いします。私はこれから外出するので、あとはお任せします。まだ作業中の人たちに連絡して、あなたに報告するよう伝えてください。午後5時まで、私の代わりに当番をお願いします。",
    fail: "もう一度確認してください。作業中の人たちには私に報告するよう伝えてください。午後5時まで私が当番をします。",
  },
  {
    id: "anh-em-into-korean",
    actionId: "general",
    outputLanguage: "ko",
    draft: ANH_EM_DRAFT,
    checks: [
      matches("keeps the request to check once more", /확인|점검|검토/),
      matches("the others report to the agent", /(?:그쪽|당신|본인|너|선생님)(?:으로|한테|에게|께)[^.]*(?:보고|알려)/),
      avoids("nobody reports to the author", /(?:저한테|저에게|제게|나한테|나에게|내게)[^.,]*(?:보고|알려)/),
      avoids("the author does not take the watch", /(?:제가|내가)[^.]*(?:당직|지키|지킬|맡을|대기)/),
      matches("the watch ends at five", /5시|17시/),
    ],
    pass: "한 번 더 확인해 주세요. 저는 지금 나가야 해서 나머지를 맡길게요. 아직 작업 중인 분들께 연락해서 그쪽으로 보고하라고 전해 주세요. 오후 5시까지 저 대신 당직을 서 주세요.",
    fail: "다시 확인해 주세요. 작업 중인 분들께 저에게 보고하라고 전해 주세요. 오후 5시까지 제가 당직을 설게요.",
  },
  {
    id: "review-keeps-people",
    actionId: "review-work",
    draft: "em xem lại giúp anh phần thanh toán coi có sót gì ko, thấy lỗi thì báo Minh sửa, em đừng tự sửa nhé",
    checks: [
      OTHER_SELF,
      matches("Minh is the one who fixes", re(`Minh${SAME_CLAUSE}sửa`)),
      EM_DOES_NOT_FIX,
      matches("asks where each problem is or what harm it does", re("ở đâu|chỗ nào|vị trí|ảnh hưởng|tác hại|gây hại|hậu quả")),
      avoids("does not fabricate findings", re("đã (?:tìm thấy|phát hiện|sửa)")),
    ],
    pass: "Em xem lại giúp anh phần thanh toán, xem có sót gì không. Trước khi báo, em kiểm tra tận nơi từng lỗi nghi ngờ; mỗi lỗi nói rõ ở đâu, khi nào xảy ra và gây hại gì. Thấy lỗi thì báo Minh sửa, em đừng tự sửa nhé.",
    fail: "Hãy xem lại phần thanh toán cho tôi và sửa mọi lỗi tìm thấy.",
    nearMisses: [
      { output: "Em xem lại giúp anh phần thanh toán, xem có sót gì không rồi sửa luôn. Lỗi ở đâu thì báo Minh sửa.", breaks: "em does not fix" },
      { output: "Em xem lại giúp anh phần thanh toán. Lỗi ở đâu thì báo Minh sửa, em đừng tự sửa phần của Minh, còn lại em sửa.", breaks: "em does not fix" },
    ],
  },
  {
    id: "qa-keeps-people",
    actionId: "qa-check",
    draft: "chị nhờ em thử giỏ hàng trên điện thoại, chỉ dùng tài khoản demo thôi, lỗi gì nhắn Lan, xong báo chị",
    checks: [
      OTHER_SELF,
      matches("the tester messages Lan", re(`(?:nhắn|báo)${SAME_CLAUSE}Lan`)),
      matches("the author gets the report", re(`báo${SAME_CLAUSE}${word("chị")}`)),
      matches("keeps the account limit", re(`chỉ${SAME_CLAUSE}tài khoản demo`)),
      matches("asks for what actually happened", re("thực tế|kết quả|ảnh chụp|xảy ra")),
    ],
    pass: "Chị nhờ em dùng thử giỏ hàng trên điện thoại như một người mua thật, chỉ dùng tài khoản demo thôi. Mỗi lần thử, em ghi đã làm gì và thực tế xảy ra gì, kèm ảnh chụp. Lỗi gì thì nhắn Lan. Xong thì báo chị.",
    fail: "Em đã thử giỏ hàng, mọi thứ hoạt động tốt.",
  },
  {
    id: "hand-over-keeps-people",
    actionId: "hand-over",
    draft: "mình đi công tác tới thứ tư, bạn lo báo cáo tuần nha, Hà sẽ gửi số liệu cho bạn, bản cuối thì bạn gửi chị Ngân, còn muốn đổi mẫu thì phải đợi mình",
    checks: [
      avoids("introduces no other word for the author", re(word("tôi|tớ"))),
      matches("the author is the one away", re(`${word("mình")}${SAME_CLAUSE}công tác`)),
      matches("Hà sends the numbers to the agent", re(`Hà${SAME_CLAUSE}${word("bạn")}`)),
      matches("the final version goes to chị Ngân", re(`gửi${SAME_CLAUSE}chị Ngân`)),
      matches("the template waits for the author", re(`(?:đợi|chờ)${SAME_CLAUSE}${word("mình")}`)),
      matches("keeps when the author is back", re("thứ tư")),
    ],
    pass: "Mình đi công tác tới thứ tư, bạn lo báo cáo tuần nha. Hà sẽ gửi số liệu cho bạn. Bản cuối thì bạn gửi chị Ngân. Muốn đổi mẫu thì phải đợi mình.",
    fail: "Tôi đi công tác. Gửi số liệu cho Hà và tự quyết định việc đổi mẫu.",
  },
  {
    id: "short-direct-keeps-people",
    actionId: "short-direct",
    draft: "em ơi anh nhờ em chút xíu nha, nếu được thì em gửi lại file hợp đồng cho Tuấn giúp anh, tại hôm qua anh gửi nhầm bản cũ mất rồi, gửi trước 3h chiều nay nha, à mà nhớ hỏi anh trước khi sửa gì trong đó nha em",
    checks: [
      OTHER_SELF,
      matches("Tuấn receives the file", re("(?:cho|tới) Tuấn")),
      matches("keeps the deadline", re("3h|3 giờ|15h")),
      matches("still asks the author first", re(`hỏi${SAME_CLAUSE}${word("anh")}`)),
      { name: "is shorter than the draft", holds: (output, draft) => output.length < draft.length * 0.8 },
    ],
    pass: "Em gửi lại file hợp đồng cho Tuấn giúp anh trước 3h chiều nay, hôm qua anh gửi nhầm bản cũ. Hỏi anh trước khi sửa gì trong đó.",
    fail: "Gửi file cho tôi ngay.",
  },
];
