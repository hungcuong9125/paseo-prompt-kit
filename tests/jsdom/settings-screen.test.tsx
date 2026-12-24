import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { promptKitSettingsSchema, TIMEOUT_MS } from "../../shared/settings.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("react-native", async () => (await import("./mocks.js")).reactNativeMock);
vi.mock("@getpaseo/plugin/client/ui", async () => (await import("./mocks.js")).pluginUiMock);
vi.mock("@getpaseo/plugin/client/react-native", async () => (await import("./mocks.js")).pluginReactNativeMock);

const holder = vi.hoisted(() => ({
  state: null as Record<string, unknown> | null,
  save: vi.fn(),
  listProviders: vi.fn(),
  listActions: vi.fn(),
  testEndpoint: vi.fn(),
  keyStatus: vi.fn(),
  writeKey: vi.fn(),
}));

vi.mock("@getpaseo/plugin/client", () => ({
  useSettings: () => holder.state,
  useRpc: (contract: { name: string }) => {
    if (contract.name === "prompt-kit.providers") return holder.listProviders;
    if (contract.name === "prompt-kit.api.test") return holder.testEndpoint;
    if (contract.name === "prompt-kit.secrets.status") return holder.keyStatus;
    if (contract.name === "prompt-kit.secrets.write") return holder.writeKey;
    return holder.listActions;
  },
}));

import { PromptKitSettingsScreen } from "../../client/settings/settings-screen.js";
import { ACTION_SAMPLES } from "../../client/settings/action-samples.js";
import { MAX_ENABLED_ACTIONS } from "../../shared/action-registry/enabled.js";
import { listActions, summarizeActions } from "../../shared/action-registry/registry.js";
import type { ActionPack, ActionOverrides } from "../../shared/action-registry/schema.js";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";

const theme = {
  colors: {
    surface0: "#000",
    surface1: "#111",
    surface2: "#222",
    border: "#333",
    foreground: "#fff",
    foregroundMuted: "#999",
    accent: "#0af",
    accentForeground: "#000",
    statusSuccess: "#0f0",
    statusWarning: "#ff0",
    statusDanger: "#f00",
  },
} as unknown as PluginSurfaceProps["theme"];

const surfaceProps = {
  theme,
  host: { id: "host-1", label: "Local" },
  layout: { compact: false, platform: "web" },
} satisfies PluginSurfaceProps;

const catalog = {
  providers: [
    {
      provider: "openai",
      label: "OpenAI",
      available: true,
      models: [
        {
          id: "gpt-5",
          label: "GPT-5",
          thinkingOptions: [{ id: "high", label: "High" }],
          defaultThinkingOptionId: "high",
        },
      ],
    },
    { provider: "ghost", label: "Ghost", available: false, models: [] },
  ],
};

const defaults = promptKitSettingsSchema.parse({});

const actionCatalog = {
  actions: [
    {
      id: "general",
      version: 1,
      enabledByDefault: true,
      title: "General",
      description: "Make the draft clear and ready to act on, in your own voice, without adding facts.",
      icon: "Code2",
      custom: false,
      system: "Bundled rules",
      task: "Rewrite the draft",
      modified: false,
    },
  ],
  rejected: [],
};

const GEMINI = {
  id: "gemini",
  label: "Google Gemini",
  protocol: "gemini",
  baseUrl: "https://generativelanguage.googleapis.com",
  keySource: "env",
  apiKeyEnv: "GEMINI_API_KEY",
  accountIdVar: "",
  models: ["gemini-2.5-flash-lite"],
};

function readyState(values: Record<string, unknown>): Record<string, unknown> {
  return {
    status: "ready",
    values: { ...defaults, ...values },
    revision: "r1",
    saving: false,
    saveError: null,
    save: holder.save,
    reset: async () => true,
    reload: async () => {},
  };
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;

/** `live` answers the action list from the real registry, so custom actions show up. */
async function render(live = false, answer: object = actionCatalog): Promise<HTMLDivElement> {
  if (live) {
    holder.listActions.mockImplementation(async (input: { customActions: ActionPack[]; actionOverrides: ActionOverrides }) =>
      summarizeActions(input.customActions, input.actionOverrides),
    );
  } else {
    holder.listActions.mockResolvedValue(answer);
  }
  holder.listProviders.mockResolvedValue(catalog);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<PromptKitSettingsScreen {...surfaceProps} />);
  });
  await flush();
  return container;
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function statusTitle(view: HTMLDivElement): string {
  return view.querySelector('[data-testid="prompt-kit-status-title"]')?.textContent ?? "";
}

function statusText(view: HTMLDivElement): string {
  return view.querySelector('[data-testid="prompt-kit-status"]')?.textContent ?? "";
}

function select(view: HTMLDivElement, label: string): HTMLSelectElement {
  const found = view.querySelector<HTMLSelectElement>(`select[data-label="${label}"]`);
  if (!found) throw new Error(`no select labelled "${label}"`);
  return found;
}

