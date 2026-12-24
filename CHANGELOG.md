# Changelog

## 0.9.2 - 2026-12-25

You see at once that a rewrite is running, and Settings no longer sends you back to the top to save.

### Added

- **The running button turns green**, with PromptKit's star and a soft light passing over it, on
  phone, desktop and web. It is the same at a running agent, at the first prompt of a new agent or
  workspace, and in the panel that shows the wait. On a device that asks for less motion the light
  stands still.
- **A switch for it**: Settings, Appearance, **Highlight a running rewrite**. It is on by default.
  Off, the button stays grey and shows a small spinner, as in 0.9.1.
- **On a phone, the New workspace screen says "Rewriting…"** while a rewrite runs and the model
  sheet is closed.

### Changed

- **Switches in Settings and Output language take effect at once**, without **Save**. The row says
  **Saved.** If it could not be saved, the control goes back and the row says why.
- **Save and Discard appear right under what you are editing**: a prompt, the rewrite engine with its
  models and endpoints, or the timeout. Each is saved by itself. The bar at the top reports whether
  the stored settings are ready, and names the sections with unsaved changes.
- **Adding or editing a prompt of your own takes one Save.** There is no **Apply** any more, and an
  open prompt no longer holds back other settings.
- If another open Paseo app saves while you are editing, your edit can still be saved unless both
  changed the same part. Before, it could only be discarded.

### Fixed

- A timeout or endpoint changed in another open Paseo app now also shows in the text field here.
- An API key you typed but did not store yet stays in its field when you save the endpoint.

### Known limits

- If you send or clear the first prompt of a new workspace on a phone while its rewrite still runs,
  "Rewriting…" can stay on that screen until the rewrite ends.

## 0.9.1 - 2026-12-25

A new page in Paseo's plugin directory. The plugin works the same as 0.9.0.

- PromptKit has an icon, four pictures drawn from its own screens, and an overview that describes
  the current version instead of the removed `/rewrite` command.

## 0.9.0 - 2026-12-24

This version rewrites in place on phone, desktop and web through Paseo's own Composer. It needs
**Paseo 0.21.2 or later**, on the daemon and in every app.

### Added

- **Rewrite in place on the phone too**, with **Stop**, **Undo** and **Redo**. The rewrite lands in
  the Composer; edits you make to either version are kept.
- **Rewrite the first prompt** of a new agent tab or a new workspace, before there is an agent.
  The rewrite is offered only at the prompt it was made from.
- **Read** shows a long rewrite and its original at reading size, one tab each. **Last rewrite**
  keeps both within reach after you send to a running agent, until you write the next prompt. The
  bin there deletes both, and the pill goes away; the text in the Composer stays.
- **Write on after a rewrite and rewrite it all.** **Rewrite** comes back as soon as you change the
  text, and takes everything in the Composer. **Undo** gives back the text from before the press.
- **A rewrite outlives the screen it was started on.** Open another agent, lose the connection or
  close the app: the daemon finishes it, and Paseo picks it up when it is back.
- **You are told once when a rewrite ends**: by a message if another screen of Paseo is open, by a
  notification if Paseo is closed, in the background or behind another window. The notification
  shows the agent's title; PromptKit adds nothing of your prompt to it.
- **On this device**, at the end of PromptKit's settings: the last 20 prompts with their rewrites
  are kept on the device for a week, so Undo works after the app was closed. **Clear** removes
  them at once.

### Changed

- With several actions enabled, **Rewrite** asks which one and marks the one used last.
- Text you type while a rewrite runs is never overwritten: the rewrite waits behind
  **Rewrite ready**.
- When a rewrite fails or its answer is refused, a message says why at once, and **Try again**
  stands beside the Composer.
- A saved settings change reaches every open Paseo app at once.

### Removed

- The `/rewrite` command: write the prompt and press **Rewrite**, or **Rewrite prompt** where
  there is no agent yet.
