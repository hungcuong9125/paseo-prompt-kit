import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useRpc, useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsSection } from "@getpaseo/plugin/client/ui";
import {
  actionsListRpc,
  apiTestRpc,
  providerCatalogRpc,
  secretsStatusRpc,
  secretsWriteRpc,
  type ActionsListOutput,
  type ProviderCatalogOutput,
} from "../../shared/rpc.js";
import type { ActionPack } from "../../shared/action-registry/schema.js";
import { promptKitSettings, type PromptKitSettings } from "../../shared/settings.js";
import { describeEnabledLimit, enabledActions } from "../../shared/action-registry/enabled.js";
import { useSettingsDocument, type SettingsDocument } from "./document.js";
import { DRAFTED, useDraft } from "./draft.js";
import { describeReadiness, readinessTitle } from "./readiness.js";
import { BundledPromptsSection } from "./sections/bundled-prompts-section.js";
import { ActionsSection } from "./sections/actions-section.js";
import { AdvancedSection } from "./sections/advanced-section.js";
import { AppearanceSection } from "./sections/appearance-section.js";
import { CustomActionsSection } from "./sections/custom-actions-section.js";
import { ApiEndpointSection } from "./sections/api-endpoint-section.js";
import { DedicatedModelSection } from "./sections/dedicated-model-section.js";
import { EngineSection } from "./sections/engine-section.js";
import { saveBarAt } from "./ui/save-bar.js";
import { StatusBar } from "./ui/status-bar.js";
import { SPACE, textStyles } from "./ui/tokens.js";
import { findSaveProblem } from "./validation.js";

type Providers = ProviderCatalogOutput["providers"];

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Provider catalog read once, the stored actions with their bundled instructions whenever they change; both retry. */
function useCatalogs(customActions: readonly ActionPack[]) {
  const listProviders = useRpc(providerCatalogRpc);
  const listActions = useRpc(actionsListRpc);
  const [providers, setProviders] = useState<Providers | null>(null);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [registry, setRegistry] = useState<ActionsListOutput | null>(null);
  const [actionsError, setActionsError] = useState<string | null>(null);

  const reloadProviders = useCallback(() => {
    setProvidersError(null);
    void listProviders({})
      .then((output) => setProviders(output.providers))
      .catch((error: unknown) => setProvidersError(message(error)));
  }, [listProviders]);

  const customKey = JSON.stringify({ customActions, actionOverrides: {} });
  const generation = useRef(0);
  const reloadActions = useCallback(() => {
    const request = ++generation.current;
    setActionsError(null);
    void listActions(JSON.parse(customKey))
      .then((output) => { if (generation.current === request) setRegistry(output); })
      .catch((error: unknown) => { if (generation.current === request) setActionsError(message(error)); });
  }, [listActions, customKey]);

  useEffect(() => {
    reloadProviders();
  }, [reloadProviders]);

  useEffect(() => {
    reloadActions();
    return () => { generation.current += 1; };
  }, [reloadActions]);

  return {
    providers,
    providersError,
    reloadProviders,
    actions: registry?.actions ?? null,
    rejected: registry?.rejected ?? [],
    actionsError,
    reloadActions,
  };
}

