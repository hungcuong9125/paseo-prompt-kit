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
/** The green of PromptKit's logo. */
const GREEN = shown("#2A9566");
const GREY = shown(theme.colors.foregroundMuted);

const ON = { runningEffect: true };
const OFF = { runningEffect: false };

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

/** One control in sight is green, with its light, and no spinner. */
function expectGreen(): void {
  expect(app.bordered(GREEN)).toHaveLength(1);
  expect(app.lights()).toHaveLength(1);
  expect(app.spinners()).toEqual([]);
}
/** One small grey spinner, as before there was an effect. */
function expectPlain(): void {
  expect(app.spinners()).toEqual([GREY]);
  expectNoEffect();
}
function expectNoEffect(): void {
  expect(app.bordered(GREEN)).toEqual([]);
  expect(app.lights()).toEqual([]);
  expect(app.moving()).toEqual([]);
}
function expectQuiet(): void {
  expect(app.spinners()).toEqual([]);
  expectNoEffect();
}

const PLACES = [
  ["the pill on a phone", { desktop: false, draft: null }],
  ["the pill on a desktop", { desktop: true, draft: null }],
  ["the control of a new agent on a phone", { desktop: false, draft: "draft" }],
  ["the control of a new agent on a desktop", { desktop: true, draft: "draft" }],
  ["the control of a new workspace on a desktop", { desktop: true, draft: "new-workspace" }],
] as const;

describe.each([
  ["on", ON, expectGreen],
  ["off", OFF, expectPlain],
] as const)("with the effect %s", (_state, settings, expectRunning) => {
  describe.each(PLACES)("%s", (_place, { desktop, draft }) => {
    beforeEach(async () => {
      app = await openPaseo({ desktop, settings });
      if (draft !== null) await app.openDraft(draft);
      await app.type(DRAFT);
      if (draft !== null) await app.openAgentSettings();
      expectQuiet();
      await (draft === null ? app.press("Rewrite") : app.pressControl());
      expectRunning();
    });

    it("shows a rewrite until it is done", async () => {
      await app.settle(5_000);
      expectRunning();
      await app.answer(REWRITE);
      expect(app.text()).toBe(REWRITE);
      expectQuiet();
    });

    it("shows a rewrite until it fails", async () => {
      await refuse();
      expectQuiet();
    });

    it("shows a rewrite until it is stopped, also while Paseo has yet to confirm that", async () => {
      await app.settle(3_000);
      await app.disconnect();
      if (draft === null) await app.press("Stop");
      else {
        if (app.sheet() === null) await app.pressControl();
        await app.tap("Stop");
      }
      expect(draft === null ? app.pills() : app.control()).toEqual(draft === null ? ["Stopping"] : expect.stringContaining("Stopping"));
      expectRunning();
      await app.reconnect();
      await app.settle(5_000);
      expect(app.modelCalls[0]!.aborted).toBe(true);
      expectQuiet();
    });
  });

  it("shows that it waits for Paseo", async () => {
    app = await openPaseo({ settings });
    await app.type(DRAFT);
    await app.press("Rewrite");
    await app.disconnect();
    await app.settle(60_000);
    expect(app.pills()).toEqual(["Waiting for Paseo", "Stop"]);
    expectRunning();
  });

  describe("the line on a phone's New workspace screen", () => {
    beforeEach(async () => {
      app = await openPaseo({ settings });
      await app.openDraft("new-workspace");
      await app.type(DRAFT);
      expect(app.setup()).toBe("");
      await app.openAgentSettings();
      await app.pressControl();
      await app.closeAgentSettings();
      expect(app.setup()).toBe(LINE);
      expectRunning();
    });

    it("goes when the rewrite is done", async () => {
      await app.answer(REWRITE);
      expect(app.setup()).toBe("");
      expectQuiet();
    });

    it("goes when the rewrite fails", async () => {
      await refuse();
      expect(app.setup()).toBe("");
      expectQuiet();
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
      expectRunning();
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
      expectRunning();
      await app.answer(REWRITE);
      expect(app.setup()).toBe("");
    });
  });
});

