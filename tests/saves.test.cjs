"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const rules = JSON.parse(fs.readFileSync(path.join(root, "data/rules.json"), "utf8"));
function saves() {
  const values = new Map();
  const storage = {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value)};
  const context = vm.createContext({RULES:rules, RESOURCE_TYPES:rules.resources, ALL_TECH:{}, ALL_CIVIC:{}, storage, URL});
  for (const name of ["game", "saves"]) vm.runInContext(fs.readFileSync(path.join(root, `scripts/${name}.js`), "utf8"), context);
  return {values, storage, run:source => vm.runInContext(source, context)};
}
test("legacy save is offered as a country without changing the original", () => {
  const {values, run} = saves();
  const legacy = run("JSON.stringify({...defaultState(), name:'Legacy', gold:431})");
  values.set("dnd_player_hub_final_economy_v8", legacy);
  assert.equal(run("readCountryLibrary(storage).countries[0].state.gold"), 431);
  assert.equal(values.size, 1);
  run("writeCountrySave(storage, 'second', {...defaultState(), name:'Second'})");
  assert.equal(run("readCountryLibrary(storage).countries.length"), 2);
  assert.equal(values.get("dnd_player_hub_final_economy_v8"), legacy);
  run("writeCountrySave(storage, 'legacy', {...defaultState(), gold:500})");
  assert.equal(run("readCountryLibrary(storage).countries[0].state.gold"), 500);
  assert.equal(run("readCountryLibrary(storage).countries[1].state.name"), "Second");
});
test("same-name imports and updates retain separate progress, including other tabs", () => {
  const {run} = saves();
  run("writeCountrySave(storage, 'one', {...defaultState(), name:'Same', notes:'one', log:[{time:'12:00',text:'old entry'}]})");
  run("writeCountrySave(storage, 'two', {...defaultState(), name:'Same', notes:'two'})");
  run("writeCountrySave(storage, 'one', {...readCountryLibrary(storage).countries[0].state, gold:700})");
  assert.equal(run("readCountryLibrary(storage).countries.length"), 2);
  assert.equal(run("readCountryLibrary(storage).countries[1].state.notes"), "two");
  assert.equal(run("readCountryLibrary(storage).countries[0].state.log[0].time"), "12:00");
});
test("invalid imports, unreadable libraries and quota failures leave stored data untouched", () => {
  const {values, storage, run} = saves();
  run("writeCountrySave(storage, 'one', defaultState())");
  const key = "dndciv-country-library-v1";
  const before = values.get(key);
  assert.throws(() => run("writeCountrySave(storage, 'two', {...defaultState(), gold:-1})"));
  assert.throws(() => run("writeCountrySave(storage, '<script>', defaultState())"));
  assert.equal(values.get(key), before);
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.throws(() => run("writeCountrySave(storage, 'two', defaultState())"), /Quota/);
  assert.equal(values.get(key), before);
  values.set(key, "broken");
  assert.throws(() => run("readCountryLibrary(storage)"));
  assert.throws(() => run("writeCountrySave(storage, 'two', defaultState())"));
  assert.equal(values.get(key), "broken");
});
test("library validates every state and rejects duplicate country ids", () => {
  const {run} = saves();
  assert.throws(() => run("validateCountryLibrary({version:1,countries:[{id:'one',state:defaultState()},{id:'one',state:defaultState()}]})"));
  assert.throws(() => run("validateCountryLibrary({version:1,countries:[{id:'one',state:{name:'Bad',gold:-1}}]})"));
  assert.throws(() => run("validateCountryLibrary({version:2,countries:[]})"));
});