/** Status bar, then sections in setup order; irrelevant sections are not rendered. */
function ReadyScreen({ document, theme, layout: { compact } }: { document: SettingsDocument } & PluginSurfaceProps) {
  const { stored, shown } = document;
  const { actions, ...catalogs } = useCatalogs(stored.customActions);
  const overLimit = (values: PromptKitSettings) => {
    const bundled = (actions ?? []).filter((action) => !action.custom);
    return actions === null ? null : describeEnabledLimit([...bundled, ...values.customActions], values);
  };
  const bundledPrompts = useDraft(document, DRAFTED.bundledPrompts);
  const customPrompts = useDraft(document, DRAFTED.customPrompts, (values) => findSaveProblem(values) ?? overLimit(values));
  const engine = useDraft(document, DRAFTED.engine);
  const timeout = useDraft(document, DRAFTED.timeout);
  const testEndpoint = useRpc(apiTestRpc);
  const keyStatus = useRpc(secretsStatusRpc);
  const sendKey = useRpc(secretsWriteRpc);
  // Counted here because the endpoint section remounts on discard, which must not lose a write in flight.
  const [keyWrites, setKeyWrites] = useState(0);

  const readinessOf = (values: PromptKitSettings) =>
    describeReadiness({
      values,
      providers: catalogs.providers,
      enabledActionCount: actions === null ? null : enabledActions(actions, values).length,
    });
  const next = readinessOf(engine.values);
  const engineNote = `Once saved: ${readinessTitle(next)}.${next.kind === "blocked" ? ` ${next.reason}` : ""}`;
  const pillsNote = "Saving updates the pills in every open Paseo app.";
  const engineBar = saveBarAt({ theme, compact, part: "engine", draft: engine, note: engineNote });
  const unsaved = [
    ...(bundledPrompts.dirty || customPrompts.dirty ? ["Prompts"] : []),
    ...(engine.dirty ? ["Rewrite engine"] : []),
    ...(timeout.dirty ? ["Advanced"] : []),
  ];

  return (
    <View style={{ gap: SPACE.lg }}>
      <StatusBar
        theme={theme}
        readiness={readinessOf(shown)}
        problem={findSaveProblem(stored) ?? (actions === null ? null : describeEnabledLimit(actions, shown))}
        unsaved={unsaved}
        compact={compact}
      />

      <ActionsSection
        actions={actions}
        rejected={catalogs.rejected}
        error={catalogs.actionsError}
        document={document}
        reload={catalogs.reloadActions}
      />

      <CustomActionsSection
        theme={theme}
        actions={actions}
        draft={customPrompts}
        bar={saveBarAt({ theme, compact, part: "custom-prompts", draft: customPrompts, note: pillsNote })}
      >
        <BundledPromptsSection
          theme={theme}
          actions={actions}
          draft={bundledPrompts}
          bar={saveBarAt({ theme, compact, part: "bundled-prompts", draft: bundledPrompts, note: pillsNote })}
        />
      </CustomActionsSection>

      <EngineSection theme={theme} compact={compact} document={document} draft={engine} bar={engineBar} />

      {engine.values.transport === "cli" && engine.values.modelMode === "dedicated" ? (
        <DedicatedModelSection
          draft={engine}
          bar={engineBar}
          providers={catalogs.providers}
          providersError={catalogs.providersError}
          reloadProviders={catalogs.reloadProviders}
        />
      ) : null}

      {engine.values.transport === "api" ? (
        <ApiEndpointSection
          key={`api-${engine.discards}`}
          draft={engine}
          bar={engineBar}
          test={(endpoint, secretsDir) => testEndpoint({ endpoint, secretsDir })}
          keyStatus={keyStatus}
          writeKey={(input) => sendKey(input).finally(() => setKeyWrites((count) => count + 1))}
          keyWrites={keyWrites}
        />
      ) : null}

      <AppearanceSection document={document} />

      <AdvancedSection
        theme={theme}
        document={document}
        timeoutDraft={timeout}
        timeoutBar={saveBarAt({ theme, compact, part: "timeout", draft: timeout })}
        engine={engine}
        engineBar={engineBar}
        providers={catalogs.providers}
      />
    </View>
  );
}

export function PromptKitSettingsScreen(props: PluginSurfaceProps) {
  const settings = useSettings(promptKitSettings);
  const document = useSettingsDocument(settings);
  const text = useMemo(() => textStyles(props.theme), [props.theme]);

  if (document !== null) return <ReadyScreen {...props} document={document} />;
  if (settings.status === "loading" || settings.status === "ready") {
    return <Text style={text.muted}>Loading PromptKit settings…</Text>;
  }
  return (
    <SettingsSection title="PromptKit settings could not be read">
      <SettingsCard>
        <SettingsAction
          label="Try again"
          error={settings.error}
          actionLabel="Reload"
          onPress={() => void settings.reload()}
        />
        {settings.status === "invalid" ? (
          <SettingsAction
            label="Restore default settings"
            hint="Replaces the stored document with the defaults. Endpoints and overrides are lost."
            actionLabel="Reset"
            onPress={() => void settings.reset()}
          />
        ) : null}
      </SettingsCard>
    </SettingsSection>
  );
}
