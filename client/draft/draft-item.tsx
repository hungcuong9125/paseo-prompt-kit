import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useComposer, type PluginComposer, type PluginComposerItemProps } from "@getpaseo/plugin/client";
import { Action, Modal, useToast } from "@getpaseo/plugin/client/ui";
import { PLUGIN_ICON } from "../icon.js";
import { Panel } from "../panel/panel.js";
import { enabledActions, type PromptKitClient } from "../prompt-kit-client.js";
import { asItStands, type Job } from "../rewrite/job.js";
import { useMemory } from "../rewrite/memory.js";
import type { Seat } from "../rewrite/rewrites.js";
import { seconds, useWait, type Wait } from "../rewrite/timing.js";
import { useClearedJob } from "../rewrite/use-cleared-job.js";
import { useEndingToast } from "../rewrite/use-ending-toast.js";
import { stateIcons } from "../state-icons.js";
import { movedOn, type DraftContext } from "./draft-seats.js";
import { DraftRow } from "./draft-row.js";

interface Door {
  readonly title: string;
  readonly detail: string;
  readonly icon: "idle" | "busy" | "warning" | "ready";
  readonly opens: boolean;
}

/** What the entry says, which is all a person without pills sees of their rewrite. */
function doorOf(job: Job | null, wait: Wait | null, prompt: string, blocked: string | null, several: boolean): Door {
  if (job?.phase === "running" && wait !== null) {
    const title = wait.calm ? "Rewriting" : `Rewriting ${seconds(wait.waitedMs)} s`;
    return { title, detail: "Tap to watch or stop", icon: "busy", opens: true };
  }
  if (job?.phase === "stopping") return { title: "Stopping", detail: "Waiting for Paseo", icon: "busy", opens: true };
  if (job?.phase === "failed") {
    const title = job.error.code === "timeout" ? "Took too long" : "Couldn't rewrite";
    return { title, detail: "Tap to try again", icon: "warning", opens: true };
  }
  const blank = prompt.trim() === "";
  if (job?.phase === "ready") {
    if (job.placed === "rewrite") {
      return { title: "Undo or read the rewrite", detail: "Both versions are kept", icon: "idle", opens: true };
    }
    if (job.placed === "original") {
      return { title: "Your original is back", detail: "Both versions are kept", icon: "idle", opens: true };
    }
    if (job.why !== "cleared") return { title: "Rewrite ready", detail: "Tap to read it", icon: "ready", opens: true };
    if (blank) return { title: "Last rewrite", detail: "Tap to read it", icon: "idle", opens: true };
  }
  const title = "Rewrite prompt";
  if (blocked !== null) return { title, detail: blocked, icon: "idle", opens: false };
  if (blank) return { title, detail: "Write your prompt first", icon: "idle", opens: false };
  return {
    title,
    detail: several ? "Choose how, then read it here" : "Make it clear before you send it",
    icon: "idle",
    opens: true,
  };
}

function modelOf({ agent }: PluginComposer): Seat["draftModel"] {
  return agent.provider === null
    ? undefined
    : { provider: agent.provider, model: agent.model, thinkingOptionId: agent.thinking };
}

/** This Composer's seat. Looking one up by text takes nothing: it is held only once the person presses. */
function useDraftSeat({ rewrites, memory, seats }: PromptKitClient, context: DraftContext, composer: PluginComposer): string {
  const { prompt } = composer;
  const held = seats.heldBy(composer);
  const [unused] = useState(() => seats.next(context));
  useSyncExternalStore(memory.subscribe, memory.loaded);

  useClearedJob(rewrites, held, prompt);
  const before = useRef(held);
  useEffect(() => {
    if (before.current !== null && held === null) rewrites.cleared(before.current);
    before.current = held;
    if (held !== null && movedOn(rewrites.get(held), prompt)) rewrites.cleared(held);
  }, [held]);
  return held ?? seats.find(context, prompt) ?? unused;
}

