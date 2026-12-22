// Lucide-style line icons (24 grid, stroke currentColor), the icon family Paseo uses.
(function () {
  const c = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
  const p = (...ds) => ds.map((d) => `<path d="${d}"/>`).join("");
  const SHAPES = {
    sparkles:
      p(
        "M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z",
        "M20 3v4",
        "M22 5h-4",
      ),
    bug: p(
      "m8 2 1.88 1.88",
      "M14.12 3.88 16 2",
      "M9 7.13v-1a3 3 0 1 1 6 0v1",
      "M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6",
      "M12 20v-9",
      "M6 13H2",
      "M22 13h-4",
    ),
    list: p("M3 12h.01", "M3 18h.01", "M3 6h.01", "M8 12h13", "M8 18h13", "M8 6h13"),
    listChecks: p("m3 17 2 2 4-4", "m3 7 2 2 4-4", "M13 6h8", "M13 12h8", "M13 18h8"),
    eye: p("M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0") + c(12, 12, 3),
    scissors: c(6, 6, 3) + c(6, 18, 3) + p("M8.12 8.12 12 12", "M20 4 8.12 15.88", "M14.8 14.8 20 20"),
    help: c(12, 12, 10) + p("M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3", "M12 17h.01"),
    x: p("M18 6 6 18", "m6 6 12 12"),
    undo: p("M9 14 4 9l5-5", "M4 9h10.5a5.5 5.5 0 0 1 0 11H11"),
    copy: '<rect x="8" y="8" width="14" height="14" rx="2"/>' + p("M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"),
    check: p("M20 6 9 17l-5-5"),
    alert: p("m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", "M12 9v4", "M12 17h.01"),
    clock: c(12, 12, 10) + p("M12 6v6l4 2"),
    chevronDown: p("m6 9 6 6 6-6"),
    chevronRight: p("m9 18 6-6-6-6"),
    chevronLeft: p("m15 18-6-6 6-6"),
    paperclip: p("m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"),
    mic: p("M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z", "M19 10v2a7 7 0 0 1-14 0v-2", "M12 19v3"),
    menu: p("M4 12h16", "M4 6h16", "M4 18h16"),
    arrowUp: p("m5 12 7-7 7 7", "M12 19V5"),
    refresh: p("M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"),
    settings: p("M20 7h-9", "M14 17H5") + c(17, 17, 3) + c(7, 7, 3),
    more: c(12, 12, 1) + c(12, 5, 1) + c(12, 19, 1),
    hide: p("M12 3v12", "m6 9 6 6 6-6", "M19 21H5"),
    plus: p("M5 12h14", "M12 5v14"),
    chat: p("M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"),
    bot: '<rect x="4" y="8" width="16" height="12" rx="2"/>' + p("M12 8V4H8", "M2 14h2", "M20 14h2", "M15 13v2", "M9 13v2"),
    wave: p("M2 10v3", "M6 6v11", "M10 3v18", "M14 8v7", "M18 5v13", "M22 10v3"),
    folder: p("M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"),
    wifiOff: p("M12 20h.01", "M8.5 16.43a5 5 0 0 1 7 0", "M2 8.82a15 15 0 0 1 4.17-2.65", "M10.66 5c4.01-.36 8.14.9 11.34 3.76", "m2 2 20 20"),
  };

  window.icon = function icon(name, size = 18, cls = "") {
    const body = SHAPES[name];
    if (!body) throw new Error(`unknown icon ${name}`);
    return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  };
})();
