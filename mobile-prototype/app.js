// The prototype's behaviour: one rewrite record per Composer, drawn by every surface that shows it.
(function () {
  const C = window.PK_CONTENT;
  const I = window.icon;
  const q = new URLSearchParams(location.search);
  const SHOT = q.has("shot");
  const COARSE = window.matchMedia("(pointer: coarse)").matches;
  const CAP_MS = 27000;
  const RUN_MS = { short: 5200, long: 7800, error: 3400, timeout: CAP_MS };

  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const words = (s) => (s.trim() === "" ? 0 : s.trim().split(/\s+/).length);
  const secs = (ms) => `${Math.max(0, Math.floor(ms / 1000))} s`;
  const action = (id) => C.actions.find((a) => a.id === id) || C.actions[0];

  function newPk() {
    return {
      phase: "idle", // idle | running | checking | ready | error | timeout | interrupted
      sheet: false,
      choose: false,
      view: "rewrite",
      actionId: "general",
      lastActionId: null,
      source: "",
      result: "",
      startedAt: 0,
      elapsedMs: 0,
      speed: 1,
      outcome: "short",
      tookMs: 0,
      original: null,
      usedText: null,
      conflict: false,
      details: false,
      expanded: false,
      finishedAway: false,
      runId: 0,
    };
  }

  function initialState() {
    return {
      theme: q.get("theme") === "light" ? "light" : "dark",
      size: q.get("size") === "large" ? "large" : "small",
      actions: 1,
      outcome: "short",
      awayOutcome: "kept",
      screen: "agent", // agent | other | sessions | draft
      away: false,
      kb: false,
      toast: null,
      frozen: false,
      panel: false,
      hint: "Tap PromptKit, just above the Composer.",
      composers: { a1: C.shortOriginal, a2: "", d1: C.draftOriginal },
      sent: { a1: [], a2: [], d1: [] },
      pk: { a1: newPk(), a2: newPk(), d1: newPk() },
      draft: { model: null, sheet: false, picker: false },
      typicalMs: null,
    };
  }
  let S = initialState();
  let toastTimer = null;

  // ---------- rewrite record ----------
  const activeKey = () => (S.screen === "other" ? "a2" : S.screen === "draft" ? "d1" : "a1");
  const isUsed = (key) => S.pk[key].usedText !== null && S.composers[key] === S.pk[key].usedText;
  const resultFor = (key, outcome) => (key === "d1" ? C.draftRewrite : outcome === "long" ? C.longRewrite : C.shortRewrite);

  function start(key, actionId, source) {
    const pk = S.pk[key];
    const text = source ?? S.composers[key];
    if (text.trim() === "") return;
    Object.assign(pk, {
      phase: "running",
      choose: false,
      view: "rewrite",
      actionId,
      lastActionId: actionId,
      source: text,
      result: "",
      startedAt: Date.now(),
      elapsedMs: 0,
      outcome: S.outcome,
      speed: S.outcome === "timeout" ? 5 : 1,
      conflict: false,
      details: false,
      expanded: false,
      finishedAway: false,
      runId: pk.runId + 1,
    });
    render();
  }

  function finish(key) {
    const pk = S.pk[key];
    pk.tookMs = Math.min(pk.elapsedMs, CAP_MS);
    if (pk.outcome === "error") pk.phase = "error";
    else if (pk.outcome === "timeout") {
      pk.phase = "timeout";
      pk.tookMs = CAP_MS;
    } else {
      pk.phase = "ready";
      pk.result = resultFor(key, pk.outcome);
      S.typicalMs = pk.tookMs;
    }
    const visible = activeKey() === key && !S.away;
    const surfaceOpen = key === "d1" ? S.draft.sheet : pk.sheet;
    if (visible && !surfaceOpen && key !== "d1") {
      if (pk.phase === "ready") toast("Rewrite ready. Tap the PromptKit pill to read it.", "success");
      else toast(pk.phase === "timeout" ? "Rewrite timed out. Tap the pill for details." : "Rewrite failed. Tap the pill for details.", "error");
    }
    render();
  }

  function cancel(key) {
    const pk = S.pk[key];
    Object.assign(pk, { phase: "idle", runId: pk.runId + 1, sheet: false, choose: false });
    if (key === "d1") S.draft.sheet = true;
    toast("Rewrite cancelled. Your Composer is unchanged.");
    render();
  }

  function apply(key) {
    const pk = S.pk[key];
    pk.original = S.composers[key];
    S.composers[key] = pk.result;
    pk.usedText = pk.result;
    pk.conflict = false;
    pk.sheet = false;
    if (key === "d1") S.draft.sheet = false;
    S.kb = true;
    render();
  }

  function use(key) {
    const pk = S.pk[key];
    const now = S.composers[key];
    if (now !== pk.source && now !== pk.usedText) {
      pk.conflict = true;
      render();
      return;
    }
    apply(key);
  }

  function restore(key) {
    const pk = S.pk[key];
    S.composers[key] = pk.original;
    pk.usedText = null;
    toast("Original restored.");
    render();
  }

  function discard(key) {
    const keep = S.pk[key].runId;
    S.pk[key] = Object.assign(newPk(), { runId: keep + 1 });
    toast("Rewrite discarded.");
    render();
  }

  function pressPill(key) {
    const pk = S.pk[key];
    if (pk.phase === "checking") return;
    if (isUsed(key)) {
      restore(key);
      return;
    }
    pk.sheet = true;
    S.kb = false;
    if (document.activeElement) document.activeElement.blur();
    if (pk.phase === "idle" && S.composers[key].trim() !== "") {
      if (S.actions === 1) {
        start(key, "general");
        return;
      }
      pk.choose = true;
    }
    render();
  }

  function leaveApp() {
    S.away = true;
    S.kb = false;
    render();
  }

  function returnToApp() {
    S.away = false;
    const lost = S.awayOutcome === "lost";
    const checking = [];
    for (const key of Object.keys(S.pk)) {
      const pk = S.pk[key];
      if (pk.phase !== "running") continue;
      pk.phase = "checking";
      checking.push(key);
    }
    render();
    if (checking.length === 0) return;
    setTimeout(() => {
      for (const key of checking) {
        const pk = S.pk[key];
        if (pk.phase !== "checking") continue;
        if (lost) {
          pk.phase = "interrupted";
          render();
        } else if (pk.finishedAway) {
          finish(key);
          if (pk.phase === "ready" && key !== "d1" && !pk.sheet) {
            toast("Your rewrite finished while you were away.", "success");
            render();
          }
        } else {
          pk.phase = "running";
          render();
        }
      }
    }, 1100);
  }

  function tick() {
    if (S.frozen) return;
    const now = Date.now();
    for (const key of Object.keys(S.pk)) {
      const pk = S.pk[key];
      if (pk.phase !== "running" && pk.phase !== "checking") continue;
      pk.elapsedMs = (now - pk.startedAt) * pk.speed;
      if (pk.elapsedMs >= RUN_MS[pk.outcome]) {
        if (S.away || pk.phase === "checking") pk.finishedAway = true;
        else finish(key);
      }
      document.querySelectorAll(`[data-elapsed="${key}"]`).forEach((el) => (el.textContent = secs(Math.min(pk.elapsedMs, CAP_MS))));
    }
  }

  function toast(text, kind = "default") {
    S.toast = { text, kind };
    if (toastTimer) clearTimeout(toastTimer);
    if (!S.frozen) {
      toastTimer = setTimeout(() => {
        S.toast = null;
        render();
      }, kind === "error" ? 3200 : 2600);
    }
  }

  // ---------- markdown-ish reading view ----------
  function inline(s) {
    return esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function prose(text) {
    const out = [];
    let list = null;
    const close = () => {
      if (list) out.push(`</${list}>`);
      list = null;
    };
    for (const raw of text.split("\n")) {
      const line = raw.trimEnd();
      let m;
      if (line.trim() === "") close();
      else if ((m = line.match(/^##\s+(.*)/))) {
        close();
        out.push(`<h4>${inline(m[1])}</h4>`);
      } else if ((m = line.match(/^- (.*)/))) {
        if (list !== "ul") {
          close();
          out.push("<ul>");
          list = "ul";
        }
        out.push(`<li>${inline(m[1])}</li>`);
      } else if ((m = line.match(/^\d+\. (.*)/))) {
        if (list !== "ol") {
          close();
          out.push("<ol>");
          list = "ol";
        }
        out.push(`<li>${inline(m[1])}</li>`);
      } else {
        close();
        out.push(`<p>${inline(line)}</p>`);
      }
    }
    close();
    return out.join("");
  }

  // ---------- phone chrome ----------
  function statusBar() {
    const island = S.size === "large" ? '<span class="island"></span>' : "";
    return `<div class="statusbar"><span class="sb-time">9:41</span>${island}<span class="sb-right"><i class="sb-signal"></i><i class="sb-battery"></i></span></div>`;
  }

  function homeBar() {
    return `<button class="homebar" data-act="leave" aria-label="Go to the home screen (leave the app)"><i></i></button>`;
  }

  function header(title, sub) {
    return `<header class="appbar">
      <button class="iconbtn" data-act="sessions" aria-label="Sessions">${I("menu", 20)}</button>
      <div class="appbar-title"><b>${esc(title)}</b><span>${esc(sub)}</span></div>
      <span class="iconbtn inert">${I("more", 18)}</span>
    </header>`;
  }

  function transcript(lines, sent) {
    const agent = lines.map((t) => `<p class="msg">${esc(t)}</p>`).join("");
    const mine = sent.map((t) => `<div class="msg-user">${esc(t.length > 220 ? t.slice(0, 220) + "…" : t)}</div>`).join("");
    return `<main class="transcript" data-act="dismissKb">${agent}${mine}</main>`;
  }

  function pill(key) {
    const pk = S.pk[key];
    let ic = I("sparkles", 15);
    let label = "PromptKit";
    let cls = "";
    if (isUsed(key)) {
      ic = I("undo", 15);
      label = "Undo rewrite";
      cls = "pk-used";
    } else if (pk.phase === "running") {
      ic = '<span class="spin"></span>';
      label = `Rewriting <span data-elapsed="${key}">${secs(pk.elapsedMs)}</span>`;
      cls = "pk-running";
    } else if (pk.phase === "checking") {
      ic = '<span class="spin"></span>';
      label = "Checking…";
      cls = "pk-running";
    } else if (pk.phase === "ready") {
      ic = `${I("sparkles", 15)}<span class="dot"></span>`;
      label = "Rewrite ready";
      cls = "pk-ready";
    } else if (pk.phase === "error" || pk.phase === "timeout" || pk.phase === "interrupted") {
      ic = I("alert", 15);
      label = pk.phase === "timeout" ? "Timed out" : pk.phase === "interrupted" ? "Interrupted" : "Rewrite failed";
      cls = "pk-failed";
    }
    return `<button class="pill ${cls}" data-act="pill" data-key="${key}" aria-label="PromptKit: ${label.replace(/<[^>]+>/g, "")}"><span class="pill-ic">${ic}</span><span>${label}</span></button>`;
  }

  function track(key) {
    return `<div class="track" id="track"><span class="pill inert">${I("listChecks", 15)}<span>Tasks 2/5</span></span>${pill(key)}</div>`;
  }

  function composer(key, modelLabel, modelMissing) {
    const text = S.composers[key];
    const placeholder = "Message, @files, /commands";
    const trailing =
      text.trim() === ""
        ? `<span class="iconbtn inert">${I("mic", 19)}</span><span class="iconbtn inert">${I("wave", 19)}</span>`
        : `<span class="iconbtn inert">${I("mic", 19)}</span><button class="send" data-act="send" aria-label="Send">${I("arrowUp", 18)}</button>`;
    const chipAct = key === "d1" ? 'data-act="modelSheet"' : 'data-act="modelHint"';
    return `<div class="composer ${S.kb ? "focused" : ""}">
      <textarea id="composer-input" data-key="${key}" placeholder="${placeholder}" rows="1">${esc(text)}</textarea>
      <div class="composer-row">
        <span class="iconbtn inert">${I("paperclip", 19)}</span>
        <button class="model-chip ${modelMissing ? "missing" : ""}" ${chipAct}>${I("bot", 16)}<span>${esc(modelLabel)}</span>${I("chevronDown", 14)}</button>
        <span class="grow"></span>${trailing}
      </div>
    </div>`;
  }

  function keyboard() {
    if (!S.kb || (COARSE && !SHOT)) return "";
    const row = (keys, extra = "") => `<div class="kb-row ${extra}">${keys.split("").map((k) => `<i>${k}</i>`).join("")}</div>`;
    return `<div class="keyboard" data-act="dismissKb" aria-hidden="true">${row("qwertyuiop")}${row("asdfghjkl", "inset")}<div class="kb-row"><i class="wide">⇧</i>${"zxcvbnm".split("").map((k) => `<i>${k}</i>`).join("")}<i class="wide">⌫</i></div><div class="kb-row"><i class="wide">123</i><i class="space">space</i><i class="wide">return</i></div></div>`;
  }

  // ---------- PromptKit sheet (pill popover; a bottom sheet on a phone) ----------
  function btn(act, label, kind = "secondary", ic = "", extra = "") {
    return `<button class="btn ${kind}" data-act="${act}" ${extra}>${ic ? I(ic, 18) : ""}<span>${label}</span></button>`;
  }

  function quote(text, cls = "") {
    return `<div class="quote ${cls}"><span>${esc(text)}</span></div>`;
  }

  function sheetChoose(key) {
    const pk = S.pk[key];
    const src = S.composers[key];
    const rows = C.actions
      .map(
        (a) => `<button class="action-row" data-act="run" data-action="${a.id}">
          <span class="action-ic">${I(a.icon, 18)}</span>
          <span class="action-text"><b>${esc(a.title)}</b><span>${esc(a.desc)}</span></span>
          ${pk.lastActionId === a.id ? '<span class="tag">Last used</span>' : I("chevronRight", 16, "muted")}
        </button>`,
      )
      .join("");
    return {
      body: `<div class="label">From your Composer · ${words(src)} words</div>${quote(src, "clamp2")}<div class="label gap">Rewrite as</div><div class="action-list">${rows}</div>`,
      foot: "",
    };
  }

  function sheetEmpty() {
    return {
      body: `<div class="state">${I("chat", 28, "muted")}<h3>Nothing to rewrite yet</h3><p>Write your prompt in the Composer, then tap PromptKit.</p></div>`,
      foot: btn("backToComposer", "Back to Composer", "primary wide"),
    };
  }

  function sheetWaiting(key) {
    const pk = S.pk[key];
    const a = action(pk.actionId);
    const usual = S.typicalMs ? `Usually about ${Math.max(1, Math.round(S.typicalMs / 1000))} s here.` : "This can take up to 27 s.";
    const checking = pk.phase === "checking";
    return {
      body: `<div class="wait-head"><span class="spin big"></span><div><b>${checking ? "Checking for your rewrite…" : "Rewriting"}</b><span>${esc(a.title)} · ${esc(C.model)}</span></div><span class="elapsed" data-elapsed="${key}">${secs(pk.elapsedMs)}</span></div>
        <div class="bar"><i></i></div>
        <p class="hint">${usual} You can hide this and keep working. The result waits on the PromptKit pill.</p>
        <div class="label">Your prompt</div>${quote(pk.source, "dim shimmer")}`,
      foot: `${btn("cancel", "Cancel", "secondary danger-text")}${btn("hide", "Hide", "secondary", "hide")}`,
    };
  }

  function sheetResult(key) {
    const pk = S.pk[key];
    const a = action(pk.actionId);
    const used = isUsed(key);
    const showing = pk.view === "original" ? pk.source : pk.result;
    const chip =
      S.actions > 1
        ? `<button class="chip" data-act="choose">${I(a.icon, 14)}<span>${esc(a.title)}</span>${I("chevronDown", 13)}</button>`
        : `<span class="meta-action">${I(a.icon, 14)}<span>${esc(a.title)}</span></span><span>·</span>`;
    const usedNote = used
      ? `<div class="note ok">${I("check", 16)}<span>This rewrite is in your Composer.</span><button class="link" data-act="restore">Restore original</button></div>`
      : "";
    const body = `<div class="result-top">
        <div class="seg" role="tablist"><button class="${pk.view === "rewrite" ? "on" : ""}" data-act="view" data-view="rewrite">Rewrite</button><button class="${pk.view === "original" ? "on" : ""}" data-act="view" data-view="original">Original</button></div>
        <button class="iconbtn round" data-act="copy" aria-label="Copy">${I("copy", 17)}</button>
      </div>
      <div class="meta">${chip}<span>${secs(pk.tookMs)}</span><span>·</span><span>${words(showing)} words</span></div>
      ${usedNote}
      <article class="prose ${pk.view === "original" ? "orig" : ""}">${pk.view === "original" ? `<p>${esc(pk.source)}</p>` : prose(pk.result)}</article>
      <button class="link muted discard" data-act="discard">Discard this rewrite</button>`;
    let foot;
    if (pk.conflict) {
      foot = `<div class="conflict">${I("alert", 16)}<span>You changed the Composer after this started. Replace it anyway, or rewrite again from your new text.</span></div>
        <div class="foot-row">${btn("rewriteNew", "Rewrite again", "secondary", "refresh")}${btn("replace", "Replace anyway", "primary")}</div>`;
    } else if (used) {
      foot = `${btn("again", "Try again", "secondary", "refresh")}${btn("backToComposer", "Back to Composer", "primary")}`;
    } else {
      foot = `${btn("again", "Try again", "secondary", "refresh")}${btn("use", "Use in Composer", "primary")}`;
    }
    return { body, foot, conflict: pk.conflict };
  }

  function sheetProblem(key) {
    const pk = S.pk[key];
    if (pk.phase === "timeout") {
      return {
        body: `<div class="state">${I("clock", 28, "warn")}<h3>No answer after 27 s</h3>
          <p>The model did not finish in time. Paseo stops a plugin call at 30 s, so PromptKit stops at 27 s.</p>
          <p class="strong">Your Composer is unchanged.</p>
          <p class="muted small">If this keeps happening, choose a faster model in PromptKit Settings.</p></div>`,
        foot: `${btn("settings", "Settings", "secondary", "settings")}${btn("again", "Try again", "primary", "refresh")}`,
      };
    }
    if (pk.phase === "interrupted") {
      return {
        body: `<div class="state">${I("wifiOff", 28, "warn")}<h3>The answer was lost</h3>
          <p>Paseo was in the background and the rewrite could not be picked up when you came back.</p>
          <p class="strong">Your Composer is unchanged.</p></div>`,
        foot: btn("again", "Try again", "primary wide", "refresh"),
      };
    }
    const details = pk.details
      ? `<div class="details"><div><span>Code</span><code>${C.errorCode}</code></div><div><span>Action</span><b>${esc(action(pk.actionId).title)}</b></div><div><span>Took</span><b>${secs(pk.tookMs)}</b></div></div>`
      : "";
    return {
      body: `<div class="state">${I("alert", 28, "danger")}<h3>Couldn't rewrite this one</h3>
        <p>${esc(C.errorReason)} <code>${esc(C.errorPath)}</code></p>
        <p class="strong">Your Composer is unchanged.</p>
        <button class="link muted" data-act="details">${pk.details ? "Hide details" : "Details"}</button>${details}</div>`,
      foot: `${btn("settings", "Settings", "secondary", "settings")}${btn("again", "Try again", "primary", "refresh")}`,
    };
  }

  function sheetView(key) {
    const pk = S.pk[key];
    if (pk.choose) return sheetChoose(key);
    if (pk.phase === "running" || pk.phase === "checking") return sheetWaiting(key);
    if (pk.phase === "ready") return sheetResult(key);
    if (pk.phase === "error" || pk.phase === "timeout" || pk.phase === "interrupted") return sheetProblem(key);
    return sheetEmpty();
  }

  function pkSheet(key) {
    const pk = S.pk[key];
    if (!pk.sheet) return "";
    const v = sheetView(key);
    return `<div class="backdrop" data-act="closeSheet"></div>
      <section class="sheet" role="dialog" aria-label="PromptKit">
        <div class="sheet-grab" data-drag="pk"><i></i></div>
        <div class="sheet-title" data-drag="pk">${I("sparkles", 16)}<span>PromptKit</span></div>
        <div class="sheet-body" id="sheet-body">${v.body}</div>
        ${v.foot ? `<div class="sheet-foot ${v.conflict ? "stack" : ""}">${v.foot}</div>` : ""}
      </section>`;
  }

  // ---------- draft: PromptKit card inside the Composer's model sheet ----------
  function draftCard() {
    const key = "d1";
    const pk = S.pk[key];
    const text = S.composers[key];
    let inner;
    if (isUsed(key)) {
      inner = `<div class="note ok">${I("check", 16)}<span>The rewrite is in your Composer.</span></div>
        <div class="card-row">${btn("restoreDraft", "Restore original", "secondary", "undo")}${btn("againDraft", "Try again", "secondary", "refresh")}</div>`;
    } else if (pk.phase === "running" || pk.phase === "checking") {
      inner = `<div class="wait-head small"><span class="spin"></span><div><b>Rewriting</b><span>${esc(action(pk.actionId).title)} · ${esc(S.draft.model || "")}</span></div><span class="elapsed" data-elapsed="${key}">${secs(pk.elapsedMs)}</span></div>
        <div class="bar"><i></i></div>
        <p class="hint">You can close this sheet. The rewrite keeps going and waits here.</p>
        ${btn("cancelDraft", "Cancel", "secondary danger-text wide")}`;
    } else if (pk.phase === "ready") {
      inner = `<div class="meta"><span class="meta-action">${I(action(pk.actionId).icon, 14)}<span>${esc(action(pk.actionId).title)}</span></span><span>·</span><span>${secs(pk.tookMs)}</span><span>·</span><span>${words(pk.result)} words</span></div>
        <article class="prose ${pk.expanded ? "" : "clamp"}">${prose(pk.result)}</article>
        <button class="link" data-act="expandDraft">${pk.expanded ? "Show less" : "Show all"}</button>
        ${pk.conflict ? `<div class="conflict">${I("alert", 16)}<span>You changed the Composer after this started.</span></div>` : ""}
        <div class="card-row">${btn("againDraft", pk.conflict ? "Rewrite again" : "Try again", "secondary", "refresh")}${btn(pk.conflict ? "replaceDraft" : "useDraft", pk.conflict ? "Replace anyway" : "Use in Composer", "primary")}</div>`;
    } else if (pk.phase === "error" || pk.phase === "timeout" || pk.phase === "interrupted") {
      const msg = pk.phase === "timeout" ? "No answer after 27 s." : pk.phase === "interrupted" ? "The answer was lost while Paseo was in the background." : C.errorReason;
      inner = `<div class="note bad">${I("alert", 16)}<span>${esc(msg)} Your Composer is unchanged.</span></div>${btn("againDraft", "Try again", "primary wide", "refresh")}`;
    } else if (text.trim() === "") {
      inner = `<p class="hint">Write your prompt in the Composer first.</p>`;
    } else if (!S.draft.model) {
      inner = `<div class="note">${I("bot", 16)}<span>PromptKit rewrites with the model this chat will use. Choose one above first.</span></div>
        ${btn("noop", "Rewrite prompt", "primary wide", "sparkles", "disabled")}`;
    } else if (S.actions > 1) {
      inner = `<div class="grid2">${C.actions.map((a) => btn("runDraft", a.title, "secondary", a.icon, `data-action="${a.id}"`)).join("")}</div>`;
    } else {
      inner = btn("runDraft", "Rewrite prompt", "primary wide", "sparkles", 'data-action="general"');
    }
    return `<div class="pk-card"><div class="pk-card-title">${I("sparkles", 16)}<b>PromptKit</b><span class="muted small">${words(text)} words in the Composer</span></div>${inner}</div>`;
  }

  function modelSheet() {
    if (!S.draft.sheet) return "";
    let body;
    if (S.draft.picker) {
      body = `<button class="row back" data-act="pickerBack">${I("chevronLeft", 18)}<span>Model</span></button>
        ${C.models.map((m) => `<button class="row" data-act="pickModel" data-model="${m}"><span>${m}</span>${S.draft.model === m ? I("check", 18, "accent") : ""}</button>`).join("")}`;
    } else {
      body = `<button class="row card" data-act="openPicker">${I("bot", 18)}<span class="grow">Model</span><span class="${S.draft.model ? "" : "accent-text"}">${esc(S.draft.model || "Choose a model")}</span>${I("chevronRight", 16, "muted")}</button>
        <div class="row-label">Mode</div><div class="seg wide"><button class="on">Ask</button><button>Auto</button><button>Plan</button></div>
        <div class="row-label">Thinking</div><div class="seg wide"><button>Low</button><button class="on">Medium</button><button>High</button></div>
        ${draftCard()}`;
    }
    return `<div class="backdrop" data-act="closeModelSheet"></div>
      <section class="sheet model" role="dialog" aria-label="Agent settings">
        <div class="sheet-grab" data-drag="model"><i></i></div>
        <div class="sheet-body" id="sheet-body">${body}</div>
      </section>`;
  }

  // ---------- screens ----------
  function agentScreen(key) {
    const isOther = key === "a2";
    return `${header(isOther ? C.otherTitle : C.agentTitle, C.agentRepo)}
      ${transcript(isOther ? C.otherTranscript : C.transcript, S.sent[key])}
      ${track(key)}
      ${composer(key, C.model, false)}
      ${keyboard()}${homeBar()}
      ${pkSheet(key)}`;
  }

  function draftScreen() {
    const sent = S.sent.d1;
    const middle = sent.length
      ? transcript([], sent)
      : `<main class="transcript empty" data-act="dismissKb"><div class="ws-head">${I("folder", 18)}<b>${esc(C.agentRepo)}</b><span>main · local</span></div><p class="muted">New workspace. No agent yet: it is created when you send your first prompt.</p></main>`;
    return `<header class="appbar">
        <button class="iconbtn" data-act="sessions" aria-label="Sessions">${I("menu", 20)}</button>
        <div class="appbar-title"><b>New workspace</b><span>${esc(C.agentRepo)}</span></div>
        <span class="iconbtn inert">${I("more", 18)}</span>
      </header>
      ${middle}
      <div class="track empty"></div>
      ${composer("d1", S.draft.model || "Choose model", !S.draft.model)}
      ${keyboard()}${homeBar()}
      ${modelSheet()}`;
  }

  function sessionsScreen() {
    const status = (key) => {
      const ph = S.pk[key].phase;
      return ph === "running" || ph === "checking" ? '<span class="muted small">PromptKit rewriting…</span>' : ph === "ready" ? '<span class="accent-text small">Rewrite ready</span>' : "";
    };
    return `<header class="appbar"><span class="iconbtn inert">${I("chat", 20)}</span><div class="appbar-title"><b>Sessions</b></div></header>
      <main class="sessions">
        <div class="sess-group">${I("folder", 16)}<b>${esc(C.agentRepo)}</b></div>
        <button class="sess-row" data-act="goto" data-screen="agent"><span class="grow"><b>${esc(C.agentTitle)}</b>${status("a1")}</span>${I("chevronRight", 16, "muted")}</button>
        <button class="sess-row" data-act="goto" data-screen="other"><span class="grow"><b>${esc(C.otherTitle)}</b>${status("a2")}</span>${I("chevronRight", 16, "muted")}</button>
        <button class="sess-row new" data-act="goto" data-screen="draft">${I("plus", 18)}<span class="grow"><b>New workspace</b><span class="muted small">First prompt, no agent yet</span></span></button>
      </main>${homeBar()}`;
  }

  function awayScreen() {
    const tiles = ["Mail", "Maps", "Photos", "Notes", "Music", "Clock", "Files", "Paseo"];
    return `<div class="away">
      <div class="away-grid">${tiles
        .map((t) => (t === "Paseo" ? `<button class="tile paseo" data-act="return"><i>P</i><span>Paseo</span></button>` : `<span class="tile"><i></i><span>${t}</span></span>`))
        .join("")}</div>
      <p class="away-note">You left Paseo while PromptKit was working. Tap <b>Paseo</b> to go back.</p>
    </div>`;
  }

  function toastHtml() {
    if (!S.toast) return "";
    return `<div class="toast ${S.toast.kind}" role="status">${esc(S.toast.text)}</div>`;
  }

  // ---------- render ----------
  function phoneHtml() {
    let screen;
    if (S.away) screen = awayScreen();
    else if (S.screen === "sessions") screen = sessionsScreen();
    else if (S.screen === "draft") screen = draftScreen();
    else screen = agentScreen(activeKey());
    return `${statusBar()}<div class="screen ${S.kb ? "kb-up" : ""}">${screen}</div>${S.away ? "" : toastHtml()}`;
  }

  function render() {
    const phone = document.getElementById("phone");
    const prevBody = document.getElementById("sheet-body");
    const scroll = prevBody ? prevBody.scrollTop : 0;
    const hadFocus = document.activeElement && document.activeElement.id === "composer-input";
    phone.dataset.theme = S.theme;
    phone.dataset.size = S.size;
    phone.dataset.away = String(S.away);
    document.documentElement.dataset.theme = S.theme;
    phone.innerHTML = phoneHtml();
    const body = document.getElementById("sheet-body");
    if (body && prevBody) body.scrollTop = scroll;
    const ta = document.getElementById("composer-input");
    if (ta) {
      fit(ta);
      if (S.kb && !SHOT && (hadFocus || COARSE)) ta.focus({ preventScroll: true });
    }
    renderPanel();
  }

  function fit(ta) {
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, S.kb ? 120 : 140)}px`;
  }

  // ---------- events ----------
  const ACT = {
    pill: (d) => pressPill(d.key),
    run: (d) => start(activeKey(), d.action),
    hide: () => {
      S.pk[activeKey()].sheet = false;
      render();
    },
    closeSheet: () => {
      const pk = S.pk[activeKey()];
      pk.sheet = false;
      pk.choose = false;
      pk.conflict = false;
      render();
    },
    cancel: () => cancel(activeKey()),
    use: () => use(activeKey()),
    replace: () => apply(activeKey()),
    rewriteNew: () => start(activeKey(), S.pk[activeKey()].actionId, S.composers[activeKey()]),
    again: () => {
      const key = activeKey();
      const pk = S.pk[key];
      pk.sheet = true;
      start(key, pk.actionId, pk.source || S.composers[key]);
    },
    restore: () => restore(activeKey()),
    discard: () => {
      S.pk[activeKey()].sheet = false;
      discard(activeKey());
    },
    choose: () => {
      S.pk[activeKey()].choose = true;
      render();
    },
    view: (d) => {
      S.pk[activeKey()].view = d.view;
      render();
    },
    copy: () => {
      toast("Copied.", "success");
      render();
    },
    details: () => {
      const pk = S.pk[activeKey()];
      pk.details = !pk.details;
      render();
    },
    settings: () => {
      toast("Opens Settings → PromptKit.");
      render();
    },
    backToComposer: () => {
      const pk = S.pk[activeKey()];
      pk.sheet = false;
      S.kb = true;
      render();
    },
    dismissKb: () => {
      if (!S.kb) return;
      S.kb = false;
      if (document.activeElement) document.activeElement.blur();
      render();
    },
    send: () => {
      const key = activeKey();
      const text = S.composers[key];
      if (text.trim() === "") return;
      S.sent[key].push(text);
      S.composers[key] = "";
      const keep = S.pk[key].runId;
      S.pk[key] = Object.assign(newPk(), { runId: keep + 1 });
      S.kb = false;
      if (key === "d1") toast("Paseo creates the agent and sends your first prompt.");
      render();
    },
    modelHint: () => {
      toast("Paseo's model sheet. PromptKit lives on the pill here.");
      render();
    },
    sessions: () => {
      S.screen = "sessions";
      S.kb = false;
      render();
    },
    goto: (d) => {
      S.screen = d.screen;
      render();
    },
    leave: () => leaveApp(),
    return: () => returnToApp(),
    // draft
    modelSheet: () => {
      S.draft.sheet = true;
      S.draft.picker = false;
      S.kb = false;
      render();
    },
    closeModelSheet: () => {
      S.draft.sheet = false;
      S.pk.d1.conflict = false;
      render();
    },
    openPicker: () => {
      S.draft.picker = true;
      render();
    },
    pickerBack: () => {
      S.draft.picker = false;
      render();
    },
    pickModel: (d) => {
      S.draft.model = d.model;
      S.draft.picker = false;
      render();
    },
    runDraft: (d) => start("d1", d.action),
    cancelDraft: () => cancel("d1"),
    useDraft: () => use("d1"),
    replaceDraft: () => apply("d1"),
    againDraft: () => start("d1", S.pk.d1.actionId, isUsed("d1") ? S.pk.d1.original : S.composers.d1),
    restoreDraft: () => restore("d1"),
    expandDraft: () => {
      S.pk.d1.expanded = !S.pk.d1.expanded;
      render();
    },
    noop: () => {},
  };

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const fn = ACT[el.dataset.act];
    if (fn) fn(el.dataset);
  });

  document.addEventListener("input", (e) => {
    if (e.target.id !== "composer-input") return;
    const key = e.target.dataset.key;
    S.composers[key] = e.target.value;
    fit(e.target);
    const tr = document.getElementById("track");
    if (tr && key !== "d1") tr.outerHTML = track(key);
  });

  document.addEventListener("focusin", (e) => {
    if (e.target.id === "composer-input" && !S.kb) {
      S.kb = true;
      const scr = document.querySelector(".screen");
      if (scr) scr.classList.add("kb-up");
      if (!COARSE) {
        const pos = e.target.selectionStart;
        render();
        const ta = document.getElementById("composer-input");
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(pos, pos);
      }
    }
  });

  // Drag a sheet down by its handle or title to close it, as Paseo's sheets do.
  let drag = null;
  document.addEventListener("pointerdown", (e) => {
    const h = e.target.closest("[data-drag]");
    if (!h) return;
    drag = { y: e.clientY, kind: h.dataset.drag, sheet: h.closest(".sheet") };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dy = Math.max(0, e.clientY - drag.y);
    drag.sheet.style.transform = `translateY(${dy}px)`;
  });
  document.addEventListener("pointerup", (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    const kind = drag.kind;
    drag.sheet.style.transform = "";
    drag = null;
    if (dy > 70) (kind === "model" ? ACT.closeModelSheet : ACT.closeSheet)();
  });

  // ---------- demo panel ----------
  const JOURNEY = [
    { t: "Rewrite a prompt", h: "Tap PromptKit, just above the Composer.", set: () => {} },
    {
      t: "Use it, then go back to the original",
      h: "Tap the PromptKit pill, then Use in Composer. The pill turns into Undo rewrite.",
      set: () => {},
    },
    {
      t: "Hide it while it works and keep typing",
      h: "Tap PromptKit, then Hide. Type in the Composer. When it is ready, Use asks before replacing what you added.",
      set: () => {},
    },
    { t: "Choose among six actions", h: "Tap PromptKit and pick an action.", set: () => (S.actions = 6) },
    {
      t: "Read a very long rewrite",
      h: "Tap PromptKit and wait. Scroll the rewrite; switch to Original to compare.",
      set: () => {
        S.outcome = "long";
        S.composers.a1 = C.longOriginal;
      },
    },
    { t: "An error", h: "Tap PromptKit. The rewrite fails; open Details or try again.", set: () => (S.outcome = "error") },
    { t: "A timeout", h: "Tap PromptKit. The demo clock runs 5× so the 27 s limit arrives quickly.", set: () => (S.outcome = "timeout") },
    {
      t: "Leave the app mid-wait and come back",
      h: "Tap PromptKit, then the bar at the bottom of the phone to leave. Tap Paseo to return.",
      set: () => (S.awayOutcome = "kept"),
    },
    {
      t: "The answer is lost while away",
      h: "Same as before, but the connection drops while Paseo is in the background.",
      set: () => (S.awayOutcome = "lost"),
    },
    {
      t: "Open another chat mid-wait",
      h: "Tap PromptKit, Hide, then the menu (top left) and open docs-refresh. Come back to fix-login-speed.",
      set: () => {},
    },
    {
      t: "First prompt in a new workspace",
      h: "No agent and no pill yet. Tap the model chip in the Composer; PromptKit is at the bottom of that sheet.",
      set: () => (S.screen = "draft"),
    },
    {
      t: "Empty Composer",
      h: "Tap PromptKit with nothing written.",
      set: () => (S.composers.a1 = ""),
    },
  ];
  let journeyIndex = 0;

  function seg(name, value, options) {
    return `<div class="dseg">${options
      .map(([v, l]) => `<button class="${String(value) === String(v) ? "on" : ""}" data-demo="${name}" data-value="${v}">${l}</button>`)
      .join("")}</div>`;
  }

  function renderPanel() {
    const panel = document.getElementById("panel");
    if (!panel || SHOT) return;
    panel.innerHTML = `
      <div class="p-head"><b>PromptKit on a phone</b><span>Design prototype · invented text</span><button class="p-close" data-demo="panel" data-value="0" aria-label="Close demo panel">${I("x", 18)}</button></div>
      <div class="p-sec">Journey</div>
      <ol class="journey">${JOURNEY.map((j, i) => `<li><button class="${i === journeyIndex ? "on" : ""}" data-demo="journey" data-value="${i}">${esc(j.t)}</button></li>`).join("")}</ol>
      <p class="p-hint">${esc(S.hint)}</p>
      <div class="p-sec">Look</div>
      ${seg("theme", S.theme, [["light", "Light"], ["dark", "Dark"]])}
      ${seg("size", S.size, [["small", "Small 375×667"], ["large", "Large 430×932"]])}
      <div class="p-sec">Setup</div>
      <label class="p-label">Enabled actions</label>${seg("actions", S.actions, [[1, "One"], [6, "Six"]])}
      <label class="p-label">Next rewrite</label>${seg("outcome", S.outcome, [["short", "Short"], ["long", "Long"], ["error", "Error"], ["timeout", "Timeout"]])}
      <label class="p-label">While the app is away</label>${seg("awayOutcome", S.awayOutcome, [["kept", "Answer kept"], ["lost", "Answer lost"]])}
      <div class="p-sec">Events</div>
      <div class="p-events"><button data-demo="leave">Leave the app</button><button data-demo="type">Type more in Composer</button><button data-demo="reset">Start over</button></div>`;
  }

  function startJourney(i) {
    const keep = { theme: S.theme, size: S.size };
    S = initialState();
    Object.assign(S, keep);
    journeyIndex = i;
    JOURNEY[i].set();
    S.hint = JOURNEY[i].h;
    if (window.innerWidth <= 560) S.panel = false;
    syncPanelOpen();
    render();
  }

  function syncPanelOpen() {
    document.body.classList.toggle("panel-open", S.panel);
  }

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-demo]");
    if (!el) return;
    const { demo, value } = el.dataset;
    if (demo === "journey") return startJourney(Number(value));
    if (demo === "panel") {
      S.panel = value === "1";
      syncPanelOpen();
      return;
    }
    if (demo === "leave") {
      if (window.innerWidth <= 560) S.panel = false;
      syncPanelOpen();
      return leaveApp();
    }
    if (demo === "type") {
      const key = activeKey();
      S.composers[key] += C.typedMore;
      render();
      return;
    }
    if (demo === "reset") return startJourney(journeyIndex);
    if (demo === "actions") S.actions = Number(value);
    else if (demo === "outcome") {
      S.outcome = value;
      if (value === "long" && S.composers.a1 === C.shortOriginal) S.composers.a1 = C.longOriginal;
      if (value !== "long" && S.composers.a1 === C.longOriginal) S.composers.a1 = C.shortOriginal;
    } else S[demo] = value;
    fitStage();
    render();
  });

  // ---------- stage sizing ----------
  function fitStage() {
    const device = window.innerWidth <= 560;
    document.body.classList.toggle("device", device || SHOT);
    document.body.classList.toggle("shot", SHOT);
    if (device || SHOT) {
      S.size = window.innerHeight >= 800 ? "large" : "small";
      document.getElementById("phone").style.transform = "";
      return;
    }
    const h = S.size === "large" ? 932 : 667;
    const scale = Math.min(1, (window.innerHeight - 48) / h);
    const phone = document.getElementById("phone");
    phone.style.transform = scale < 1 ? `scale(${scale})` : "";
  }
  window.addEventListener("resize", () => {
    fitStage();
    render();
  });

  // ---------- fixed states for screenshots: ?shot=1&state=<id> ----------
  const AGO = (ms) => ({ startedAt: Date.now() - ms, elapsedMs: ms });
  const SHOTS = {
    "agent-idle": () => {},
    "one-action-waiting": () => Object.assign(S.pk.a1, { phase: "running", sheet: true, source: C.shortOriginal }, AGO(3000)),
    "result-short": () => readyA1(C.shortOriginal, C.shortRewrite),
    "result-original": () => {
      readyA1(C.shortOriginal, C.shortRewrite);
      S.pk.a1.view = "original";
    },
    "used-in-composer": () => {
      readyA1(C.shortOriginal, C.shortRewrite);
      Object.assign(S.pk.a1, { sheet: false, original: C.shortOriginal, usedText: C.shortRewrite });
      S.composers.a1 = C.shortRewrite;
      S.kb = true;
    },
    "undo-restored": () => {
      readyA1(C.shortOriginal, C.shortRewrite);
      S.pk.a1.sheet = false;
      S.toast = { text: "Original restored.", kind: "default" };
    },
    "six-actions": () => {
      S.actions = 6;
      Object.assign(S.pk.a1, { sheet: true, choose: true, lastActionId: "general" });
    },
    "hidden-while-working": () => {
      Object.assign(S.pk.a1, { phase: "running", source: C.shortOriginal }, AGO(9000));
      S.composers.a1 = C.shortOriginal + C.typedMore;
      S.kb = true;
    },
    "ready-on-pill": () => {
      readyA1(C.shortOriginal, C.shortRewrite);
      S.pk.a1.sheet = false;
      S.composers.a1 = C.shortOriginal + C.typedMore;
      S.toast = { text: "Rewrite ready. Tap the PromptKit pill to read it.", kind: "success" };
    },
    "changed-while-working": () => {
      readyA1(C.shortOriginal, C.shortRewrite);
      S.composers.a1 = C.shortOriginal + C.typedMore;
      S.pk.a1.conflict = true;
    },
    "long-waiting": () => {
      S.composers.a1 = C.longOriginal;
      S.typicalMs = 6000;
      Object.assign(S.pk.a1, { phase: "running", sheet: true, source: C.longOriginal }, AGO(11000));
    },
    "long-result-top": () => {
      S.composers.a1 = C.longOriginal;
      readyA1(C.longOriginal, C.longRewrite, 7800);
    },
    "long-result-scrolled": () => {
      S.composers.a1 = C.longOriginal;
      readyA1(C.longOriginal, C.longRewrite, 7800);
      S.scrollTo = 900;
    },
    error: () => {
      Object.assign(S.pk.a1, { phase: "error", sheet: true, source: C.shortOriginal, tookMs: 3400 });
    },
    "error-details": () => {
      Object.assign(S.pk.a1, { phase: "error", sheet: true, source: C.shortOriginal, tookMs: 3400, details: true });
    },
    timeout: () => Object.assign(S.pk.a1, { phase: "timeout", sheet: true, source: C.shortOriginal, tookMs: CAP_MS }),
    "left-app": () => {
      Object.assign(S.pk.a1, { phase: "running", source: C.shortOriginal }, AGO(4000));
      S.away = true;
    },
    "returned-checking": () => Object.assign(S.pk.a1, { phase: "checking", source: C.shortOriginal }, AGO(14000)),
    "returned-ready": () => {
      readyA1(C.shortOriginal, C.shortRewrite);
      S.pk.a1.sheet = false;
      S.toast = { text: "Your rewrite finished while you were away.", kind: "success" };
    },
    "returned-lost": () => Object.assign(S.pk.a1, { phase: "interrupted", sheet: true, source: C.shortOriginal }),
    "other-chat-mid-wait": () => {
      S.screen = "sessions";
      Object.assign(S.pk.a1, { phase: "running", source: C.shortOriginal }, AGO(7000));
    },
    "back-from-other-chat": () => {
      readyA1(C.shortOriginal, C.shortRewrite);
      S.pk.a1.sheet = false;
    },
    "empty-composer": () => {
      S.composers.a1 = "";
      S.pk.a1.sheet = true;
    },
    "draft-composer": () => (S.screen = "draft"),
    "draft-no-model": () => {
      S.screen = "draft";
      S.draft.sheet = true;
    },
    "draft-ready-to-run": () => {
      S.screen = "draft";
      S.draft.sheet = true;
      S.draft.model = C.models[0];
    },
    "draft-waiting": () => {
      S.screen = "draft";
      S.draft.sheet = true;
      S.draft.model = C.models[0];
      Object.assign(S.pk.d1, { phase: "running", source: C.draftOriginal }, AGO(4000));
    },
    "draft-result": () => {
      S.screen = "draft";
      S.draft.sheet = true;
      S.draft.model = C.models[0];
      Object.assign(S.pk.d1, { phase: "ready", source: C.draftOriginal, result: C.draftRewrite, tookMs: 5200, lastActionId: "general" });
    },
    "draft-used": () => {
      S.screen = "draft";
      S.draft.model = C.models[0];
      Object.assign(S.pk.d1, { phase: "ready", source: C.draftOriginal, result: C.draftRewrite, tookMs: 5200, original: C.draftOriginal, usedText: C.draftRewrite });
      S.composers.d1 = C.draftRewrite;
      S.kb = true;
    },
    "draft-reopened-used": () => {
      S.screen = "draft";
      S.draft.sheet = true;
      S.draft.model = C.models[0];
      Object.assign(S.pk.d1, { phase: "ready", source: C.draftOriginal, result: C.draftRewrite, tookMs: 5200, original: C.draftOriginal, usedText: C.draftRewrite });
      S.composers.d1 = C.draftRewrite;
    },
  };
  function readyA1(source, result, took = 5200) {
    Object.assign(S.pk.a1, { phase: "ready", sheet: true, source, result, tookMs: took, lastActionId: "general" });
    S.typicalMs = took;
  }

  function shot(id, theme) {
    if (!SHOTS[id]) throw new Error(`unknown state ${id}`);
    S = initialState();
    S.frozen = true;
    fitStage();
    S.theme = theme === "bySize" ? (S.size === "small" ? "dark" : "light") : theme === "bySizeInv" ? (S.size === "small" ? "light" : "dark") : theme || S.theme;
    SHOTS[id]();
    render();
    if (S.scrollTo) {
      const body = document.getElementById("sheet-body");
      if (body) body.scrollTop = S.scrollTo;
    }
    return { id, theme: S.theme, size: S.size };
  }

  window.PK = { shot, states: Object.keys(SHOTS) };

  // ---------- boot ----------
  fitStage();
  S.panel = !SHOT && window.innerWidth > 560;
  syncPanelOpen();
  if (SHOT && q.get("state")) shot(q.get("state"), q.get("theme"));
  else render();
  setInterval(tick, 200);
})();
