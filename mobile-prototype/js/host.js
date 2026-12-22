// Draws the pretend phone and Paseo around PromptKit, and turns taps into actions.
window.PK = window.PK || {};
(function () {
  const S = PK.state;
  const O = PK.options;
  const I = PK.icon;
  const text = () => S.text[S.seat];
  let root;
  const parts = {};
  const drawn = {};

  const KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const keyRow = (keys) => `<div class="keys">${keys}</div>`;
  const key = (k, label = k, cls = "") => `<button tabindex="-1" class="${cls}" data-key="${k}" aria-label="${k}">${label}</button>`;
  const SKELETON = `
    <div class="app">
      <div class="statusbar"><span>9:41</span><span class="mid"></span><span class="right">${I("wifi", 16)}${I("battery", 22)}</span></div>
      <div class="head" data-part="head"></div>
      <div data-part="middle" style="display:contents"></div>
      <div class="dock">
        <div class="track" data-part="track"></div>
        <div class="composer">
          <div class="textrow"><textarea rows="1" inputmode="none" spellcheck="false" aria-label="Message" placeholder="Message, @files, /commands"></textarea>
            <button class="expand" data-act="expand" aria-label="Full screen">${I("max", 18)}</button></div>
          <div class="toolbar" data-part="toolbar"></div>
        </div>
      </div>
      <div class="keyboard">${KEYS.map((r, i) => keyRow([...r].map((k) => key(k)).join("") + (i === 2 ? key("del", "⌫", "mid") : ""))).join("")}${keyRow(
        `<button tabindex="-1" class="mid" data-act="hidekeys" aria-label="Hide keyboard">Hide</button>${key("space", "space", "wide")}${key(".")}${key("?")}`,
      )}</div>
    </div>
    <div class="full"><div class="line"><button class="iconbtn" data-act="shrink" aria-label="Leave full screen">${I("min", 20)}</button></div>
      <textarea inputmode="none" spellcheck="false" aria-label="Message, full screen"></textarea>
      <div class="line"><button class="send" data-act="send" aria-label="Send"><i>${I("up", 22)}</i></button></div></div>
    <div data-part="layers"></div>
    <div data-part="toast" role="status"></div>
    <div data-part="home"></div>
    <button class="homebar" data-act="leave" aria-label="Leave the app"></button>`;

  const head = () => {
    const title = S.place === "new" ? "New workspace" : S.place === "list" ? "Workspaces" : "Faster notes search<span>harbor-notes</span>";
    const menu = S.place === "list" ? "" : `<button class="iconbtn" data-act="list" aria-label="Workspaces">${I("menu", 22)}</button>`;
    return `${menu}<div class="title" style="${S.place === "list" ? "padding-left:12px" : ""}">${title}</div>${S.place === "agent" ? `<span class="iconbtn" style="display:grid;place-items:center;width:44px;color:var(--muted)">${I("more")}</span>` : ""}`;
  };

  const middle = () => {
    if (S.place === "list") {
      const row = (where, icon, label) => `<button data-act="visit:${where}" class="${S.seat === where ? "on" : ""}">${I(icon)}<span>${label}</span></button>`;
      return `<div class="list">${row("new", "plus", "New workspace")}<div class="group">harbor-notes</div>${row("agent", "screen", "Faster notes search")}</div>`;
    }
    if (S.place === "new") {
      const field = (icon, name, value) => `<div class="field">${I(icon, 18)}<b>${name}</b><span>${value}</span>${I("down", 16)}</div>`;
      return `<div class="setup">${field("folder", "Project", "reading-club")}${field("branch", "Isolation", "New worktree")}${field("branch", "Branch", "main")}</div>`;
    }
    const sent = S.sent.map((m) => `<div class="user">${PK.esc(m)}</div>`).join("");
    return `<div class="chat"><div class="user">where does the notes list get its data?</div>
      <div class="tool">${I("term", 18)}<span>Read &nbsp;notes/list.ts</span></div>
      <p>The list reads from <code>notes/store.ts</code>. Search filters that list on the server, in <code>notes/search.ts</code>.</p>${sent}
      ${sent ? `<div class="tool">${I("loader", 18, "spin")}<span>Working</span></div>` : ""}</div>`;
  };

  const toolbar = () => {
    const blank = !text().trim();
    return `<span class="slot">${I("plus", 22)}</span><button class="model" data-act="controls" aria-label="Agent settings">${I("model", 20)}<span>${S.model ? "Cedar 2 &nbsp;High" : "Select model"}</span></button>
      <span class="grow"></span><span class="slot" style="margin:0 6px 0 0">${I("mic", 21)}</span>
      <button class="send" data-act="send" aria-label="Send" ${blank || (S.seat === "new" && !S.model) ? "disabled" : ""}><i>${I("up", 20)}</i></button>`;
  };

  function settingsSheet() {
    const mode = (name, on) => `<div class="row" style="width:100%"><span>${name}</span><span class="end">${on ? I("check", 18) : ""}</span></div>`;
    return `<div class="scrim" data-act="closecontrols"></div><section class="sheet" style="height:80%" role="dialog" aria-label="Agent settings">
      <button class="grab" data-act="closecontrols" aria-label="Close"></button>
      <div class="bar">Agent settings<button class="iconbtn" data-act="closecontrols" aria-label="Close">${I("x")}</button></div>
      <div class="scroller"><div class="card"><button class="row" data-act="model">Model<span class="end">${S.model ? `${I("model", 16)} Cedar 2` : "Select model"} ${I("right", 18)}</span></button></div>
      <div class="card"><div class="row">${I("brain", 18)}Thinking<span class="end">High</span></div><div class="slider"></div></div>
      <p class="sect">Mode</p><div class="card">${mode("Ask first", true)}${mode("Edit files", false)}${mode("Plan", false)}</div>${PK.settingsRow()}</div></section>`;
  }

  /** Beside an agent the sheet fits its content, up to 80%. Over Agent settings it is Paseo's Modal, 65% or 90%. */
  function promptKitSheet() {
    const modal = S.seat === "new";
    const x = modal ? `<button class="iconbtn" data-act="close" aria-label="Close">${I("x")}</button>` : "";
    return `<div class="scrim" data-act="close"></div><section class="sheet ${modal ? "modal" : ""}" role="dialog" aria-label="PromptKit">
      <button class="grab" data-act="close" aria-label="Close"></button><div class="bar">PromptKit${x}</div>${PK.panel()}</section>`;
  }

  const layers = () => (S.controls ? settingsSheet() : "") + (S.panel ? promptKitSheet() : "");
  const toast = () => (S.toast ? `<div class="toast ${S.toast.icon}"><div>${I(S.toast.icon, 18)}<span>${S.toast.message}</span></div></div>` : "");
  const home = () =>
    S.away
      ? `<div class="home">${S.push ? `<button class="push" data-act="back"><i>${I("spark", 20)}</i><span><b>Faster notes search</b>${pushText()}</span></button>` : ""}
        <p class="clock">9:41</p><p class="day">Tuesday</p><button class="appicon" data-act="back"><i>${I("term", 30)}</i>Paseo</button></div>`
      : "";
  const pushText = () => (S.jobs[S.seat]?.phase === "failed" ? "The rewrite didn't finish. Tap to try again." : "Your rewrite is ready.");

  function draw(name, html) {
    if (drawn[name] === html) return;
    drawn[name] = html;
    const scroller = parts[name].querySelector("[data-reader]");
    const top = scroller?.scrollTop ?? 0;
    const sheets = parts[name].querySelectorAll(".sheet").length;
    parts[name].innerHTML = html;
    // A sheet that only changed its content does not slide in again.
    if (name === "layers")
      parts[name].querySelectorAll(".sheet, .scrim").forEach((el, i) => i < sheets * 2 && (el.style.animation = "none"));
    const next = parts[name].querySelector("[data-reader]");
    if (next && scroller && name !== "layers") next.scrollTop = top;
  }

  function fit(area) {
    area.style.height = "auto";
    area.style.height = `${Math.min(160, area.scrollHeight)}px`;
    root.querySelector(".composer").classList.toggle("tall", area.scrollHeight > 44);
  }

  PK.draw = () => {
    root.dataset.theme = O.theme;
    root.classList.toggle("kb", S.keyboard && S.place !== "list");
    root.classList.toggle("isfull", S.full);
    root.classList.toggle("owners", O.owners);
    root.querySelector(".dock").style.display = S.place === "list" ? "none" : "";
    draw("head", head());
    draw("middle", middle());
    draw("track", PK.pills());
    draw("toolbar", toolbar());
    draw("layers", layers());
    draw("toast", toast());
    draw("home", home());
    const modal = root.querySelector(".sheet.modal");
    if (modal) modal.style.height = modal.style.maxHeight = S.tall ? "90%" : "65%";
    for (const area of root.querySelectorAll("textarea")) if (area.value !== text()) area.value = text();
    fit(root.querySelector(".composer textarea"));
    const active = root.querySelector(S.full ? ".full textarea" : ".composer textarea");
    if (S.keyboard && document.activeElement !== active) active.focus({ preventScroll: true });
    if (!S.keyboard && !S.full && root.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA") document.activeElement.blur();
    PK.showSeconds(root);
  };

  function press(k) {
    const area = root.querySelector(S.full ? ".full textarea" : ".composer textarea");
    const { selectionStart: a, selectionEnd: b } = area;
    if (k === "del") area.setRangeText("", a === b ? Math.max(0, a - 1) : a, b, "end");
    else area.setRangeText(k === "space" ? " " : k, a, b, "end");
    PK.act.type(area.value);
  }

  PK.mount = (el) => {
    root = el;
    root.innerHTML = SKELETON;
    for (const p of root.querySelectorAll("[data-part]")) parts[p.dataset.part] = p;
    root.addEventListener("mousedown", (e) => {
      // Pills and keys leave the keyboard up, as Paseo's strip does.
      if (e.target.closest(".keyboard, .track")) e.preventDefault();
    });
    root.addEventListener("click", (e) => {
      const k = e.target.closest("[data-key]");
      const b = e.target.closest("[data-act]");
      if (k) press(k.dataset.key);
      else if (b) {
        const [name, arg] = b.dataset.act.split(":");
        PK.act[name](arg);
      } else return;
      PK.draw();
    });
    root.addEventListener("focusin", (e) => {
      if (e.target.matches(".composer textarea") && !S.keyboard) {
        S.keyboard = true;
        PK.draw();
      }
    });
    root.addEventListener("input", (e) => {
      PK.act.type(e.target.value);
      PK.draw();
    });
    root.addEventListener(
      "scroll",
      (e) => {
        if (e.target.closest?.(".sheet.modal") && e.target.scrollTop > 4 && !S.tall) {
          S.tall = true;
          PK.draw();
        }
      },
      true,
    );
    setInterval(() => (PK.tick() ? PK.draw() : PK.showSeconds(root)), 100);
    PK.draw();
  };
})();
