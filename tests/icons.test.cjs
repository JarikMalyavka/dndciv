"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {icon, iconFor} = require("../scripts/icons.js");

const root = path.resolve(__dirname, "..");
const rules = JSON.parse(fs.readFileSync(path.join(root, "data/rules.json"), "utf8"));

function sourceIcons() {
  return [
    ...rules.eras.map(era => era.icon),
    ...Object.values(rules.units).map(unit => unit.icon),
    ...Object.values(rules.districts).flatMap(district => [district.icon, ...district.buildings.map(building => building.icon)]),
    ...Object.values(rules.resources).map(resource => resource.icon),
    ...["⚜", "⚙", "📍", "🏙️"]
  ];
}

test("legacy saved icons resolve to decorative inline SVG", () => {
  for (const value of sourceIcons()) {
    const svg = iconFor(value);
    assert.match(svg, /^<svg\b/);
    assert.match(svg, /aria-hidden="true"/);
    assert.doesNotMatch(svg, /[\u{1F000}-\u{1FAFF}]/u);
  }
  assert.match(icon("city"), /stroke="currentColor"/);
});

test("rendered icon sources do not expose raw resource glyphs", () => {
  const player = fs.readFileSync(path.join(root, "scripts/player.js"), "utf8");
  for (const expression of ["u.icon", "d.icon", "r.icon", "marker.icon", "m.icon"]) {
    assert.match(player, new RegExp(`iconFor\\(${expression.replace(".", "\\.")}`));
  }
});
