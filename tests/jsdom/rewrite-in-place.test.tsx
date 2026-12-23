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

const DRAFT = "make the login page better";
const REWRITE = "Improve the login page: clearer errors and a visible loading state.";
let app: Awaited<ReturnType<typeof openPaseo>>;

async function rewriteDraft(): Promise<void> {
  await app.type(DRAFT);
  await app.press("Rewrite");
}

/** Waits until the wait is worth a Stop pill, and presses it. */
async function pressStop(): Promise<void> {
  await app.settle(2_000);
  await app.press("Stop");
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

describe("rewriting a prompt in place", () => {
  beforeEach(async () => { app = await openPaseo(); });

  it("puts the rewrite in the Composer, and Undo and Redo go between the two", async () => {
    expect(app.pills()).toEqual([]);
    await app.type(DRAFT);
    expect(app.pills()).toEqual(["Rewrite"]);

    await app.press("Rewrite");
    expect(app.modelCalls[0]!.prompt).toContain(DRAFT);
    expect(app.text()).toBe(DRAFT);

    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
    expect(app.pills()).toEqual(["Undo", "Read"]);
    expect(app.toasts()).toEqual(["Rewritten"]);

    await app.press("Undo");
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Rewrite", "Redo"]);

    await app.press("Redo");
    expect(app.text()).toBe(REWRITE);
    expect(app.modelCalls).toHaveLength(1);
  });

  it("keeps edits made to the rewrite across Undo and Redo", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    await app.type(`${REWRITE} Keep it small.`);
    await app.press("Undo");
    expect(app.text()).toBe(DRAFT);
    await app.press("Redo");
    expect(app.text()).toBe(`${REWRITE} Keep it small.`);
  });

  it("starts over on a new prompt once the Composer was sent, with the last rewrite still at hand", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    await app.type("");
    expect(app.pills()).toEqual(["Last rewrite"]);
    await app.type("next prompt");
    expect(app.pills()).toEqual(["Rewrite", "Last rewrite"]);
    await app.press("Rewrite");
    expect(app.modelCalls[1]!.prompt).toContain("next prompt");
  });

  it("follows the Composer when the original comes back there by another way", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    await app.type(DRAFT);
    expect(app.pills()).toEqual(["Rewrite", "Redo"]);
    await app.press("Redo");
    expect(app.text()).toBe(REWRITE);
  });
});

