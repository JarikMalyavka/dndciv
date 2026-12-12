"use strict";

const APP_ROOT = new URL("../", document.currentScript.src);

async function readJSON(path) {
  const response = await fetch(new URL(path, APP_ROOT));
  if (!response.ok) throw new Error(`Не удалось загрузить ${path} (${response.status})`);
  return response.json();
}

async function boot() {
  const rules = await readJSON("data/rules.json");
  Object.assign(globalThis, {
    RULES: rules, TECH_DATA: rules.tech, CIVIC_DATA: rules.civic, UNIT_TYPES: rules.units,
    DISTRICT_TYPES: rules.districts, RESOURCE_TYPES: rules.resources, CITY_TYPES: rules.cityTypes,
    ALL_TECH: {}, ALL_CIVIC: {}
  });
  for (const [type, data, lookup] of [["tech", TECH_DATA, ALL_TECH], ["civic", CIVIC_DATA, ALL_CIVIC]]) {
    for (const era of data) for (const branch of era.branches) for (const item of branch.techs) {
      Object.assign(item, {_era:era.id, _branch:branch.key, _type:type, _full:`${type}:${era.id}-${item.id}`});
      lookup[item._full] = item;
    }
  }
  initAppearance();
  const script = document.createElement("script");
  script.src = new URL(`scripts/${document.body.dataset.page}.js`, APP_ROOT);
  script.onerror = () => showBootError(new Error("Не удалось загрузить скрипт страницы. Обновите страницу."));
  document.body.append(script);
}
function showBootError(error) {
  const box = document.createElement("div");
  box.className = "load-error";
  box.setAttribute("role", "alert");
  box.textContent = `${error.message}. Запустите проект через локальный HTTP-сервер: python3 -m http.server 8000. Откройте http://localhost:8000. Сохранения не изменены.`;
  document.querySelector("#country-menu:not([hidden]), main").prepend(box);
}

// Native dialogs in the original app are kept, with shared keyboard/focus behavior.
let lastFocus;
const dialogObserver = new MutationObserver(records => {
  for (const {target, oldValue} of records) {
    if (target.classList.contains("show") && !oldValue?.split(" ").includes("show")) {
      lastFocus = document.activeElement;
      target.querySelector("input, select, textarea, button, [tabindex='0']")?.focus();
    } else if (!target.classList.contains("show") && oldValue?.split(" ").includes("show")) {
      if (!document.querySelector(".modal-bg.show")) lastFocus?.focus();
    }
  }
});
for (const dialog of document.querySelectorAll(".modal-bg")) {
  dialogObserver.observe(dialog, {attributes:true, attributeFilter:["class"], attributeOldValue:true});
}
document.addEventListener("keydown", event => {
  const dialogs = [...document.querySelectorAll(".modal-bg.show")];
  const dialog = dialogs.find(d => d.id === "modal-confirm") || dialogs.at(-1);
  if (!dialog) return;
  if (event.key === "Escape") {
    (dialog.querySelector("#confirm-no, #city-modal-cancel, #info-close"))?.click();
    return;
  }
  if (event.key === "Tab") {
    const focusable = [...dialog.querySelectorAll("button, input, select, textarea, [tabindex='0']")].filter(el => !el.disabled && el.getClientRects().length);
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
});
boot().catch(showBootError);