/** Says that a rewrite ended after its Composer went away, where no pill can. */
function useEndingElsewhere({ rewrites, onScreen }: PromptKitClient, seatId: string): void {
  const toast = useToast();
  useLayoutEffect(() => {
    const leave = onScreen.enter(seatId);
    return () => {
      leave();
      if (rewrites.get(seatId)?.phase !== "running") return;
      const forget = rewrites.subscribe(() => {
        const job = rewrites.get(seatId);
        if (job?.phase === "running" && !onScreen.has(seatId)) return;
        forget();
        if (onScreen.has(seatId)) return;
        if (job?.phase === "ready") toast.show("Rewrite ready. It waits where you started it.", { durationMs: 5_000 });
        if (job?.phase === "failed") toast.error("The rewrite didn't work. Your text is unchanged.");
      });
    };
  }, [seatId]);
}

/** The entry for a prompt that has no agent yet, among the Composer's own controls. */
export function createDraftItem(client: PromptKitClient) {
  const { rewrites, choices, habits, memory, seats } = client;

  function DraftItem({ theme, layout, host, context }: PluginComposerItemProps & { context: DraftContext }) {
    const composer = useComposer();
    const { prompt } = composer;
    const seatId = useDraftSeat(client, context, composer);
    const seat: Seat = { id: seatId, agentId: null, workspaceId: null, draftModel: modelOf(composer) };
    const kept = useSyncExternalStore(rewrites.subscribe, () => rewrites.get(seatId));
    const job = asItStands(kept, prompt);
    const offered = useSyncExternalStore(choices.subscribe, choices.get);
    const wait = useWait(job?.phase === "running" ? job : null, habits.usualMs());
    const toast = useToast();
    const { accent, statusWarning } = theme.colors;
    const icons = useMemo(() => stateIcons({ accent, warning: statusWarning }), [accent, statusWarning]);
    const [open, setOpen] = useState<"chooser" | "job" | null>(null);
    useMemory(memory, host.id);

    // A hidden desktop tab keeps its effects but not its layout effects, and its input would miss the text.
    useLayoutEffect(() => rewrites.attach(seatId, composer), [seatId, composer]);
    useEndingToast(client, seatId, kept);
    useEndingElsewhere(client, seatId);

    const actions = enabledActions(client);
    if (offered.status === "ready" && actions.length === 0 && job === null) return null;
    const needsModel = offered.status === "ready" && offered.needsModel && composer.agent.model === null;
    const door = doorOf(job, wait, prompt, needsModel ? "Choose a model above first" : null, actions.length > 1);

    const press = async () => {
      if (offered.status === "unknown" && job === null) throw new Error(offered.reason);
      await seats.hold(composer, seatId);
      if (job?.phase === "ready" && job.why === "away" && job.original === prompt) rewrites.put(seatId, "rewrite");
      const fresh = job === null || (job.phase === "ready" && job.why === "cleared" && prompt.trim() !== "");
      if (!fresh) return setOpen("job");
      const only = actions.length === 1 ? actions[0] : undefined;
      if (only === undefined) return setOpen("chooser");
      rewrites.start(seat, only.id, false);
      habits.chose(only.id);
      if (layout.compact) setOpen("job");
    };
    const icon = { idle: PLUGIN_ICON, busy: icons.Busy, warning: icons.Warning, ready: icons.Dot }[door.icon];
    const close = () => setOpen(null);

    return (
      <>
        {layout.compact ? (
          <DraftRow
            theme={theme}
            icon={icon}
            title={door.title}
            detail={door.detail}
            disabled={!door.opens}
            onPress={() => void press().catch((error: Error) => toast.error(error.message))}
          />
        ) : (
          <Action
            title={door.opens ? door.title : `${door.title}: ${door.detail}`}
            icon={icon}
            disabled={!door.opens}
            onPress={press}
          />
        )}
        <Modal title="PromptKit" open={open !== null} onOpenChange={(next) => (next ? undefined : close())}>
          <Modal.Content scrollable={false} contentContainerStyle={{ padding: 0, gap: 0 }}>
            {open === null ? null : (
              <Panel
                key={open}
                client={client}
                theme={theme}
                seat={seat}
                prompt={prompt}
                opensOn={open}
                carriesWait
                close={close}
                edit={() => {
                  close();
                  composer.focus().catch((error: Error) => toast.error(error.message));
                }}
              />
            )}
          </Modal.Content>
        </Modal>
      </>
    );
  }

  return function DraftItemWhereNoAgentIs(props: PluginComposerItemProps) {
    const { context } = useComposer();
    return context === "agent" ? null : <DraftItem key={context} {...props} context={context} />;
  };
}
