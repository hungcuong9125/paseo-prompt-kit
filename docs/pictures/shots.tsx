/** What each picture shows: the plugin's own screen, mounted with invented data, its real buttons pressed. */
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { PluginButtonContentProps, PluginSurfaceProps } from "@getpaseo/plugin/client";
import { ENDPOINT_PRESETS, endpointFromPreset } from "../../client/settings/api-endpoints.js";
import { PromptKitSettingsScreen } from "../../client/settings/settings-screen.js";
import { createRewriteSheet, type ComposerLocator } from "../../client/sheet/rewrite-sheet.js";
import { resolveAnswerLanguage } from "../../server/rewrite-engine/answer-language.js";
import { validateRewriteOutput } from "../../server/rewrite-engine/output-validator.js";
import { summarizeActions } from "../../shared/action-registry/registry.js";
import type { RewriteInput } from "../../shared/rpc.js";
import { promptKitSettingsSchema, type PromptKitSettings } from "../../shared/settings.js";
import { Toast, daemon, theme } from "./host.js";

const DRAFT =
  "Em sẽ trực giúp anh tới 5h chiều nhé, giờ anh phải ra ngoài nên giao lại cho em. mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em. kiểm tra lại giúp anh 1 lượt nữa.";
/** Two answers recorded from a model for this draft while 0.8.0 was being built; the second is from the old prompts. */
const KEPT_ROLES =
  "Em sẽ trực giúp anh tới 5h chiều nhé. Giờ anh phải ra ngoài nên giao lại cho em. Mấy bạn còn đang chạy thì em nhắn, bảo các bạn ấy báo lại cho em. Em kiểm tra lại giúp anh một lượt nữa.";
const TURNED_ROLES =
  "Anh sẽ trực giúp em tới 5h chiều nhé, giờ anh phải ra ngoài nên giao lại cho em. Với mấy bạn còn đang chạy, em nhắn bảo các bạn ấy báo lại cho em. Em kiểm tra lại giúp anh một lượt nữa nhé.";
const OWN_GENERAL = {
  system: "Action: tidy up the draft.\n\nFix spelling and split long sentences. Keep my jokes. Never add a deadline.",
  task: "Tidy up the draft below. Output only the message.",
};
const MODELS = ["example-large", "example-small"];

let recorded = KEPT_ROLES;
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
    case "prompt-kit.rewrite": {
      const { originalPrompt } = input as RewriteInput;
      const answerLanguage = resolveAnswerLanguage(null, originalPrompt)?.id ?? null;
      const checked = validateRewriteOutput({ originalPrompt, output: recorded, answerLanguage });
      return checked.ok ? { status: "ok", rewrittenPrompt: checked.text } : { status: "error", error: checked.error };
    }
    default:
      throw new Error(`no answer for ${name}`);
  }
};

const Settings = () => (
  <div style={{ width: 756, padding: "24px 34px" }}>
    <PromptKitSettingsScreen {...({ theme, layout: { compact: false, platform: "web" } } as unknown as PluginSurfaceProps)} />
  </div>
);

const composerHoldsDraft = (() => ({
  ok: true,
  handle: { getText: () => DRAFT, replaceText: () => {}, focus: () => {} },
})) as unknown as ComposerLocator;
const RewriteSheet = createRewriteSheet(composerHoldsDraft);

function Sheet({ caption, agentId, children }: { caption: string; agentId: string; children?: ReactNode }) {
  const props = { theme, layout: { compact: true, platform: "ios" }, context: "agent", workspaceId: "w", agentId, close: () => {} };
  return (
    <div id={agentId} style={{ width: 390 }}>
      <div style={{ color: theme.colors.foregroundMuted, fontSize: 13, margin: "0 0 10px 4px" }}>{caption}</div>
      {children}
      <div style={{ padding: "8px 16px 16px", border: `1px solid ${theme.colors.border}`, borderRadius: 16, background: theme.colors.surface0 }}>
        <div style={{ fontWeight: 500, lineHeight: "22px", padding: "4px 0 28px" }}>PromptKit</div>
        <RewriteSheet {...(props as unknown as PluginButtonContentProps)} />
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
const TWO_PROMPTS = { actionEnabled: { "short-direct": true } };

const SHOTS: Readonly<Record<string, Shot>> = {
  "0.8.0/prompt-switches": {
    view: <Settings />,
    act: () => press('[role="switch"][aria-label="Review"]'),
    from: '[data-testid="prompt-kit-status"]',
    to: '[data-section="Actions"]',
  },
  "0.8.0/rewrite-keeps-roles": {
    values: TWO_PROMPTS,
    view: (
      <div style={{ display: "flex", gap: 24, padding: 20 }}>
        <Sheet caption="Before: the draft" agentId="before" />
        <Sheet caption="After pressing General" agentId="after" />
      </div>
    ),
    act: () => press('#after [data-testid="prompt-kit-sheet-action-general"]'),
  },
  "0.8.0/rewrite-refused": {
    values: TWO_PROMPTS,
    view: (
      <div style={{ padding: 20 }}>
        <Sheet caption="The answer swapped anh and em: refused, draft kept" agentId="refused">
          <div style={{ marginBottom: 10 }}>
            <Toast />
          </div>
        </Sheet>
      </div>
    ),
    act: () => {
      recorded = TURNED_ROLES;
      return press('[data-testid="prompt-kit-sheet-action-general"]');
    },
  },
  "0.8.0/reset-edited-general": {
    values: { actionOverrides: { general: OWN_GENERAL } },
    view: <Settings />,
    act: () => press('[aria-label="Edit General"]'),
    from: '[data-section="Prompts"]',
    to: '[data-testid="prompt-kit-default-system"]',
    goesOn: true,
  },
  "0.8.0/reset-to-default": {
    values: { actionOverrides: { general: OWN_GENERAL } },
    view: <Settings />,
    act: () => press('[aria-label="Edit General"]'),
    from: '[data-section="Prompts"]',
    fromLine: "Output:",
    to: '[aria-label="Close editor"]',
    goesOn: true,
  },
  "settings-provider-cli": { view: <Settings /> },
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
  const shot = SHOTS[name];
  if (shot === undefined) throw new Error(`no picture named ${name}`);
  daemon.settings = promptKitSettingsSchema.parse(shot.values ?? {});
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

Object.assign(window, { names: Object.keys(SHOTS), show });