async function choose(view: HTMLDivElement, label: string, value: string) {
  const control = select(view, label);
  await act(async () => {
    control.value = value;
    control.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function type(view: HTMLDivElement, label: string, value: string) {
  const input = view.querySelector<HTMLInputElement>(`input[data-label="${label}"]`);
  if (!input) throw new Error(`no input labelled "${label}"`);
  // React tracks the last value it set; the native setter bypasses that tracker
  // so the bubbling input event is seen as a real change.
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function press(view: HTMLDivElement, testId: string) {
  const button = view.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
  if (!button) throw new Error(`no button ${testId}`);
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await flush();
}

async function pressAction(view: HTMLDivElement, label: string) {
  const button = view.querySelector<HTMLButtonElement>(`button[data-label="${label}"]`);
  if (!button) throw new Error(`no action ${label}`);
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await flush();
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  holder.save.mockReset();
  holder.listProviders.mockReset();
  holder.listActions.mockReset();
  holder.testEndpoint.mockReset();
  holder.keyStatus.mockReset();
  holder.keyStatus.mockResolvedValue({ status: "ok", stored: false });
  holder.writeKey.mockReset();
});

describe("status bar", () => {
  it("reports the default path as ready with no controls until something changes", async () => {
    holder.state = readyState({});
    const view = await render();
    expect(statusTitle(view)).toBe("Configured · Provider CLI · current agent model");
    expect(view.querySelector('[data-testid="prompt-kit-save"]')).toBeNull();
  });

  it("names the reason a rewrite would be refused", async () => {
    holder.state = readyState({ modelMode: "dedicated", dedicatedProvider: "openai" });
    const view = await render();
    expect(statusTitle(view)).toContain("Not ready");
    expect(statusText(view)).toContain("Select a dedicated provider and model.");
  });

  it("reports a selection the catalog no longer lists", async () => {
    holder.state = readyState({
      modelMode: "dedicated",
      dedicatedProvider: "ghost",
      dedicatedModel: "gone",
    });
    const view = await render();
    expect(statusText(view)).toContain("Provider is unavailable: ghost");
    // The row that needs fixing carries the same message.
    expect(select(view, "Provider").parentElement?.textContent).toContain("Provider is unavailable: ghost");
  });

  it("explains that a disabled-everything document hides the pill", async () => {
    holder.state = readyState({ actionEnabled: { general: false } });
    const view = await render();
    expect(statusText(view)).toContain("no Rewrite pill");
  });

  it("refuses the API transport until an endpoint is chosen or a provider is mapped", async () => {
    holder.state = readyState({ transport: "api" });
    const view = await render();
    expect(statusTitle(view)).toContain("Not ready · Direct API");
    expect(statusText(view)).toContain("Add an API endpoint");
  });

  // Model source is a Provider CLI choice; Direct API picks its model under API endpoint.
  it("shows Model source only for Provider CLI and the endpoint's Model for Direct API", async () => {
    holder.state = readyState({ transport: "api", modelMode: "current", apiEndpointId: "gemini", apiEndpoints: [GEMINI] });
    const view = await render();
    expect(view.querySelector('select[data-label="Model source"]')).toBeNull();
    expect(select(view, "Model")).toBeTruthy();

    await choose(view, "Transport", "cli");
    expect(select(view, "Model source")).toBeTruthy();
  });
});

describe("output language", () => {
  it("offers the source language first, then every loaded language, and saves the choice", async () => {
    const { listLanguages } = await import("../../shared/language-registry/registry.js");
    holder.state = readyState({});
    holder.save.mockResolvedValue(true);
    const view = await render();
    const control = select(view, "Output language");
    expect(Array.from(control.options, (option) => option.value)).toEqual([
      "source",
      ...listLanguages().map((language) => language.id),
    ]);
    const first = listLanguages()[0]!;
    await choose(view, "Output language", first.id);
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({ outputLanguage: first.id });
  });

  it("blocks readiness and marks the row when the saved id is no longer loaded", async () => {
    holder.state = readyState({ outputLanguage: "gone" });
    const view = await render();
    expect(statusText(view)).toContain('No output language is loaded with the id "gone"');
    const control = select(view, "Output language");
    expect(control.value).toBe("gone");
    expect(control.parentElement?.querySelector("[data-error]")).not.toBeNull();
  });
});

describe("draft, save and discard", () => {
  it("saves the edited document against the revision it was drafted from", async () => {
    holder.state = readyState({});
    holder.save.mockResolvedValue(true);
    const view = await render();

    await choose(view, "Model source", "dedicated");
    expect(statusText(view)).toContain("Unsaved changes");
    await choose(view, "Provider", "openai");
    await choose(view, "Model", "gpt-5");
    expect(statusTitle(view)).toBe("Configured · Provider CLI · openai · gpt-5");

    await press(view, "prompt-kit-save");
    expect(holder.save).toHaveBeenCalledTimes(1);
    const [savedValues, savedRevision] = holder.save.mock.calls[0]!;
    expect(savedValues).toMatchObject({
      modelMode: "dedicated",
      dedicatedProvider: "openai",
      dedicatedModel: "gpt-5",
    });
    expect(savedRevision).toBe("r1");
    expect(statusText(view)).toContain("Saved.");
  });

  it("discards the draft and shows the host document again", async () => {
    holder.state = readyState({});
    const view = await render();
    await choose(view, "Transport", "api");
    expect(select(view, "Transport").value).toBe("api");
    await press(view, "prompt-kit-discard");
    expect(select(view, "Transport").value).toBe("cli");
    expect(view.querySelector('[data-testid="prompt-kit-save"]')).toBeNull();
  });

  it("blocks Save on a timeout outside the schema range and says which bound was crossed", async () => {
    holder.state = readyState({});
    const view = await render();
    await press(view, "prompt-kit-advanced-toggle");
    await type(view, "Timeout (ms)", String(TIMEOUT_MS.max + 1));
    expect(statusTitle(view)).toBe("Cannot save yet");
    expect(statusText(view)).toContain(TIMEOUT_MS.max.toLocaleString());
    const save = view.querySelector<HTMLButtonElement>('[data-testid="prompt-kit-save"]');
    expect(save?.disabled).toBe(true);
    await press(view, "prompt-kit-save");
    expect(holder.save).not.toHaveBeenCalled();
  });

  it("notes the host's own cap when the timeout is legal but unreachable", async () => {
    holder.state = readyState({ timeoutMs: TIMEOUT_MS.runCapMs + 1 });
    const view = await render();
    await press(view, "prompt-kit-advanced-toggle");
    const row = view.querySelector('[data-row="Timeout (ms)"]');
    expect(row?.textContent).toContain(`${TIMEOUT_MS.hostRpcCapMs / 1000} s`);
    expect(row?.querySelector("[data-error]")).toBeNull();
  });
});

describe("the running effect", () => {
  it("is on until it is switched off and saved, for every open app", async () => {
    holder.state = readyState({});
    holder.save.mockResolvedValue(true);
    const view = await render();
    const effect = view.querySelector<HTMLInputElement>('input[data-label="Highlight a running rewrite"]')!;
    expect(effect.checked).toBe(true);
    await act(async () => effect.click());
    expect(statusText(view)).toContain("every open Paseo app");
    expect(holder.save).not.toHaveBeenCalled();
    await press(view, "prompt-kit-save");
    expect(holder.save).toHaveBeenCalledWith({ ...defaults, runningEffect: false }, "r1");
  });
});

describe("API endpoint section", () => {
  it("adds a preset by choosing it and asks for its model", async () => {
    holder.state = readyState({ transport: "api" });
    holder.save.mockResolvedValue(true);
    const view = await render();
    expect(statusText(view)).toContain("Add an API endpoint");

    await choose(view, "Endpoint", "gemini");
    expect(view.querySelector<HTMLInputElement>('input[data-label="Base URL"]')?.value).toBe(
      "https://generativelanguage.googleapis.com",
    );
    expect(statusText(view)).toContain("Select an API model.");

    await type(view, "Model", "gemini-2.5-flash-lite");
    expect(statusTitle(view)).toBe("Configured · Direct API · gemini · gemini-2.5-flash-lite");

    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({
      apiEndpointId: "gemini",
      apiModel: "gemini-2.5-flash-lite",
      apiEndpoints: [expect.objectContaining({ id: "gemini", apiKeyEnv: "GEMINI_API_KEY" })],
    });
  });

  it("writes the model list a successful test returns into the draft", async () => {
    holder.state = readyState({
      transport: "api",
      apiEndpointId: "gemini",
      apiEndpoints: [{ ...GEMINI, models: [] }],
    });
    holder.testEndpoint.mockResolvedValue({ status: "ok", models: ["a-model", "b-model"] });
    const view = await render();

    await pressAction(view, "Connection");
    expect(holder.testEndpoint).toHaveBeenCalledWith({
      endpoint: expect.objectContaining({ id: "gemini" }),
      secretsDir: null,
    });
    const model = select(view, "Model");
    expect(Array.from(model.options, (option) => option.value)).toEqual(["", "a-model", "b-model"]);
    expect(view.querySelector('[data-row="Connection"]')?.textContent).toContain("Model list received: 2");
  });

  it("keeps a field typed during a test instead of overwriting it with the test result", async () => {
    holder.state = readyState({
      transport: "api",
      apiEndpointId: "gemini",
      apiEndpoints: [{ ...GEMINI, models: [] }],
    });
    let finish: (value: unknown) => void = () => {};
    holder.testEndpoint.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    holder.save.mockResolvedValue(true);
    const view = await render();

    await pressAction(view, "Connection");
    await type(view, "Key variable", "MY_GEMINI_KEY");
    await act(async () => {
      finish({ status: "ok", models: ["a-model"] });
    });
    await flush();

    expect(view.querySelector('select[data-label="Model"]')).toBeNull();
    await type(view, "Model", "manual-model");
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({
      apiEndpoints: [expect.objectContaining({ apiKeyEnv: "MY_GEMINI_KEY", models: [] })],
    });
  });

  it("blocks Save while a custom endpoint has no usable base URL", async () => {
    holder.state = readyState({ transport: "api" });
    const view = await render();
    await choose(view, "Endpoint", "__custom__");
    expect(statusTitle(view)).toBe("Cannot save yet");
    expect(statusText(view)).toContain("base URL");
    await type(view, "Base URL", "http://127.0.0.1:8080/v1");
    expect(statusText(view)).toContain("key variable");
    await choose(view, "Key source", "none");
    expect(statusTitle(view)).not.toBe("Cannot save yet");
  });

  // The key goes to the daemon through its own RPC and never into the settings document.
  it("stores a typed key write-only and keeps it out of the saved settings", async () => {
    holder.state = readyState({
      transport: "api",
      apiEndpointId: "gemini",
      apiEndpoints: [{ ...GEMINI, keySource: "secrets_file" }],
    });
    holder.writeKey.mockResolvedValue({ status: "ok" });
    holder.save.mockResolvedValue(true);
    const view = await render();
    expect(view.querySelector('[data-row="API key"]')?.textContent).toContain("Prefer an environment variable");

    await type(view, "API key", "AIza-secret");
    holder.keyStatus.mockResolvedValue({ status: "ok", stored: true });
    await pressAction(view, "Store API key");
    expect(holder.writeKey).toHaveBeenCalledWith({ secretsDir: null, name: "GEMINI_API_KEY", value: "AIza-secret" });
    expect(view.querySelector<HTMLInputElement>('input[data-label="API key"]')?.value).toBe("");
    expect(view.querySelector('[data-row="Remove stored API key"]')).not.toBeNull();

    await pressAction(view, "Remove stored API key");
    expect(holder.writeKey).toHaveBeenLastCalledWith({ secretsDir: null, name: "GEMINI_API_KEY", value: null });

    await choose(view, "Key source", "env");
    await press(view, "prompt-kit-save");
    expect(JSON.stringify(holder.save.mock.calls[0]?.[0])).not.toContain("AIza-secret");
  });

  // The host dropdown cannot search, so a filter row above it shortens its options.
  it("filters the Model dropdown from the row above it and keeps the saved model", async () => {
    const models = Array.from({ length: 12 }, (_, index) => `model-${index}`).concat(["gemini-3.1-pro-preview"]);
    holder.state = readyState({
      transport: "api",
      apiEndpointId: "gemini",
      apiModel: "model-3",
      apiEndpoints: [{ ...GEMINI, models }],
    });
    const view = await render();
    await type(view, "Filter models", "PRO");
    expect(Array.from(select(view, "Model").options, (option) => option.value)).toEqual(["", "model-3", "gemini-3.1-pro-preview"]);
    expect(view.querySelector('[data-row="Filter models"]')?.textContent).toContain("1 of 13 models match.");
  });

  it("shows no filter row for a short model list", async () => {
    holder.state = readyState({ transport: "api", apiEndpointId: "gemini", apiEndpoints: [GEMINI] });
    const view = await render();
    expect(view.querySelector('input[data-label="Filter models"]')).toBeNull();
  });

  it("lists endpoints A–Z, saved custom ones with their protocol, and Custom endpoint… last", async () => {
    holder.state = readyState({
      transport: "api",
      apiEndpoints: [{ ...GEMINI, id: "together", label: "Together", protocol: "openai", models: [] }],
    });
    const view = await render();
    const labels = Array.from(select(view, "Endpoint").options, (option) => option.textContent ?? "");
    expect(labels[0]).toBe("Choose an endpoint…");
    expect(labels.at(-1)).toBe("Custom endpoint…");
    const middle = labels.slice(1, -1);
    expect(middle).toEqual([...middle].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })));
    expect(middle).toContain("Together — OpenAI-compatible");
    expect(middle).toContain("Groq — OpenAI-compatible, very fast");
  });

  it("asks Cloudflare for an account ID variable above the key variable, prefilled", async () => {
    holder.state = readyState({ transport: "api" });
    const view = await render();
    await choose(view, "Endpoint", "cloudflare");
    const account = view.querySelector<HTMLInputElement>('input[data-label="Account ID"]');
    expect(account?.value).toBe("CLOUDFLARE_ACCOUNT_ID");
    const rows = Array.from(view.querySelectorAll("[data-row]"), (row) => row.getAttribute("data-row"));
    expect(rows.indexOf("Account ID")).toBeLessThan(rows.indexOf("Key variable"));
  });

  // One key source per endpoint; the secrets directory lives with it, not under Advanced.
  it("shows the rows of the chosen key source and saves the choice", async () => {
    holder.state = readyState({ transport: "api", apiEndpointId: "gemini", apiEndpoints: [GEMINI] });
    holder.save.mockResolvedValue(true);
    const view = await render();
    expect(view.querySelector('input[data-label="Key variable"]')).not.toBeNull();
    expect(view.querySelector('input[data-label="Secrets directory"]')).toBeNull();

    await choose(view, "Key source", "secrets_file");
    expect(view.querySelector('input[data-label="Secrets directory"]')).not.toBeNull();
    await type(view, "Secrets directory", "relative/keys");
    expect(statusText(view)).toContain("absolute path");
    await type(view, "Secrets directory", "~/keys");

    await choose(view, "Key source", "none");
    expect(view.querySelector('input[data-label="Key variable"]')).toBeNull();
    await choose(view, "Key source", "secrets_file");
    await press(view, "prompt-kit-advanced-toggle");
    expect(view.querySelectorAll('input[data-label="Secrets directory"]').length).toBe(1);

    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({
      secretsDir: "~/keys",
      apiEndpoints: [expect.objectContaining({ id: "gemini", keySource: "secrets_file" })],
    });
  });

  it("drops a provider mapping that pointed at a removed endpoint", async () => {
    holder.state = readyState({
      transport: "api",
      apiEndpointId: "gemini",
      apiModel: "gemini-2.5-flash-lite",
      apiEndpoints: [GEMINI],
      apiEndpointByProvider: { openai: "gemini" },
    });
    holder.save.mockResolvedValue(true);
    const view = await render();
    expect(statusTitle(view)).toContain("Configured");
    await pressAction(view, "Remove endpoint");
    expect(statusTitle(view)).not.toBe("Cannot save yet");
    // Nothing is left to send an API rewrite through, and the bar says so.
    expect(statusText(view)).toContain("Add an API endpoint");
  });
});

