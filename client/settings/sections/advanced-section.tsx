import { useState } from "react";
import { SettingsCard, SettingsInput, SettingsRow, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import { CLI_FAMILY_IDS, isCliFamilyId } from "../../../shared/cli-families.js";
import type { ProviderCatalogOutput } from "../../../shared/rpc.js";
import { TIMEOUT_MS } from "../../../shared/settings.js";
import type { SettingsDocument } from "../document.js";
import type { PartDraft } from "../draft.js";
import { Button } from "../ui/button.js";
import type { SaveBarAt } from "../ui/save-bar.js";
import { MAP_ROW, ProviderMapCard } from "./provider-map-card.js";
import { describeTimeout } from "../validation.js";

type Providers = ProviderCatalogOutput["providers"];

export interface AdvancedSectionProps {
  theme: PluginTheme;
  document: SettingsDocument;
  timeoutDraft: PartDraft;
  timeoutBar: SaveBarAt;
  /** The per-provider maps belong to the rewrite engine: a mapping needs the endpoint it names. */
  engine: PartDraft;
  engineBar: SaveBarAt;
  providers: Providers | null;
}

/** Timeout, debug log, per-provider maps. Collapsed by default. */
export function AdvancedSection({ theme, document, timeoutDraft, timeoutBar, engine, engineBar, providers }: AdvancedSectionProps) {
  const [open, setOpen] = useState(false);
  const { values, saving: disabled, patch } = engine;
  const { timeoutMs } = timeoutDraft.values;
  const { debugLog } = document.shown;
  const timeout = describeTimeout(timeoutMs);

  return (
    <SettingsSection
      title="Advanced"
      info="Timeout, debug log, and per-provider overrides. Most setups never need these."
      trailing={
        <Button
          theme={theme}
          label={open ? "Hide" : "Show"}
          onPress={() => setOpen((current) => !current)}
          testID="prompt-kit-advanced-toggle"
        />
      }
    >
      {open ? (
        <>
          <SettingsCard>
            <SettingsInput
              key={`${timeoutDraft.epoch}-timeout`}
              label="Timeout (ms)"
              hint={timeout.note ?? `How long one rewrite may run. Default ${TIMEOUT_MS.default.toLocaleString()} ms.`}
              error={timeout.error}
              initialValue={String(timeoutMs)}
              placeholder={String(TIMEOUT_MS.default)}
              disabled={timeoutDraft.saving}
              onChangeText={(text) => {
                const parsed = Number(text.trim());
                timeoutDraft.patch("timeout", { timeoutMs: Number.isFinite(parsed) ? parsed : Number.NaN });
              }}
            />
            {timeoutBar("timeout")}
            <SettingsSwitch
              label="Debug log"
              {...document.row(
                "debugLog",
                "Writes each rewrite's target, exit code or HTTP status, timing, text lengths and failure reason to `paseo plugin logs prompt-kit`. Your draft and the model's answer are never written; ids, model names and the endpoint host are.",
              )}
              value={debugLog}
              onValueChange={(next) => document.choose("debugLog", () => ({ debugLog: next }))}
            />
          </SettingsCard>

          {values.transport === "cli" ? (
            <ProviderMapCard
              title="CLI per provider"
              hint="Paseo names most providers after their CLI, so the family is read from the id and no entry is needed. Map only a provider whose id does not say which CLI runs it; an unresolved provider is refused, never guessed."
              providers={providers}
              map={values.providerCli}
              targets={CLI_FAMILY_IDS.map((family) => ({ label: family, value: family }))}
              emptyTargetsLabel="No CLI family is available."
              errorFor={(providerId, family) =>
                isCliFamilyId(family) ? null : `"${family}" is not a supported CLI.`
              }
              disabled={disabled}
              bar={engineBar}
              onSet={(row, providerId, family) =>
                patch(row, (current) => ({
                  providerCli: isCliFamilyId(family)
                    ? { ...current.providerCli, [providerId]: family }
                    : current.providerCli,
                }))
              }
              onRemove={(row, providerId) =>
                patch(row, (current) => {
                  const next = { ...current.providerCli };
                  delete next[providerId];
                  return { providerCli: next };
                })
              }
            />
          ) : (
            <ProviderMapCard
              title="Endpoint per provider"
              hint="When you press the pill in an agent of a mapped provider, that agent's own model is sent to the endpoint over HTTP instead of through its CLI. A mapped provider ignores the Model chosen under API endpoint."
              providers={providers}
              map={values.apiEndpointByProvider}
              targets={values.apiEndpoints.map((endpoint) => ({ label: endpoint.label, value: endpoint.id }))}
              emptyTargetsLabel="Add an endpoint above first."
              disabled={disabled}
              bar={engineBar}
              onSet={(row, providerId, endpointId) =>
                patch(row, (current) => ({
                  apiEndpointByProvider: { ...current.apiEndpointByProvider, [providerId]: endpointId },
                }))
              }
              onRemove={(row, providerId) =>
                patch(row, (current) => {
                  const next = { ...current.apiEndpointByProvider };
                  delete next[providerId];
                  return { apiEndpointByProvider: next };
                })
              }
            />
          )}
        </>
      ) : (
        <SettingsCard>
          <SettingsRow
            label={`Timeout ${timeoutMs.toLocaleString()} ms${debugLog ? " · Debug log on" : ""} · ${
              values.transport === "cli"
                ? `${Object.keys(values.providerCli).length} CLI override${Object.keys(values.providerCli).length === 1 ? "" : "s"}`
                : `${Object.keys(values.apiEndpointByProvider).length} mapped provider${Object.keys(values.apiEndpointByProvider).length === 1 ? "" : "s"}`
            }`}
            hint="Press Show to change these."
            error={timeout.error}
          />
          {timeoutBar("timeout")}
          {engine.row?.startsWith(MAP_ROW) ? engineBar(engine.row) : null}
        </SettingsCard>
      )}
    </SettingsSection>
  );
}
