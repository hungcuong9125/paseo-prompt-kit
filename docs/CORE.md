# PromptKit Core — As-built architecture (v1)

> **Status:** AS-BUILT — describes the structure running on `main`.
> **Contract:** one live path only; no dual-read, no shims, no version branches (`AGENTS.md`).
> **Adding a feature:** see `docs/EXTENDING.md` (read before touching code).

This document answers three questions: which modules make up Core, what each module is
responsible for (one sentence, no "and"), and which boundaries are imposed by the Paseo host
rather than chosen by us.

---

## 1. Host constraints (non-negotiable)

Paseo's plugin compiler (`packages/server/src/server/plugins/compiler.ts`, `directoryTarget`)
accepts only **three root directories**:

| Directory | Bundle | Importable from |
|---|---|---|
| `client/` | client (runs inside the Paseo app, React Native Web) | `client/`, `shared/` |
| `server/` | server (runs inside the daemon, Node 20) | `server/`, `shared/` |
| `shared/` | both | `shared/` only |

Plus the two entry files `index.client.tsx` and `index.server.ts`. **Any other root directory
is rejected** at build time (`"invalid"`), so CORE modules live **inside** these three
directories rather than in a top-level `core/` or `packs/`.

Second consequence: the daemon never knows where the plugin lives on disk (the bundle is
`eval`'d, no install dir). So an Action Pack is **JSON bundled at compile time**, not a
directory read at runtime.

---

## 2. Layout and one-sentence responsibilities

```text
index.client.tsx                 Registers everything PromptKit shows in Paseo; the client's composition root.
index.server.ts                  Registers settings, RPCs and subscriptions; the daemon's composition root.

shared/                          Contract shared by both bundles
  packs/                         ★ ACTION PACKS — plain data, one JSON per action
    index.ts                       Static barrel: the list of bundled packs.
    general.json                   The default `general` pack: the same message from the same person, clear and easy to act on.
    review-work.json, qa-check.json, hand-over.json, short-direct.json   Bundled, off by default.
  languages/                     ★ OUTPUT LANGUAGES — plain data, one JSON per language
    index.ts                       Static barrel; `source` (keep the original language) is the built-in default.
    en.json, vi.json
  language-registry/             Loads, validates, and looks up output languages (schema/loader/registry)
  action-registry/               Loads, validates, and looks up Action Definitions
    schema.ts                      The Action Pack v1 contract (zod strict) + ACTION_ID_PATTERN.
    loader.ts                      Turns the barrel into a registry; a broken pack is rejected on its own.
    registry.ts                    Effective registry: bundled packs with validated instruction overrides + custom packs; resolveAction / summarizeActions.
    rewrite-contract.ts            Core's rewrite contract (voice, people, meaning, boundary, language, output), placed ahead of every pack's system text.
    enabled.ts                     Set E: actions that are loaded and enabled by the user; at most MAX_ENABLED_ACTIONS (6).
    wrapper.ts                     Core's injection boundary: <task>/<draft> + escaping;
                                   inserts "Output language: …" into <task> for the chosen language, else the draft's own.
  settings.ts                    Host-scoped settings schema + the TIMEOUT_MS constants.
  rpc.ts                         Every RPC and subscription contract (section 5).
  api-protocol.ts                The list of API protocols and the schema for one endpoint.
  cli-families.ts                The list of CLI families + the rule for inferring a family from a provider id.
  protected-literals.ts          Extracts literals that must survive a rewrite unchanged.

client/                          The app-side contribution
  rewrite/                       Rewrites on this client, owned by the plugin and not by a screen
    job.ts                         Pure: the life of one rewrite and which version the Composer holds.
    rewrites.ts                    One job per seat (a Composer), twenty at most: starts, stops, places, puts back.
    watch-outcome.ts               Asks the daemon for an outcome across dropped connections.
    stop-job.ts                    Tells the daemon to stop a job until it answers, or until the job must be over.
    choices.ts                     The choices made in Settings, as last read; a failed read keeps them.
    habits.ts                      What was learnt about this person: last action, usual wait, tip shown.
    memory.ts                      Carries jobs and habits over a closed app, in Paseo's device storage: twenty jobs, a week at most.
    timing.ts                      How a wait looks at this moment.
    use-cleared-job.ts             Decides when a prompt was sent or emptied, which ends its rewrite.
    endings.ts                     Tells the person in front of the app, once, how a rewrite ended; otherwise a notice does.
    use-on-screen.ts               Marks which Composer is on screen.
    likeness.ts                    Pure: how much two texts share, and whether one grew from a rewrite's.
    use-stop.ts                    Stops a rewrite and says what came of it.
  running/                       How a running rewrite looks when Settings highlights it
    running-look.ts                Its colours on this theme, or none while the effect is off or unknown.
    running-cover.tsx              Lays that look over one of Paseo's own controls.
    running-face.tsx               A pill or round button in that look.
    running-ground.tsx             The tint between a control's surface and its words.
    passing-light.tsx              The light that crosses the tint.
    use-reduced-motion.ts          Whether this device asks for less motion.
  pills/                         What the person sees above the Composer
    rewrite-pills.tsx              The pills for one agent.
  panel/                         What needs more room than a pill, in Paseo's sheet or popover
    panel.tsx                      Picks the view for a seat's job.
    chooser.tsx, waiting.tsx, reader.tsx, failure.tsx
    parts.tsx                      Heading, note, button and footer those views share.
  draft/                         Composers without an agent
    draft-item.tsx                 The entry among the Composer's controls.
    draft-row.tsx                  How that entry looks in a phone's Agent settings.
    draft-seats.ts                 Which rewrite belongs to which Composer: by a note in the draft's metadata, after a restart by exact text.
    new-workspace-tip.tsx          Says once per phone where the entry is.
    new-workspace-running.tsx      Says on a phone's New workspace screen that a rewrite runs.
  prompt-kit-client.ts           What all of these share.
  looking.ts                     Whether someone has this app in front of them.
  presence.ts                    Which Composers and panels are on screen.
  state-icons.tsx                The icons of a control's states (spinner, warning, dot).
  icon.ts                        The plugin's single icon.
  settings/                      The Settings screen (feature folder)
    settings-page.tsx              The host's settings, then what this device alone keeps.
    settings-screen.tsx            The host's settings: status bar + sections in order.
    document.ts                    Every write to the settings, one at a time over the newest stored document; a choice is one such write.
    draft.ts                       One part's unsaved changes, and which settings each part saves together.
    readiness.ts                   Pure: whether rewrite can run, through which path, and why not.
    validation.ts                  Pure: why saving is blocked (timeout, endpoint, mapping).
    selection.ts                   Pure: checks the dedicated/API selection (shared with the runner).
    api-endpoints.ts               Endpoint presets + validateEndpoint.
    model-filter.ts                Pure: narrows model options for the Filter models row.
    action-samples.ts              Sample packs that Add prompt starts from.
    custom-actions.ts              Pure: editor JSON → a stored pack (parse, id checks, switch bookkeeping).
    sections/                      One file per section, shown based on Transport/Model source
      actions-section.tsx
      bundled-prompts-section.tsx
      custom-actions-section.tsx
      engine-section.tsx
      dedicated-model-section.tsx
      api-endpoint-section.tsx
      appearance-section.tsx
      advanced-section.tsx
      kept-prompts-section.tsx
    ui/                            What the host kit lacks: tokens, Button, Notice, SplitSelect, StatusBar (readiness), save-bar (Save beside a part)

server/                          The daemon-side contribution
  rewrite-engine/                Runs one resolved rewrite and returns a validated result
    engine.ts                      resolveTarget → transport → validateRewriteOutput under one deadline.
    deadline.ts                    Owns cancellation across asynchronous rewrite phases.
    run-action.ts                  Runs one enabled action over one prompt; logs the outcome, never content.
    jobs.ts                        The rewrites this daemon runs, and the last 50 that ended, an hour at most.
    job-handlers.ts                Serves start, cancel, seen and watch over those jobs.
    output-validator.ts            Rejects preface/refusal/commentary/lost literals/turned roles/wrong language.
    answer-language.ts             Decides which language a rewrite must be in, with the instruction for it.
    draft-language.ts              Tells which bundled language a text is written in, or that it is unclear.
    role-guard.ts                  Finds a rewrite that turned the people of a Vietnamese draft round.
  model-resolver/                Decides the provider/model/thinking option and transport for a request
    resolver.ts                    Three paths: current-CLI, dedicated-CLI, API (mapped provider or selected endpoint). Fails closed.
    provider-catalog.ts            Reads the daemon catalog + availability state.
  transports/                    How a prompt reaches a model
    cli/                           family.ts (4 CLIs), process.ts (spawn, kill tree), runner.ts (scratch dir)
    api/                           protocol.ts (interface), openai/anthropic/gemini/cloudflare.ts, key.ts (read), secrets-store.ts (write-only), runner.ts
  stored-settings.ts             Reads PromptKit's own settings document, or says why it can't.
  enabled-actions.ts             Keeps every open client told which actions are enabled.
  away-notices.ts                Tells a person who is not looking that their rewrite has ended.
  log.ts                         Logging that never carries a prompt or an output.
  paseo-types.ts                 Paseo types inferred from the server SDK (never imports the client package).
```

Placement rule: whatever doesn't fit a module's one-sentence responsibility belongs to the
module that owns it, or to a new module named after it. No `utils/`, `common/`, `helpers/`.

---

## 3. A single rewrite pass

```text
pill press
  └─ rewrites.start(seat, actionId)            ← source = the Composer's prompt now
       ├─ rpc prompt-kit.rewrite.start ────────► jobs.start(jobId)
       │                                          stored settings ← settings_unreadable
       │                                          run-action: resolveAction ← unknown_action
       │                                                     buildSystemPrompt + buildTaskPrompt
       │                                          engine: resolveTarget ──► resolver (3 paths)
       ◄── limitMs ───────────────────────────────       transports/cli | transports/api
       └─ prompt-kit.rewrite.watch ◄───────────── outcome  output-validator (protected literals, roles, language)
            └─ prompt === source ? setPrompt(rewrite) : keep it as "Rewrite ready"
                                                 ← never auto-sends
```

---

## 4. Action Pack v1 contract

A pack is **data**: JSON, no code, no file paths. Strict schema in
`shared/action-registry/schema.ts`:

| Field | Constraint |
|---|---|
| `schemaVersion` | literal `1`. No v2 branch. |
| `id` | `^[a-z][a-z0-9-]*$`, unique within the barrel; a duplicate id rejects **both** packs |
| `version` | positive integer; used only for logging and display |
| `enabledByDefault` | boolean; the user overrides it via `actionEnabled[id]` |
| `title`, `description`, `icon` | non-empty strings; `icon` is a Lucide name, a wrong name renders blank |
| `context.mode` | `"prompt-only"` |
| `output.mode` | `"replace-composer"` |
| `system`, `task` | instruction text, ≤ 50,000 characters; must **not** wrap itself in `<task>`/`<draft>` |

Fails closed: a broken pack ⇒ absent from `actions.list`, logs `action packs rejected`, other
packs keep working, no default action.

The rewrite contract and the injection boundary belong to Core (`rewrite-contract.ts`,
`wrapper.ts`); packs must not restate or wrap them. The contract fixes the voice for every
action: the output is sent as the author's own words, so it keeps the author's own word for
themself and for the agent, who does what for whom, and never narrates "the user". A pack's `system` holds only what
its action changes. Prompt instructions come from bundled packs or user-authored settings, unlike
`<draft>`, which is untrusted data. Bundled instruction overrides preserve the pack id and
execution modes. Listing and execution resolve through the same effective registry.

---

## 5. RPC

| RPC | In | Out |
|---|---|---|
| `prompt-kit.rewrite.start` | `jobId` (made by the client), `actionId` (regex), `agentId` and `workspaceId` (null where there is no agent), `draftModel?` (what the new agent is set to), `originalPrompt` ≤ 50,000 | `limitMs`, once the target is resolved; the rewrite goes on |
| `prompt-kit.rewrite.cancel` | `jobId` | `stopped`: the model call is aborted, or false when it had already ended; either way its outcome is dropped |
| `prompt-kit.rewrite.seen` | `jobId` | nothing; sent once the person was told in the app. An outcome no app reports seen within 4 s is notified |
| `prompt-kit.rewrite.watch` (subscription) | `jobId` | one event, `ok{rewrittenPrompt, model, durationMs, modelMs}` or `error{code, message}`, then closes |
| `prompt-kit.actions.enabled` (subscription) | nothing | `ready{actions, needsModel, runningEffect}` or `unreadable{error}`, at once and after every settings change |
| `prompt-kit.actions.list` | `customActions`, `actionOverrides` (from settings) | effective bundled + custom actions, including editable instructions and `custom`/`modified` markers, plus `rejected`; switches are **not** applied |
| `prompt-kit.providers` | `cwd?` | daemon catalog + `available` |
| `prompt-kit.api.test` | one endpoint + `secretsDir` | a model list or a coded error |
| `prompt-kit.secrets.write` | `secretsDir`, entry `name`, `value` (null removes) | `ok` or an error message; never a key |
| `prompt-kit.secrets.status` | `secretsDir`, entry `name` | `stored: boolean` or an error message; never a key |

The daemon reads its own settings for every rewrite, so no client read can stop one. The pills
follow `actions.enabled`; the enabled set `E` is computed in `shared/action-registry/enabled.ts`.
`actions.list` gives the settings screen the stored actions with their bundled instructions. A custom action resolves against the
same registry as a bundled one and has no separate path.

Starting a known `jobId` runs nothing again, and an unknown one is answered `job_lost`, so a
client whose start call was cut off can ask what became of it. A cancel holds for a start that
arrives after it, for a minute. The client sends it at once, repeats it until it is answered, and
says "Stopped" only then; past the job's limit it gives up and says it couldn't reach Paseo. A client that Paseo closes can send nothing: its rewrites end by themselves,
within the time limit. Reading the settings has its own 2 s limit and ends with the job's cancel.

---

## 6. Settings (host-scoped, version 1)

`transport` (`cli`|`api`) decides the run path. `modelMode` (`current`|`dedicated`) belongs to
the CLI transport only; the API transport never reads it. The remaining fields follow:

- CLI: `modelMode`, `dedicatedProvider/Model/ThinkingOptionId`, `providerCli` (per-provider
  family override).
- API: `apiEndpoints[]`, `apiEndpointId` + `apiModel` (the model for any agent whose provider
  is not mapped), `apiEndpointByProvider` (a mapped provider sends its agent's own model),
  `secretsDir` (shared by endpoints whose `keySource` is `secrets_file`). Each endpoint reads its
  key from exactly one `keySource`: `env`, `secrets_file` or `none`; there is no fallback.
- Shared: `timeoutMs` (`TIMEOUT_MS.min..max`, default 25,000; a rewrite runs at most
  `TIMEOUT_MS.runCapMs` = 27,000 because the host drops the RPC at 30s — DEF-008), `debugLog`
  (per-rewrite `debug` lines in the plugin log; off ⇒ only `rewrite success` / `rewrite failed`),
  `runningEffect` (whether a running rewrite is highlighted),
  `actionEnabled`, `actionOverrides` (bundled id → validated `system` + `task`; invalid or unknown overrides fail closed), `customActions` (action packs written in Settings, same
  schema as `shared/packs/`; an id that collides with another loaded action rejects both),
  `outputLanguage` (`source` or a loaded id; an unknown id ⇒
  `invalid_selection`).

An API key **never** lives in settings (this document reaches the browser); only the variable
name does; its value is read on the daemon from the selected source only, with no fallback.

---

## 7. Current contract (supersedes proposal-era answers to OQ-1..OQ-8)

| OQ | Decision |
|---|---|
| OQ-1 Pack source | Bundled packs (`shared/packs/`) plus validated custom packs in host settings. No runtime pack-directory or network discovery. |
| OQ-2 Compatibility | A `schemaVersion` other than `1` ⇒ the pack is rejected. Changing the shape means editing schema v1 and every pack at once (hard cut). |
| OQ-3 Identity | One flat namespace; `id` is unique within the barrel; a clash rejects both. |
| OQ-4 Per-pack settings | `actionEnabled[id]` controls visibility. `actionOverrides[id]` edits bundled instructions without creating a new identity. Core rules remain fixed. |
| OQ-5 Pack validity | Strict schema + a 50,000-character limit. No `{{prompt}}` placeholder: Core wraps it itself. |
| OQ-6 Injection | `escapeWrapperDelimiters` lives in Core. |
| OQ-7 Protected literals | The validator runs on `originalPrompt`, independent of the pack. |
| OQ-8 Trust | Instructions come from bundled data or user-authored settings. Draft content remains untrusted input inside Core's wrapper; editable instructions do not remove Core validation. |

---

## 8. Extension points

There are five named extension points, each one directory and one registration step. Details:
`docs/EXTENDING.md`; step-by-step for the two data-only points: `docs/guides/`.

| To add | Touch | Don't touch |
|---|---|---|
| A new action | `shared/packs/<id>.json` + one line in `shared/packs/index.ts` | engine, validator, RPC, settings, UI |
| A new output language | `shared/languages/<id>.json` + one line in `shared/languages/index.ts` | wrapper, handler, settings, UI |
| A new API protocol | `server/transports/api/<protocol>.ts` + `PROTOCOLS` + `API_PROTOCOL_IDS` | resolver, engine |
| A new CLI family | `server/transports/cli/family.ts` + `CLI_FAMILY_IDS` | resolver, engine |
| A new settings field | `shared/settings.ts` + a section under `client/settings/sections/` + `readiness/validation` if it affects the run path | other sections |

---

## 9. Invariants to keep when editing

1. Never auto-send; only replace Composer text that is still what the rewrite started from.
   What a write replaces is kept, so it can be put back.
2. Fail closed: a config/pack/transport error is a coded error; it never falls back to a
   different endpoint, model, or transport.
3. A prompt never enters `argv` or a log; a key never enters settings, logs, RPC, or an error
   message.
4. One registry, one schema version, one rewrite path. No separate branch for any pack.
5. Client and server meet only through `shared/`; the server never imports `@getpaseo/client`.
</content>
