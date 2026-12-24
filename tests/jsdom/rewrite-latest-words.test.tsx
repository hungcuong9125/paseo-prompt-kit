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
const LONGER = `${REWRITE} Do the signup page too.`;
const SECOND = "Improve both pages: clearer errors, a visible loading state.";
const NEXT = "write the release notes for Friday";

let app: Awaited<ReturnType<typeof openPaseo>>;

const lastPrompt = () => app.modelCalls.at(-1)!.prompt;

async function rewritten(): Promise<void> {
  await app.type(DRAFT);
  await app.press("Rewrite");
  await app.answer(REWRITE);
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

describe("writing on after a rewrite", () => {
  beforeEach(async () => {
    app = await openPaseo();
    await rewritten();
  });

  it("rewrites the old and the new part together at one press, and Undo gives both back", async () => {
    await app.type(LONGER);
    expect(app.pills()).toEqual(["Rewrite", "Undo", "Read"]);
    await app.press("Rewrite");
    expect(lastPrompt()).toContain(LONGER);
    await app.answer(SECOND);
    expect(app.text()).toBe(SECOND);
    await app.press("Undo");
    expect(app.text()).toBe(LONGER);
  });

  it("does the same from the sheet, which says so", async () => {
    await app.type(LONGER);
    await app.press("Read");
    expect(app.choices()).not.toContain("Rewrite again");
    await app.tap("Rewrite this text");
    expect(lastPrompt()).toContain(LONGER);
    await app.answer(SECOND);
    await app.press("Undo");
    expect(app.text()).toBe(LONGER);
  });

  it("does the same after a second attempt at the original failed", async () => {
    await app.press("Read");
    await app.tap("Rewrite again");
    app.modelCalls[1]!.refuse(429);
    await app.settle();
    await app.type(LONGER);
    await app.press("Try again");
    expect(lastPrompt()).toContain(LONGER);
    await app.answer(SECOND);
    await app.press("Undo");
    expect(app.text()).toBe(LONGER);
  });

  it("still knows the new part after Undo and Redo, and after a rewrite that was stopped", async () => {
    await app.type(LONGER);
    await app.press("Undo");
    await app.press("Redo");
    expect(app.pills()).toEqual(["Rewrite", "Undo", "Read"]);
    await app.press("Rewrite");
    await app.settle(2_000);
    await app.press("Stop");
    expect(app.text()).toBe(LONGER);
    await app.press("Rewrite");
    expect(lastPrompt()).toContain(LONGER);
  });

  it("offers Rewrite for a prompt written over the rewrite without emptying the Composer", async () => {
    await app.type(NEXT);
    await app.press("Rewrite");
    expect(lastPrompt()).toContain(NEXT);
    await app.answer(SECOND);
    await app.press("Undo");
    expect(app.text()).toBe(NEXT);
  });

  it("does not take a space at the end for new words, nor spaces alone for a text", async () => {
    await app.type(`${REWRITE} `);
    expect(app.pills()).toEqual(["Undo", "Read"]);
    await app.press("Read");
    await app.type("  ");
    expect(app.sheet()).toContain("0 words");
    await app.tap("Rewrite again");
    expect(lastPrompt()).toContain(DRAFT);
    await app.settle(2_000);
    await app.press("Stop");
    await app.press("Last rewrite");
    await app.tap("Original");
    await app.tap("Put original back");
    expect(app.text()).toBe(DRAFT);
    await app.press("Redo");
    expect(app.text().trim()).toBe(REWRITE);
  });
});

describe("the last rewrite of a prompt that was sent", () => {
  beforeEach(async () => {
    app = await openPaseo();
    await rewritten();
    await app.type("");
  });

  it("stands aside while the next prompt is written, and is back once that is emptied", async () => {
    await app.type(NEXT);
    expect(app.pills()).toEqual(["Rewrite"]);
    await app.type("");
    expect(app.pills()).toEqual(["Last rewrite"]);
  });

  it("never goes over a prompt that came while it was read without a way back to it", async () => {
    await app.press("Last rewrite");
    await app.type(NEXT);
    expect(app.choices()).toEqual(["Rewrite", "Original", "Delete this rewrite", "Put in Composer"]);
    await app.tap("Put in Composer");
    await app.press("Undo");
    expect(app.text()).toBe(NEXT);
  });

  it("can be tried once more in an empty Composer, where the wait and a failure show too", async () => {
    await app.press("Last rewrite");
    await app.tap("Rewrite again");
    expect(lastPrompt()).toContain(DRAFT);
    expect(app.pills()).toEqual(["Rewriting"]);
    app.modelCalls[1]!.refuse(429);
    await app.settle();
    await app.press("Try again");
    expect(lastPrompt()).toContain(DRAFT);
    await app.answer(SECOND);
    expect(app.text()).toBe(SECOND);
  });
});

describe("deleting a rewrite", () => {
  it("takes the last rewrite's pill away for good, also after the app was closed", async () => {
    app = await openPaseo();
    await rewritten();
    await app.type("");
    await app.press("Last rewrite");
    await app.tap("Delete this rewrite");
    expect(app.sheet()).toBeNull();
    expect(app.pills()).toEqual([]);
    await app.settle(100);
    expect(deviceStorage.text()).not.toContain("login page");
    await app.kill();
    await app.reopen();
    expect(app.pills()).toEqual([]);
    await app.type(NEXT);
    expect(app.pills()).toEqual(["Rewrite"]);
  });

  it("leaves the Composer's text alone, and the next rewrite starts from it", async () => {
    app = await openPaseo();
    await rewritten();
    await app.press("Read");
    await app.tap("Delete this rewrite");
    expect(app.text()).toBe(REWRITE);
    expect(app.pills()).toEqual(["Rewrite"]);
    await app.press("Rewrite");
    expect(lastPrompt()).toContain(REWRITE);
  });

  it("touches no other agent's rewrite", async () => {
    app = await openPaseo();
    await rewritten();
    await app.open("agent-2");
    await rewritten();
    await app.press("Read");
    await app.tap("Delete this rewrite");
    await app.open("agent-1");
    expect(app.pills()).toEqual(["Undo", "Read"]);
  });
});

describe("the first prompt of a new workspace on a phone", () => {
  beforeEach(async () => {
    app = await openPaseo();
    await app.openDraft("new-workspace");
    await app.type(DRAFT);
    await app.openAgentSettings();
    await app.pressControl();
    await app.answer(REWRITE);
  });

  it("rewrites what was written since, and Undo gives it back", async () => {
    await app.tap("Edit");
    expect(app.focused()).toBe("new-workspace");
    await app.type(LONGER);
    expect(app.control()).toBe("Rewrite, undo or read: You changed the text since");
    await app.pressControl();
    await app.tap("Rewrite this text");
    expect(lastPrompt()).toContain(LONGER);
    await app.answer(SECOND);
    await app.tap("Original");
    await app.tap("Put original back");
    expect(app.text()).toBe(LONGER);
  });

  it("puts a second attempt in the place of the first when the sheet was closed meanwhile", async () => {
    await app.tap("Rewrite again");
    await app.closeAgentSettings();
    await app.answer(SECOND);
    expect(app.text()).toBe(REWRITE);
    await app.openAgentSettings();
    await app.pressControl();
    expect(app.text()).toBe(SECOND);
    await app.tap("Original");
    await app.tap("Put original back");
    expect(app.text()).toBe(DRAFT);
  });

  it("offers a plain rewrite again once it was deleted", async () => {
    await app.tap("Delete this rewrite");
    expect(app.sheet()).toBeNull();
    expect(app.text()).toBe(REWRITE);
    expect(app.control()).toMatch(/^Rewrite prompt/);
  });
});
