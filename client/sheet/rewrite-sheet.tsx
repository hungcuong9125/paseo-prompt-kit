import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Text, View } from "react-native";
import { usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import type { PluginButtonContentProps } from "@getpaseo/plugin/client";
import { TextInput, useToast } from "@getpaseo/plugin/client/react-native";
import { SettingsCard, SettingsRow } from "@getpaseo/plugin/client/ui";
import { actionsListRpc, newRequestId, rewriteResultRpc, rewriteRpc, type ActionSummary } from "../../shared/rpc.js";
import { promptKitSettings, promptKitSettingsSchema, effectiveTimeoutMs } from "../../shared/settings.js";
import { enabledActions } from "../actions/enabled.js";
import { readLastRewrite, recordLastRewrite } from "../rewrite-records.js";
import {
  describeLookupFailure,
  fiberOf,
  findComposerHandle,
  type ComposerLookup,
} from "../composer-bridge/fiber.js";
import { Button } from "../settings/ui/button.js";
import { applyUiLanguage, tNow, useI18n } from "../i18n/core.js";
import { localizedRewriteError } from "../i18n/errors.js";
import { RADIUS, SPACE, textStyles } from "../settings/ui/tokens.js";

/** Locates the agent's Composer from a mounted probe element. */
export type ComposerLocator = (probe: unknown, agentId: string) => ComposerLookup;

export const locateComposerFromProbe: ComposerLocator = (probe, agentId) =>
  findComposerHandle(fiberOf(probe), agentId);

/** Host sheet: body padding 12 + page 4 + title bottom padding 12 + half a title line. */
const HOST_TITLE_CENTER_ABOVE_BODY = 39;
const CLOSE_BUTTON_HEIGHT = 30;
/** Pulls the body up into the host's title padding so the field sits close to the title. */
const BODY_LIFT = SPACE.lg;

/** Text kept per agent while the sheet is closed with X, so reopening resumes. */
const drafts = new Map<string, string>();

/** The rewrite in flight per agent — identity only. The result itself travels
 * through the verdict archive (`prompt-kit.rewrite.result`), so every sheet
 * instance (the one that fired the RPC or one reopened later) races the same
 * poll; no promise plumbing is shared across instances. The identity lets a
 * reopened sheet reuse the running run instead of firing a duplicate, and
 * keeps a mismatched request (edited text, other action) from riding it.
 */
const inFlightByAgent = new Map<string, { requestId: string; source: string; actionId: string }>();

/**
 * The last fetched action list, keyed by the settings-derived pack set:
 * reopening the sheet with unchanged settings reuses it instead of re-issuing
 * the `actions.list` RPC (whose null→loaded swap-in read as a text flash).
 * Invalidated whenever the pack set changes (a settings save announcing new
 * or removed actions).
 */
let actionsCache: { key: string; actions: readonly ActionSummary[] } | null = null;
/** The pack-set key whose list is currently being fetched — a second effect
 *  pass (identity churn on toast/settings) must not fire a duplicate RPC
 *  while the first fetch is still in flight. */
let actionsInFlight: string | null = null;

/** Test seam: forgets the cached action list between tests. */
export function forgetActionsCache(): void {
  actionsCache = null;
  actionsInFlight = null;
}

/** Test seam: forgets every in-flight rewrite between tests. */
export function forgetInFlightRewrites(): void {
  inFlightByAgent.clear();
}

/** Test seam: forgets every per-agent sheet draft between tests. */
export function forgetDrafts(): void {
  drafts.clear();
}

/**
 * Real-device hosts and IMEs mutate invisible aspects of the Composer text —
 * trailing whitespace on draft re-attach, NFC/NFD normalization of CJK and
 * diacritics — without any user keystroke. Every comparison against
 * Composer/recorded text uses the normalized form, so only a visible
 * difference counts as a user edit.
 */
function sameComposerText(a: string, b: string): boolean {
  const norm = (s: string): string => {
    const base = typeof s.normalize === "function" ? s.normalize("NFC") : s;
    return base.replace(/\s+$/u, "");
  };
  return norm(a) === norm(b);
}

/** Action buttons per row when several actions are enabled. */
const ACTIONS_PER_ROW = 2;
/** One grid cell: every cell, filled or empty, takes an equal share of the row. */
const GRID_CELL = { flexGrow: 1, flexShrink: 1, flexBasis: 0 } as const;

function rows<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += ACTIONS_PER_ROW) out.push(items.slice(index, index + ACTIONS_PER_ROW));
  return out;
}

