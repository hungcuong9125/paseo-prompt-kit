/**
 * Stand-in for what the Paseo app gives a plugin: React Native primitives, settings rows, Composers, theme and toast.
 * Sizes and colours follow the app's dark theme; the words in a picture come from the plugin's own screens.
 */
import { Children, createElement, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode, type Ref } from "react";
import type { PluginIconProps, PluginTheme, SettingsDefinition } from "@getpaseo/plugin";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import type {
  ActionProps,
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
  "aria-hidden"?: boolean;
  pointerEvents?: "none";
  onLayout?(event: { nativeEvent: { layout: { width: number } } }): void;
  ref?: Ref<HTMLDivElement>;
}

/** The style shorthands React Native has and CSS lacks. */
function css({ paddingHorizontal: x, paddingVertical: y, marginHorizontal: m, lineHeight, textAlignVertical: _, flex, transform, ...rest }: Record<string, unknown> = {}): CSSProperties {
  return {
    ...(transform === undefined ? {} : { transform: (transform as object[]).flatMap(Object.entries).map(([name, value]) => `${name}(${value}${name === "translateX" ? "px" : ""})`).join(" ") }),
    ...(m === undefined ? {} : { marginLeft: m, marginRight: m }),
    ...(lineHeight === undefined ? {} : { lineHeight: `${String(lineHeight)}px` }),
    ...(x === undefined ? {} : { paddingLeft: x, paddingRight: x }),
    ...(y === undefined ? {} : { paddingTop: y, paddingBottom: y }),
    ...(flex === undefined ? {} : { flex: `${String(flex)} 1 0%` }),
    ...(rest.borderWidth === undefined ? {} : { borderStyle: "solid" }),
    ...rest,
  } as CSSProperties;
}

export const View = ({ children, style, testID, pointerEvents, onLayout, ref, "aria-hidden": hidden }: NativeProps) => {
  const measure = (node: HTMLDivElement | null) => {
    if (node !== null) onLayout?.({ nativeEvent: { layout: { width: node.offsetWidth } } });
  };
  return (
    <div className="view" style={{ ...css(style), pointerEvents }} data-testid={testID} aria-hidden={hidden} ref={onLayout === undefined ? ref : measure}>
      {children}
    </div>
  );
};

const ONE_LINE = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
export const Text = ({ children, style, testID, numberOfLines }: NativeProps & { numberOfLines?: 1 }) => (
  <span className="text" style={css({ ...(numberOfLines === 1 ? ONE_LINE : {}), ...style })} data-testid={testID}>{children}</span>
);

