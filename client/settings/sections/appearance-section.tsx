import { SettingsCard, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import type { PromptKitSettings } from "../../../shared/settings.js";
import type { SettingsPatch } from "../draft.js";

/** How PromptKit looks beside a Composer. */
export function AppearanceSection({
  values,
  disabled,
  patch,
}: {
  values: PromptKitSettings;
  disabled: boolean;
  patch(update: SettingsPatch): void;
}) {
  return (
    <SettingsSection title="Appearance">
      <SettingsCard>
        <SettingsSwitch
          label="Highlight a running rewrite"
          hint="The button turns green and a soft light passes over it until the rewrite ends. Off, it stays grey and shows a small spinner."
          value={values.runningEffect}
          disabled={disabled}
          onValueChange={(runningEffect) => patch({ runningEffect })}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
