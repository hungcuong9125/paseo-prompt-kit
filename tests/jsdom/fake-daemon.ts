import type { PluginSubscriptionObserver } from "@getpaseo/plugin/client/host";
import contributeServer from "../../index.server.js";
import { promptKitSettingsSchema } from "../../shared/settings.js";
import { createRewriteHarness } from "../server/harness.js";

export const AGENT_TITLE = "Login work";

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

export interface ModelCall {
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

interface Notice {
  title: string;
  body: string;
  open?: unknown;
}

export interface DaemonOptions {
  settings?: Record<string, unknown>;
  unreadable?: boolean;
  settingsHang?: boolean;
}

const overTheWire = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** A Paseo daemon running the real `index.server.ts`, and the wire to it. The test plays the model. */
export function startDaemon(options: DaemonOptions) {
  const modelCalls: ModelCall[] = [];
  const notices: Notice[] = [];
  let online = true;
  let losingAnswer = false;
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

  const handlers = new Map<string, { contract: Contract; handler: Handler }>();
  let stopServer: () => unknown = () => {};
  const { paseo } = createRewriteHarness({ agent: { title: AGENT_TITLE } });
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
        notifications: { send: async (notice: Notice) => void notices.push(notice) },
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

  return {
    modelCalls,
    notices,
    ready,
    unreadable,
    async invoke(method: string, input: unknown): Promise<unknown> {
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
    },
    subscribe(method: string, input: unknown, observer: PluginSubscriptionObserver) {
      const subscription: Subscription = { method, input, observer, controller: new AbortController() };
      subscriptions.add(subscription);
      if (online) void serve(subscription);
      const release = () => {
        subscriptions.delete(subscription);
        subscription.controller.abort();
      };
      return Object.assign(release, { ready: Promise.resolve(), release: async () => release() });
    },
    changeSettings(next: SettingsState) {
      settings = next;
      for (const listener of [...settingsListeners]) listener(settings);
    },
    loseNextAnswer() { losingAnswer = true; },
    hangSettings(hang: boolean) { settingsHang = hang; },
    /** Ends the app's subscriptions without telling it, as Paseo does before a client cleans up. */
    cutClient() {
      for (const subscription of subscriptions) subscription.controller.abort();
      subscriptions.clear();
    },
    disconnect() {
      online = false;
      for (const subscription of subscriptions) subscription.controller.abort();
    },
    reconnect() {
      online = true;
      for (const subscription of [...subscriptions]) void serve(subscription);
    },
    restartPlugin() {
      const open = [...subscriptions];
      subscriptions.clear();
      for (const subscription of open) {
        subscription.controller.abort();
        subscription.observer.closed(new Error("The plugin stopped."));
      }
      settingsListeners.clear();
      stopServer();
      startServer();
    },
    stop: () => void stopServer(),
  };
}
