# Settings

Open PromptKit's settings from Paseo Settings → Plugins → the `…` menu on `prompt-kit` → **Settings**. The bar at the top reports configuration readiness and the selected path of the settings as they are stored, not provider availability or generation success, and names the sections with unsaved changes.

## What is saved when

- **At once:** the switches (every action, **Highlight a running rewrite**, **Debug log**) and **Output language**. The row says **Saved.** If it could not be saved, the control goes back to what is stored and the row says why.
- **With Save:** prompts, the rewrite engine (Transport, Model source, the dedicated model, API endpoints, the per-provider overrides) and the timeout. **Unsaved changes** with **Save** and **Discard** appears right under the row you changed last and says why it cannot be saved yet, or, for the engine, whether a rewrite could run afterwards. Each of these parts is saved by itself: **Save** never stores, and **Discard** never drops, what you left open in another part.

A choice that is saved at once leaves an open draft as it is. If another open Paseo app saves meanwhile, your draft goes over the newest settings; only when that app changed the same part is Save refused, and **Discard** then shows its version. Unsaved changes are gone once you leave the screen.

## The screen

![PromptKit settings as they start: General on and four prompts off, the Prompts list, Provider CLI, current agent model, output in the prompt's language, a running rewrite highlighted, and the prompts kept on this device](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/settings-overview.png)

The screen reads top to bottom in setup order:

1. **Actions** — one switch per action, bundled or custom; up to 6 can be on. With one enabled action, **Rewrite** runs it at once; with two or more it asks which; with none it is not shown. A switch takes effect at once in every open Paseo app. A prompt you add is listed here once it is saved.
2. **Prompts** — the bundled prompts, your custom prompts and **Add prompt** share one card. Press **Edit** beside General to change its rewrite and task instructions directly, then **Save**. Its identity stays `general`: editing does not create another action, so with General alone switched on **Rewrite** still runs at once instead of asking which action to use. **Discard** removes unsaved edits. An update never changes a prompt you edited: it stays marked **Default · Modified** and keeps your text, under the updated shared rules. To switch to the new bundled text, open **Edit**, press **Reset to bundled default**, confirm, then **Save**; copy your text first if you want to keep it. The reset removes only that prompt's edit, not endpoint or model settings. Core rules remain visible and read-only.

   ![The Prompts list with General marked Default · Modified and its editor open on a person's own instructions](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/reset-edited-general.png)

   ![The end of the same editor: the last of the read-only core rules, then Reset to bundled default and Close editor](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/reset-to-default.png)

   **Add prompt** creates an optional additional action, written as action-pack JSON. It opens a sample (Blank template, Find the cause, Plan first, Testable requirements, Handoff note, or a copy of one of yours); change the id, title and instructions, then **Save**. While the JSON cannot be used, the reason is shown beside Save. **Delete** waits for Save too. Prompts you added are never deleted or merged into General by themselves.
3. **Rewrite engine** — Transport, Model source (Provider CLI only) and Output language. Every other section appears only when these need it.
4. **Dedicated model** (Provider CLI with Dedicated model) or **API endpoint** (Direct API).
5. **Appearance** — one switch, **Highlight a running rewrite**, on by default. See [Appearance](#appearance).
6. **Advanced** (collapsed) — timeout, debug log and the two per-provider overrides.

## Prompt samples

**Add prompt → Start from** copies one of these starting points into the JSON editor. They instruct PromptKit to rewrite your message for the next agent, not to investigate, implement, review or produce a handoff itself. The shared Core contract supplies voice, language, protected-literal and output rules.

| Sample | Use it for | Scope guard |
|---|---|---|
| Blank template | A minimal, runnable starting point: lightly clarify wording. | No placeholder instructions, extra workflow or approval gate. Customize the title and rules for your own action. |
| Find the cause | Ask for an evidence-based investigation before any requested fix. | No quota of hypotheses; no asserted diagnosis; a fix is requested only if your draft asks for one. |
| Plan first | Ask for investigation and a scoped plan, then wait for approval before changes. | Choices you delegated remain delegated; only material unknowns need clarification. This action deliberately adds a plan-approval gate. |
| Testable requirements | Organize requested behaviours and observable checks. | Keep must / should / may, exclusions and stop gates; do not invent thresholds or acceptance criteria. |
| Handoff note | Ask the agent to record actual progress, evidence, unknowns and next steps. | No fabricated test results or fixed step count; no new commands or file writes unless requested. |

Samples are copied, not linked: updating the plugin does **not** overwrite custom prompts you already saved. Reopen **Add prompt** to inspect a revised sample and copy the desired instructions into your existing prompt deliberately.

Adding another enabled prompt makes **Rewrite** ask which one to use; editing General does not. To keep rewriting in one press, leave only the prompt you want enabled under **Actions**. Samples improve the instructions, but are not a guarantee of model output quality: review the rewritten message before sending it.

## Transport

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

## Model source (Provider CLI only)

- `Current agent model` — the model the Composer's model control is showing for the agent whose pill you pressed. PromptKit reads the same value Paseo does (the provider session's runtime model first, then the configured model), so what you see is what runs.
- `Dedicated model` — a provider, model and thinking option you pick from the daemon's provider catalog, whatever the agent itself runs.

## Output language

`Same as the prompt` (default) keeps the language you wrote in. `English`, `Tiếng Việt`, `日本語`, `中文`, `한국어`, `Español`, `Français`, `Deutsch`, or any language you add translates the prose while paths, commands, code and names stay exactly as written. A language is one JSON file under `shared/languages/`; see [Add an output language](guides/output-languages.md).

## The three paths

| Transport | Model source | What runs |
|---|---|---|
| `Provider CLI` | `Current agent model` | The agent's own provider CLI with the model the Composer shows |
| `Provider CLI` | `Dedicated model` | The dedicated provider's CLI with the model you picked |
| `Direct API` | — | An HTTP request to the endpoint and model chosen under **API endpoint** |

On `Direct API`, an agent whose provider is mapped under **Advanced → Endpoint per provider** sends its own model to that endpoint instead — this is how you point a provider such as `opencode` at your own OpenAI-compatible endpoint. Every other agent uses the endpoint and model from the **API endpoint** section; with no endpoint selected, only mapped providers can rewrite.

## API endpoint

Choose an endpoint — presets and your saved custom endpoints are listed A–Z (Anthropic, Cloudflare Workers AI, Google Gemini, Groq, Local server, OpenAI, OpenRouter), with **Custom endpoint…** last — fill in the base URL, pick a **Key source** (see [API keys](API-KEYS.md)), and press **Test**. A successful test fills the **Model** list from the endpoint; the rewrite refuses a model outside that list. When a list has more than 8 models, a **Filter models** row above Model narrows the dropdown by name or id; the saved model always stays in it. Save is blocked while the endpoint cannot work (for example an empty base URL), with the reason beside it. A removed endpoint stays on screen, greyed out, until you save or choose another. Endpoint IDs must be unique: the pre-save check rejects duplicates so endpoint selections and provider mappings cannot become ambiguous.

![The Rewrite engine and API endpoint sections on Direct API with the Google Gemini endpoint: base URL, key source, key variable, connection test and model](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/settings-direct-api.png)

## Appearance

`Highlight a running rewrite` (on by default): while a rewrite runs, its pill or button is green and a soft light passes over it, until the rewrite is done, fails or is stopped. The same goes for the entry in the phone's model sheet, **Rewriting…** on the phone's New workspace screen, and the panel that shows the wait. On a device that asks for less motion the green stays and the light stands still.

Switched off, a running rewrite looks like the other pills, in grey with a small spinner, and **Rewriting…** is plain text. The switch changes every open Paseo app at once, also while a rewrite runs. After Paseo starts, a running rewrite is grey until PromptKit has read this setting. If the settings can't be read later on, the last choice it read stays.

## Advanced

- `Timeout (ms)`: how long a rewrite may run, default `25000`, allowed range `1000`–`600000`. A rewrite stops at 27 s whatever the setting says; the screen notes when a budget above that cannot be reached.
- `Debug log`: off by default. Off, the plugin log gets one line per rewrite, `rewrite success` with `durationMs` (the whole call) and `modelMs` (the model call alone, so a slow rewrite is blamed on the endpoint or on the plugin), or `rewrite failed` with the error code. On, it also gets `debug` lines tagged with one `request=` id: the resolved target, CLI arguments with the system prompt reduced to its length, exit code, timing and output lengths, or the HTTP origin, status and rate-limit headers, and why an answer was refused (`reason=`, plus the kind and count of the protected literals it lost in `lost=`). No line carries text from your draft or the model's answer: response bodies and CLI output are recorded as lengths, and so is a rate-limit header that holds anything but limits and times. The lines do name agent and workspace ids, the provider, the model and the endpoint host. CLI failures return a fixed message with the family and, when available, exit code; raw provider errors, stderr and spawn exceptions are not forwarded to the UI or debug trace because they may echo prompts or credentials. HTTP error text appears on screen only, never in the log; it is scrubbed for the known credential and account id before truncation but can still quote your prompt, so read an on-screen error before sharing it. See [Reporting a bug](../README.md#reporting-a-bug).
- `CLI per provider` (Provider CLI): lists only the providers you have overridden, plus an Add row. A provider named after its CLI (for example `pi` or `codex`) resolves on its own and needs no entry; an unresolved provider is refused, never guessed.
- `Endpoint per provider` (Direct API): lists only mapped providers, plus an Add row. Pressing the pill in an agent of a mapped provider sends that agent's own model to the endpoint over HTTP. A mapped provider ignores the Model chosen under API endpoint.

Settings are host-scoped and persist across plugin reload. Action enablement uses only explicitly saved switches; without one, the action's declared default applies on both the client and daemon.

## Endpoint configuration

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
in roughly 1–2 seconds. It can lose a sentence when it translates into another language. Switch to a slower, higher-quality model for the final pass. Example, from the settings document:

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

## API failure codes

| Code | Meaning |
|---|---|
| `missing_api_key` | The endpoint's Key source has no value for its key variable, `secrets.json` is missing or malformed, or the secrets directory is not absolute |
| `api_endpoint_unknown` | The selected or mapped endpoint id is not defined in `apiEndpoints` |
| `invalid_model` | The model is not in the endpoint's `models` list |
| `api_http_error` | The endpoint answered a non-2xx status, or was unreachable |
| `api_bad_response` | The answer was not JSON, carried no text, or stopped at the model's output token limit |
| `timeout` | The request exceeded `Timeout (ms)` |

Every one of these leaves the Composer text untouched.
