# How a rewrite works

The [README](../README.md) says how to use PromptKit. This page has the details.

## Where the rewrite runs

It runs one of three ways, chosen in [Settings](SETTINGS.md): the agent's own provider CLI with the model the Composer shows (the default), a provider CLI with a model you pick, or a direct request to an API you configure. A CLI runs headlessly in a temporary directory, with no Paseo agent, tab, archive or saved session, so your conversation never receives a rewrite turn.

## Three ways to start one

- **The pill** — write your prompt and press `PromptKit`. The text is rewritten in place; a leading `/rewrite ` left in the text is ignored. The pill is there once the agent exists, so for a new agent it appears after the first message.
- **`/rewrite <prompt>`** (desktop and web) — type the command with the prompt after it and press Enter. Paseo empties the Composer and hands the text to PromptKit, which puts the `/rewrite …` line straight back, dims it with a light sweep while it works, and then replaces it with the rewrite. A failed rewrite leaves your line in place. The command works before a new agent's first message. No agent exists at that point, so `/rewrite` cannot use `Current agent model` there: choose `Dedicated model`, or `Direct API` with an endpoint and model, or use the pill once the agent exists.
- **The PromptKit sheet** (mobile) — write in the Composer and press the pill. A sheet slides up holding your text. With one prompt switched on it rewrites at once and **Rewrite** runs it again; with several, each has its own button and nothing runs until you press one. **Send** gives the message to the agent and closes the sheet. It clears the Composer only if that still holds the text the sheet opened with, so a newer draft is kept. **✕** closes the sheet and leaves the Composer untouched.

No path sends the message on its own.

## What is checked before a rewrite reaches you

A refused answer leaves your draft in place and says why in one line.

- **Protected details.** PromptKit collects the file names, paths, URLs, shell commands, code, identifiers, and model and tool names it recognizes in your draft, and refuses an answer that dropped or changed one. Text in backticks or in a fenced block always counts.
- **Language.** With Output language on **Same as the prompt**, PromptKit works out which of the bundled languages your draft is in and names it to the model. An answer clearly in another language than your draft, or than the output language you chose, is refused. When a draft is short or mixed, or in a language that is not bundled, PromptKit names none, and only the shared rules decide.
- **An answer that is not a rewrite.** A preface, a refusal, a comment about the prompt, a reply wrapped whole in a code fence, or one that stopped at the model's output limit is never used.
- **Who does what.** The shared rules, applied under every prompt including your own, tell the model to keep your word for yourself and for the agent, who does what for whom, who gets each report and who promised what. Code checks this in Vietnamese drafts only, and even there it does not catch every slip.

## How it reaches the Composer

Paseo 0.9.0, which PromptKit is built and tested against, has no plugin interface for the Composer's text.

- **Desktop and web:** PromptKit reads and writes the Composer in the page. It writes only to one visible Composer whose workspace and agent match. It refuses to replace the text if that Composer is gone, its identity changed, or its text is no longer what the rewrite started from. Those identity checks use private React fields as well as what is visible; missing or conflicting evidence means no write.
- **Mobile:** the Composer is a native text field with no page behind it. The sheet reads and clears it through the app's React tree.

Either way, a Paseo update can break this even when the public plugin interface has not changed.

## Time

Paseo drops a plugin call after 30 seconds, so a rewrite stops at 27 seconds whatever the timeout setting says, and PromptKit reports its own timeout. An API answer is not streamed. A slow CLI model can take longer than that: `opencode` with `zcode/glm-5.3-flash` took about 33 seconds.
