let state = defaultState();
let countryLibrary = {version:1, countries:[]};
let activeCountryId = null;
let originalSave = null;
let storageReadError = "";
try {
  originalSave = localStorage.getItem(COUNTRY_LIBRARY_KEY) ?? localStorage.getItem(LS_KEY);
  countryLibrary = readCountryLibrary(localStorage);
} catch (error) { storageReadError = error.message; }

function save(next = state, allowReplace = false, countryId = activeCountryId) {
  const warning = document.querySelector("#storage-warning");
  try {
    if (storageReadError && !allowReplace) throw new Error("Сначала экспортируйте исходный файл, затем явно импортируйте сохранение.");
    if (!countryId) throw new Error("Сначала выберите державу");
    countryLibrary = writeCountrySave(localStorage, countryId, next, !!storageReadError && allowReplace);
    if (allowReplace) storageReadError = "";
    warning.hidden = true;
    return true;
  } catch (error) {
    warning.textContent = "Не сохранено: " + error.message + " Скачайте JSON через «Экспорт», чтобы не потерять данные. Большие изображения могут переполнить хранилище браузера.";
    warning.hidden = false;
    toast("Изменения не сохранены. Скачайте JSON.", true);
    return false;
  }
}

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
let currentView = "profile";
let refTab = "units";
let editingCityId = null;
let editingCityDraft = null;

function toast(msg, err) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast show" + (err ? " err" : "");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.className = "toast", 2200);
}

function showConfirm(text, onYes) {
  const bg = $("#modal-confirm");
  $("#confirm-text").textContent = text;
  bg.classList.add("show");
  const yes = $("#confirm-yes"), no = $("#confirm-no");
  const cleanup = () => { bg.classList.remove("show"); yes.onclick = null; no.onclick = null; };
  yes.onclick = () => { cleanup(); onYes(); };
  no.onclick = cleanup;
  bg.onclick = e => { if (e.target === bg) cleanup(); };
}

function showInfo(full) {
  const t = ALL_TECH[full] || ALL_CIVIC[full];
  if (!t) return;
  const type = t._type;
  const era = (type === "tech" ? TECH_DATA : CIVIC_DATA).find(e => e.id === t._era);
  const costLabel = type === "tech" ? `${icon("science")} ${t.sci}` : `${icon("culture")} ${t.cult}`;

  const reqNames = (t.req||[]).map(r => {
    const f = resolveReq(r, t._era, type);
    return f && (ALL_TECH[f] || ALL_CIVIC[f]) ? (ALL_TECH[f] || ALL_CIVIC[f]).name : r;
  });

  let unitsHtml = "";
  if (t.unlocks && t.unlocks.units && t.unlocks.units.length) {
    unitsHtml = `<div style="margin-top:8px"><b style="color:var(--text)">Юниты:</b> ${t.unlocks.units.map(u => `<span style="background:rgba(255,255,255,.1);padding:2px 8px;border-radius:4px;font-size:12px">${iconFor(UNIT_TYPES[u]?.icon, "unit")} ${UNIT_TYPES[u]?.name || u}</span>`).join(' ')}</div>`;
  }
  let bldHtml = "";
  if (t.unlocks && t.unlocks.buildings && t.unlocks.buildings.length) {
    bldHtml = `<div style="margin-top:8px"><b style="color:var(--text)">Постройки:</b> ${t.unlocks.buildings.map(b => `<span style="background:rgba(255,255,255,.1);padding:2px 8px;border-radius:4px;font-size:12px">${icon("capital")} ${Object.values(DISTRICT_TYPES).flatMap(d=>d.buildings).find(x=>x.id===b)?.name || "Развитие инфраструктуры (см. описание)"}</span>`).join(' ')}</div>`;
  }

  $("#info-title").innerHTML = icon(type === "civic" ? "culture" : "science") + " " + t.name;
  $("#info-body").innerHTML = `
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Эпоха:</b> ${era.name}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Стоимость:</b> ${costLabel} / ${icon("clock")} ${t.d}д</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Описание:</b> ${t.gives || "—"}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Требует:</b> ${reqNames.length ? reqNames.map(n => `<span style="background:rgba(255,255,255,.1);padding:2px 6px;border-radius:4px">${n}</span>`).join(' ') : "Нет"}</div>
    ${unitsHtml}${bldHtml}
    <section class="info-section"><h4>Механика в D&D</h4><div>${t.dnd}</div><p class="muted small-text">Рекомендации мастеру; не прибавляются автоматически к доходам.</p></section>
    <section class="info-section"><h4>Как отыграть</h4><blockquote class="play-quote">${t.play}</blockquote></section>
  `;
  $("#modal-info").classList.add("show");
}

/* ============================================================
   ЛОГИКА ДРЕВА
   ============================================================ */

function isAvailable(eraId, tech, type) {
  const full = type + ":" + eraId + "-" + tech.id;
  if (isDone(full)) return true;
  if (!eraOpen(eraId, type)) return false;
  return reqMet(tech.req, eraId, type);
}

function toggleTech(full) {
  const t = ALL_TECH[full] || ALL_CIVIC[full];
  if (!t) return;
  const type = t._type;
  const store = type === "tech" ? state.techs : state.civics;

  if (store[full]) {
    const deps = Object.keys(ALL_TECH).concat(Object.keys(ALL_CIVIC)).filter(k => {
      if (!isDone(k)) return false;
      const t2 = ALL_TECH[k] || ALL_CIVIC[k];
      return (t2.req || []).some(r => resolveReq(r, t2._era, t2._type) === full);
    });
    if (deps.length) return toast(`Сначала отмените: ${ALL_TECH[deps[0]]?.name || ALL_CIVIC[deps[0]]?.name}`, true);
    delete store[full];
    // Возврат ресурсов
    if (type === "tech") state.sci += t.sci || 0;
    else state.cult += t.cult || 0;
    toast("Отменено, ресурсы возвращены");
  } else {
    if (!isAvailable(t._era, t, t._type)) return toast("Недоступно: требования не выполнены", true);

    // Проверка стоимости
    if (type === "tech") {
      if (state.sci < (t.sci || 0)) return toast(`Не хватает науки! Нужно ${t.sci}`, true);
      state.sci -= (t.sci || 0);
    } else {
      if (state.cult < (t.cult || 0)) return toast(`Не хватает культуры! Нужно ${t.cult}`, true);
      state.cult -= (t.cult || 0);
    }

    store[full] = true;
    toast(`Изучено! Потрачено ${type === 'tech' ? t.sci + ' науки' : t.cult + ' культуры'}`);
  }
  save();
  renderTree();
  // Обновляем профиль, если открыт
  syncTheme();
  if (currentView === "profile") renderProfile();
  else if (currentView === "armies") renderArmies();
  else if (currentView === "cities") renderCities();
}

function getUnlockedUnits() {
  const unlocked = new Set();
  for (const [full, done] of Object.entries({...state.techs, ...state.civics})) {
    if (!done) continue;
    const entry = ALL_TECH[full] || ALL_CIVIC[full];
    for (const unit of entry?.unlocks?.units || []) if (UNIT_TYPES[unit]) unlocked.add(unit);
  }
  return [...unlocked];
}

/* ============================================================
   ЛОГИКА ГОРОДОВ (ДОХОД, РАСЧЕТЫ)
   ============================================================ */

/* ============================================================
   РЕНДЕР: ПРОФИЛЬ
   ============================================================ */


/* ============================================================
   РЕНДЕР: ДРЕВО
   ============================================================ */
function makeTechEl(t, era, type) {
  const full = type + ":" + era.id + "-" + t.id;
  const done = isDone(full);
  const avail = isAvailable(era.id, t, type);
  const d = document.createElement("div");
  d.className = "tech " + (done ? "done" : avail ? "avail" : "locked") + (type === "civic" ? " civ" : "");
  const cost = type === "tech" ? `${icon("science")} ${t.sci}` : `${icon("culture")} ${t.cult}`;

  const canAfford = type === "tech" ? state.sci >= (t.sci||0) : state.cult >= (t.cult||0);
  const affordClass = (avail && !canAfford && !done) ? "locked" : "";

  d.className += " " + affordClass;
  d.innerHTML = `<span class="name">${t.name}</span>
    <div class="meta"><span class="time">${icon("clock")} ${t.d}д</span><span class="sci" style="color:${!canAfford && !done ? 'var(--war)' : ''}">${cost}</span></div>
    <span class="tech-state">${done ? icon("check") + " Изучено" : !avail ? icon("locked") + " Требования не выполнены" : !canAfford ? icon("clock") + " Недостаточно очков" : icon("brand") + " Доступно"}</span><button class="help-btn" aria-label="Подробнее: ${t.name}">?</button>`;
  d.tabIndex = 0;
  d.setAttribute("role", "button");
  d.setAttribute("aria-label", t.name + (done ? ": изучено" : ": изучить"));
  d.onkeydown = e => { if (e.target === d && ["Enter", " "].includes(e.key)) { e.preventDefault(); toggleTech(full); } };
  d.onclick = e => { if (!e.target.classList.contains("help-btn")) toggleTech(full); };
  d.querySelector(".help-btn").onclick = e => { e.stopPropagation(); showInfo(full); };
  return d;
}

