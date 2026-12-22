import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useComposers, type PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import { ComposerPill, useToast } from "@getpaseo/plugin/client/ui";
import { PLUGIN_ICON } from "../icon.js";
import type { Choices, ChoicesSource } from "../rewrite/choices.js";
import type { Job, RunningJob } from "../rewrite/job.js";
import type { ComposerSeat, Rewrites } from "../rewrite/rewrites.js";
import { pillIcons } from "./pill-icons.js";

/** Past the daemon's own limit by this much, the answer is late because Paseo can't be reached. */
const LATE_MS = 3_000;
/** A Composer still loading its draft is empty for a moment; that is not a sent prompt. */
const EMPTY_ON_OPEN_MS = 1_000;

function seconds(ms: number): number {
  return Math.max(0, Math.floor(ms / 1_000));
}

function useSecondTick(active: boolean): void {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => tick((count) => count + 1), 1_000);
    return () => clearInterval(timer);
  }, [active]);
}

/** Says how a rewrite ended, only to someone who watched it run. */
function useEndingToast(job: Job | null): void {
  const toast = useToast();
  const last = useRef<Job | null>(job);
  useEffect(() => {
    const before = last.current;
    last.current = job;
    if (before?.phase !== "running" || job === null || job === before || job === before.prev) return;
    if (job.phase === "failed") toast.error(failureTitle(job.error.code, before.limitMs));
    if (job.phase === "ready") {
      toast.show(job.placed === "rewrite" ? "Rewritten" : "Rewrite ready. Your text was left alone.");
    }
  }, [job, toast]);
}

function useClearedJob(rewrites: Rewrites, agentId: string, job: Job | null, prompt: string | null): void {
  const hadText = useRef(false);
  const empty = prompt === "";
  useEffect(() => {
    if (prompt !== null && prompt !== "") hadText.current = true;
  }, [prompt]);
  useEffect(() => {
    if (!empty || job === null) return;
    const timer = setTimeout(() => rewrites.cleared(agentId), hadText.current ? 0 : EMPTY_ON_OPEN_MS);
    return () => clearTimeout(timer);
  }, [rewrites, agentId, empty, job === null]);
}

function failureTitle(code: string, limitMs: number | null): string {
  if (code !== "timeout") return "The rewrite didn't work. Your text is unchanged.";
  return limitMs === null
    ? "No answer in time. Your text is unchanged."
    : `No answer after ${seconds(limitMs)} seconds. Your text is unchanged.`;
}

function runningLabel(job: RunningJob): string {
  const waited = Date.now() - job.startedAt;
  if (job.limitMs !== null && waited > job.limitMs + LATE_MS) return "Waiting for Paseo";
  return `Rewriting ${seconds(waited)} s`;
}

function StartPills({ choices, start }: { choices: Choices; start(actionId: string): void }) {
  if (choices.status === "unknown") {
    return (
      <ComposerPill icon={PLUGIN_ICON} label="Rewrite" onPress={() => Promise.reject(new Error(choices.reason))} />
    );
  }
  const only = choices.actions.length === 1;
  return choices.actions.map((action) => (
    <ComposerPill
      key={action.id}
      icon={only ? PLUGIN_ICON : action.icon}
      label={only ? "Rewrite" : action.title}
      title={`${action.title}: ${action.description}`}
      onPress={() => start(action.id)}
    />
  ));
}

/** The pills above one agent's Composer: what is going on, then what to do about it. */
export function createRewritePills(rewrites: Rewrites, source: ChoicesSource) {
  return function RewritePills({ agentId, workspaceId, theme }: PluginComposerPillItemProps) {
    const job = useSyncExternalStore(rewrites.subscribe, () => rewrites.get(agentId));
    const choices = useSyncExternalStore(source.subscribe, source.get);
    const prompt = useComposers({ agentId })[0]?.prompt ?? null;
    const toast = useToast();
    const { accent, statusWarning } = theme.colors;
    const icons = useMemo(() => pillIcons({ accent, warning: statusWarning }), [accent, statusWarning]);
    useSecondTick(job?.phase === "running");
    useEndingToast(job);
    useClearedJob(rewrites, agentId, job, prompt);

    if (prompt === null || prompt.trim() === "") return null;

    const seat: ComposerSeat = { agentId, workspaceId };
    const start = (actionId: string) => rewrites.start(seat, actionId);

    if (job?.phase === "running") {
      return (
        <>
          <ComposerPill
            key="state"
            icon={icons.Busy}
            label={runningLabel(job)}
            onPress={() => toast.show("You can leave, or keep typing. Text you change is left alone.")}
          />
          <ComposerPill
            key="stop"
            icon="Square"
            label="Stop"
            onPress={() => {
              rewrites.abandon(agentId);
              toast.show("Stopped. Your text is unchanged.");
            }}
          />
        </>
      );
    }
    if (job?.phase === "failed") {
      return (
        <>
          <ComposerPill
            key="state"
            icon={icons.Warning}
            label={job.error.code === "timeout" ? "Took too long" : "Couldn't rewrite"}
            title={job.error.message}
            onPress={() => {
              toast.error(job.error.message);
              rewrites.abandon(agentId);
            }}
          />
          <ComposerPill key="retry" icon="RotateCw" label="Try again" onPress={() => start(job.actionId)} />
        </>
      );
    }
    if (job?.placed === "rewrite") {
      return <ComposerPill key="undo" icon="Undo2" label="Undo" onPress={() => rewrites.put(agentId, "original")} />;
    }
    if (job?.placed === "none") {
      return (
        <ComposerPill
          key="ready"
          icon={icons.Dot}
          label="Rewrite ready"
          title="Put the rewrite in the Composer"
          onPress={() => rewrites.put(agentId, "rewrite")}
        />
      );
    }
    return (
      <>
        <StartPills choices={choices} start={start} />
        {job === null ? null : (
          <ComposerPill key="redo" icon="Redo2" label="Redo" onPress={() => rewrites.put(agentId, "rewrite")} />
        )}
      </>
    );
  };
}
