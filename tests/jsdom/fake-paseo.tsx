import { act, createElement, Suspense, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import {
  PluginComposerProvider,
  PluginComposersProvider,
  PluginRpcProvider,
  callPluginRpc,
  subscribePluginRpc,
  type PluginComposersSource,
} from "@getpaseo/plugin/client/host";
import contributeClient from "../../index.client.js";
import { startDaemon, type DaemonOptions } from "./fake-daemon.js";
import { appState, changeDevice, device, resetDevice, theme, toastCalls } from "./mocks.js";

type JsonValue = Parameters<PluginComposer["setMetadata"]>[0][string];

const WORKSPACE = "ws-1";
const UNSET = { provider: null, model: null, thinking: null, metadata: {} };

type AnyComponent = ComponentType<Record<string, unknown>>;
type Item = { id: string; Component: AnyComponent };

const NEVER = new Promise<never>(() => {});
function Frozen({ freeze, children }: { freeze: boolean; children: ReactNode }): ReactNode {
  if (freeze) throw NEVER;
  return children;
}

/**
 * One Paseo with both halves of the real plugin in it: a daemon, and an app running
 * `index.client.tsx`, joined by the SDK's own contract checks. On a phone, the controls of a
 * Composer without an agent exist only while its Agent settings are open; on a desktop, a tab
 * that was left stays mounted, hidden the way `react-freeze` does it. Needs fake timers.
 */
export async function openPaseo(options: DaemonOptions & { desktop?: boolean; host?: string } = {}) {
  toastCalls.length = 0;
  appState.currentState = "active";
  let windowInFront = true;
  document.hasFocus = () => windowInFront;
  const daemon = startDaemon(options);
  const compact = options.desktop !== true;
  resetDevice(compact ? "ios" : "web");
  const shared = {
    theme,
    layout: { compact, platform: compact ? "ios" : "web" },
    host: { id: options.host ?? "host-1", label: "Local" },
  };

  // Composers, by agent id or by the name a test gives one without an agent.
  const composers = new Map<string, readonly PluginComposer[]>();
  const composerListeners = new Set<() => void>();
  const NONE: readonly PluginComposer[] = [];
  let focused: string | null = null;
  let onScreen = "agent-1";
  /** The desktop's tabs, the hidden ones included. */
  const tabs = new Set<string>();
  /** What each input shows. A hidden one without an agent misses what is written to its Composer. */
  const inputs = new Map<string, string>();
  function change(name: string, next: Partial<PluginComposer>): void {
    const composer = {
      ...composers.get(name)?.[0],
      ...next,
      setPrompt: (prompt: string) => change(name, { prompt }),
      focus: async () => { focused = name; },
      setMetadata: async (patch: Record<string, JsonValue | null>) => {
        const { agent } = composers.get(name)![0]!;
        const metadata = Object.fromEntries(Object.entries({ ...agent.metadata, ...patch }).filter(([, value]) => value !== null));
        change(name, { agent: { ...agent, metadata } as never });
      },
    };
    composers.set(name, [composer as unknown as PluginComposer]);
    const missed = tabs.has(name) && name !== onScreen && composer.context !== "agent";
    if (!missed) inputs.set(name, composer.prompt!);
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
  const items: { pills: Item[]; controls: Item[]; newWorkspace: Item[]; settings: Item[] } = {
    pills: [],
    controls: [],
    newWorkspace: [],
    settings: [],
  };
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
      addSettingsScreen: add(items.settings),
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
        {composer.context === "new-workspace" ? <div data-setup="">{items.newWorkspace.map(plain)}</div> : null}
        <PluginComposerProvider composer={composer}>
          {controls ? <div data-controls="">{items.controls.map(plain)}</div> : null}
        </PluginComposerProvider>
      </>
    );
  }

  const isTab = (name: string) => !compact && composers.get(name)![0]!.context !== "new-workspace";
  function screen(name: string): ReactNode {
    return (
      <div key={name} data-screen={name}>
        <Suspense fallback={null}>
          <Frozen freeze={name !== onScreen}>
            {composers.get(name)![0]!.context === "agent" ? (
              <AgentScreen agentId={name} />
            ) : (
              <DraftScreen name={name} controls={!compact || settingsOpen} />
            )}
          </Frozen>
        </Suspense>
      </div>
    );
  }
  /** Leaves the current screen for another one. */
  async function show(name: string): Promise<void> {
    if (root !== null && (!isTab(name) || !isTab(onScreen))) await app.leave();
    onScreen = name;
    if (isTab(name)) tabs.add(name);
    await render();
  }

  const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  async function render(): Promise<void> {
    root ??= createRoot(container);
    await act(async () => root!.render(createElement(PluginComposersProvider, { source, children: [...new Set([...tabs, onScreen])].map(screen) })));
    await settle();
  }

  const nameOf = (button: Element) =>
    button.getAttribute("aria-label") ?? (button.textContent || button.getAttribute("title") || "");
  const buttons = (selector: string) =>
    Array.from(container.querySelectorAll<HTMLButtonElement>(selector)).filter((button) => {
      const shown = button.closest("[data-screen]");
      return shown === null || shown.getAttribute("data-screen") === onScreen;
    });
  const inSight = (selector: string) =>
    Array.from(container.querySelectorAll<HTMLElement>(`[data-screen="${onScreen}"] ${selector}`)).filter(
      (element) => element.closest("[data-sheet]") === null,
    );
  const control = () => buttons("[data-controls] button").find((button) => button.closest("[data-sheet]") === null);
  async function click(from: HTMLButtonElement[], label: string): Promise<void> {
    const button = from.find((candidate) => nameOf(candidate) === label);
    if (!button) throw new Error(`No "${label}"; there is: ${from.map(nameOf).join(", ") || "nothing"}`);
    await act(async () => button.click());
    await settle();
  }

  /** Shows PromptKit's page in Paseo's settings, in place of the current screen. */
  async function openSettingsPage(): Promise<void> {
    await app.leave();
    root = createRoot(container);
    const pages = items.settings.map(({ id, Component }) => <Component key={id} {...shared} />);
    const wire = { invoke: daemon.invoke, subscribe: daemon.subscribe };
    await act(async () => root!.render(<PluginRpcProvider {...wire}>{pages}</PluginRpcProvider>));
    await settle();
  }

  const app = {
    openSettingsPage,
    /** A row of the settings page: its words, and its button. */
    row: (label: RegExp) => Array.from(container.querySelectorAll("[data-row]")).find((row) => label.test(row.getAttribute("data-row")!)),
    modelCalls: daemon.modelCalls,
    settle,
    /** Shows an agent's tab instead of the current screen; every draft survives that. */
    async open(agentId: string) {
      if (!composers.has(agentId)) change(agentId, { context: "agent", prompt: "" });
      await show(agentId);
    },
    /** Shows a Composer without an agent; no model is chosen in a new one. */
    async openDraft(context: "draft" | "new-workspace", name: string = context) {
      if (!composers.has(name)) change(name, { context, prompt: "", agent: UNSET as never });
      await show(name);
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
      const { metadata } = composers.get(onScreen)![0]!.agent;
      await act(async () => change(onScreen, { agent: { ...agent, metadata } as never }));
      await settle();
    },
    /** Sends the prompt of a Composer without an agent; Paseo empties it and what plugins noted on it. */
    async send() {
      await act(async () => change(onScreen, { prompt: "", agent: UNSET as never }));
      await settle();
    },
    async leave() {
      settingsOpen = false;
      await act(async () => root?.unmount());
      root = null;
      tabs.clear();
      for (const [name, [composer]] of composers) inputs.set(name, composer!.prompt);
    },
    /** What the person sees in the Composer now; an empty text is a sent or emptied prompt. */
    async type(text: string, name = onScreen) {
      await act(async () => change(name, { prompt: text }));
      await settle();
    },
    text: (name = onScreen) => inputs.get(name)!,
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
    /** The colours of the spinners in sight on this screen, outside any sheet of PromptKit's. */
    spinners: () => inSight("[data-spinner]").map((spinner) => spinner.style.color),
    /** The words of everything in sight with a border in this colour; a control without words gives "". */
    bordered: (color: string) => inSight("*").filter((element) => element.style.borderColor === color).map((element) => element.textContent),
    /** Where each passing light in sight stands. */
    lights: () => inSight("[data-light]").map((light) => Number(light.dataset.light)),
    /** What moves on the whole device, and what moves it. */
    moving: () => [...device.moving],
    async changeDevice(next: Parameters<typeof changeDevice>[0]) {
      await act(async () => changeDevice(next));
      await settle();
    },
    /** The pill itself, to see whether a panel opened from it would keep its place. */
    pillElement: (label: RegExp) => buttons("[data-pill]").find((button) => label.test(nameOf(button))),
    sheetElement: () => container.querySelector<HTMLElement>(`[data-screen="${onScreen}"] [data-sheet]`),
    /** What PromptKit says among the New workspace screen's fields. */
    setup: () => container.querySelector(`[data-screen="${onScreen}"] [data-setup]`)?.textContent ?? "",
    pressControl: () => click([control()!], nameOf(control()!)),
    /** Everything the open sheet says, or null. */
    sheet: () => container.querySelector(`[data-screen="${onScreen}"] [data-sheet]`)?.textContent?.replace("Close sheet", "") ?? null,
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
    /** The desktop's window stays open, behind another one. */
    coverWindow() { windowInFront = false; },
    lookAgain() { appState.currentState = "active"; windowInFront = true; },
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
      // Paseo keeps drafts over a closed app, but not what plugins noted on them.
      for (const [name, [composer]] of composers) {
        if (composer!.context !== "agent") change(name, { agent: { ...composer!.agent, metadata: {} } });
      }
    },
    async reopen() {
      startClient();
      await show(onScreen);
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
