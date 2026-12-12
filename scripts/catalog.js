"use strict";

const picker = document.getElementById("epoch-picker");
picker.innerHTML = RULES.eras.map((era, index) => `<button class="epoch-option ${index === 0 ? 'active' : ''}" data-epoch="${era.id}" data-era="${era.id}" aria-pressed="${index === 0}"><span class="epoch-number">0${index + 1}</span><span class="epoch-icon" aria-hidden="true">${iconFor(era.icon, "brand")}</span><span>${era.name}</span></button>`).join("");
for (const button of picker.querySelectorAll("button")) button.onclick = () => {
  applyAppearance(button.dataset.epoch);
  document.getElementById("theme-select").value = button.dataset.epoch;
  for (const option of picker.querySelectorAll("button")) {
    const active = option === button;
    option.classList.toggle("active", active);
    option.setAttribute("aria-pressed", String(active));
  }
  document.getElementById("epoch-description").textContent = RULES.eras.find(era => era.id === button.dataset.epoch).motif;
};
document.getElementById("epoch-description").textContent = RULES.eras[0].motif;

async function renderCountries() {
  const grid = document.getElementById("country-grid");
  if (!grid) return;
  try {
    const filenames = await readJSON("countries/index.json");
    if (!Array.isArray(filenames) || filenames.some(name => typeof name !== "string" || !/^[a-z0-9-]+\.json$/.test(name))) throw new Error("Некорректный каталог стран");
    const countries = await Promise.all(filenames.map(async filename => {
      const country = validateState(await readJSON("countries/" + filename));
      const era = RULES.eras.find(e => e.id === country.startingEra);
      if (!era) throw new Error("Неизвестная стартовая эпоха");
      return {filename, country, era};
    }));
    grid.innerHTML = countries.map(({filename, country, era}, index) => `<article class="country-card" data-era="${era.id}">
      <div class="country-art"><span class="country-index">ДЕРЖАВА / 0${index + 1}</span><div class="country-emblem" aria-hidden="true">${iconFor(country.emblem, "flag")}</div><span class="country-art-label">${escapeHTML(era.name)}</span></div>
      <div class="country-copy"><span class="eyebrow">${escapeHTML(country.tagline || era.motif)}</span><h3>${escapeHTML(country.name)}</h3><p>${escapeHTML(country.description)}</p>
      <div class="country-facts"><span>${country.cities.length} города</span><span>Год ${country.currentYear}</span><span>${country.gold} золота</span></div>
      <div class="country-actions"><a class="button primary" href="${new URL('Хаб игрока.html', APP_ROOT).href}?country=${filename}">Поднять знамя <span aria-hidden="true">${icon("arrow")}</span></a><a class="json-download" href="${new URL('countries/' + filename, APP_ROOT).href}" download aria-label="Скачать JSON: ${escapeHTML(country.name)}">JSON ${icon("export")}</a></div></div>
    </article>`).join("");
  } catch (error) {
    grid.replaceChildren();
    const message = document.createElement("p");
    message.className = "load-error";
    message.setAttribute("role", "alert");
    message.textContent = "Каталог недоступен: " + error.message + ". Проверьте JSON-файлы и запустите локальный HTTP-сервер.";
    grid.append(message);
  }
}
renderCountries();
