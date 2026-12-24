import type { PluginTheme } from "@getpaseo/plugin";
import { readinessTitle, type Readiness } from "../readiness.js";
import { Notice } from "./notice.js";

export interface StatusBarProps {
  theme: PluginTheme;
  /** Of the settings as they are stored. */
  readiness: Readiness;
  /** What is wrong with the stored settings although a rewrite may run. */
  problem: string | null;
  /** The parts with unsaved changes, by the name of their section. */
  unsaved: readonly string[];
  compact: boolean;
}

const TONE = { ready: "success", blocked: "warning", checking: "info" } as const;

/** Whether a rewrite can run with what is stored, and which parts are not stored yet. */
export function StatusBar({ theme, readiness, problem, unsaved, compact }: StatusBarProps) {
  const said =
    readiness.kind === "blocked"
      ? readiness.reason
      : `${readiness.detail} Configuration only; provider availability and generation are checked when you run.`;
  return (
    <Notice
      theme={theme}
      tone={problem === null ? TONE[readiness.kind] : "warning"}
      title={readinessTitle(readiness)}
      lines={[said, ...(problem === null ? [] : [problem]), ...(unsaved.length === 0 ? [] : [`Unsaved changes in ${unsaved.join(", ")}.`])]}
      compact={compact}
      testID="prompt-kit-status"
    />
  );
}