/**
 * Pill popover for native mobile: opens with the Composer's text. With one
 * enabled action it rewrites at once and Rewrite runs it again; with several,
 * each action has its own button and nothing runs until one is pressed. Send
 * hands the text to the agent and clears the Composer when it still holds
 * what this sheet wrote into it or found there; X keeps everything.
 */
export function createRewriteSheet(locate: ComposerLocator): ComponentType<PluginButtonContentProps> {
  return function RewriteSheet(props: PluginButtonContentProps) {
    const { theme, close } = props;
    const agentId = props.context === "agent" ? props.agentId : null;
    const workspaceId = props.workspaceId;
    const paseo = usePaseo();
    const toast = useToast();
    const settings = useSettings(promptKitSettings);
    const rewrite = useRpc(rewriteRpc);
    const rewriteResult = useRpc(rewriteResultRpc);
    const listActions = useRpc(actionsListRpc);
    const text = useMemo(() => textStyles(theme), [theme]);
    const { t } = useI18n();
    const probeRef = useRef<unknown>(null);
    const composerRef = useRef<ComposerLookup | null>(null);
    const [value, setValue] = useState("");
    const [busy, setBusy] = useState<"idle" | "rewriting" | "sending">("idle");
    const [note, setNote] = useState<string | null>(null);
    /** Enabled actions, null until read. */
    const [choices, setChoices] = useState<readonly ActionSummary[] | null>(null);
    const started = useRef(false);
    /** The Composer text this sheet expects right now: the open-time text, or
     *  the delivered rewrite once it lands. Delivery only writes over a
     *  Composer that matches it — anything else is the user's edit. */
    const expected = useRef("");
    const mounted = useRef(true);
    const inFlight = useRef(false);
    /** The original of the last recorded rewrite, shown read-only for review. */
    const [lastOriginal, setLastOriginal] = useState<string | null>(null);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    // The sheet can mount before the settings read lands (first open behind a
    // slow relay): apply the saved language the moment it arrives instead of
    // staying on the catalog default until a rewrite happens.
    useEffect(() => {
      if (settings.status === "ready") applyUiLanguage(settings.values.uiLanguage);
    }, [settings]);

    const remember = useCallback(
      (next: string) => {
        setValue(next);
        if (agentId !== null) drafts.set(agentId, next);
      },
      [agentId],
    );

    // Composer delivery. Runs even after the sheet unmounted — the Composer is
    // the delivery surface on mobile — but a mounted sheet re-locates the
    // Composer first: the host may rebuild the Composer's fiber (keyboard,
    // focus, agent output) while the rewrite is running, and a handle captured
    // at open then writes into a dead component. The text never changes on
    // screen, which reads as "the rewrite never succeeded" even though the
    // daemon finished. Every non-delivery is reported to the caller so the
    // sheet can say so — silence here is what made skipped rewrites look like
    // a broken feature.
    const deliverToComposer = useCallback(
      (rewritten: string): "ok" | "lookup" | "edit-wins" | "stale-handle" => {
        if (settings.status !== "ready") return "lookup";
        let lookup = composerRef.current;
        if (mounted.current && agentId !== null) {
          const fresh = locate(probeRef.current, agentId);
          if (fresh.ok) {
            composerRef.current = fresh;
            lookup = fresh;
          }
        }
        if (!lookup?.ok) {
          console.error("[prompt-kit] rewrite delivery skipped: composer unreachable");
          return "lookup";
        }
        if (!sameComposerText(lookup.handle.getText(), expected.current)) return "edit-wins"; // the user's edit wins
        lookup.handle.replaceText(rewritten);
        // Verify the write landed: a stale handle accepts `replaceText` while
        // the visible Composer keeps the old text. Detecting it here lets the
        // sheet say "the rewrite finished but never reached the Composer".
        if (!sameComposerText(lookup.handle.getText(), rewritten)) {
          console.error("[prompt-kit] rewrite delivery lost: the Composer did not retain the rewrite");
          return "stale-handle";
        }
        expected.current = rewritten;
        return "ok";
      },
      [agentId, locate, settings],
    );

    const runRewrite = useCallback(
      async (source: string, actionId: string) => {
        if (settings.status === "ready") applyUiLanguage(settings.values.uiLanguage);
        if (settings.status !== "ready") {
          toast.error(settings.status === "loading" ? t("error.settingsLoading") : settings.error);
          return;
        }
        if (source.trim() === "") {
          toast.error(t("error.writePrompt"));
          return;
        }
        if (inFlight.current) return;
        inFlight.current = true;
        setBusy("rewriting");
        // Identity attach: the same text and action are already in flight —
        // reuse that run's requestId and let the poll deliver the verdict; no
        // duplicate daemon rewrite is fired. A different text or action starts
        // its own run: the registry slot is replaced, and the superseded run's
        // result stays out of this sheet because every delivery guard compares
        // against this sheet's expectation.
        const running = agentId !== null ? inFlightByAgent.get(agentId) : undefined;
        const reuse = running !== undefined && running.source === source && running.actionId === actionId;
        const requestId = reuse ? running.requestId : newRequestId();
        if (agentId !== null && !reuse) inFlightByAgent.set(agentId, { requestId, source, actionId });
        let timer: ReturnType<typeof setTimeout> | undefined;
        let stopPoll: (() => void) | undefined;
        try {
          // Fast path: the response rides the asking client's own connection.
          // A reused run does not fire it again; only the poll can settle it.
          const fromRpc = reuse
            ? null
            : rewrite({
                requestId,
                actionId,
                agentId,
                workspaceId,
                originalPrompt: source,
                settings: promptKitSettingsSchema.parse(settings.values),
              }).then((output) => {
                if (output.status === "error")
                  throw new Error(localizedRewriteError(output.error.code, output.error.message, settings.values.timeoutMs));
                return output.rewrittenPrompt;
              });
          if (fromRpc !== null) fromRpc.catch(() => undefined);
          // Fallback: the response can be lost on the way back (a phone
          // behind a relay that drops mid-rewrite never settles the promise).
          // The daemon keeps the verdict keyed to this run's requestId and the
          // poll reads exactly that run — a verdict from any other run (another
          // surface or device rewriting the same agent) reads as pending.
          const fromPoll = new Promise<string>((resolve, reject) => {
            if (agentId === null) return; // No agent: the rewrite RPC fails on its own with that reason.
            let stopped = false;
            let tick: ReturnType<typeof setTimeout> | undefined;
            const step = async () => {
              if (stopped) return;
              try {
                const verdict = await rewriteResult({ agentId, requestId });
                if (stopped) return;
                if (verdict.status === "pending" || verdict.requestId !== requestId) {
                  tick = setTimeout(step, 2_000);
                  return;
                }
                if (verdict.status === "ok") {
                  resolve(verdict.rewrittenPrompt);
                  return;
                }
                reject(new Error(localizedRewriteError(verdict.error.code, verdict.error.message, settings.values.timeoutMs)));
                return;
              } catch {
                // Relay hiccup: the next tick retries.
              }
              tick = setTimeout(step, 2_000);
            };
            void step();
            stopPoll = () => {
              stopped = true;
              clearTimeout(tick);
            };
          });
          fromPoll.catch(() => undefined);
          const budget = new Promise<never>((_, rejectBudget) => {
            timer = setTimeout(
              () =>
                rejectBudget(
                  new Error(
                    t("error.timeout", {
                      seconds: String(Math.round(effectiveTimeoutMs(settings.values.timeoutMs) / 1000)),
                    }),
                  ),
                ),
              effectiveTimeoutMs(settings.values.timeoutMs) + 5_000,
            );
          });
          budget.catch(() => undefined);
          // Whoever settles first wins; the losers are swallowed right after
          // the race so a late rejection or resolution never surfaces twice.
          const rewritten = await Promise.race([fromRpc ?? new Promise<string>(() => {}), fromPoll, budget]);
          fromRpc?.catch(() => undefined);
          fromPoll.catch(() => undefined);
          const owned = agentId !== null && finishRun(agentId, requestId);
          if (owned) {
            // The record pairs this run's result with the text it rewrote; a
            // superseded run owns neither the draft, the record, the field nor
            // the Composer — those belong to whichever run the registry still
            // holds, and a superseded delivery would only clobber them.
            drafts.set(agentId, rewritten);
            recordLastRewrite(agentId, { rewritten, original: source });
            const outcome = deliverToComposer(rewritten);
            if (mounted.current) {
              remember(rewritten);
              setLastOriginal(source);
              setNote(outcome === "ok" ? null : t("sheet.note.undelivered"));
            }
          }
        } catch (error) {
          finishRun(agentId, requestId);
          const failure = error instanceof Error ? error : new Error(String(error));
          toast.error(failure.message);
        } finally {
          clearTimeout(timer);
          stopPoll?.();
          inFlight.current = false;
          if (mounted.current) setBusy("idle");
        }
      },
      [agentId, deliverToComposer, remember, rewriteResult, rewrite, settings, toast, workspaceId],
    );

    /** Registry bookkeeping with ownership: only this run's entry is removed;
     *  returns false when a newer run for the same agent superseded this one. */
    function finishRun(agentId: string | null, requestId: string): boolean {
      if (agentId === null) return false;
      const current = inFlightByAgent.get(agentId);
      if (current !== undefined && current.requestId !== requestId) return false; // superseded
      inFlightByAgent.delete(agentId);
      return true;
    }

    // Read the enabled actions once settings are ready.
    const customActions = settings.status === "ready" ? settings.values.customActions : null;
    useEffect(() => {
      if (settings.status !== "ready" || choices !== null) return;
      const values = settings.values;
      // The action list only changes with the settings-derived packs: reuse a
      // cached list for an unchanged set so reopening the sheet paints the
      // action buttons immediately (the null→loaded swap-in read as a text
      // flash on device).
      const key = JSON.stringify([values.customActions, values.actionOverrides]);
      if (actionsCache?.key === key) {
        setChoices(enabledActions(actionsCache.actions, values));
        return;
      }
      if (actionsInFlight === key) return; // a fetch for this set is already running
      actionsInFlight = key;
      listActions({ customActions: values.customActions, actionOverrides: values.actionOverrides })
        .then(({ actions }) => {
          if (actionsInFlight === key) actionsCache = { key, actions };
          actionsInFlight = null;
          setChoices(enabledActions(actions, values));
        })
        .catch((error: unknown) => {
          setChoices([]);
          toast.error(error instanceof Error ? error.message : String(error));
        });
    }, [choices, customActions, listActions, settings, toast]);

    // On open: read the Composer and show its text; with one action, rewrite it straight away.
    useEffect(() => {
      if (started.current || agentId === null || choices === null) return;
      started.current = true;
      const lookup = locate(probeRef.current, agentId);
      composerRef.current = lookup;
      const composerText = lookup.ok ? lookup.handle.getText() : "";
      const record = readLastRewrite(agentId);
      setLastOriginal(record?.original ?? null);
      // The Composer holds what gets sent: the delivered rewrite, or the
      // user's own text. Either way it is the sheet's starting point — and
      // reopening on the delivered rewrite must not auto-rewrite it again
      // (content drift); editing the text re-arms the auto-rewrite.
      expected.current = composerText;
      let initial = composerText.trim() !== "" ? composerText : (drafts.get(agentId) ?? "");
      // Catch-up: the last rewrite finished but never reached this Composer
      // (the sheet closed first and delivery was lost). The original is on
      // screen and the rewritten text is on record — restore it instead of
      // re-rewriting the same source again.
      const undelivered = record !== undefined && composerText !== "" && sameComposerText(composerText, record.original) && !sameComposerText(composerText, record.rewritten);
      if (lookup.ok && undelivered) {
        lookup.handle.replaceText(record.rewritten);
        expected.current = record.rewritten;
        initial = record.rewritten;
      }
      remember(initial);
      if (!lookup.ok) setNote(describeLookupFailure(lookup.reason));
      else if (choices.length === 0) setNote(t("error.noActions"));
      else if (undelivered) setNote(t("sheet.note.restored"));
      // The drift guard skipped the auto-rewrite on the delivered rewrite —
      // say so, or the reopen reads as a silent failure.
      else if (composerText !== "" && sameComposerText(composerText, record?.rewritten ?? ""))
        setNote(t("sheet.note.delivered"));
      if (
        lookup.ok &&
        composerText.trim() !== "" &&
        !sameComposerText(composerText, record?.rewritten ?? "") &&
        !undelivered &&
        choices.length === 1
      )
        void runRewrite(composerText, choices[0]!.id);
    }, [agentId, choices, remember, runRewrite]);

    const send = useCallback(async () => {
      if (inFlight.current || busy !== "idle" || agentId === null || value.trim() === "") return;
      inFlight.current = true;
      setBusy("sending");
      try {
        await paseo.agents.ref(agentId).send(value);
        // Clear the Composer only when it still holds text this sheet wrote or
        // found there: the value just sent, the expected text, or the recorded
        // rewritten text. Anything else is the user's own edit — keep it. The
        // rewrite record survives the send: reviewing the original afterwards
        // is exactly what it is for.
        let lookup = composerRef.current;
        if (mounted.current) {
          const fresh = locate(probeRef.current, agentId);
          if (fresh.ok) {
            composerRef.current = fresh;
            lookup = fresh;
          }
        }
        const text = lookup?.ok ? lookup.handle.getText() : null;
        const record = readLastRewrite(agentId);
        const mine =
          text !== null &&
          (sameComposerText(text, value) || sameComposerText(text, expected.current) || (record !== undefined && sameComposerText(text, record.rewritten)));
        if (lookup?.ok && mine) lookup.handle.replaceText("");
        if (mine) expected.current = "";
        remember("");
        close();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
      } finally {
        inFlight.current = false;
        if (mounted.current) setBusy("idle");
      }
    }, [agentId, busy, close, locate, paseo, remember, toast, value]);

    // Swap the sheet field between the two recorded versions ("Use the
    // original" / "Back to the rewrite"). The Composer follows only when it
    // still holds what this sheet last put there or is empty — the user's own
    // edit is never overwritten. The swapped text becomes what Send sends and
    // what the host's own send button would send: it is the user's explicit
    // choice of Composer content.
    const swapVersions = useCallback(() => {
      if (agentId === null) return;
      const record = readLastRewrite(agentId);
      if (!record) return;
      if (value !== record.rewritten && value !== record.original) return;
      const other = value === record.rewritten ? record.original : record.rewritten;
      remember(other);
      setNote(null);
      let lookup = composerRef.current;
      if (mounted.current) {
        const fresh = locate(probeRef.current, agentId);
        if (fresh.ok) {
          composerRef.current = fresh;
          lookup = fresh;
        }
      }
      const text = lookup?.ok ? lookup.handle.getText() : null;
      if (lookup?.ok && (text === value || text === "")) {
        lookup.handle.replaceText(other);
        expected.current = other;
      }
    }, [agentId, locate, remember, value]);

    const box = useMemo(
      () => ({
        minHeight: 140,
        maxHeight: 260,
        padding: SPACE.md,
        borderRadius: RADIUS.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        color: theme.colors.foreground,
        opacity: busy === "rewriting" ? 0.45 : 1,
        textAlignVertical: "top" as const,
      }),
      [theme, busy],
    );

    const several = choices !== null && choices.length > 1;
    const only = choices?.length === 1 ? choices[0] : undefined;
    const lastPair = agentId !== null ? readLastRewrite(agentId) : undefined;
    const swappable =
      lastPair !== undefined && (value === lastPair.rewritten || value === lastPair.original);

    // The host pads the body and draws the title row; X is lifted into that row.
    return (
      <View style={{ gap: SPACE.md, marginTop: -BODY_LIFT }}>
        <View ref={probeRef as never} collapsable={false} testID="prompt-kit-sheet-probe" />
        <View
          style={{
            position: "absolute",
            top: -(HOST_TITLE_CENTER_ABOVE_BODY - BODY_LIFT + CLOSE_BUTTON_HEIGHT / 2),
            right: -SPACE.xs,
            zIndex: 1,
          }}
        >
          <Button theme={theme} label="✕" variant="ghost" onPress={close} disabled={busy !== "idle"} testID="prompt-kit-sheet-close" />
        </View>
        <TextInput
          multiline
          value={value}
          onChangeText={remember}
          placeholder={several ? t("sheet.placeholder.multi") : t("sheet.placeholder.single")}
          placeholderTextColor={theme.colors.foregroundMuted}
          editable={busy === "idle"}
          returnKeyType="go"
          blurOnSubmit
          onSubmitEditing={() => {
            if (only !== undefined) void runRewrite(value, only.id);
          }}
          style={box}
          testID="prompt-kit-sheet-input"
        />
        <Text style={text.muted} testID="prompt-kit-sheet-note">
          {busy === "rewriting"
            ? t("sheet.note.rewriting")
            : (note ?? (several ? t("sheet.note.multi") : t("sheet.note.rewrite")))}
        </Text>
        {lastOriginal !== null ? (
          <SettingsCard testID="prompt-kit-sheet-original-block">
            <SettingsRow label={t("sheet.originalBlock")}>
              <Text style={text.muted} selectable testID="prompt-kit-sheet-original">
                {lastOriginal}
              </Text>
            </SettingsRow>
          </SettingsCard>
        ) : null}
        {swappable ? (
          <Button
            theme={theme}
            label={value === lastPair!.original ? t("sheet.swapToRewritten") : t("sheet.swapToOriginal")}
            variant="outline"
            fill
            onPress={() => swapVersions()}
            disabled={busy !== "idle"}
            testID="prompt-kit-sheet-swap"
          />
        ) : null}
        {several
          ? rows(choices).map((row) => (
              <View key={row.map((action) => action.id).join(",")} style={{ flexDirection: "row", gap: SPACE.md }}>
                {row.map((action) => (
                  <View key={action.id} style={GRID_CELL}>
                    <Button
                      theme={theme}
                      label={action.title}
                      onPress={() => void runRewrite(value, action.id)}
                      disabled={busy !== "idle" || value.trim() === ""}
                      testID={`prompt-kit-sheet-action-${action.id}`}
                    />
                  </View>
                ))}
                {row.length < ACTIONS_PER_ROW ? <View style={GRID_CELL} /> : null}
              </View>
            ))
          : null}
        <View style={{ flexDirection: "row", gap: SPACE.md }}>
          {several ? null : (
            <Button
              theme={theme}
              label={busy === "rewriting" ? t("sheet.rewriting") : t("sheet.rewrite")}
              fill
              onPress={() => {
                if (only !== undefined) void runRewrite(value, only.id);
              }}
              disabled={busy !== "idle" || value.trim() === "" || only === undefined}
              testID="prompt-kit-sheet-rewrite"
            />
          )}
          <Button
            theme={theme}
            label={busy === "sending" ? t("sheet.sending") : t("sheet.send")}
            variant="primary"
            fill
            onPress={() => void send()}
            disabled={busy !== "idle" || agentId === null || value.trim() === ""}
            testID="prompt-kit-sheet-send"
          />
        </View>
      </View>
    );
  };
}
