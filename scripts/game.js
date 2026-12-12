"use strict";

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]));
}

function defaultState() {
  return {
    schemaVersion: 1, name: "Новая цивилизация", description: "", emblem: "◈", theme: "auto", era: "auto",
    gold: 100, sci: 0, cult: 0, prod: 0, techs: {}, civics: {}, resources: {},
    cities: [], armies: [], maps: [{id:"biomes", name:"Биомы", src:"biomes.png", markers:[]}, {id:"countries", name:"Страны", src:"country_map.png", markers:[]}], notes: "", log: [], diceLog: [],
    treeTab: "tech", treeView: "cols", activeMapId: null, currentYear: 1,
    baseGoldIncome: 5, baseSciIncome: 5, baseCultIncome: 5, baseProdIncome: 0, resourceIncome: {}, showCityResources: {}
  };
}

// Validate the entire file before replacing any current progress.
function validateState(input) {
  const fail = field => { throw new Error("Некорректное сохранение: " + field); };
  const object = (v, field) => { if (!v || typeof v !== "object" || Array.isArray(v)) fail(field); };
  const text = (v, field) => { if (typeof v !== "string") fail(field); };
  const number = (v, field, min = 0) => { if (!Number.isSafeInteger(v) || v < min) fail(field); };
  const id = (v, field) => { if (typeof v !== "string" || !/^[a-zA-Z0-9_-]+$/.test(v)) fail(field); };
  const array = (v, field) => { if (!Array.isArray(v)) fail(field); };
  const resourceMap = (v, field) => {
    object(v, field);
    for (const [key, count] of Object.entries(v)) {
      id(key, field); number(count, field);
      if (!Object.hasOwn(RESOURCE_TYPES, key)) fail(field + ": неизвестный ресурс");
    }
  };
  function safeKeys(value) {
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (["__proto__", "prototype", "constructor"].includes(key)) fail("запрещённый ключ");
      safeKeys(child);
    }
  }
  object(input, "файл");
  safeKeys(input);
  text(input.name, "название страны");
  if (input.schemaVersion !== undefined && input.schemaVersion !== 1) fail("версия формата");
  const result = { ...defaultState(), ...input };
  for (const key of ["description", "emblem", "notes", "theme", "era"]) text(result[key], key);
  for (const key of ["theme", "era"]) if (result[key] !== "auto" && !RULES.eras.some(e => e.id === result[key])) fail(key);
  for (const key of ["gold", "sci", "cult", "prod", "baseGoldIncome", "baseSciIncome", "baseCultIncome", "baseProdIncome"]) number(result[key], key);
  resourceMap(result.resourceIncome, "ручной доход ресурсов");
  number(result.currentYear, "год", 1);
  for (const [key, lookup] of [["techs", ALL_TECH], ["civics", ALL_CIVIC]]) {
    object(result[key], key);
    for (const [full, done] of Object.entries(result[key])) if (!Object.hasOwn(lookup, full) || typeof done !== "boolean") fail(key);
  }
  resourceMap(result.resources, "склад");
  object(result.showCityResources, "видимость ресурсов");
  for (const [key, value] of Object.entries(result.showCityResources)) {
    id(key, "город");
    if (typeof value !== "boolean") fail("видимость ресурсов");
  }
  const unique = (items, field) => {
    const ids = new Set();
    for (const item of items) { object(item, field); id(item.id, field); if (ids.has(item.id)) fail("повтор ID: " + field); ids.add(item.id); }
  };
  for (const key of ["cities", "armies", "maps", "log", "diceLog"]) array(result[key], key);
  unique(result.cities, "города");
  unique(result.maps, "карты");
  for (const city of result.cities) {
    text(city.name, "город");
    if (!Object.hasOwn(CITY_TYPES, city.type)) fail("тип города");
    for (const key of ["population", "defense"]) number(city[key], "город: " + key);
    if (city.desc !== undefined) text(city.desc, "описание города");
    if (city.markerId != null) id(city.markerId, "маркер города");
    resourceMap(city.resources ?? {}, "ресурсы города");
    array(city.districtsData ?? [], "районы");
    for (const district of city.districtsData ?? []) {
      object(district, "район");
      if (!Object.hasOwn(DISTRICT_TYPES, district.type)) fail("тип района");
      array(district.buildings, "постройки");
      if (new Set(district.buildings).size !== district.buildings.length || district.buildings.some(b => !DISTRICT_TYPES[district.type].buildings.some(x => x.id === b))) fail("постройки района");
    }
  }
  const markerIds = new Set();
  for (const map of result.maps) {
    text(map.name, "название карты");
    if (!isImageSource(map.src)) fail("изображение карты");
    array(map.markers ?? [], "маркеры");
    unique(map.markers ?? [], "маркеры");
    for (const marker of map.markers ?? []) {
      if (markerIds.has(marker.id)) fail("повтор ID маркера");
      markerIds.add(marker.id);
      for (const key of ["name", "icon"]) text(marker[key], "маркер: " + key);
      if (marker.desc !== undefined) text(marker.desc, "описание маркера");
      if (marker.type !== undefined) text(marker.type, "тип маркера");
      if (marker.cityId != null) id(marker.cityId, "город маркера");
      for (const key of ["x", "y"]) if (!Number.isFinite(marker[key])) fail("координаты маркера");
    }
  }
  for (const army of result.armies) {
    object(army, "армия"); text(army.name, "армия"); array(army.units, "отряды");
    if (army.units.some(u => !Object.hasOwn(UNIT_TYPES, u))) fail("тип отряда");
  }
  for (const entry of result.log) { object(entry, "журнал"); text(entry.text, "событие"); text(entry.time, "время события"); }
  for (const entry of result.diceLog) {
    object(entry, "бросок"); number(entry.d, "кубик", 1); number(entry.res, "результат", 1);
    if (![4,6,8,10,12,20,100].includes(entry.d) || entry.res > entry.d) fail("бросок");
  }
  if (!["tech", "civic"].includes(result.treeTab) || !["cols", "graph"].includes(result.treeView)) fail("вид дерева");
  if (result.activeMapId != null) id(result.activeMapId, "активная карта");
  return result;
}

