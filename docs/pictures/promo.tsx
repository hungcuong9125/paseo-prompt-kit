/** What happens in the promo video and when: a pointer presses the plugin's real controls, on a clock the film moves. */
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import contribute from "../../index.client.js";
import { resolveAnswerLanguage } from "../../server/rewrite-engine/answer-language.js";
import { validateRewriteOutput } from "../../server/rewrite-engine/output-validator.js";
import { enabledActions } from "../../shared/action-registry/enabled.js";
import { summarizeActions } from "../../shared/action-registry/registry.js";
import type { EnabledActions } from "../../shared/rpc.js";
import { TIMEOUT_MS, promptKitSettingsSchema } from "../../shared/settings.js";
import { NO_AGENT, client, daemon } from "./host.js";
import { Stage, type ComposerView } from "./promo-stage.js";

const FPS = 30;
const SECONDS = 32.4;

/** Two sentences of the draft in shots.tsx, and what qwen/qwen3.8-27b really made of them there. */
const EXPORT = {
  draft:
    "the export in src/billing/export.ts still drops the last row, find out why and fix it but dont change the column order. sam is still running the import tests, have him send the results to you not me",
  rewrite:
    "The export in src/billing/export.ts still drops the last row; find out why and fix it, but do not change the column order. Sam is still running the import tests; have him send the results to you, not me.",
  takesMs: 3_900,
};
/** Written by hand to what the General prompt asks for: the same message, with nothing added. */
const DARK_MODE = {
  draft: "add a dark mode toggle to the settings page, remember the choice, dont touch the theme in shared/",
  rewrite: "Add a dark mode toggle to the settings page and remember the choice. Do not touch the theme in shared/.",
  takesMs: 1_700,
};

const AGENT = "agent";
/** The Composer of the first frame again, for the loop to end on. */
const NEXT_AGENT = "next";

/** From when to when each prompt is typed. */
const TYPING = [
  { id: AGENT, text: EXPORT.draft, from: 0.5, to: 6.2 },
  { id: NO_AGENT, text: DARK_MODE.draft, from: 22.5, to: 25.2 },
] as const;

/** Seconds in which a Composer or a caption fades out, and the next one in. */
const FADE = 0.2;
/** From when each Composer is there, and when a press elsewhere takes the cursor out of it. */
const SCENES = [
  { id: AGENT, from: -1, focusedUntil: 8 },
  { id: NO_AGENT, from: 22, focusedUntil: 26.6 },
  { id: NEXT_AGENT, from: SECONDS - FADE, focusedUntil: SECONDS },
] as const;

const WRITE = "Write the prompt as it comes out";
const key = (text: string) => <span style={{ color: "#f1f3f8" }}>{text}</span>;
const CAPTIONS: readonly { readonly from: number; readonly caption: ReactNode }[] = [
  { from: -1, caption: WRITE },
  { from: 6.4, caption: <>Press {key("Rewrite")}</> },
  { from: 8.3, caption: <>The rewrite runs outside your chat — {key("Stop")} ends it</> },
  { from: 11.9, caption: <>{key("Rewritten in place")} — your voice, your language, paths kept</> },
  { from: 15.1, caption: <>{key("Undo")} brings your text back, {key("Redo")} the rewrite</> },
  { from: 19.1, caption: "Nothing is sent until you press Send" },
  { from: 22, caption: <>{key("A new agent’s first prompt:")} press the icon beside the model</> },
  { from: 28.3, caption: <>{key("Rewritten in place")} — read it, then send it yourself</> },
  { from: SECONDS - FADE, caption: WRITE },
];

