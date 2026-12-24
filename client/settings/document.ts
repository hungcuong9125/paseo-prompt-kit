import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SettingsState } from "@getpaseo/plugin/client";
import type { promptKitSettings, PromptKitSettings } from "../../shared/settings.js";

export type SettingsChange = (current: PromptKitSettings) => Partial<PromptKitSettings>;

interface Write {
  readonly change: SettingsChange;
  /** The control of an immediate choice; null for a draft, which shows its own values. */
  readonly control: string | null;
  /** Why this may not go over the document as it is stored by now. */
  refuse?(current: PromptKitSettings): string | null;
  /** `stored` is the document afterwards; `error` is null once it holds the change. */
  settled?(error: string | null, stored: PromptKitSettings): void;
}

export interface ChoiceRow {
  readonly hint: string;
  readonly error: string | null;
}

export interface SettingsDocument {
  readonly stored: PromptKitSettings;
  /** The stored document with the choices still on their way. */
  readonly shown: PromptKitSettings;
  /** Stores one choice at once. */
  choose(control: string, change: SettingsChange): void;
  /** What a control's row says: its hint, and how its last choice ended. */
  row(control: string, hint: string): ChoiceRow;
  submit(write: Omit<Write, "control">): void;
}

/** Takes every write to the settings one at a time, each over the newest stored document; null until that is read. */
export function useSettingsDocument(settings: SettingsState<typeof promptKitSettings.schema>): SettingsDocument | null {
  const [queue, setQueue] = useState<readonly Write[]>([]);
  const [answer, setAnswer] = useState<{ write: Write; saved: boolean } | null>(null);
  const [savedControl, setSavedControl] = useState<string | null>(null);
  const [failures, setFailures] = useState<Readonly<Record<string, string>>>({});
  const sent = useRef<Write | null>(null);

  // Must live in the component that calls `useSettings`: only its next render has the revision a save made.
  useEffect(() => {
    const write = queue[0];
    if (write === undefined || settings.status !== "ready" || settings.saving) return;
    const stored = settings.values;
    const finish = (error: string | null) => {
      setQueue((waiting) => waiting.filter((other) => other !== write));
      const { control } = write;
      if (control !== null && error === null) setSavedControl(control);
      if (control !== null && error !== null) setFailures((others) => ({ ...others, [control]: error }));
      write.settled?.(error, stored);
    };
    if (answer?.write === write) return finish(answer.saved ? null : (settings.saveError ?? "Paseo did not save the change."));
    if (sent.current === write) return;
    sent.current = write;
    const refused = write.refuse?.(stored) ?? null;
    if (refused !== null) return finish(refused);
    const next = { ...stored, ...write.change(stored) };
    if (JSON.stringify(next) === JSON.stringify(stored)) return finish(null);
    void settings.save(next, settings.revision).then((saved) => setAnswer({ write, saved }));
  });

  const submit = useCallback((write: Omit<Write, "control">) => setQueue((waiting) => [...waiting, { ...write, control: null }]), []);
  const choose = useCallback((control: string, change: SettingsChange) => {
    setSavedControl(null);
    setFailures(({ [control]: _tried, ...others }) => others);
    setQueue((waiting) => [...waiting, { change, control }]);
  }, []);

  const stored = settings.status === "ready" ? settings.values : null;
  return useMemo(() => {
    if (stored === null) return null;
    const choices = queue.filter((write) => write.control !== null);
    return {
      stored,
      shown: choices.reduce((values, { change }) => ({ ...values, ...change(values) }), stored),
      choose,
      submit,
      row: (control, hint) => {
        const waiting = choices.some((write) => write.control === control);
        const failure = waiting ? undefined : failures[control];
        return {
          hint: savedControl === control && !waiting ? `Saved. ${hint}` : hint,
          error: failure === undefined ? null : `Not saved. ${failure}`,
        };
      },
    };
  }, [stored, queue, savedControl, failures, choose, submit]);
}
