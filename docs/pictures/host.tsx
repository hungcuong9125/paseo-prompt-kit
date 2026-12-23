/**
 * Stand-in for what the Paseo app gives a plugin: React Native primitives, settings rows, Composers, theme and toast.
 * Sizes and colours follow the app's dark theme; the words in a picture come from the plugin's own screens.
 */
import { Children, createElement, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode, type Ref } from "react";
import type { PluginIconProps, PluginTheme, SettingsDefinition } from "@getpaseo/plugin";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import type {
  ComposerPillProps,
  SettingsActionProps,
  SettingsInputProps,
  SettingsRowProps,
  SettingsSectionProps,
  SettingsSelectProps,
  SettingsSwitchProps,
} from "@getpaseo/plugin/client/ui";

export const theme: PluginTheme = {
  colors: {
    surface0: "#282c34",
    surface1: "#2f333d",
    surface2: "#383c48",
    border: "#3b404d",
    foreground: "#fafafa",
    foregroundMuted: "#c8ccd8",
    accent: "#89b4fa",
    accentForeground: "#ffffff",
    statusSuccess: "#6cb17b",
    statusWarning: "#d4a44a",
    statusDanger: "#e07070",
  },
};
const c = theme.colors;

interface NativeProps {
  children?: ReactNode;
  style?: Record<string, unknown>;
  testID?: string;
  accessibilityLabel?: string;
  ref?: Ref<never>;
}

/** The style shorthands React Native has and CSS lacks. */
function css({ paddingHorizontal: x, paddingVertical: y, textAlignVertical: _, flex, ...rest }: Record<string, unknown> = {}): CSSProperties {
  return {
    ...(x === undefined ? {} : { paddingLeft: x, paddingRight: x }),
    ...(y === undefined ? {} : { paddingTop: y, paddingBottom: y }),
    ...(flex === undefined ? {} : { flex: `${String(flex)} 1 0%` }),
    ...(rest.borderWidth === undefined ? {} : { borderStyle: "solid" }),
    ...rest,
  } as CSSProperties;
}

export const View = ({ children, style, testID, ref }: NativeProps) => (
  <div className="view" style={css(style)} data-testid={testID} ref={ref}>{children}</div>
);

export const Text = ({ children, style, testID }: NativeProps) => (
  <span className="text" style={css(style)} data-testid={testID}>{children}</span>
);

export const Pressable = ({ children, style, testID, accessibilityLabel, onPress, disabled }: NativeProps & { onPress?(): void; disabled?: boolean }) => (
  <button type="button" style={css(style)} data-testid={testID} aria-label={accessibilityLabel} onClick={onPress} disabled={disabled}>
    {children}
  </button>
);

interface TextInputProps extends NativeProps {
  value?: string;
  onChangeText?(text: string): void;
  editable?: boolean;
  placeholder?: string;
}

/** Grows with its text only where the screen sets a maximum height, as the native field does. */
export const TextInput = ({ value, onChangeText, editable, style, testID, placeholder }: TextInputProps) =>
  createElement("textarea", {
    value,
    placeholder,
    disabled: editable === false,
    "data-testid": testID,
    onChange: (event: { target: { value: string } }) => onChangeText?.(event.target.value),
    style: { ...css(style), ...(style?.maxHeight === undefined ? {} : { fieldSizing: "content" }) },
  });

