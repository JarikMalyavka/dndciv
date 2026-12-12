"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const rules = JSON.parse(fs.readFileSync(path.join(root,"data/rules.json"),"utf8"));
function game() {
  const ctx = vm.createContext({RULES:rules, TECH_DATA:rules.tech, CIVIC_DATA:rules.civic, DISTRICT_TYPES:rules.districts, RESOURCE_TYPES:rules.resources, CITY_TYPES:rules.cityTypes, UNIT_TYPES:rules.units, ALL_TECH:{}, ALL_CIVIC:{}, URL});
  for (const [type, lookup] of [["tech",ctx.ALL_TECH],["civic",ctx.ALL_CIVIC]]) for (const era of rules[type]) for (const branch of era.branches) for (const item of branch.techs) lookup[`${type}:${era.id}-${item.id}`] = item;
  vm.runInContext(fs.readFileSync(path.join(root,"scripts/game.js"),"utf8") + "\nlet state = defaultState();",ctx);
  return source => vm.runInContext(source,ctx);
}

test("population is editable and never created by districts", () => {
  const run = game();
  for (const type of Object.keys(rules.districts)) {
    assert.equal(rules.districts[type].pop, undefined);
    assert.equal(run(`getCityYields({population:750001,districtsData:[{type:'${type}',buildings:[]}]}).pop`),750001);
  }
  run("state.cities=[{id:'c1',name:'City',type:'city',population:1000000,defense:0,districtsData:[],resources:{}}]");
  assert.equal(run("getTotalEmpireYields().pop"),1000000);
  run("state.cities[0].districtsData.push({type:'science',buildings:[]}); state=validateState(JSON.parse(JSON.stringify(state)))");
  assert.equal(run("getTotalEmpireYields().pop"),1000000);
  run("state.cities[0].population=499999; state=validateState(state)");
  assert.equal(run("getTotalEmpireYields().pop"),499999);
  assert.equal(run("state.cities[0].districtsData.length"),1);
  assert.equal(rules.districts.science.buildings.find(b => b.id === "library").reqPop,1000000);
});

test("district limit is at least one and scales with population", () => {
  const run = game();
  for (const [population, expected] of [[0,1],[1,1],[499999,1],[500000,1],[999999,1],[1000000,2],[1499999,2],[1500000,3],[Number.MAX_SAFE_INTEGER,Math.floor(Number.MAX_SAFE_INTEGER/500000)]]) {
    assert.equal(run(`getDistrictLimit({population:${population}})`),expected);
  }
});

test("manual current era is independent of research and can revert to automatic", () => {
  const run=game();
  run("state.era='information'; validateState(state)");
  assert.equal(run("currentEraId()"),"information");
  assert.equal(run("eraOpen('information','tech')"),false);
  assert.equal(run("Object.keys(state.techs).length"),0);
  run("state.era='auto'");
  assert.equal(run("currentEraId()"),"ancient");
  assert.throws(() => run("validateState({...state,era:'wrong'})"));
});

test("all balances, base incomes, stock and resource incomes are editable and persist", () => {
  const run=game();
  for (const key of ["gold","sci","cult","prod"]) {
    run(`setEconomyValue('${key}',12)`);
    assert.equal(run(`state.${key}`),12);
    run(`setEconomyValue('${key}',11)`);
    assert.equal(run(`state.${key}`),11);
  }
  run("setEconomyValue('baseProdIncome',4,'base')");
  for (const key of Object.keys(rules.resources)) {
    run(`setEconomyValue('${key}',10,'stock'); setEconomyValue('${key}',3,'income')`);
    assert.equal(run(`getEmpireResources().${key}`),3);
  }
  run("state=validateState(JSON.parse(JSON.stringify(state))); advanceYear()");
  assert.equal(run("state.prod"),15);
  for (const key of Object.keys(rules.resources)) assert.equal(run(`state.resources.${key}`),13);
});

test("manual and city resource income add without mutating deposits", () => {
  const run=game();
  run("state.cities=[{id:'c1',name:'City',type:'city',population:0,defense:0,resources:{iron:2},districtsData:[]}]; setEconomyValue('iron',3,'income'); advanceYear()");
  assert.equal(run("state.resources.iron"),5);
  assert.equal(run("state.cities[0].resources.iron"),2);
  run("setEconomyValue('iron',0,'income'); advanceYear()");
  assert.equal(run("state.resources.iron"),7);
});

test("invalid economy edits leave the original state untouched", () => {
  const run=game();
  const original=run("JSON.stringify(state)");
  for (const source of ["setEconomyValue('gold',-1)","setEconomyValue('gold',0.2)","setEconomyValue('gold',Infinity)","setEconomyValue('gold',Number.MAX_SAFE_INTEGER+1)","setEconomyValue('unknown',1,'income')","setEconomyValue('__proto__',1,'stock')","setEconomyValue('theme',1)","setEconomyValue('gold',1,'wrong')","validateState({...state,resourceIncome:{iron:-1}})","validateState({...state,baseProdIncome:-1})"]) {
    assert.throws(() => run(source),source);
    assert.equal(run("JSON.stringify(state)"),original);
  }
});

test("income overflow rejects a whole year including stock and year", () => {
  const run=game();
  run("state.resourceIncome.iron=Number.MAX_SAFE_INTEGER; state.resources.iron=1");
  assert.throws(() => run("advanceYear()"));
  assert.equal(run("state.currentYear"),1);
  assert.equal(run("state.gold"),100);
  assert.equal(run("state.resources.iron"),1);
});

test("old saves add new fields without replacing explicit maps or progress", () => {
  const run=game();
  run("state=validateState({name:'Old',gold:321,maps:[],resources:{wood:5}})");
  assert.equal(run("state.era"),"auto");
  assert.equal(run("state.baseProdIncome"),0);
  assert.equal(run("Object.keys(state.resourceIncome).length"),0);
  assert.equal(run("state.maps.length"),0);
  assert.equal(run("state.resources.wood"),5);
  assert.equal(run("state.gold"),321);
});

test("new games have both original maps; only exact bundled relative paths are allowed", () => {
  const run=game();
  assert.equal(run("state.maps.length"),2);
  assert.equal(run("validateState(state).maps[0].src"),"biomes.png");
  assert.equal(run("isImageSource('country_map.png')"),true);
  for (const src of ["../biomes.png","/country_map.png","./biomes.png","file:///biomes.png","scripts/game.js"]) assert.equal(run(`isImageSource('${src}')`),false);
});
