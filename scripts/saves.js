"use strict";

const LS_KEY = "dnd_player_hub_final_economy_v8";
const COUNTRY_LIBRARY_KEY = "dndciv-country-library-v1";

function validateCountryLibrary(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.countries)) throw new Error("Некорректный список держав");
  const ids = new Set();
  const countries = input.countries.map(entry => {
    if (!entry || typeof entry.id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(entry.id) || ids.has(entry.id)) throw new Error("Некорректный ID державы");
    ids.add(entry.id);
    return {id:entry.id, state:validateState(entry.state)};
  });
  return {version:1, countries};
}

function readCountryLibrary(storage) {
  const saved = storage.getItem(COUNTRY_LIBRARY_KEY);
  if (saved !== null) return validateCountryLibrary(JSON.parse(saved));
  const legacy = storage.getItem(LS_KEY);
  return {version:1, countries:legacy === null ? [] : [{id:"legacy", state:validateState(JSON.parse(legacy))}]};
}

function writeCountrySave(storage, id, candidate, recover = false) {
  // Read the latest library so saving one country preserves other tabs' countries.
  const library = recover ? {version:1, countries:[]} : readCountryLibrary(storage);
  const entry = {id, state:validateState(candidate)};
  const index = library.countries.findIndex(country => country.id === id);
  if (index < 0) library.countries.push(entry);
  else library.countries[index] = entry;
  const serialized = JSON.stringify(validateCountryLibrary(library));
  storage.setItem(COUNTRY_LIBRARY_KEY, serialized);
  return validateCountryLibrary(JSON.parse(serialized));
}
