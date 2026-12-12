"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const rules = JSON.parse(fs.readFileSync(path.join(root, "data/rules.json"), "utf8"));
function game() {
  const context = vm.createContext({RULES:rules, TECH_DATA:rules.tech, CIVIC_DATA:rules.civic, DISTRICT_TYPES:rules.districts, RESOURCE_TYPES:rules.resources, CITY_TYPES:rules.cityTypes, UNIT_TYPES:rules.units, ALL_TECH:{}, ALL_CIVIC:{}, URL});
  for (const [type, lookup] of [["tech", context.ALL_TECH], ["civic", context.ALL_CIVIC]]) {
    for (const era of rules[type]) for (const branch of era.branches) for (const item of branch.techs) lookup[`${type}:${era.id}-${item.id}`] = item;
  }
  vm.runInContext(fs.readFileSync(path.join(root, "scripts/game.js"), "utf8") + "\nlet state = defaultState();", context);
  return {context, run:source => vm.runInContext(source, context)};
}
const city = () => ({id:"c1",name:"Первый",type:"city",population:5,defense:0,districtsData:[],resources:{},markerId:null});

test("shared rules retain 150 technologies, 85 civics and all GM descriptions", () => {
  const {context, run} = game();
  assert.equal(Object.keys(context.ALL_TECH).length, 150);
  assert.equal(Object.keys(context.ALL_CIVIC).length, 85);
  assert.equal(rules.eras.length, 8);
  assert.equal(Object.keys(rules.resources).length, 41);
  for (const [full, item] of Object.entries({...context.ALL_TECH, ...context.ALL_CIVIC})) {
    assert.ok(item.dnd && item.play && item.gives, full);
    const [type, rest] = full.split(":"), era = rest.split("-")[0];
    for (const req of item.req || []) {
      context.req = req; context.era = era; context.type = type;
      const resolved = run("resolveReq(req, era, type)");
      assert.ok(context.ALL_TECH[resolved] || context.ALL_CIVIC[resolved], `${full}: ${req}`);
    }
  }
});
test("zero base income is preserved, not replaced with five", () => {
  const {run} = game();
  assert.equal(run("state.baseGoldIncome=0; state.baseSciIncome=0; state.baseCultIncome=0; getTotalEmpireYields().gold"), 0);
  assert.equal(run("getTotalEmpireYields().sci"), 0);
});
test("resource yields multiply by deposit count and ignore zero deposits", () => {
  const {context, run} = game();
  context.city = city(); context.city.resources = {iron:3,arcane:2,wheat:0};
  assert.equal(run("getCityYields(city).prod"), 3);
  assert.equal(run("getCityYields(city).sci"), 8);
  assert.equal(run("getCityYields(city).happy"), 0);
});
test("a year adds both currency yields and mined resources to existing stock", () => {
  const {context, run} = game();
  context.city = city(); context.city.resources = {iron:3,arcane:2};
  run("state.cities=[city]; state.resources={iron:7,herbs:4}; advanceYear()");
  assert.equal(run("state.currentYear"), 2);
  assert.equal(run("state.gold"), 105);
  assert.equal(run("state.prod"), 3);
  assert.equal(run("state.sci"), 13);
  assert.equal(run("state.resources.iron"), 10);
  assert.equal(run("state.resources.arcane"), 2);
  assert.equal(run("state.resources.herbs"), 4);
  assert.equal(run("city.resources.iron"), 3);
  run("advanceYear()");
  assert.equal(run("state.resources.iron"), 13);
});
test("manual year changes never apply annual income and reject invalid years", () => {
  const {run} = game();
  run("state.resourceIncome={iron:2}; setCurrentYear(7)");
  assert.equal(run("state.currentYear"), 7);
  assert.equal(run("state.gold"), 100);
  assert.equal(run("state.sci"), 0);
  assert.equal(run("state.cult"), 0);
  assert.equal(run("state.resources.iron"), undefined);
  assert.throws(() => run("setCurrentYear(0)"));
  assert.throws(() => run("setCurrentYear(7.5)"));
  assert.equal(run("state.currentYear"), 7);
  run("advanceYear()");
  assert.equal(run("state.currentYear"), 8);
  assert.equal(run("state.gold"), 105);
  assert.equal(run("state.resources.iron"), 2);
});
test("overflow rejects the entire year without partially changing balances", () => {
  const {run} = game();
  run("state.resources.iron=Number.MAX_SAFE_INTEGER; state.cities=[{id:'c1',name:'Город',type:'city',population:1,defense:0,resources:{iron:1},districtsData:[]}]");
  assert.throws(() => run("advanceYear()"));
  assert.equal(run("state.currentYear"), 1);
  assert.equal(run("state.gold"), 100);
});
test("building combinations require one city and apply once, including specialization", () => {
  const {context, run} = game();
  context.city = city();
  context.city.districtsData = [{type:"science",buildings:["library","university"]},{type:"center",buildings:[]},{type:"park",buildings:[]}];
  assert.equal(run("getCityCombos(city).length"), 1);
  assert.equal(run("getCityYields(city).sci"), 11);
  context.other = city(); context.other.id = "c2";
  context.city.districtsData = [{type:"science",buildings:["library"]}];
  context.other.districtsData = [{type:"science",buildings:["university"]}];
  assert.equal(run("getCityCombos(city).length + getCityCombos(other).length"), 0);
  context.city.districtsData = [{type:"science",buildings:["library","university"]},{type:"science",buildings:["library","university"]}];
  assert.equal(run("getCityCombos(city).length"), 1);
});
test("era gates honor OR groups and require earlier gates, auto theme advances", () => {
  const {run} = game();
  run("for (const id of ['C3','A6','B4','A5']) state.techs['tech:ancient-'+id]=true");
  assert.equal(run("currentEraId()"), "classical");
  run("for (const id of ['A4','B5','C2','C6']) state.techs['tech:classical-'+id]=true");
  assert.equal(run("eraOpen('medieval','tech')"), true);
  assert.equal(run("currentEraId()"), "medieval");
  run("delete state.techs['tech:ancient-C3']");
  assert.equal(run("eraOpen('medieval','tech')"), false);
  assert.equal(run("currentEraId()"), "ancient");
  run("state.civics={'civic:ancient-A5':true,'civic:classical-A5':true,'civic:classical-A2':true}");
  assert.equal(run("eraOpen('medieval','civic')"), true);
});
test("city/marker renaming is bidirectional and relinking detaches old associations", () => {
  const {context, run} = game();
  context.city = city();
  run("state.cities=[city,{...city,id:'c2',name:'Второй',markerId:'m2'}]; state.maps=[{id:'map1',markers:[{id:'m1',name:'Первый',cityId:'c1'},{id:'m2',name:'Второй',cityId:'c2'}]}]; linkCityMarker(city,'m1'); renameCity('c1','Новое имя')");
  assert.equal(run("state.maps[0].markers[0].name"), "Новое имя");
  run("const marker=state.maps[0].markers[0]; marker.name='С карты'; renameCity(marker.cityId, marker.name)");
  assert.equal(run("city.name"), "С карты");
  run("linkCityMarker(city,'m2')");
  assert.equal(run("state.cities[1].markerId"), null);
  assert.equal(run("state.maps[0].markers[0].cityId"), null);
  assert.equal(run("state.maps[0].markers[1].cityId"), "c1");
  run("unlinkMarkers(['m2'])");
  assert.equal(run("city.markerId"), null);
});
test("all country JSON templates validate, round trip, and start in the declared era", () => {
  const {context, run} = game();
  const filenames = [...JSON.parse(fs.readFileSync(path.join(root,"countries/index.json"))), "template.json"];
  for (const filename of filenames) {
    context.input = JSON.parse(fs.readFileSync(path.join(root,"countries",filename)));
    run("state=validateState(input)");
    assert.deepEqual(JSON.parse(run("JSON.stringify(state)")), {era:"auto", baseProdIncome:0, resourceIncome:{}, ...context.input});
    assert.equal(run("currentEraId()"), context.input.startingEra || "ancient");
    for (const city of context.input.cities) {
      context.city = city;
      assert.ok((city.districtsData || []).length <= run("getDistrictLimit(city)"), `${filename}: ${city.name} district limit`);
    }
    run("advanceYear()");
  }
});
test("old saves are migrated without discarding balances, stock, maps or progress", () => {
  const {context, run} = game();
  context.input = {name:"Игрок 1",gold:271,resources:{iron:9},techs:{"tech:ancient-A1":true}};
  run("state=validateState(input)");
  assert.equal(run("state.gold"), 271);
  assert.equal(run("state.resources.iron"), 9);
  assert.equal(run("state.techs['tech:ancient-A1']"), true);
  assert.equal(run("state.theme"), "auto");
  assert.equal(run("state.cities.length"), 0);
});
test("malformed imports are rejected before replacement", () => {
  const {context, run} = game();
  const cases = [null,[],{name:"X",cities:{}},{name:"X",gold:-1},{name:"X",gold:1.5},{name:"X",resources:{iron:"10"}},{name:"X",resources:{unknown:1}},{name:"X",resources:{toString:1}},{name:"X",techs:{toString:true}},{name:"X",cities:[{...city(),id:"bad'id"}]},{name:"X",armies:[{name:"x",units:["unknown"]}]},{name:"X",theme:"future"},{name:"X",techs:{"tech:missing-A1":true}},{name:"X",maps:[{id:"map1",name:"X",src:"javascript:invalid",markers:[]}]},JSON.parse('{"name":"X","__proto__":{"polluted":true}}'),{name:"X",schemaVersion:2}];
  for (const input of cases) { context.input = input; assert.throws(()=>run("validateState(input)"), JSON.stringify(input)); }
  assert.equal(run("state.name"), "Новая цивилизация");
});
test("player text is escaped while image URLs reject non-image data and script protocols", () => {
  const {run} = game();
  assert.equal(run("escapeHTML('<b>\"x\" & \\'y\\'</b>')"), "&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;");
  assert.equal(run("isImageSource('https://example.invalid/map.png')"), true);
  assert.equal(run("isImageSource('data:image/png;base64,aGVsbG8=')"), true);
  for (const value of ["javascript:invalid","file:///etc/passwd","data:text/html;base64,aA==","//example.invalid/map.png",""]) {
    const {context,run:check} = game(); context.value=value;
    assert.equal(check("isImageSource(value)"), false);
  }
});

test("HTML entrypoints and local assets exist, and no embedded rules remain", () => {
  for (const filename of ["index.html","countries/index.html","Хаб игрока.html","Справочник ГМа.html"]) {
    const html=fs.readFileSync(path.join(root,filename),"utf8");
    assert.match(html, /<html lang="ru"/);
    assert.doesNotMatch(html, /const TECH_DATA|<style>/);
    for (const match of html.matchAll(/(?:src|href)="([^"?#]+)(?:[?#][^"]*)?"/g)) {
      const target=match[1];
      if (/^(?:https?:|data:|#)/.test(target)) continue;
      assert.ok(fs.existsSync(path.resolve(root,path.dirname(filename),decodeURIComponent(target))), `${filename}: ${target}`);
    }
  }
});
