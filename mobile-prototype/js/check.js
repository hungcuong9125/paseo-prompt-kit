// Taps through the prototype the way a thumb would and measures every state. Needs a local server.
(async function () {
  const frame = document.querySelector("iframe");
  const results = (window.RESULTS = []);
  const note = (name, ok, detail = "") => {
    results.push({ name, ok, detail });
    const li = document.createElement("li");
    li.className = ok ? "" : "bad";
    li.textContent = `${ok ? "ok" : "FAILED"}: ${name} ${detail}`;
    document.querySelector("ol").append(li);
  };
  let PK, doc, at;

  async function open(size, theme) {
    const [w, h] = size === "small" ? [360, 640] : [430, 932];
    Object.assign(frame, { width: w, height: h, src: `index.html?bare&theme=${theme}&check=${Math.random()}` });
    await new Promise((r) => (frame.onload = r));
    PK = frame.contentWindow.PK;
    doc = frame.contentDocument;
    pass(0);
  }
  /** Moves the prototype's clock. */
  function pass(seconds) {
    at = seconds === 0 ? 5000 : at + seconds;
    PK.freeze(at);
    if (PK.tick()) PK.draw();
  }
  const area = () => doc.querySelector(".composer textarea").value;
  const pills = () => [...doc.querySelectorAll(".pill")].map((p) => p.textContent.trim()).join(" | ");
  /** Taps what is really on top at that button's centre; a covered or missing button fails. */
  function tap(label) {
    const named = (b) => [b.textContent.trim(), b.getAttribute("aria-label")];
    const buttons = [...doc.querySelectorAll("button")];
    const exact = buttons.filter((b) => named(b).includes(label));
    const all = exact.length ? exact : buttons.filter((b) => named(b)[0].startsWith(label));
    for (const b of all.reverse()) {
      const r = b.getBoundingClientRect();
      const hit = doc.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (hit && b.contains(hit) && !b.disabled) return hit.dispatchEvent(new frame.contentWindow.MouseEvent("click", { bubbles: true }));
    }
    throw new Error(`cannot tap "${label}"; pills: ${pills()}`);
  }
  const type = (t) => [...t].forEach((c) => tap(c === " " ? "space" : c));
  const same = (what, got, want) => {
    if (got !== want) throw new Error(`${what}: got "${got}", want "${want}"`);
  };
  async function journey(name, steps) {
    await open("small", "light");
    try {
      await steps(PK.SAMPLES);
      note(name, true);
    } catch (e) {
      note(name, false, e.message);
    }
  }

  await journey("one tap rewrites in place; undo and redo never run the model", (s) => {
    tap("Rewrite");
    pass(9);
    same("text", area(), s.short.rewrite);
    tap("Undo");
    same("undone", area(), s.short.rough);
    tap("Redo");
    same("redone", area(), s.short.rewrite);
    same("pills", pills(), "Undo | Read");
  });
  await journey("edits to the rewrite survive undo and redo", (s) => {
    tap("Rewrite");
    pass(9);
    type(" ok");
    tap("Undo");
    tap("Redo");
    same("text", area(), `${s.short.rewrite} ok`);
  });
  await journey("six actions: choose one, it runs, and is marked next time", () => {
    PK.options.actions = 6;
    tap("Rewrite");
    tap("Review");
    pass(9);
    tap("Read");
    tap("Rewrite again");
    same("last used", doc.querySelector(".last").closest("button").querySelector("b").textContent, "Review");
  });
  await journey("stop leaves the text alone, and nothing arrives later", (s) => {
    tap("Rewrite");
    pass(5);
    tap("Stop");
    pass(30);
    same("text", area(), s.short.rough);
    same("pills", pills(), "Rewrite");
  });
  await journey("stopping a second go gives the first rewrite back", (s) => {
    tap("Rewrite");
    pass(9);
    tap("Read");
    tap("Rewrite again");
    pass(3);
    tap("Stop");
    same("text", area(), s.short.rewrite);
    same("pills", pills(), "Undo | Read");
  });
  await journey("typed during the wait: kept, then replaced by choice, then undone", (s) => {
    tap("Rewrite");
    pass(3);
    doc.querySelector(".composer textarea").focus();
    PK.state.keyboard = true;
    PK.draw();
    type(" also");
    const mine = `${s.short.rough} also`;
    pass(9);
    same("kept", area(), mine);
    tap("Rewrite ready");
    tap("Put in Composer");
    same("replaced", area(), s.short.rewrite);
    tap("Undo");
    same("mine again", area(), mine);
  });
  await journey("closing the sheet during a wait loses nothing", (s) => {
    tap("Rewrite");
    pass(2);
    tap("Rewriting");
    tap("Carry on");
    pass(9);
    same("text", area(), s.short.rewrite);
  });
  await journey("a finished rewrite survives closing and reopening the reader", () => {
    PK.options.sample = "long";
    PK.reset();
    PK.draw();
    tap("Rewrite");
    pass(9);
    tap("Read");
    tap("Close");
    tap("Read");
    same("running again", String(PK.state.jobs.agent.phase), "ready");
    const el = doc.querySelector("[data-reader]");
    el.scrollTop = 1e6;
    if (el.scrollTop < 800) throw new Error("the long text does not scroll");
    tap("Edit in Composer");
    same("keyboard", String(PK.state.keyboard), "true");
  });
  for (const kind of ["error", "timeout"])
    await journey(`${kind}: text kept, try again works`, (s) => {
      PK.options.answer = kind;
      tap("Rewrite");
      pass(25);
      same("text", area(), s.short.rough);
      tap(PK.FAILURES[kind].pill);
      PK.options.answer = "usual";
      tap("Try again");
      pass(9);
      same("text", area(), s.short.rewrite);
    });
  await journey("out of the app and back through the notification", (s) => {
    tap("Rewrite");
    pass(2);
    tap("Leave the app");
    pass(9);
    tap("Faster notes search");
    same("text", area(), s.short.rewrite);
    same("pills", pills(), "Undo | Read");
  });
  await journey("on another screen and back", (s) => {
    tap("Rewrite");
    tap("Workspaces");
    pass(9);
    tap("Faster notes search");
    same("text", area(), s.short.rewrite);
  });
  await journey("sending clears the pills", () => {
    tap("Rewrite");
    pass(9);
    tap("Send");
    same("text", area(), "");
    same("pills", pills(), "");
  });
  await journey("new workspace: choose a model, rewrite, edit, send", (s) => {
    tap("Workspaces");
    tap("New workspace");
    PK.state.model = false;
    PK.draw();
    same("no pill here", pills(), "");
    tap("Agent settings");
    tap("Model");
    tap("Rewrite prompt");
    pass(9);
    tap("Edit in Composer");
    same("text", area(), s.first.rewrite);
    tap("Send");
    same("now with an agent", PK.state.place, "agent");
  });
  await journey("new workspace: sheet closed early, the rewrite waits, undo works", (s) => {
    tap("Workspaces");
    tap("New workspace");
    tap("Agent settings");
    tap("Rewrite prompt");
    PK.act.closecontrols();
    PK.draw();
    pass(9);
    same("untouched", area(), s.first.rough);
    tap("Agent settings");
    tap("Rewrite ready");
    same("placed on opening", area(), s.first.rewrite);
    tap("Original");
    tap("Put original back");
    same("original", area(), s.first.rough);
  });

  for (const size of ["small", "large"])
    for (const theme of ["light", "dark"]) {
      await open(size, theme);
      const bad = [];
      for (const scene of PK.SCENES) {
        PK.show(scene.id);
        const W = frame.clientWidth;
        const H = frame.clientHeight;
        for (const b of doc.querySelectorAll(".pk button, .pkcard button, .pill")) {
          const r = b.getBoundingClientRect();
          if (!b.offsetParent) continue; // the Composer is not on this screen
          const min = b.classList.contains("pill") ? 32 : 44;
          if (r.height < min) bad.push(`${scene.id}: "${b.textContent.trim()}" is ${r.height} high`);
          if (r.left < 0 || r.right > W) bad.push(`${scene.id}: "${b.textContent.trim()}" leaves the screen`);
          if (b.scrollWidth > b.clientWidth + 1) bad.push(`${scene.id}: "${b.textContent.trim()}" is cut`);
          if (b.matches(".foot button") && r.bottom > H - 22) bad.push(`${scene.id}: "${b.textContent.trim()}" is under the home bar`);
        }
        if (doc.documentElement.scrollWidth > W) bad.push(`${scene.id}: scrolls sideways`);
      }
      note(`${PK.SCENES.length} states fit, ${size} ${theme}`, bad.length === 0, bad.join("; "));
    }
  window.DONE = true;
})();