describe("waiting for a rewrite", () => {
  beforeEach(async () => { app = await openPaseo({ settings: { timeoutMs: 10_000 } }); });

  it("counts the seconds and stops the model when the person says stop", async () => {
    await rewriteDraft();
    await app.settle(4_000);
    expect(app.pills()).toEqual(["Rewriting 4 s", "Stop"]);
    await app.press("Stop");
    expect(app.modelCalls[0]!.aborted).toBe(true);
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Rewrite"]);
    expect(app.toasts().at(-1)).toBe("Stopped. Your text is unchanged.");
  });

  it("shows neither numbers nor Stop for a wait too short to read them", async () => {
    await rewriteDraft();
    expect(app.pills()).toEqual(["Rewriting"]);
    await app.settle(1_900);
    expect(app.pills()).toEqual(["Rewriting"]);
    await app.answer(REWRITE);
    expect(app.pills()).toEqual(["Undo", "Read"]);
  });

  it("says stopped only once Paseo has stopped it, however long that takes", async () => {
    await rewriteDraft();
    await app.disconnect();
    await pressStop();
    await app.settle(3_000);
    const whileAway = { modelStopped: app.modelCalls[0]!.aborted, said: app.toasts() };
    await app.reconnect();
    await app.settle(1_000);
    const once = { modelStopped: app.modelCalls[0]!.aborted, said: app.toasts() };
    expect({ whileAway, once }).toEqual({
      whileAway: { modelStopped: false, said: [] },
      once: { modelStopped: true, said: ["Stopped. Your text is unchanged."] },
    });
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("does not claim to have stopped a rewrite that ended before Paseo could be told", async () => {
    await rewriteDraft();
    await app.disconnect();
    await pressStop();
    expect(app.pills()).toEqual(["Stopping"]);
    await app.press("Stopping");
    expect(app.sheet()).toContain("Paseo hasn't confirmed the stop yet. Your text won't be touched.");
    await app.tap("Close");
    await app.answer(REWRITE);
    await app.reconnect();
    await app.settle(1_000);
    expect(app.toasts().at(-1)).toBe("The rewrite had already ended. Your text is unchanged.");
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("stops a rewrite whose start was never confirmed", async () => {
    app.loseNextAnswer();
    await rewriteDraft();
    await app.disconnect();
    await pressStop();
    await app.settle(3_000);
    expect(app.toasts()).toEqual([]);
    await app.reconnect();
    await app.settle(1_000);
    expect(app.modelCalls[0]!.aborted).toBe(true);
    expect(app.toasts()).toEqual(["Stopped. Your text is unchanged."]);
  });

  it("stops trying by itself, and says what it doesn't know, when Paseo stays away", async () => {
    await rewriteDraft();
    await app.disconnect();
    await pressStop();
    await app.settle(12_000);
    expect(app.pills()).toEqual(["Stopping"]);
    await app.settle(2_000);
    expect(app.pills()).toEqual(["Rewrite"]);
    expect(app.toasts()).toEqual([
      "Paseo couldn't be reached. The rewrite won't be used, and your text is unchanged.",
    ]);
    await app.reconnect();
    await app.settle(5_000);
    expect(app.text()).toBe(DRAFT);
  });

  it("claims nothing when the app closes, and the time limit ends the call", async () => {
    await rewriteDraft();
    await app.disconnect();
    await pressStop();
    await app.closeClient();
    await app.settle(10_000);
    expect(app.toasts()).toEqual([]);
    expect(app.modelCalls[0]!.aborted).toBe(true);
  });

  it("gives the earlier rewrite back when a second one is stopped", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    await app.press("Undo");
    await app.press("Rewrite");
    await pressStop();
    expect(app.pills()).toEqual(["Rewrite", "Redo"]);
    await app.press("Redo");
    expect(app.text()).toBe(REWRITE);
  });

  it("leaves text typed meanwhile alone, and holds the rewrite one press away", async () => {
    await rewriteDraft();
    await app.type(`${DRAFT}, and the signup page`);
    await app.answer(REWRITE);
    expect(app.text()).toBe(`${DRAFT}, and the signup page`);
    expect(app.pills()).toEqual(["Rewrite ready"]);
    expect(app.toasts()).toEqual(["Rewrite ready. Your text was left alone."]);

    await app.press("Rewrite ready");
    expect(app.sheet()).toContain(REWRITE);
    await app.tap("Put in Composer");
    expect(app.text()).toBe(REWRITE);
    await app.press("Undo");
    expect(app.text()).toBe(`${DRAFT}, and the signup page`);
  });

  it("stops the rewrite of a prompt that was sent, and leaves the next prompt alone", async () => {
    await rewriteDraft();
    await app.type("");
    await app.type("next prompt");
    expect(app.modelCalls[0]!.aborted).toBe(true);
    expect(app.text()).toBe("next prompt");
    expect(app.pills()).toEqual(["Rewrite"]);
    expect(app.toasts()).toEqual([]);
  });

  it("stops at the time limit the person set", async () => {
    await rewriteDraft();
    await app.settle(10_000);
    expect(app.modelCalls[0]!.aborted).toBe(true);
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Took too long", "Try again"]);
    expect(app.toasts()).toEqual(["No answer after 10 seconds. Your text is unchanged."]);
  });
});

describe("nothing is lost, and nothing runs twice", () => {
  beforeEach(async () => { app = await openPaseo(); });

  it("finishes in the right Composer while another agent is on screen", async () => {
    await rewriteDraft();
    await app.open("agent-2");
    await app.type(DRAFT);
    await app.answer(REWRITE);
    expect(app.text("agent-2")).toBe(DRAFT);
    expect(app.text("agent-1")).toBe(REWRITE);

    await app.open("agent-1");
    await app.settle(5_000);
    expect(app.pills()).toEqual(["Undo", "Read"]);
    await app.press("Undo");
    expect(app.text()).toBe(DRAFT);
    expect(app.modelCalls).toHaveLength(1);
  });

  it("keeps a running rewrite when its agent is reopened and the draft shows up late", async () => {
    await rewriteDraft();
    await app.leave();
    await app.type("");
    await app.open("agent-1");
    await app.settle(3_000);
    await app.type(DRAFT);
    expect(app.modelCalls[0]!.aborted).toBe(false);
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it("starts over on a new prompt when the old one was sent from elsewhere", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    await app.leave();
    await app.type("");
    await app.open("agent-1");
    await app.type("n");
    expect(app.pills()).toEqual(["Rewrite", "Last rewrite"]);
  });

  it("starts over on a new prompt that only happens to have the old one's single word in it", async () => {
    await app.type("fix");
    await app.press("Rewrite");
    await app.answer(REWRITE);
    await app.leave();
    await app.type("");
    await app.open("agent-1");
    await app.type("add a prefix to the invoice number");
    expect(app.pills()).toEqual(["Rewrite", "Last rewrite"]);
  });

  it("picks up a rewrite that finished while the phone was away", async () => {
    await rewriteDraft();
    await app.disconnect();
    await app.answer(REWRITE);
    await app.settle(60_000);
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Waiting for Paseo", "Stop"]);

    await app.reconnect();
    expect(app.text()).toBe(REWRITE);
    expect(app.modelCalls).toHaveLength(1);
  });

  it("picks up a rewrite whose start was never confirmed", async () => {
    app.loseNextAnswer();
    await rewriteDraft();
    expect(app.pills()).toEqual(["Rewriting"]);
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
    expect(app.modelCalls).toHaveLength(1);
  });

  it("gives up with the reason when the start never reached Paseo", async () => {
    await app.disconnect();
    await rewriteDraft();
    await app.settle(20_000);
    expect(app.text()).toBe(DRAFT);
    await app.press("Couldn't rewrite");
    expect(app.sheet()).toContain("Paseo is not connected.");
  });

  it("says so, with the text untouched, when Paseo restarted mid-rewrite", async () => {
    await rewriteDraft();
    await app.restartPlugin();
    await app.settle(2_000);
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Couldn't rewrite", "Try again"]);
  });
});

describe("a rewrite that fails", () => {
  beforeEach(async () => {
    app = await openPaseo();
    await rewriteDraft();
    app.modelCalls[0]!.refuse(429);
    await app.settle();
  });

  it("leaves the text alone and tries again on the text as it is now", async () => {
    expect(app.pills()).toEqual(["Couldn't rewrite", "Try again"]);
    expect(app.text()).toBe(DRAFT);
    await app.type(`${DRAFT} today`);
    await app.press("Try again");
    expect(app.modelCalls[1]!.prompt).toContain(`${DRAFT} today`);
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it("gives the reason on a press, and goes away when the person leaves it", async () => {
    await app.press("Couldn't rewrite");
    expect(app.sheet()).toContain("429");
    expect(app.sheet()).toContain("Your prompt is unchanged.");
    await app.tap("Leave it");
    expect(app.sheet()).toBeNull();
    expect(app.pills()).toEqual(["Rewrite"]);
  });
});

describe("a settings read that fails", () => {
  it("takes no control away and does not touch a rewrite in progress", async () => {
    app = await openPaseo();
    await rewriteDraft();
    await app.breakSettings();
    expect(app.pills()).toEqual(["Rewriting"]);
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
    await app.press("Undo");
    expect(app.pills()).toEqual(["Rewrite", "Redo"]);

    await app.press("Rewrite");
    expect(app.modelCalls).toHaveLength(1);
    expect(app.pills()).toEqual(["Couldn't rewrite", "Try again"]);
    await app.saveSettings();
    await app.press("Try again");
    expect(app.modelCalls).toHaveLength(2);
  });

  it("stops at once, and gives up by itself, when the settings never answer", async () => {
    app = await openPaseo();
    app.hangSettings();
    await rewriteDraft();
    await app.press("Rewriting");
    await app.tap("Stop");
    expect(app.toasts()).toEqual(["Stopped. Your text is unchanged."]);
    expect(app.pills()).toEqual(["Rewrite"]);

    await app.press("Rewrite");
    await app.settle(2_000);
    expect(app.pills()).toEqual(["Couldn't rewrite", "Try again"]);
    app.hangSettings(false);
    await app.press("Try again");
    expect(app.modelCalls).toHaveLength(1);
  });

  it("reads the actions again by itself after a read that never answered", async () => {
    app = await openPaseo({ settingsHang: true });
    await app.type(DRAFT);
    await app.settle(3_000);
    await app.press("Rewrite");
    expect(app.modelCalls).toHaveLength(0);
    app.hangSettings(false);
    await app.settle(5_000);
    await app.press("Rewrite");
    expect(app.modelCalls).toHaveLength(1);
  });

  it("still shows Rewrite, which says why it can't, when nothing was ever read", async () => {
    app = await openPaseo({ unreadable: true });
    await app.type(DRAFT);
    expect(app.pills()).toEqual(["Rewrite"]);
    await app.press("Rewrite");
    expect(app.toasts()).toEqual(["PromptKit's settings can't be read: unexpected end of file"]);
    expect(app.modelCalls).toHaveLength(0);

    await app.saveSettings();
    await app.press("Rewrite");
    expect(app.modelCalls).toHaveLength(1);
  });
});