type Point = readonly [x: number, y: number];
const REST: Point = [1112, 798];
/** Low and to the right on a control, so that the pointer leaves its label to be read. */
const on = (selector: string) => (): Point => {
  const control = document.querySelector(selector);
  if (control === null) throw new Error(`nothing to point at: ${selector}`);
  const { left, top, width, height } = control.getBoundingClientRect();
  return [left + width * (width > 2 * height ? 0.9 : 0.6), top + height * 0.65];
};
const PILL = (label: string) => `#${AGENT} [data-pill="${label}"]`;
const SEND = `#${AGENT} [data-send]`;
const ITEM = `#${NO_AGENT} [aria-label="Rewrite prompt"]`;
const MOVES: readonly { readonly from: number; readonly to: number; readonly where: () => Point }[] = [
  { from: 6.6, to: 7.5, where: on(PILL("Rewrite")) },
  { from: 8.6, to: 9.4, where: () => REST },
  { from: 15.1, to: 15.9, where: on(PILL("Undo")) },
  { from: 17.0, to: 17.5, where: on(PILL("Redo")) },
  { from: 19.2, to: 20.1, where: on(SEND) },
  { from: 22, to: 22.6, where: () => REST },
  { from: 25.3, to: 26.0, where: on(ITEM) },
  { from: 27.0, to: 27.7, where: () => REST },
];
const PRESSES: readonly { readonly at: number; readonly control: string }[] = [
  { at: 8, control: PILL("Rewrite") },
  { at: 16.3, control: PILL("Undo") },
  { at: 18, control: PILL("Redo") },
  { at: 21, control: SEND },
  { at: 26.6, control: ITEM },
];

/** The plugin's own timers and times follow the film, however long a frame takes to draw. */
const START = Date.UTC(2026, 0, 1);
const later = window.setTimeout.bind(window);
const timers = new Map<number, { readonly due: number; readonly run: () => void }>();
let now = START;
let lastTimer = 0;
Date.now = () => now;
Object.assign(window, {
  setTimeout(run: () => void, delay = 0) {
    timers.set((lastTimer += 1), { due: now + delay, run });
    return lastTimer;
  },
  clearTimeout: (id: number) => void timers.delete(id),
});
function moveClockTo(time: number): void {
  for (;;) {
    const [next] = [...timers].filter(([, { due }]) => due <= time).sort(([, a], [, b]) => a.due - b.due);
    if (next === undefined) break;
    const [id, { due, run }] = next;
    timers.delete(id);
    now = Math.max(now, due);
    run();
  }
  now = time;
}

