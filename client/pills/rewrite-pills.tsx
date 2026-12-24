import { useEffect, useMemo, useSyncExternalStore, type ComponentType } from "react";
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
import { asItStands, changedSince, stillFits } from "../rewrite/job.js";
import type { Seat } from "../rewrite/rewrites.js";
import { seconds, useWait, type Wait } from "../rewrite/timing.js";
import { useClearedJob } from "../rewrite/use-cleared-job.js";
import { useOnScreen } from "../rewrite/use-on-screen.js";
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
    function RewritePanel({ theme, layout, close }: PluginComposerPillPopoverProps) {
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
          compact={layout.compact}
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
  const { rewrites, choices, habits, memory } = client;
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
    useOnScreen(client, agentId);
    useClearedJob(rewrites, agentId, prompt);
    const lands = stillFits(job, prompt);
    useEffect(() => {
      if (lands) rewrites.put(agentId, "rewrite");
    }, [agentId, lands]);

    if (prompt === null) return null;
    const read = (label: string, icon = "BookOpen") => (
      <ComposerPill key="read" icon={icon} label={label} onPress={() => openPopover(panels.job)} />
    );
    if (prompt.trim() === "" && (job === null || job.phase === "ready")) return job && read("Last rewrite");

    const start = (actionId: string) => {
      rewrites.start(seat, actionId);
      habits.chose(actionId);
    };
    const pressRewrite = () => {
      if (offered.status === "unknown") return Promise.reject(new Error(offered.reason));
      const [only, ...others] = offered.actions;
      if (only !== undefined && others.length === 0) start(only.id);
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
          <ComposerPill key="retry" icon="RotateCw" label="Try again" onPress={() => start(job.actionId)} />
        </>
      );
    }
    if (job.phase !== "ready") return null;
    if (job.placed === "rewrite") {
      return (
        <>
          {changedSince(job, prompt) ? rewrite : null}
          <ComposerPill key="undo" icon="Undo2" label="Undo" onPress={() => rewrites.put(agentId, "original")} />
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
    // The last rewrite belongs to a prompt that was sent; it is offered while the Composer is empty.
    if (job.why === "cleared") return rewrite;
    return <ComposerPill key="state" icon={icons.Dot} label="Rewrite ready" onPress={() => openPopover(panels.job)} />;
  };
}
