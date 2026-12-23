import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore, type ComponentType } from "react";
import {
  useComposers,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { ComposerPill, useToast } from "@getpaseo/plugin/client/ui";
import { PLUGIN_ICON } from "../icon.js";
import { Panel, type PanelProps } from "../panel/panel.js";
import { enabledActions, type PromptKitClient } from "../prompt-kit-client.js";
import { useMemory } from "../rewrite/memory.js";
import { asItStands } from "../rewrite/job.js";
import type { Seat } from "../rewrite/rewrites.js";
import { seconds, useWait, type Wait } from "../rewrite/timing.js";
import { useClearedJob } from "../rewrite/use-cleared-job.js";
import { useEndingToast } from "../rewrite/use-ending-toast.js";
import { useStop } from "../rewrite/use-stop.js";
import { stateIcons } from "../state-icons.js";

function waitLabel(wait: Wait): string {
  if (wait.unreachable) return "Waiting for Paseo";
  return wait.calm ? "Rewriting" : `Rewriting ${seconds(wait.waitedMs)} s`;
}

type Opened = ComponentType<PluginComposerPillPopoverProps>;

/** Panels as components, one pair per seat: Paseo mounts them in its own sheet or popover. */
function panelsFor(client: PromptKitClient, seat: Seat, agentId: string): Record<PanelProps["opensOn"], Opened> {
  const opening = (opensOn: PanelProps["opensOn"]): Opened =>
    function RewritePanel({ theme, close }: PluginComposerPillPopoverProps) {
      const composer = useComposers({ agentId })[0] ?? null;
      const toast = useToast();
      const edit = () => {
        close();
        composer?.focus().catch((error: Error) => toast.error(error.message));
      };
      return (
        <Panel
          client={client}
          theme={theme}
          seat={seat}
          prompt={composer?.prompt ?? null}
          opensOn={opensOn}
          carriesWait={false}
          close={close}
          edit={edit}
        />
      );
    };
  return { chooser: opening("chooser"), job: opening("job") };
}

/** The pills above one agent's Composer: what is going on, then what to do about it. */
export function createRewritePills(client: PromptKitClient) {
  const { rewrites, choices, habits, memory, onScreen } = client;
  return function RewritePills({ agentId, workspaceId, theme, host, openPopover }: PluginComposerPillItemProps) {
    const kept = useSyncExternalStore(rewrites.subscribe, () => rewrites.get(agentId));
    const offered = useSyncExternalStore(choices.subscribe, choices.get);
    const prompt = useComposers({ agentId })[0]?.prompt ?? null;
    const job = asItStands(kept, prompt);
    const { accent, statusWarning } = theme.colors;
    const icons = useMemo(() => stateIcons({ accent, warning: statusWarning }), [accent, statusWarning]);
    const seat = useMemo<Seat>(() => ({ id: agentId, agentId, workspaceId }), [agentId, workspaceId]);
    const panels = useMemo(() => panelsFor(client, seat, agentId), [seat, agentId]);
    const wait = useWait(job?.phase === "running" ? job : null, habits.usualMs());
    const stop = useStop(client, agentId);
    useMemory(memory, host.id);
    useEndingToast(client, agentId, kept);
    useClearedJob(rewrites, agentId, prompt);
    useLayoutEffect(() => onScreen.enter(agentId), [agentId]);
    // It came while this Composer could not be written to; the person changed nothing since.
    const lands = job?.phase === "ready" && job.why === "away" && job.original === prompt;
    useEffect(() => {
      if (lands) rewrites.put(agentId, "rewrite");
    }, [agentId, lands]);

    if (prompt === null) return null;
    const read = (label: string, icon = "BookOpen") => (
      <ComposerPill key="read" icon={icon} label={label} onPress={() => openPopover(panels.job)} />
    );
    if (prompt.trim() === "") return job?.phase === "ready" ? read("Last rewrite") : null;

    const start = (actionId: string, again: boolean) => {
      rewrites.start(seat, actionId, again);
      habits.chose(actionId);
    };
    const pressRewrite = () => {
      if (offered.status === "unknown") return Promise.reject(new Error(offered.reason));
      const [only, ...others] = offered.actions;
      if (only !== undefined && others.length === 0) start(only.id, false);
      else openPopover(panels.chooser);
    };
    const rewrite =
      offered.status === "ready" && enabledActions(client).length === 0 ? null : (
        <ComposerPill key="state" icon={PLUGIN_ICON} label="Rewrite" onPress={pressRewrite} />
      );

    if (job === null) return rewrite;
    if (job.phase === "running" && wait !== null) {
      return (
        <>
          <ComposerPill key="state" icon={icons.Busy} label={waitLabel(wait)} onPress={() => openPopover(panels.job)} />
          {wait.calm ? null : <ComposerPill key="stop" icon="Square" label="Stop" onPress={stop} />}
        </>
      );
    }
    if (job.phase === "stopping") {
      return <ComposerPill key="state" icon={icons.Busy} label="Stopping" onPress={() => openPopover(panels.job)} />;
    }
    if (job.phase === "failed") {
      return (
        <>
          <ComposerPill
            key="state"
            icon={icons.Warning}
            label={job.error.code === "timeout" ? "Took too long" : "Couldn't rewrite"}
            title={job.error.message}
            onPress={() => openPopover(panels.job)}
          />
          <ComposerPill key="retry" icon="RotateCw" label="Try again" onPress={() => start(job.actionId, job.again)} />
        </>
      );
    }
    if (job.phase !== "ready") return null;
    if (job.placed === "rewrite") {
      return (
        <>
          <ComposerPill key="state" icon="Undo2" label="Undo" onPress={() => rewrites.put(agentId, "original")} />
          {read("Read")}
        </>
      );
    }
    if (job.placed === "original") {
      return (
        <>
          {rewrite}
          <ComposerPill key="redo" icon="Redo2" label="Redo" onPress={() => rewrites.put(agentId, "rewrite")} />
        </>
      );
    }
    if (job.why === "cleared") {
      return (
        <>
          {rewrite}
          {read("Last rewrite")}
        </>
      );
    }
    return <ComposerPill key="state" icon={icons.Dot} label="Rewrite ready" onPress={() => openPopover(panels.job)} />;
  };
}