- The phone sheet with its own **Send**: the rewrite now lands in the Composer itself.

### Known limits

- On a phone, a picture opened full screen, a full-screen diagram, the list of hosts and some menus
  cover Paseo's messages. If a rewrite ends while one of them is open, the message can be gone
  before you close it, and no notification follows. The rewrite is not lost: the buttons at the
  Composer you started it from show it.

## 0.8.2 - 2026-12-23


### Fixed

- Settings: the editor of a bundled prompt has the same margin as the rows around it, instead of
  touching the edges of its card.

## 0.8.1 - 2026-12-23

Documentation only. The plugin's code is the same as in 0.8.0.

- The README is rewritten: what PromptKit does, install, first use, the five prompts, settings,
  keys and limits, with an English example.
- The long reference moved to [docs/SETTINGS.md](docs/SETTINGS.md),
  [docs/API-KEYS.md](docs/API-KEYS.md) and [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## 0.8.0 - 2026-12-23

This version changes the default prompt for everyone and fixes rewrites that turned people's
roles round. It removes nothing.

### In pictures

These are the plugin's own screens, drawn by the code of this version on a page outside the Paseo
app, with invented text. The app's frame around them is simplified: the edge of the mobile sheet
differs a little on a real phone. The rewrite is a real answer from `qwen/qwen3.8-27b`, recorded
with this version's prompts and replayed to the screen.

**Five prompts, each with its own switch.** Only General is on until you switch on another; here
Review was just switched on and waits for **Save**.

![The Actions list in Settings: General and Review are switched on; QA check, Hand over and Short and direct are off](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/0.8.0/prompt-switches.png)

**A rewrite keeps the people.** Left, the draft; right, the text after pressing General.

![A handover before and after General: the agent still fixes the export, and Sam still sends the test results to the agent](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/0.8.0/english-before-after.png)

**Your own General is kept until you reset it.** An edited General says "Default · Modified".

![The Prompts list with General marked Default · Modified and its editor open on a person's own instructions](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/0.8.0/reset-edited-general.png)

At the end of that editor is **Reset to bundled default**. The first press asks you to confirm;
nothing is stored until **Save**.

![The end of the same editor: the last of the read-only core rules, then Reset to bundled default and Close editor](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/0.8.0/reset-to-default.png)

### The default prompt changed

- **General no longer turns every draft into a work order.** Before, it restated the draft as an
  instruction, added working steps and ended with a "done" check, whatever the draft was. Now it
  first sees what each part of the draft is, and keeps it that: a handover stays a handover, a
  question stays a question, news and promises stay statements from the same person. A draft
  that is already clear comes back almost unchanged and about as long as it was. One or two
  sentences of careful practice are added only to a request that changes code or files.
- **If you edited General yourself, your edit is kept and still used.** To get the new default:
  **Prompts → General → Edit → Reset to bundled default**, confirm, then **Save**. Copy your own
  text out first if you want to keep it. The new shared rules below apply under an edited
  General too.

### Fixed

- **A rewrite keeps who speaks to whom.** Your own word for yourself and for the agent, who does
  what for whom, who receives each report and who promised what now survive a rewrite, under
  every prompt. This matters most in languages where "I" and "you" are terms of address: with
  the old prompts, "I will cover for you" could come back as "you will cover for me".
- **In a Vietnamese draft, a rewrite that still swaps the people is refused.** If the model replaces
  your word for yourself, turns round who does something for whom, or sends a report to someone
  your draft sends nothing to, PromptKit keeps your draft and says why in one line; press the
  control again to retry. This check reads Vietnamese only, and it does not catch an instruction
  turned into a promise.
- **A rewrite stays in your draft's language**, or in the output language you chose. An answer
  clearly in another language is refused and your draft is kept. When PromptKit cannot tell the
  draft's language (a very short draft, or a language outside the bundled eight), it names none
  and leaves the choice to the shared rules.
- **Output languages no longer retranslate a draft already in that language**; they edit it and
  keep its own words for people.
- Checking a rewrite no longer slows down on a very long draft.
- Settings: an API key or account ID you typed but did not save is now cleared when you switch
  endpoint or change its Protocol, Base URL, key or account ID variable, or Secrets directory, so
  it can no longer be stored under another endpoint. The stored-key status now always describes
  the endpoint on screen.
- The Thinking level chosen for a Claude model now takes effect in Provider CLI rewrites,
  including Off. Ultracode runs at Extra High effort, since a rewrite uses no tools.
- A pi rewrite that failed once, retried by itself and then succeeded is reported as a success.
- A Codex rewrite that times out no longer fails other Codex rewrites running at the same time.
  This removes the limitation noted in 0.7.0.
- **Debug log** no longer contains any text from your draft or the model's answer, so it can be
  shared in a bug report. A refused answer is logged as a `reason=` with the kind and count of the
  protected literals it lost instead of clipped pieces of them, rate-limit headers keep only
  limits and times, and provider request ids are no longer logged. The setting's hint and the
  README now describe what is written.

### Added

- **Four more prompts, each with its own switch in Settings, off by default:** **Review** (ask
  for an evidence-based review, report only), **QA check** (ask the agent to try the work for
  real and report what happened), **Hand over** (hand work to the agent while you are away, with
  who does what and who reports to whom), **Short and direct** (say the same in fewer words).
  Switch one on under **Actions**; with two or more on, the control becomes a menu. Up to six
  can be on.
- General now has a switch like every other prompt, instead of "Always on".

### Changed

- The sample **Review** is now the bundled Review prompt, and the sample "Session handoff" is
  renamed **Handoff note**, since it asks the agent to write a note. Copies you already saved
  are unaffected.
- The Cloudflare preset's **Account ID** variable is now prefilled `CLOUDFLARE_ACCOUNT_ID`; the
  earlier prefill was misspelled. A Cloudflare endpoint you already saved keeps the name stored
  with it: rename your variable and edit the Account ID row to match.

### Known limits

- When a rewrite is translated into another output language, a sentence can go missing. Seen
  every time with one Vietnamese handover draft translated into Korean on `qwen/qwen3.8-27b`;
  Japanese and English kept every sentence of the same draft. Read a translated rewrite against
  your draft before sending it.
- If you already saved a prompt of your own under the id `review-work`, `qa-check`, `hand-over`
  or `short-direct`, neither it nor the new bundled prompt loads and Settings shows
  "Not loaded: <id>". Nothing is deleted: give your prompt another id and save to get both.
- The interface is unchanged in this version apart from the longer Actions list.

## 0.7.0 - 2026-10-09

### Added

- Edit bundled **General** instructions directly in Settings, with a **Modified** marker,
  Save/Discard and a confirmed reset of only that prompt. Core rules stay visible and read-only.
  Instruction overrides keep the existing action identity and schema version `1`.
- Regression coverage for editable prompts, Composer identity changes, async lifecycle races,
  HTTP body deadlines, Codex startup deadlines, credential echoes and concurrent secret writes.
- Behavioural eval cases for every demo sample, including delegated planning, diagnosis-only
  requests, review without fixes, requirement strength and handoff unknowns. Model calls remain
  opt-in; fixture checks alone do not establish live model quality.

### Changed

- **Default prompts** and **Custom actions** now share one **Prompts** card: General first,
  saved custom prompts next, and **Add prompt** last. Editing General no longer requires a copy
  or adds a second menu choice. Existing custom prompts are not deleted or merged automatically.
- All six demo samples revised: Blank template runs safely without placeholders; Find the cause
  asks for plausible, evidence-backed hypotheses without a quota; Plan first preserves delegated
  choices while retaining its approval gate; Review asks for evidence rather than invented
  findings; Testable requirements preserves obligation strength without inventing criteria;
  Session handoff requests observed results and unknowns without a fixed number of steps.
  Saved custom prompts are independent copies and are not overwritten by a sample update.
- Shared injection and output instructions remain owned by Core instead of repeated in each
  sample. All samples still use the same registry, wrapper and rewrite engine.
- Codex keeps a warm process but uses a fresh ephemeral thread for every rewrite, rather than
  carrying drafts across turns. Startup is deadline-bound. A timeout closes the shared process
  and may fail other concurrent Codex rewrites; complete tool isolation still needs live verification.
- Debug traces record response/output sizes instead of HTTP bodies or CLI output excerpts;
  HTTP diagnostics redact known request credentials and account identifiers before truncation.
  CLI failures use fixed messages instead of forwarding raw provider errors, stderr or spawn
  exceptions to the UI or trace; exit codes remain available.
- README documents the unified editor, sample purposes, one-click behaviour, persistence and
  current limitations. Configuration readiness is not a provider-generation health check.

### Fixed

- Action enablement ignores inherited JavaScript object properties on both the client and
  daemon, so an action named `constructor` no longer bypasses its disabled default. Renaming
  such an action no longer copies an inherited function into the saved switch map.
- A newly added custom action stays off when the enabled-action limit is reached, even if the
  settings already contain an enabled switch for that ID and the new pack defaults to off.
- The CLI budget regression test uses a fixed clock instead of assuming asynchronous setup
  consumes zero milliseconds. Runtime deadline handling is unchanged.
- The settings pre-save check rejects duplicate API endpoint IDs. Previously, the per-endpoint
  edit check excluded every entry sharing the edited ID, allowing duplicates through. Regression
  coverage reproduces the failure and verifies that distinct endpoint IDs remain accepted.
- Web rewrites stay bound to their starting Composer and require matching identity evidence
  before applying output; entry points share a busy lock for the same field. A delayed settings
  read no longer recreates a pill for an agent that was removed.
- HTTP timeout covers reading the response body, not only receiving headers; responses are
  capture-limited. Malformed model lists fail instead of masquerading as an empty valid list.
- Valid API provider mappings are no longer blocked by client checks of an unused default model.
- Discard closes prompt editors; failed saves retain instruction edits. Endpoint test results
  are ignored when their configuration changed, and other clients periodically refresh pills.
- Mobile sheet Send does not clear a newer Composer draft.
- Secret-file writes through the same plugin process are serialized by resolved path, preventing
  lost updates between those requests. External writers and separate processes are not locked.
- Output validation rejects a Vietnamese rewrite preface unless already present in the draft.

## 0.6.0 - 2026-09-29

### Added

- Custom-action samples rebuilt from the PromptKit library's protocols: **Find the cause** (root
  cause with evidence, hypotheses kept apart from confirmed causes), **Plan first** (plan, open
  questions, then wait for approval), **Review** (each finding disproved before it is reported),
  **Testable requirements** (the author's must / should / may kept as written) and **Session
  handoff**. They replace Execution brief, Review request and Make concise, which duplicated
  General or added nothing a model does not already do.
- A behavioural eval: `tests/eval` holds drafts with checks on what a model returns (roles and
  voice, questions, literals, injection text, constraint strength, approval gates). The unit suite
  proves every check can pass and fail; `tests/integration/rewrite-eval.test.ts` runs them against
  a real endpoint when `PASEO_LIVE=1` and `PASEO_EVAL_*` name a cheap model.
- Output languages 日本語, 中文, 한국어, Español, Français and Deutsch ship alongside English and
  Tiếng Việt; each is one JSON file under `shared/languages/`.
- Eval cases for a Japanese draft, a Chinese draft, mixed Vietnamese-English and
  Japanese-English drafts, and both directions of the Output language setting; the runner passes
  a case's output language into the task the model sees.
- The `rewrite success` log line carries `modelMs` next to `durationMs`: the time of the model
  call alone, so a slow rewrite is blamed on the endpoint or on the plugin without the debug log.

### Changed

- `General` and every custom-action sample are written in English, examples included. The
  Vietnamese verbs and examples that every user paid for on each rewrite are gone; the rewrite
  follows the draft's language through Core's contract, and the examples say so. One last
  example mixes Vietnamese and English on purpose, because a rule alone did not keep a small model
  in the draft's language for a mixed draft; measured with the new eval cases.
- Core's language rule names how to pick a mixed draft's language: the one its verbs and
  connecting words use, not its technical terms.
- Core's rewrite contract now carries the rules every action shares: keep each participant's
  identity and role, and never invent facts. `General` and the samples no longer repeat them.
- Every rewrite now avoids machine-written tells: no em dash the draft does not use, no
  "Certainly!" or "I'd be happy to", no closing offer of help.
- `General` keeps the order of the author's steps and every stop, wait or ask-first gate, puts the
  done check after the last step, and tells the agent to report unrelated problems it notices
  instead of fixing them. Its closing self-check is shorter.

## 0.5.8 - 2026-09-27

### Added

- **Debug log** switch under Settings → Advanced. Off, the plugin log keeps one line per rewrite
  (`rewrite success`, or `rewrite failed` with the error code, transport and duration; the old
  `rewrite start` line is gone). On, every rewrite also writes `debug` lines tagged with one
  `request=` id: resolved target, CLI command line with exit code, timing and stdout/stderr
  excerpts, or HTTP URL, status, rate-limit headers and a body excerpt. Keys and Cloudflare
  account ids are never written. README has a new **Reporting a bug** section.
- README notes how to keep text exactly as written: wrap it in backticks or a fenced block, or
  attach long material as a file and refer to it.

### Changed

- `codex` rewrites run on a warm `codex app-server` instead of one `codex exec` per rewrite.
  codex keys the prompt cache by thread, so reusing a thread that already carries the rewrite
  rules takes a rewrite from about 7 s to 2.4–3 s after the first one (measured with
  `gpt-6-luna`, low effort). A thread serves one model and one set of rules, runs at most 8
  rewrites and is dropped; concurrent rewrites get their own thread; a timed-out rewrite is
  interrupted and its thread dropped. Threads live in memory only, and the server stops after 10
  idle minutes or with the plugin.

### Fixed

- A short rewrite through Groq no longer fails with HTTP 429 "Request too large ... output tokens
  per minute (OTPM)". The `openai` protocol sent no output limit, so Groq reserved its own output
  estimate, which a free tier's 1000-token OTPM limit rejected even for a short draft. It now
  sends `max_completion_tokens` sized from the draft (256 plus about 1.5 times the draft's tokens,
  at most 8192). The `anthropic` protocol uses the same size for `max_tokens` instead of a fixed
  4096, which Anthropic also reserves against the per-minute output limit.
- `codex` and `opencode` rewrites now run under the rewrite rules. Both families dropped the
  system prompt, so the model saw only the task and the draft: nothing kept the author's voice,
  the literals or the output-only shape. `codex` gets it as the thread's developer instructions;
  `opencode` gets an inline agent through `OPENCODE_CONFIG_CONTENT` with every tool off.
- A rewrite the model cut off at its output token limit is refused with `api_bad_response` (API)
  or `generation_failed` (CLI) instead of reaching the Composer half-written.
- A slow rewrite now ends with PromptKit's own timeout message instead of Paseo's bare
  "Plugin RPC timed out". The daemon drops a plugin call at 30 s while the default timeout was
  90 s; a rewrite now stops at 27 s whatever the setting says, and the default is 25 s.
- The `claude` CLI starts faster and more predictably: it runs with no tools, without your MCP
  servers, hooks and skills, and without saving a session. Loading those on a cold start could
  push `claude-haiku-4-5` past the 30 s cap.
- CLI failures now name their real cause. `opencode` exited 1 with an empty stderr; `pi` exited 0
  after a failed request; `claude` could end with an `error_*` subtype; `codex` hid the provider
  error behind "Reading prompt from stdin...". Each is now read from the CLI's own output (for
  codex, the failed turn's message), and a CLI that prints no answer names itself and its stderr.

## 0.5.7 - 2026-09-25

### Added

- The PromptKit pill now shows a rewrite's progress: **Rewriting...** with a purple border,
  label and icon while a request is in flight, then **Rewritten** in green for 2 seconds once
  the Composer holds the result. Both the pill and `/rewrite` drive the same status, so a
  `/rewrite` run colors every pill in the workspace since it has no single agent to target.

## 0.5.6 - 2026-09-25

### Fixed

- **General** no longer turns a question into an instruction. A draft such as "did you already
  run the migration? does billing need anything else?" kept only the imperative reading and
  dropped the question; the rewrite now keeps a question a question, states it clearly, and
  never appends steps or a "done" check to it. Draft parts that do ask for an action are still
  turned into clear instructions as before.

## 0.5.5 - 2026-09-23

### Fixed

- The **Groq** preset is back in the API endpoint list: OpenAI-compatible,
  `https://api.groq.com/openai/v1`, key variable `GROQ_API_KEY`, listed A–Z between Google Gemini
  and Local server. 0.3.1 removed it by mistake; Groq was only meant to stop being the example
  in the documentation, which still uses Gemini.
- Mobile sheet: with several enabled actions, the action buttons now sit in two equal columns.
  A lone button on the last row keeps its column's width instead of stretching past it.

## 0.5.4 - 2026-09-23

### Fixed

- A failed Provider CLI run no longer replaces the Composer text with the CLI's error. A Claude
  Code result flagged `is_error` (for example "Failed to authenticate: OAuth session expired")
  used to be taken as the rewritten prompt; it is now refused with the CLI's reason. Any CLI run
  that exits with a non-zero code or a signal is refused too, naming the first line of its
  stderr.

### Changed

- README: a shorter introduction that names all three rewrite paths, a **General action** section,
  the mobile sheet with several actions, Custom actions as its own Settings entry, the current
  **Store API key** row names, and `invalid_model` in the API failure codes. Repeated sentences and
  stale lines were removed.
- Examples in the README, code comments and tests use generic provider and model names
  (`pi`, `codex`) instead of names from one machine's setup.

## 0.5.3 - 2026-09-23

### Added

- README: **Install from npm** section with `paseo plugin add npm:paseo-prompt-kit`, now the
  recommended install. No code changed.

## 0.5.2 - 2026-09-23

### Changed

- Packaged for npm as `paseo-prompt-kit`: `package.json` is no longer private and carries the
  package name, keywords, author, homepage, repository and bugs links. The plugin id stays
  `prompt-kit`; no code changed.

## 0.5.1 - 2026-09-23

### Added

- **Custom actions** in Settings: write your own action as action-pack JSON in a text box on the
  settings screen. **Add** opens a sample to edit (Blank template, Plan first, Review request,
  Make concise, Copy of General, Execution brief, or a copy of one of yours); **Apply** checks
  it against the pack schema and rejects an id another action uses; **Save** stores it in the new `customActions` setting. A
  custom action runs through the same registry and rewrite path as the bundled ones.
- On mobile, with two or more actions enabled, the sheet shows one button per action and waits
  for a choice instead of rewriting with the first one.

### Changed

- The bundled action is renamed from **Improve prompt** to **General**, the title the pill,
  its menu and Settings show; its id stays `general`. It is the only bundled action.
  **Execution brief** is no longer bundled; it is a sample under Custom actions, and a saved `actionEnabled.brief` switch no longer applies.
- At most 6 actions can be on: further switches are locked with a note, a new custom action
  starts off when the set is full, and Save is blocked above the limit.
- A lone action shows as **Always on** instead of a switch.
- The Composer pill follows a Save at once: it turns into a menu, back into a direct button,
  disappears or comes back as the enabled set changes, instead of keeping the shape it had when
  the agent appeared.
- `prompt-kit.actions.list` takes the caller's `customActions` and returns each action marked
  bundled or custom, plus the packs it rejected.

## 0.5.0 - 2026-09-23

### Added

- **Execution brief** action (off by default): the draft as labelled parts — goal, context,
  constraints, approach and done when — with labels in the draft's language.
- A rewrite contract owned by Core, placed ahead of every action's instructions: the rewritten
  text is sent as the author's own words, so it keeps the author's first person, speaks to the
  agent directly, keeps the draft's register, and never refers to the author as "the user".

### Changed

- The default action is now `general` (**Improve prompt**) instead of `coding`. It turns the
  draft into a clear instruction: the concrete action, each constraint made checkable, the
  working steps for that kind of task (find the cause before changing code, follow how the
  codebase already does it, keep the change scoped), and how the agent knows it is done. It
  never invents files, numbers, requirements or decisions, and keeps each constraint at its
  original strength. A saved `actionEnabled.coding` switch no longer applies.
- The draft reaches the model inside `<draft>` instead of `<user_prompt>`. The output language
  instructions translate every sentence, verbs and connecting words included, in the author's
  own voice, while established technical terms may stay; a mixed-language draft is written in
  its main language. The rewrite adds no quotation marks the draft did not have.
- Action packs carry only what their action changes; the injection boundary, literal, language
  and output rules now live in Core's contract.

## 0.4.0 - 2026-09-23

### Added

- Cloudflare Workers AI as a Direct API protocol and preset: `POST
  <base>/accounts/<account id>/ai/run/@cf/...` with a bearer token (`CLOUDFLARE_AUTH_TOKEN`),
  `result.response` as the answer, and **Test** listing the account's text-generation models.
  `max_tokens` is sent as 2048 so the service's 256-token default cannot truncate a rewrite.
- **Account ID** row for Cloudflare, above Key variable, prefilled `CLAUDFLARE_ACCOUNT_ID`. It
  names the variable holding the account id, read from the endpoint's Key source like the token,
  so `secrets.json` can hold both. With `secrets.json`, the account id can be stored from
  Settings the same write-only way as the key.
- A **Filter models** row above Model, in the Dedicated model and API endpoint sections, narrows
  the Model dropdown by name or id when the list has more than 8 models. The saved model always
  stays listed. The dropdown itself is the host's (220 px, no search), which plugins cannot
  widen or search.

### Changed

- The endpoint list is sorted A–Z across presets and saved custom endpoints, with
  **Custom endpoint…** last; a saved custom endpoint shows its protocol after the name.
- The Model field's hint shows a model id of the endpoint's own protocol instead of always a
  Gemini one.
- The write-only storage rows are named after what they store: **Store API key** /
  **Remove stored API key**, and **Store Account ID** / **Remove stored Account ID** for Cloudflare.

### Fixed

- The Key source hint, the missing-variable message and README claimed that Paseo opened from
  Finder has no shell variables. Paseo Desktop does read the login shell's environment, but only
  once, at start; they now say that a variable added later needs Paseo quit and reopened.

## 0.3.1 - 2026-09-23

### Added

- **Key source** per API endpoint — `Environment variable`, `secrets.json` or `No key` — chosen
  in the API endpoint section. The daemon reads the key from that source only.
- `docs/templates/secrets.template.json`: a starting `secrets.json` holding several keys, with
  copy and `chmod 600` steps in README → API keys.
- A successful **Test** names the source the key was read from.
- Examples use Google Gemini with `gemini-2.5-flash-lite`.
- Optional **API key** field for endpoints whose Key source is `secrets.json`: **Save** writes
  that one entry to `secrets.json` on the daemon (`0600`, atomic, other entries kept) and
  **Remove stored key** deletes it. Write-only — the screen only shows whether a value is stored.
  README warns that the key crosses the Paseo connection once and recommends an environment
  variable or editing `secrets.json` by hand first.
- `prompt-kit.secrets.write` and `prompt-kit.secrets.status` RPCs; neither returns a key.

### Changed

- **Secrets directory** moved from Advanced into the API endpoint section and appears only for
  endpoints whose Key source is `secrets.json`. It is shared by all of them.
- Endpoint presets are OpenAI, Anthropic, Google Gemini, OpenRouter and Local server, in that
  order. The Groq preset is removed; an existing Groq endpoint keeps working as a custom
  endpoint, and a new one is added through **Custom endpoint…** with protocol OpenAI-compatible.
- Breaking: the settings field `secretsFile` is now `secretsDir`; a custom directory must be
  entered again.
- Breaking: an endpoint saved without `keySource` reads its key from the environment. Switch it
  to `secrets.json` if it relied on that file, or to `No key` for a local server with an empty key
  variable.

### Fixed

- The environment silently won over `secrets.json`: with a key in both, the file's value was
  never used and nothing said so. Each endpoint now reads exactly one source, with no fallback.
- A missing key reported one generic message; it now says whether the variable is unset, the
  file is missing, the entry is absent, the file is malformed, or the directory is invalid.
- A secrets directory written as `~/…` was not expanded, and a relative one was resolved against
  the daemon's working directory. `~/` is now expanded and a relative path blocks Save.
- An endpoint that needs a key could be saved with an empty key variable and failed only at
  rewrite time; Save is now blocked with the reason.

## 0.3.0 - 2026-09-23

### Added

- Direct API rewrite transport: post straight to an OpenAI-, Anthropic-, or Gemini-shaped
  endpoint (OpenAI, Anthropic, Google Gemini, OpenRouter, a local server, or any compatible
  gateway) instead of spawning a CLI, with an endpoint editor and a **Test** button in Settings.
- Output language selection (`Same as the prompt` / `English` / `Tiếng Việt`), user-extensible
  by dropping one JSON file under `shared/languages/` — see `docs/guides/output-languages.md`.
- The `/rewrite <prompt>` slash command, usable on a draft Composer before an agent exists.
- The PromptKit sheet: a mobile bottom sheet that opens pre-filled with the Composer's text,
  rewrites at once, and offers Rewrite-again / Send / close, reaching the native Composer
  through the app's React tree since mobile has no DOM.
- The Action Pack extension point: an action is one bundled JSON file under `shared/packs/`,
  documented in `docs/CORE.md`, `docs/EXTENDING.md`, and `docs/guides/action-packs.md`.
- `prompt-kit.actions.list` and `prompt-kit.api.test` RPCs.

### Changed

- Rewrite transport: replaced the temporary background agent with a headless call to the
  provider's own CLI — no tab, no agent, no archive, and the primary conversation never gains a
  turn.
- Settings screen: full redesign — a status bar (readiness + Save/Discard), ordered sections,
  and a draft/patch model instead of saving each field immediately.
- `CLI per provider` and `Endpoint per provider` now list only the providers you've mapped, plus
  an Add row, instead of every provider the daemon knows about.
- Minimum Paseo version raised to `>=0.9.0` (`paseo-plugin.json`), required for the mobile sheet
  and the `/rewrite` command.
- Settings menu entry renamed from "PromptKit" to "Settings".
- `Model source` is now a Provider CLI setting only. Direct API always shows a **Model** row in
  the API endpoint section and ignores `modelMode`; a provider mapped under Advanced still
  sends its agent's own model.
- Rewrite engine rows: the hint stops short of the dropdown, so the text and the control read
  as two separate columns on wide layouts.

### Fixed

- Composer detection now treats a hidden (`display:none`) ancestor as not visible, instead of
  finding a stale, off-screen Composer.

## 0.1.0 - 2026-09-21

Initial public release: one bundled action (`Improve coding prompt`), the `PromptKit` pill,
Desktop/Web only, rewriting through the current agent's own provider CLI or a dedicated
provider/model you pick in Settings.
</content>
