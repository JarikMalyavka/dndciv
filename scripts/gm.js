"use strict";
let currentTab = "tech";
const search = document.getElementById("search-input");

function render() {
  const data = currentTab === "tech" ? TECH_DATA : CIVIC_DATA;
  const view = document.getElementById("view-" + currentTab);
  view.innerHTML = data.map((era, index) => {
    const motif = RULES.eras.find(e => e.id === era.id);
    const count = era.branches.reduce((sum, branch) => sum + branch.techs.length, 0);
    return `<details class="era" data-era="${era.id}" ${index === 0 ? "open" : ""}>
      <summary class="era-head"><span class="toggle-icon" aria-hidden="true">›</span><span class="era-glyph" aria-hidden="true">${iconFor(motif.icon, "brand")}</span><h2>${era.name}<small class="era-motif">${motif.motif}</small><span class="era-ornament" aria-hidden="true"></span></h2><span class="era-count">${count} блоков</span></summary>
      <div class="era-body">${era.branches.map(branch => `<section class="branch"><div class="branch-head"><h3>${branch.name}</h3></div>${branch.techs.map(item => {
        const names = (item.req || []).map(req => {
          const full = resolveReq(req, era.id, currentTab);
          return (ALL_TECH[full] || ALL_CIVIC[full])?.name || req;
        });
        return `<article class="card"><div class="card-head"><h4>${item.name}</h4><div class="card-meta"><span class="badge">${currentTab === "tech" ? item.sci + " науки" : item.cult + " культуры"}</span><span class="badge">${item.d} дней</span></div></div>
          <div class="card-body"><div class="row"><span class="label">Требует</span><div class="content">${names.length ? names.map(name => `<span class="req">${name}</span>`).join("") : "Нет, доступно с начала эпохи"}</div></div>
          <div class="row"><span class="label">Что даёт</span><div class="content">${item.gives}</div></div>
          <div class="row"><span class="label">Механика в D&D</span><div class="content">${item.dnd}</div></div>
          <div class="row play"><span class="label">Как отыграть</span><blockquote class="content play-quote">${item.play}</blockquote></div></div></article>`;
      }).join("")}</section>`).join("")}</div></details>`;
  }).join("");
  filter();
}
function switchTab(tab) {
  currentTab = tab;
  for (const name of ["tech", "civic"]) {
    const active = name === tab;
    document.getElementById("tab-" + name).classList.toggle("active", active);
    document.getElementById("tab-" + name).setAttribute("aria-pressed", String(active));
    document.getElementById("view-" + name).classList.toggle("active", active);
  }
  render();
}
function filter() {
  const query = search.value.toLocaleLowerCase("ru").trim();
  const view = document.getElementById("view-" + currentTab);
  let count = 0;
  for (const card of view.querySelectorAll(".card")) {
    const visible = !query || card.textContent.toLocaleLowerCase("ru").includes(query);
    card.hidden = !visible;
    if (visible) count++;
  }
  for (const branch of view.querySelectorAll(".branch")) branch.hidden = !branch.querySelector(".card:not([hidden])");
  for (const era of view.querySelectorAll(".era")) {
    era.hidden = !era.querySelector(".branch:not([hidden])");
    if (query && !era.hidden) era.open = true;
  }
  document.getElementById("search-status").textContent = query ? (count ? `Найдено блоков: ${count}` : "Ничего не найдено. Попробуйте другой запрос или другую вкладку.") : `В справочнике: ${count} блоков. Выберите эпоху, чтобы раскрыть знания.`;
}
document.getElementById("tab-tech").onclick = () => switchTab("tech");
document.getElementById("tab-civic").onclick = () => switchTab("civic");
document.getElementById("btn-expand-all").onclick = () => document.querySelectorAll(".view.active .era").forEach(era => era.open = true);
document.getElementById("btn-collapse-all").onclick = () => document.querySelectorAll(".view.active .era").forEach(era => era.open = false);
search.addEventListener("input", filter);
render();
