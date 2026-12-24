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
import reviewWork from "../../shared/packs/review-work.json" with { type: "json" };
import { SHORTER } from "./shorter-action.js";

const DRAFT = "make the login page better";
const REWRITE = "Improve the login page: clearer errors and a visible loading state.";

let app: Awaited<ReturnType<typeof openPaseo>>;

async function rewriteDraft(): Promise<void> {
  await app.type(DRAFT);
  await app.press("Rewrite");
}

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

describe("the bundled prompts", () => {
  it("are offered once switched on, and the one chosen is what the model gets", async () => {
    app = await openPaseo({ settings: { actionEnabled: { "review-work": true, "qa-check": true, "hand-over": true, "short-direct": true } } });
    await rewriteDraft();
    expect(app.choices()).toEqual(["General", "Review", "QA check", "Hand over", "Short and direct"]);
    await app.tap("Review");
    expect(app.modelCalls[0]!.prompt).toContain(reviewWork.system.split("\n")[0]);
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it("leave General at one press, also after its instructions were edited", async () => {
    app = await openPaseo({ settings: { actionOverrides: { general: { system: "My own rules", task: "Rewrite it my way." } } } });
    await rewriteDraft();
    expect(app.modelCalls[0]!.prompt).toContain("Rewrite it my way.");
  });
});

describe("choosing among several actions", () => {
  beforeEach(async () => { app = await openPaseo({ settings: { customActions: [SHORTER] } }); });

  it("asks which one, says what each does, and rewrites with the one chosen", async () => {
    await rewriteDraft();
    expect(app.modelCalls).toHaveLength(0);
    expect(app.choices()).toEqual(["General", "Shorter"]);
    expect(app.sheet()).toContain("Make the draft shorter.");

    await app.tap("Shorter");
    expect(app.sheet()).toBeNull();
    expect(app.modelCalls[0]!.prompt).toContain("Shorten this draft.");
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it("runs nothing when the sheet is closed without choosing", async () => {
    await rewriteDraft();
    await app.closeSheet();
    expect(app.modelCalls).toHaveLength(0);
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("marks the one used last, also after the app was closed", async () => {
    await rewriteDraft();
    expect(app.sheet()).not.toContain("Last used");
    await app.tap("Shorter");
    await app.answer(REWRITE);
    await app.settle(100);
    await app.kill();
    await app.reopen();
    await app.press("Undo");
    await app.press("Rewrite");
    expect(app.sheet()).toContain("Make the draft shorter.Last used");
  });

  it("follows the settings without a reload, and offers no rewrite once every action is off", async () => {
    await app.type(DRAFT);
    await app.saveSettings({ customActions: [] });
    await app.press("Rewrite");
    expect(app.modelCalls).toHaveLength(1);
    await app.answer(REWRITE);
    await app.press("Undo");
    await app.saveSettings({ actionEnabled: { general: false, shorter: false } });
    expect(app.pills()).toEqual(["Redo"]);
  });
});

describe("the wait, up close", () => {
  beforeEach(async () => { app = await openPaseo({ settings: { timeoutMs: 20_000 } }); });

  it("shows the seconds, where it stops by itself and which action runs", async () => {
    await rewriteDraft();
    await app.press("Rewriting");
    expect(app.sheet()).toContain("General");
    expect(app.sheet()).not.toMatch(/\d s/);
    await app.settle(5_000);
    expect(app.sheet()).toContain("5 s");
    expect(app.sheet()).toContain("stops at 20 s");
    await app.settle(1_000);
    expect(app.sheet()).toContain("6 s");
  });

  it("stops the rewrite, or leaves it running when the person carries on", async () => {
    await rewriteDraft();
    await app.press("Rewriting");
    await app.tap("Carry on");
    expect(app.sheet()).toBeNull();
    expect(app.modelCalls[0]!.aborted).toBe(false);

    await app.press("Rewriting");
    await app.tap("Stop");
    expect(app.sheet()).toBeNull();
    expect(app.modelCalls[0]!.aborted).toBe(true);
    expect(app.text()).toBe(DRAFT);
  });

  it("turns into the finished rewrite while it is open, without a toast on top", async () => {
    await rewriteDraft();
    await app.press("Rewriting");
    await app.answer(REWRITE);
    expect(app.sheet()).toContain(REWRITE);
    expect(app.sheet()).toContain("In your Composer");
    expect(app.toasts()).toEqual([]);
  });

  it("learns how long a rewrite usually takes, and says when one is slower", async () => {
    for (let run = 0; run < 3; run += 1) {
      await app.type("");
      await rewriteDraft();
      await app.settle(4_000);
      await app.answer(REWRITE);
    }
    await app.type("");
    await rewriteDraft();
    await app.press("Rewriting");
    await app.settle(3_000);
    expect(app.sheet()).toContain("usually 4 s");
    expect(app.sheet()).not.toContain("Slower than usual");
    await app.settle(5_000);
    expect(app.sheet()).toContain("Slower than usual. It stops by itself at 20 seconds");
  });
});

describe("reading a rewrite", () => {
  beforeEach(async () => {
    app = await openPaseo();
    await rewriteDraft();
  });

  it("shows both versions with their length, and puts the original back", async () => {
    await app.answer(REWRITE);
    await app.press("Read");
    expect(app.sheet()).toContain(REWRITE);
    expect(app.sheet()).toContain("In your Composer");
    expect(app.sheet()).toContain("11 words");

    await app.tap("Original");
    expect(app.sheet()).toContain(DRAFT);
    expect(app.sheet()).toContain("5 words");
    await app.tap("Put original back");
    expect(app.sheet()).toBeNull();
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Rewrite", "Redo"]);
  });

  it("offers only what closing it would not do: another attempt, and deleting it", async () => {
    await app.answer(REWRITE);
    await app.press("Read");
    expect(app.choices()).toEqual(["Rewrite", "Original", "Delete this rewrite", "Rewrite again"]);
  });

  it("rewrites the original once more, not its rewrite, and keeps the way back", async () => {
    await app.answer(REWRITE);
    await app.press("Read");
    await app.tap("Rewrite again");
    const second = app.modelCalls[1]!.prompt;
    expect(second).toContain(DRAFT);
    expect(second).not.toContain("clearer errors");
    expect(app.text()).toBe(REWRITE);
    await app.answer("A second attempt.");
    expect(app.text()).toBe("A second attempt.");
    await app.press("Undo");
    expect(app.text()).toBe(DRAFT);
  });

  it("lets the person choose when they typed during the wait: replace, or rewrite the new text", async () => {
    await app.type(`${DRAFT}, and signup`);
    await app.answer(REWRITE);
    await app.press("Rewrite ready");
    expect(app.sheet()).toContain("You kept typing, so your text was left alone.");
    expect(app.sheet()).toContain("Not in your Composer");
    await app.tap("Original");
    expect(app.choices()).not.toContain("Put original back");
    await app.tap("Back to the rewrite");
    await app.tap("Rewrite new text");
    expect(app.modelCalls[1]!.prompt).toContain(`${DRAFT}, and signup`);
    await app.answer("Both pages, rewritten.");
    expect(app.text()).toBe("Both pages, rewritten.");
    await app.press("Undo");
    expect(app.text()).toBe(`${DRAFT}, and signup`);
  });

  it("keeps the last rewrite within reach after the prompt was sent", async () => {
    await app.answer(REWRITE);
    await app.type("");
    await app.press("Last rewrite");
    expect(app.sheet()).toContain(REWRITE);
    await app.tap("Put in Composer");
    expect(app.text()).toBe(REWRITE);
    await app.press("Undo");
    expect(app.text()).toBe(DRAFT);
  });
});

describe("a rewrite that comes to nothing, up close", () => {
  it("says how long it waited and what would help, and tries again", async () => {
    app = await openPaseo({ settings: { timeoutMs: 10_000 } });
    await rewriteDraft();
    await app.settle(10_000);
    await app.press("Took too long");
    expect(app.sheet()).toContain("No answer after 10 seconds");
    expect(app.sheet()).toContain("Your prompt is unchanged.");
    expect(app.sheet()).toContain("pick a faster model in Settings, under PromptKit");
    await app.tap("Try again");
    expect(app.sheet()).toBeNull();
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it("offers another action when there is one", async () => {
    app = await openPaseo({ settings: { customActions: [SHORTER] } });
    await rewriteDraft();
    await app.tap("General");
    app.modelCalls[0]!.refuse(429);
    await app.settle();
    await app.press("Couldn't rewrite");
    await app.tap("Other action");
    await app.tap("Shorter");
    expect(app.modelCalls[1]!.prompt).toContain("Shorten this draft.");
  });
});
