/** What each picture shows: the plugin's own screen, mounted with invented data, its real buttons pressed. */
import type { ComponentType, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { PluginComposerPillItemProps, PluginSurfaceProps } from "@getpaseo/plugin/client";
import { ENDPOINT_PRESETS, endpointFromPreset } from "../../client/settings/api-endpoints.js";
import contribute from "../../index.client.js";
import { resolveAnswerLanguage } from "../../server/rewrite-engine/answer-language.js";
import { validateRewriteOutput } from "../../server/rewrite-engine/output-validator.js";
import { enabledActions } from "../../shared/action-registry/enabled.js";
import { summarizeActions } from "../../shared/action-registry/registry.js";
import type { EnabledActions } from "../../shared/rpc.js";
import { TIMEOUT_MS, promptKitSettingsSchema, type PromptKitSettings } from "../../shared/settings.js";
import { client, daemon, parts, theme, useComposers } from "./host.js";
import { LISTING, drawInPaseoDark } from "./listing.js";

const DRAFT =
  "heading out for the afternoon so this one is yours. the export in src/billing/export.ts still drops the last row, find out why and fix it but dont change the column order. sam is still running the import tests, have him send the results to you not me. ill look at it when im back at 5";
/** A real answer from qwen/qwen3.8-27b to this draft, recorded with the 0.8.0 prompts. */
const ANSWER =
  "I am heading out for the afternoon, so this is yours. The export in src/billing/export.ts still drops the last row; find out why and fix it, but do not change the column order. Sam is still running the import tests; have him send the results to you, not me. I will look at it when I am back at 5.";
const OWN_GENERAL = {
  system: "Action: tidy up the draft.\n\nFix spelling and split long sentences. Keep my jokes. Never add a deadline.",
  task: "Tidy up the draft below. Output only the message.",
};
const MODELS = ["example-large", "example-small"];

daemon.answer = (name, input) => {
  switch (name) {
    case "prompt-kit.actions.list": {
      const { customActions, actionOverrides } = input as PromptKitSettings;
      return summarizeActions(customActions, actionOverrides);
    }
    case "prompt-kit.providers":
      return { providers: [] };
    case "prompt-kit.api.test":
      return { status: "ok", models: MODELS };
    case "prompt-kit.actions.enabled": {
      const settings = daemon.settings as PromptKitSettings;
      const { actions } = summarizeActions(settings.customActions, settings.actionOverrides);
      return { status: "ready", needsModel: false, runningEffect: settings.runningEffect, actions: [...enabledActions(actions, settings)] } satisfies EnabledActions;
    }
    case "prompt-kit.rewrite.start":
      return { limitMs: TIMEOUT_MS.runCapMs };
    case "prompt-kit.rewrite.watch": {
      const answerLanguage = resolveAnswerLanguage(null, DRAFT)?.id ?? null;
      const checked = validateRewriteOutput({ originalPrompt: DRAFT, output: ANSWER, answerLanguage });
      return checked.ok
        ? { status: "ok", rewrittenPrompt: checked.text, durationMs: 4_000 }
        : { status: "error", error: checked.error };
    }
    case "prompt-kit.rewrite.seen":
      return {};
    default:
      throw new Error(`no answer for ${name}`);
  }
};

const HOST = { id: "h", label: "Example" };

function Settings() {
  const Page = parts.get("settings") as ComponentType<PluginSurfaceProps>;
  return (
    <div style={{ width: 756, padding: "24px 34px" }}>
      <Page theme={theme} host={HOST} layout={{ compact: false, platform: "web" }} />
    </div>
  );
}

/** A running agent's Composer on a phone, with what the plugin puts above it. */
function Composer({ caption, agentId }: { caption: string; agentId: string }) {
  const Pills = parts.get("pills") as ComponentType<PluginComposerPillItemProps>;
  const props = { theme, host: HOST, layout: { compact: true, platform: "ios" }, workspaceId: "w", agentId };
  return (
    <div id={agentId} style={{ width: 390 }}>
      <div style={{ color: theme.colors.foregroundMuted, fontSize: 13, margin: "0 0 10px 4px" }}>{caption}</div>
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        <Pills {...(props as unknown as PluginComposerPillItemProps)} />
      </div>
      <div style={{ padding: "14px 16px", border: `1px solid ${theme.colors.border}`, borderRadius: 24, background: theme.colors.surface1, fontSize: 15, lineHeight: 1.4 }}>
        {useComposers({ agentId })[0]?.prompt}
      </div>
    </div>
  );
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

async function press(selector: string) {
  const button = document.querySelector<HTMLButtonElement>(selector);
  if (button === null || button.disabled) throw new Error(`nothing to press at ${selector}`);
  button.click();
  await settle();
}

interface Shot {
  readonly values?: Partial<PromptKitSettings>;
  readonly view: ReactNode;
  readonly act?: () => Promise<void>;
  /** First and last element in the picture; the whole page when absent. */
  readonly from?: string;
  readonly to?: string;
  /** Starts the picture at this line of the first element, to leave out a long text above it. */
  readonly fromLine?: string;
  /** The screen goes on below the last element, so the picture stops close under it. */
  readonly goesOn?: true;
}

const gemini = { ...endpointFromPreset(ENDPOINT_PRESETS.find((preset) => preset.id === "gemini")!), models: MODELS };

const SHOTS: Readonly<Record<string, Shot>> = {
  "prompt-switches": {
    view: <Settings />,
    act: () => press('[role="switch"][aria-label="Review"]'),
    from: '[data-testid="prompt-kit-status"]',
    to: '[data-section="Actions"]',
  },
  "english-before-after": {
    view: (
      <div style={{ display: "flex", gap: 24, padding: 20 }}>
        <Composer caption="Before: the draft" agentId="before" />
        <Composer caption="After pressing Rewrite" agentId="after" />
      </div>
    ),
    act: () => press('#after [data-pill="Rewrite"]'),
  },
  "reset-edited-general": {
    values: { actionOverrides: { general: OWN_GENERAL } },
    view: <Settings />,
    act: () => press('[aria-label="Edit General"]'),
    from: '[data-section="Prompts"]',
    to: '[data-testid="prompt-kit-default-system"]',
    goesOn: true,
  },
  "reset-to-default": {
    values: { actionOverrides: { general: OWN_GENERAL } },
    view: <Settings />,
    act: () => press('[aria-label="Edit General"]'),
    from: '[data-section="Prompts"]',
    fromLine: "Output:",
    to: '[aria-label="Close editor"]',
    goesOn: true,
  },
  "settings-overview": { view: <Settings /> },
  "settings-direct-api": {
    values: { transport: "api", apiEndpoints: [gemini], apiEndpointId: "gemini", apiModel: "example-small" },
    view: <Settings />,
    act: () => press('[aria-label="Test Connection"]'),
    from: '[data-section="Rewrite engine"]',
    to: '[data-section="API endpoint"]',
  },
};

function topOfLine(within: Element, line: string): number {
  const walker = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const at = `\n${node.nodeValue}`.indexOf(`\n${line}`);
    if (at === -1) continue;
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + line.length);
    return range.getBoundingClientRect().top;
  }
  throw new Error(`no line starts with ${line}`);
}

