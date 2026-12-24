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
import { theme } from "./mocks.js";

const DRAFT = "make the login page better";
const REWRITE = "Improve the login page: clearer errors and a visible loading state.";
const LINE = "Rewriting…";

/** A colour as the DOM gives it back. */
function shown(hex: string): string {
  const probe = document.createElement("i");
  probe.style.color = hex;
  return probe.style.color;
}
const RUNNING = shown(theme.colors.statusSuccess);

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

async function refuse(): Promise<void> {
  app.modelCalls.at(-1)!.refuse(429);
  await app.settle();
}

describe.each([
  ["the pill on a phone", { desktop: false, draft: null }],
  ["the pill on a desktop", { desktop: true, draft: null }],
  ["the control of a new agent on a phone", { desktop: false, draft: "draft" }],
  ["the control of a new agent on a desktop", { desktop: true, draft: "draft" }],
  ["the control of a new workspace on a desktop", { desktop: true, draft: "new-workspace" }],
] as const)("%s", (_place, { desktop, draft }) => {
  beforeEach(async () => {
    app = await openPaseo({ desktop });
    if (draft !== null) await app.openDraft(draft);
    await app.type(DRAFT);
    if (draft !== null) await app.openAgentSettings();
    expect(app.spinners()).toEqual([]);
    await (draft === null ? app.press("Rewrite") : app.pressControl());
    expect(app.spinners()).toEqual([RUNNING]);
  });

  it("has the running colour until the rewrite is done", async () => {
    await app.settle(5_000);
    expect(app.spinners()).toEqual([RUNNING]);
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
    expect(app.spinners()).toEqual([]);
  });

  it("loses the running colour when the rewrite fails", async () => {
    await refuse();
    expect(app.spinners()).toEqual([]);
  });

  it("loses the running colour when the rewrite is stopped", async () => {
    await app.settle(3_000);
    if (draft === null) await app.press("Stop");
    else {
      if (app.sheet() === null) await app.pressControl();
      await app.tap("Stop");
    }
    expect(app.modelCalls[0]!.aborted).toBe(true);
    expect(app.spinners()).toEqual([]);
  });
});

describe("the line on a phone's New workspace screen", () => {
  beforeEach(async () => {
    app = await openPaseo();
    await app.openDraft("new-workspace");
    await app.type(DRAFT);
    expect(app.setup()).toBe("");
    await app.openAgentSettings();
    await app.pressControl();
    await app.closeAgentSettings();
    expect(app.setup()).toBe(LINE);
    expect(app.spinners()).toEqual([RUNNING]);
  });

  it("goes when the rewrite is done", async () => {
    await app.answer(REWRITE);
    expect(app.setup()).toBe("");
  });

  it("goes when the rewrite fails", async () => {
    await refuse();
    expect(app.setup()).toBe("");
  });

  it("goes as soon as Stop is pressed, before Paseo confirms it", async () => {
    await app.openAgentSettings();
    await app.pressControl();
    await app.disconnect();
    await app.tap("Stop");
    expect(app.control()).toContain("Stopping");
    expect(app.setup()).toBe("");
    await app.reconnect();
  });

  it("is there again when the person comes back while the rewrite runs, and not once it ended", async () => {
    await app.open("agent-1");
    expect(app.setup()).toBe("");
    await app.openDraft("new-workspace");
    expect(app.setup()).toBe(LINE);
    await app.open("agent-1");
    await app.answer(REWRITE);
    await app.openDraft("new-workspace");
    expect(app.setup()).toBe("");
  });

  it("is there again after the app was closed, while the rewrite runs", async () => {
    await app.settle(100);
    await app.kill();
    await app.reopen();
    expect(app.setup()).toBe(LINE);
    await app.answer(REWRITE);
    expect(app.setup()).toBe("");
  });
});

describe("the line stays away", () => {
  it("from the New workspace screen while a new agent's prompt is rewritten", async () => {
    app = await openPaseo();
    await app.openDraft("draft");
    await app.type(DRAFT);
    await app.openAgentSettings();
    await app.pressControl();
    await app.openDraft("new-workspace");
    expect(app.setup()).toBe("");
  });

  it("from a desktop, where the control itself is in sight", async () => {
    app = await openPaseo({ desktop: true });
    await app.openDraft("new-workspace");
    await app.type(DRAFT);
    await app.pressControl();
    expect(app.spinners()).toEqual([RUNNING]);
    expect(app.setup()).toBe("");
  });
});
