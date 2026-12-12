"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const epochs = read("styles/epochs.css");
const eras = JSON.parse(read("data/rules.json")).eras;
function luminance(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
}
function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + .05) / (dark + .05);
}
test("every era has an independent light/dark palette, readable text, and distinct symbols", () => {
  const symbols = new Set();
  for (const era of eras) {
    const body = epochs.match(new RegExp(`\\[data-era="${era.id}"\\] \\{([^}]+)\\}`))[1];
    const colors = Object.fromEntries([...body.matchAll(/--([a-z\d-]+):\s*(#[a-f\d]{6})/g)].map(m => [m[1], m[2]]));
    for (const mode of ["", "night-"]) {
      for (const surface of ["panel", "panel2"]) {
        for (const ink of ["text", "muted"]) {
          const ratio = contrast(colors[mode + ink], colors[mode + surface]);
          assert.ok(ratio >= 4.5, `${era.id} ${mode}${ink}/${surface}: ${ratio.toFixed(2)}`);
        }
      }
      assert.ok(contrast(colors[mode + "accent"], colors[mode + "on-accent"]) >= 4.5, `${era.id} ${mode}button`);
    }
    symbols.add(body.match(/--era-symbols:\s*"([^"]+)"/)[1]);
  }
  assert.equal(symbols.size, 8);
  assert.match(epochs, /:root\[data-mode="dark"\] \[data-era\]/);
});
test("landing removes starter-country promotion without deleting old data", () => {
  assert.doesNotMatch(read("index.html"), /С чего начнётся ваша история|country-grid|countries\/index.html/);
  for (const file of ["index.html", "Хаб игрока.html", "Справочник ГМа.html", "countries/index.html"]) {
    assert.match(read(file), /scripts\/appearance.js/);
  }
  assert.match(read("scripts/catalog.js"), /if \(!grid\) return/);
});
test("decorative map uses the provided world's silhouette and graph uses live theme tokens", () => {
  for (const file of ["styles/catalog.css", "styles/player.css"]) {
    assert.match(read(file), /mask: url\(['"]world-mask.png/);
    assert.doesNotMatch(read(file), /atlas.svg/);
  }
  const graph = read("scripts/player.js").split("function renderTreeGraph() {")[1].split("function renderTree()")[0];
  assert.doesNotMatch(graph, /#[a-f\d]{3,8}/i);
  for (const label of ["Изучено", "Требования", "Недостаточно очков", "Доступно"]) assert.ok(graph.includes(label));
  assert.match(read("styles/player.css"), /\.gnode \.node-bg \{[^}]*var\(--panel2\)/);
});
