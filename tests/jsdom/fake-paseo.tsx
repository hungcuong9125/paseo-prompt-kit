import { act, createElement, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import {
  PluginComposerProvider,
  PluginComposersProvider,
  callPluginRpc,
  subscribePluginRpc,
  type PluginComposersSource,
} from "@getpaseo/plugin/client/host";
import contributeClient from "../../index.client.js";
import { startDaemon, type DaemonOptions } from "./fake-daemon.js";
import { appState, toastCalls } from "./mocks.js";

const WORKSPACE = "ws-1";
const theme = { colors: new Proxy({}, { get: () => "#888" }) };
const UNSET = { provider: null, model: null, thinking: null };

type AnyComponent = ComponentType<Record<string, unknown>>;
type Item = { id: string; Component: AnyComponent };

/**
 * One Paseo with both halves of the real plugin in it: a daemon, and an app running
 * `index.client.tsx`, joined by the SDK's own contract checks. On a phone, the controls of a
 * Composer without an agent exist only while its Agent settings are open. Needs fake timers.
 */
export async function openPaseo(options: DaemonOptions & { desktop?: boolean } = {}) {
  toastCalls.length = 0;
  appState.currentState = "active";
  const daemon = startDaemon(options);
  const compact = options.desktop !== true;
  const shared = {
    theme,
    layout: { compact, platform: compact ? "ios" : "web" },
    host: { id: "host-1", label: "Local" },
  };

  // Composers, by agent id or by the name a test gives one without an agent.
  const composers = new Map<string, readonly PluginComposer[]>();
  const composerListeners = new Set<() => void>();
  const NONE: readonly PluginComposer[] = [];
  let focused: string | null = null;
  function change(name: string, next: Partial<PluginComposer>): void {
    const composer = {
      ...composers.get(name)?.[0],
      ...next,
      setPrompt: (prompt: string) => change(name, { prompt }),
      focus: async () => { focused = name; },
    };
    composers.set(name, [composer as unknown as PluginComposer]);
    for (const listener of [...composerListeners]) listener();
  }
  const watchComposers = (listener: () => void) => {
    composerListeners.add(listener);
    return () => void composerListeners.delete(listener);
  };
  const source: PluginComposersSource = {
    subscribe: (_selector, listener) => watchComposers(listener),
    resolve: (selector) => ("agentId" in selector ? (composers.get(selector.agentId) ?? NONE) : NONE),
  };

  // The plugin's client.
  const items: { pills: Item[]; controls: Item[]; newWorkspace: Item[] } = { pills: [], controls: [], newWorkspace: [] };
  let stopClient: (() => void) | null = null;
  function startClient(): void {
    let running = true;
    const add = (list: Item[]) => (item: never) => {
      list.push(item);
      return () => void list.splice(list.indexOf(item), 1);
    };
    const invoke = async (method: string, input: unknown) => {
      if (!running) throw new Error("Plugin has stopped");
      return daemon.invoke(method, input);
    };
    const stop = contributeClient({
      rpc: (contract: never, input: never) => callPluginRpc(contract, invoke, input),
      subscribe: (contract: never, input: never, onEvent: never, subscribeOptions: never) =>
        subscribePluginRpc(contract, daemon.subscribe, input, onEvent, subscribeOptions),
      composers: source.resolve,
      addComposerPillItem: add(items.pills),
      addComposerItem: add(items.controls),
      addNewWorkspaceItem: add(items.newWorkspace),
      addSettingsScreen: () => () => {},
    } as unknown as PluginClientContext);
    // Paseo cuts a client's calls and subscriptions first, then lets it clean up.
    stopClient = () => {
      running = false;
      daemon.cutClient();
      stop();
    };
  }
  startClient();

  // The screen.
  const container = document.createElement("div");
  document.body.append(container);
  let root: Root | null = null;
  let onScreen = "agent-1";
  let settingsOpen = false;

  function AgentScreen({ agentId }: { agentId: string }) {
    const [Opened, setOpened] = useState<AnyComponent | null>(null);
    const close = () => setOpened(null);
    const at = { ...shared, agentId, workspaceId: WORKSPACE };
    return (
      <>
        {items.pills.map(({ id, Component }) => (
          <Component key={id} {...at} openPopover={(Content: AnyComponent) => setOpened(() => Content)} />
        ))}
        {Opened === null ? null : (
          <div data-sheet="">
            <button type="button" onClick={close}>Close sheet</button>
            <Opened {...at} close={close} />
          </div>
        )}
      </>
    );
  }

  function DraftScreen({ name, controls }: { name: string; controls: boolean }) {
    const composer = useSyncExternalStore(watchComposers, () => composers.get(name)![0]!);
    const plain = ({ id, Component }: Item) => <Component key={id} {...shared} />;
    return (
      <>
        {composer.context === "new-workspace" ? items.newWorkspace.map(plain) : null}
        <PluginComposerProvider composer={composer}>
          {controls ? <div data-controls="">{items.controls.map(plain)}</div> : null}
        </PluginComposerProvider>
      </>
    );
  }

  function screen(): ReactNode {
    return composers.get(onScreen)![0]!.context === "agent" ? (
      <AgentScreen key={onScreen} agentId={onScreen} />
    ) : (
      <DraftScreen key={onScreen} name={onScreen} controls={!compact || settingsOpen} />
    );
  }

  const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  async function render(): Promise<void> {
    root ??= createRoot(container);
    await act(async () => root!.render(createElement(PluginComposersProvider, { source, children: screen() })));
    await settle();
  }

  const nameOf = (button: Element) =>
    button.getAttribute("aria-label") ?? (button.textContent || button.getAttribute("title") || "");
  const buttons = (selector: string) => Array.from(container.querySelectorAll<HTMLButtonElement>(selector));
  const control = () => buttons("[data-controls] button").find((button) => button.closest("[data-sheet]") === null);
  async function click(from: HTMLButtonElement[], label: string): Promise<void> {
    const button = from.find((candidate) => nameOf(candidate) === label);
    if (!button) throw new Error(`No "${label}"; there is: ${from.map(nameOf).join(", ") || "nothing"}`);
    await act(async () => button.click());
    await settle();
  }

  const app = {
    modelCalls: daemon.modelCalls,
    settle,
    /** Shows an agent's tab instead of the current screen; every draft survives that. */
    async open(agentId: string) {
      await app.leave();
      if (!composers.has(agentId)) change(agentId, { context: "agent", prompt: "" });
      onScreen = agentId;
      await render();
    },
    /** Shows a Composer without an agent; no model is chosen in a new one. */
    async openDraft(context: "draft" | "new-workspace", name: string = context) {
      await app.leave();
      if (!composers.has(name)) change(name, { context, prompt: "", agent: UNSET as never });
      onScreen = name;
      await render();
    },
    /** Opens the phone's Agent settings, which hold the controls of a Composer without an agent. */
    async openAgentSettings() {
      settingsOpen = true;
      await render();
    },
    async closeAgentSettings() {
      settingsOpen = false;
      await render();
    },
    async chooseModel(agent: { provider: string; model: string; thinking: string | null }) {
      await act(async () => change(onScreen, { agent: agent as never }));
      await settle();
    },
    async leave() {
      settingsOpen = false;
      await act(async () => root?.unmount());
      root = null;
    },
    /** What the person sees in the Composer now; an empty text is a sent or emptied prompt. */
    async type(text: string, name = onScreen) {
      await act(async () => change(name, { prompt: text }));
      await settle();
    },
    text: (name = onScreen) => composers.get(name)![0]!.prompt,
    focused: () => focused,
    pills: () => buttons("[data-pill]").map(nameOf),
    press: (label: string) => click(buttons("[data-pill]"), label),
    /** What PromptKit's control beside a Composer without an agent says; " (off)" when it can't be pressed. */
    control: () => {
      const button = control();
      if (button === undefined) return null;
      const lines = Array.from(button.querySelectorAll("span"), (line) => line.textContent);
      return `${lines.length > 0 ? lines.join(": ") : nameOf(button)}${button.disabled ? " (off)" : ""}`;
    },
    pressControl: () => click([control()!], nameOf(control()!)),
    /** Everything the open sheet says, or null. */
    sheet: () => container.querySelector("[data-sheet]")?.textContent?.replace("Close sheet", "") ?? null,
    choices: () => buttons("[data-sheet] button").map(nameOf).slice(1),
    tap: (label: string) => click(buttons("[data-sheet] button"), label),
    closeSheet: () => app.tap("Close sheet"),
    async answer(text: string, call = daemon.modelCalls.at(-1)!) {
      call.answer(text);
      await settle();
    },
    toasts: () => toastCalls.map((toast) => toast.message),
    notices: () => daemon.notices,
    /** Nobody looks at the app now, though it may still run. */
    lookAway() { appState.currentState = "background"; },
    async saveSettings(values: Record<string, unknown> = {}) {
      daemon.changeSettings(daemon.ready(values));
      await settle();
    },
    async breakSettings() {
      daemon.changeSettings(daemon.unreadable());
      await settle();
    },
    /** The daemon does the next thing it is asked, and the app never hears so. */
    loseNextAnswer: daemon.loseNextAnswer,
    /** The daemon's settings store stops answering, or answers again. */
    hangSettings: (hang = true) => daemon.hangSettings(hang),
    async closeClient() {
      stopClient?.();
      stopClient = null;
      await settle();
    },
    /** Closes the app for good; `reopen` starts it anew on the same screen, with drafts and storage kept. */
    async kill() {
      await app.leave();
      await app.closeClient();
    },
    async reopen() {
      startClient();
      await render();
      await settle(100);
    },
    async disconnect() {
      daemon.disconnect();
      await settle();
    },
    async reconnect() {
      daemon.reconnect();
      await settle();
    },
    async restartPlugin() {
      daemon.restartPlugin();
      await settle();
    },
    async quit() {
      await app.kill();
      daemon.stop();
      container.remove();
    },
  };
  await app.open(onScreen);
  return app;
}