describe("a typed value belongs to the endpoint it was typed for", () => {
  const GEMINI_FILE = { ...GEMINI, keySource: "secrets_file" };
  const GROQ_FILE = {
    ...GEMINI_FILE,
    id: "groq",
    label: "Groq",
    protocol: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKeyEnv: "GROQ_API_KEY",
  };
  const CUSTOM_FILE = { ...GROQ_FILE, id: "custom-1", label: "Mine", baseUrl: "https://one.example/v1", apiKeyEnv: "MINE" };
  const CLOUDFLARE_FILE = {
    ...GEMINI_FILE,
    id: "cloudflare",
    label: "Cloudflare",
    protocol: "cloudflare",
    baseUrl: "https://api.cloudflare.com/client/v4",
    apiKeyEnv: "CF_AUTH",
    accountIdVar: "CF_ACCOUNT",
  };
  const typed = crypto.randomUUID();

  function open(id: string, ...apiEndpoints: Record<string, unknown>[]) {
    holder.state = readyState({ transport: "api", apiEndpointId: id, apiEndpoints });
    holder.writeKey.mockResolvedValue({ status: "ok" });
    holder.save.mockResolvedValue(true);
    return render();
  }

  /** "Account ID" also labels the row naming its entry, which comes first. */
  function valueRow(view: HTMLDivElement, subject: string): Element {
    const found = Array.from(view.querySelectorAll(`[data-row="${subject}"]`)).at(-1);
    if (!found) throw new Error(`no row ${subject}`);
    return found;
  }

  async function typeValue(view: HTMLDivElement, subject: string, value: string) {
    const input = valueRow(view, subject).querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  function claim(view: HTMLDivElement): string {
    return valueRow(view, "API key").textContent ?? "";
  }

  function deferred() {
    let resolve: (value: unknown) => void = () => {};
    const promise = new Promise<unknown>((done) => (resolve = done));
    return { promise, resolve };
  }

  it.each([
    ["the endpoint", (view: HTMLDivElement) => choose(view, "Endpoint", "groq")],
    ["to an endpoint sharing the key variable", (view: HTMLDivElement) => choose(view, "Endpoint", "custom-2")],
    ["the protocol", (view: HTMLDivElement) => choose(view, "Protocol", "anthropic")],
    ["the base URL", (view: HTMLDivElement) => type(view, "Base URL", "https://two.example/v1")],
    ["the key variable", (view: HTMLDivElement) => type(view, "Key variable", "OTHER")],
    ["the secrets directory", (view: HTMLDivElement) => type(view, "Secrets directory", "/other")],
  ])("drops an unsaved key when the person changes %s", async (_what, change) => {
    const view = await open("custom-1", CUSTOM_FILE, GROQ_FILE, {
      ...CUSTOM_FILE,
      id: "custom-2",
      baseUrl: "https://two.example/v1",
    });
    await typeValue(view, "API key", typed);
    await change(view);
    await flush();
    await pressAction(view, "Store API key");
    expect(holder.writeKey).not.toHaveBeenCalled();
    expect(valueRow(view, "API key").querySelector("input")!.value).toBe("");
  });

  it("stores only the key typed for each endpoint after switching there and back", async () => {
    const view = await open("gemini", GEMINI_FILE, GROQ_FILE);
    await typeValue(view, "API key", typed);
    await choose(view, "Endpoint", "groq");
    const second = crypto.randomUUID();
    await typeValue(view, "API key", second);
    await pressAction(view, "Store API key");
    await choose(view, "Endpoint", "gemini");
    await pressAction(view, "Store API key");
    expect(holder.writeKey.mock.calls).toEqual([[{ secretsDir: null, name: "GROQ_API_KEY", value: second }]]);
  });

  it("drops an unsaved account ID when the endpoint changes", async () => {
    const view = await open("cloudflare", CLOUDFLARE_FILE, {
      ...CLOUDFLARE_FILE,
      id: "custom-1",
      label: "Second account",
      accountIdVar: "CF_SECOND",
    });
    await typeValue(view, "Account ID", typed);
    await choose(view, "Endpoint", "custom-1");
    await pressAction(view, "Store Account ID");
    expect(holder.writeKey).not.toHaveBeenCalled();
  });

  it("saves every other typed field under the endpoint it was typed for", async () => {
    const first = { ...CUSTOM_FILE, models: [] };
    const second = { ...first, id: "custom-2", label: "Second", baseUrl: "https://two.example/v1", apiKeyEnv: "SECOND" };
    const view = await open("custom-1", first, second);
    await type(view, "Name", "Renamed");
    await type(view, "Base URL", "https://renamed.example/v1");
    await type(view, "Key variable", "RENAMED");
    await type(view, "Model", "typed-model");
    await choose(view, "Endpoint", "custom-2");
    expect(view.querySelector<HTMLInputElement>('input[data-label="Model"]')?.value).toBe("");
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({
      apiEndpointId: "custom-2",
      apiModel: null,
      apiEndpoints: [{ ...first, label: "Renamed", baseUrl: "https://renamed.example/v1", apiKeyEnv: "RENAMED" }, second],
    });
  });

  it("keeps an unsaved key while only the name or the model changes", async () => {
    const view = await open("custom-1", CUSTOM_FILE);
    await typeValue(view, "API key", typed);
    await type(view, "Name", "Renamed");
    await choose(view, "Model", GEMINI.models[0]!);
    await pressAction(view, "Store API key");
    expect(holder.writeKey.mock.calls).toEqual([[{ secretsDir: null, name: "MINE", value: typed }]]);
  });

  it("never writes a typed key by saving the settings after a switch", async () => {
    const view = await open("gemini", GEMINI_FILE, GROQ_FILE);
    await typeValue(view, "API key", typed);
    await choose(view, "Endpoint", "groq");
    await press(view, "prompt-kit-save");
    expect(holder.save).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(holder.save.mock.calls)).not.toContain(typed);
    await pressAction(view, "Store API key");
    expect(holder.writeKey).not.toHaveBeenCalled();
  });

  it("shows the stored state of the endpoint on screen when lookups finish out of order", async () => {
    const lookups = { GEMINI_API_KEY: deferred(), GROQ_API_KEY: deferred() };
    holder.keyStatus.mockImplementation((input: { name: keyof typeof lookups }) => lookups[input.name].promise);
    const view = await open("gemini", GEMINI_FILE, GROQ_FILE);
    await choose(view, "Endpoint", "groq");
    await act(async () => lookups.GROQ_API_KEY.resolve({ status: "ok", stored: false }));
    await act(async () => lookups.GEMINI_API_KEY.resolve({ status: "ok", stored: true }));
    expect(claim(view)).toContain("secrets.json has no value for GROQ_API_KEY yet.");
    expect(view.querySelector('[data-row="Remove stored API key"]')).toBeNull();
  });

  it("claims nothing about the new endpoint until its own lookup answers", async () => {
    holder.keyStatus.mockImplementation((input: { name: string }) =>
      input.name === "GEMINI_API_KEY" ? Promise.resolve({ status: "ok", stored: true }) : new Promise(() => {}),
    );
    const view = await open("gemini", GEMINI_FILE, GROQ_FILE);
    expect(claim(view)).toContain("holds a value for GEMINI_API_KEY");
    await choose(view, "Endpoint", "groq");
    expect(claim(view)).not.toContain("GROQ_API_KEY");
    expect(view.querySelector('[data-row="Remove stored API key"]')).toBeNull();
  });

  it("ignores a lookup started before a write that answers after it", async () => {
    const first = deferred();
    holder.keyStatus.mockReturnValueOnce(first.promise).mockResolvedValue({ status: "ok", stored: true });
    const view = await open("gemini", GEMINI_FILE);
    await typeValue(view, "API key", typed);
    await pressAction(view, "Store API key");
    await act(async () => first.resolve({ status: "ok", stored: false }));
    expect(claim(view)).toContain("holds a value for GEMINI_API_KEY");
  });

  it.each([
    [
      "a switch there and back",
      async (view: HTMLDivElement) => {
        await choose(view, "Endpoint", "groq");
        await choose(view, "Endpoint", "gemini");
      },
    ],
    [
      "a settings save",
      async (view: HTMLDivElement) => {
        await choose(view, "Output language", "vi");
        await press(view, "prompt-kit-save");
      },
    ],
  ])("shows a key as stored when its write finishes after %s", async (_what, meanwhile) => {
    let stored = false;
    holder.keyStatus.mockImplementation(async () => ({ status: "ok", stored }));
    const view = await open("gemini", GEMINI_FILE, GROQ_FILE);
    const write = deferred();
    holder.writeKey.mockReturnValue(write.promise);
    await typeValue(view, "API key", typed);
    await pressAction(view, "Store API key");
    await meanwhile(view);
    await act(async () => {
      stored = true;
      write.resolve({ status: "ok" });
    });
    await flush();
    expect(claim(view)).toContain("holds a value for GEMINI_API_KEY");
  });

  it("does not show a key lookup made in the previous secrets directory", async () => {
    const view = await open("custom-1", CUSTOM_FILE);
    holder.testEndpoint.mockResolvedValue({ status: "ok", models: ["m"] });
    await pressAction(view, "Connection");
    expect(valueRow(view, "Connection").textContent).toContain("Key read from secrets.json (MINE)");
    await type(view, "Secrets directory", "/other");
    expect(valueRow(view, "Connection").textContent).not.toContain("Key read from");
  });

  it("does not show a removed endpoint's key lookup on the next endpoint with its id", async () => {
    const view = await open("custom-1", CUSTOM_FILE);
    holder.testEndpoint.mockResolvedValue({ status: "ok", models: ["m"] });
    await pressAction(view, "Connection");
    expect(valueRow(view, "Connection").textContent).toContain("Key read from secrets.json (MINE)");
    await pressAction(view, "Remove endpoint");
    await choose(view, "Endpoint", "__custom__");
    expect(valueRow(view, "Connection").textContent).not.toContain("Key read from");
  });
});

