import { act } from "react";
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
import { AGENT_TITLE } from "./fake-daemon.js";
import { openPaseo } from "./fake-paseo.js";

const DRAFT = "make the login page better";
const REWRITE = "Improve the login page: clearer errors and a visible loading state.";
const READY = {
  title: AGENT_TITLE,
  body: "Your rewrite is ready.",
  open: { type: "agent", agentId: "agent-1" },
};

let app: Awaited<ReturnType<typeof openPaseo>>;

async function rewriteDraft(): Promise<void> {
  await app.type(DRAFT);
  await app.press("Rewrite");
  await app.settle(100);
}

beforeEach(async () => {
  deviceStorage.clear();
  vi.useFakeTimers();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  app = await openPaseo({ settings: { timeoutMs: 10_000 } });
});

afterEach(async () => {
  await app.quit();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("when the app is closed", () => {
  it("still undoes and redoes, the person's edits included", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    await app.type(`${REWRITE} Keep it small.`);
    await app.settle(100);
    await app.kill();
    await app.reopen();
    expect(app.pills()).toEqual(["Rewrite", "Undo", "Read"]);
    await app.press("Undo");
    expect(app.text()).toBe(DRAFT);
    await app.press("Redo");
    expect(app.text()).toBe(`${REWRITE} Keep it small.`);
    expect(app.modelCalls).toHaveLength(1);
  });

  it("brings in the rewrite that finished meanwhile, once", async () => {
    await rewriteDraft();
    await app.kill();
    await app.answer(REWRITE);
    await app.settle(60_000);
    await app.reopen();
    expect(app.text()).toBe(REWRITE);
    expect(app.pills()).toEqual(["Undo", "Read"]);
    expect(app.modelCalls).toHaveLength(1);
  });

  it("brings it in too when Paseo shows the draft later than the rewrite comes", async () => {
    await rewriteDraft();
    await app.kill();
    await app.answer(REWRITE);
    await app.type("");
    await app.reopen();
    expect(app.text()).toBe("");
    expect(app.toasts()).toEqual(["Rewrite ready. It isn't in your Composer yet."]);
    await app.type(DRAFT);
    expect(app.text()).toBe(REWRITE);
    expect(app.pills()).toEqual(["Undo", "Read"]);
    await app.settle(10_000);
    expect([...app.toasts(), ...app.notices()]).toHaveLength(1);
  });

  it.each([
    ["added to", `${DRAFT} and keep it small`],
    ["added to at length", `${DRAFT}. ${"Explain every step you take and why. ".repeat(4)}`],
  ])("goes on with a rewrite whose text was %s, when Paseo opens the Composer empty and then loads it", async (_how, text) => {
    await rewriteDraft();
    await app.type(text);
    await app.open("agent-2");
    await app.type("", "agent-1");
    await app.open("agent-1");
    await app.type(text);
    expect(app.modelCalls[0]!.aborted).toBe(false);
    await app.answer(REWRITE);
    expect(app.text()).toBe(text);
    expect(app.pills()).toEqual(["Rewrite ready"]);
  });

  it("goes on with a rewrite whose text was cut to a part of it, when Paseo opens the Composer empty and then loads it", async () => {
    await app.type(`${DRAFT}. ${"Explain every step you take and why. ".repeat(4)}`);
    await app.press("Rewrite");
    await app.type(DRAFT);
    await app.open("agent-2");
    await app.type("", "agent-1");
    await app.open("agent-1");
    await app.type(DRAFT);
    expect(app.modelCalls[0]!.aborted).toBe(false);
    await app.answer(REWRITE);
    expect(app.text()).toBe(DRAFT);
    expect(app.pills()).toEqual(["Rewrite ready"]);
  });

  it("goes on waiting for the one that still runs", async () => {
    await rewriteDraft();
    await app.settle(3_000);
    await app.kill();
    await app.reopen();
    expect(app.pills()).toEqual(["Rewriting 3 s", "Stop"]);
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it("keeps a failure with its reason, and the last rewrite of a sent prompt", async () => {
    await rewriteDraft();
    app.modelCalls[0]!.refuse(429);
    await app.settle(100);
    await app.kill();
    await app.reopen();
    await app.press("Couldn't rewrite");
    expect(app.sheet()).toContain("429");
    await app.tap("Try again");
    await app.answer(REWRITE);
    await app.type("");
    await app.settle(100);
    await app.kill();
    await app.reopen();
    await app.press("Last rewrite");
    expect(app.sheet()).toContain(REWRITE);
  });

  it("never fills the phone's storage with very long prompts", async () => {
    const draft = (agent: number) => `${DRAFT} ${agent} ${"word ".repeat(3_900)}`;
    for (let agent = 1; agent <= 20; agent += 1) {
      await app.open(`agent-${agent}`);
      await app.type(draft(agent));
      await app.press("Rewrite");
      await app.answer(`Better: ${draft(agent)}`);
      await app.settle(100);
    }
    expect(deviceStorage.text().length).toBeLessThan(500_000);
    await app.kill();
    await app.reopen();
    await app.press("Undo");
    expect(app.text()).toBe(draft(20));
  });
});

describe("what is kept on the device", () => {
  const DAY_MS = 24 * 60 * 60 * 1_000;
  const prompts = () => [...new Set(deviceStorage.text().match(/short prompt \d+/g))];

  async function rewriteShort(first: number, last: number): Promise<void> {
    for (let prompt = first; prompt <= last; prompt += 1) {
      await app.open(`agent-${prompt}`);
      await app.type(`short prompt ${prompt}`);
      await app.press("Rewrite");
      await app.answer(`Rewritten as text ${prompt}.`);
      await app.settle(100);
    }
  }

  it("is the last twenty prompts, however short they are and however often the app was closed", async () => {
    for (let run = 0; run < 5; run += 1) {
      await rewriteShort(run * 9 + 1, run * 9 + 9);
      await app.kill();
      await app.reopen();
    }
    expect(prompts()).toEqual(Array.from({ length: 20 }, (_, at) => `short prompt ${at + 26}`));
    await app.open("agent-26");
    expect(app.pills()).toEqual(["Undo", "Read"]);
    await app.open("agent-25");
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("is also what came while other desktop tabs were open", async () => {
    await app.quit();
    app = await openPaseo({ desktop: true });
    await rewriteShort(1, 4);
    expect(deviceStorage.text().match(/Rewritten as text \d/g)).toEqual([1, 2, 3, 4].map((at) => `Rewritten as text ${at}`));
  });

  it("goes a week after it last changed", async () => {
    await rewriteShort(1, 1);
    await app.settle(4 * DAY_MS);
    await rewriteShort(2, 2);
    await app.kill();
    await app.settle(4 * DAY_MS);
    await app.reopen();
    expect(prompts()).toEqual(["short prompt 2"]);
    await app.open("agent-1");
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("goes at once when the person clears it, and stays gone", async () => {
    await rewriteShort(1, 3);
    await app.kill();
    await app.reopen();
    await rewriteShort(4, 4);
    await app.openSettingsPage();
    expect(app.row(/^Kept prompts/)!.textContent).toContain("Kept prompts: 4");
    await act(async () => app.row(/^Kept prompts/)!.querySelector("button")!.click());
    await app.settle(100);
    expect(app.row(/^Kept prompts/)!.textContent).toContain("Kept prompts: 0");
    expect(deviceStorage.text()).not.toMatch(/short prompt|Rewritten as/);
    await app.open("agent-4");
    expect(app.pills()).toEqual(["Rewrite"]);
    expect(app.text()).toBe("Rewritten as text 4.");
    await app.kill();
    await app.reopen();
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("can be cleared only once it is read", async () => {
    await rewriteShort(1, 1);
    await app.kill();
    deviceStorage.stall(true);
    await app.reopen();
    await app.openSettingsPage();
    const clear = () => app.row(/^Kept prompts/)!.querySelector("button")!;
    expect(clear().disabled).toBe(true);
    await act(async () => deviceStorage.stall(false));
    await app.settle(100);
    expect(clear().disabled).toBe(false);
    await act(async () => clear().click());
    await app.settle(100);
    await app.open("agent-1");
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("goes for every Paseo host this app connects to", async () => {
    await app.kill();
    const elsewhere = await openPaseo({ host: "host-2" });
    await elsewhere.type("short prompt 9");
    await elsewhere.press("Rewrite");
    await elsewhere.answer("Rewritten as text 9.");
    await elsewhere.settle(100);
    await elsewhere.quit();
    await app.reopen();
    expect(prompts()).toEqual(["short prompt 9"]);
    await app.openSettingsPage();
    await act(async () => app.row(/^Kept prompts/)!.querySelector("button")!.click());
    await app.settle(100);
    expect(deviceStorage.text()).not.toMatch(/short prompt|Rewritten as/);
  });

  it("is left alone by an app connected to another Paseo host", async () => {
    await rewriteDraft();
    const here = app;
    await here.leave();
    app = await openPaseo({ host: "host-2" });
    await app.type("short prompt 9");
    await app.settle(5_000);
    expect(app.pills()).toEqual(["Rewrite"]);
    await app.quit();
    app = here;
    await app.answer(REWRITE);
    await app.kill();
    await app.reopen();
    expect(app.text()).toBe(REWRITE);
    expect(app.pills()).toEqual(["Undo", "Read"]);
  });
});

describe.each([["a phone", false], ["a desktop", true]] as const)("a rewrite that ends while another screen is open, on %s", (_device, desktop) => {
  beforeEach(async () => {
    await app.quit();
    app = await openPaseo({ desktop });
    await rewriteDraft();
    await app.open("agent-2");
  });

  it("is told there, once", async () => {
    await app.answer(REWRITE);
    expect(app.toasts()).toEqual(["Rewrite ready. It waits where you started it."]);
    await app.settle(10_000);
    await app.open("agent-1");
    await app.settle(1_000);
    expect(app.pills()).toEqual(["Undo", "Read"]);
    expect([...app.toasts(), ...app.notices()]).toHaveLength(1);
  });

  it("is told there with its reason when it failed, once", async () => {
    app.modelCalls[0]!.refuse(429);
    await app.settle(10_000);
    expect(app.toasts()).toEqual([expect.stringContaining("429")]);
    await app.open("agent-1");
    await app.settle(1_000);
    expect(app.pills()).toEqual(["Couldn't rewrite", "Try again"]);
    expect([...app.toasts(), ...app.notices()]).toHaveLength(1);
  });

  it("is told by a notice when the app itself is not looked at", async () => {
    if (desktop) app.coverWindow();
    else app.lookAway();
    await app.answer(REWRITE);
    await app.settle(10_000);
    expect(app.notices()).toMatchObject([READY]);
    app.lookAgain();
    await app.open("agent-1");
    await app.settle(1_000);
    expect(app.toasts()).toEqual([]);
  });
});

describe("a notice that a rewrite has ended", () => {
  it("comes when the phone went away, and opens the agent", async () => {
    await rewriteDraft();
    await app.disconnect();
    await app.answer(REWRITE);
    await app.settle(4_000);
    expect(app.notices()).toMatchObject([READY]);
    await app.reconnect();
    await app.settle(10_000);
    expect(app.notices()).toHaveLength(1);
  });

  it("comes when nobody looks at the app that runs it", async () => {
    await rewriteDraft();
    app.lookAway();
    await app.answer(REWRITE);
    await app.settle(4_000);
    expect(app.notices()).toMatchObject([READY]);
    await app.settle(10_000);
    expect(app.notices()).toHaveLength(1);
  });

  it("comes when the desktop's window is behind another one, and nothing repeats it later", async () => {
    await app.quit();
    app = await openPaseo({ desktop: true });
    await rewriteDraft();
    app.coverWindow();
    await app.answer(REWRITE);
    await app.settle(10_000);
    expect(app.notices()).toMatchObject([READY]);
    app.lookAgain();
    await app.settle(1_000);
    expect(app.pills()).toEqual(["Undo", "Read"]);
    expect(app.toasts()).toEqual([]);
  });

  it("says when there is something to try again", async () => {
    await rewriteDraft();
    app.lookAway();
    app.modelCalls[0]!.refuse(429);
    await app.settle(4_000);
    expect(app.notices()).toMatchObject([{ body: "The rewrite didn't finish. Tap to try again." }]);
  });

  it("does not come to someone who sees it land, or who stopped it", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    expect(app.toasts()).toEqual(["Rewritten"]);
    await app.press("Undo");
    await app.press("Rewrite");
    await app.settle(2_000);
    await app.press("Stop");
    await app.settle(10_000);
    expect(app.notices()).toEqual([]);
  });

  it("carries nothing of the prompt but what is in the agent's title", async () => {
    await rewriteDraft();
    app.lookAway();
    await app.answer(REWRITE);
    await app.settle(4_000);
    expect(app.notices()).toHaveLength(1);
    expect(JSON.stringify(app.notices())).not.toMatch(/login page/i);
  });
});