function renderTreeCols() {
  const isTech = state.treeTab === "tech";
  const data = isTech ? TECH_DATA : CIVIC_DATA;
  const content = document.createElement("div");

  data.forEach(era => {
    const el = document.createElement("section");
    el.className = "era" + (isTech ? "" : " civ");
    el.dataset.era = era.id;
    const eraDone = era.branches.reduce((s, br) => s + br.techs.filter(t => isDone(state.treeTab + ":" + era.id + "-" + t.id)).length, 0);
    const eraTotal = era.branches.reduce((s, br) => s + br.techs.length, 0);
    const ready = gateReady(era, state.treeTab);

    const head = document.createElement("div");
    head.className = "era-head";
    head.innerHTML = `<h2><span class="era-glyph" aria-hidden="true">${iconFor(RULES.eras.find(e=>e.id===era.id).icon, "brand")}</span>${era.name}<small class="era-motif">${RULES.eras.find(e=>e.id===era.id).motif}</small></h2>
      <div style="margin-left:auto;font-size:11px;color:var(--muted)">${eraDone}/${eraTotal} ${ready ? icon("check") : ''}</div>`;
    head.tabIndex = 0;
    head.setAttribute("role", "button");
    const collapse = () => { el.classList.toggle("collapsed"); head.setAttribute("aria-expanded", String(!el.classList.contains("collapsed"))); };
    head.onclick = collapse;
    head.onkeydown = event => { if (["Enter", " "].includes(event.key)) { event.preventDefault(); collapse(); } };
    el.appendChild(head);

    const body = document.createElement("div");
    body.className = "era-body";
    era.branches.forEach(br => {
      const b = document.createElement("div");
      b.className = "branch " + (isTech ? br.key : "civ");
      b.innerHTML = `<h3>${br.name}</h3>`;
      br.techs.forEach(t => b.appendChild(makeTechEl(t, era, state.treeTab)));
      body.appendChild(b);
    });
    el.appendChild(body);

    const gate = document.createElement("div");
    gate.className = "gate" + (isTech ? "" : " civ") + (ready ? " ready" : "");
    gate.innerHTML = `<h4>${icon("gate")} ${era.id === "information" ? "ФИНАЛ" : "Ворота"}</h4>
      <div class="cond">${era.gateText}</div>
      ${era.gate.map(group => {
        const ids = Array.isArray(group) ? group : [group];
        const ok = ids.some(id => isDone(state.treeTab + ":" + era.id + "-" + id));
        return '<div class="cond">' + (ok ? icon("check") + ' ' : icon("brand") + ' ') + ids.map(id => (ALL_TECH[state.treeTab+":"+era.id+"-"+id] || ALL_CIVIC[state.treeTab+":"+era.id+"-"+id]).name).join(" или ") + '</div>';
      }).join("")}
    `;
    el.appendChild(gate);
    if (!eraOpen(era.id, state.treeTab) && eraDone === 0) el.classList.add("collapsed");
    head.setAttribute("aria-expanded", String(!el.classList.contains("collapsed")));
    content.appendChild(el);
  });
  return content;
}

function renderTreeGraph() {
  const data = state.treeTab === "tech" ? TECH_DATA : CIVIC_DATA;
  const NS = "http://www.w3.org/2000/svg";
  const wrap = document.createElement("div");
  wrap.className = "graph-wrap";
  wrap.setAttribute("aria-label", "Древо развития. Полные названия и требования доступны в виде «Колонки».");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "graph-svg");
  wrap.appendChild(svg);

  const NODE_W = 230, NODE_H = 70, GAP_Y = 88, GAP_BRANCH = 32, PAD_LEFT = 35, COL_GAP = 100;
  const nodes = [];
  data.forEach((era, index) => {
    const x = PAD_LEFT + index * (NODE_W + COL_GAP);
    let branchY = 70;
    era.branches.forEach(branch => {
      branch.techs.forEach((t, i) => nodes.push({full:t._full, t, x, y:branchY + i * GAP_Y}));
      branchY += branch.techs.length * GAP_Y + GAP_BRANCH;
    });
  });
  const width = PAD_LEFT + data.length * (NODE_W + COL_GAP);
  const height = Math.max(...nodes.map(n => n.y)) + NODE_H + 35;
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const defs = document.createElementNS(NS, "defs");
  defs.innerHTML = `<marker id="tree-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker>`;
  svg.appendChild(defs);

  data.forEach((era, index) => {
    const label = document.createElementNS(NS, "text");
    label.setAttribute("class", "graph-era-label");
    label.setAttribute("x", PAD_LEFT + index * (NODE_W + COL_GAP));
    label.setAttribute("y", 33);
    label.textContent = RULES.eras.find(e => e.id === era.id).name;
    svg.appendChild(label);
  });
  const edges = [];
  nodes.forEach(dst => (dst.t.req || []).forEach(req => {
    const src = nodes.find(n => n.full === resolveReq(req, dst.t._era, state.treeTab));
    if (src) edges.push({src, dst});
  }));
  edges.forEach(({src, dst}) => {
    const path = document.createElementNS(NS, "path");
    const x1 = src.x + NODE_W, y1 = src.y + NODE_H / 2, y2 = dst.y + NODE_H / 2;
    const lane = x1 + 28;
    // Same-column dependencies return to the right edge, never through a node's text.
    path.setAttribute("d", src.x === dst.x ? `M${x1},${y1} H${lane} V${y2} H${dst.x + NODE_W + 3}` : `M${x1},${y1} H${lane} V${y2} H${dst.x - 3}`);
    path.setAttribute("class", "edge" + (isDone(src.full) && isDone(dst.full) ? " done" : ""));
    path.setAttribute("marker-end", "url(#tree-arrow)");
    path.dataset.from = src.full;
    path.dataset.to = dst.full;
    svg.appendChild(path);
  });

  nodes.forEach(n => {
    const done = isDone(n.full);
    const available = isAvailable(n.t._era, n.t, state.treeTab);
    const affordable = state.treeTab === "tech" ? state.sci >= (n.t.sci || 0) : state.cult >= (n.t.cult || 0);
    const status = done ? "Изучено" : !available ? "Требования" : !affordable ? "Недостаточно очков" : "Доступно";
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "gnode " + (done ? "done" : !available ? "locked" : !affordable ? "unaffordable" : "avail"));
    g.setAttribute("transform", `translate(${n.x},${n.y})`);
    g.dataset.full = n.full;
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", n.t.name + ": " + status);
    g.setAttribute("aria-pressed", String(done));
    g.onkeydown = event => {
      if (event.target === g && ["Enter", " "].includes(event.key)) { event.preventDefault(); toggleTech(n.full); }
    };
    const rect = document.createElementNS(NS, "rect");
    rect.setAttribute("class", "node-bg");
    rect.setAttribute("width", NODE_W);
    rect.setAttribute("height", NODE_H);
    g.appendChild(rect);
    function text(content, y, className) {
      const label = document.createElementNS(NS, "text");
      label.setAttribute("x", 12);
      label.setAttribute("y", y);
      label.setAttribute("class", className);
      label.textContent = content;
      g.appendChild(label);
    }
    text(n.t.name.length > 29 ? n.t.name.slice(0, 27) + "…" : n.t.name, 21, "node-name");
    text(`${n.t.d}д · ${state.treeTab === 'tech' ? n.t.sci + ' науки' : n.t.cult + ' культуры'}`, 42, "node-meta");
    text(status, 59, "node-status");
    const help = document.createElementNS(NS, "g");
    help.setAttribute("class", "node-help");
    help.setAttribute("tabindex", "0");
    help.setAttribute("role", "button");
    help.setAttribute("aria-label", "Подробнее: " + n.t.name);
    help.innerHTML = `<rect x="${NODE_W - 30}" y="4" width="26" height="26" rx="13"/><text x="${NODE_W - 17}" y="22" text-anchor="middle">?</text>`;
    help.onkeydown = event => {
      if (["Enter", " "].includes(event.key)) { event.preventDefault(); event.stopPropagation(); showInfo(n.full); }
    };
    help.onclick = event => { event.stopPropagation(); showInfo(n.full); };
    g.appendChild(help);
    g.onclick = () => toggleTech(n.full);
    const highlight = () => {
      svg.querySelectorAll(".edge").forEach(path => {
        const related = path.dataset.from === n.full || path.dataset.to === n.full;
        path.classList.toggle("hi", related);
        path.classList.toggle("dim", !related);
      });
    };
    const clear = () => svg.querySelectorAll(".edge").forEach(path => path.classList.remove("hi", "dim"));
    g.onmouseenter = g.onfocusin = highlight;
    g.onmouseleave = clear;
    g.onfocusout = event => { if (!g.contains(event.relatedTarget)) clear(); };
    const title = document.createElementNS(NS, "title");
    title.textContent = `${n.t.name} — ${n.t.gives || ''} · ${status}`;
    g.appendChild(title);
    svg.appendChild(g);
  });
  return wrap;
}

