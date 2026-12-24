/** The icon and banners of PromptKit's page in the Paseo plugin directory, around the plugin's own screens. */
import { useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import type { PluginComposerPillItemProps, PluginSurfaceProps } from "@getpaseo/plugin/client";
import { ENDPOINT_PRESETS, endpointFromPreset } from "../../client/settings/api-endpoints.js";
import { parts, theme, useComposers } from "./host.js";

const CREAM = "#F4F8EF";
const MINT = "#A9F0C0";
const DEEP = "linear-gradient(135deg, #1D7650 0%, #0F4A31 62%, #0B3524 100%)";
/** Paseo's own dark theme, which the banners are drawn in. */
const PASEO_DARK = {
  surface0: "#181B1A",
  surface1: "#1E2120",
  surface2: "#272B2A",
  border: "#343A38",
  foreground: "#FAFAFA",
  foregroundMuted: "#A1A5A4",
  accent: "#20744A",
};

const WAVE = "M4 10c8-11 14 11 22 0s14 11 22 0 14 11 22 0 14 11 22 0";
const LINE = "M4 10h88";

/** The mark: a scribble above, the same line made straight below. */
function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect width="128" height="128" fill="url(#ground)" />
      <path d="M26 45c7-15 13 15 20 0s13 15 20 0 13 15 20 0" stroke={MINT} strokeWidth="9" opacity="0.75" />
      <path d="M26 74h76M26 97h48" stroke={CREAM} strokeWidth="10" />
      <path d="M103 22c1.6 9 4 11.400 13 13-9 1.600-11.400 4-13 13-1.600-9-4-11.400-13-13 9-1.600 11.400-4 13-13z" fill={CREAM} />
      <defs>
        <linearGradient id="ground" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2A9566" />
          <stop offset="1" stopColor="#0E4A30" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function Underlined({ path, color, children }: { path: string; color: string; children: ReactNode }) {
  return (
    <span style={{ position: "relative", display: "inline-block", color }}>
      {children}
      <svg viewBox="0 0 96 20" preserveAspectRatio="none" fill="none" style={{ position: "absolute", left: 0, bottom: -11, width: "100%", height: 13 }}>
        <path d={path} stroke={color} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  );
}

function Banner({ title, text, textWidth = 285, children }: { title: ReactNode; text: string; textWidth?: number; children: ReactNode }) {
  return (
    <div style={{ position: "relative", width: 800, height: 500, overflow: "hidden", background: DEEP, color: CREAM }}>
      <div style={{ position: "absolute", left: 44, top: 0, bottom: 0, width: textWidth, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 17, fontWeight: 600, marginBottom: 26 }}>
          <span style={{ borderRadius: 8, overflow: "hidden", display: "flex" }}><Mark size={34} /></span>
          PromptKit
        </div>
        <div style={{ fontSize: 46, lineHeight: 1.18, fontWeight: 750, letterSpacing: -1.4 }}>{title}</div>
        <div style={{ fontSize: 18, lineHeight: 1.42, marginTop: 28, opacity: 0.86 }}>{text}</div>
      </div>
      {children}
    </div>
  );
}

const HOST = { id: "h", label: "Example" };

/** A running agent's Composer, with the plugin's pills above it and the sheet they open. */
function Composer({ agentId, sheet }: { agentId: string; sheet?: CSSProperties }) {
  const Pills = parts.get("pills") as ComponentType<PluginComposerPillItemProps>;
  const [Opened, open] = useState<ComponentType<object> | null>(null);
  const at = { theme, host: HOST, layout: { compact: true, platform: "ios" }, workspaceId: "w", agentId };
  const props = { ...at, openPopover: (Content: ComponentType<object>) => open(() => Content) };
  const { border, surface1 } = theme.colors;
  return (
    <div id={agentId}>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <Pills {...(props as unknown as PluginComposerPillItemProps)} />
      </div>
      <div style={{ padding: "14px 16px", border: `1px solid ${border}`, borderRadius: 22, background: surface1, fontSize: 15, lineHeight: 1.4 }}>
        {useComposers({ agentId })[0]?.prompt}
      </div>
      {Opened === null || sheet === undefined ? null : (
        <div style={{ position: "absolute", display: "flex", flexDirection: "column", background: surface1, ...sheet }}>
          <div style={{ width: 36, height: 4, borderRadius: 2, background: theme.colors.foregroundMuted, opacity: 0.6, margin: "10px auto 4px" }} />
          <Opened {...at} {...{ close: () => {} }} />
        </div>
      )}
    </div>
  );
}

const SHADOW = "0 24px 60px rgba(0,0,0,.42)";

function Card({ style, children }: { style: CSSProperties; children: ReactNode }) {
  return (
    <div style={{ position: "absolute", padding: 16, borderRadius: 28, background: PASEO_DARK.surface0, border: "1px solid rgba(255,255,255,.12)", boxShadow: SHADOW, color: PASEO_DARK.foreground, ...style }}>
      {children}
    </div>
  );
}

const SETTINGS = { width: 400, height: 436, scale: 0.8 };

/** The settings page, showing the part from one section on. */
function SettingsPage() {
  const { width, height, scale } = SETTINGS;
  const Page = parts.get("settings") as ComponentType<PluginSurfaceProps>;
  return (
    <Card style={{ left: 362, top: (500 - height) / 2, width, height, padding: 0, borderRadius: 20, overflow: "hidden" }}>
      <div id="settings" style={{ width: width / scale, height: height / scale, transform: `scale(${scale})`, transformOrigin: "0 0", overflow: "hidden", padding: "22px 20px" }}>
        <Page theme={theme} host={HOST} layout={{ compact: false, platform: "web" }} />
      </div>
    </Card>
  );
}

function scrollTo(section: string): void {
  const page = document.querySelector("#settings")!;
  const target = page.querySelector(`[data-section="${section}"]`)!;
  const scale = page.getBoundingClientRect().width / (page as HTMLElement).offsetWidth;
  page.scrollTop += (target.getBoundingClientRect().top - page.getBoundingClientRect().top) / scale - 18;
}

const GROQ = { ...endpointFromPreset(ENDPOINT_PRESETS.find(({ id }) => id === "groq")!), models: ["example-fast"] };

export interface ListingPicture {
  readonly values?: Readonly<Record<string, unknown>>;
  readonly view: ReactNode;
  act?(press: (selector: string) => Promise<void>): Promise<void>;
}

/** To be called before a banner is drawn. */
export function drawInPaseoDark(): void {
  Object.assign(theme.colors, PASEO_DARK);
}

export const LISTING: Readonly<Record<string, ListingPicture>> = {
  icon: { view: <div style={{ width: 256, height: 256 }}><Mark size={256} /></div> },
  cover: {
    view: (
      <Banner
        title={<>Write it <Underlined path={WAVE} color={MINT}>rough</Underlined>.<div style={{ height: 14 }} />Send it <Underlined path={LINE} color={CREAM}>clear</Underlined>.</>}
        text="One press turns a draft into a message your agent can act on. Still your words."
      >
        <Card style={{ left: 352, top: 34, width: 372, opacity: 0.82 }}><Composer agentId="before" /></Card>
        <Card style={{ left: 402, top: 226, width: 372 }}><Composer agentId="after" /></Card>
      </Banner>
    ),
    act: (press) => press('#after [data-pill="Rewrite"]'),
  },
  "both-versions": {
    view: (
      <Banner title={<>Both<br />versions,<br />one tap apart.</>} text="Read either one at full size. Undo brings your own words back.">
        <div style={{ position: "absolute", left: 404, top: 32, width: 340, height: 560, borderRadius: 44, border: "9px solid #0A0D0C", background: PASEO_DARK.surface0, boxShadow: SHADOW, overflow: "hidden", color: PASEO_DARK.foreground, padding: "26px 14px" }}>
          <Composer agentId="after" sheet={{ left: 0, right: 0, top: 68, bottom: 0, borderRadius: "22px 22px 0 0", borderTop: `1px solid ${PASEO_DARK.border}` }} />
        </div>
      </Banner>
    ),
    async act(press) {
      await press('#after [data-pill="Rewrite"]');
      await press('#after [data-pill="Read"]');
    },
  },
  prompts: {
    view: (
      <Banner title={<>A prompt<br />for each<br />kind of ask.</>} text="Five are ready to switch on. Edit them, or add your own.">
        <SettingsPage />
      </Banner>
    ),
    async act(press) {
      await press('[role="switch"][aria-label="Review"]');
      scrollTo("Actions");
    },
  },
  models: {
    values: { transport: "api", apiEndpoints: [GROQ], apiEndpointId: "groq", apiModel: GROQ.models[0] },
    view: (
      <Banner title={<>Your model,<br />your key.</>} text="Use the agent's own CLI, or an API such as OpenAI, Anthropic, Gemini or Groq.">
        <SettingsPage />
      </Banner>
    ),
    async act() {
      scrollTo("API endpoint");
    },
  },
};
