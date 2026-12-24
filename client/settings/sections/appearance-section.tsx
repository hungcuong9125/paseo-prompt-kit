import { SettingsCard, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import type { SettingsDocument } from "../document.js";

/** How PromptKit looks beside a Composer. */
export function AppearanceSection({ document }: { document: SettingsDocument }) {
  return (
    <SettingsSection title="Appearance">
      <SettingsCard>
        <SettingsSwitch
          label="Highlight a running rewrite"
          {...document.row("runningEffect", "The button turns green and a soft light passes over it until the rewrite ends. Off, it stays grey and shows a small spinner.")}
          value={document.shown.runningEffect}
          onValueChange={(runningEffect) => document.choose("runningEffect", () => ({ runningEffect }))}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
