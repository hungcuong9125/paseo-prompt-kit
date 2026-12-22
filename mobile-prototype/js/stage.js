// The page around the phone: the list of states, the switches, and the address-bar options.
window.PK = window.PK || {};
(function () {
  const O = PK.options;
  const q = new URLSearchParams(location.search);
  const SIZES = { small: [360, 640], large: [430, 932] };
  if (q.has("theme")) O.theme = q.get("theme");
  if (q.has("size")) O.size = q.get("size");
  if (q.has("actions")) O.actions = Number(q.get("actions"));
  O.owners = q.has("owners");
  const bare = q.has("bare"); // only the phone, for the wall of states
  const phone = document.querySelector(".phone");
  let current = PK.SCENES[0];

  function layout() {
    const narrow = innerWidth < 760;
    document.body.classList.toggle("narrow", narrow);
    document.body.classList.toggle("bare", bare);
    document.body.dataset.theme = O.theme;
    const [w, h] = narrow || bare ? [innerWidth, innerHeight] : SIZES[O.size];
    phone.style.setProperty("--w", `${w}px`);
    phone.style.setProperty("--h", `${h}px`);
    phone.style.zoom = narrow || bare ? "" : Math.min(1, (innerHeight - 48) / h);
  }

  const seg = (key, choices) =>
    `<div class="seg">${choices.map(([v, label]) => `<button data-set="${key}:${v}" aria-pressed="${String(O[key]) === String(v)}">${label}</button>`).join("")}</div>`;

  function controls() {
    document.querySelector(".guide .now").innerHTML = `<b>${current.name}</b><span>${current.hint}</span>`;
    document.querySelector(".guide .switches").innerHTML = `
      <label>Look</label>${seg("theme", [["light", "Light"], ["dark", "Dark"]])}
      <label class="wideonly">Phone</label><div class="wideonly">${seg("size", [["small", "Small"], ["large", "Large"]])}</div>
      <label>Actions on</label>${seg("actions", [[1, "One"], [2, "Two"], [6, "Six"]])}
      <label>The model</label>${seg("answer", [["quick", "3 s"], ["usual", "9 s"], ["error", "Fails"], ["timeout", "Never"]])}
      <label>Prompt</label>${seg("sample", [["short", "Short"], ["long", "Long"]])}
      <label>Outline</label>${seg("owners", [[false, "Off"], [true, "What PromptKit draws"]])}`;
    let n = 0;
    document.querySelector(".guide .states").innerHTML = PK.SCENES.map(
      (s) => `${s.group ? `<h3>${s.group}</h3>` : ""}<button data-scene="${s.id}" aria-current="${s === current}"><i>${++n}</i><span>${s.name}<small>${s.hint}</small></span></button>`,
    ).join("");
  }

  function show(id) {
    current = PK.show(id);
    controls();
  }

  document.addEventListener("click", (e) => {
    const scene = e.target.closest("[data-scene]");
    const set = e.target.closest("[data-set]");
    if (scene) {
      show(scene.dataset.scene);
      document.body.classList.remove("open");
    } else if (set) {
      const [key, raw] = set.dataset.set.split(":");
      O[key] = key === "actions" ? Number(raw) : key === "owners" ? raw === "true" : raw;
      if (key === "sample") {
        PK.reset({ keyboard: true });
        current = PK.SCENES[0];
      }
      layout();
      controls();
      PK.draw();
    } else if (e.target.closest("[data-guide]")) document.body.classList.toggle("open");
  });

  PK.mount(phone);
  if (bare) {
    phone.classList.add("frozen");
    PK.freeze(1000);
  } else phone.querySelector(".statusbar .mid").innerHTML = '<button class="guidebtn" data-guide>All states</button>';
  addEventListener("resize", layout);
  layout();
  show(q.get("scene") ?? "write");
})();