function renderTree() {
  const v = $("#view-tree");
  v.innerHTML = `
    <div class="tree-controls">
      <button id="tt-tech" class="${state.treeTab==='tech'?'primary':''}">${icon("science")} Наука</button>
      <button id="tt-civic" class="${state.treeTab==='civic'?'primary':''}">${icon("culture")} Культура</button>
      <div style="margin-left:auto;display:flex;gap:6px">
        <button id="tv-cols" class="${state.treeView==='cols'?'primary':''}">${icon("list")} Колонки</button>
        <button id="tv-graph" class="${state.treeView==='graph'?'primary':''}">${icon("network")} Граф</button>
      </div>
    </div>
    <div class="tree-legend">Доступно · Изучено · Закрыто требованиями. Кнопка «?» открывает эффекты и отыгрыш. Сроки в днях отслеживает мастер.</div><div id="tree-container"></div>
  `;

  $("#tt-tech").onclick = () => { state.treeTab = "tech"; save(); renderTree(); };
  $("#tt-civic").onclick = () => { state.treeTab = "civic"; save(); renderTree(); };
  $("#tv-cols").onclick = () => { state.treeView = "cols"; save(); renderTree(); };
  $("#tv-graph").onclick = () => { state.treeView = "graph"; save(); renderTree(); };

  const container = $("#tree-container");
  if (state.treeView === "cols") container.appendChild(renderTreeCols());
  else container.appendChild(renderTreeGraph());
}

/* ============================================================
   РЕНДЕР: ГОРОДА
   ============================================================ */
function renderCities() {
  const v = $("#view-cities");
  v.innerHTML = `
    <div class="card">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <h3 style="margin:0">${icon("city")} Мои города (${state.cities.length})</h3>
        <button class="primary" id="btn-add-city">+ Новый город</button>
      </div>
      <div class="cities-grid" id="cities-grid"></div>
    </div>
  `;

  function renderGrid() {
    const grid = $("#cities-grid");
    if (state.cities.length === 0) {
      grid.innerHTML = `<div class="empty" style="grid-column:1/-1">Городов нет. Нажмите «+ Новый город».</div>`;
      return;
    }
    grid.innerHTML = state.cities.map((city) => {
      const y = getCityYields(city);
      const districtsData = city.districtsData || [];
      const walls = districtsData.find(d => d.type === "wall");
      let wallBonus = 0;
      if (walls) {
        walls.buildings.forEach(b => {
          if (b === "ancientWalls") wallBonus += 5;
          if (b === "medievalWalls") wallBonus += 10;
          if (b === "renaissanceWalls") wallBonus += 15;
        });
      }

      const resourceKeys = Object.keys(city.resources || {});
      const showRes = state.showCityResources[city.id];

      const combos = getCityCombos(city);
      return `
        <div class="city-card">
          <div class="city-head">
            <div class="city-name">${escapeHTML(city.name)}</div>
            <span class="city-type-badge">${CITY_TYPES[city.type]||city.type}</span>
            <button class="danger small" onclick="delCity('${city.id}')" aria-label="Удалить город ${escapeHTML(city.name)}">${icon("close")}</button>
          </div>

          ${city.desc ? `<div class="city-desc">${escapeHTML(city.desc)}</div>` : ''}

          <div class="city-stats">
            <div class="city-stat">
              <span class="icon">${icon("people")}</span>
              <div class="val">${y.pop.toLocaleString('ru-RU')}</div>
              <div class="label">Жители · районы ${districtsData.length} / ${getDistrictLimit(city)}</div>
            </div>
            <div class="city-stat">
              <span class="icon">${icon("production")}</span>
              <div class="val">${y.prod}</div>
              <div class="label">Произв.</div>
            </div>
            <div class="city-stat">
              <span class="icon">${icon("happiness")}</span>
              <div class="val">${y.happy}</div>
              <div class="label">Счастье</div>
            </div>
            <div class="city-stat">
              <span class="icon">${icon("coin")}</span>
              <div class="val">${y.gold}</div>
              <div class="label">Золото</div>
            </div>
            <div class="city-stat">
              <span class="icon">${icon("shield")}</span>
              <div class="val">${city.defense + wallBonus}</div>
              <div class="label">Оборона</div>
            </div>
          </div>

          <div class="city-districts">
            ${districtsData.length ? districtsData.map(d=>{
              const dt = DISTRICT_TYPES[d.type];
              const built = (d.buildings||[]).length;
              return `<span class="district-tag">${dt ? iconFor(dt.icon, "building") : ''} ${dt?dt.name:d.type}${built?` (${built})`:''}</span>`;
            }).join('') : '<span style="color:var(--muted);font-size:11px">Нет районов</span>'}
          </div>

          ${resourceKeys.length ? `
            <button class="small" onclick="toggleRes('${city.id}')" aria-expanded="${!!showRes}" style="margin-top:6px;width:100%;font-size:11px;">
              ${showRes ? 'Скрыть ресурсы' : 'Показать ресурсы'}
            </button>
            ${showRes ? `
              <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:4px;">
                ${resourceKeys.map(k => {
                  const r = RESOURCE_TYPES[k];
                  return r ? `<span style="background:rgba(125,184,255,.1);padding:2px 6px;border-radius:4px;font-size:11px">${iconFor(r.icon, "resource")} ${r.name} ×${city.resources[k]}</span>` : '';
                }).join('')}
              </div>
            ` : ''}
          ` : '<span style="color:var(--muted);font-size:11px">Нет ресурсов</span>'}

          ${combos.map(combo => `<div class="combo-note"><strong>${icon("magic")} ${combo.name}</strong>${combo.desc}</div>`).join("")}
          <div class="city-actions">
            <button class="primary" onclick="openCityEditor('${city.id}')">${icon("edit")} Редактировать</button>
          </div>
        </div>
      `;
    }).join("");
  }

  $("#btn-add-city").onclick = () => {
    const newCity = {
      id:"c"+Date.now(), name:"Новый город", type:"city",
      population:0, production:0, happiness:0, defense:0,
      districtsData:[], resources:{}, desc:"", markerId:null
    };
    state.cities.push(newCity);
    save();
    renderGrid();
    openCityEditor(newCity.id);
  };

  window.delCity = (cid) => {
    showConfirm("Удалить город?", () => {
      const city = state.cities.find(c => c.id === cid);
      if (city && city.markerId) {
        // Удаляем связанный маркер
        state.maps.forEach(m => {
          if (m.markers) m.markers = m.markers.filter(marker => marker.id !== city.markerId);
        });
      }
      state.cities = state.cities.filter(c => c.id !== cid);
      save();
      renderGrid();
      toast("Удалён (и маркер на карте)");
    });
  };

  window.toggleRes = (cid) => {
    state.showCityResources[cid] = !state.showCityResources[cid];
    save();
    renderGrid();
  };

  renderGrid();
}

