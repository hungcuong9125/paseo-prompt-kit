import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("react-native", async () => (await import("./mocks.js")).reactNativeMock);
vi.mock("@getpaseo/plugin/client/ui", async () => (await import("./mocks.js")).pluginUiMock);
vi.mock("@getpaseo/plugin/client/react-native", async () => (await import("./mocks.js")).pluginReactNativeMock);

const daemon = vi.hoisted(() => ({ answers: {} as Record<string, (input: never) => Promise<unknown>> }));
vi.mock("@getpaseo/plugin/client", async () => ({
  useSettings: (await import("./stored-settings.js")).useStoredSettings,
  useRpc: ({ name }: { name: string }) => daemon.answers[name],
}));

import { ACTION_SAMPLES } from "../../client/settings/action-samples.js";
import { DRAFTED } from "../../client/settings/draft.js";
import { PromptKitSettingsScreen } from "../../client/settings/settings-screen.js";
import { listActions, summarizeActions } from "../../shared/action-registry/registry.js";
import type { ActionPack } from "../../shared/action-registry/schema.js";
import { TIMEOUT_MS, promptKitSettings, promptKitSettingsSchema, type PromptKitSettings } from "../../shared/settings.js";
import { theme } from "./mocks.js";
import { PaseoApp, STALE, SettingsFile } from "./stored-settings.js";

const [GENERAL, SECOND, THIRD] = listActions();
const DEFAULTS = promptKitSettings.schema.parse({});
const EFFECT = "Highlight a running rewrite";
const TIMEOUT = "Timeout (ms)";
const OFFLINE = "Paseo is not connected.";
const OWN: ActionPack = { ...ACTION_SAMPLES[0]!.pack, id: "own", title: "Own prompt" };
const ENDPOINT = {
  id: "mine",
  label: "Mine",
  protocol: "openai",
  baseUrl: "https://one.example/v1",
  keySource: "secrets_file",
  apiKeyEnv: "MINE",
  accountIdVar: "",
  models: ["model-a", "model-b"],
};
const FOUND = ["model-c"];
const OVER_API = { transport: "api", apiEndpoints: [ENDPOINT], apiEndpointId: "mine", apiModel: "model-a" };

daemon.answers = {
  "prompt-kit.actions.list": async (input: PromptKitSettings) => summarizeActions(input.customActions, input.actionOverrides),
  "prompt-kit.providers": async () => ({
    providers: [
      { provider: "openai", label: "OpenAI", available: true, models: [{ id: "gpt-5", label: "GPT-5", thinkingOptions: [] }] },
      { provider: "mystery", label: "Mystery", available: true, models: [] },
    ],
  }),
  "prompt-kit.api.test": async () => ({ status: "ok", models: FOUND }),
  "prompt-kit.secrets.status": async () => ({ status: "ok", stored: false }),
  "prompt-kit.secrets.write": async () => ({ status: "ok" }),
};

let file: SettingsFile;
let root: Root;
let view: HTMLDivElement;

const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 8; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });

/** Goes to the settings screen, or leaves it; the Paseo app around it stays open. */
async function go(where: "settings" | "elsewhere") {
  const props = { theme, host: { id: "h", label: "Local" }, layout: { compact: false, platform: "web" as const } };
  await act(async () => root.render(<PaseoApp file={file}>{where === "settings" ? <PromptKitSettingsScreen {...props} /> : null}</PaseoApp>));
  await settle();
}
async function open(values?: Record<string, unknown>) {
  file = new SettingsFile(promptKitSettings, values);
  view = document.createElement("div");
  document.body.append(view);
  root = createRoot(view);
  await go("settings");
}
afterEach(async () => {
  await act(async () => root.unmount());
  view.remove();
});

const byId = <Kind extends HTMLElement = HTMLElement>(id: string) => view.querySelector<Kind>(`[data-testid="${id}"]`);
function control<Kind extends HTMLElement = HTMLInputElement>(label: string, section = ""): Kind {
  const found = view.querySelector<Kind>(`${section === "" ? "" : `section[data-title="${section}"] `}[data-label="${label}"]`);
  if (found === null) throw new Error(`no control "${label}"`);
  return found;
}
const shownBy = (label: string) => (control(label).type === "checkbox" ? control(label).checked : control(label).value);
/** The control's row; it holds its words and its error. */
const row = (label: string) => control(label).closest("[data-row]")!;
const problemAt = (label: string) => row(label).querySelector("[data-error]")?.textContent ?? null;

