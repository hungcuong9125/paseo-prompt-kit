/** What the promo video looks like: its stage, and Paseo's Composer on desktop around the plugin's own controls. */
import type { ComponentType, CSSProperties, ReactNode } from "react";
import type { PluginComposerItemProps, PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import { Icon, NO_AGENT, parts, theme, useComposers } from "./host.js";
import { drawInPaseoDark } from "./listing.js";

drawInPaseoDark();
/** The lines Paseo 0.22 derives for its dark theme: around the Composer, around a pill, around a focused Composer. */
const LINE = { composer: "#fafafa09", pill: "#fafafa0f", focused: "#fafafa1c" };
Object.assign(theme.colors, { border: LINE.pill });
const { surface1, surface2, foreground, foregroundMuted, accent, accentForeground, statusSuccess, statusDanger } = theme.colors;
const HINT = "#717574";
const SURFACE_3 = "#434645";

/** How much larger than on a screen the Composer is drawn, to be read at the width of a README. */
const SCALE = 2.2;
const BOX = { left: 354, top: 366, width: 1212 };

/** Added to the Composer while a rewrite runs. PromptKit 0.9.1 leaves the Composer as it is. */
const WHILE_REWRITING: CSSProperties = {};

const STYLE = `
  body { background: #11141b; }
  svg[stroke-linecap] { stroke-width: 1.5; }
  [data-pill] { font-size: 12px; }
  [data-pill] > :first-child { margin: 0 1px; }
  [data-under-pointer]:not([data-send]) { background: ${surface2} !important; }
  [data-under-pointer="resting"][aria-label] { position: relative; }
  [data-under-pointer="resting"][aria-label]::after {
    content: attr(aria-label); position: absolute; bottom: 36px; left: 50%; transform: translateX(-50%); white-space: nowrap;
    padding: 4px 8px; border: 1px solid ${LINE.pill}; border-radius: 12px; background: ${surface2}; color: ${foreground}; font-size: 14px;
  }
`;

const slot: CSSProperties = { width: 28, height: 28, padding: 0, border: 0, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center" };
const Muted = ({ icon }: { icon: string }) => <span style={slot}><Icon name={icon} size={16} /></span>;

/** One of Paseo's own choices in the toolbar. */
const Choice = ({ icon, label }: { icon: string; label: string }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 4, height: 28, padding: "0 8px", color: foregroundMuted }}>
    <Icon name={icon} size={16} />
    {label}
    <Icon name="ChevronDown" size={14} />
  </span>
);

const ContextRing = () => (
  <span style={slot}>
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" strokeWidth="2">
      <circle cx="8" cy="8" r="7" stroke={SURFACE_3} />
      <circle cx="8" cy="8" r="7" stroke={foregroundMuted} strokeDasharray="8 44" transform="rotate(-90 8 8)" />
    </svg>
  </span>
);

/** Paseo's round button at the end: Send, Stop while the agent works, else voice where there is an agent. */
function Disc({ prompt, id, works, onSend }: { prompt: string; id: string; works: boolean; onSend(): void }) {
  if (prompt !== "") {
    return (
      <button type="button" data-send onClick={onSend} style={{ ...slot, background: accent }}>
        <Icon name="ArrowUp" size={16} color={accentForeground} />
      </button>
    );
  }
  if (id === NO_AGENT) return null;
  if (works) return <span style={{ ...slot, background: "#dc2626" }}><span style={{ width: 12, height: 12, borderRadius: 2, background: "#fff" }} /></span>;
  return <span style={{ ...slot, background: SURFACE_3 }}><Icon name="AudioLines" size={16} /></span>;
}

export interface ComposerView {
  /** The agent it belongs to, or `NO_AGENT`. */
  readonly id: string;
  /** How much of what is in it can be seen, from 0 to 1. */
  readonly shown: number;
  readonly focused: boolean;
  readonly caret: boolean;
  readonly rewriting: boolean;
  readonly works: boolean;
  onSend(): void;
}

const AT = { theme, host: { id: "h", label: "Example" }, layout: { compact: false, platform: "web" }, workspaceId: "w" };

