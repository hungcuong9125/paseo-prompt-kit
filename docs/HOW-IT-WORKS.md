# How a rewrite works

The [README](../README.md) says how to use PromptKit. This page has the details.

## Where the rewrite runs

It runs one of three ways, chosen in [Settings](SETTINGS.md): the agent's own provider CLI with the model the Composer shows (the default), a provider CLI with a model you pick, or a direct request to an API you configure. A CLI runs headlessly in a temporary directory, with no Paseo agent, tab, archive or saved session, so your conversation never receives a rewrite turn.

## Rewriting a prompt

Write in the Composer of a running agent. A `Rewrite` pill appears above it.

- **Press `Rewrite`.** With several actions enabled, choose one; the one used last is marked. While it runs, the pill is green and a soft light passes over it; [Settings](SETTINGS.md#appearance) can switch that off. A wait of more than two seconds shows its seconds and a **Stop** pill. Press the waiting pill itself for the time limit, how long a rewrite usually takes, and Stop at any moment.
- **The rewrite lands in the Composer.** **Undo** puts your own text back, **Redo** the rewrite. Edits you make to either one are kept.
- **Write on, and rewrite it all.** Once you change the rewrite or add to it, **Rewrite** is back above the Composer. It rewrites everything in there, the old part and the new one, so the wording of the old part can change too. Undo gives back the text as it was before you pressed. PromptKit keeps one step: the text and its latest rewrite.
- **Read a long one comfortably.** **Read** opens both versions at reading size, one tab each. From there, put the original back or, while you have changed nothing, rewrite the original once more.
- **Delete a rewrite you no longer need.** The bin in the same sheet deletes the rewrite and its original at once, also from the device, and its pill goes away. The text in your Composer stays.
- **You can keep typing.** Text you changed is never overwritten: the rewrite waits behind **Rewrite ready**. Press it to read the rewrite, then put it in or rewrite your newer text instead. Undo returns what you had typed.
- **You can leave.** Open another agent, lock the phone, lose the connection or close the app: the daemon finishes the rewrite and keeps it for an hour, and Paseo picks it up when it is back. If you left your text alone, the rewrite is in the Composer when you return. If you have another screen of Paseo open when it ends, a message there says so, with the reason if it failed. If Paseo is closed, in the background or behind another window, it sends a notification with the agent's title. PromptKit adds nothing of your prompt to it, but Paseo itself may have made that title from your first message.
- **After you send**, **Last rewrite** still opens the rewrite and its original while the Composer is empty. It stands aside as soon as you write the next prompt. That is for a running agent: once you send the first prompt of a new one, its rewrite and original are out of reach.
- **If it fails**, or PromptKit refuses the model's answer because it lost a literal, turned your people round or came back in the wrong language, your text is unchanged. A message says why. Press the warning to read the reason again, or **Try again**.

Emptying the prompt stops a rewrite that is still running. PromptKit never sends a message; you review the result and send it yourself.

If you stop while the connection is down, the pill says **Stopping** until Paseo confirms. Until then the model call may go on, to its time limit at most; its result is never used. If Paseo stays away past that limit, PromptKit says it couldn't be reached.

### The first prompt, before there is an agent

In a new agent tab and on the New workspace screen, PromptKit sits among the Composer's own controls:

- **On a phone**, tap the model button under the prompt, then **Rewrite prompt**. The wait, the result and the way back to your original show in the sheet that opens. You can close it: the rewrite waits in the same place, and the New workspace screen says **Rewriting…** while it runs.
- **On desktop and web**, press the PromptKit icon beside the model. The rewrite lands in the prompt; press the icon again for both versions. If you went to another tab meanwhile, it waits, and the icon puts it in when you are back.

With **Provider CLI** and **Current agent model**, choose the new agent's model first. Every other setup needs none.

## What is checked before a rewrite reaches you

A refused answer leaves your text in place and says why in one line.

- **Protected details.** PromptKit collects the file names, paths, URLs, shell commands, code, identifiers, and model and tool names it recognizes in your draft, and refuses an answer that dropped or changed one. Text in backticks or in a fenced block always counts.
- **Language.** With Output language on **Same as the prompt**, PromptKit works out which of the bundled languages your draft is in and names it to the model. An answer clearly in another language than your draft, or than the output language you chose, is refused. When a draft is short or mixed, or in a language that is not bundled, PromptKit names none, and only the shared rules decide.
- **An answer that is not a rewrite.** A preface, a refusal, a comment about the prompt, a reply wrapped whole in a code fence, or one that stopped at the model's output limit is never used.
- **Who does what.** The shared rules, applied under every prompt including your own, tell the model to keep your word for yourself and for the agent, who does what for whom, who gets each report and who promised what. Code checks this in Vietnamese drafts only, and even there it does not catch every slip.

## How it reaches the Composer

PromptKit uses Paseo's own plugin interface for the Composer. It is built and typechecked against the 0.21.2 plugin SDK, the first release where a plugin keeps its Composer pills and its open requests across a change of connection.

- A new agent tab before its first message, and the New workspace screen, have no pill: Paseo shows pills only above a running agent's Composer. On a phone the entry there is one tap further, behind the model button.
- A rewrite of a first prompt is offered only at the prompt it was made from. PromptKit notes an id on that draft for this; Paseo passes the note on to the agent you start (`prompt-kit.seat` in its metadata, no text). Paseo forgets the note when the app closes. After that PromptKit goes by the exact text: if you had edited the rewrite, or changed the prompt, it offers nothing there.
- Closing the app, or reloading or removing the plugin in it, tells the daemon nothing by itself. A rewrite running then ends when it is done or at its time limit; when the plugin stops on the daemon too, its model calls are ended at once.
- To keep Undo and the last rewrite over a closed app, PromptKit stores the last 20 prompts with their rewrites on that device, in the same app storage where Paseo keeps drafts. They are not shared with your other devices. Each goes a week after it last changed, or as soon as PromptKit next runs there after that; very long ones can go sooner. To remove them all at once, press **Clear** under **On this device** at the end of PromptKit's settings; only a rewrite that is still running stays. Do that before you remove the plugin: Paseo does not delete them with it.
- PromptKit can't tell a sent prompt from one you emptied by hand, so **Last rewrite** stays after both.
- A finished rewrite is held in the daemon's memory. If Paseo or the plugin restarts before it was picked up, PromptKit says so and you try again.
- Paseo tells a plugin about a keystroke once it is drawn. A letter typed in the very instant the rewrite lands (one frame, under 20 ms) can be replaced with it.

## Time

A rewrite stops at 27 seconds whatever the timeout setting says, and PromptKit reports its own timeout. An API answer is not streamed. A slow CLI model can take longer than that: `opencode` with `zcode/glm-5.3-flash` took about 33 seconds.