/** Per running job id: its prompt with the answer. */
const running = new Map<string, typeof EXPORT>();
daemon.settings = promptKitSettingsSchema.parse({});
daemon.answer = (name, input) => {
  const { jobId, originalPrompt } = input as { jobId: string; originalPrompt: string };
  switch (name) {
    case "prompt-kit.actions.enabled": {
      const settings = promptKitSettingsSchema.parse({});
      const { actions } = summarizeActions(settings.customActions, settings.actionOverrides);
      return { status: "ready", needsModel: true, runningEffect: settings.runningEffect, actions: [...enabledActions(actions, settings)] } satisfies EnabledActions;
    }
    case "prompt-kit.rewrite.start": {
      const example = [EXPORT, DARK_MODE].find(({ draft }) => draft === originalPrompt);
      if (example === undefined) throw new Error(`no rewrite of: ${originalPrompt}`);
      running.set(jobId, example);
      return { limitMs: TIMEOUT_MS.runCapMs };
    }
    case "prompt-kit.rewrite.watch":
      return new Promise((resolve) => {
        const { draft, rewrite, takesMs } = running.get(jobId)!;
        const answerLanguage = resolveAnswerLanguage(null, draft)?.id ?? null;
        const checked = validateRewriteOutput({ originalPrompt: draft, output: rewrite, answerLanguage });
        if (!checked.ok) throw new Error(`PromptKit refuses this rewrite: ${checked.error.message}`);
        setTimeout(() => {
          running.delete(jobId);
          resolve({ status: "ok", rewrittenPrompt: checked.text, durationMs: takesMs });
        }, takesMs);
      });
    case "prompt-kit.rewrite.seen":
      return {};
    default:
      throw new Error(`no answer for ${name}`);
  }
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const composerOf = (id: string) => client.composers({ agentId: id })[0]!;

/** What a list has on at `t`, and how much of it can be seen. */
function onAt<Item extends { readonly from: number }>(list: readonly Item[], t: number): Item & { readonly shown: number } {
  const index = list.findLastIndex(({ from }) => from <= t);
  const item = list[index]!;
  const until = list[index + 1]?.from ?? Infinity;
  return { ...item, shown: clamp(Math.min(t - item.from, until - t) / FADE) };
}

let sent = false;
function composerAt(t: number): ComposerView {
  const { id, focusedUntil, shown } = onAt(SCENES, t);
  const typing = TYPING.find((typed) => typed.id === id);
  return {
    id,
    shown,
    focused: t < focusedUntil,
    caret: (typing !== undefined && t > typing.from && t < typing.to) || t % 1 < 0.5,
    works: id === AGENT && sent,
    onSend: () => {
      composerOf(id).setPrompt("");
      sent = true;
    },
  };
}

function type(t: number): void {
  for (const { id, text, from, to } of TYPING) {
    if (t < from || t > to + 1 / FPS) continue;
    const typed = text.slice(0, Math.ceil(text.length * clamp((t - from) / (to - from))));
    if (composerOf(id).prompt !== typed) composerOf(id).setPrompt(typed);
  }
}

let pointer = REST;
let ways: { readonly start: Point; readonly end: Point }[] = [];
let pressedAt: { readonly at: number; readonly point: Point; readonly control: Element } | null = null;

function movePointer(t: number): void {
  MOVES.forEach(({ from, to, where }, index) => {
    if (t < from || t > to + 1 / FPS) return;
    const { start, end } = (ways[index] ??= { start: pointer, end: where() });
    const way = clamp((t - from) / (to - from));
    const eased = way * way * (3 - 2 * way);
    pointer = [start[0] + (end[0] - start[0]) * eased, start[1] + (end[1] - start[1]) * eased];
  });
  const [x, y] = pointer;
  document.getElementById("pointer")!.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
  const under = document.elementFromPoint(x, y)?.closest("button") ?? null;
  document.querySelector("[data-under-pointer]")?.removeAttribute("data-under-pointer");
  under?.setAttribute("data-under-pointer", under === pressedAt?.control ? "pressed" : "resting");
}

/** Presses what is under the pointer, which has to be the control the film is about. */
function press({ at, control }: (typeof PRESSES)[number]): void {
  const under = document.elementFromPoint(...(pointer as [number, number]))?.closest("button") ?? null;
  if (under === null || under !== document.querySelector(control)) throw new Error(`at ${at} s the pointer is not on ${control}`);
  pressedAt = { at, point: pointer, control: under };
  under.click();
}

let fault: unknown = null;
window.addEventListener("error", ({ error }) => (fault ??= error));
window.addEventListener("unhandledrejection", ({ reason }) => (fault ??= reason));

/** When the film first saw each of the browser's animations, which run from there on the film's clock. */
const begun = new WeakMap<Animation, number>();
function moveAnimationsTo(t: number): void {
  for (const animation of document.getAnimations()) {
    if (!begun.has(animation)) begun.set(animation, t);
    animation.pause();
    animation.currentTime = (t - begun.get(animation)!) * 1_000;
  }
}

contribute(client);
const root = createRoot(document.getElementById("root")!);
const presses = [...PRESSES];

/** Draws one frame. The film only runs forwards, one frame after the other. */
async function draw(frame: number): Promise<void> {
  const t = frame / FPS;
  moveClockTo(START + t * 1_000);
  type(t);
  while (presses[0] !== undefined && presses[0].at <= t) press(presses.shift()!);
  const { caption, shown } = onAt(CAPTIONS, t);
  const spread = pressedAt === null ? 1 : (t - pressedAt.at) / 0.5;
  flushSync(() =>
    root.render(
      <Stage
        composer={composerAt(t)}
        caption={caption}
        captionShown={shown}
        press={pressedAt === null || spread >= 1 ? null : { x: pressedAt.point[0], y: pressedAt.point[1], spread }}
      />,
    ),
  );
  for (let turn = 0; turn < 3; turn += 1) await new Promise((resolve) => later(resolve, 0));
  movePointer(t);
  moveAnimationsTo(t);
  if (fault !== null) throw fault;
}

Object.assign(window, { film: { frames: Math.round(SECONDS * FPS), fps: FPS, draw } });
