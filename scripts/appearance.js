"use strict";

function applyAppearance(era) {
  document.documentElement.dataset.era = era;
}

function initAppearance() {
  let mode = "light";
  try { mode = localStorage.getItem("dndciv-color-mode") === "dark" ? "dark" : "light"; } catch {}
  document.documentElement.dataset.mode = mode;
  const host = document.querySelector(".workspace-bar, .site-header");
  if (!host) return;
  const controls = document.createElement("div");
  controls.className = "appearance-controls";
  const existingTheme = document.querySelector("#theme-select");
  if (existingTheme) {
    controls.append(existingTheme.closest("label"));
  } else {
    controls.innerHTML = `<label class="theme-control">Эпоха <select id="theme-select" aria-label="Оформление эпохи">${RULES.eras.map(e => `<option value="${e.id}">${e.name}</option>`).join("")}</select></label>`;
    controls.querySelector("select").onchange = event => {
      applyAppearance(event.target.value);
      document.querySelector(`[data-epoch="${event.target.value}"]`)?.click();
    };
  }
  controls.insertAdjacentHTML("beforeend", `<label class="theme-control"><span aria-hidden="true">${icon("settings")}</span> Тема <select id="color-mode" aria-label="Светлая или тёмная тема"><option value="light">Светлая</option><option value="dark">Тёмная</option></select></label>`);
  host.append(controls);
  const select = document.querySelector("#color-mode");
  select.value = mode;
  select.onchange = () => {
    document.documentElement.dataset.mode = select.value;
    try { localStorage.setItem("dndciv-color-mode", select.value); } catch {}
  };
}
