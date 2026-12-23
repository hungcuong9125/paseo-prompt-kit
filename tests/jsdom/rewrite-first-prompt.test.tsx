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
import { SHORTER } from "./shorter-action.js";

const DRAFT = "make the login page better";
const REWRITE = "Improve the login page: clearer errors and a visible loading state.";
const READY_TO_REWRITE = "Rewrite prompt: Make it clear before you send it";
const TIP = "To rewrite this prompt, tap the model button.";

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

describe.each(["draft", "new-workspace"] as const)("the first prompt of an agent, on a phone's %s screen", (context) => {
  beforeEach(async () => {
    app = await openPaseo();
    await app.openDraft(context);
    await app.type(DRAFT);
    await app.openAgentSettings();
  });

  it("is rewritten with no model chosen, read in the sheet, and edited in the prompt", async () => {
    expect(app.control()).toBe(READY_TO_REWRITE);
    await app.pressControl();
    await app.settle(3_000);
    expect(app.sheet()).toContain("3 s");
    expect(app.sheet()).toContain("Keep this open and the rewrite goes straight into your prompt.");
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
    expect(app.sheet()).toContain(REWRITE);
    await app.tap("Edit in Composer");
    expect(app.sheet()).toBeNull();
    expect(app.focused()).toBe(context);
  });

  it("goes back to the original after the sheet was closed and the rewrite edited", async () => {
    await app.pressControl();
    await app.answer(REWRITE);
    await app.closeSheet();
    await app.closeAgentSettings();
    await app.type(`${REWRITE} Keep it small.`);
    await app.openAgentSettings();
    expect(app.control()).toBe("Undo or read the rewrite: Both versions are kept");
    await app.pressControl();
    await app.tap("Original");
    await app.tap("Put original back");
    expect(app.text()).toBe(DRAFT);
  });

  it("keeps the rewrite when everything was closed during the wait, and says where it is", async () => {
    await app.pressControl();
    await app.closeAgentSettings();
    await app.answer(REWRITE);
    expect(app.text()).toBe(DRAFT);
    expect(app.toasts().at(-1)).toBe("Rewrite ready. It waits where you started it.");

    await app.openAgentSettings();
    expect(app.control()).toBe("Rewrite ready: Tap to read it");
    await app.pressControl();
    expect(app.text()).toBe(REWRITE);
    expect(app.modelCalls).toHaveLength(1);
  });

  it("leaves text typed meanwhile alone", async () => {
    await app.pressControl();
    await app.closeAgentSettings();
    await app.type("something else entirely");
    await app.answer(REWRITE);
    await app.openAgentSettings();
    await app.pressControl();
    expect(app.text()).toBe("something else entirely");
    await app.tap("Put in Composer");
    expect(app.text()).toBe(REWRITE);
  });

  it("can be stopped", async () => {
    await app.pressControl();
    await app.tap("Stop");
    expect(app.modelCalls[0]!.aborted).toBe(true);
    expect(app.text()).toBe(DRAFT);
    expect(app.control()).toBe(READY_TO_REWRITE);
  });

  it("gives the reason when it fails, and tries again", async () => {
    await app.pressControl();
    app.modelCalls[0]!.refuse(429);
    await app.settle();
    expect(app.sheet()).toContain("429");
    await app.closeSheet();
    expect(app.control()).toBe("Couldn't rewrite: Tap to try again");
    await app.pressControl();
    await app.tap("Try again");
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it("is not mistaken for the next one", async () => {
    await app.pressControl();
    await app.answer(REWRITE);
    await app.openDraft(context, "the next one");
    await app.type("write release notes for the spring update");
    await app.openAgentSettings();
    expect(app.control()).toBe(READY_TO_REWRITE);
  });

  it("asks which action when several are enabled", async () => {
    await app.saveSettings({ customActions: [SHORTER] });
    expect(app.control()).toBe("Rewrite prompt: Choose how, then read it here");
    await app.pressControl();
    await app.tap("Shorter");
    expect(app.modelCalls[0]!.prompt).toContain("Shorten this draft.");
    await app.answer(REWRITE);
    expect(app.sheet()).toContain(REWRITE);
  });

  it("finds its rewrite again after the app was closed", async () => {
    await app.pressControl();
    await app.answer(REWRITE);
    await app.settle(100);
    await app.kill();
    await app.reopen();
    await app.openAgentSettings();
    await app.settle(100);
    expect(app.control()).toBe("Undo or read the rewrite: Both versions are kept");
    await app.pressControl();
    await app.tap("Original");
    await app.tap("Put original back");
    expect(app.text()).toBe(DRAFT);
    expect(app.modelCalls).toHaveLength(1);
  });
});

describe("the first prompt when a rewrite takes its model from the Composer", () => {
  beforeEach(async () => {
    app = await openPaseo({ settings: { transport: "cli", modelMode: "current" } });
    await app.openDraft("new-workspace");
    await app.type(DRAFT);
    await app.openAgentSettings();
  });

  it("asks for a model first, and is ready as soon as there is one", async () => {
    expect(app.control()).toBe("Rewrite prompt: Choose a model above first (off)");
    await app.chooseModel({ provider: "claude", model: "model-a", thinking: null });
    expect(app.control()).toBe(READY_TO_REWRITE);
  });
});

describe("the entry beside a first prompt", () => {
  it("waits for a prompt, and is gone when every action is off", async () => {
    app = await openPaseo();
    await app.openDraft("draft");
    await app.openAgentSettings();
    expect(app.control()).toBe("Rewrite prompt: Write your prompt first (off)");
    await app.saveSettings({ actionEnabled: { general: false } });
    expect(app.control()).toBeNull();
  });

  it("does not show beside an agent that runs, which has pills", async () => {
    app = await openPaseo({ desktop: true });
    await app.type(DRAFT);
    expect(app.control()).toBeNull();
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("rewrites in place with one press on a desktop, and opens both versions with the next", async () => {
    app = await openPaseo({ desktop: true });
    await app.openDraft("new-workspace");
    await app.type(DRAFT);
    await app.pressControl();
    expect(app.sheet()).toBeNull();
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
    expect(app.toasts()).toEqual(["Rewritten"]);
    await app.pressControl();
    await app.tap("Original");
    await app.tap("Put original back");
    expect(app.text()).toBe(DRAFT);
  });
});

describe("the tip about where the entry is", () => {
  it("comes once on a phone's New workspace screen, also over a closed app", async () => {
    app = await openPaseo();
    await app.openDraft("new-workspace");
    await app.settle(100);
    expect(app.toasts()).toEqual([TIP]);
    await app.kill();
    await app.reopen();
    expect(app.toasts()).toEqual([TIP]);
  });

  it("never comes on a desktop, where the entry is in sight", async () => {
    app = await openPaseo({ desktop: true });
    await app.openDraft("new-workspace");
    await app.settle(100);
    expect(app.toasts()).toEqual([]);
  });
});