const bars = () =>
  Array.from(view.querySelectorAll<HTMLElement>('[data-testid^="prompt-kit-unsaved-"]')).filter((node) => !node.dataset.testid!.endsWith("-title"));
const bar = () => bars()[0]?.textContent ?? null;
/** The control right before the first save bar on the screen. */
const aboveBar = () =>
  Array.from(view.querySelectorAll("input, select, textarea, button[data-label]"))
    .filter((node) => (node.compareDocumentPosition(bars()[0]!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)
    .at(-1);

async function type(input: HTMLElement, text: string) {
  const { set } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")!;
  await act(async () => {
    set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function choose(label: string, value: string) {
  await act(async () => {
    control<HTMLSelectElement>(label).value = value;
    control(label).dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}
async function click(button: HTMLElement | null) {
  if (button === null) throw new Error("nothing to press");
  await act(async () => button.click());
  await settle();
}
const flip = (label: string) => click(control(label));
const save = (from: ParentNode = view) => click(from.querySelector<HTMLElement>('[data-testid="prompt-kit-save"]'));
const discard = () => click(byId("prompt-kit-discard"));
const toggleAdvanced = () => click(byId("prompt-kit-advanced-toggle"));

/** The choices that need no Save, and what is stored after each. */
const CHOICES = [
  { label: SECOND!.title, make: () => flip(SECOND!.title), stored: { actionEnabled: { [SECOND!.id]: true } } },
  { label: EFFECT, make: () => flip(EFFECT), stored: { runningEffect: false } },
  { label: "Debug log", make: () => flip("Debug log"), stored: { debugLog: true } },
  { label: "Output language", make: () => choose("Output language", "vi"), stored: { outputLanguage: "vi" } },
];

/** One change in each part that waits for Save: the control it is made in, and what Save stores. */
const DRAFTS = [
  {
    part: "a bundled prompt",
    make: async () => {
      await click(control(GENERAL!.title, "Prompts"));
      await type(byId("prompt-kit-default-task")!, "My own task.");
    },
    at: () => byId("prompt-kit-default-task"),
    stored: { actionOverrides: { [GENERAL!.id]: { system: GENERAL!.systemPrompt, task: "My own task." } } },
  },
  {
    part: "a prompt being added",
    make: () => click(control("Add prompt")),
    at: () => byId("prompt-kit-custom-json"),
    stored: { customActions: [ACTION_SAMPLES[0]!.pack] },
  },
  {
    part: "the model source",
    make: () => choose("Model source", "dedicated"),
    at: () => control("Model source"),
    stored: { modelMode: "dedicated" },
  },
  {
    part: "the timeout",
    make: () => type(control(TIMEOUT), "9000"),
    at: () => control(TIMEOUT),
    stored: { timeoutMs: 9000 },
  },
  {
    part: "a provider's CLI",
    make: () => choose("No provider is mapped", "mystery"),
    at: () => control("Mystery"),
    stored: { providerCli: { mystery: "pi" } },
  },
];

async function openWithAdvanced(values?: Record<string, unknown>) {
  await open(values);
  await toggleAdvanced();
}

describe("a choice that is complete in itself", () => {
  it.each(CHOICES)("stores $label the moment it is made, with no Save", async ({ label, make, stored }) => {
    await openWithAdvanced();
    await make();
    expect(file.asked).toHaveLength(1);
    expect(file.values()).toEqual({ ...DEFAULTS, ...stored });
    expect(byId("prompt-kit-save")).toBeNull();
    expect(row(label).textContent).toContain("Saved.");
  });

  it.each(CHOICES)("puts $label back when it is not stored, and says why there", async ({ label, make }) => {
    await openWithAdvanced();
    const before = shownBy(label);
    file.failNextWrite(OFFLINE);
    await make();
    expect(shownBy(label)).toBe(before);
    expect(problemAt(label)).toBe(`Not saved. ${OFFLINE}`);
    expect(file.values()).toEqual(DEFAULTS);
  });

  it("shows the choice at once while a slow daemon stores it", async () => {
    await open();
    const release = file.hold();
    await flip(EFFECT);
    expect(shownBy(EFFECT)).toBe(false);
    expect(row(EFFECT).textContent).not.toContain("Saved.");
    release();
    await settle();
    expect(row(EFFECT).textContent).toContain("Saved.");
  });

  it.each([[2, true], [3, false]])("ends as the person left it after %i quick flips, each stored once and in order", async (flips, left) => {
    await open();
    const release = file.hold();
    for (let done = 0; done < flips; done += 1) await flip(EFFECT);
    expect(shownBy(EFFECT)).toBe(left);
    release();
    await settle();
    expect(file.values().runningEffect).toBe(left);
    expect(shownBy(EFFECT)).toBe(left);
    expect(file.asked.map((values) => values.runningEffect)).toEqual([false, true, false].slice(0, flips));
    expect(problemAt(EFFECT)).toBeNull();
  });

  it("says only that the last of two quick flips was saved when the first one failed", async () => {
    await open();
    file.failNextWrite(OFFLINE);
    const release = file.hold();
    await flip(EFFECT);
    await flip(EFFECT);
    release();
    await settle();
    expect(file.values().runningEffect).toBe(true);
    expect(shownBy(EFFECT)).toBe(true);
    expect(row(EFFECT).textContent).toContain("Saved.");
    expect(problemAt(EFFECT)).toBeNull();
  });

  it("says only that the last of two quick flips failed when the first one was saved", async () => {
    await open();
    const release = file.hold();
    await flip(EFFECT);
    await flip(EFFECT);
    file.failNextWrite(OFFLINE, 1);
    release();
    await settle();
    expect(file.values().runningEffect).toBe(false);
    expect(shownBy(EFFECT)).toBe(false);
    expect(problemAt(EFFECT)).toBe(`Not saved. ${OFFLINE}`);
    expect(row(EFFECT).textContent).not.toContain("Saved.");
  });

  it("keeps quick flips of different switches", async () => {
    await open();
    const release = file.hold();
    await flip(SECOND!.title);
    await flip(THIRD!.title);
    await flip(EFFECT);
    release();
    await settle();
    expect(file.values()).toMatchObject({ actionEnabled: { [SECOND!.id]: true, [THIRD!.id]: true }, runningEffect: false });
    expect(file.asked).toHaveLength(3);
  });

  it("can be made again after a failure", async () => {
    await open();
    file.failNextWrite(OFFLINE);
    await flip(EFFECT);
    await flip(EFFECT);
    expect(file.values().runningEffect).toBe(false);
    expect(problemAt(EFFECT)).toBeNull();
  });

  it("says beside the switches that none is on, and in the bar at the top", async () => {
    await open();
    await flip(GENERAL!.title);
    expect(file.values().actionEnabled).toEqual({ [GENERAL!.id]: false });
    expect(view.querySelector('section[data-title="Actions"] [data-row="No action is on"]')?.textContent).toContain("no Rewrite pill");
    expect(byId("prompt-kit-status-title")!.textContent).toContain("Not ready");
  });
});

describe("a part that waits for Save", () => {
  it.each(DRAFTS)("shows Save right under $part, and stores it on Save only", async ({ make, at, stored }) => {
    await openWithAdvanced();
    await make();
    expect(bar()).toContain("Unsaved changes");
    expect(aboveBar()).toBe(at());
    expect(file.asked).toHaveLength(0);
    await save();
    expect(file.asked).toHaveLength(1);
    expect(file.values()).toEqual({ ...DEFAULTS, ...stored });
    expect(bar()).toBe("Saved");
    expect(aboveBar()).toBe(at());
  });

  it.each(DRAFTS)("goes back to what is stored when $part is discarded", async ({ make }) => {
    await openWithAdvanced();
    const before = view.innerHTML;
    await make();
    await discard();
    expect(view.innerHTML).toBe(before);
    expect(control(TIMEOUT).value).toBe(String(TIMEOUT_MS.default));
    expect(file.asked).toHaveLength(0);
  });

  it("is not unsaved once it is back to what is stored, nor after a connection test that finds nothing new", async () => {
    await openWithAdvanced({ ...OVER_API, apiEndpoints: [{ ...ENDPOINT, models: FOUND }] });
    await click(control("Connection"));
    expect(bars()).toHaveLength(0);
    await type(control(TIMEOUT), "9000");
    await type(control(TIMEOUT), String(TIMEOUT_MS.default));
    expect(bar()).toBe("Saved");
    expect(file.asked).toHaveLength(0);
  });

  it.each([
    ["Name", "label", "Renamed"],
    ["Base URL", "baseUrl", "https://two.example/v1"],
    ["Key variable", "apiKeyEnv", "OTHER"],
  ])("keeps Save under the endpoint's %s while that is typed", async (label, key, text) => {
    await open(OVER_API);
    await choose("Model", "model-b");
    const input = control(label);
    await type(input, text);
    expect(aboveBar()).toBe(input);
    expect(bars()).toHaveLength(1);
    await save();
    expect(file.values()).toMatchObject({ apiModel: "model-b", apiEndpoints: [{ ...ENDPOINT, [key]: text }] });
  });

  it("keeps Save where Remove was pressed", async () => {
    await open(OVER_API);
    await click(control("Remove endpoint"));
    expect(aboveBar()).toBe(control("Remove endpoint"));
    expect(control("Base URL").disabled).toBe(true);
    await save();
    expect(file.values()).toMatchObject({ apiEndpoints: [], apiEndpointId: null, apiModel: null });
    expect(bar()).toBe("Saved");
  });

  it("keeps Save where a bundled prompt was reset, and at the end of its long editor", async () => {
    await open({ actionOverrides: { [GENERAL!.id]: { system: "Mine", task: "Mine too" } } });
    await click(control(GENERAL!.title, "Prompts"));
    await click(byId("prompt-kit-default-reset"));
    await click(byId("prompt-kit-default-reset"));
    expect(byId<HTMLTextAreaElement>("prompt-kit-default-system")!.value).toBe(GENERAL!.systemPrompt);
    expect(bars()).toHaveLength(1);
    await save();
    expect(file.values().actionOverrides).toEqual({});
    await type(byId("prompt-kit-default-system")!, "Mine again");
    expect(bars()).toHaveLength(2);
    expect(aboveBar()).toBe(byId("prompt-kit-default-system"));
  });

  it("deletes a prompt of one's own on Save", async () => {
    await open({ customActions: [OWN], actionEnabled: { own: true } });
    await click(control("Own prompt", "Prompts"));
    await click(byId("prompt-kit-custom-delete"));
    expect(file.asked).toHaveLength(0);
    await save();
    expect(file.values()).toEqual(DEFAULTS);
    expect(bar()).toBe("Saved");
  });

  it("goes on editing a prompt after it was added", async () => {
    await open();
    await click(control("Add prompt"));
    await save();
    const { pack } = ACTION_SAMPLES[0]!;
    await type(byId("prompt-kit-custom-json")!, JSON.stringify({ ...pack, title: "Second thought" }));
    await save();
    expect(file.values().customActions).toEqual([{ ...pack, title: "Second thought" }]);
  });

  it("stays in sight when Advanced is closed over it", async () => {
    await openWithAdvanced();
    await type(control(TIMEOUT), "9000");
    await toggleAdvanced();
    expect(view.querySelector('section[data-title="Advanced"]')!.contains(bars()[0]!)).toBe(true);
    await save();
    expect(file.values().timeoutMs).toBe(9000);
  });

  it("is saved by itself, and leaves the draft of another part", async () => {
    await openWithAdvanced();
    await choose("Model source", "dedicated");
    await type(control(TIMEOUT), "9000");
    expect(byId("prompt-kit-status")!.textContent).toContain("Unsaved changes in Rewrite engine, Advanced.");
    await save(bars()[1]);
    expect(file.values()).toEqual({ ...DEFAULTS, timeoutMs: 9000 });
    expect(shownBy("Model source")).toBe("dedicated");
    await save(bars()[0]);
    expect(file.values()).toEqual({ ...DEFAULTS, timeoutMs: 9000, modelMode: "dedicated" });
  });

  it("says why a Save failed, keeps what was typed, and saves it on the next try", async () => {
    await openWithAdvanced();
    await type(control(TIMEOUT), "9000");
    file.failNextWrite(OFFLINE);
    await save();
    expect(bar()).toContain("save failed");
    expect(bar()).toContain(OFFLINE);
    expect(control(TIMEOUT).value).toBe("9000");
    await save();
    expect(file.values().timeoutMs).toBe(9000);
  });

  it("has the bar at the top report what is stored, and Save what it would bring", async () => {
    await open();
    await choose("Transport", "api");
    expect(byId("prompt-kit-status-title")!.textContent).toBe("Configured · Provider CLI · current agent model");
    expect(bar()).toContain("Once saved: Not ready · Direct API · no endpoint. Add an API endpoint");
    await save();
    expect(byId("prompt-kit-status-title")!.textContent).toBe("Not ready · Direct API · no endpoint");
  });

  it("keeps an API key that is typed but not stored when the endpoint is saved", async () => {
    await open(OVER_API);
    const secret = crypto.randomUUID();
    await type(control("API key"), secret);
    await choose("Model", "model-b");
    await save();
    expect(control("API key").value).toBe(secret);
    expect(JSON.stringify(file.asked)).not.toContain(secret);
  });
});

describe("a choice made while a draft is open elsewhere", () => {
  it.each(DRAFTS)("leaves $part unsaved, and both are kept once that is saved", async ({ make, stored }) => {
    await openWithAdvanced();
    await make();
    await flip(EFFECT);
    expect(file.values()).toEqual({ ...DEFAULTS, runningEffect: false });
    expect(bar()).toContain("Unsaved changes");
    await save();
    expect(file.values()).toEqual({ ...DEFAULTS, ...stored, runningEffect: false });
    expect(bar()).toBe("Saved");
  });

  it("waits its turn while that draft is being saved", async () => {
    await openWithAdvanced();
    await type(control(TIMEOUT), "9000");
    const release = file.hold();
    await save();
    await flip(EFFECT);
    release();
    await settle();
    expect(file.values()).toEqual({ ...DEFAULTS, timeoutMs: 9000, runningEffect: false });
    expect(file.asked).toHaveLength(2);
  });

  it("keeps the switch of a prompt that is being renamed as the person left it", async () => {
    await open({ customActions: [OWN], actionEnabled: { own: true } });
    await click(control("Own prompt", "Prompts"));
    await type(byId("prompt-kit-custom-json")!, JSON.stringify({ ...OWN, id: "renamed" }));
    await click(control("Own prompt", "Actions"));
    await save();
    expect(file.values()).toMatchObject({ customActions: [{ id: "renamed" }], actionEnabled: { renamed: false } });
  });
});

describe("another open Paseo app saves meanwhile", () => {
  async function savedElsewhere(change: Record<string, unknown>) {
    file.saveElsewhere(change);
    file.tell();
    await settle();
  }

  it("shows its values here, in a typed field too", async () => {
    await openWithAdvanced();
    await savedElsewhere({ timeoutMs: 7000, runningEffect: false });
    expect(control(TIMEOUT).value).toBe("7000");
    expect(shownBy(EFFECT)).toBe(false);
  });

  it("keeps both when it changed something else than the open draft", async () => {
    await openWithAdvanced();
    await type(control(TIMEOUT), "9000");
    await savedElsewhere({ outputLanguage: "vi" });
    await save();
    expect(file.values()).toEqual({ ...DEFAULTS, timeoutMs: 9000, outputLanguage: "vi" });
  });

  it("is never saved over: the draft stays, says so, and Discard shows the other value", async () => {
    await openWithAdvanced();
    await type(control(TIMEOUT), "9000");
    await savedElsewhere({ timeoutMs: 7000 });
    expect(bar()).toContain("changed in another open Paseo app");
    expect(byId<HTMLButtonElement>("prompt-kit-save")!.disabled).toBe(true);
    expect(control(TIMEOUT).value).toBe("9000");
    await discard();
    expect(control(TIMEOUT).value).toBe("7000");
    expect(file.values().timeoutMs).toBe(7000);
  });

  it("does not send a Save that was waiting its turn when the same part changed", async () => {
    await openWithAdvanced();
    const release = file.hold();
    await flip(EFFECT);
    await type(control(TIMEOUT), "9000");
    await save();
    await savedElsewhere({ timeoutMs: 7000 });
    release();
    await settle();
    expect(file.asked.map((values) => values.timeoutMs)).toEqual([DEFAULTS.timeoutMs]);
    expect(file.values().timeoutMs).toBe(7000);
    expect(control(TIMEOUT).value).toBe("9000");
    expect(bar()).toContain("changed in another open Paseo app");
    await discard();
    expect(control(TIMEOUT).value).toBe("7000");
  });

  it("refuses a choice and a Save made before this app has heard of it, and says why there", async () => {
    await openWithAdvanced();
    file.saveElsewhere({ timeoutMs: 7000 });
    await flip(EFFECT);
    expect(problemAt(EFFECT)).toBe(`Not saved. ${STALE}`);
    expect(shownBy(EFFECT)).toBe(true);
    await type(control(TIMEOUT), "9000");
    await save();
    expect(bar()).toContain(STALE);
    expect(file.values()).toEqual({ ...DEFAULTS, timeoutMs: 7000 });
  });
});

describe("leaving the screen while a save is on its way", () => {
  const SAVES = [
    { what: "a choice", make: () => flip(EFFECT), stored: { runningEffect: false } },
    { what: "a draft", make: async () => { await type(control(TIMEOUT), "9000"); await save(); }, stored: { timeoutMs: 9000 } },
  ];

  it.each(SAVES)("still stores $what, and the screen opens again with it and can save", async ({ make, stored }) => {
    await openWithAdvanced();
    const release = file.hold();
    await make();
    const complaints = vi.spyOn(console, "error");
    await go("elsewhere");
    expect(file.values()).toEqual(DEFAULTS);
    release();
    await settle();
    expect(complaints).not.toHaveBeenCalled();
    complaints.mockRestore();
    expect(file.values()).toEqual({ ...DEFAULTS, ...stored });
    await go("settings");
    await flip(SECOND!.title);
    expect(file.values()).toEqual({ ...DEFAULTS, ...stored, actionEnabled: { [SECOND!.id]: true } });
  });

  it.each(SAVES)("shows what is stored when $what failed after that", async ({ make }) => {
    await openWithAdvanced();
    file.failNextWrite(OFFLINE);
    const release = file.hold();
    await make();
    const complaints = vi.spyOn(console, "error");
    await go("elsewhere");
    release();
    await settle();
    expect(complaints).not.toHaveBeenCalled();
    complaints.mockRestore();
    await go("settings");
    expect(file.values()).toEqual(DEFAULTS);
    expect(shownBy(EFFECT)).toBe(true);
    expect(bar()).toBeNull();
  });
});

describe("every setting", () => {
  it("either waits for Save in one part, or is stored by a choice tried above", () => {
    const drafted: string[] = Object.values(DRAFTED).flat();
    const immediate = CHOICES.flatMap(({ stored }) => Object.keys(stored));
    expect([...drafted, ...immediate].sort()).toEqual(Object.keys(promptKitSettingsSchema.shape).sort());
  });
});

describe("settings saved by 0.9.1", () => {
  it("load as before and take a choice", async () => {
    const { runningEffect: _addedSince, ...stored } = promptKitSettings.schema.parse({ timeoutMs: 12_000, customActions: [OWN], ...OVER_API });
    await open(stored);
    expect(shownBy(EFFECT)).toBe(true);
    expect(byId("prompt-kit-status-title")!.textContent).toBe("Configured · Direct API · mine · model-a");
    await flip(EFFECT);
    expect(file.values()).toEqual({ ...stored, runningEffect: false });
  });
});