function openCityEditor(cityId) {
  const original = state.cities.find(c => c.id === cityId);
  if (!original) return;
  const city = JSON.parse(JSON.stringify(original));
  editingCityId = cityId;
  editingCityDraft = city;

  $("#city-modal-title").innerHTML = `${icon("city")} ${escapeHTML(city.name)}`;
  const body = $("#city-modal-body");

  const typeOptions = Object.entries(CITY_TYPES).map(([k,v])=>`<option value="${k}" ${city.type===k?'selected':''}>${v}</option>`).join("");

  const allMarkers = [];
  state.maps.forEach(m => {
    (m.markers||[]).forEach(marker => allMarkers.push({marker, mapName:m.name}));
  });
  const markerOptions = allMarkers.map(({marker, mapName})=>{
    return `<option value="${marker.id}" ${city.markerId===marker.id?'selected':''}>${escapeHTML(marker.name)} (${escapeHTML(mapName)})</option>`;
  }).join("");

  const resourcesHtml = Object.entries(RESOURCE_TYPES).map(([k,r])=>{
    const count = (city.resources && city.resources[k]) || 0;
    return `
      <div style="display:flex;align-items:center;gap:6px;padding:4px 8px;background:var(--panel2);border-radius:6px;font-size:12px">
        <span>${iconFor(r.icon, "resource")}</span>
        <span style="flex:1">${r.name}</span>
        <input type="number" class="city-res-input" min="0" step="1" aria-label="${r.name}: месторождений" data-res="${k}" value="${count}"
          style="width:50px;background:var(--bg);border:1px solid var(--line);color:var(--text);border-radius:4px;padding:2px 6px;font-size:12px;text-align:right">
      </div>
    `;
  }).join("");

  body.innerHTML = `
    <div class="row" style="gap:12px">
      <div class="form-row" style="flex:2"><label for="city-edit-name">Название</label>
        <input type="text" id="city-edit-name" value="${escapeHTML(city.name)}">
      </div>
      <div class="form-row" style="flex:1"><label for="city-edit-type">Тип</label>
        <select id="city-edit-type">${typeOptions}</select>
      </div>
    </div>
    <div class="form-row"><label for="city-edit-desc">Описание / Заметки</label>
      <textarea id="city-edit-desc" rows="3">${escapeHTML(city.desc || "")}</textarea>
    </div>
    <div class="row" style="gap:10px">
      <div class="form-row" style="flex:1"><label for="city-edit-pop">${icon("people")} Население</label><input type="number" min="0" step="1" id="city-edit-pop" value="${city.population}"></div>
      <div class="form-row" style="flex:1"><label for="city-edit-def">${icon("shield")} Оборона</label><input type="number" min="0" step="1" id="city-edit-def" value="${city.defense||0}"></div>
    </div>
    <div class="form-row"><label for="city-edit-marker">Маркер на карте</label>
      <select id="city-edit-marker"><option value="">— нет —</option>${markerOptions}</select>
    </div>

    <div class="form-row">
      <label>${icon("city")} Районы и постройки <span class="muted small-text">(1 район на каждые 500 000 жителей, минимум 1 место)</span></label>
      <p id="district-limit" class="muted small-text" role="status"></p>
      <div style="display:flex;gap:6px;margin-bottom:10px">
        <select id="add-district-type" style="flex:1;background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:6px;padding:6px 10px;font-size:12px">
          ${Object.entries(DISTRICT_TYPES).map(([k,d])=>`<option value="${k}">${d.name}</option>`).join("")}
        </select>
        <button id="btn-add-district" class="primary">+ Добавить район</button>
      </div>
      <div id="districts-container"></div>
    </div>

    <div class="form-row">
      <label>${icon("resource")} Ресурсы города</label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;max-height:200px;overflow-y:auto;padding:4px">
        ${resourcesHtml}
      </div>
    </div>
  `;

  $("#city-edit-pop").oninput = event => {
    city.population = event.target.value.trim() ? Number(event.target.value) : NaN;
    renderDistrictsInModal();
  };
  renderDistrictsInModal();

  $("#btn-add-district").onclick = ()=>{
    if (!Number.isSafeInteger(city.population) || city.population < 0) return toast("Население: целое неотрицательное число", true);
    if ((city.districtsData || []).length >= getDistrictLimit(city)) return toast("Лимит районов: 1 на каждые 500 000 жителей, минимум 1 место", true);
    const type = $("#add-district-type").value;
    if(!city.districtsData) city.districtsData = [];

    city.districtsData.push({type, buildings:[]});
    renderDistrictsInModal();
    toast("Район добавлен: " + DISTRICT_TYPES[type].name);
  };

  $("#modal-city").classList.add("show");
}

function renderDistrictsInModal() {
  const city = editingCityDraft;
  if (!city) return;
  const container = $("#districts-container");
  if (!container) return;

  const districtsData = city.districtsData || [];
  const currentPop = city.population;
  const validPop = Number.isSafeInteger(currentPop) && currentPop >= 0;
  const limit = validPop ? getDistrictLimit(city) : 0;
  $("#btn-add-district").disabled = !validPop || districtsData.length >= limit;
  $("#district-limit").textContent = validPop
    ? `Районы: ${districtsData.length} / ${limit}.` + (districtsData.length > limit ? " Лимит превышен: существующие районы сохранены, новые недоступны." : "")
    : "Введите целое неотрицательное население.";

  container.innerHTML = districtsData.length ? districtsData.map((d, idx) => {
    const dt = DISTRICT_TYPES[d.type];
    if (!dt) return "";
    return `
      <div class="district-editor">
        <div class="district-editor-head">
          <span style="font-size:18px">${iconFor(dt.icon, "building")}</span>
          <span class="name">${dt.name}</span>
          <span style="font-size:11px;color:var(--muted)">${(d.buildings||[]).length}/${dt.buildings.length}</span>
          <button class="danger small" data-remove-district="${idx}">${icon("close")}</button>
        </div>
        <div class="buildings-grid">
          ${dt.buildings.map(b => {
            const isBuilt = (d.buildings||[]).includes(b.id);
            const popOk = validPop && currentPop >= b.reqPop;
            const techOk = hasTech(b.reqTech);
            const canBuild = popOk && techOk;

            const stats = [];
            if(b.prod) stats.push(`+${b.prod} производства`);
            if(b.gold) stats.push(`+${b.gold} золота`);
            if(b.sci) stats.push(`+${b.sci} науки`);
            if(b.cult) stats.push(`+${b.cult} культуры`);
            if(b.happy) stats.push(`${b.happy>0?'+':''}${b.happy} счастья`);

            let reqText = "";
            if (!popOk) reqText += `(Нужно ${b.reqPop.toLocaleString('ru-RU')} жит.) `;
            if (!techOk) reqText += `(Технология: ${ALL_TECH['tech:' + b.reqTech]?.name || 'не изучена'})`;

            return `
              <button class="building-btn ${isBuilt?'built':''}" data-toggle-building="${idx}:${b.id}" ${!canBuild&&!isBuilt?'disabled':''}>
                <span class="b-icon">${iconFor(b.icon, "building")}</span>
                <div>
                  <div style="font-weight:600;font-size:11.5px;${!canBuild&&!isBuilt?'color:var(--muted);text-decoration:line-through':''}">${b.name}</div>
                  <div style="font-size:10px;color:var(--muted)">${stats.join(' ')} ${!canBuild&&!isBuilt?reqText:''}</div>
                </div>
              </button>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }).join("") : '<div style="font-size:12px;color:var(--muted);text-align:center;padding:12px">Нет районов</div>';

  container.querySelectorAll("[data-remove-district]").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.removeDistrict);
      city.districtsData.splice(idx, 1);
      renderDistrictsInModal();
      toast("Район удалён");
    };
  });

  container.querySelectorAll("[data-toggle-building]").forEach(btn => {
    btn.onclick = () => {
      const [dIdx, bid] = btn.dataset.toggleBuilding.split(":");
      const d = city.districtsData[parseInt(dIdx)];
      if (!d) return;

      const dt = DISTRICT_TYPES[d.type];
      const b = dt.buildings.find(x=>x.id===bid);
      if (!b) return;

      if (!d.buildings) d.buildings = [];
      if (d.buildings.includes(bid)) {
        d.buildings = d.buildings.filter(x => x !== bid);
      } else {
        if (!validPop || currentPop < b.reqPop) return toast(`Нужно ${b.reqPop.toLocaleString('ru-RU')} жителей!`, true);
        if (!hasTech(b.reqTech)) return toast(`Нужна технология: ${b.reqTech}`, true);
        d.buildings.push(bid);
      }
      renderDistrictsInModal();
    };
  });
}

$("#city-modal-save").onclick = () => {
  if (!editingCityId) return;
  const city = state.cities.find(c => c.id === editingCityId);
  if (!city) return;

  const pop = $("#city-edit-pop").value.trim() ? Number($("#city-edit-pop").value) : NaN, defense = Number($("#city-edit-def").value);
  if (![pop, defense].every(n => Number.isSafeInteger(n) && n >= 0)) return toast("Население и оборона: целые неотрицательные числа", true);
  if ([...$$(".city-res-input")].some(input => !Number.isSafeInteger(Number(input.value)) || Number(input.value) < 0)) return toast("Ресурсы: целые неотрицательные числа", true);
  Object.assign(city, editingCityDraft);
  city.name = $("#city-edit-name").value.trim() || "Город";
  city.type = $("#city-edit-type").value;
  city.desc = $("#city-edit-desc").value;
  city.population = pop;
  city.defense = defense;

  const newRes = {};
  $$(".city-res-input").forEach(inp => {
    const k = inp.dataset.res;
    const v = Number(inp.value);
    if (v > 0) newRes[k] = v;
  });
  city.resources = newRes;

  const markerId = $("#city-edit-marker").value;
  linkCityMarker(city, markerId);
  renameCity(city.id, city.name);

  save();
  $("#modal-city").classList.remove("show");
  editingCityId = null;
  editingCityDraft = null;
  renderCities();
  toast("Сохранено");
};

$("#city-modal-cancel").onclick = () => {
  $("#modal-city").classList.remove("show");
  editingCityId = null;
  editingCityDraft = null;
};

