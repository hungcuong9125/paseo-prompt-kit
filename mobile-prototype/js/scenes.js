// Every state of the journey, in order. Each is reached by the same taps a person makes.
window.PK = window.PK || {};
(function () {
  const S = PK.state;
  const O = PK.options;
  const act = PK.act;

  /** Lets the pretend model finish now, or moves the wait to `seconds`. */
  const finish = () => {
    S.jobs[S.seat].startedAt = PK.now() - PK.LIMIT;
    PK.tick();
  };
  const wait = (seconds) => (S.jobs[S.seat].startedAt = PK.now() - seconds - 0.01);
  const go = (action = "general") => {
    act.rewrite();
    if (S.panel === "choose") act.choose(action);
  };
  const quiet = () => (S.toast = null);
  const inNew = () => {
    PK.reset({ place: "new", seat: "new" });
    act.controls();
  };

  PK.SCENES = [
    { id: "write", group: "Rewrite and send", name: "A rough prompt, ready to rewrite", hint: "Tap Rewrite, just above the text.", set: () => (S.keyboard = true) },
    { id: "choose", name: "Choosing how, with six actions", hint: "Tap one. With a single action switched on, this step is skipped.", set: () => { S.lastAction = "debug"; act.rewrite(); } },
    { id: "waiting", name: "Waiting", hint: "Keep reading or typing. Stop is one tap. Tap Rewriting to see more.", set: () => { go(); wait(6); } },
    { id: "waiting-detail", name: "Waiting, up close", hint: "Carry on closes this. The rewrite keeps going.", set: () => { go(); wait(6); act.open(); } },
    { id: "waiting-slow", name: "Slower than usual", answer: "timeout", hint: "It says so, and when it will give up.", set: () => { go(); wait(17); act.open(); } },
    { id: "short", name: "A short result", hint: "It is already in the Composer. Tap Undo, Read, or send it.", set: () => { go(); finish(); } },
    { id: "undone", name: "Back to the original", hint: "Redo brings the rewrite back without running the model.", set: () => { go(); finish(); act.put("original"); quiet(); } },
    { id: "long", group: "A very long result", name: "In the Composer", sample: "long", hint: "Tap Read to see all of it.", set: () => { go(); finish(); } },
    { id: "long-read", name: "Reading it", sample: "long", hint: "Scroll. The buttons stay under your thumb.", set: () => { go(); finish(); quiet(); act.open(); } },
    { id: "long-end", name: "Reading to the end", sample: "long", scroll: true, hint: "Edit in Composer closes this and brings up the keyboard.", set: () => { go(); finish(); quiet(); act.open(); } },
    { id: "long-original", name: "Comparing with the original", sample: "long", hint: "Put original back swaps it. The rewrite is kept.", set: () => { go(); finish(); quiet(); act.open(); act.tab("original"); } },
    { id: "typed", group: "When things go differently", name: "You kept typing", hint: "Nothing was overwritten. Tap Rewrite ready.", set: () => { S.keyboard = true; go(); S.keyboard = true; act.type(S.text.agent + PK.MORE_TYPING); finish(); } },
    { id: "typed-read", name: "You kept typing: your choice", hint: "Put it in anyway, or rewrite the newer text.", set: () => { go(); act.type(S.text.agent + PK.MORE_TYPING); finish(); quiet(); act.open(); } },
    { id: "error", name: "An error", answer: "error", hint: "Try again is one tap. Tap the message for the reason.", set: () => { go(); finish(); } },
    { id: "error-detail", name: "An error, explained", answer: "error", hint: "Try again, or leave it for now.", set: () => { go(); finish(); quiet(); act.open(); } },
    { id: "timeout", name: "A timeout", answer: "timeout", hint: "Same shape as an error.", set: () => { go(); finish(); } },
    { id: "timeout-detail", name: "A timeout, explained", answer: "timeout", hint: "Try again, or leave it for now.", set: () => { go(); finish(); quiet(); act.open(); } },
    { id: "left-app", group: "Leaving and coming back", name: "Out of the app, then it is done", hint: "Tap the notification or the Paseo icon.", set: () => { go(); act.leave(); finish(); } },
    { id: "left-app-back", name: "Back in the app", hint: "The rewrite is in place, with Undo.", set: () => { go(); act.leave(); finish(); act.back(); } },
    { id: "left-screen", name: "On another screen while it runs", hint: "Tap Faster notes search to go back.", set: () => { go(); wait(4); act.list(); } },
    { id: "left-screen-back", name: "Back on the screen", hint: "Nothing was lost.", set: () => { go(); act.list(); finish(); act.visit("agent"); } },
    { id: "new", group: "First prompt in a new workspace", name: "No agent yet, no model chosen", hint: "There is no strip above the text here. Tap Select model.", set: () => { PK.reset({ place: "new", seat: "new", model: false }); S.keyboard = true; act.tip(); } },
    { id: "new-no-model", name: "PromptKit waits for a model", hint: "Tap Model to choose one.", set: () => { inNew(); S.model = false; } },
    { id: "new-door", name: "Ready to rewrite", hint: "Tap Rewrite prompt.", set: inNew },
    { id: "new-waiting", name: "Waiting", hint: "Here the wait lives in this sheet.", set: () => { inNew(); go(); wait(6); } },
    { id: "new-read", name: "The result", hint: "Tap Edit in Composer to go on.", set: () => { inNew(); go(); finish(); } },
    { id: "new-done", name: "In the Composer, before sending", hint: "To undo, tap the model button, then PromptKit.", set: () => { inNew(); go(); finish(); act.focus(); } },
    { id: "new-closed", name: "The sheet was closed too early", hint: "Tap the model button to find the rewrite.", set: () => { inNew(); go(); act.closecontrols(); finish(); } },
    { id: "new-ready", name: "It waited for you", hint: "Tap Rewrite ready.", set: () => { inNew(); go(); act.closecontrols(); finish(); quiet(); act.controls(); } },
  ];

  PK.show = (id) => {
    const scene = PK.SCENES.find((s) => s.id === id);
    O.sample = scene.sample ?? "short";
    O.answer = scene.answer ?? "usual";
    if (scene.id === "choose") O.actions = 6;
    PK.reset();
    scene.set();
    PK.draw();
    if (scene.scroll) {
      const el = document.querySelector("[data-reader]");
      el.scrollTop = el.scrollHeight;
    }
    return scene;
  };
})();