/** Draws one picture and returns the rectangle to keep. */
async function show(name: string) {
  const banner = LISTING[name.replace("listing/", "")];
  const shot: Shot | undefined = banner === undefined ? SHOTS[name] : { ...banner, act: async () => banner.act?.(press) };
  if (banner !== undefined) drawInPaseoDark();
  if (shot === undefined) throw new Error(`no picture named ${name}`);
  daemon.settings = promptKitSettingsSchema.parse(shot.values ?? {});
  for (const agentId of ["before", "after"]) client.composers({ agentId })[0]?.setPrompt(DRAFT);
  contribute(client);
  createRoot(document.getElementById("root")!).render(shot.view);
  await settle();
  await shot.act?.();
  const box = (selector = "#root") => document.querySelector(selector)!.getBoundingClientRect();
  const first = box(shot.from);
  const last = box(shot.to);
  const top = shot.fromLine === undefined ? first.top : topOfLine(document.querySelector(shot.from!)!, shot.fromLine);
  const margin = shot.from === undefined ? 0 : 16;
  const above = shot.fromLine === undefined ? margin : 4;
  const below = shot.goesOn === undefined ? margin : 4;
  return { x: first.left - margin, y: top - above, width: first.width + 2 * margin, height: last.bottom - top + above + below };
}

Object.assign(window, { names: [...Object.keys(SHOTS), ...Object.keys(LISTING).map((name) => `listing/${name}`)], show });