/* ============================================================
   РЕНДЕР: АРМИИ
   ============================================================ */
function renderArmies() {
  const v = $("#view-armies");
  v.innerHTML = `
    <div class="card">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <h3 style="margin:0">${icon("sword")} Мои армии (${state.armies.length})</h3>
        <button class="primary" id="btn-add-army">+ Новая армия</button>
      </div>
      <div class="armies-grid" id="armies-grid"></div>
    </div>
  `;

  function renderGrid() {
    const grid = $("#armies-grid");
    if (state.armies.length === 0) {
      grid.innerHTML = `<div class="empty" style="grid-column:1/-1">Армий нет.</div>`;
      return;
    }
    grid.innerHTML = state.armies.map((army, idx) => {
      const units = army.units || [];
      const hp = units.reduce((s, u) => s + (UNIT_TYPES[u]?.hp || 0), 0);
      const atk = units.reduce((s, u) => s + (UNIT_TYPES[u]?.atk || 0), 0);
      const def = units.reduce((s, u) => s + (UNIT_TYPES[u]?.def || 0), 0);
      return `
        <div class="army-card">
          <div class="army-head">
            <div class="army-name">${escapeHTML(army.name)}</div>
            <div class="army-strength">${icon("heart")}<b>${hp}</b> ${icon("sword")}<b>${atk}</b> ${icon("shield")}<b>${def}</b></div>
            <button class="danger small" onclick="delArmy(${idx})" aria-label="Удалить армию ${escapeHTML(army.name)}">${icon("close")}</button>
          </div>
          <div class="units-grid">
            ${units.length ? units.map((u, ui) => {
              const ut = UNIT_TYPES[u];
              if (!ut) return "";
              return `<div class="unit-card">
                <div class="u-name">${iconFor(ut.icon, "unit")} ${ut.name}</div>
                <div class="u-stats">${icon("heart")}${ut.hp} ${icon("sword")}${ut.atk} ${icon("shield")}${ut.def}</div>
                <div class="u-era">${ut.era}</div>
                <button class="small danger" style="position:absolute;top:2px;right:2px;padding:0 4px;font-size:10px" onclick="removeUnit(${idx},${ui})">${icon("close")}</button>
              </div>`;
            }).join('') : '<div style="color:var(--muted);font-size:11px;grid-column:1/-1">Пусто</div>'}
          </div>
          <div class="city-actions">
            <button class="primary" onclick="editArmy(${idx})">${icon("edit")} Найм юнитов</button>
          </div>
        </div>
      `;
    }).join("");
  }

  $("#btn-add-army").onclick = () => {
    state.armies.push({ name: "Новая армия", units: [] });
    save(); renderGrid(); toast("Армия создана");
  };
  window.delArmy = idx => { showConfirm("Удалить?", () => { state.armies.splice(idx, 1); save(); renderGrid(); }); };
  window.removeUnit = (ai, ui) => { state.armies[ai].units.splice(ui, 1); save(); renderGrid(); };

  window.editArmy = idx => {
    const a = state.armies[idx];
    const unlocked = getUnlockedUnits();
    let unitsHtml = "";
    if (!unlocked.length) unitsHtml = `<div style="color:var(--war);font-size:12px">Изучите технологии!</div>`;
    else {
      unitsHtml = unlocked.map(u => {
        const ut = UNIT_TYPES[u];
        const count = a.units.filter(x => x === u).length;
        return `<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;background:var(--panel2);border-radius:6px;margin-bottom:4px">
          <div><b>${iconFor(ut.icon, "unit")} ${ut.name}</b> <span style="font-size:11px;color:var(--muted)">(${icon("heart")}${ut.hp} ${icon("sword")}${ut.atk} ${icon("shield")}${ut.def})</span></div>
          <div style="display:flex;align-items:center;gap:6px">
            <button class="small" onclick="addUnit(${idx},'${u}')">+</button><span>${count}</span><button class="small" onclick="subUnit(${idx},'${u}')">−</button>
          </div>
        </div>`;
      }).join("");
    }
    $("#info-title").innerHTML = icon("sword") + " " + escapeHTML(a.name);
    $("#info-body").innerHTML = `
      <div class="form-row"><label for="a-edit-name">Название</label><input id="a-edit-name" value="${escapeHTML(a.name)}"></div>
      <div class="form-row"><label>Доступные юниты</label><div style="max-height:300px;overflow-y:auto">${unitsHtml}</div></div>
      <div class="row" style="justify-content:flex-end"><button id="a-edit-save" class="primary">Готово</button></div>
    `;
    $("#modal-info").classList.add("show");
    window.addUnit = (ai, u) => { state.armies[ai].units.push(u); save(); editArmy(ai); renderGrid(); };
    window.subUnit = (ai, u) => { const i = state.armies[ai].units.lastIndexOf(u); if (i >= 0) state.armies[ai].units.splice(i, 1); save(); editArmy(ai); renderGrid(); };
    $("#a-edit-save").onclick = () => { a.name = $("#a-edit-name").value || "Армия"; save(); $("#modal-info").classList.remove("show"); renderGrid(); };
  };
  renderGrid();
}

/* ============================================================
   РЕНДЕР: СПРАВОЧНИКИ
   ============================================================ */
function renderRefs() {
  const v = $("#view-refs");
  v.innerHTML = `
    <div class="card">
      <h3 style="margin-bottom:16px">${icon("book")} Справочники</h3>
      <div class="ref-tabs">
        <button class="ref-tab ${refTab==='tech'?'active':''}" data-tab="tech">Наука</button><button class="ref-tab ${refTab==='civic'?'active':''}" data-tab="civic">Культура</button><button class="ref-tab ${refTab==='combos'?'active':''}" data-tab="combos">Сочетания зданий</button>
        <button class="ref-tab ${refTab==='units'?'active':''}" data-tab="units">${icon("sword")} Юниты</button>
        <button class="ref-tab ${refTab==='blds'?'active':''}" data-tab="blds">${icon("capital")} Постройки</button>
        <button class="ref-tab ${refTab==='res'?'active':''}" data-tab="res">${icon("resource")} Ресурсы</button>
      </div>
      <div id="ref-content"></div>
    </div>
  `;
  $$(".ref-tab").forEach(btn => {
    btn.onclick = () => {
      refTab = btn.dataset.tab;
      $$(".ref-tab").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderRefContent();
    };
  });

  function renderRefContent() {
    const c = $("#ref-content");
    if (refTab === "tech" || refTab === "civic") {
      const data = refTab === "tech" ? TECH_DATA : CIVIC_DATA;
      c.innerHTML = data.map(era => '<section class="era" data-era="' + era.id + '"><div class="era-head"><h2>' + era.name + '</h2></div><div class="era-body"><div class="ref-grid">' + era.branches.flatMap(b => b.techs).map(t => '<div class="ref-card"><div class="ref-info"><h4>' + t.name + '</h4><p>' + t.gives + '</p></div><button class="help-btn" data-info="' + t._full + '" aria-label="Подробнее: ' + t.name + '">?</button></div>').join('') + '</div></div></section>').join('');
      c.querySelectorAll("[data-info]").forEach(b => b.onclick = () => showInfo(b.dataset.info));
    } else if (refTab === "combos") {
      c.innerHTML = '<p class="muted">Сочетания действуют внутри одного города, один раз за каждое сочетание. Складываются с бонусом за 3+ районов.</p><div class="ref-grid">' + RULES.combos.map(combo=>'<div class="ref-card"><div class="ref-info"><h4>' + icon("magic") + ' ' + combo.name + '</h4><p>' + combo.desc + '</p></div></div>').join('') + '</div>';
    } else if (refTab === "units") {
      c.innerHTML = `<div class="ref-grid">${Object.entries(UNIT_TYPES).map(([k, u]) => `
        <div class="ref-card" onclick="showUnitInfo('${k}')">
          <div class="ref-icon">${iconFor(u.icon, "unit")}</div>
          <div class="ref-info"><h4>${u.name}</h4><p>${u.era} · ${u.tech}</p></div>
          <button class="help-btn" aria-label="Подробнее: ${u.name}">?</button>
        </div>
      `).join("")}</div>`;
    } else if (refTab === "blds") {
      c.innerHTML = `<div class="ref-grid">${Object.entries(DISTRICT_TYPES).map(([k, d]) => `
        <div class="ref-card">
          <div class="ref-icon">${iconFor(d.icon, "building")}</div>
          <div class="ref-info"><h4>${d.name}</h4><p>${d.buildings.map(b => b.name).join(", ")}</p></div>
          <button class="help-btn" onclick="showBldInfo('${k}')" aria-label="Подробнее: ${d.name}">?</button>
        </div>
      `).join("")}</div>`;
    } else if (refTab === "res") {
      const cats = {};
      Object.entries(RESOURCE_TYPES).forEach(([k, r]) => { if (!cats[r.cat]) cats[r.cat] = []; cats[r.cat].push({ k, ...r }); });
      c.innerHTML = Object.entries(cats).map(([cat, items]) => `
        <h4 style="color:var(--accent);margin:16px 0 8px">${cat}</h4>
        <div class="ref-grid">${items.map(r => `<div class="ref-card"><div class="ref-icon">${iconFor(r.icon, "resource")}</div><div class="ref-info"><h4>${r.name}</h4><p>${r.desc}</p></div><button class="help-btn" onclick="showResInfo('${r.k}')" aria-label="Подробнее: ${r.name}">?</button></div>`).join("")}</div>
      `).join("");
    }
  }
  renderRefContent();
}

