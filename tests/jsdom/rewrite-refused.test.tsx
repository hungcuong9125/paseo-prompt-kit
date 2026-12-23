import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("react-native", async () => (await import("./mocks.js")).reactNativeMock);
vi.mock("@getpaseo/plugin/client/ui", async () => (await import("./mocks.js")).pluginUiMock);
vi.mock("@getpaseo/plugin/client/react-native", async () => (await import("./mocks.js")).pluginReactNativeMock);
vi.mock("@getpaseo/plugin/client", async (original) => ({
  ...(await original<object>()),
  useSettings: (await import("./device-storage.js")).useDeviceSettings,
}));

import { deviceStorage } from "./device-storage.js";
import { openPaseo } from "./fake-paseo.js";

const DRAFT = "Em sẽ trực giúp anh tới 5h chiều nhé, anh phải ra ngoài.";
const GOOD = "Em sẽ trực giúp anh tới 5h chiều nhé, vì anh phải ra ngoài.";
let app: Awaited<ReturnType<typeof openPaseo>>;

beforeEach(() => {
  deviceStorage.clear();
  vi.useFakeTimers();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  await app.quit();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** What the model answers, and the sentence the person must then read. */
const REFUSED = [
  ["turns the people round", "Anh sẽ trực giúp em tới 5h chiều nhé, em phải ra ngoài.", "The rewrite turned round who does something for whom; your draft was kept."],
  ["comes back in another language", "I will cover for you until 5 pm today, because you have to go out for a while.", "The rewrite came back in the wrong language; your draft was kept."],
] as const;

describe.each(REFUSED)("an answer that %s", (_what, answer, sentence) => {
  it.each([["a phone", false], ["a desktop", true]] as const)("is refused with its reason above a running agent on %s, and tried again", async (_device, desktop) => {
    app = await openPaseo({ desktop });
    await app.type(DRAFT);
    await app.press("Rewrite");
    await app.answer(answer);
    expect(app.text()).toBe(DRAFT);
    expect(app.toasts()).toEqual([`Your text is unchanged. ${sentence}`]);
    expect(app.pills()).toEqual(["Couldn't rewrite", "Try again"]);

    await app.press("Couldn't rewrite");
    expect(app.sheet()).toContain(sentence);
    await app.tap("Try again");
    await app.answer(GOOD);
    expect(app.text()).toBe(GOOD);
    expect(app.pills()).toEqual(["Undo", "Read"]);
  });

  it("is refused with its reason in the phone's sheet for a first prompt, and tried again there", async () => {
    app = await openPaseo();
    await app.openDraft("new-workspace");
    await app.type(DRAFT);
    await app.openAgentSettings();
    await app.pressControl();
    await app.answer(answer);
    expect(app.text()).toBe(DRAFT);
    expect(app.sheet()).toContain(sentence);
    await app.tap("Try again");
    await app.answer(GOOD);
    expect(app.text()).toBe(GOOD);
  });

  it("is refused with its reason for a first prompt on a desktop, and tried again", async () => {
    app = await openPaseo({ desktop: true });
    await app.openDraft("draft");
    await app.type(DRAFT);
    await app.pressControl();
    await app.answer(answer);
    expect(app.text()).toBe(DRAFT);
    expect(app.toasts()).toEqual([`Your text is unchanged. ${sentence}`]);
    expect(app.control()).toBe("Couldn't rewrite");
    await app.pressControl();
    expect(app.sheet()).toContain(sentence);
    await app.tap("Try again");
    await app.answer(GOOD);
    expect(app.text()).toBe(GOOD);
  });

  it("says so too where the first prompt's screen was left", async () => {
    app = await openPaseo();
    await app.openDraft("draft");
    await app.type(DRAFT);
    await app.openAgentSettings();
    await app.pressControl();
    await app.open("agent-1");
    await app.answer(answer);
    expect(app.toasts()).toEqual([`Your text is unchanged. ${sentence}`]);
    await app.openDraft("draft");
    await app.openAgentSettings();
    expect(app.text()).toBe(DRAFT);
    expect(app.control()).toBe("Couldn't rewrite: Tap to try again");
  });
});