function isImageSource(src) {
  if (typeof src !== "string") return false;
  if (["biomes.png", "country_map.png"].includes(src)) return true;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-zA-Z0-9+/=\s]+$/.test(src)) return true;
  try { return ["http:", "https:"].includes(new URL(src).protocol); } catch { return false; }
}

function resolveReq(req, eraId, type) {
  if (req.includes(":")) return req;
  return type + ":" + (req.includes("-") ? req : eraId + "-" + req);
}

function isDone(full) { return !!(state.techs[full] || state.civics[full]); }
function reqMet(reqs, era, type) { return (reqs || []).every(r => isDone(resolveReq(r, era, type))); }
function gateReady(era, type) {
  return era.gate.every(group => (Array.isArray(group) ? group : [group]).some(id => isDone(type + ":" + era.id + "-" + id)));
}
function eraOpen(eraId, type) {
  const data = type === "tech" ? TECH_DATA : CIVIC_DATA;
  const index = data.findIndex(e => e.id === eraId);
  return index >= 0 && data.slice(0, index).every(e => gateReady(e, type));
}
function currentEraId() {
  if (state.era !== "auto") return state.era;
  let result = TECH_DATA[0].id;
  for (const era of TECH_DATA) { if (!eraOpen(era.id, "tech")) break; result = era.id; }
  return result;
}
function hasTech(req) { return !req || !!state.techs["tech:" + req]; }