window.showUnitInfo = (key) => {
  const u = UNIT_TYPES[key];
  if (!u) return;
  $("#info-title").innerHTML = iconFor(u.icon, "unit") + " " + escapeHTML(u.name);
  $("#info-body").innerHTML = `
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Эпоха:</b> ${u.era}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Технология:</b> ${u.tech}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Описание:</b> ${u.desc}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">${icon("heart")} HP:</b> ${u.hp}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">${icon("sword")} Атака:</b> ${u.atk}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">${icon("shield")} Защита:</b> ${u.def}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">${icon("coin")} Стоимость:</b> ${u.cost} золота</div>
  `;
  $("#modal-info").classList.add("show");
};
window.showBldInfo = (key) => {
  const d = DISTRICT_TYPES[key];
  if (!d) return;
  $("#info-title").innerHTML = iconFor(d.icon, "building") + " " + escapeHTML(d.name);
  $("#info-body").innerHTML = `
    <div style="margin-bottom:10px">Лимит районов: 1 на каждые 500 000 жителей, минимум 1 место. Районы не увеличивают население.</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Здания:</b></div>
    ${d.buildings.map(b => `<div style="margin-bottom:8px;padding:8px;background:var(--panel2);border-radius:6px">
      <div style="display:flex;justify-content:space-between">
        <b>${iconFor(b.icon, "building")} ${b.name}</b>
        <span style="font-size:11px;color:var(--war)">Нужно: ${b.reqPop.toLocaleString('ru-RU')} жит.</span>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-top:4px">${b.desc}</div>
    </div>`).join("")}
  `;
  $("#modal-info").classList.add("show");
};
window.showResInfo = (key) => {
  const r = RESOURCE_TYPES[key];
  if (!r) return;
  $("#info-title").innerHTML = iconFor(r.icon, "resource") + " " + escapeHTML(r.name);
  $("#info-body").innerHTML = `
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Категория:</b> ${r.cat}</div>
    <div style="margin-bottom:6px"><b style="color:var(--muted)">Эффект:</b> ${r.desc}</div>
  `;
  $("#modal-info").classList.add("show");
};

/* ============================================================
   РЕНДЕР: КАРТЫ
   ============================================================ */
let mapState = { scale: 1, tx: 0, ty: 0, dragging: false, startX: 0, startY: 0, mapId: null, markerMode: false, editingMarker: null, currentType: null };

