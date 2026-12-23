# PromptKit

PromptKit is a Paseo plugin that rewrites the prompt in your Composer before you send it. It adds a `Rewrite` pill above the Composer of a running agent, and an entry beside the first prompt of a new one, on phone, desktop and web. The rewrite replaces the Composer text in your own voice — first person, speaking to the agent — and keeps your language and every protected literal (URLs, absolute paths, shell commands, code blocks, model and tool names).

![PromptKit rewriting a prompt in the Paseo Composer](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/promptkit-promo.gif)

The rewrite runs one of three ways, chosen in Settings: the agent's own provider CLI with the model the Composer shows (the default), a provider CLI with a model you pick, or a direct request to an API you configure (OpenAI, Anthropic, Google Gemini, Cloudflare Workers AI, or anything speaking one of those protocols). A CLI runs headlessly in a temporary directory — no Paseo agent, no tab, no archive, no saved session — so your conversation never receives a rewrite turn.

See [CHANGELOG.md](CHANGELOG.md) for release notes. Version **0.8.0** keeps who speaks to whom in a rewrite, changes the default prompt and bundles four more prompts to switch on.

## Rewriting a prompt

Write in the Composer of a running agent. A `Rewrite` pill appears above it.

- **Press `Rewrite`.** With several actions enabled, choose one; the one used last is marked. A wait of more than two seconds shows its seconds and a **Stop** pill. Press the waiting pill itself for the time limit, how long a rewrite usually takes, and Stop at any moment.
- **The rewrite lands in the Composer.** **Undo** puts your own text back, **Redo** the rewrite. Edits you make to either one are kept.
- **Read a long one comfortably.** **Read** opens both versions at reading size, one tab each. From there, edit in the Composer, put the original back, or rewrite the original once more.
- **You can keep typing.** Text you changed is never overwritten: the rewrite waits behind **Rewrite ready**. Press it to read the rewrite, then put it in or rewrite your newer text instead. Undo returns what you had typed.
- **You can leave.** Open another agent, lock the phone, lose the connection or close the app: the daemon finishes the rewrite and keeps it for an hour, and Paseo picks it up when it is back. If you left your text alone, the rewrite is in the Composer when you return. If you have another screen of Paseo open when it ends, a message there says so, with the reason if it failed. If Paseo is closed, in the background or behind another window, it sends a notification with the agent's title. PromptKit adds nothing of your prompt to it, but Paseo itself may have made that title from your first message.
- **After you send**, **Last rewrite** still opens the rewrite and its original. That is for a running agent: once you send the first prompt of a new one, its rewrite and original are out of reach.
- **If it fails**, or PromptKit refuses the model's answer because it lost a literal, turned your people round or came back in the wrong language, your text is unchanged. A message says why. Press the warning to read the reason again, or **Try again**.

Emptying the prompt stops a rewrite that is still running. PromptKit never sends a message; you review the result and send it yourself.

If you stop while the connection is down, the pill says **Stopping** until Paseo confirms. Until then the model call may go on, to its time limit at most; its result is never used. If Paseo stays away past that limit, PromptKit says it couldn't be reached.

### The first prompt, before there is an agent

In a new agent tab and on the New workspace screen, PromptKit sits among the Composer's own controls:

- **On a phone**, tap the model button under the prompt, then **Rewrite prompt**. The wait, the result and the way back to your original show in the sheet that opens. You can close it: the rewrite waits in the same place.
- **On desktop and web**, press the PromptKit icon beside the model. The rewrite lands in the prompt; press the icon again for both versions. If you went to another tab meanwhile, it waits, and the icon puts it in when you are back.

With **Provider CLI** and **Current agent model**, choose the new agent's model first. Every other setup needs none.

## What this version no longer has

This version needs **Paseo 0.21.2 or later**, on the daemon and in every app. Coming from 0.8.0 or earlier, two things are gone, and what they did is done elsewhere:

| Gone | What to do instead |
|---|---|
| The `/rewrite <prompt>` command | Write the prompt and press **Rewrite**, or **Rewrite prompt** where there is no agent yet. |
| The PromptKit sheet on the phone as the place where you rewrite, with its **Send** | The rewrite lands in the Composer on the phone too. Send with Paseo's own button. |

## The bundled prompts

`General` is on by default. It makes the draft clear and easy to act on while it stays the same message from the same person: a request says plainly what to do and what must not change, a handover keeps every duty and who reports to whom, a question stays a question, and news, a decision or a promise stays a statement. A draft that is already clear comes back almost unchanged. Only a request to change code or files may gain a sentence or two of careful practice (find the cause first, follow the codebase's existing way, keep the change limited) and how the agent knows it is done.

Four more ship switched off. Turn them on under Settings → **Actions**:

| Prompt | What it turns your draft into |
|---|---|
| Review | A request to review what you name: each problem checked first, then where it is, what harm it does and the smallest fix; nothing changed unless you ask. |
| QA check | A request to try the work for real and report what was done, expected and seen, each thing marked works, broken or not tried. |
| Hand over | A clear handover: who does each job, who reports to whom, who is on duty until when, what must wait for you. |
| Short and direct | The same message, as short as it can be without losing anything the agent needs. |

![The Actions list in Settings: General and Review are switched on; QA check, Hand over and Short and direct are off](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/prompt-switches.png)

*The pictures of screens in this README are the plugin's own screens, drawn from its code on a page outside the Paseo app, with invented text and settings. Inside the app the frame around them follows your theme.*

**Your language stays.** With Output language on **Same as the prompt**, PromptKit works out which of the bundled languages your draft is in and names it to the model. An answer that is clearly in another language than your draft, or than the output language you chose, is refused and your draft is kept. When a draft is short or mixed, or in a language that is not bundled, PromptKit names none, and only the shared rules decide.

**People keep their roles.** The shared rules, applied under every prompt including your own, keep the word you use for yourself, the word you use for the agent (anh, chị, em, 僕, 선배, ...), who does what for whom, who gets each report and who promised what. For a Vietnamese draft that uses anh/chị with em, PromptKit also checks the answer and refuses it, leaving your draft in place, when it replaces your word for yourself with "tôi" or "tớ", turns "em … giúp anh" into "anh … giúp em", or takes a report from the person it was meant for and sends it to someone else. It does not catch every slip: an order that comes back as a promise ("em nhắn" → "em sẽ nhắn"), and roles in other languages, rest on the rules and the model alone. Read the rewrite before you send it.

![The same Vietnamese message before and after General: em still keeps watch for anh, and the others still report to em](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/rewrite-keeps-roles.png)

*A handover to em in a running agent's Composer on a phone, before and after **Rewrite**. The answer is a recorded one, replayed to the screen: spelling and sentence breaks change, the people do not.*

![A refused rewrite: the message reads "Your text is unchanged. The rewrite turned round who does something for whom; your draft was kept.", the draft is still in the Composer and Try again is above it](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/rewrite-refused.png)

*An answer that began "Anh sẽ trực giúp em…", recorded under the old prompts and replayed to the same screen.*

Edit a bundled prompt directly under Settings → **Prompts** → **Edit**, without creating another action. Use **Add prompt** in the same card only for a separate workflow.

> [!NOTE]
> To keep a passage exactly as written, wrap it in backticks — `` `inline text` `` — or in a fenced block (```` ``` ````). PromptKit treats quoted code, paths and blocks as protected literals and refuses a rewrite that drops or changes them, so the rest of the prompt is rewritten around them. For long material (a log, a spec, a large snippet), attach it as a file and refer to it in the prompt instead: the agent reads the file, and only your instructions around it are rewritten.

## Requirements

- Paseo `>=0.21.2`, on the daemon and in every app you use (phone, desktop or web). Built and typechecked against the 0.21.2 plugin SDK, the first release where a plugin keeps its Composer pills and its open requests across a change of connection.
- For **Provider CLI**: that provider's CLI on the daemon's `PATH`, and a model it can reach.
- For **Direct API**: an endpoint URL, a model id, and a key — see [API keys](#api-keys).

## Install from npm (recommended)

PromptKit is published on npm as [`paseo-prompt-kit`](https://www.npmjs.com/package/paseo-prompt-kit). With Paseo 0.21.2 or later:

```bash
paseo plugin add npm:paseo-prompt-kit
paseo plugin ls
```

Pin a release by adding its version, for example `npm:paseo-prompt-kit@0.8.0`. The plugin id stays `prompt-kit`, so reload and logs use that id:

```bash
paseo plugin reload prompt-kit
paseo plugin logs prompt-kit
```

## Install from a local directory

```bash
cd /path/to/paseo-prompt-kit
npm install
npm run typecheck
paseo plugin install /path/to/paseo-prompt-kit
paseo plugin ls
```

`paseo plugin install` trusts the plugin: server code runs unsandboxed on the daemon host and client code runs inside Paseo. Reload after a code change:

```bash
paseo plugin reload prompt-kit
paseo plugin logs prompt-kit
```

## Install from Git

Install a managed Git checkout:

```bash
paseo plugin install hungcuong9125/paseo-prompt-kit --ref main
paseo plugin ls
```

`--ref` chooses the initial branch, tag, or commit once; later `paseo plugin update prompt-kit` follows the remote's default HEAD. Pin a release instead of tracking `main` by giving `--ref` a tag:

```bash
paseo plugin install hungcuong9125/paseo-prompt-kit --ref v0.8.0
```

`paseo plugin ls` reports the installed commit.

## Settings

Open PromptKit's settings from Paseo Settings → Plugins → the `…` menu on `prompt-kit` → **Settings**. The bar at the top reports configuration readiness and the selected path, not provider availability or generation success, and holds **Save** / **Discard** once something has changed. Nothing is written until Save.

![PromptKit settings as they start: General on and four prompts off, the Prompts list, Provider CLI, current agent model, output in the prompt's language, and the prompts kept on this device](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/settings-provider-cli.png)

The screen reads top to bottom in setup order:

1. **Actions** — one switch per action, bundled or custom; up to 6 can be on. With one enabled action, **Rewrite** runs it at once; with two or more it asks which; with none it is not shown. Saving updates every open Paseo app.
2. **Prompts** — the bundled prompts, your custom prompts and **Add prompt** share one card. Press **Edit** beside General to change its rewrite and task instructions directly, then **Save**. Its identity stays `general`: editing does not create another action, so with General alone switched on **Rewrite** still runs at once instead of asking which action to use. **Discard** removes unsaved edits. An update never changes a prompt you edited: it stays marked **Default · Modified** and keeps your text, under the updated shared rules. To switch to the new bundled text, open **Edit**, press **Reset to bundled default**, confirm, then **Save**; copy your text first if you want to keep it. The reset removes only that prompt's edit, not endpoint or model settings. Core rules remain visible and read-only.

   ![The Prompts list with General marked Default · Modified and its editor open on a person's own instructions](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/reset-edited-general.png)

   ![The end of the same editor: the last of the read-only core rules, then Reset to bundled default and Close editor](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/reset-to-default.png)

   **Add prompt** creates an optional additional action, written as action-pack JSON. It opens a sample (Blank template, Find the cause, Plan first, Testable requirements, Handoff note, or a copy of one of yours); change the id, title and instructions, press **Apply** to check the JSON, then **Save**. Apply or cancel the prompt you are editing before saving other settings. Prompts you added are never deleted or merged into General by themselves.
3. **Rewrite engine** — Transport, Model source (Provider CLI only) and Output language. Every other section appears only when these need it.
4. **Dedicated model** (Provider CLI with Dedicated model) or **API endpoint** (Direct API).
5. **Advanced** (collapsed) — timeout, debug log and the two per-provider overrides.

### Prompt samples

**Add prompt → Start from** copies one of these starting points into the JSON editor. They instruct PromptKit to rewrite your message for the next agent, not to investigate, implement, review or produce a handoff itself. The shared Core contract supplies voice, language, protected-literal and output rules.

| Sample | Use it for | Scope guard |
|---|---|---|
| Blank template | A minimal, runnable starting point: lightly clarify wording. | No placeholder instructions, extra workflow or approval gate. Customize the title and rules for your own action. |
| Find the cause | Ask for an evidence-based investigation before any requested fix. | No quota of hypotheses; no asserted diagnosis; a fix is requested only if your draft asks for one. |
| Plan first | Ask for investigation and a scoped plan, then wait for approval before changes. | Choices you delegated remain delegated; only material unknowns need clarification. This action deliberately adds a plan-approval gate. |
| Testable requirements | Organize requested behaviours and observable checks. | Keep must / should / may, exclusions and stop gates; do not invent thresholds or acceptance criteria. |
| Handoff note | Ask the agent to record actual progress, evidence, unknowns and next steps. | No fabricated test results or fixed step count; no new commands or file writes unless requested. |

Choose **Apply** to validate the JSON and add it to the settings draft, then **Save** to persist it. Samples are copied, not linked: updating the plugin does **not** overwrite custom prompts you already saved. Reopen **Add prompt** to inspect a revised sample and copy the desired instructions into your existing prompt deliberately.

Adding another enabled prompt makes **Rewrite** ask which one to use; editing General does not. To keep rewriting in one press, leave only the prompt you want enabled under **Actions**. Samples improve the instructions, but are not a guarantee of model output quality: review the rewritten message before sending it.

### Transport

- `Provider CLI` (default) — the provider's own CLI runs the rewrite headlessly. The model comes from **Model source**.
- `Direct API` — PromptKit posts to an endpoint you configure. No CLI is started, and there is no Model source: the model is chosen in the **API endpoint** section.

How each CLI runs a rewrite:

| CLI | How it runs | How the rewrite rules reach it |
|---|---|---|
| `claude` | One `claude -p` process per rewrite: no tools, none of your MCP servers, hooks or skills, no saved session | `--system-prompt` |
| `pi` | One `pi -p` process per rewrite: no tools, context files, skills, extensions or session | `--system-prompt` |
| `opencode` | One `opencode run` process per rewrite | An inline agent with every tool off, passed in `OPENCODE_CONFIG_CONTENT` |
| `codex` | One warm `codex app-server` kept by the plugin; each rewrite is a turn on an in-memory (`ephemeral`) thread | Thread developer instructions |

**codex reuses its process, not its conversation.** Each rewrite starts a fresh ephemeral thread with its own instructions and draft, then unsubscribes from that thread. The deadline includes server initialization and thread startup. A rewrite that times out ends only its own turn, so other Codex rewrites running at the same time continue; with no other rewrite running, the server is closed instead. No automatic retry occurs. The server starts on the first Codex rewrite, stops after 10 idle minutes, and stops with the plugin. A temporary working directory is removed on shutdown; ephemeral threads request no saved conversation. Tool-related feature flags are disabled, but this is not a verified sandbox against every capability of an installed Codex configuration. Latency and complete tool isolation still require live verification.

### Model source (Provider CLI only)

- `Current agent model` — the model the Composer's model control is showing for the agent whose pill you pressed. PromptKit reads the same value Paseo does (the provider session's runtime model first, then the configured model), so what you see is what runs.
- `Dedicated model` — a provider, model and thinking option you pick from the daemon's provider catalog, whatever the agent itself runs.

### Output language

`Same as the prompt` (default) keeps the language you wrote in. `English`, `Tiếng Việt`, `日本語`, `中文`, `한국어`, `Español`, `Français`, `Deutsch`, or any language you add translates the prose while paths, commands, code and names stay exactly as written. A language is one JSON file under `shared/languages/`; see `docs/guides/output-languages.md`.

### The three paths

| Transport | Model source | What runs |
|---|---|---|
| `Provider CLI` | `Current agent model` | The agent's own provider CLI with the model the Composer shows |
| `Provider CLI` | `Dedicated model` | The dedicated provider's CLI with the model you picked |
| `Direct API` | — | An HTTP request to the endpoint and model chosen under **API endpoint** |

On `Direct API`, an agent whose provider is mapped under **Advanced → Endpoint per provider** sends its own model to that endpoint instead — this is how you point a provider such as `opencode` at your own OpenAI-compatible endpoint. Every other agent uses the endpoint and model from the **API endpoint** section; with no endpoint selected, only mapped providers can rewrite.

### API endpoint

Choose an endpoint — presets and your saved custom endpoints are listed A–Z (Anthropic, Cloudflare Workers AI, Google Gemini, Groq, Local server, OpenAI, OpenRouter), with **Custom endpoint…** last — fill in the base URL, pick a **Key source** (see [API keys](#api-keys)), and press **Test**. A successful test fills the **Model** list from the endpoint; the rewrite refuses a model outside that list. When a list has more than 8 models, a **Filter models** row above Model narrows the dropdown by name or id; the saved model always stays in it. Save is blocked while the endpoint cannot work (for example an empty base URL), with the reason in the status bar. Endpoint IDs must be unique across the settings draft: the pre-save check rejects duplicates so endpoint selections and provider mappings cannot become ambiguous.

![The Rewrite engine and API endpoint sections on Direct API with the Google Gemini endpoint: base URL, key source, key variable, connection test and model](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/settings-direct-api.png)

### Advanced

- `Timeout (ms)`: how long a rewrite may run, default `25000`, allowed range `1000`–`600000`. A rewrite stops at 27 s whatever the setting says; the screen notes when a budget above that cannot be reached.
- `Debug log`: off by default. Off, the plugin log gets one line per rewrite, `rewrite success` with `durationMs` (the whole call) and `modelMs` (the model call alone, so a slow rewrite is blamed on the endpoint or on the plugin), or `rewrite failed` with the error code. On, it also gets `debug` lines tagged with one `request=` id: the resolved target, CLI arguments with the system prompt reduced to its length, exit code, timing and output lengths, or the HTTP origin, status and rate-limit headers, and why an answer was refused (`reason=`, plus the kind and count of the protected literals it lost in `lost=`). No line carries text from your draft or the model's answer: response bodies and CLI output are recorded as lengths, and so is a rate-limit header that holds anything but limits and times. The lines do name agent and workspace ids, the provider, the model and the endpoint host. CLI failures return a fixed message with the family and, when available, exit code; raw provider errors, stderr and spawn exceptions are not forwarded to the UI or debug trace because they may echo prompts or credentials. HTTP error text appears on screen only, never in the log; it is scrubbed for the known credential and account id before truncation but can still quote your prompt, so read an on-screen error before sharing it. See [Reporting a bug](#reporting-a-bug).
- `CLI per provider` (Provider CLI): lists only the providers you have overridden, plus an Add row. A provider named after its CLI (for example `pi` or `codex`) resolves on its own and needs no entry; an unresolved provider is refused, never guessed.
- `Endpoint per provider` (Direct API): lists only mapped providers, plus an Add row. Pressing the pill in an agent of a mapped provider sends that agent's own model to the endpoint over HTTP. A mapped provider ignores the Model chosen under API endpoint.

Settings are host-scoped and persist across plugin reload. Action enablement uses only explicitly saved switches; without one, the action's declared default applies on both the client and daemon.

## API keys

An API key is **never** stored in PromptKit's settings document. That document is read by the client — including the Paseo Web UI — so a key placed there would leave your machine. Instead each endpoint picks one **Key source** in the API endpoint section, and the daemon reads the value at request time from that source only. There is no fallback: a key missing from the chosen source fails closed with `missing_api_key`, the message names the variable and the place it looked, and the Composer text is untouched.

| Key source | Rows shown | Where the value is read |
|---|---|---|
| `Environment variable` (default) | Key variable | The daemon's environment variable with that name. The plugin server inherits the daemon's environment, so this suits a daemon started from a shell. |
| `secrets.json` | Key variable, Secrets directory, API key (optional); Cloudflare also Account ID | The entry with that name under `apiKeys` in `<Secrets directory>/secrets.json`. |
| `No key` | — | Nothing. For a local server (vLLM, llama.cpp, LM Studio). |

**Secrets directory** is shared by every endpoint that uses `secrets.json`. It must be an absolute path or start with `~/`. Empty means `<PASEO_HOME>/plugin-settings/prompt-kit`; `PASEO_HOME` defaults to `~/.paseo`, so on macOS the default file is `~/.paseo/plugin-settings/prompt-kit/secrets.json`.

After a successful **Test**, the Connection row says which source the key came from.

### Why the file exists at all

Paseo Desktop reads your login shell's environment **once, when it starts**, and the daemon keeps that copy. A key exported in `~/.zshrc` after Paseo started does not reach it until you quit and reopen Paseo; a daemon started some other way (a service, a remote host) may never see it. `secrets.json` is read at request time, so it works however and whenever the daemon was started.

### `secrets.json` format

One file holds every key: one entry per key under `apiKeys`, named whatever you like. Each endpoint whose Key source is `secrets.json` points at one entry through its **Key variable**, so several endpoints — or two accounts of one vendor, e.g. `GEMINI_WORK` and `GEMINI_PERSONAL` — share the file. Values must be strings; any other value is ignored.

```json
{
  "version": 1,
  "apiKeys": {
    "OPENAI_API_KEY": "sk-...",
    "ANTHROPIC_API_KEY": "sk-ant-...",
    "GEMINI_API_KEY": "AIza..."
  }
}
```

Start from the template in this repository and keep it owner-only:

```bash
mkdir -p ~/.paseo/plugin-settings/prompt-kit
chmod 700 ~/.paseo/plugin-settings/prompt-kit
cp docs/templates/secrets.template.json ~/.paseo/plugin-settings/prompt-kit/secrets.json
chmod 600 ~/.paseo/plugin-settings/prompt-kit/secrets.json
```

Then replace each `replace_me`, delete the entries you do not use, and set the matching endpoints' Key source to `secrets.json`.

### Storing a key from Settings (convenience, least preferred)

> [!WARNING]
> Typing a key into the **API key** field sends the secret from the Paseo app to the daemon once, over the same connection Paseo uses. When you use Paseo Web or a client on another machine, the key crosses that link. Anyone who can open your Paseo settings can also overwrite or remove stored keys. Use this only on a machine and connection you trust.

Prefer, in this order:

1. **An environment variable** of the daemon (Key source `Environment variable`) — nothing leaves the daemon's machine and no file holds the key.
2. **Editing `secrets.json` yourself** on the daemon's machine, as above — the key never passes through the Paseo app.
3. **The API key field** — only when neither of the above is practical.

With Key source `secrets.json`, the API endpoint section shows an **API key** field (masked) and a **Store API key** row. **Save** writes the value under the endpoint's Key variable in `secrets.json`: other entries and fields are kept, the directory is created `0700` and the file written `0600` through a temporary file and a rename, and a malformed file is refused rather than overwritten. The field is cleared after saving, and also when you switch endpoint or change its Protocol, Base URL, Key variable or Secrets directory before saving, so a typed key is never stored for a different endpoint. The key is write-only: the screen only says whether a value is stored, and **Remove stored API key** deletes that one entry. The value never enters the settings document, a log, or an RPC answer. Writes through the same plugin process are serialized by resolved file path. Atomic rename protects each file replacement; it does not coordinate external editors or other processes, which can still overwrite concurrent changes.

### What PromptKit guarantees about keys

- The value is never written to the settings document, never returned by any RPC, and never written to a log or an error message. A failure names the **variable** (`The environment variable "GEMINI_API_KEY" is not set`), not the value.
- The key is read at request time and used for that one request only. It is not cached to disk.
- PromptKit writes `secrets.json` only when you press **Save** or **Remove** in the API key rows, and only the one entry named by the endpoint's Key variable. It never reads a value back to the app.
- An endpoint whose Key source is `No key` sends no credential. That is valid for a local server (vLLM, llama.cpp, LM Studio), which is why it is allowed rather than treated as an error.

### Endpoint configuration

Endpoints are defined in the settings document under `apiEndpoints`, because that is the only configuration store a Paseo plugin can read. A provider profile in `~/.paseo/config.json` is **not** visible to PromptKit: the daemon does not pass provider environment variables to plugins.

Each endpoint is one of four protocols. Adding a vendor that speaks one of them is a settings edit, not a code change:

| Protocol | Request | Works with |
|---|---|---|
| `openai` | `POST <baseUrl>/chat/completions`, `Authorization: Bearer` | OpenAI, OpenRouter, LiteLLM, vLLM, llama.cpp, LM Studio, Together, Fireworks, Groq, most gateways |
| `anthropic` | `POST <baseUrl>/v1/messages`, `x-api-key` | Anthropic, z.ai, Alibaba/Qwen, Anthropic-compatible gateways |
| `gemini` | `POST <baseUrl>/v1beta/models/<model>:generateContent`, `x-goog-api-key` | Google AI Studio, Vertex |
| `cloudflare` | `POST <baseUrl>/accounts/<account id>/ai/run/<model>`, `Authorization: Bearer` | Cloudflare Workers AI (`@cf/...` models) |

The `openai` protocol sends `max_completion_tokens` and the `anthropic` protocol `max_tokens`, both sized from the draft (256 plus about 1.5 times the draft's tokens, at most 8192). Groq and Anthropic reserve per-minute output quota from that number, so a small one fits more rewrites into a low tier's minute: with Groq's 1000-token free-tier limit, about two short rewrites a minute pass and the next answers HTTP 429 until the minute rolls over. An answer that stops at the limit is refused, never pasted.

**Cloudflare Workers AI.** Base URL `https://api.cloudflare.com/client/v4`. The endpoint has an extra **Account ID** row, above Key variable, holding the **name** of the variable with your account id — prefilled `CLOUDFLARE_ACCOUNT_ID`, change it if yours differs. The account id is read from the same **Key source** as the token, so with `secrets.json` both live in the file and work however Paseo was started. The key variable defaults to `CLOUDFLARE_AUTH_TOKEN`, an API token with Workers AI permission. Models are the full `@cf/...` ids, for example `@cf/meta/llama-3.1-8b-instruct-fp8`; **Test** lists the account's text-generation models. PromptKit sends `max_tokens: 2048` because the service default of 256 tokens would cut a rewrite short.

Example — a Google Gemini endpoint with `gemini-2.5-flash-lite`, from the settings document:

```json
{
  "transport": "api",
  "apiEndpointId": "gemini",
  "apiModel": "gemini-2.5-flash-lite",
  "apiEndpoints": [
    {
      "id": "gemini",
      "label": "Google Gemini",
      "protocol": "gemini",
      "baseUrl": "https://generativelanguage.googleapis.com",
      "keySource": "env",
      "apiKeyEnv": "GEMINI_API_KEY",
      "models": ["gemini-2.5-flash-lite"]
    }
  ]
}
```

**Fast, stable-quality testing.** For a quick feedback loop while trying out actions or a
custom action pack, Groq's `openai`-protocol endpoint with `qwen/qwen3.8-27b` returns a rewrite
in roughly 1–2 seconds and kept who does what in our Vietnamese handover drafts under the 0.8.0
`General`. It can lose a sentence when it translates; see Known limits in
[CHANGELOG.md](CHANGELOG.md). Switch to a slower, higher-quality model for the final pass. Example, from the settings document:

```json
{
  "transport": "api",
  "apiEndpointId": "groq",
  "apiModel": "qwen/qwen3.8-27b",
  "apiEndpoints": [
    {
      "id": "groq",
      "label": "Groq",
      "protocol": "openai",
      "baseUrl": "https://api.groq.com/openai/v1",
      "keySource": "env",
      "apiKeyEnv": "GROQ_API_KEY",
      "models": ["qwen/qwen3.8-27b"]
    }
  ]
}
```

Example — point one provider at an endpoint, so it never pays a CLI cold start:

```json
{
  "transport": "api",
  "apiEndpointByProvider": { "opencode": "openrouter" }
}
```

An endpoint that lists `models` restricts the choice to that list, and a model outside it fails closed with `invalid_model` before any request. Leave `models` empty to accept any model id — correct for a local server whose list PromptKit cannot know.

### API failure codes

| Code | Meaning |
|---|---|
| `missing_api_key` | The endpoint's Key source has no value for its key variable, `secrets.json` is missing or malformed, or the secrets directory is not absolute |
| `api_endpoint_unknown` | The selected or mapped endpoint id is not defined in `apiEndpoints` |
| `invalid_model` | The model is not in the endpoint's `models` list |
| `api_http_error` | The endpoint answered a non-2xx status, or was unreachable |
| `api_bad_response` | The answer was not JSON, carried no text, or stopped at the model's output token limit |
| `timeout` | The request exceeded `Timeout (ms)` |

Every one of these leaves the Composer text untouched.

## Limitations

- A new agent tab before its first message, and the New workspace screen, have no pill: Paseo shows pills only above a running agent's Composer. On a phone the entry there is one tap further, behind the model button.
- A rewrite of a first prompt is offered only at the prompt it was made from. PromptKit notes an id on that draft for this; Paseo passes the note on to the agent you start (`prompt-kit.seat` in its metadata, no text). Paseo forgets the note when the app closes. After that PromptKit goes by the exact text: if you had edited the rewrite, or changed the prompt, it offers nothing there.
- Closing the app, or reloading or removing the plugin in it, tells the daemon nothing by itself. A rewrite running then ends when it is done or at its time limit; when the plugin stops on the daemon too, its model calls are ended at once.
- To keep Undo and the last rewrite over a closed app, PromptKit stores the last 20 prompts with their rewrites on that device, in the same app storage where Paseo keeps drafts. They are not shared with your other devices. Each goes a week after it last changed, or as soon as PromptKit next runs there after that; very long ones can go sooner. To remove them all at once, press **Clear** under **On this device** at the end of PromptKit's settings; only a rewrite that is still running stays. Do that before you remove the plugin: Paseo does not delete them with it.
- PromptKit can't tell a sent prompt from one you emptied by hand, so **Last rewrite** stays after both.
- A finished rewrite is held in the daemon's memory. If Paseo or the plugin restarts before it was picked up, PromptKit says so and you try again.
- Paseo tells a plugin about a keystroke once it is drawn. A letter typed in the very instant the rewrite lands (one frame, under 20 ms) can be replaced with it.
- Five prompts ship. Any other is one you add under Settings → **Prompts**, or a pack you bundle as a JSON file — see `docs/EXTENDING.md`.
- A rewrite has at most 27 seconds. The API transport does not stream, and a slow CLI model can take longer (`opencode` with `zcode/glm-5.3-flash` took about 33 s); PromptKit then reports its own timeout. Use a faster model or the Direct API transport.
- No OAuth or token refresh: an endpoint uses a static key. A provider that needs an interactive login is better served by the CLI transport.

## Reporting a bug

1. Settings → Advanced → turn **Debug log** on and save.
2. Reproduce the failure once.
3. Run `paseo plugin logs prompt-kit` and copy the lines with the failing `request=` id, from `debug rewrite start` to `rewrite failed`.
4. Attach those lines to the issue. They hold no text from your draft or the model's answer; remove ids, model names or the endpoint host if those are private to you. Turn Debug log off again.

## Project layout

The host compiler accepts only `client/`, `server/` and `shared/` at the root, so the modules live inside them. `docs/CORE.md` names each module's one responsibility; `docs/guides/` walks through the two data-only extensions (a new action pack, a new output language); `docs/EXTENDING.md` covers those plus API protocols, CLI families and settings sections, with templates under `docs/templates/`.

## License

MIT — see `LICENSE`. PromptKit contains no copied upstream code. The plugin runs on [Paseo](https://github.com/getpaseo/paseo) (Apache-2.0) through its public plugin SDK.
</content>