describe("the panel of a running rewrite", () => {
  const spinner = () => app.sheetElement()!.querySelector("[data-spinner]");
  const light = () => app.sheetElement()!.querySelector("[data-light]");

  it("shows the light instead of its spinner, then on its rail", async () => {
    app = await openPaseo();
    await app.type(DRAFT);
    await app.press("Rewrite");
    await app.press("Rewriting");
    expect(spinner()).toBeNull();
    expect(light()).not.toBeNull();
    await app.settle(4_000);
    expect(app.sheet()).toContain("stops at");
    expect(light()).not.toBeNull();
  });

  it("keeps its spinner and its rail as they were with the effect off", async () => {
    app = await openPaseo({ settings: OFF });
    await app.type(DRAFT);
    await app.press("Rewrite");
    await app.press("Rewriting");
    expect(spinner()).not.toBeNull();
    expect(light()).toBeNull();
    await app.settle(4_000);
    expect(app.sheet()).toContain("stops at");
    expect(light()).toBeNull();
  });
});

describe("the switch", () => {
  beforeEach(async () => {
    app = await openPaseo();
    await app.type(DRAFT);
    await app.press("Rewrite");
    await app.settle(3_000);
  });

  it("changes a rewrite that runs, both ways, without touching it", async () => {
    expectGreen();
    await app.saveSettings(OFF);
    expect(app.pills()).toEqual(["Rewriting 3 s", "Stop"]);
    expectPlain();
    await app.saveSettings(ON);
    expectGreen();
    await app.answer(REWRITE);
    expect(app.text()).toBe(REWRITE);
  });

  it.each([
    ["on", ON, expectGreen],
    ["off", OFF, expectPlain],
  ])("stays %s while the settings can't be read any more", async (_state, settings, expectRunning) => {
    await app.saveSettings(settings);
    await app.breakSettings();
    expectRunning();
  });

  it("is waited for after a start: a running rewrite is plain until the settings are read", async () => {
    await app.kill();
    app.hangSettings();
    await app.reopen();
    expect(app.pills()[0]).toMatch(/^Rewriting/);
    expectPlain();
    await app.saveSettings(ON);
    expectGreen();
  });

  it("keeps the pill, so a panel opened from it stays at its place", async () => {
    const pill = app.pillElement(/^Rewriting/);
    await app.saveSettings(OFF);
    expect(app.pillElement(/^Rewriting/)).toBe(pill);
    await refuse();
    expect(app.pillElement(/^Couldn't rewrite/)).toBe(pill);
  });
});

describe("the light", () => {
  it("stands still in the middle on a device that asks for less motion, also when asked while it moves", async () => {
    app = await openPaseo();
    await app.type(DRAFT);
    await app.press("Rewrite");
    expect(app.moving()).toHaveLength(1);
    await app.changeDevice({ reducedMotion: true });
    expect(app.moving()).toEqual([]);
    expect(app.lights()).toEqual([0]);
    expect(app.bordered(GREEN)).toHaveLength(1);
    await app.changeDevice({ reducedMotion: false });
    expect(app.moving()).toHaveLength(1);
  });

  it("is moved by the phone's native driver, and rests while Paseo hides its screen without closing it", async () => {
    app = await openPaseo();
    await app.type(DRAFT);
    await app.press("Rewrite");
    expect(app.moving()).toEqual(["native driver"]);
    await app.changeDevice({ width: 0 });
    expect(app.moving()).toEqual([]);
    await app.changeDevice({ width: 120 });
    expect(app.moving()).toEqual(["native driver"]);
    await app.leave();
    expect(app.moving()).toEqual([]);
  });

  it("is moved by the browser on a desktop, and rests in a hidden tab", async () => {
    app = await openPaseo({ desktop: true });
    await app.type(DRAFT);
    await app.press("Rewrite");
    expect(app.moving()).toEqual(["browser"]);
    await app.open("agent-2");
    expect(app.moving()).toEqual([]);
    await app.open("agent-1");
    expect(app.moving()).toEqual(["browser"]);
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
    expectGreen();
    expect(app.setup()).toBe("");
  });
});
