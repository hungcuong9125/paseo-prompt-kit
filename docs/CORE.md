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
index.client.tsx                 Registers pills, the /rewrite command, panel and Settings screen; no DOM → pill opens a sheet.
index.server.ts                  Registers settings and the six RPCs; the daemon's composition root.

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
    wrapper.ts                     Core's injection boundary: <task>/<draft> + escaping;
                                   inserts "Output language: …" into <task> for the chosen language, else the draft's own.
  settings.ts                    Host-scoped settings schema + the TIMEOUT_MS constants.
  rpc.ts                         The six RPC contracts: rewrite, actions.list, providers, api.test, secrets.write, secrets.status.
  api-protocol.ts                The list of API protocols and the schema for one endpoint.
  cli-families.ts                The list of CLI families + the rule for inferring a family from a provider id.
  protected-literals.ts          Extracts literals that must survive a rewrite unchanged.

client/                          The app-side contribution
  composer-bridge/               Binds rewrite access to the target Composer
    adapter.ts                     Platform-neutral interface.
    dom.ts                         Selector + visibility check along the ancestor chain.
    web.ts                         DOM implementation for Desktop/Web.
    fiber.ts                       Native: finds the Composer's MessageInputRef for an agentId via the React tree (replaceText also updates the live state).
    effect.ts                      "Rewriting…" effect: dims the field + sweeps a light beam, removed on completion.
  pills/                         One pill per live agent, and the guarded rewrite path
    agent-pills.ts                 Registers/removes pills per agent directory; pill shape follows set E.
    rewrite-runner.ts              run(): Composer → RPC → replaces text if the snapshot still matches;
                                   runText(): text → RPC → inserts into the Composer if it is still empty.
  commands/rewrite-command.ts    The /rewrite <prompt> command, workspace scope (new seat, agentId null); Desktop/Web only.
  sheet/rewrite-sheet.tsx        The pill's popover on mobile: opens by reading the Composer and rewriting at once; Send sends + clears the Composer; ✕ leaves everything as it is.
  actions/enabled.ts             Set E: actions that are loaded and enabled by the user; at most MAX_ENABLED_ACTIONS (6).
  icon.ts                        The plugin's single icon.
  settings/                      The Settings screen (feature folder)
    settings-screen.tsx            Composition root: status bar + sections in order.
    draft.ts                       Draft hook: functional patches, save by revision, discard, epoch.
    readiness.ts                   Pure: whether rewrite can run, through which path, and why not.
    validation.ts                  Pure: why saving is blocked (timeout, endpoint, mapping).
    selection.ts                   Pure: checks the dedicated/API selection (shared with the runner).
    read-settings.ts               Reads settings via host RPC for code outside the React tree.
    api-endpoints.ts               Endpoint presets + validateEndpoint.
    model-filter.ts                Pure: narrows model options for the Filter models row.
    action-samples.ts              Sample packs the Custom actions editor starts from.
    custom-actions.ts              Pure: editor JSON → a stored pack (parse, id checks, switch bookkeeping).
    settings-saved.ts              In-client signal after a Save; pills re-read their enabled set on it.
    sections/                      One file per section, shown based on Transport/Model source
      actions-section.tsx
      bundled-prompts-section.tsx
      custom-actions-section.tsx
      engine-section.tsx
      dedicated-model-section.tsx
      api-endpoint-section.tsx
      advanced-section.tsx
    ui/                            Three small primitives outside the host kit: tokens, Button, Notice, StatusBar

server/                          The daemon-side contribution
  rewrite-engine/                Runs one resolved rewrite and returns a validated result
    engine.ts                      resolveTarget → transport → validateRewriteOutput under one deadline.
    deadline.ts                    Owns cancellation across asynchronous rewrite phases.
    handler.ts                     The `prompt-kit.rewrite` RPC: resolves the action, logs no content.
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
  log.ts                         Logging that never carries a prompt or an output.
  paseo-types.ts                 Paseo types inferred from the server SDK (never imports the client package).
```

Placement rule: whatever doesn't fit a module's one-sentence responsibility belongs to the
module that owns it, or to a new module named after it. No `utils/`, `common/`, `helpers/`.

---

## 3. A single rewrite pass

```text
pill press
  └─ rewrite-runner.run(actionId)
       ├─ composer-bridge.readText()            ← requires unambiguous workspace/agent evidence on web
       ├─ read-settings + CLI selection checks  ← API routing remains authoritative on the server
       └─ rpc prompt-kit.rewrite ──────────────────────────────────────────────┐
                                                                               ▼
                                            handler: resolveAction(actionId) ← unknown_action
                                                     buildSystemPrompt (contract + pack) + buildTaskPrompt (wrapper)
                                            engine:  resolveTarget ──► resolver (3 paths)
                                                     transports/cli | transports/api
                                                     output-validator (protected literals, roles)
       ┌───────────────────────────────────────────────────────────────────────┘
       ├─ isActive() && readText() === snapshot   ← bound identity, visibility or text changed → leave it alone
       └─ composer-bridge.replaceText + focus     ← never auto-sends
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
| `prompt-kit.rewrite` | `actionId` (regex), `agentId` (null on a draft), `workspaceId`, `originalPrompt` ≤ 50,000, `settings` (a snapshot; host 0.8.0 doesn't let the server read settings) | `ok{rewrittenPrompt, model, durationMs}` or `error{code, message}` |
| `prompt-kit.actions.list` | `customActions`, `actionOverrides` (from settings) | effective bundled + custom actions, including editable instructions and `custom`/`modified` markers, plus `rejected`; switches are **not** applied |
| `prompt-kit.providers` | `cwd?` | daemon catalog + `available` |
| `prompt-kit.api.test` | one endpoint + `secretsDir` | a model list or a coded error |
| `prompt-kit.secrets.write` | `secretsDir`, entry `name`, `value` (null removes) | `ok` or an error message; never a key |
| `prompt-kit.secrets.status` | `secretsDir`, entry `name` | `stored: boolean` or an error message; never a key |

The pill menu is built from `actions.list`, no static import. The enabled set `E` is computed
on the client (`client/actions/enabled.ts`). Custom actions live in settings
(`customActions`) and reach the daemon in the rewrite RPC's `settings` snapshot; the handler
resolves `actionId` against the same registry, so a custom action has no separate path.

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

1. Never auto-send; only replace Composer text while the snapshot still matches and the pill is
   still active.
2. Fail closed: a config/pack/transport error is a coded error; it never falls back to a
   different endpoint, model, or transport.
3. A prompt never enters `argv` or a log; a key never enters settings, logs, RPC, or an error
   message.
4. One registry, one schema version, one rewrite path. No separate branch for any pack.
5. Client and server meet only through `shared/`; the server never imports `@getpaseo/client`.
</content>
