PromptKit rewrites a rough draft into a clear message before you send it to your agent. Press **Rewrite** above the Composer and the rewrite takes the place of your text. It stays in your voice and your language: a question stays a question, and who does what stays the same. PromptKit never sends a message; you read the result and send it yourself.

**Undo** brings your own text back and **Redo** the rewrite. **Read** shows both at reading size, with a bin that deletes them. Write on after a rewrite and press **Rewrite** again: it takes everything in the Composer, old and new.

It also rewrites the first prompt of a new agent or workspace. On a phone, tap the model button under the prompt, then **Rewrite prompt**. On desktop and web, press the PromptKit icon beside the model.

## Setup

PromptKit needs Paseo 0.21.2 or later on the daemon and in every app you use. In its settings, choose how a rewrite runs:

- **Provider CLI** (the default) uses `claude`, `codex`, `pi` or `opencode`, which must be on the daemon's `PATH`. It runs with the model your agent is on, or with one you pick.
- **Direct API** sends the request to an endpoint you configure. There are presets for Anthropic, Cloudflare Workers AI, Google Gemini, Groq, OpenAI, OpenRouter and a local server.

An API key comes from an environment variable of the daemon or from an owner-only `secrets.json` file on its host. You can also type a key in Settings, which sends it from the app to the daemon once; do that only on a connection you trust.

## Prompts

**General** is on from the start. **Review**, **QA check**, **Hand over** and **Short and direct** can be switched on, and with more than one on, **Rewrite** asks which to use. You can edit each of them and add your own.

The output follows the language of your draft, or a language you choose.

## What is checked

PromptKit refuses an answer that dropped or changed a file name, path, URL, command, code or model name it recognized in your draft, that came back in the wrong language, or that is not a rewrite. Your text then stays as it was and a message says why. A model can still get a detail wrong, so read the result before you send it.

## Data and limits

- Your draft and the rewrite instructions go to the provider CLI or the API endpoint you chose. The rewrite runs outside your conversation, with no extra turn or saved tab.
- The last 20 prompts and their rewrites are kept on your device for a week, so Undo works after the app was closed. **Clear** in Settings removes them all.
- When a rewrite ends while Paseo is closed or in the background, you get a notification with the agent's title. PromptKit adds nothing of your prompt to it.
- The debug log is off by default and contains no text of your draft or of the answer.
- A rewrite stops after 27 seconds at most. A slow model may need more time than that.
