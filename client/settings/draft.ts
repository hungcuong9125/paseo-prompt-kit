import { useState } from "react";
import type { PromptKitSettings } from "../../shared/settings.js";
import type { SettingsChange, SettingsDocument } from "./document.js";
import { findSaveProblem } from "./validation.js";

/** The settings each drafted part saves together; every other setting is stored the moment it is chosen. */
export const DRAFTED = {
  bundledPrompts: ["actionOverrides"],
  customPrompts: ["customActions"],
  engine: [
    "transport",
    "modelMode",
    "dedicatedProvider",
    "dedicatedModel",
    "dedicatedThinkingOptionId",
    "apiEndpoints",
    "apiEndpointId",
    "apiModel",
    "secretsDir",
    "providerCli",
    "apiEndpointByProvider",
  ],
  timeout: ["timeoutMs"],
} as const satisfies Record<string, readonly (keyof PromptKitSettings)[]>;

const CHANGED_ELSEWHERE =
  "This was changed in another open Paseo app meanwhile. Discard shows what is stored now and drops your changes here.";

export type SettingsPatch = Partial<PromptKitSettings> | SettingsChange;

export interface PartDraft {
  /** The stored document with this part's unsaved changes. */
  readonly values: PromptKitSettings;
  /** The row changed last, which is where Save belongs; null while there is nothing to say. */
  readonly row: string | null;
  readonly dirty: boolean;
  readonly saving: boolean;
  /** Why the draft cannot be saved as it stands. */
  readonly problem: string | null;
  /** Why the last Save did not go through. */
  readonly saveError: string | null;
  /** Changes when the part shows other stored values; uncontrolled inputs key on it. */
  readonly epoch: number;
  readonly discards: number;
  patch(row: string, update: SettingsPatch): void;
  /** Makes one change the whole draft, or the reason there is none to save yet. */
  replace(row: string, update: SettingsPatch | null, problem: string | null): void;
  discard(): void;
  save(): void;
}

interface Edits {
  readonly changes: readonly SettingsChange[];
  /** This part as it was stored at the first edit. */
  readonly base: Partial<PromptKitSettings>;
  readonly problem: string | null;
  readonly saveError: string | null;
}

/** `row` outlives the edits, to say that they were saved. */
interface Work {
  readonly edits: Edits | null;
  readonly row: string | null;
}

const NOTHING: Work = { edits: null, row: null };
const asChange = (update: SettingsPatch): SettingsChange => (typeof update === "function" ? update : () => update);

const apply = (changes: readonly SettingsChange[], values: PromptKitSettings): PromptKitSettings =>
  changes.reduce((current, change) => ({ ...current, ...change(current) }), values);

/** One part's unsaved changes, kept as edits so they go over whatever the rest of the document has become. */
export function useDraft(
  document: SettingsDocument,
  fields: readonly (keyof PromptKitSettings)[],
  check: (values: PromptKitSettings) => string | null = findSaveProblem,
): PartDraft {
  const [{ edits, row }, setWork] = useState(NOTHING);
  const [saving, setSaving] = useState(false);
  const [discards, setDiscards] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const partOf = (values: PromptKitSettings) => Object.fromEntries(fields.map((field) => [field, values[field]])) as Partial<PromptKitSettings>;
  const storedPart = JSON.stringify(partOf(document.stored));
  const [seen, setSeen] = useState(storedPart);
  if (edits === null && seen !== storedPart) {
    setSeen(storedPart);
    setEpoch(epoch + 1);
  }

  const over = (current: PromptKitSettings): PromptKitSettings =>
    edits === null ? current : apply(edits.changes, { ...current, ...edits.base });
  const problemOver = (current: PromptKitSettings): string | null => {
    if (edits === null) return null;
    if (JSON.stringify(partOf(current)) !== JSON.stringify(edits.base)) return CHANGED_ELSEWHERE;
    return edits.problem ?? check(over(current));
  };
  const problem = problemOver(document.stored);

  const edit = (at: string, next: (previous: readonly SettingsChange[]) => readonly SettingsChange[], reason: string | null) =>
    setWork((previous) => {
      const base = previous.edits?.base ?? partOf(document.stored);
      const changes = next(previous.edits?.changes ?? []);
      const same = JSON.stringify(partOf(apply(changes, { ...document.stored, ...base }))) === JSON.stringify(base);
      if (same && reason === null) return { edits: null, row: previous.edits === null ? previous.row : at };
      return { edits: { changes, base, problem: reason, saveError: null }, row: at };
    });

  return {
    values: over(document.stored),
    row,
    dirty: edits !== null,
    saving,
    problem,
    saveError: edits?.saveError ?? null,
    epoch,
    discards,
    patch: (at, update) => edit(at, (previous) => [...previous, asChange(update)], null),
    replace: (at, update, reason) => edit(at, () => (update === null ? [] : [asChange(update)]), reason),
    discard: () => {
      setWork(NOTHING);
      setDiscards((count) => count + 1);
      setEpoch((count) => count + 1);
    },
    save: () => {
      if (edits === null || saving || problem !== null) return;
      setSaving(true);
      const sent = edits.changes.length;
      document.submit({
        change: over,
        refuse: problemOver,
        settled: (error, stored) => {
          setSaving(false);
          setWork(({ edits: kept, row: at }) => {
            if (kept === null) return { edits: null, row: at };
            if (error !== null) return { edits: { ...kept, saveError: error }, row: at };
            // A connection test may have filled in its models since Save was pressed.
            const since = kept.changes.slice(sent);
            return { edits: since.length === 0 ? null : { ...kept, changes: since, base: partOf(stored) }, row: at };
          });
          if (error === null) setSeen(JSON.stringify(partOf(stored)));
        },
      });
    },
  };
}