function getCityCombos(city) {
  const built = new Set((city.districtsData || []).flatMap(d => d.buildings || []));
  return RULES.combos.filter(combo => combo.requires.every(b => built.has(b)));
}
function getDistrictLimit(city) { return Math.max(1, Math.floor(city.population / 500000)); }
function getCityYields(city) {
  const result = {prod:0, gold:0, sci:0, cult:0, happy:0, pop:0};
  if (!city) return result;
  const add = (source, count = 1) => {
    for (const key of ["prod", "gold", "sci", "cult", "happy"]) result[key] += (source[key] || 0) * count;
  };
  const districts = city.districtsData || [];
  result.pop = city.population;
  for (const district of districts) {
    const type = DISTRICT_TYPES[district.type];
    if (!type) continue;
    for (const id of district.buildings || []) {
      const building = type.buildings.find(b => b.id === id);
      if (!building) continue;
      add(building);
      if (districts.length >= 3 && building.specialization) add(building.specialization);
    }
  }
  for (const [key, count] of Object.entries(city.resources || {})) {
    if (RESOURCE_TYPES[key] && count > 0) add(RESOURCE_TYPES[key], count);
  }
  for (const combo of getCityCombos(city)) add(combo.bonus);
  return result;
}
function getTotalEmpireYields() {
  const result = {prod:state.baseProdIncome, gold:state.baseGoldIncome, sci:state.baseSciIncome, cult:state.baseCultIncome, happy:0, pop:0};
  for (const city of state.cities) {
    const values = getCityYields(city);
    for (const key of Object.keys(result)) result[key] += values[key];
  }
  return result;
}
function getEmpireResources() {
  const result = {...state.resourceIncome};
  for (const city of state.cities) for (const [key, value] of Object.entries(city.resources || {})) {
    if (value > 0) result[key] = (result[key] || 0) + value;
  }
  return result;
}
function setEconomyValue(key, value, group = "balance") {
  const balances = ["gold", "sci", "cult", "prod"];
  const bases = ["baseGoldIncome", "baseSciIncome", "baseCultIncome", "baseProdIncome"];
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Введите целое неотрицательное число");
  const next = {...state};
  if (group === "stock" || group === "income") {
    if (!Object.hasOwn(RESOURCE_TYPES, key)) throw new Error("Неизвестный ресурс");
    const field = group === "stock" ? "resources" : "resourceIncome";
    next[field] = {...state[field], [key]:value};
  } else {
    if (!(group === "base" ? bases : group === "balance" ? balances : []).includes(key)) throw new Error("Неизвестный показатель");
    next[key] = value;
  }
  validateState(next);
  state = next;
}
function setCurrentYear(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error("Введите целый год не меньше 1");
  const next = {...state, currentYear:value};
  validateState(next);
  state = next;
}
function advanceYear() {
  const yields = getTotalEmpireYields();
  const income = getEmpireResources();
  const next = {...state, resources:{...state.resources}, currentYear:state.currentYear + 1};
  for (const key of ["gold", "sci", "cult", "prod"]) next[key] += yields[key];
  for (const [key, count] of Object.entries(income)) next.resources[key] = (next.resources[key] || 0) + count;
  validateState(next);
  state = next;
  return yields;
}
function renameCity(cityId, name) {
  const city = state.cities.find(c => c.id === cityId);
  if (!city) return;
  city.name = name.trim() || "Город";
  for (const map of state.maps) for (const marker of map.markers || []) {
    if (marker.cityId === cityId || marker.id === city.markerId) marker.name = city.name;
  }
}
function linkCityMarker(city, markerId) {
  for (const other of state.cities) if (other.markerId === markerId && other.id !== city.id) other.markerId = null;
  for (const map of state.maps) for (const marker of map.markers || []) {
    if (marker.cityId === city.id) marker.cityId = null;
    if (marker.id === markerId) { marker.cityId = city.id; marker.name = city.name; }
  }
  city.markerId = markerId || null;
}
function unlinkMarkers(ids) {
  for (const city of state.cities) if (ids.includes(city.markerId)) city.markerId = null;
}