function renderMaps() {
  const v = $("#view-maps");
  const maps = state.maps || [];
  if (!mapState.mapId && maps.length) mapState.mapId = maps[0].id;

  v.innerHTML = `
    <div class="card" style="padding:12px">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <div class="map-tabs">
          ${maps.map(m => `<button class="map-tab ${m.id===mapState.mapId?'active':''}" data-id="${m.id}">${icon("image")} ${escapeHTML(m.name)} <span class="del" onclick="event.stopPropagation();delMap('${m.id}')">${icon("close")}</span></button>`).join("")}
        </div>
        <button class="primary" id="map-add-btn">+ Новая карта</button>
      </div>

      <div class="map-toolbar" style="margin-bottom:12px;justify-content:space-between;background:var(--panel2);padding:10px;border-radius:8px">
        <div style="display:flex;gap:6px;flex-wrap:wrap" id="marker-tools">
          <button data-type="city" class="${mapState.currentType==='city'?'active':''}">${icon("city")} Город</button>
          <button data-type="capital" class="${mapState.currentType==='capital'?'active':''}">${icon("capital")} Столица</button>
          <button data-type="fort" class="${mapState.currentType==='fort'?'active':''}">${icon("castle")} Крепость</button>
          <button data-type="port" class="${mapState.currentType==='port'?'active':''}">${icon("port")} Порт</button>
          <button data-type="resource" class="${mapState.currentType==='resource'?'active':''}">${icon("resource")} Ресурс</button>
          <button data-type="battle" class="${mapState.currentType==='battle'?'active':''}">${icon("sword")} Битва</button>
          <button data-type="event" class="${mapState.currentType==='event'?'active':''}">${icon("event")} Событие</button>
          <button data-type="custom" class="${mapState.currentType==='custom'?'active':''}">${icon("marker")} Метка</button>
        </div>
        <div style="display:flex;gap:6px">
          <button id="btn-upload-map">${icon("upload")} Загрузить</button>
          <button id="btn-clear-map" class="danger">Очистить</button>
        </div>
      </div>

      <div class="map-container" id="map-container"></div>
    </div>
  `;

  const container = $("#map-container");
  const map = maps.find(m => m.id === mapState.mapId);

  if (!map) {
    container.innerHTML = `<div class="empty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">Карт нет. Нажмите «+ Новая карта».</div>`;
  } else {
    const canvas = document.createElement("div");
    canvas.className = "map-canvas";
    canvas.id = "map-canvas";
    const viewport = document.createElement("div");
    viewport.className = "map-viewport";
    viewport.id = "map-viewport";
    const img = document.createElement("img");
    img.src = map.src;
    img.className = "map-image";
    img.id = "map-img";
    img.alt = map.name;
    img.referrerPolicy = "no-referrer";
    img.draggable = false;
    canvas.ondragstart = event => event.preventDefault();
    img.onerror = () => toast("Не удалось загрузить карту. Проверьте ссылку или загрузите файл.", true);
    viewport.appendChild(img);

    const markerLayer = document.createElement("div");
    markerLayer.style.position = "absolute";
    markerLayer.style.inset = "0";
    markerLayer.style.pointerEvents = "none";
    markerLayer.id = "marker-layer";

    (map.markers || []).forEach(m => {
      const el = document.createElement("div");
      el.className = "map-marker";
      el.style.left = m.x + "px";
      el.style.top = m.y + "px";
      el.style.pointerEvents = "auto";
      el.innerHTML = `<span class="marker-icon">${iconFor(m.icon, "marker")}</span><span class="marker-label">${escapeHTML(m.name)}</span>`;
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", "Открыть метку: " + m.name);
      el.onkeydown = e => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); showMarkerInfo(map.id, m.id); } };
      el.onclick = (e) => {
        e.stopPropagation();
        showMarkerInfo(map.id, m.id);
      };
      markerLayer.appendChild(el);
    });

    viewport.appendChild(markerLayer);
    canvas.appendChild(viewport);

    const ctrl = document.createElement("div");
    ctrl.className = "map-controls";
    ctrl.innerHTML = `<button id="zoom-in" aria-label="Увеличить карту">+</button><button id="zoom-out" aria-label="Уменьшить карту">−</button><button id="zoom-reset" aria-label="Сбросить масштаб карты">⟲</button>`;
    canvas.appendChild(ctrl);

    container.appendChild(canvas);

    const updateTransform = () => {
      viewport.style.transform = `translate(${mapState.tx}px, ${mapState.ty}px) scale(${mapState.scale})`;
    };
    updateTransform();

    // Сброс маркера при перерисовке
    mapState.markerMode = false;
    mapState.currentType = null;

    canvas.onpointerdown = (e) => {
      if (e.target.closest(".map-marker") || e.target.closest(".map-controls")) return;
      if (mapState.markerMode || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      mapState.dragging = true;
      mapState.startX = e.clientX - mapState.tx;
      mapState.startY = e.clientY - mapState.ty;
      canvas.classList.add("dragging");
    };
    canvas.onpointermove = (e) => {
      if (!mapState.dragging) return;
      mapState.tx = e.clientX - mapState.startX;
      mapState.ty = e.clientY - mapState.startY;
      updateTransform();
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => { mapState.dragging = false; canvas.classList.remove("dragging"); };

    // НОРМАЛЬНЫЙ ЗУМ
    canvas.onwheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const newScale = Math.max(0.2, Math.min(5, mapState.scale + delta));

      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const scaleChange = newScale / mapState.scale;
      mapState.tx = mouseX - (mouseX - mapState.tx) * scaleChange;
      mapState.ty = mouseY - (mouseY - mapState.ty) * scaleChange;
      mapState.scale = newScale;

      updateTransform();
    };

    // КЛИК = УСТАНОВКА МАРКЕРА, ЕСЛИ АКТИВИРОВАН РЕЖИМ
    canvas.onclick = (e) => {
      if (e.target.closest(".map-marker") || e.target.closest(".map-controls")) return;
      if (e.target.closest(".marker-panel")) return;

      if (!mapState.markerMode || !mapState.currentType) return;

      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left - mapState.tx) / mapState.scale;
      const y = (e.clientY - rect.top - mapState.ty) / mapState.scale;

      const type = mapState.currentType;
      let icon = "marker", name = "Метка";
      if (type==="city") { icon="city"; name="Город"; }
      else if (type==="capital") { icon="capital"; name="Столица"; }
      else if (type==="fort") { icon="castle"; name="Крепость"; }
      else if (type==="port") { icon="port"; name="Порт"; }
      else if (type==="resource") { icon="resource"; name="Ресурс"; }
      else if (type==="battle") { icon="sword"; name="Битва"; }
      else if (type==="event") { icon="event"; name="Событие"; }

      const newMarker = { id: "m" + Date.now(), x, y, icon, name, desc: "", type };
      if (!map.markers) map.markers = [];
      map.markers.push(newMarker);

      // Если это город — сразу создаем город
      if (type === "city" || type === "capital" || type === "fort" || type === "port") {
        const newCity = {
          id: "c" + Date.now(),
          name: type === "capital" ? "Столица" : (type === "fort" ? "Крепость" : (type === "port" ? "Порт" : "Город")),
          type: type,
          population: 0, production: 0, happiness: 0, defense: 0,
          districtsData: [], resources: {}, desc: "", markerId: newMarker.id
        };
        state.cities.push(newCity);
        newMarker.cityId = newCity.id;
        save();
        toast("Создан " + newCity.name + "!");
      } else {
        save();
        toast("Маркер добавлен");
      }

      // ВЫКЛЮЧАЕМ РЕЖИМ ПОСЛЕ УСТАНОВКИ
      mapState.markerMode = false;
      mapState.currentType = null;

      // Сбрасываем активные кнопки
      $$("#marker-tools button").forEach(b => b.classList.remove("active"));

      renderMaps();
    };

    $("#zoom-in").onclick = () => { mapState.scale = Math.min(5, mapState.scale + 0.2); updateTransform(); };
    $("#zoom-out").onclick = () => { mapState.scale = Math.max(0.2, mapState.scale - 0.2); updateTransform(); };
    $("#zoom-reset").onclick = () => { mapState.scale = 1; mapState.tx = 0; mapState.ty = 0; updateTransform(); };

    window.showMarkerInfo = (mapId, markerId) => {
      const map = state.maps.find(m => m.id === mapId);
      const marker = (map.markers || []).find(m => m.id === markerId);
      if (!marker) return;

      $("#info-title").innerHTML = iconFor(marker.icon, "marker") + " " + escapeHTML(marker.name);
      $("#info-body").innerHTML = `
        <div class="form-row"><label for="mm-icon">Иконка</label><input id="mm-icon" value="${escapeHTML(marker.icon)}"></div>
        <div class="form-row"><label for="mm-name">Название</label><input id="mm-name" value="${escapeHTML(marker.name)}"></div>
        <div class="form-row"><label for="mm-desc">Описание</label><textarea id="mm-desc" rows="3">${escapeHTML(marker.desc || "")}</textarea></div>
        <div class="row" style="justify-content:flex-end;margin-top:10px">
          <button class="danger" id="mm-del">Удалить</button>
          <button class="primary" id="mm-save">Сохранить</button>
        </div>
      `;
      $("#modal-info").classList.add("show");

      $("#mm-save").onclick = () => {
        marker.icon = $("#mm-icon").value || "marker";
        marker.name = $("#mm-name").value || "Метка";
        marker.desc = $("#mm-desc").value;
        const city = state.cities.find(c => c.id === marker.cityId || c.markerId === marker.id);
        if (city) renameCity(city.id, marker.name);
        save(); $("#modal-info").classList.remove("show"); renderMaps(); toast("Сохранено");
      };
      $("#mm-del").onclick = () => {
        showConfirm("Удалить маркер?", () => {
          unlinkMarkers([markerId]);
          map.markers = map.markers.filter(m => m.id !== markerId);
          save(); $("#modal-info").classList.remove("show"); renderMaps(); toast("Удалён");
        });
      };
    };
  }

  $("#map-add-btn").onclick = () => {
    $("#info-title").innerHTML = icon("map") + " Новая карта";
    $("#info-body").innerHTML = `
      <div class="form-row"><label for="new-map-name">Название карты</label><input id="new-map-name" placeholder="Карта мира..."></div>
      <div class="form-row"><label for="new-map-url">Ссылка на изображение (URL)</label><input id="new-map-url" placeholder="https://..."></div>
      <div class="form-row"><label for="new-map-file">Или загрузите файл</label><input type="file" id="new-map-file" accept="image/png,image/jpeg,image/gif,image/webp"></div>
      <div class="row" style="justify-content:flex-end;margin-top:10px">
        <button id="new-map-cancel">Отмена</button>
        <button class="primary" id="new-map-save">Добавить</button>
      </div>
    `;
    $("#modal-info").classList.add("show");

    let fileSrc = null;
    $("#new-map-file").onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { if (!isImageSource(r.result)) return toast("Неподдерживаемое изображение", true); fileSrc = r.result; toast("Файл загружен"); };
      r.onerror = () => toast("Не удалось прочитать изображение", true);
      r.readAsDataURL(f);
    };

    $("#new-map-cancel").onclick = () => $("#modal-info").classList.remove("show");
    $("#new-map-save").onclick = () => {
      const name = $("#new-map-name").value || "Карта";
      const url = $("#new-map-url").value;
      const src = fileSrc || url;
      if (!isImageSource(src)) return toast("Укажите HTTP(S)-ссылку или файл PNG, JPEG, GIF, WebP", true);

      const newMap = { id: "map" + Date.now(), name, src, markers: [] };
      state.maps.push(newMap);
      mapState.mapId = newMap.id;
      save();
      $("#modal-info").classList.remove("show");
      renderMaps();
      toast("Карта добавлена");
    };
  };

  $("#btn-upload-map").onclick = () => {
    if (!mapState.mapId) return toast("Сначала выберите карту", true);
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/png,image/jpeg,image/gif,image/webp";
    inp.onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        if (!isImageSource(r.result)) return toast("Неподдерживаемое изображение", true);
        const map = state.maps.find(m => m.id === mapState.mapId);
        if (map) { map.src = r.result; save(); renderMaps(); toast("Карта обновлена"); }
      };
      r.readAsDataURL(f);
    };
    inp.click();
  };

  $("#btn-clear-map").onclick = () => {
    if (!mapState.mapId) return;
    showConfirm("Очистить все маркеры?", () => {
      const map = state.maps.find(m => m.id === mapState.mapId);
      if (map) { unlinkMarkers((map.markers || []).map(m => m.id)); map.markers = []; save(); renderMaps(); toast("Маркеры очищены"); }
    });
  };

  const markerButtons = $$("#marker-tools button");
  markerButtons.forEach(btn => {
    btn.onclick = () => {
      markerButtons.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      mapState.currentType = btn.dataset.type;
      mapState.markerMode = true;
      toast("Выберите место на карте для установки маркера");
    };
  });

  window.delMap = (mid) => {
    showConfirm("Удалить карту и все маркеры?", () => {
      unlinkMarkers((state.maps.find(m => m.id === mid)?.markers || []).map(m => m.id));
      state.maps = state.maps.filter(m => m.id !== mid);
      if (mapState.mapId === mid) mapState.mapId = state.maps[0]?.id || null;
      save(); renderMaps(); toast("Удалена");
    });
  };

  $$(".map-tab").forEach(btn => {
    btn.onclick = () => {
      mapState.mapId = btn.dataset.id;
      renderMaps();
    };
  });
}

/* ============================================================
   КУБИКИ (с историей)
   ============================================================ */
function renderDice() {
  $("#view-dice").innerHTML = `
    <div class="card">
      <h3>${icon("dice")} Кубики</h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">
        ${[4,6,8,10,12,20,100].map(d => `<button class="d${d}" style="flex:1;padding:16px;font-size:18px">d${d}</button>`).join("")}
      </div>
      <div id="dice-res" style="font-size:48px;text-align:center;font-weight:700;color:var(--accent);min-height:70px;margin-bottom:16px"></div>
      <h4 style="margin:0 0 8px;color:var(--muted)">История бросков</h4>
      <div id="dice-history" style="display:flex;flex-wrap:wrap;gap:6px"></div>
    </div>
  `;
  function renderHistory() {
    const hist = state.diceLog || [];
    $("#dice-history").innerHTML = hist.map(h => `<div style="background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:4px 10px;font-size:12px">${h.d} → <b style="color:var(--accent)">${h.res}</b></div>`).join("") || `<div class="empty" style="padding:12px;font-size:12px">Нет бросков</div>`;
  }
  renderHistory();
  $$("#view-dice button").forEach(b => {
    b.onclick = () => {
      const d = parseInt(b.textContent.slice(1));
      const res = Math.floor(Math.random() * d) + 1;
      $("#dice-res").textContent = res;
      if (!state.diceLog) state.diceLog = [];
      state.diceLog.unshift({ d, res });
      if (state.diceLog.length > 30) state.diceLog.pop();
      save();
      renderHistory();
    };
  });
}