describe("advanced overrides", () => {
  const providers = {
    providers: [
      { provider: "pi-custom", label: "Pi custom", available: true, models: [] },
      { provider: "mystery", label: "Mystery", available: true, models: [] },
    ],
  };

  it("lists only mapped providers and adds one through the Add row", async () => {
    holder.state = readyState({});
    holder.save.mockResolvedValue(true);
    holder.listActions.mockResolvedValue(actionCatalog);
    holder.listProviders.mockResolvedValue(providers);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(<PromptKitSettingsScreen {...surfaceProps} />);
    });
    await flush();
    const view = container;

    await press(view, "prompt-kit-advanced-toggle");
    // The catalog has two providers; neither gets a row until it is mapped.
    expect(view.querySelector('select[data-label="Pi custom"]')).toBeNull();
    expect(view.querySelector('select[data-label="Mystery"]')).toBeNull();

    await choose(view, "No provider is mapped", "mystery");
    const mystery = select(view, "Mystery");
    expect(mystery.value).toBe("pi");
    await choose(view, "Mystery", "opencode");
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({ providerCli: { mystery: "opencode" } });
  });

  it("removes a mapping from its own row", async () => {
    holder.state = readyState({
      transport: "api",
      apiEndpoints: [GEMINI],
      apiEndpointByProvider: { "pi-custom": "gemini" },
    });
    holder.save.mockResolvedValue(true);
    holder.listActions.mockResolvedValue(actionCatalog);
    holder.listProviders.mockResolvedValue(providers);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(<PromptKitSettingsScreen {...surfaceProps} />);
    });
    await flush();
    const view = container;

    await press(view, "prompt-kit-advanced-toggle");
    expect(select(view, "Pi custom").value).toBe("gemini");
    expect(view.querySelector('select[data-label="Mystery"]')).toBeNull();
    await choose(view, "Pi custom", "__remove__");
    expect(view.querySelector('select[data-label="Pi custom"]')).toBeNull();
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({ apiEndpointByProvider: {} });
  });
});

