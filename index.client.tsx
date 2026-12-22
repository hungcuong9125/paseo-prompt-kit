import type { PluginClientContext } from "@getpaseo/plugin/client";
import { PLUGIN_ICON } from "./client/icon.js";
import { createRewritePills } from "./client/pills/rewrite-pills.js";
import { watchChoices } from "./client/rewrite/choices.js";
import { createRewrites } from "./client/rewrite/rewrites.js";
import { PromptKitSettingsScreen } from "./client/settings/settings-screen.js";

// Declared, not re-exported: the host snapshots the CJS export table eagerly, before a
// module-scope `var` for a re-exported binding would have been assigned.
export default function contribute(client: PluginClientContext): () => void {
  const rewrites = createRewrites(client);
  const choices = watchChoices(client);

  const removePills = client.addComposerPillItem({
    id: "rewrite",
    title: "Rewrite prompt",
    Component: createRewritePills(rewrites, choices),
  });
  const removeSettingsScreen = client.addSettingsScreen({
    id: "prompt-kit",
    title: "Settings",
    icon: PLUGIN_ICON,
    Component: PromptKitSettingsScreen,
  });

  return () => {
    removePills();
    removeSettingsScreen();
    choices.close();
    rewrites.close();
  };
}