type PressableStyle = NativeProps["style"] | ((state: { pressed: boolean }) => NativeProps["style"]);
export const Pressable = ({ children, style, testID, accessibilityLabel, onPress, disabled }: Omit<NativeProps, "style"> & { style?: PressableStyle; onPress?(): void; disabled?: boolean }) => (
  <button type="button" style={{ borderWidth: 0, ...css(typeof style === "function" ? style({ pressed: false }) : style) }} data-testid={testID} aria-label={accessibilityLabel} onClick={onPress} disabled={disabled}>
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

/** The shapes in Lucide 1.50, which Paseo 0.22 draws, of the icons in the pictures; the app has them all. */
const LUCIDE: Readonly<Record<string, string>> = {
  ArrowUp: "m5 12 7-7 7 7M12 19V5",
  AudioLines: "M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3",
  BookOpen:
    "M12 5v16M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z",
  Bot: "M12 8V4H8M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM2 14h2M20 14h2M15 13v2M9 13v2",
  Brain:
    "M12 18V5M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5M17.997 5.125a4 4 0 0 1 2.526 5.77M18 18a4 4 0 0 0 2-7.464M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517M6 18a4 4 0 0 1-2-7.464M6.003 5.125a4 4 0 0 0-2.526 5.77",
  ChevronDown: "m6 9 6 6 6-6",
  Mic: "M12 19v3M19 10v2a7 7 0 0 1-14 0v-2M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3z",
  Plus: "M5 12h14M12 5v14",
  Redo2: "m15 14 5-5-5-5M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13",
  RotateCw: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5",
  Sparkles:
    "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4M22 4h-4M4 18a2 2 0 1 0 0 4a2 2 0 1 0 0-4",
  Square: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
  TriangleAlert: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
  Trash2: "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6",
  CircleCheck: `${CIRCLE}M9 12l2 2 4-4`,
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
/** A plugin's button among the Composer's own controls; the title is its tooltip. */
export const Action = ({ title, icon, disabled, onPress }: ActionProps) => {
  const Drawn = icon as ComponentType<PluginIconProps>;
  return (
    <button
      type="button"
      aria-label={title}
      disabled={disabled}
      onClick={() => void onPress({})}
      style={{ width: 28, height: 28, padding: 0, border: 0, borderRadius: 14, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1 }}
    >
      {typeof icon === "string" ? <Icon name={icon} size={16} /> : <Drawn size={16} color={c.foregroundMuted} />}
    </button>
  );
};
/** React Native's small spinner, as it is drawn on the web. */
export const ActivityIndicator = ({ color, style }: NativeProps & { color: string }) => (
  <div style={css(style)}>
    <svg width={20} height={20} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth="4" style={{ display: "block", animation: "turn 0.75s linear infinite" }}>
      <circle cx="16" cy="16" r="14" opacity="0.2" />
      <circle cx="16" cy="16" r="14" strokeDasharray="80" strokeDashoffset="60" />
    </svg>
  </div>
);
export const Markdown = ({ children }: { children: string }) => (
  <div style={{ fontSize: 16, lineHeight: "25px", whiteSpace: "pre-wrap" }}>{children}</div>
);
const OpenModal = undrawn("open Modal");
export const Modal = Object.assign(({ open }: { open: boolean }) => (open ? OpenModal() : null), { Content: OpenModal });
export const ScrollView = ({ children }: { children: ReactNode }) => <div className="view">{children}</div>;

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

/** A picture shows no error, so one that turns up is a fault in the picture. */
const toastApi = {
  show: () => {},
  error: (message: string) => {
    throw new Error(message);
  },
};
export const useToast = () => toastApi;

/** What the plugin reads from the app: a settings document and the daemon's answers, now or later, both set by a picture. */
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
  const [values, setValues] = useState(() => (scope === "device" ? schema.parse({}) : daemon.settings));
  const save = async (next: unknown) => {
    if (scope !== "device") daemon.settings = next;
    setValues(next);
    return true;
  };
  return { status: "ready", revision: "1", saving: false, saveError: null, values, save };
}

/** On the web the plugin moves things with the browser's own animations, so a value only says where one rests. */
class RestingValue {
  constructor(private readonly at: number) {}
  interpolate({ inputRange, outputRange }: { inputRange: number[]; outputRange: number[] }): number {
    const next = Math.max(1, inputRange.findIndex((input) => input >= this.at));
    const [from, to] = [inputRange[next - 1]!, inputRange[next]!];
    return outputRange[next - 1]! + ((outputRange[next]! - outputRange[next - 1]!) * (this.at - from)) / (to - from);
  }
}
export const Animated = { View, Value: RestingValue };
export const Easing = {};
export const Platform = { OS: "web" };
export const AccessibilityInfo = {
  isReduceMotionEnabled: async () => false,
  addEventListener: () => ({ remove: () => {} }),
};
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

/** The id that the one Composer without an agent keeps its prompt under. */
export const NO_AGENT = "no-agent";
const metadata: Record<string, unknown> = {};
export function useComposer() {
  useComposers({ agentId: NO_AGENT });
  return {
    ...composer(NO_AGENT),
    context: "draft",
    agent: { provider: "example", model: "example-large", thinking: null, metadata },
    setMetadata: async (patch: object) => void Object.assign(metadata, patch),
  } as unknown as PluginComposer;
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
    void Promise.resolve(daemon.answer(name, input)).then(onEvent);
    return Object.assign(() => {}, { ready: Promise.resolve() });
  },
  composers: ({ agentId }: { agentId: string }) => [composer(agentId)],
  addComposerPillItem: ({ Component }: { Component: ComponentType<never> }) => keep({ id: "pills", Component }),
  addSettingsScreen: ({ Component }: { Component: ComponentType<never> }) => keep({ id: "settings", Component }),
  addComposerItem: ({ Component }: { Component: ComponentType<never> }) => keep({ id: "draft", Component }),
  addNewWorkspaceItem: () => () => {},
} as unknown as PluginClientContext;