describe("editable default prompts", () => {
  async function editRules(view: HTMLDivElement, text: string) {
    const field = view.querySelector<HTMLTextAreaElement>('[data-testid="prompt-kit-default-system"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  it("saves General instructions directly without adding a custom action", async () => {
    holder.state = readyState({}); holder.save.mockResolvedValue(true);
    const view = await render(true);
    await pressAction(view, "General");
    await editRules(view, "Use concise, precise instructions.");
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({ customActions: [], actionOverrides: { general: { system: "Use concise, precise instructions." } } });
    expect(holder.save.mock.calls[0]?.[1]).toBe("r1");
  });

  it("discards default edits and closes both editors", async () => {
    holder.state = readyState({}); const view = await render(true);
    await pressAction(view, "General"); await editRules(view, "Unsaved rules");
    await pressAction(view, "Add prompt");
    expect(view.querySelector<HTMLButtonElement>('[data-testid="prompt-kit-save"]')?.disabled).toBe(true);
    await press(view, "prompt-kit-discard");
    expect(view.querySelector('[data-testid="prompt-kit-default-system"]')).toBeNull();
    expect(view.querySelector('[data-testid="prompt-kit-custom-json"]')).toBeNull();
    await pressAction(view, "General");
    expect(view.querySelector<HTMLTextAreaElement>('[data-testid="prompt-kit-default-system"]')?.value).not.toBe("Unsaved rules");
  });

  // The host pads its own rows; whatever else sits in a card has to bring the same margin.
  it("keeps the whole editor off the card's edges", async () => {
    holder.state = readyState({ actionOverrides: { general: { system: "Custom", task: "Rewrite" } } });
    const view = await render(true);
    await pressAction(view, "General");
    const padded = (from: Element): boolean => {
      for (let at = from.parentElement; at !== null && at !== view; at = at.parentElement) {
        if (parseFloat(at.style.paddingLeft) >= 16 && parseFloat(at.style.paddingRight) >= 16) return true;
      }
      return false;
    };
    const buttons = Array.from(view.querySelectorAll("button")).filter((button) => /Close editor|Reset to bundled/.test(button.textContent ?? ""));
    const fields = Array.from(view.querySelectorAll('[data-testid="prompt-kit-default-system"], [data-testid="prompt-kit-default-task"]'));
    const texts = Array.from(view.querySelectorAll("*")).filter((node) => node.childElementCount === 0 && /^(Rewrite instructions|Task instruction|Use Save or Discard)/.test(node.textContent ?? ""));
    expect([buttons.length, fields.length, texts.length]).toEqual([2, 2, 3]);
    expect([...buttons, ...fields, ...texts].filter((node) => !padded(node)).map((node) => node.textContent?.slice(0, 30))).toEqual([]);
  });

  it("confirms reset of only the instructions and retains endpoints", async () => {
    holder.state = readyState({ actionOverrides: { general: { system: "Custom", task: "Rewrite" } }, apiEndpoints: [GEMINI], outputLanguage: "vi" });
    holder.save.mockResolvedValue(true); const view = await render(true);
    await pressAction(view, "General"); await press(view, "prompt-kit-default-reset");
    expect(view.querySelector('[data-testid="prompt-kit-default-system"]')).not.toBeNull();
    await press(view, "prompt-kit-default-reset"); await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({ actionOverrides: {}, apiEndpoints: [GEMINI], outputLanguage: "vi" });
  });

  // Fails if an update hides or replaces a saved edit, or if one reset does not bring the bundled text back.
  it("shows a saved edit as Modified with its own text, and one reset returns the bundled text", async () => {
    holder.state = readyState({ actionOverrides: { general: { system: "My own rules", task: "Rewrite" } } });
    const view = await render(true);
    const row = view.querySelector('section[data-title="Prompts"] [data-row="General"]')!;
    expect(row.textContent).toContain("Default · Modified");
    const field = () => view.querySelector<HTMLTextAreaElement>('[data-testid="prompt-kit-default-system"]')!;
    await pressAction(view, "General");
    expect(field().value).toBe("My own rules");
    await press(view, "prompt-kit-default-reset"); await press(view, "prompt-kit-default-reset");
    await pressAction(view, "General");
    expect(row.textContent).toContain("Default · Bundled instructions");
    expect(field().value).toBe(listActions()[0]!.systemPrompt);
  });

  it("retains instructions after a failed revision save", async () => {
    holder.state = readyState({}); holder.save.mockResolvedValue(false);
    const view = await render(true); await pressAction(view, "General"); await editRules(view, "Keep my changes");
    await press(view, "prompt-kit-save");
    expect(view.querySelector<HTMLTextAreaElement>('[data-testid="prompt-kit-default-system"]')?.value).toBe("Keep my changes");
  });
});

