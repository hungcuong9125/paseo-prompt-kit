// The pretend phone's state, and everything a tap or the clock can do to it.
window.PK = window.PK || {};
(function () {
  const R = PK.rewrite;
  const fresh = () => ({
    place: "agent", // agent | new | list
    away: false, // the phone's home screen
    seat: "agent", // whose Composer: a running agent, or a new workspace without one
    text: { agent: PK.SAMPLES[O.sample].rough, new: PK.SAMPLES.first.rough },
    jobs: { agent: null, new: null },
    sent: [],
    keyboard: false,
    full: false, // Paseo's own full-screen Composer
    controls: false, // Paseo's Agent settings sheet
    panel: null, // PromptKit's sheet: job | choose
    again: false, // the chooser is picking for a second go at the original
    tab: "rewrite",
    tall: false, // the sheet over Agent settings has been pulled up
    model: true,
    toast: null,
    push: false,
    tipped: false,
    lastAction: null,
  });
  const O = (PK.options = { actions: 1, answer: "usual", sample: "short", theme: "light", size: "large", owners: false });
  const S = (PK.state = fresh());

  let frozenAt = null; // screenshots stop the clock
  PK.freeze = (at) => (frozenAt = at);
  PK.now = () => frozenAt ?? performance.now() / 1000;

  const text = () => S.text[S.seat];
  const setText = (t) => (S.text[S.seat] = t);
  const job = () => S.jobs[S.seat];
  const setJob = (j) => (S.jobs[S.seat] = j);
  const running = () => job()?.phase === "running";
  PK.enabled = () => PK.ACTIONS.slice(0, O.actions);
  PK.elapsed = () => (running() ? Math.max(0, PK.now() - job().startedAt) : 0);

  function toast(message, icon = "check", seconds = 2.2) {
    S.toast = { message, icon, until: PK.now() + seconds };
  }

  function run(actionId, again) {
    const now = text();
    const ready = job()?.phase === "ready" ? job() : null;
    const source = again && ready ? R.version(ready, "original", now) : now;
    if (!source.trim()) return;
    const kept = ready && ready.placed !== "none" ? { ...ready, [ready.placed]: now } : ready;
    S.lastAction = actionId;
    S.again = false;
    setJob(R.start({ text: now, source, actionId, now: PK.now(), prev: kept, again }));
    // Beside an agent the pills carry the wait. In a new workspace only this sheet can.
    S.panel = S.seat === "agent" ? null : "job";
  }

  function pick(again) {
    // Without a sheet to open, the keyboard stays up and typing can go on.
    if (O.actions === 1) return run(PK.ACTIONS[0].id, again);
    S.keyboard = false;
    S.again = again;
    S.panel = "choose";
  }

  const seconds = { quick: 3, usual: PK.USUAL, error: 4, timeout: PK.LIMIT };

  function settle() {
    const watching = S.panel === "job" && !S.away;
    const quiet = watching || S.away || S.place === "list";
    if (O.answer === "error" || O.answer === "timeout") {
      setJob(R.fail(job(), O.answer));
      if (!quiet) toast(PK.FAILURES[O.answer].title, "alert", 3.2);
    } else {
      // A new workspace's Composer can be read only while the sheet inside it is open.
      const canWrite = S.seat === "agent" || (S.controls && S.panel !== null);
      const done = R.finish(job(), { text: text(), rewrite: PK.answerFor(job().source), canWrite });
      setJob(done.job);
      setText(done.text);
      S.tab = "rewrite";
      if (!quiet) {
        if (done.job.placed === "rewrite") toast("Rewritten");
        else if (done.job.why === "closed") toast("Rewrite ready. Tap the model button to see it.", "check", 5);
        else toast("Rewrite ready. Your text was left alone.", "check", 3.2);
      }
    }
    if (S.away) S.push = true;
  }

  /** Advances the clock; true when something visible changed. */
  PK.tick = () => {
    let changed = false;
    if (running() && PK.elapsed() >= seconds[O.answer]) {
      settle();
      changed = true;
    }
    if (S.toast && PK.now() > S.toast.until) {
      S.toast = null;
      changed = true;
    }
    return changed;
  };

  const act = {
    rewrite: () => pick(false),
    again: () => pick(true),
    choose: (id) => run(id, S.again),
    retry() {
      const { actionId, prev, again } = job();
      setJob(prev);
      run(actionId, again);
    },
    other() {
      const { prev, again } = job();
      setJob(prev);
      pick(again);
    },
    stop() {
      setJob(R.abandon(job()));
      act.close();
      toast("Stopped. Your text is unchanged.");
    },
    dismiss() {
      setJob(R.abandon(job()));
      act.close();
    },
    open() {
      const j = job();
      if (j.why === "closed" && text() === j.original) {
        const done = R.put(j, "rewrite", text());
        setJob(done.job);
        setText(done.text);
      }
      S.panel = "job";
      S.tab = "rewrite";
      S.keyboard = false;
    },
    put(version) {
      const done = R.put(job(), version, text());
      setJob(done.job);
      setText(done.text);
      if (S.seat === "new") act.focus();
      else act.close();
    },
    tab: (name) => (S.tab = name),
    close() {
      Object.assign(S, { panel: null, again: false, tall: false });
    },
    focus() {
      act.closecontrols();
      S.keyboard = true;
    },
    controls() {
      S.controls = true;
      S.keyboard = false;
    },
    closecontrols() {
      S.controls = false;
      act.close();
    },
    model: () => (S.model = true),
    door: () => (job() ? act.open() : act.rewrite()),
    expand() {
      S.full = true;
      S.keyboard = false;
    },
    shrink: () => (S.full = false),
    hidekeys: () => (S.keyboard = false),
    type(t) {
      setText(t);
      if (!t.trim() && job()) setJob(R.cleared(job()));
    },
    send() {
      if (!text().trim() || (S.seat === "new" && !S.model)) return;
      S.sent = S.seat === "new" ? [text()] : [...S.sent, text()];
      setText("");
      setJob(null);
      if (S.seat === "new") S.text.agent = "";
      Object.assign(S, { seat: "agent", place: "agent", keyboard: false, full: false });
      act.closecontrols();
    },
    leave: () => Object.assign(S, { away: true, push: false, keyboard: false }),
    back: () => Object.assign(S, { away: false, push: false }),
    list() {
      act.closecontrols();
      Object.assign(S, { place: "list", keyboard: false });
    },
    visit(where) {
      Object.assign(S, { place: where, seat: where });
      if (where === "new") act.tip();
    },
    /** Said once per phone: nothing beside the text can point to PromptKit here. */
    tip() {
      if (!S.tipped) toast("To rewrite this prompt, tap the model button.", "spark", 6);
      S.tipped = true;
    },
  };
  PK.act = act;

  PK.reset = (patch = {}) => Object.assign(S, fresh(), patch);
})();
