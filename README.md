# PromptKit

Write your prompt the way it comes out. PromptKit rewrites it into a clear message before you send it to your agent in [Paseo](https://github.com/getpaseo/paseo).

![A rough prompt is typed to an agent. Pressing Rewrite above the Composer turns the button green, with a light passing over it, until a clear prompt replaces the rough one; Undo brings the rough text back, Redo the rewrite, and Send sends it. Then the first prompt of a new agent is rewritten with the PromptKit icon beside the model](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/promptkit-rewrite-highlighted.gif)

*[Watch it as a video](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/images/promptkit-rewrite-highlighted.mp4). It shows desktop and web; on a phone, [a new agent's first prompt](#first-use) is rewritten from the model button. The video and pictures here are drawn from the plugin's own code outside the Paseo app, so the frame around them looks a little different in the app.*

- **Still your message.** It stays in your own voice and your language. A question stays a question, and who does what stays the same.
- **Your details are checked.** PromptKit looks for the file names, paths, URLs, commands, code and model names it recognizes in your draft. If the rewrite lost or changed one, it is refused and your draft stays.
- **You stay in control.** The rewrite replaces the text in the Composer, and **Undo** brings yours back. PromptKit never sends anything on its own.
- **Your chat stays clean.** The rewrite runs outside your conversation: no extra turn, tab or saved session.
- **Your choice of model.** Use the agent's own CLI and model, another CLI model, or an API such as OpenAI, Anthropic, Google Gemini, Groq, OpenRouter, Cloudflare Workers AI or a local server.

## Install

You need Paseo 0.21.2 or later, on the daemon and in every app you use: phone, desktop or web.

```bash
paseo plugin add npm:paseo-prompt-kit
paseo plugin ls
```

PromptKit is also in [Paseo's plugin directory](https://paseo.sh/plugins/hungcuong9125/prompt-kit): find it among the plugins in the app and press **Install**. A new version arrives there after Paseo has reviewed it.

A plugin is trusted code: its server part runs unsandboxed on the machine that runs the Paseo daemon.

<details>
<summary>Pin a version, or install from Git or a local folder</summary>

Pin a release from npm:

```bash
paseo plugin add npm:paseo-prompt-kit@0.9.2
```

Install from Git. `--ref` picks the first branch, tag or commit; a later `paseo plugin update prompt-kit` follows the repository's default branch:

```bash
paseo plugin install hungcuong9125/paseo-prompt-kit --ref v0.9.2
```

Install from a folder:

```bash
cd /path/to/paseo-prompt-kit
npm install
npm run typecheck
paseo plugin install /path/to/paseo-prompt-kit
```

After you change the code, reload it and read its log:

```bash
paseo plugin reload prompt-kit
paseo plugin logs prompt-kit
```

</details>

## First use

With the default settings, PromptKit uses the CLI and model of the agent you are talking to. That CLI must be on the daemon's `PATH`; `claude`, `codex`, `pi` and `opencode` are supported. To use an API instead, see [Settings](#settings).

1. Write a prompt to a running agent and press the **Rewrite** pill above the Composer. It is green while the rewrite runs.
2. The rewrite takes the place of your text. If it fails or is refused, your text stays, a message says why, and **Try again** is there.
3. Read it, change what you like, and send it yourself.

**Undo** puts your own text back and **Redo** the rewrite. **Read** shows a long rewrite and its original at reading size, with a bin that deletes both. Write on after a rewrite, and **Rewrite** takes the whole text, old and new. **Stop** ends a rewrite that takes too long. After you send to a running agent, **Last rewrite** opens both texts again until you start the next prompt.

You can keep typing or leave while it runs. Text you changed is never overwritten: the rewrite waits behind **Rewrite ready**. If you open another screen or close the app, the rewrite finishes, and Paseo tells you when it is done.

**The first prompt of a new agent** has no pill yet. On a phone, tap the model button under the prompt, then **Rewrite prompt**. On desktop and web, press the PromptKit icon beside the model. With the default settings, choose the new agent's model first.

> [!TIP]
> To be sure a passage comes back exactly as written, put it in backticks or a fenced code block. For long material such as a log or a spec, attach a file and refer to it in the prompt.

## The five prompts

**General** is on from the start. It makes a draft clear and easy to act on:

- A request says plainly what to do and what must not change. If it changes code or files, it may gain a sentence or two of careful practice, such as finding the cause first, and how the agent knows it is done.
- A handover keeps every duty, deadline and who reports to whom. News, a decision or a promise stays a statement.
- A draft that is already clear comes back almost unchanged.

![The same message before and after General. Before: one lowercase run of text about a broken export. After: clear sentences, with the file path, the column-order limit, who receives the test results and the time unchanged](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/english-before-after.png)

*A real answer from `qwen/qwen3.8-27b` to an invented draft, shown in the Composer of a running agent on a phone.*

Four more are switched off until you want them:

| Prompt | What it turns your draft into |
|---|---|
| **Review** | A request to review what you name: each problem checked first, then where it is, the harm it does and the smallest fix. Nothing is changed unless you ask. |
| **QA check** | A request to try the work for real and report what was done, expected and seen, each thing marked works, broken or not tried. |
| **Hand over** | A clear handover: who does each job, who reports to whom, who is on duty until when, and what must wait for you. |
| **Short and direct** | The same message, as short as it can be without losing anything the agent needs. |

![The Actions list in Settings: General is on and Review was just switched on and saved; QA check, Hand over and Short and direct are off](https://raw.githubusercontent.com/hungcuong9125/paseo-prompt-kit/main/docs/images/prompt-switches.png)

Switch them on under Settings → **Actions**, up to six at once. With two or more on, **Rewrite** asks which one to use.

Under Settings → **Prompts** you can edit any of them or add your own. An update never replaces a prompt you edited. To take the new text, press **Edit**, then **Reset to bundled default**, confirm, and **Save**.

## Coming from 0.8 or earlier

Two things are gone, and what they did is done elsewhere:

| Gone | What to do instead |
|---|---|
| The `/rewrite <prompt>` command | Write the prompt and press **Rewrite**, or **Rewrite prompt** where there is no agent yet. |
| The PromptKit sheet on the phone as the place where you rewrite, with its **Send** | The rewrite lands in the Composer on the phone too. Send with Paseo's own button. |

## Settings

Open Paseo Settings → Plugins → the `…` menu on `prompt-kit` → **Settings**. A switch and **Output language** take effect at once. What you type or set up in several steps waits for **Save**, which appears right under it.

Choose how the rewrite runs:

| I want to use | Transport | Model source |
|---|---|---|
| The CLI and model of the agent I am talking to (default) | Provider CLI | Current agent model |
| One CLI model for every rewrite | Provider CLI | Dedicated model |
| An API, usually the fastest | Direct API | Chosen under **API endpoint** |

For an API, pick an endpoint, say where its key is, press **Test**, choose a model and press **Save**.

**Output language** is **Same as the prompt** unless you change it. It can also translate your prompt into English, Tiếng Việt, 日本語, 中文, 한국어, Español, Français or Deutsch, or [a language you add](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/guides/output-languages.md). An answer clearly in the wrong language is refused and your draft is kept.

**Highlight a running rewrite**, under **Appearance**, switches off the green pill and its moving light.

Every setting, endpoint example and error code is in the [settings reference](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/SETTINGS.md).

## API keys

You need a key only for **Direct API**, and not for a local server that asks for none. PromptKit's settings never hold a key, because the app can read them. They hold the key's name, and the Paseo daemon reads the value when a rewrite runs, from one of two places:

- **An environment variable** of the daemon, such as `OPENAI_API_KEY`. Paseo Desktop reads your shell's variables once, when it starts, so quit and reopen Paseo after adding one.
- **`secrets.json`** on the daemon's machine, by default `~/.paseo/plugin-settings/prompt-kit/secrets.json`. It is read for each rewrite, so no restart is needed.

Key values are never logged and never sent back to the app. The file format, storing a key from Settings and its risk, and the exact guarantees are in [API keys](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/API-KEYS.md).

## Limitations

- **Read the rewrite before you send it.** PromptKit checks for lost details, for a wrong language, and for answers that are not a rewrite. It cannot check that every meaning survived.
- The check that refuses a rewrite for swapping who does what for whom works on Vietnamese drafts only; in every other language this rests on the instructions given to the model.
- A translated rewrite can lose a sentence. Compare it with your draft.
- **A rewrite has at most 27 seconds**, whatever the timeout setting says. If a CLI model is too slow, choose a faster one or use Direct API.
- **The last 20 prompts and their rewrites are kept on your device for a week**, so Undo works after you close the app. **Clear** under **On this device** in PromptKit's settings removes them. Do that before you remove the plugin, because Paseo does not delete them with it.
- **The first prompt's rewrite stays with that prompt.** Once you send it, its rewrite and original can no longer be opened.
- **On a phone, a full-screen picture or menu can hide the message** that a rewrite is done. The rewrite is not lost; it waits at its Composer.
- An API endpoint needs a fixed key. There is no OAuth sign-in; use the provider's CLI for that.

## Reporting a bug

1. In Settings → **Advanced**, switch on **Debug log**.
2. Make the failure happen once.
3. Run `paseo plugin logs prompt-kit` and copy the lines with the failing `request=` id, from `debug rewrite start` to `rewrite failed`.
4. Add them to a [new issue](https://github.com/hungcuong9125/paseo-prompt-kit/issues), then switch the log off.

The lines hold no text from your draft or the model's answer. They do name agent and workspace ids, the model and the endpoint host, so remove those if they are private.

## More

- [Changelog](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/CHANGELOG.md)
- [Settings reference](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/SETTINGS.md) and [API keys](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/API-KEYS.md)
- [How a rewrite works](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/HOW-IT-WORKS.md): the Composer, leaving while it runs, and the checks in detail
- [Extending PromptKit](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/EXTENDING.md): bundle a prompt or a language, or add an API protocol or a CLI
- [How the code is organized](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/docs/CORE.md)

## License

MIT, see [LICENSE](https://github.com/hungcuong9125/paseo-prompt-kit/blob/main/LICENSE). PromptKit contains no copied upstream code. It runs on [Paseo](https://github.com/getpaseo/paseo) (Apache-2.0) through its public plugin SDK.