describe("custom actions", () => {
  // Fails if a bundled prompt has no switch, or one besides General starts on.
  it("offers every bundled prompt with a switch, General alone on", async () => {
    holder.state = readyState({});
    const view = await render(true);
    const switches = listActions().map((action) => [action.id, view.querySelector<HTMLInputElement>(`input[data-label="${action.title}"]`)?.checked]);
    expect(switches).toEqual(listActions().map((action) => [action.id, action.id === "general"]));
  });

  // Fails if a lone action shows a switch that could hide the pill by accident.
  it("shows the only action as always on", async () => {
    holder.state = readyState({});
    const view = await render();
    expect(view.querySelector('input[data-label="General"]')).toBeNull();
    expect(view.textContent).toContain("Always on · ");
  });

  // Fails if the way to one's own prompts is given under a name no section has.
  it("points to the section where prompts are added, also when none is loaded", async () => {
    holder.state = readyState({});
    const pointedTo = (view: HTMLDivElement, said: string | null | undefined) => {
      const name = /under ([A-Z].*?)(?: below)?\.$/.exec(said ?? "")?.[1];
      return view.querySelector(`section[data-title="${name}"] [data-row="Add prompt"]`);
    };
    const view = await render(true);
    const actions = () => view.querySelector('section[data-title="Actions"]')!;
    expect(pointedTo(view, actions().getAttribute("data-info"))).not.toBeNull();

    await act(async () => root!.unmount());
    const empty = await render(false, { actions: [], rejected: [] });
    expect(pointedTo(empty, empty.querySelector('[data-row="No action pack is loaded"] [data-hint]')?.textContent)).not.toBeNull();
  });

  // Fails if Save is held back by an open editor without saying which one.
  it("says that a prompt is still being edited when that holds Save back", async () => {
    holder.state = readyState({});
    const view = await render(true);
    await pressAction(view, "Add prompt");
    expect(view.textContent).toContain("Apply or cancel the prompt you are editing before saving.");
  });

  function editor(view: HTMLDivElement): HTMLTextAreaElement {
    const found = view.querySelector<HTMLTextAreaElement>('[data-testid="prompt-kit-custom-json"]');
    if (!found) throw new Error("no custom action editor");
    return found;
  }

  async function edit(view: HTMLDivElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(editor(view), value);
      editor(view).dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  function customPack(n: number): ActionPack {
    return { ...ACTION_SAMPLES[0]!.pack, id: `custom-${n}`, title: `Custom ${n}` };
  }

  it.each([false, true])("groups General, custom prompts and Add in one card (custom=%s)", async (hasCustom) => {
    holder.state = readyState({ customActions: hasCustom ? [customPack(1)] : [] });
    const view = await render(true);
    const section = view.querySelector('section[data-title="Prompts"]')!;
    expect(section).not.toBeNull();
    expect(section.querySelectorAll('[data-card]')).toHaveLength(1);
    const card = section.querySelector('[data-card]')!;
    expect(Array.from(card.querySelectorAll('[data-row]')).map((row) => row.getAttribute('data-row')))
      .toEqual([...listActions().map((action) => action.title), ...(hasCustom ? ["Custom 1"] : []), "Add prompt"]);
    await pressAction(view, "Add prompt");
    expect(section.querySelector('[data-testid="prompt-kit-custom-json"]')).not.toBeNull();
  });

  it.each(ACTION_SAMPLES)("applies and saves the $label sample from the picker", async (sample) => {
    holder.state = readyState({});
    holder.save.mockResolvedValue(true);
    const view = await render(true);
    await pressAction(view, "Add prompt");
    await choose(view, "Start from", sample.key);
    expect(JSON.parse(editor(view).value)).toEqual(sample.pack);
    await press(view, "prompt-kit-custom-apply");
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]?.[0]).toMatchObject({ customActions: [sample.pack] });
  });

  // Fails if Add stops offering a sample, or Apply/Save stop storing the edited JSON.
  it("adds an action from a sample, lists it with a switch, and saves it", async () => {
    holder.state = readyState({});
    holder.save.mockResolvedValue(true);
    const view = await render(true);

    await pressAction(view, "Add prompt");
    expect(JSON.parse(editor(view).value)).toMatchObject({ id: "my-action", schemaVersion: 1 });
    await choose(view, "Start from", "plan-first");
    const pack = JSON.parse(editor(view).value) as ActionPack;
    expect(pack.id).toBe("plan-first");
    await edit(view, JSON.stringify({ ...pack, title: "Plan it" }));

    await press(view, "prompt-kit-custom-apply");
    expect(view.querySelector('[data-testid="prompt-kit-custom-json"]')).toBeNull();
    expect(view.querySelector<HTMLInputElement>('input[data-label="Plan it"]')?.checked).toBe(true);
    expect(view.textContent).toContain("Custom · ");

    await press(view, "prompt-kit-save");
    const saved = holder.save.mock.calls[0]![0] as { customActions: ActionPack[] };
    expect(saved.customActions.map((entry) => [entry.id, entry.title])).toEqual([["plan-first", "Plan it"]]);
  });

  // Fails if broken JSON or a taken id could reach the draft.
  it("refuses invalid JSON and an id another action uses", async () => {
    holder.state = readyState({});
    const view = await render(true);
    await pressAction(view, "Add prompt");
    const pack = JSON.parse(editor(view).value) as ActionPack;

    await edit(view, "{");
    await press(view, "prompt-kit-custom-apply");
    expect(view.querySelector('[data-testid="prompt-kit-custom-error"]')?.textContent).toContain("Not valid JSON");

    await edit(view, JSON.stringify({ ...pack, id: "general" }));
    await press(view, "prompt-kit-custom-apply");
    expect(view.querySelector('[data-testid="prompt-kit-custom-error"]')?.textContent).toContain(
      'Another action already uses the id "general"',
    );
    expect(view.querySelector('[data-testid="prompt-kit-save"]')).toBeNull();
  });

  // Fails if an edit loses the switch, or Delete leaves the pack or its switch behind.
  it("edits and deletes a stored action", async () => {
    holder.state = readyState({ customActions: [customPack(1)], actionEnabled: { "custom-1": false } });
    holder.save.mockResolvedValue(true);
    const view = await render(true);

    await pressAction(view, "Custom 1");
    await edit(view, JSON.stringify({ ...customPack(1), id: "renamed" }));
    await press(view, "prompt-kit-custom-apply");
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[0]![0]).toMatchObject({ actionEnabled: { renamed: false } });

    await pressAction(view, "Custom 1");
    await press(view, "prompt-kit-custom-delete");
    await press(view, "prompt-kit-save");
    expect(holder.save.mock.calls[1]![0]).toMatchObject({ customActions: [], actionEnabled: {} });
  });

  // Fails if more than MAX_ENABLED_ACTIONS can be switched on, or saved.
  it("keeps at most the maximum number of actions on", async () => {
    const full = Array.from({ length: MAX_ENABLED_ACTIONS - 1 }, (_, index) => customPack(index + 1));
    const extra = customPack(MAX_ENABLED_ACTIONS);
    holder.state = readyState({ customActions: [...full, extra], actionEnabled: { [extra.id]: false } });
    const view = await render(true);
    const locked = view.querySelector<HTMLInputElement>(`input[data-label="${extra.title}"]`)!;
    expect(locked.checked).toBe(false);
    expect(locked.disabled).toBe(true);
    expect(view.textContent).toContain(`${MAX_ENABLED_ACTIONS} actions are on; turn one off first.`);

    act(() => root?.unmount());
    container?.remove();
    holder.state = readyState({ customActions: [...full, extra] });
    const over = await render(true);
    expect(statusText(over)).toContain(`keep at most ${MAX_ENABLED_ACTIONS}`);
  });
});
