// Line icons on a 24-unit grid with Paseo's 1.5 stroke.
window.PK = window.PK || {};
(function () {
  const P = {
    spark: '<path d="M12 3l1.9 5.6a2 2 0 0 0 1.3 1.3L21 12l-5.8 2.1a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.6a2 2 0 0 0-1.3-1.3L3 12l5.8-2.1a2 2 0 0 0 1.3-1.3z"/><path d="M20 3v4M22 5h-4"/>',
    loader: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    read: '<path d="M4 6h16M4 10h16M4 14h16M4 18h9"/>',
    alert: '<path d="M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    retry: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M9 12l2 2 4-4"/>',
    dot: '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
    right: '<path d="M9 18l6-6-6-6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h9"/>',
    more: '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="2.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    max: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    min: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    model: '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M12 12l7.8-4.5M12 12v9M12 12L4.2 7.5"/>',
    pen: '<path d="M12 20h9"/><path d="M16.4 3.6a2 2 0 0 1 3 3L7.4 18.6 3 20l1.4-4.4z"/>',
    bug: '<rect x="8" y="7" width="8" height="13" rx="4"/><path d="M9 4l1.5 2M15 4l-1.5 2M12 11v9M8 10L4 8M16 10l4-2M8 14H3M16 14h5M8 17l-4 2M16 17l4 2"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2h6v4H9zM9 11h6M9 15h6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11l2 2 4-4"/>',
    checks: '<path d="M3 6l2 2 3-3M3 14l2 2 3-3M12 6h9M12 15h9"/>',
    swap: '<path d="M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
    folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    branch: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="7" r="2.5"/><path d="M6 8.5v7M18 9.5c0 4-6 3-11 6"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    term: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h4"/>',
    brain: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M12 20h.01"/>',
    battery: '<rect x="2" y="8" width="17" height="9" rx="2.5"/><rect x="4" y="10" width="11" height="5" rx="1" fill="currentColor"/><path d="M22 11v3"/>',
  };
  PK.icon = (name, size = 20, cls = "") =>
    `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;
})();
