"use strict";

function syncTheme() {
  applyAppearance(state.theme === "auto" ? currentEraId() : state.theme);
  document.querySelector("#theme-select").value = state.theme;
}

function renderProfile() {
  const collapsed = new Set([...$$("#view-profile details[id]:not([open])")].map(widget => widget.id));
  syncTheme();
  const era = RULES.eras.find(e => e.id === currentEraId());
  const yields = getTotalEmpireYields();
  const income = getEmpireResources();
  const techCount = Object.values(state.techs).filter(Boolean).length;
  const civicCount = Object.values(state.civics).filter(Boolean).length;
  const totalTechs = Object.keys(ALL_TECH).length;
  const totalCivics = Object.keys(ALL_CIVIC).length;
  const metrics = [["gold","baseGoldIncome","Золото","coin"], ["sci","baseSciIncome","Наука","science"], ["cult","baseCultIncome","Культура","culture"], ["prod","baseProdIncome","Производство","production"]];
  const stored = Object.entries(RESOURCE_TYPES).filter(([key]) => state.resources[key] > 0);
  const stock = (key, title, icon, value) => `<div><dt><span aria-hidden="true">${iconFor(icon)}</span> ${title}</dt><dd data-stock-stat="${key}">${value.toLocaleString('ru-RU')}</dd></div>`;
  const stepper = (key, value, group, label, min = 0, id = "") => `<div class="number-stepper"><button type="button" data-adjust="${key}" data-group="${group}" data-delta="-1" aria-label="${label}: уменьшить" ${value === min ? 'disabled' : ''}>−</button><input ${id ? `id="${id}"` : ''} type="number" min="${min}" step="1" value="${value}" data-number="${key}" data-group="${group}" aria-label="${label}"><button type="button" data-adjust="${key}" data-group="${group}" data-delta="1" aria-label="${label}: увеличить">+</button></div>`;
  const metric = (key, base, title, icon) => `<details class="res-card profile-widget" id="${key}-widget" open><summary class="lbl"><span>${title}</span><span class="icon" aria-hidden="true">${iconFor(icon)}</span></summary>${stepper(key, state[key], 'balance', title + ': накоплено')}<div class="income"><span>Базовый доход / год</span>${stepper(base, state[base], 'base', title + ': базовый доход')}<strong>Итого: +${yields[key]} / год</strong></div></details>`;
  $("#view-profile").innerHTML = `
    <section class="empire-hero" aria-label="Ваша цивилизация">
      <div><span class="eyebrow">ЛЕТОПИСЬ ВАШЕЙ ЦИВИЛИЗАЦИИ</span>
        <label for="profile-name" class="sr-only">Название державы</label><textarea class="empire-name" id="profile-name" rows="2" maxlength="120">${escapeHTML(state.name)}</textarea>
        <p class="empire-description">${escapeHTML(state.description || "От первого костра до далёких звёзд. Каждое решение оставляет след в истории.")}</p>
      </div><div class="empire-seal" aria-hidden="true">${iconFor(state.emblem)}</div>
    </section>
    <details class="card stock-summary profile-widget" id="stock-summary" open>
      <summary><h2>Склад</h2></summary>
      <p class="muted small-text">Материальные ресурсы с ненулевым запасом. Меняйте их и ручной прирост в таблице ниже.</p>
      ${stored.length ? `<dl class="stock-grid">${stored.map(([key, r]) => stock(key, r.name, r.icon, state.resources[key])).join('')}</dl>` : '<p class="muted small-text">Материальных ресурсов на складе пока нет.</p>'}
    </details>
    <details class="card stock-summary profile-widget" id="treasury-summary" open>
      <summary><h2>Казна и развитие</h2></summary>
      <p class="muted small-text">Текущие накопления. Их и годовой доход можно изменить в блоке ниже.</p>
      <dl class="stock-grid">${metrics.map(([key, base, title, icon]) => stock(key, title, icon, state[key])).join('')}</dl>
    </details>
    <details class="age-control card profile-widget" id="age-widget" open><summary><h2>Текущая эпоха</h2></summary><div class="age-content"><div><h3>${iconFor(era.icon)} ${era.name}</h3><p class="muted small-text">${era.motif}</p></div><label for="current-era">Изменить эпоху<select id="current-era"><option value="auto">Авто · по исследованиям</option>${RULES.eras.map(e => `<option value="${e.id}" ${state.era === e.id ? 'selected' : ''}>${e.name}</option>`).join('')}</select></label><p class="muted small-text">Ручной выбор не сбрасывает знания и не отменяет требования исследований.</p></div></details>
    <details class="card profile-widget" id="year-widget" open><summary><h2>Ход времени · год ${state.currentYear}</h2></summary><div class="time-control"><span class="year-note">Новая глава истории.<br>Доход начисляется только при завершении года.</span><label class="year-editor" for="current-year">Установить год${stepper("currentYear", state.currentYear, "year", "Текущий год", 1, "current-year")}</label><button class="primary" id="btn-next-year">Завершить год ${icon("arrow")}</button></div></details>
    <details class="profile-widget" id="treasury-widget" open><summary class="section-heading"><h2 id="treasury-title">Казна и развитие</h2><span class="eyebrow">ЗАПАС / ДОХОД В ГОД</span></summary>
      <div class="res-grid">${metrics.map(values => metric(...values)).join('')}</div>
    </details>
    <div class="profile-grid">
      <details class="card profile-widget" id="realm-widget" open><summary><h3>Пульс державы</h3></summary>
        <dl class="realm-facts"><div><dd>${state.cities.length}</dd><dt>Городов</dt></div><div><dd>${yields.pop.toLocaleString('ru-RU')}</dd><dt>Жителей</dt></div><div><dd>${state.armies.length}</dd><dt>Армий</dt></div></dl>
        <div class="progress-row"><label for="science-progress">Научные открытия</label><span>${techCount} / ${totalTechs}</span></div><progress id="science-progress" value="${techCount}" max="${totalTechs}">${techCount} из ${totalTechs}</progress>
        <div class="progress-row"><label for="culture-progress">Культурные институты</label><span>${civicCount} / ${totalCivics}</span></div><progress id="culture-progress" value="${civicCount}" max="${totalCivics}">${civicCount} из ${totalCivics}</progress>
        <div class="quick-actions"><button class="small" data-go="tree">Исследовать знания ${icon("external")}</button><button class="small" data-go="cities">Управлять городами ${icon("external")}</button></div>
      </details>
      <details class="card profile-widget" id="advice-widget" open><summary><h3>Совет правителю</h3></summary><p class="muted small-text">${state.cities.length ? "Развивайте районы и объединяйте постройки: сочетания зданий приносят дополнительные бонусы." : "Добавьте первый город и задайте его население: для района всегда доступно минимум одно место; далее лимит растёт на каждые 500 000 жителей."}</p><p class="small-text">${escapeHTML(era.motif)}</p><button class="small" data-go="${state.cities.length ? 'refs' : 'cities'}">${state.cities.length ? 'Открыть справочники' : 'Основать поселение'} ${icon("arrow")}</button></details>
    </div>
    <details class="card warehouse profile-widget" id="warehouse-widget" open><summary class="section-heading"><h2 id="warehouse-title">Государственный склад</h2><span class="muted small-text">${Object.keys(RESOURCE_TYPES).length} видов ресурсов</span></summary>
      <p class="muted small-text">Меняйте запас и ручной прирост любого ресурса. Итоговый доход = ручной прирост + месторождения городов. Запасы начисляются при завершении года.</p>
      <div class="table-wrap"><table><caption class="sr-only">Запасы ресурсов и прирост в год</caption><thead><tr><th scope="col">Ресурс</th><th scope="col">Категория</th><th scope="col">На складе</th><th scope="col">Ручной прирост / год</th><th scope="col" class="numeric">Итого / год</th></tr></thead><tbody>${Object.entries(RESOURCE_TYPES).map(([key,r]) => `<tr><th scope="row" class="resource-name">${iconFor(r.icon)} ${r.name}</th><td class="muted">${r.cat}</td><td>${stepper(key, state.resources[key] || 0, 'stock', r.name + ': на складе')}</td><td>${stepper(key, state.resourceIncome[key] || 0, 'income', r.name + ': ручной прирост')}</td><td class="numeric">+${income[key] || 0}</td></tr>`).join('')}</tbody></table></div>
    </details>`;
  $$("#view-profile details[id]").forEach(widget => { if (collapsed.has(widget.id)) widget.open = false; });

  $("#profile-name").onchange = event => { state.name = event.target.value.trim() || "Новая цивилизация"; if (save()) toast("Название сохранено"); };
  $("#current-era").onchange = event => { state.era = event.target.value; save(); renderProfile(); };
  function updateNumber(key, value, group) {
    try {
      if (group === "year") setCurrentYear(value);
      else setEconomyValue(key, value, group);
      if (save()) toast("Сохранено");
    }
    catch (error) { toast(error.message, true); }
    renderProfile();
  }
  $$("#view-profile [data-number]").forEach(input => input.onchange = () => updateNumber(input.dataset.number, input.value.trim() ? Number(input.value) : NaN, input.dataset.group));
  $$("#view-profile [data-adjust]").forEach(button => button.onclick = () => {
    const input = button.parentElement.querySelector('input');
    updateNumber(button.dataset.adjust, Math.max(Number(input.min), Number(input.value) + Number(button.dataset.delta)), button.dataset.group);
  });
  $$("[data-go]").forEach(button => button.onclick = () => selectView(button.dataset.go));
  $("#btn-next-year").onclick = () => {
    try {
      const yields = advanceYear();
      const saved = save();
      renderProfile();
      if (saved) toast(`Год ${state.currentYear}: +${yields.gold} золота, +${yields.sci} науки, +${yields.cult} культуры. Добыча на складе.`);
    } catch (error) { toast(error.message, true); }
  };
}
