import { useEffect, useMemo, useRef, useState } from "react";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsSection,
  SettingsSelect,
} from "@getpaseo/plugin/client/ui";
import { isApiProtocolId, protocolNeedsAccountId, type ApiEndpoint, type ApiProtocolId } from "../../../shared/api-protocol.js";
import type { ApiTestOutput } from "../../../shared/rpc.js";
import {
  ENDPOINT_PRESETS,
  KEY_SOURCE_OPTIONS,
  MODEL_PLACEHOLDER,
  PROTOCOL_OPTIONS,
  endpointFromPreset,
  isUsableSecretsDir,
  validateEndpoint,
} from "../api-endpoints.js";
import type { PartDraft } from "../draft.js";
import { MODEL_FILTER_THRESHOLD, describeFilter, filterModels } from "../model-filter.js";
import type { SaveBarAt } from "../ui/save-bar.js";
import { StoredKeyRows, type StoredKeyRowsProps } from "./stored-key-rows.js";

export interface ApiEndpointSectionProps {
  draft: PartDraft;
  bar: SaveBarAt;
  /** Runs the real key lookup and model list against one endpoint. */
  test(endpoint: ApiEndpoint, secretsDir: string | null): Promise<ApiTestOutput>;
  keyStatus: StoredKeyRowsProps["status"];
  writeKey: StoredKeyRowsProps["write"];
  keyWrites: number;
}

type TestState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "ok"; models: number }
  | { kind: "error"; message: string };

const NONE = "";
/** The value of the "add an endpoint that is not a preset" option. */
const CUSTOM = "__custom__";
const PRESET_IDS: ReadonlySet<string> = new Set(ENDPOINT_PRESETS.map((preset) => preset.id));

/** A free id for a custom endpoint, so two of them cannot collide. */
function nextCustomId(endpoints: readonly ApiEndpoint[]): string {
  for (let n = 1; ; n += 1) {
    const id = `custom-${n}`;
    if (!endpoints.some((endpoint) => endpoint.id === id)) return id;
  }
}

function withEndpoint(
  endpoints: readonly ApiEndpoint[],
  id: string,
  changes: Partial<ApiEndpoint>,
): ApiEndpoint[] {
  return endpoints.map((endpoint) => (endpoint.id === id ? { ...endpoint, ...changes } : endpoint));
}

/** Where a typed secret goes and which vendor receives it; a change of either drops the typed value. */
function secretDestination(endpoint: ApiEndpoint, name: string, secretsDir: string | null): string {
  return JSON.stringify([endpoint.id, endpoint.protocol, endpoint.baseUrl, name, secretsDir]);
}