/* ============================================================
   ЖУРНАЛ И ЗАМЕТКИ
   ============================================================ */
function renderLog() {
  $("#view-log").innerHTML = `
    <div class="card">
      <h3>${icon("scroll")} Журнал событий</h3>
      <div style="background:var(--panel2);padding:10px;border-radius:8px;margin-bottom:10px;display:flex;gap:6px">
        <input class="input" id="log-input" aria-label="Новое событие" placeholder="Записать событие..." style="flex:1">
        <button class="primary" id="log-add">Добавить</button>
      </div>
      <div style="max-height:500px;overflow-y:auto">
        ${state.log.length ? state.log.map(e => `<div style="padding:8px;border-bottom:1px solid var(--line);font-size:13px"><span style="color:var(--muted);font-size:11px;margin-right:10px">${escapeHTML(e.time)}</span>${escapeHTML(e.text)}</div>`).join("") : '<div class="empty">Пусто</div>'}
      </div>
    </div>
  `;
  $("#log-add").onclick = () => {
    const val = $("#log-input").value.trim();
    if (!val) return;
    state.log.unshift({ time: new Date().toLocaleString("ru-RU", {year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}), text: val });
    save(); renderLog();
  };
}

function renderNotes() {
  $("#view-notes").innerHTML = `
    <div class="card">
      <h3>${icon("note")} Личные заметки</h3>
      <textarea id="notes-area" aria-label="Личные заметки" style="width:100%;height:400px;background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:12px;font-family:inherit;font-size:14px;resize:vertical">${escapeHTML(state.notes || "")}</textarea>
    </div>
  `;
  $("#notes-area").oninput = e => { state.notes = e.target.value; save(); };
}

/* ============================================================
   НАВИГАЦИЯ И ИНИЦИАЛИЗАЦИЯ
   ============================================================ */
function renderAll() {
  syncTheme();
  $$(".view").forEach(v => v.classList.remove("active"));
  const target = $("#view-" + currentView);
  if (target) target.classList.add("active");

  if (currentView === "profile") renderProfile();
  else if (currentView === "tree") renderTree();
  else if (currentView === "cities") renderCities();
  else if (currentView === "armies") renderArmies();
  else if (currentView === "refs") renderRefs();
  else if (currentView === "maps") renderMaps();
  else if (currentView === "dice") renderDice();
  else if (currentView === "log") renderLog();
  else if (currentView === "notes") renderNotes();
}

function selectView(view) {
  currentView = view;
  $$(".tab-btn[data-view]").forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    if (active) { button.setAttribute("aria-current", "page"); $("#view-label").textContent = button.textContent.trim().replace(/^\S+\s*/, ""); }
    else button.removeAttribute("aria-current");
  });
  renderAll();
}
$$(".tab-btn[data-view]").forEach(button => button.onclick = () => selectView(button.dataset.view));

// Обработчик кнопки "Понятно"
$("#info-close").onclick = () => {
  $("#modal-info").classList.remove("show");
};
$("#modal-info").onclick = (e) => {
  if (e.target === $("#modal-info")) {
    $("#modal-info").classList.remove("show");
  }
};

function downloadSave() {
  const data = storageReadError && originalSave ? originalSave : JSON.stringify(state, null, 2);
  const url = URL.createObjectURL(new Blob([data], {type:"application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "civilization-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("JSON-файл подготовлен к скачиванию");
}
$("#btn-export").onclick = downloadSave;
function resetCountryView() {
  mapState = {scale:1, tx:0, ty:0, dragging:false, mapId:null, markerMode:false, currentType:null};
  editingCityId = null;
  editingCityDraft = null;
  $("#view-profile").replaceChildren();
  selectView("profile");
}

function showCountryMenu(flush = true) {
  if (flush && activeCountryId && !save()) return;
  activeCountryId = null;
  $("#country-menu").hidden = false;
  $(".sidebar").hidden = true;
  $(".workspace").hidden = true;
  $(".skip-link").href = "#country-menu";
  $("#menu-export").hidden = !storageReadError;
  $("#saved-countries").innerHTML = countryLibrary.countries.map(({id, state:country}) => `<article class="card saved-country">
    <h2>${iconFor(country.emblem, "flag")} ${escapeHTML(country.name)}</h2>
    <p class="muted small-text">Год ${country.currentYear}</p>
    <p>${escapeHTML(country.description)}</p>
    <button class="primary" data-open-country="${id}">Войти в державу ${icon("arrow")}</button>
  </article>`).join("") || '<p class="muted">Держав пока нет. Импортируйте JSON-файл или создайте новую державу.</p>';
  $$("[data-open-country]").forEach(button => button.onclick = () => openCountry(button.dataset.openCountry));
  $("#country-menu").focus();
}

function openCountry(id) {
  try {
    countryLibrary = readCountryLibrary(localStorage);
    const entry = countryLibrary.countries.find(country => country.id === id);
    if (!entry) throw new Error("Держава не найдена");
    const candidate = validateState(JSON.parse(JSON.stringify(entry.state)));
    if (!save(candidate, false, id)) return;
    activeCountryId = id;
    state = candidate;
    originalSave = null;
    $("#country-menu").hidden = true;
    $(".sidebar").hidden = false;
    $(".workspace").hidden = false;
    $(".skip-link").href = "#main";
    resetCountryView();
    $("#main").focus();
  } catch (error) { toast(error.message, true); }
}

function addCountry(candidate, enter = false) {
  const add = () => {
    if (activeCountryId && !storageReadError && !save()) return;
    const id = globalThis.crypto?.randomUUID?.() || `country-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    if (!save(candidate, true, id)) return;
    originalSave = null;
    $("#country-menu-status").hidden = true;
    showCountryMenu(false);
    if (enter) openCountry(id);
    else toast("Держава добавлена. Выберите её в списке.");
  };
  if (storageReadError) showConfirm("Сначала экспортируйте исходное сохранение. Заменить нечитаемый список держав новым?", add);
  else add();
}

$("#btn-countries").onclick = () => showCountryMenu();
$("#menu-new").onclick = () => addCountry(defaultState(), true);
$("#menu-export").onclick = downloadSave;
function replaceProgress(candidate) {
  showConfirm("Заменить текущую державу на «" + candidate.name + "»? Перед заменой скачайте текущую игру через «Экспорт».", () => {
    if (!save(candidate, true)) return;
    state = candidate;
    originalSave = null;
    resetCountryView();
    toast("Держава загружена");
  });
}
const countryFile = $("#country-file");
$("#btn-import").onclick = $("#menu-import").onclick = () => {
  countryFile.value = "";
  countryFile.click();
};
countryFile.onchange = async () => {
  const file = countryFile.files[0];
  if (!file) return;
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error("Файл больше 20 МБ. Уменьшите изображения карт.");
    addCountry(validateState(JSON.parse(await file.text())));
  } catch (error) {
    $("#country-menu-status").textContent = error.message;
    $("#country-menu-status").hidden = false;
    toast(error.message, true);
  }
};
$("#btn-reset").onclick = () => replaceProgress(defaultState());

$("#theme-select").innerHTML = '<option value="auto">Авто · эпоха державы</option>' + RULES.eras.map(era => '<option value="' + era.id + '">' + era.name + '</option>').join('');
$("#theme-select").onchange = event => { state.theme = event.target.value; save(); syncTheme(); };
if (storageReadError) {
  $("#storage-warning").hidden = false;
  $("#storage-warning").textContent = "Прежние сохранения не прочитаны: " + storageReadError + ". Они оставлены без изменений. «Экспорт исходного сохранения» скачает исходный файл. Замена нечитаемого списка требует подтверждения.";
}
showCountryMenu(false);

async function loadCountry() {
  const filename = new URLSearchParams(location.search).get("country");
  if (!filename) return;
  try {
    if (!/^[a-z0-9-]+\.json$/.test(filename)) throw new Error("Некорректное имя файла страны");
    addCountry(validateState(await readJSON("countries/" + filename)));
  } catch (error) { toast(error.message, true); }
  history.replaceState(null, "", location.pathname);
}
loadCountry();
