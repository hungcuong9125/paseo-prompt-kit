import type { PluginTheme } from "@getpaseo/plugin";
import { SettingsCard, SettingsSection } from "@getpaseo/plugin/client/ui";
import { listLanguages } from "../../../shared/language-registry/registry.js";
import { SOURCE_LANGUAGE } from "../../../shared/language-registry/schema.js";
import type { SettingsDocument } from "../document.js";
import type { PartDraft } from "../draft.js";
import type { SaveBarAt } from "../ui/save-bar.js";
import { SplitSelect } from "../ui/split-select.js";

export interface EngineSectionProps {
  theme: PluginTheme;
  compact: boolean;
  document: SettingsDocument;
  draft: PartDraft;
  bar: SaveBarAt;
}

const TRANSPORT_OPTIONS = [
  { label: "Provider CLI", value: "cli" },
  { label: "Direct API", value: "api" },
] as const;

const MODEL_OPTIONS = [
  { label: "Current agent model", value: "current" },
  { label: "Dedicated model", value: "dedicated" },
] as const;

const TRANSPORT_HINT = {
  cli: "The provider's own CLI runs the rewrite headlessly in an empty scratch directory. Needs that CLI on the daemon's PATH.",
  api: "One HTTP request to an endpoint you configure below. Fastest, and works for providers with no CLI. Needs a key.",
} as const;

const MODEL_HINT = {
  current: "The model the Composer shows, also for an agent you are about to start. Nothing else to choose.",
  dedicated: "A fixed provider and model, whatever the agent itself runs. Pick them below.",
} as const;

/** The built-in default first, then every loaded language in barrel order. */
const LANGUAGE_OPTIONS = [
  { label: "Same as the prompt", value: SOURCE_LANGUAGE },
  ...listLanguages().map((language) => ({ label: language.label, value: language.id })),
] as const;

/** Transport and the CLI's model source, which wait for Save, and output language, which does not. */
export function EngineSection({ theme, compact, document, draft, bar }: EngineSectionProps) {
  const { values, saving, patch } = draft;
  const { outputLanguage } = document.shown;
  const loaded = LANGUAGE_OPTIONS.some((option) => option.value === outputLanguage);
  const language = document.row(
    "outputLanguage",
    outputLanguage === SOURCE_LANGUAGE
      ? "The rewrite keeps the language the prompt was written in."
      : "The prose is translated; paths, commands, code and names stay exactly as written.",
  );
  return (
    <SettingsSection
      title="Rewrite engine"
      info="Transport answers how the model is reached. On Provider CLI, Model source answers which model; on Direct API the model is chosen under API endpoint. Output language answers what language the rewrite is written in."
    >
      <SettingsCard>
        <SplitSelect
          theme={theme}
          compact={compact}
          label="Transport"
          hint={TRANSPORT_HINT[values.transport]}
          value={values.transport}
          options={TRANSPORT_OPTIONS}
          disabled={saving}
          onValueChange={(transport) => patch("transport", { transport: transport === "api" ? "api" : "cli" })}
        />
        {bar("transport")}
        {values.transport === "cli" ? (
          <SplitSelect
            theme={theme}
            compact={compact}
            label="Model source"
            hint={MODEL_HINT[values.modelMode]}
            value={values.modelMode}
            options={MODEL_OPTIONS}
            disabled={saving}
            onValueChange={(modelMode) =>
              patch("modelMode", { modelMode: modelMode === "dedicated" ? "dedicated" : "current" })
            }
          />
        ) : null}
        {bar("modelMode")}
        <SplitSelect
          theme={theme}
          compact={compact}
          label="Output language"
          hint={language.hint}
          error={language.error ?? (loaded ? null : `"${outputLanguage}" is not a loaded language. See docs/guides/output-languages.md.`)}
          value={outputLanguage}
          options={loaded ? LANGUAGE_OPTIONS : [{ label: `${outputLanguage} (missing)`, value: outputLanguage }, ...LANGUAGE_OPTIONS]}
          onValueChange={(chosen) => document.choose("outputLanguage", () => ({ outputLanguage: chosen }))}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