/** Pick endpoint → fill details → Test → pick model. One picker for presets and custom entries. */
export function ApiEndpointSection({ draft, bar, test, keyStatus, writeKey, keyWrites }: ApiEndpointSectionProps) {
  const { values, saving, epoch, patch } = draft;
  /** An endpoint removed but still drawn, so that Save stays where Remove was pressed. */
  const [removed, setRemoved] = useState<ApiEndpoint | null>(null);
  const [tests, setTests] = useState<Readonly<Record<string, TestState>>>({});
  const [modelQuery, setModelQuery] = useState("");
  const live = useRef({ values, active: true });
  live.current.values = values;
  useEffect(() => { live.current.active = true; return () => { live.current.active = false; }; }, []);

  const selected = values.apiEndpoints.find((endpoint) => endpoint.id === values.apiEndpointId) ?? removed;
  const gone = selected !== null && selected === removed;
  const disabled = saving || gone;
  const selectedIsPreset = selected !== null && PRESET_IDS.has(selected.id);
  const testState: TestState = selected === null ? { kind: "idle" } : (tests[selected.id] ?? { kind: "idle" });
  const problem = selected === null ? null : validateEndpoint(selected, values.apiEndpoints, selected.id);

  // Presets and saved custom endpoints together, A–Z; "Custom endpoint…" always last.
  const endpointOptions = useMemo(() => {
    const protocolLabel = (id: ApiProtocolId) => PROTOCOL_OPTIONS.find((option) => option.value === id)?.label ?? id;
    const entries = [
      ...ENDPOINT_PRESETS.map((preset) => ({ label: `${preset.label} — ${preset.note}`, value: preset.id })),
      ...values.apiEndpoints
        .filter((endpoint) => !PRESET_IDS.has(endpoint.id))
        .map((endpoint) => ({ label: `${endpoint.label} — ${protocolLabel(endpoint.protocol)}`, value: endpoint.id })),
    ].sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: "base" }));
    return [{ label: "Choose an endpoint…", value: NONE }, ...entries, { label: "Custom endpoint…", value: CUSTOM }];
  }, [values.apiEndpoints]);

  const modelOptions = useMemo(() => {
    const declared = (selected?.models ?? []).map((model) => ({ label: model, value: model }));
    // Keep the saved model selectable even if the endpoint no longer lists it.
    if (values.apiModel !== null && !declared.some((option) => option.value === values.apiModel)) {
      return [{ label: values.apiModel, value: values.apiModel }, ...declared];
    }
    return declared;
  }, [selected, values.apiModel]);

  /** Choosing an endpoint selects one that exists or adds it from its preset. */
  const choose = (choice: string) => {
    setModelQuery("");
    setRemoved(null);
    patch("endpoint", (current) => {
      if (choice === NONE) return { apiEndpointId: null, apiModel: null };
      if (current.apiEndpoints.some((endpoint) => endpoint.id === choice)) {
        return {
          apiEndpointId: choice,
          // The model belongs to one endpoint, so switching endpoint drops it.
          apiModel: choice === current.apiEndpointId ? current.apiModel : null,
        };
      }
      if (choice === CUSTOM) {
        const id = nextCustomId(current.apiEndpoints);
        return {
          apiEndpoints: [
            ...current.apiEndpoints,
            {
              id,
              label: "Custom endpoint",
              protocol: "openai" as ApiProtocolId,
              baseUrl: "https://",
              keySource: "env" as const,
              apiKeyEnv: "",
              accountIdVar: "",
              models: [],
            },
          ],
          apiEndpointId: id,
          apiModel: null,
        };
      }
      const preset = ENDPOINT_PRESETS.find((candidate) => candidate.id === choice);
      if (preset === undefined) return {};
      return {
        apiEndpoints: [...current.apiEndpoints, endpointFromPreset(preset)],
        apiEndpointId: preset.id,
        apiModel: null,
      };
    });
  };

  const edit = (row: string, changes: Partial<ApiEndpoint>) => {
    if (selected === null) return;
    const id = selected.id;
    setTests((previous) => ({ ...previous, [id]: { kind: "idle" } }));
    patch(row, (current) => ({ apiEndpoints: withEndpoint(current.apiEndpoints, id, changes) }));
  };

  const remove = () => {
    if (selected === null) return;
    const id = selected.id;
    // A later custom endpoint can reuse this id.
    setTests((previous) => ({ ...previous, [id]: { kind: "idle" } }));
    setRemoved(selected);
    patch("remove", (current) => ({
      apiEndpoints: current.apiEndpoints.filter((endpoint) => endpoint.id !== id),
      apiEndpointId: null,
      apiModel: null,
      apiEndpointByProvider: Object.fromEntries(
        Object.entries(current.apiEndpointByProvider).filter(([, target]) => target !== id),
      ),
    }));
  };

  const runTest = async (endpoint: ApiEndpoint) => {
    const fingerprint = JSON.stringify([endpoint, values.secretsDir]);
    const current = () => live.current.active && JSON.stringify([live.current.values.apiEndpoints.find((entry) => entry.id === endpoint.id), live.current.values.secretsDir]) === fingerprint;
    setTests((previous) => ({ ...previous, [endpoint.id]: { kind: "running" } }));
    try {
      const output = await test(endpoint, values.secretsDir);
      if (!current()) return;
      if (output.status === "ok") {
        setTests((previous) => ({ ...previous, [endpoint.id]: { kind: "ok", models: output.models.length } }));
        // Test fills the model list; an empty answer leaves it alone.
        if (output.models.length > 0) {
          const models = [...output.models];
          patch("test", (current) => ({ apiEndpoints: withEndpoint(current.apiEndpoints, endpoint.id, { models }) }));
        }
      } else {
        setTests((previous) => ({
          ...previous,
          [endpoint.id]: { kind: "error", message: output.error.message },
        }));
      }
    } catch (thrown) {
      if (!current()) return;
      setTests((previous) => ({
        ...previous,
        [endpoint.id]: { kind: "error", message: thrown instanceof Error ? thrown.message : String(thrown) },
      }));
    }
  };

  const testHint =
    testState.kind === "ok"
      ? testState.models === 0
        ? "Model-list request succeeded with an empty list. Generation has not been tested."
        : `Model list received: ${testState.models}. Generation has not been tested.`
      : "Asks the endpoint which models it offers, with the same key lookup a rewrite uses.";
  const keyFound =
    selected === null || testState.kind !== "ok"
      ? ""
      : selected.keySource === "none"
        ? " No key was sent."
        : selected.keySource === "env"
          ? ` Key read from the environment variable ${selected.apiKeyEnv.trim()}.`
          : ` Key read from secrets.json (${selected.apiKeyEnv.trim()}).`;
  const secretsDirError =
    values.secretsDir !== null && !isUsableSecretsDir(values.secretsDir)
      ? "Must be an absolute path or start with ~/."
      : null;

  return (
    <SettingsSection
      title="API endpoint"
      info="The key itself is never stored here, because this document reaches your browser. Choose where the daemon reads it — an environment variable or secrets.json — and store only its name. See README, “API keys”."
    >
      <SettingsCard>
        <SettingsSelect
          label="Endpoint"
          hint={selected === null ? "Choosing a preset adds it once you save." : undefined}
          error={selected === null || gone ? "API rewrites will not run until an endpoint is chosen." : null}
          value={values.apiEndpointId ?? NONE}
          options={endpointOptions}
          disabled={saving}
          onValueChange={choose}
        />
        {bar("endpoint")}

        {selected === null ? null : (
          <>
            {selectedIsPreset ? null : (
              <>
                <SettingsInput
                  key={`${epoch}-${selected.id}-label`}
                  label="Name"
                  initialValue={selected.label}
                  placeholder="My endpoint"
                  disabled={disabled}
                  onChangeText={(label) => edit("label", { label })}
                />
                {bar("label")}
                <SettingsSelect
                  key={`${selected.id}-protocol`}
                  label="Protocol"
                  hint="Which wire shape the endpoint speaks."
                  value={selected.protocol}
                  options={PROTOCOL_OPTIONS}
                  disabled={disabled}
                  onValueChange={(protocol) =>
                    edit("protocol", { protocol: isApiProtocolId(protocol) ? protocol : "openai" })
                  }
                />
                {bar("protocol")}
              </>
            )}
            <SettingsInput
              key={`${epoch}-${selected.id}-baseUrl`}
              label="Base URL"
              error={problem !== null && problem.includes("base URL") ? problem : null}
              initialValue={selected.baseUrl}
              placeholder="https://api.openai.com/v1"
              disabled={disabled}
              onChangeText={(baseUrl) => edit("baseUrl", { baseUrl })}
            />
            {bar("baseUrl")}
            <SettingsSelect
              key={`${selected.id}-keySource`}
              label="Key source"
              hint={
                selected.keySource === "env"
                  ? "An environment variable of the Paseo daemon. Paseo reads your shell variables once, when it starts: after adding one, quit and reopen Paseo."
                  : selected.keySource === "secrets_file"
                    ? "An entry in secrets.json on the daemon's machine. Works however Paseo was started."
                    : "Send no key. For a local server such as LM Studio, vLLM or llama.cpp."
              }
              value={selected.keySource}
              options={KEY_SOURCE_OPTIONS}
              disabled={disabled}
              onValueChange={(keySource) =>
                edit("keySource", { keySource: keySource === "secrets_file" || keySource === "none" ? keySource : "env" })
              }
            />
            {bar("keySource")}
            {protocolNeedsAccountId(selected.protocol) ? (
              <SettingsInput
                key={`${epoch}-${selected.id}-account`}
                label="Account ID"
                hint={
                  selected.keySource === "secrets_file"
                    ? "Name of the entry under apiKeys in secrets.json holding the account ID, not the ID."
                    : "Name of the environment variable holding the account ID, not the ID."
                }
                error={selected.accountIdVar.trim() === "" ? "Enter the account ID variable." : null}
                initialValue={selected.accountIdVar}
                placeholder="CLOUDFLARE_ACCOUNT_ID"
                disabled={disabled}
                onChangeText={(accountIdVar) => edit("accountIdVar", { accountIdVar })}
              />
            ) : null}
            {bar("accountIdVar")}
            {selected.keySource === "none" ? null : (
              <SettingsInput
                key={`${epoch}-${selected.id}-key`}
                label="Key variable"
                hint={
                  selected.keySource === "env"
                    ? "Name of the environment variable, not the key."
                    : "Name of the entry under apiKeys in secrets.json, not the key."
                }
                error={selected.apiKeyEnv.trim() === "" ? "Enter the key variable." : null}
                initialValue={selected.apiKeyEnv}
                placeholder="GEMINI_API_KEY"
                disabled={disabled}
                onChangeText={(apiKeyEnv) => edit("apiKeyEnv", { apiKeyEnv })}
              />
            )}
            {bar("apiKeyEnv")}
            {selected.keySource === "secrets_file" ? (
              <SettingsInput
                key={`${epoch}-secretsDir`}
                label="Secrets directory"
                hint="Folder holding secrets.json, shared by every endpoint that uses it. Empty means <PASEO_HOME>/plugin-settings/prompt-kit."
                error={secretsDirError}
                initialValue={values.secretsDir ?? ""}
                placeholder="~/.paseo/plugin-settings/prompt-kit"
                disabled={disabled}
                onChangeText={(text) => {
                  setTests({});
                  patch("secretsDir", { secretsDir: text.trim() === "" ? null : text.trim() });
                }}
              />
            ) : null}
            {bar("secretsDir")}
            {selected.keySource === "secrets_file" && secretsDirError === null ? (
              <>
                {protocolNeedsAccountId(selected.protocol) ? (
                  <StoredKeyRows
                    key={`account-${secretDestination(selected, selected.accountIdVar, values.secretsDir)}`}
                    subject="Account ID"
                    name={selected.accountIdVar}
                    secretsDir={values.secretsDir}
                    writes={keyWrites}
                    disabled={disabled}
                    status={keyStatus}
                    write={writeKey}
                  />
                ) : null}
                <StoredKeyRows
                  key={`key-${secretDestination(selected, selected.apiKeyEnv, values.secretsDir)}`}
                  subject="API key"
                  name={selected.apiKeyEnv}
                  secretsDir={values.secretsDir}
                  writes={keyWrites}
                  disabled={disabled}
                  status={keyStatus}
                  write={writeKey}
                />
              </>
            ) : null}
            <SettingsAction
              label="Connection"
              hint={`${testHint}${keyFound}`}
              error={testState.kind === "error" ? testState.message : null}
              actionLabel={testState.kind === "running" ? "Testing…" : "Test"}
              disabled={disabled || problem !== null || testState.kind === "running"}
              onPress={() => void runTest(selected)}
            />
            {bar("test")}

            {modelOptions.length > MODEL_FILTER_THRESHOLD ? (
              <SettingsInput
                key={`filter-${selected.id}`}
                label="Filter models"
                hint={describeFilter(modelOptions.length, filterModels(modelOptions, modelQuery).length, modelQuery)}
                initialValue=""
                placeholder="flash, llama, @cf/meta…"
                disabled={disabled}
                onChangeText={setModelQuery}
              />
            ) : null}
            {selected.models.length > 0 ? (
              <SettingsSelect
                label="Model"
                hint="Which model the rewrite asks this endpoint for. A provider mapped under Advanced sends its own model instead."
                error={values.apiModel === null ? "Choose a model." : null}
                value={values.apiModel ?? NONE}
                options={[{ label: "Select a model", value: NONE }, ...filterModels(modelOptions, modelQuery, values.apiModel)]}
                disabled={disabled}
                onValueChange={(apiModel) => patch("model", { apiModel: apiModel === NONE ? null : apiModel })}
              />
            ) : (
              <SettingsInput
                key={`${epoch}-${selected.id}-apiModel`}
                label="Model"
                hint="This endpoint has not listed its models. Press Test to fill the list, or type the id."
                error={values.apiModel === null ? "Choose a model." : null}
                initialValue={values.apiModel ?? ""}
                placeholder={MODEL_PLACEHOLDER[selected.protocol]}
                disabled={disabled}
                onChangeText={(model) => patch("model", { apiModel: model.trim() === "" ? null : model.trim() })}
              />
            )}
            {bar("model")}

            <SettingsAction
              label="Remove endpoint"
              hint={gone && draft.dirty ? "It is removed once you save." : "Drops it from this document. A preset can be added again from the list."}
              actionLabel={gone ? "Removed" : "Remove"}
              disabled={disabled}
              onPress={remove}
            />
            {bar("remove")}
          </>
        )}
      </SettingsCard>
    </SettingsSection>
  );
}
