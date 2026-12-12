"use strict";

(() => {
  const paths = {
    brand: '<path d="M12 2 21 7v10l-9 5-9-5V7l9-5Z"/><path d="m8 12 3 3 5-6"/>',
    science: '<path d="M9 3h6M10 3v6l-5 8a3 3 0 0 0 3 4h8a3 3 0 0 0 3-4l-5-8V3"/><path d="M8 15h8"/>',
    culture: '<path d="M4 20c3-4 5-12 8-16 3 4 5 12 8 16"/><path d="M7 14h10M5 20h14"/>',
    city: '<path d="M3 21h18M5 21V9l5-4v16M10 21V3l5 3v15M15 21v-9l4 3v6"/><path d="M7 12h1m4-5h1m0 5h1m3 5h1"/>',
    capital: '<path d="M3 21h18M5 18h14M7 18v-7h10v7M4 11h16L12 4 4 11Zm4 0v7m4-7v7m4-7v7"/>',
    castle: '<path d="M4 21V8h3V5h3v3h4V5h3v3h3v13M3 21h18M8 21v-5h8v5"/>',
    sword: '<path d="M12 2 15 6v8H9V6l3-4Z"/><path d="M12 6v6M6 14h12M10 14v7h4v-7M9 21h6"/>',
    shield: '<path d="M12 3 20 6v5c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6l8-3Z"/><path d="m8 12 2.5 2.5L16 9"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15m6-12v15"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" stroke-linecap="round" stroke-width="3"/>',
    journal: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 0-2 2V4Z"/><path d="M8 8h7M8 12h7M8 16h5"/>',
    note: '<path d="M5 3h11l3 3v15H5V3Z"/><path d="M15 3v4h4M8 16l6-6 2 2-6 6H8v-2Z"/>',
    settings: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/><circle cx="12" cy="12" r="4"/>',
    export: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14"/>',
    import: '<path d="M12 21V9m0 0 4 4m-4-4-4 4M5 4h14"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.3-5.7M4 5v5h5"/>',
    arrow: '<path d="M5 12h13m-5-5 5 5-5 5"/>',
    external: '<path d="M14 4h6v6M11 13l9-9M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5"/>',
    expand: '<path d="M6 9V6h3m6 0h3v3M18 15v3h-3m-6 0H6v-3"/>',
    collapse: '<path d="M8 12h8"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    undo: '<path d="M9 8 5 12l4 4M5 12h9a5 5 0 0 1 5 5"/>',
    locked: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    gate: '<path d="M4 21V5h16v16M8 21v-7h8v7M7 9h.01m10 0h.01"/>',
    list: '<path d="M8 6h11M8 12h11M8 18h11M4 6h.01M4 12h.01M4 18h.01" stroke-linecap="round" stroke-width="3"/>',
    network: '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="7" r="2"/><circle cx="12" cy="18" r="2"/><path d="m8 7 8 0m-9 1 4 8m7-7-5 7"/>',
    people: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M4 12a3 3 0 0 1 2-2.8m12 0A3 3 0 0 1 20 12m-3 1.5a5 5 0 0 1 2 4V21M7 13.5a5 5 0 0 0-2 4V21"/>',
    production: '<path d="M4 21V9l5 3V9l5 3V5l5 3v13M3 21h18"/><path d="M8 17h.01m4 0h.01m4 0h.01" stroke-linecap="round" stroke-width="3"/>',
    happiness: '<circle cx="12" cy="12" r="8"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" stroke-linecap="round" stroke-width="2.5"/>',
    coin: '<ellipse cx="12" cy="7" rx="6" ry="3"/><path d="M6 7v8c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M6 11c0 1.7 2.7 3 6 3s6-1.3 6-3"/>',
    heart: '<path d="M20 8.5C20 5.5 16.5 4 14 6.5L12 9l-2-2.5C7.5 4 4 5.5 4 8.5 4 14 12 20 12 20s8-6 8-11.5Z"/>',
    edit: '<path d="m4 20 4-1 10-10-3-3L5 16l-1 4Z"/><path d="m13 6 3 3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3m-8 0 1 14h8l1-14M10 11v6m4-6v6"/>',
    building: '<path d="M4 21h16M6 21V8l6-4 6 4v13M9 12h.01m6 0h.01M9 16h.01m6 0h.01" stroke-linecap="round" stroke-width="3"/>',
    resource: '<path d="m12 3 8 9-8 9-8-9 8-9Z"/><path d="m4 12 8 3 8-3M12 15v6"/>',
    port: '<path d="M12 3v11m0-11 4 4m-4-4-4 4M5 14h14M5 18c2 2 4 2 6 0 2 2 4 2 6 0 1 1 2 1 3 0"/>',
    event: '<path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/>',
    marker: '<path d="M12 21s6-5.3 6-11a6 6 0 1 0-12 0c0 5.7 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/>',
    upload: '<path d="M12 16V4m0 0 4 4m-4-4-4 4M5 13v6h14v-6"/>',
    book: '<path d="M4 5a3 3 0 0 1 3-2h5v17H7a3 3 0 0 0-3 2V5Zm16 0a3 3 0 0 0-3-2h-5v17h5a3 3 0 0 1 3 2V5Z"/>',
    flag: '<path d="M5 21V4m0 1h11l-1 4 1 4H5"/>',
    compass: '<circle cx="12" cy="12" r="8"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    unit: '<path d="M7 20V8l5-4 5 4v12M4 20h16M9 12h6M10 16h4"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    image: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9" r="1"/><path d="m5 18 5-5 3 3 2-2 4 4"/>',
    scroll: '<path d="M7 4h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10a3 3 0 0 1 0 6H7"/>',
    atom: '<circle cx="12" cy="12" r="1"/><ellipse cx="12" cy="12" rx="9" ry="4"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-60 12 12)"/>',
    leaf: '<path d="M20 4C11 4 5 8 5 16c0 2 1 4 3 4 8 0 12-6 12-16Z"/><path d="M4 21c3-5 7-8 12-11"/>',
    magic: '<path d="m5 19 14-14M7 5l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Zm10 10 1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z"/>'
  };
  const aliases = {
    "◈":"brand", "▤":"book", "♜":"city", "⚔":"sword", "⚔️":"sword", "⌖":"map", "⚄":"dice", "☷":"journal", "✎":"note", "⚑":"flag", "✥":"compass", "◐":"settings", "🔬":"science", "🎭":"culture", "🏛️":"capital", "🏛":"capital", "✔":"check", "✓":"check", "↩":"undo", "⊘":"locked", "◷":"clock", "○":"brand", "🚪":"gate", "📋":"list", "🕸️":"network", "🏙️":"city", "✕":"close", "👥":"people", "🏭":"production", "😊":"happiness", "💰":"coin", "🛡️":"shield", "🛡":"shield", "✦":"magic", "✏️":"edit", "✏":"edit", "🏘️":"city", "📦":"resource", "❤️":"heart", "📖":"book", "💎":"resource", "🖼️":"image", "🏰":"castle", "⚓":"port", "✨":"event", "📍":"marker", "📤":"upload", "🗺️":"map", "🎲":"dice", "📜":"scroll", "📝":"note", "🗡️":"sword", "🏹":"sword", "🔱":"sword", "🐎":"unit", "🛞":"unit", "🪵":"resource", "⛵":"port", "🎯":"sword", "🔫":"sword", "💣":"event", "🚢":"port", "🌿":"leaf", "🪖":"unit", "🚂":"unit", "✈️":"unit", "💥":"event", "🛳️":"port", "🚁":"unit", "🚀":"unit", "🛸":"unit", "💻":"network", "🤖":"unit", "🧙":"magic", "⛪":"building", "🐉":"magic", "🗿":"building", "💀":"unit", "🪄":"magic", "🌾":"leaf", "🚿":"resource", "🌊":"resource", "🔨":"production", "⚡":"event", "📚":"book", "🎓":"book", "🧪":"science", "🎖️":"shield", "🏦":"building", "📈":"production", "🗼":"building", "🌳":"leaf", "🌸":"leaf", "🦁":"unit", "🧱":"building", "🏯":"castle", "⚒️":"production", "⛏️":"production", "🛢️":"resource", "🔩":"production", "☢️":"atom", "🧵":"resource", "🌶️":"resource", "🍵":"resource", "🍷":"resource", "🦊":"unit", "🐘":"unit", "🎨":"culture", "🍚":"resource", "🐄":"unit", "🪨":"resource", "🟠":"resource", "🐟":"resource", "🦌":"unit", "🍌":"resource", "🔮":"magic", "⚫":"resource", "🧂":"resource", "🏺":"building", "🪙":"coin", "💠":"resource", "💜":"heart", "🌌":"network", "🩸":"heart", "🌙":"magic", "👻":"magic", "🔥":"event", "🌲":"leaf", "⚜":"flag", "⚙":"settings", "⚛":"atom", "Π":"capital", "▥":"city", "⌘":"network"
  };
  function icon(name, className = "") {
    const key = aliases[name] || name;
    const body = paths[key] || paths.marker;
    return `<svg class="app-icon${className ? " " + className : ""}" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  }
  function iconFor(value, fallback = "marker", className = "") {
    return icon(aliases[value] || (paths[value] ? value : fallback), className);
  }
  function staticIcons(root = document) {
    root.querySelectorAll("[data-icon]").forEach(element => {
      element.innerHTML = iconFor(element.dataset.icon, "marker");
      element.classList.add("icon-only");
    });
  }
  Object.assign(globalThis, {icon, iconFor, staticIcons});
  if (typeof document !== "undefined") staticIcons();
  if (typeof module !== "undefined") module.exports = {icon, iconFor};
})();
