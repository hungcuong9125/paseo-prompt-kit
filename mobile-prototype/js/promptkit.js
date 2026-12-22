// What PromptKit draws: its pills, its sheet, and its row in Paseo's Agent settings.
window.PK = window.PK || {};
(function () {
  const S = PK.state;
  const I = PK.icon;
  const job = () => S.jobs[S.seat];
  const text = () => S.text[S.seat];
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  PK.esc = esc;

  const pill = (icon, label, act, cls = "") => `<button class="pill ${cls}" data-act="${act}">${icon}<span>${label}</span></button>`;
  const big = (label, act, go) => `<button class="big ${go ? "go" : ""}" data-act="${act}">${label}</button>`;
  const secondsNow = '<span class="num" data-seconds></span>';

  /** One pill says what is going on, the next one is the thing to do about it. */
  PK.pills = () => {
    const j = job();
    const rewrite = pill(I("spark"), "Rewrite", "rewrite");
    const last = pill(I("read"), "Last rewrite", "open");
    if (S.seat !== "agent") return "";
    if (!text().trim()) return j ? last : "";
    if (!j) return rewrite;
    if (j.phase === "running") return pill(I("loader", 14, "spin"), `Rewriting ${secondsNow} s`, "open") + pill(I("stop"), "Stop", "stop");
    if (j.phase === "failed") return pill(I("alert", 14, "warn"), PK.FAILURES[j.kind].pill, "open") + pill(I("retry"), "Try again", "retry");
    if (j.placed === "rewrite") return pill(I("undo"), "Undo", "put:original") + pill(I("read"), "Read", "open");
    if (j.placed === "original") return rewrite + pill(I("redo"), "Redo", "put:rewrite");
    if (j.why === "cleared") return rewrite + last;
    return pill(`<span style="color:var(--accent-bright)">${I("dot")}</span>`, "Rewrite ready", "open");
  };

  function chooser() {
    const rows = PK.enabled().map(
      (a) => `<button class="choice" data-act="choose:${a.id}">${I(a.icon)}<span class="what"><b>${a.title}</b><span>${a.about}</span></span>${
        S.lastAction === a.id ? '<span class="last">Last used</span>' : ""
      }</button>`,
    );
    return `<div class="pk"><p class="pad sub" style="margin:0 0 6px">How should it be rewritten?</p><div class="scroller">${rows.join("")}</div></div>`;
  }

  function waiting(j) {
    const at = (PK.USUAL / PK.LIMIT) * 100;
    const action = PK.ACTIONS.find((a) => a.id === j.actionId).title;
    const note =
      S.seat === "agent"
        ? "Carry on with something else if you like. The rewrite goes into your Composer when it's done, and Undo brings your own words back."
        : "Keep this open and the rewrite goes straight into your prompt. If you close it, it waits for you here.";
    return `<div class="pk"><div class="rail"><h2>Rewriting</h2><p class="sub" style="margin-top:2px">${action}</p>
      <p class="big-num">${secondsNow}<small>s</small></p>
      <div class="line"><i data-bar></i><b style="left:${at}%"></b></div>
      <div class="ends"><span style="left:${at}%;transform:translateX(-50%)">usually ${PK.USUAL} s</span><span style="right:0">stops at ${PK.LIMIT} s</span></div></div>
      <p class="note" data-wait-note>${note}</p>
      <div class="foot">${big(`${I("stop")} Stop`, "stop")}${S.seat === "agent" ? big("Carry on", "close", true) : ""}</div></div>`;
  }

  function failure(j) {
    const f = PK.FAILURES[j.kind];
    return `<div class="pk"><div class="pad"><span class="warn">${I("alert", 28)}</span><h2 style="margin-top:10px">${f.title}</h2>
      <p class="sub">${f.body}</p><p class="sub">${f.hint}</p></div>
      <div class="foot" style="margin-top:10px">${PK.enabled().length > 1 ? big("Other action", "other") : big("Leave it", "dismiss")}${big("Try again", "retry", true)}</div></div>`;
  }

  const inline = (t) => esc(t).replace(/`([^`]+)`/g, "<code>$1</code>");
  const prose = (t) =>
    t
      .split(/\n{2,}/)
      .map((block) => {
        if (block.startsWith("## ")) return `<h3>${inline(block.slice(3))}</h3>`;
        if (block.startsWith("- ")) return `<ul>${block.split("\n").map((l) => `<li>${inline(l.replace(/^- /, ""))}</li>`).join("")}</ul>`;
        return `<p>${inline(block)}</p>`;
      })
      .join("");

  function reader(j) {
    const v = S.tab;
    const shown = PK.rewrite.version(j, v, text());
    const here = j.placed === v;
    const words = shown.trim().split(/\s+/).length;
    const newer = j.why === "typed" || j.why === "closed";
    const where = here ? `${I("check", 16)} In your Composer` : v === "rewrite" ? "Not in your Composer" : "What you wrote";
    const note =
      v === "rewrite" && newer
        ? `<p class="note" style="margin:12px 16px 0">${j.why === "typed" ? "You kept typing, so your text was left alone. " : "Your prompt changed since, so it was left alone. "}Undo works if you replace it.</p>`
        : "";
    const again = v === "rewrite" && newer ? big("Rewrite new text", "rewrite") : big("Rewrite again", "again");
    let foot;
    if (here) foot = again + big("Edit in Composer", "focus", true);
    else if (v === "rewrite") foot = again + big("Put in Composer", "put:rewrite", true);
    else if (j.placed === "none" && text().trim()) foot = big("Back to the rewrite", "tab:rewrite");
    else foot = big("Put original back", "put:original", true);
    const tab = (id, label) => `<button role="tab" aria-selected="${v === id}" data-act="tab:${id}">${label}</button>`;
    return `<div class="pk"><div class="scroller" data-reader><div class="tabs" role="tablist">${tab("rewrite", "Rewrite")}${tab("original", "Original")}</div>${note}
      <p class="where ${here ? "here" : ""}">${where}<span>${words} words</span></p><div class="prose">${prose(shown)}</div></div><div class="foot">${foot}</div></div>`;
  }

  PK.panel = () => {
    if (S.panel === "choose") return chooser();
    const j = job();
    return { running: waiting, failed: failure, ready: reader }[j.phase](j);
  };

  /** The door in a new workspace, where no pill can be shown. */
  PK.settingsRow = () => {
    const j = job();
    let title = "Rewrite prompt";
    let detail = PK.enabled().length > 1 ? "Choose how, then read it here" : "Make it clear before you send it";
    let off = false;
    let icon = I("spark");
    if (!S.model) [detail, off] = ["Choose a model above first", true];
    else if (!text().trim() && !j) [detail, off] = ["Write your prompt first", true];
    else if (j?.phase === "running") [title, detail, icon] = [`Rewriting ${secondsNow} s`, "Tap to watch or stop", I("loader", 20, "spin")];
    else if (j?.phase === "failed") [title, detail, icon] = [PK.FAILURES[j.kind].pill, "Tap to try again", I("alert", 20, "warn")];
    else if (j?.phase === "ready" && j.placed === "none") [title, detail, icon] = ["Rewrite ready", "Tap to read it", `<span style="color:var(--accent-bright)">${I("dot")}</span>`];
    else if (j?.phase === "ready") [title, detail] = [j.placed === "rewrite" ? "Undo or read the rewrite" : "Your original is back", "Both versions are kept"];
    return `<div class="card pkcard"><button class="row pkrow" data-act="door" ${off ? "disabled" : ""}>${icon}<span>${title}<small>${detail}</small></span><span class="end">${I("right", 18)}</span></button></div>`;
  };

  /** Moves the seconds without redrawing what a thumb may be on. */
  PK.showSeconds = (root) => {
    const s = PK.elapsed();
    for (const el of root.querySelectorAll("[data-seconds]")) el.textContent = Math.floor(s);
    for (const el of root.querySelectorAll("[data-bar]")) el.style.width = `${Math.min(100, (s / PK.LIMIT) * 100)}%`;
    if (s > PK.USUAL + 3)
      for (const el of root.querySelectorAll("[data-wait-note]")) el.textContent = `Slower than usual. It stops by itself at ${PK.LIMIT} seconds and your prompt stays as it is.`;
  };
})();