const Shape = ({ path, size = 14, color = c.foregroundMuted }: { path: string; size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    <path d={path} />
  </svg>
);
const CIRCLE = "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20";

/** The Lucide shapes of the icons in the pictures; the app has them all. */
const LUCIDE: Readonly<Record<string, string>> = {
  BookOpen: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  RotateCw: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5",
  Sparkles:
    "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0zM20 3v4M22 5h-4M4 17v2M5 18H3",
  TriangleAlert: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
  Undo2: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11",
};

export function Icon({ name, size, color }: { name: string; size?: number; color?: string }) {
  const path = LUCIDE[name];
  if (path === undefined) throw new Error(`no shape for the icon ${name}`);
  return <Shape path={path} size={size} color={color} />;
}

export const ComposerPill = ({ icon, label, onPress }: ComposerPillProps) => {
  const Drawn = icon as ComponentType<PluginIconProps>;
  return (
    <button
      type="button"
      data-pill={label}
      onClick={() => void onPress()}
      style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 32, padding: "0 12px", border: `1px solid ${c.border}`, borderRadius: 16, background: c.surface1, color: c.foregroundMuted }}
    >
      {typeof icon === "string" ? <Icon name={icon} /> : <Drawn size={14} color={c.foregroundMuted} />}
      {label}
    </button>
  );
};

const undrawn = (name: string) => () => {
  throw new Error(`the stand-in host has no ${name}`);
};
export const Action = undrawn("Action");
/** On screen only while a rewrite runs, never in a picture. */
export const ActivityIndicator = () => null;
export const Markdown = undrawn("Markdown");
export const Modal = undrawn("Modal");
export const ScrollView = undrawn("ScrollView");
export const useComposer = undrawn("useComposer");

export const SettingsSection = ({ title, info, trailing, children }: SettingsSectionProps) => (
  <section data-section={title} style={{ marginBottom: 16 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 32, padding: "0 0 4px 4px", marginBottom: 4 }}>
      <span style={{ fontSize: 13, color: c.foregroundMuted }}>{title}</span>
      {info === undefined ? null : <Shape path={`${CIRCLE}M12 16v-4M12 8h.01`} />}
      <span style={{ flex: 1 }} />
      {trailing}
    </div>
    {children}
  </section>
);

/** The app draws a line between a card's own children, not between rows a child groups together. */
export const SettingsCard = ({ children }: { children: ReactNode }) => (
  <div style={{ border: `1px solid ${c.border}`, borderRadius: 8, background: c.surface1, overflow: "hidden" }}>
    {Children.toArray(children).map((child, index) => (
      <div key={index} style={index === 0 ? {} : { borderTop: `1px solid ${c.border}` }}>{child}</div>
    ))}
  </div>
);

export const SettingsRow = ({ label, hint, error, children }: SettingsRowProps) => (
  <div data-row={label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: 16, minHeight: 52 }}>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div>{label}</div>
      {hint ? <div style={{ color: c.foregroundMuted, fontSize: 12, marginTop: 4 }}>{hint}</div> : null}
      {error ? <div style={{ color: c.statusDanger, fontSize: 12, marginTop: 4 }}>{error}</div> : null}
    </div>
    {children}
  </div>
);

export const SettingsSwitch = ({ value, onValueChange, disabled, ...row }: SettingsSwitchProps) => (
  <SettingsRow {...row}>
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={row.label}
      disabled={disabled}
      onClick={() => onValueChange(!value)}
      style={{ width: 34, height: 20, padding: 2, border: 0, borderRadius: 10, background: value ? c.accent : "#4a4f5e", opacity: disabled ? 0.5 : 1 }}
    >
      <span style={{ width: 16, height: 16, borderRadius: 8, background: "#fff", marginLeft: value ? 14 : 0, boxShadow: "0 1px 2px #0004" }} />
    </button>
  </SettingsRow>
);

export const SettingsSelect = ({ value, options, onValueChange: _, disabled: _d, ...row }: SettingsSelectProps) => (
  <SettingsRow {...row}>
    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
      {options.find((option) => option.value === value)?.label}
      <Shape path="m6 9 6 6 6-6" />
    </span>
  </SettingsRow>
);

export const SettingsInput = ({ initialValue, placeholder, onChangeText: _, disabled: _d, secureTextEntry: _s, ref: _r, ...row }: SettingsInputProps) => (
  <SettingsRow {...row}>
    <span
      style={{
        width: 240,
        padding: "7px 12px",
        borderRadius: 6,
        background: c.surface2,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        color: initialValue ? c.foreground : c.foregroundMuted,
      }}
    >
      {initialValue || placeholder}
    </span>
  </SettingsRow>
);

