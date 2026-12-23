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
    expect(app.pills()).toEqual(["Undo", "Read"]);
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
    await app.type(DRAFT);
    expect(app.text()).toBe(REWRITE);
    expect(app.pills()).toEqual(["Undo", "Read"]);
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

  it("keeps the twenty latest, and never more than the phone can hold", async () => {
    const draft = (agent: number) => `${DRAFT} ${agent} ${"word ".repeat(3_900)}`;
    for (let agent = 1; agent <= 22; agent += 1) {
      await app.open(`agent-${agent}`);
      await app.type(draft(agent));
      await app.press("Rewrite");
      await app.answer(`Better: ${draft(agent)}`);
      await app.settle(100);
    }
    await app.open("agent-2");
    expect(app.pills()).toEqual(["Rewrite"]);
    await app.open("agent-3");
    expect(app.pills()).toEqual(["Undo", "Read"]);
    expect(deviceStorage.size()).toBeLessThan(500_000);
    await app.kill();
    await app.reopen();
    await app.open("agent-22");
    await app.press("Undo");
    expect(app.text()).toBe(draft(22));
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
    expect(app.notices()).toMatchObject([READY]);
    await app.settle(10_000);
    expect(app.notices()).toHaveLength(1);
  });

  it("says when there is something to try again", async () => {
    await rewriteDraft();
    app.lookAway();
    app.modelCalls[0]!.refuse(429);
    await app.settle();
    expect(app.notices()).toMatchObject([{ body: "The rewrite didn't finish. Tap to try again." }]);
  });

  it("does not come to someone who sees it land, or who stopped it", async () => {
    await rewriteDraft();
    await app.answer(REWRITE);
    await app.press("Undo");
    await app.press("Rewrite");
    await app.settle(2_000);
    await app.press("Stop");
    await app.settle(10_000);
    expect(app.notices()).toEqual([]);
  });

  it("carries nothing of the prompt", async () => {
    await rewriteDraft();
    app.lookAway();
    await app.answer(REWRITE);
    expect(JSON.stringify(app.notices())).not.toMatch(/login page/i);
  });
});
