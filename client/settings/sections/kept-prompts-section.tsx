import { useSettings } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsSection } from "@getpaseo/plugin/client/ui";
import { KEEP_DAYS, deviceMemory, useMemory, type Memory } from "../../rewrite/memory.js";
import { MAX_SEATS } from "../../rewrite/rewrites.js";

/** The prompts kept on this device, and the way to remove them. */
export function KeptPromptsSection({ memory, hostId }: { memory: Memory; hostId: string }) {
  useMemory(memory, hostId);
  const device = useSettings(deviceMemory);
  const kept = device.status === "ready" ? device.values.seats.length : null;
  return (
    <SettingsSection title="On this device">
      <SettingsCard>
        <SettingsAction
          label={kept === null ? "Kept prompts" : `Kept prompts: ${kept}`}
          hint={`The last ${MAX_SEATS} prompts with their rewrites, for ${KEEP_DAYS} days, so Undo and Last rewrite still work after Paseo was closed. Clearing changes no text in a Composer.`}
          actionLabel="Clear"
          disabled={kept === 0}
          onPress={() => memory.forget()}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
