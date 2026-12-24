import type { PluginTheme } from "@getpaseo/plugin";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { enabledActions, type PromptKitClient } from "../prompt-kit-client.js";
import { asItStands } from "../rewrite/job.js";
import type { Seat } from "../rewrite/rewrites.js";
import { useStop } from "../rewrite/use-stop.js";
import { useRunningLook } from "../running/running-look.js";
import { Chooser } from "./chooser.js";
import { Failure } from "./failure.js";
import { Button, EDGE, Heading, Note, WithFooter } from "./parts.js";
import { Reader } from "./reader.js";
import { Waiting } from "./waiting.js";

export interface PanelProps {
  readonly client: PromptKitClient;
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly seat: Seat;
  /** The Composer now, null when it can't be reached. */
  readonly prompt: string | null;
  readonly opensOn: "chooser" | "job";
  /** Whether the wait goes on in here because nothing beside this Composer can show it. */
  readonly carriesWait: boolean;
  close(): void;
  /** Closes everything over the Composer and puts the cursor in it. */
  edit(): void;
}

/** Everything about one seat's rewrite that needs more room than a pill. */
export function Panel({ client, theme, compact, seat, prompt, opensOn, carriesWait, close, edit }: PanelProps) {
  const { rewrites, choices, habits, watched } = client;
  const job = asItStands(useSyncExternalStore(rewrites.subscribe, () => rewrites.get(seat.id)), prompt);
  useSyncExternalStore(choices.subscribe, choices.get);
  const [choosing, choose] = useState(opensOn === "chooser");
  const toast = useToast();
  const stop = useStop(client, seat.id);
  const look = useRunningLook(client, theme);
  const actions = enabledActions(client);

  useLayoutEffect(() => watched.enter(seat.id), [watched, seat.id]);
  const nothingLeft = job === null && !choosing;
  useEffect(() => {
    if (nothingLeft) close();
  }, [nothingLeft]);

  function attempt(run: () => void): void {
    try {
      run();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
  }
  const start = (actionId: string) =>
    attempt(() => {
      rewrites.start(seat, actionId);
      habits.chose(actionId);
      if (carriesWait) choose(false);
      else close();
    });
  const pick = () => {
    const only = actions.length === 1 ? actions[0] : undefined;
    if (only === undefined) choose(true);
    else start(only.id);
  };

  if (choosing) {
    return (
      <Chooser
        theme={theme}
        actions={actions}
        lastActionId={habits.get().lastActionId}
        onChoose={start}
      />
    );
  }
  switch (job?.phase) {
    case undefined:
      return null;
    case "running":
      return (
        <Waiting
          theme={theme}
          look={look}
          compact={compact}
          job={job}
          actionTitle={actions.find(({ id }) => id === job.actionId)?.title ?? ""}
          usualMs={habits.usualMs()}
          onStop={() => {
            stop();
            close();
          }}
          onCarryOn={carriesWait ? null : close}
        />
      );
    case "stopping":
      return (
        <WithFooter footer={<Button theme={theme} compact={compact} label="Close" onPress={close} />}>
          <View style={{ paddingHorizontal: EDGE, paddingVertical: 12 }}>
            <Heading theme={theme}>Stopping</Heading>
          </View>
          <Note theme={theme}>Paseo hasn't confirmed the stop yet. Your text won't be touched.</Note>
        </WithFooter>
      );
    case "failed":
      return (
        <Failure
          theme={theme}
          compact={compact}
          job={job}
          onOther={actions.length > 1 ? () => choose(true) : null}
          onLeave={() => {
            rewrites.dismiss(seat.id);
            close();
          }}
          onRetry={() => start(job.actionId)}
        />
      );
    case "ready":
      return (
        <Reader
          theme={theme}
          compact={compact}
          job={job}
          prompt={prompt}
          onAgain={actions.length === 0 ? null : pick}
          onPut={(version) =>
            attempt(() => {
              rewrites.put(seat.id, version);
              if (carriesWait) edit();
              else close();
            })
          }
          onEdit={carriesWait && compact ? edit : null}
          onDelete={() => {
            rewrites.remove(seat.id);
            toast.show("Rewrite deleted. Your Composer is unchanged.");
            close();
          }}
        />
      );
  }
}
