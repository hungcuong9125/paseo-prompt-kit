import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import type { PluginClientContext, PluginComposer, PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import {
  PluginComposersProvider,
  callPluginRpc,
  subscribePluginRpc,
  type PluginComposersSource,
  type PluginSubscriptionObserver,
} from "@getpaseo/plugin/client/host";
import contributeClient from "../../index.client.js";
import contributeServer from "../../index.server.js";
import { promptKitSettingsSchema } from "../../shared/settings.js";
import { createRewriteHarness } from "../server/harness.js";
import { toastCalls } from "./mocks.js";

const WORKSPACE = "ws-1";
/** The host gives up on a plugin call after this long. */
const HOST_RPC_CAP_MS = 30_000;

const API_SETTINGS = {
  transport: "api",
  apiEndpoints: [
    {
      id: "local",
      label: "Local",
      protocol: "openai",
      baseUrl: "http://localhost:9/v1",
      keySource: "none",
      apiKeyEnv: "",
      models: [],
    },
  ],
  apiEndpointId: "local",
  apiModel: "acme/model-a",
};

type SettingsState =
  | { status: "ready"; revision: string; values: ReturnType<typeof promptKitSettingsSchema.parse> }
  | { status: "invalid"; revision: string; error: string };

interface Contract {
  name: string;
  input: { parse(value: unknown): unknown };
  output?: { parse(value: unknown): unknown };
}
type Handler = (input: unknown, context: Record<string, unknown>) => unknown;

interface ModelCall {
  prompt: string;
  aborted: boolean;
  answer(text: string): void;
  refuse(status: number): void;
}

interface Subscription {
  method: string;
  input: unknown;
  observer: PluginSubscriptionObserver;
  controller: AbortController;
}

const overTheWire = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/**
 * One Paseo host with both halves of the real plugin in it: a daemon running `index.server.ts` and
 * an app running `index.client.tsx`, joined by the SDK's own contract checks. Only the model is
 * played by the test. Needs fake timers.
 */
export async function openPaseo(options: { settings?: Record<string, unknown>; unreadable?: boolean; settingsHang?: boolean } = {}) {
  toastCalls.length = 0;
  const modelCalls: ModelCall[] = [];
  let online = true;
  let losingAnswer = false;
  let clientStopped = false;
  let settingsHang = options.settingsHang ?? false;
  let revision = 1;
  const ready = (values: Record<string, unknown> = {}): SettingsState => ({
    status: "ready",
    revision: String(++revision),
    values: promptKitSettingsSchema.parse({ ...API_SETTINGS, ...options.settings, ...values }),
  });
  const unreadable = (): SettingsState => ({
    status: "invalid",
    revision: String(++revision),
    error: "unexpected end of file",
  });
  let settings = options.unreadable ? unreadable() : ready();
  const settingsListeners = new Set<(state: SettingsState) => unknown>();

  const fetch = ((_url: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const call: ModelCall = {
        prompt: String(init.body),
        aborted: false,
        answer: (text) => resolve(Response.json({ choices: [{ message: { content: text } }] })),
        refuse: (status) => resolve(new Response("{}", { status })),
      };
      init.signal?.addEventListener("abort", () => {
        call.aborted = true;
        reject(new Error("aborted"));
      });
      modelCalls.push(call);
    })) as unknown as typeof globalThis.fetch;

  // The daemon.
  const handlers = new Map<string, { contract: Contract; handler: Handler }>();
  let stopServer: () => unknown = () => {};
  const { paseo } = createRewriteHarness();
  function startServer(): void {
    handlers.clear();
    stopServer = contributeServer(
      {
        registerSettings: () => ({
          read: () => (settingsHang ? new Promise(() => {}) : Promise.resolve(settings)),
          subscribe: (listener: (state: SettingsState) => unknown) => {
            settingsListeners.add(listener);
            return () => void settingsListeners.delete(listener);
          },
        }),
        handle: (contract: Contract, handler: Handler) => handlers.set(contract.name, { contract, handler }),
      } as never,
      { fetch, env: {} },
    );
  }
  startServer();

  const subscriptions = new Set<Subscription>();
  async function serve(subscription: Subscription): Promise<void> {
    const { observer, method } = subscription;
    subscription.controller = new AbortController();
    const { signal } = subscription.controller;
    const { contract, handler } = handlers.get(method)!;
    const close = (error?: Error) => {
      if (signal.aborted) return;
      subscriptions.delete(subscription);
      observer.closed(error);
    };
    try {
      const cleanup = await handler(contract.input.parse(overTheWire(subscription.input)), {
        paseo,
        signal,
        push: async (event: unknown) => {
          if (!signal.aborted) observer.event(overTheWire(event));
        },
      });
      if (typeof cleanup !== "function") return close();
      if (signal.aborted) cleanup();
      else signal.addEventListener("abort", () => cleanup(), { once: true });
    } catch (error) {
      close(error as Error);
    }
  }

  async function invoke(method: string, input: unknown): Promise<unknown> {
    if (clientStopped) throw new Error("Plugin has stopped");
    if (!online) throw new Error("Paseo is not connected.");
    const { contract, handler } = handlers.get(method)!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cap = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Plugin RPC timed out")), HOST_RPC_CAP_MS);
    });
    try {
      const output = await Promise.race([handler(contract.input.parse(overTheWire(input)), { paseo }), cap]);
      const lost = !online || losingAnswer;
      losingAnswer = false;
      if (lost) throw new Error("Paseo is not connected.");
      return contract.output!.parse(overTheWire(output));
    } finally {
      clearTimeout(timer);
    }
  }

  function subscribe(method: string, input: unknown, observer: PluginSubscriptionObserver) {
    const subscription: Subscription = { method, input, observer, controller: new AbortController() };
    subscriptions.add(subscription);
    if (online) void serve(subscription);
    const release = () => {
      subscriptions.delete(subscription);
      subscription.controller.abort();
    };
    return Object.assign(release, { ready: Promise.resolve(), release: async () => release() });
  }

  // The app.
  const drafts = new Map<string, readonly PluginComposer[]>();
  const draftListeners = new Set<() => void>();
  function setDraft(agentId: string, prompt: string): void {
    const setPrompt = (text: string) => setDraft(agentId, text);
    drafts.set(agentId, [{ context: "agent", prompt, setPrompt } as unknown as PluginComposer]);
    for (const listener of [...draftListeners]) listener();
  }
  const NONE: readonly PluginComposer[] = [];
  const composers: PluginComposersSource = {
    subscribe(_selector, listener) {
      draftListeners.add(listener);
      return () => void draftListeners.delete(listener);
    },
    resolve: (selector) => ("agentId" in selector ? (drafts.get(selector.agentId) ?? NONE) : NONE),
  };

  const pillItems = new Set<{ id: string; Component: (props: PluginComposerPillItemProps) => unknown }>();
  const client = {
    rpc: (contract: never, input: never) => callPluginRpc(contract, invoke, input),
    subscribe: (contract: never, input: never, onEvent: never, subscribeOptions: never) =>
      subscribePluginRpc(contract, subscribe, input, onEvent, subscribeOptions),
    composers: composers.resolve,
    addComposerPillItem: (item: never) => {
      pillItems.add(item);
      return () => void pillItems.delete(item);
    },
    addSettingsScreen: () => () => {},
  };
  const stopClient = contributeClient(client as unknown as PluginClientContext);

  const container = document.createElement("div");
  document.body.append(container);
  let root: Root | null = null;
  let onScreen = "agent-1";

  function pillTrack(agentId: string) {
    const items = [...pillItems].map((item) =>
      createElement(item.Component as never, {
        key: `${item.id}:${agentId}`,
        agentId,
        workspaceId: WORKSPACE,
        theme: { colors: { accent: "#0af", statusWarning: "#ff0" } },
        host: { id: "host-1", label: "Local" },
        layout: { compact: true, platform: "ios" },
      } as never),
    );
    return createElement(PluginComposersProvider, { source: composers, children: items });
  }

  const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const buttons = () => Array.from(container.querySelectorAll<HTMLButtonElement>("[data-pill]"));

  const app = {
    modelCalls,
    settle,
    /** Shows an agent's tab instead of the current one; every draft survives that. */
    async open(agentId: string) {
      await app.leave();
      if (!drafts.has(agentId)) setDraft(agentId, "");
      onScreen = agentId;
      root = createRoot(container);
      await act(async () => root!.render(pillTrack(agentId)));
      await settle();
    },
    async leave() {
      await act(async () => root?.unmount());
      root = null;
    },
    /** What the person sees in the Composer now; an empty text is a sent or emptied prompt. */
    async type(text: string, agentId = onScreen) {
      await act(async () => setDraft(agentId, text));
      await settle();
    },
    text: (agentId = onScreen) => drafts.get(agentId)![0]!.prompt,
    pills: () => buttons().map((button) => button.textContent),
    async press(label: string) {
      const button = buttons().find((candidate) => candidate.textContent === label);
      if (!button) throw new Error(`No "${label}" pill; there is: ${app.pills().join(", ") || "nothing"}`);
      await act(async () => button.click());
      await settle();
    },
    async answer(text: string, call = modelCalls.at(-1)!) {
      call.answer(text);
      await settle();
    },
    toasts: () => toastCalls.map((toast) => toast.message),
    async changeSettings(next: SettingsState) {
      settings = next;
      for (const listener of [...settingsListeners]) listener(settings);
      await settle();
    },
    saveSettings: (values: Record<string, unknown> = {}) => app.changeSettings(ready(values)),
    breakSettings: () => app.changeSettings(unreadable()),
    /** The daemon does the next thing it is asked, and the app never hears so. */
    loseNextAnswer() { losingAnswer = true; },
    /** The daemon's settings store stops answering, or answers again. */
    hangSettings(hang = true) { settingsHang = hang; },
    /** Paseo cuts a client's calls and subscriptions first, then lets it clean up. */
    async closeClient() {
      clientStopped = true;
      for (const subscription of subscriptions) subscription.controller.abort();
      subscriptions.clear();
      stopClient();
      await settle();
    },
    async disconnect() {
      online = false;
      for (const subscription of subscriptions) subscription.controller.abort();
      await settle();
    },
    async reconnect() {
      online = true;
      for (const subscription of [...subscriptions]) void serve(subscription);
      await settle();
    },
    async restartPlugin() {
      const open = [...subscriptions];
      subscriptions.clear();
      for (const subscription of open) {
        subscription.controller.abort();
        subscription.observer.closed(new Error("The plugin stopped."));
      }
      settingsListeners.clear();
      stopServer();
      startServer();
      await settle();
    },
    async quit() {
      await app.leave();
      if (!clientStopped) await app.closeClient();
      stopServer();
      container.remove();
    },
  };
  await app.open(onScreen);
  return app;
}