function Composer({ id, shown, focused, caret, rewriting, works, onSend }: ComposerView) {
  const Pills = parts.get("pills") as ComponentType<PluginComposerPillItemProps>;
  const DraftItem = parts.get("draft") as ComponentType<PluginComposerItemProps>;
  const prompt = useComposers({ agentId: id })[0]?.prompt ?? "";
  const hasAgent = id !== NO_AGENT;
  return (
    <div id={id} style={{ position: "absolute", left: BOX.left / SCALE, top: BOX.top / SCALE, width: BOX.width / SCALE, zoom: SCALE }}>
      <div style={{ display: "flex", gap: 4, height: 32, marginBottom: 10, opacity: shown }}>
        {hasAgent ? <Pills {...({ ...AT, agentId: id } as unknown as PluginComposerPillItemProps)} /> : null}
        {hasAgent ? (
          <span style={{ display: "flex", alignItems: "center", gap: 4, height: 32, padding: "0 12px", border: `1px solid ${LINE.pill}`, borderRadius: 16, background: surface1, fontSize: 12 }}>
            <span style={{ color: statusSuccess }}>+68</span>
            <span style={{ color: statusDanger }}>-0</span>
          </span>
        ) : null}
      </div>
      <div
        style={{
          padding: "16px 16px 12px",
          border: `1px solid ${focused ? LINE.focused : LINE.composer}`,
          borderRadius: 16,
          background: surface1,
          ...(rewriting ? WHILE_REWRITING : {}),
        }}
      >
        <div style={{ height: 63, marginBottom: 12, opacity: shown, fontSize: 15, lineHeight: "21px", whiteSpace: "pre-wrap" }}>
          {prompt}
          <span style={{ display: "inline-block", width: 1.5, height: 18, margin: "0 -1.5px -4px 0", background: foreground, opacity: focused && caret ? 1 : 0 }} />
          {prompt === "" ? <span style={{ color: HINT }}>Message the agent, tag @files, or use /commands and /skills</span> : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, margin: "0 -6px", opacity: shown }}>
          <Muted icon="Plus" />
          <Choice icon="Bot" label="Example Large" />
          <Choice icon="Brain" label="High" />
          {hasAgent ? null : <DraftItem {...(AT as unknown as PluginComposerItemProps)} />}
          <span style={{ flex: 1 }} />
          {hasAgent ? <ContextRing /> : null}
          <Muted icon="Mic" />
          <Disc prompt={prompt} id={id} works={works} onSend={onSend} />
        </div>
      </div>
    </div>
  );
}

const line = (top: number, style: CSSProperties, children: ReactNode) => (
  <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center", whiteSpace: "nowrap", ...style }}>{children}</div>
);

export interface StageView {
  readonly composer: ComposerView;
  readonly caption: ReactNode;
  readonly captionShown: number;
  /** The last press: where, and how far its ring has spread, from 0 to 1. */
  readonly press: { readonly x: number; readonly y: number; readonly spread: number } | null;
}

export function Stage({ composer, caption, captionShown, press }: StageView) {
  return (
    <div style={{ position: "relative", width: 1920, height: 1080, overflow: "hidden" }}>
      <style>{STYLE}</style>
      {line(126, { color: "#7c9cff", fontSize: 25, fontWeight: 700, letterSpacing: 7 }, "PROMPTKIT FOR PASEO")}
      {line(174, { color: "#f1f3f8", fontSize: 74, fontWeight: 700, letterSpacing: -1 }, "Rewrite the prompt before you send it")}
      <Composer key={composer.id} {...composer} />
      {line(856, { color: "#98a0ae", fontSize: 34, opacity: captionShown }, caption)}
      {line(952, { color: "#747d8c", fontSize: 27, fontFamily: "ui-monospace, Menlo, monospace" }, "paseo plugin add npm:paseo-prompt-kit")}
      {press === null ? null : (
        <div
          style={{
            position: "absolute", left: press.x - 60, top: press.y - 60, width: 120, height: 120, borderRadius: 60,
            border: "10px solid #7c9cff", opacity: 0.95 * (1 - press.spread), transform: `scale(${0.25 + 0.75 * press.spread})`, pointerEvents: "none",
          }}
        />
      )}
      <svg id="pointer" width={40} height={44} viewBox="0 0 20 22" style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", filter: "drop-shadow(0 2px 3px #0009)" }}>
        <path d="M1 1l4.600 15.500 3.300-6 6.500-2.200z" fill="#fff" stroke="#000" strokeWidth="1.200" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