export const SettingsAction = ({ actionLabel, onPress, disabled, ...row }: SettingsActionProps) => (
  <SettingsRow {...row}>
    <button
      type="button"
      aria-label={`${actionLabel} ${row.label}`}
      onClick={onPress}
      disabled={disabled}
      style={{ padding: "6px 12px", border: `1px solid ${c.border}`, borderRadius: 6, fontWeight: 500 }}
    >
      {actionLabel}
    </button>
  </SettingsRow>
);

let toast: string | null = null;
const listeners = new Set<() => void>();
const say = (message: string) => {
  toast = message;
  for (const listener of listeners) listener();
};
const toastApi = { show: say, error: say };
export const useToast = () => toastApi;

const followToast = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The app's error toast, holding whatever the plugin last passed to `useToast()`. */
export function Toast() {
  const message = useSyncExternalStore(followToast, () => toast);
  if (message === null) return null;
  return (
    <div
      data-toast=""
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "8px 12px",
        border: "1px solid #c44a55",
        borderRadius: 16,
        background: c.surface0,
        lineHeight: 1.35,
        boxShadow: "0 4px 12px #0006",
      }}
    >
      <Shape path={`${CIRCLE}M12 8v4M12 16h.01`} size={16} color={c.statusDanger} />
      {message}
    </div>
  );
}

/** What the plugin reads from the app: a settings document and the daemon's answers, both set by a picture. */
export const daemon: { settings: unknown; answer(name: string, input: unknown): unknown } = {
  settings: null,
  answer: () => ({}),
};

const calls = new Map<string, (input: unknown) => Promise<unknown>>();
export function useRpc({ name }: { name: string }) {
  const known = calls.get(name);
  if (known !== undefined) return known;
  const call = async (input: unknown) => daemon.answer(name, input);
  calls.set(name, call);
  return call;
}

export function useSettings({ scope, schema }: SettingsDefinition) {
  const [state] = useState(() => ({
    status: "ready",
    revision: "1",
    saving: false,
    saveError: null,
    values: scope === "device" ? schema.parse({}) : daemon.settings,
    save: async () => true,
  }));
  return state;
}

export const AppState = { currentState: "active" };

const prompts = new Map<string, string>();
const composerListeners = new Set<() => void>();
function composer(agentId: string) {
  const setPrompt = (text: string) => {
    prompts.set(agentId, text);
    for (const listener of composerListeners) listener();
  };
  return { prompt: prompts.get(agentId) ?? "", setPrompt } as PluginComposer;
}

export function useComposers({ agentId }: { agentId: string }) {
  useSyncExternalStore(
    (listener) => {
      composerListeners.add(listener);
      return () => composerListeners.delete(listener);
    },
    () => prompts.get(agentId),
  );
  return [composer(agentId)];
}

export const parts = new Map<string, ComponentType<never>>();
const keep = ({ id, Component }: { id: string; Component: ComponentType<never> }) => {
  parts.set(id, Component);
  return () => {};
};

/** What the plugin's entry is called with; what it adds beside a Composer or in Settings lands in `parts`. */
export const client = {
  rpc: async ({ name }: { name: string }, input: unknown) => daemon.answer(name, input),
  subscribe({ name }: { name: string }, input: unknown, onEvent: (event: unknown) => void) {
    queueMicrotask(() => onEvent(daemon.answer(name, input)));
    return Object.assign(() => {}, { ready: Promise.resolve() });
  },
  composers: ({ agentId }: { agentId: string }) => [composer(agentId)],
  addComposerPillItem: ({ Component }: { Component: ComponentType<never> }) => keep({ id: "pills", Component }),
  addSettingsScreen: ({ Component }: { Component: ComponentType<never> }) => keep({ id: "settings", Component }),
  addComposerItem: () => () => {},
  addNewWorkspaceItem: () => () => {},
} as unknown as PluginClientContext;
