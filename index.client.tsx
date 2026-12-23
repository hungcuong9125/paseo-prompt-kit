import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AppState } from "react-native";
import { createDraftItem } from "./client/draft/draft-item.js";
import { createDraftSeats } from "./client/draft/draft-seats.js";
import { createNewWorkspaceTip } from "./client/draft/new-workspace-tip.js";
import { PLUGIN_ICON } from "./client/icon.js";
import { createRewritePills } from "./client/pills/rewrite-pills.js";
import { createPresence } from "./client/presence.js";
import type { PromptKitClient } from "./client/prompt-kit-client.js";
import { watchChoices } from "./client/rewrite/choices.js";
import { createHabits } from "./client/rewrite/habits.js";
import { createMemory } from "./client/rewrite/memory.js";
import { createRewrites } from "./client/rewrite/rewrites.js";
import { createSettingsPage } from "./client/settings/settings-page.js";

// Declared, not re-exported: the host snapshots the CJS export table eagerly, before a
// module-scope `var` for a re-exported binding would have been assigned.
export default function contribute(client: PluginClientContext): () => void {
  const habits = createHabits();
  const rewrites = createRewrites(client, {
    isAway: () => AppState.currentState === "background",
    onRewritten: habits.waited,
  });
  const choices = watchChoices(client);
  const memory = createMemory(rewrites, habits);
  const shared: PromptKitClient = {
    rewrites,
    choices,
    habits,
    memory,
    seats: createDraftSeats(rewrites),
    onScreen: createPresence(),
    watched: createPresence(),
  };

  const removers = [
    client.addComposerPillItem({ id: "rewrite", title: "PromptKit", Component: createRewritePills(shared) }),
    client.addComposerItem({ id: "rewrite", Component: createDraftItem(shared) }),
    client.addNewWorkspaceItem({ id: "tip", Component: createNewWorkspaceTip(shared) }),
    client.addSettingsScreen({
      id: "prompt-kit",
      title: "Settings",
      icon: PLUGIN_ICON,
      Component: createSettingsPage(memory),
    }),
  ];

  return () => {
    for (const remove of removers) remove();
    choices.close();
    memory.close();
    rewrites.close();
  };
}
