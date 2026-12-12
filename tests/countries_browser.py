"""Country menu, real JSON imports, switching, migration, journal dates and recovery.
Run with a local server: python3 -I tests/countries_browser.py [URL].
"""
import json
import re
import sys
import tempfile
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait

url = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8123/") + "Хаб игрока.html"
options = Options()
options.binary_location = "/usr/bin/chromium"
options.add_argument("--headless=new")
options.add_argument("--window-size=1440,1100")
options.set_capability("goog:loggingPrefs", {"browser": "ALL"})
d = webdriver.Chrome(service=Service("/usr/bin/chromedriver"), options=options)
w = WebDriverWait(d, 15)
count = 0

def js(source, *args):
    return d.execute_script(source, *args)

def check(value, label):
    global count
    assert value, label
    count += 1
    print("PASS:", label)

def click(selector):
    element = d.find_element(By.CSS_SELECTOR, selector)
    js('arguments[0].scrollIntoView({block:"center"})', element)
    element.click()

def menu():
    w.until(lambda _: js('return typeof countryLibrary !== "undefined" && !document.querySelector("#country-menu").hidden'))

def change(selector, value):
    js('const e=document.querySelector(arguments[0]);e.value=arguments[1];e.dispatchEvent(new Event("change",{bubbles:true}))', selector, str(value))

try:
    d.get(url)
    menu()
    check(not d.find_element(By.CSS_SELECTOR, ".workspace").is_displayed(), "menu appears before the hub")
    check(not d.find_elements(By.CSS_SELECTOR, "[data-open-country]"), "fresh menu starts empty")
    legacy = js('return JSON.stringify({...defaultState(), name:"Legacy", gold:321, log:[{time:"12:34",text:"Old event"}]})')
    js('localStorage.setItem(LS_KEY, arguments[0])', legacy)
    d.refresh()
    menu()
    check(len(d.find_elements(By.CSS_SELECTOR, "[data-open-country]")) == 1, "existing save appears automatically")
    check(js('return localStorage.getItem(COUNTRY_LIBRARY_KEY)') is None, "opening menu does not overwrite storage")
    click('[data-open-country="legacy"]')
    change('[data-number="gold"][data-group="balance"]', 444)
    click('[data-view="log"]')
    check("12:34" in d.find_element(By.ID, "view-log").text, "old journal time remains unchanged")
    d.find_element(By.ID, "log-input").send_keys("Dated event")
    click("#log-add")
    stamp = js('return state.log[0].time')
    check(bool(re.fullmatch(r"\d{2}\.\d{2}\.\d{4},?\s+\d{2}:\d{2}", stamp)), "date precedes journal time: " + stamp)
    check(stamp in d.find_element(By.ID, "view-log").text, "journal renders the date")
    click("#btn-countries")
    menu()
    with tempfile.TemporaryDirectory(prefix="dndciv-imports-") as temp:
        base = json.loads(legacy)
        for number, gold in [(1, 21), (2, 82)]:
            candidate = dict(base, name="Imported <country>", gold=gold, notes=f"Notes {number}", log=[])
            file = Path(temp) / f"country-{number}.json"
            file.write_text(json.dumps(candidate), encoding="utf-8")
            d.find_element(By.ID, "country-file").send_keys(str(file))
            w.until(lambda _: len(d.find_elements(By.CSS_SELECTOR, "[data-open-country]")) == number + 1)
        check(len(d.find_elements(By.CSS_SELECTOR, "[data-open-country]")) == 3, "same-name imports are separate countries")
        check(not d.find_elements(By.CSS_SELECTOR, "#saved-countries country"), "imported names are escaped")
        ids = js('return countryLibrary.countries.map(c=>c.id)')
        click(f'[data-open-country="{ids[1]}"]')
        check(js('return state.gold === 21 && state.notes === "Notes 1"'), "first imported country opens its own progress")
        change('[data-number="gold"][data-group="balance"]', 99)
        click("#btn-countries")
        click(f'[data-open-country="{ids[2]}"]')
        check(js('return state.gold === 82 && state.notes === "Notes 2"'), "second country is unchanged by first country's edits")
        click("#btn-countries")
        before_bad_import = js('return localStorage.getItem(COUNTRY_LIBRARY_KEY)')
        invalid = Path(temp) / "invalid.json"
        invalid.write_text('{"name":"Bad","gold":-1}', encoding="utf-8")
        d.find_element(By.ID, "country-file").send_keys(str(invalid))
        w.until(lambda _: d.find_element(By.ID, "country-menu-status").is_displayed())
        check(js('return localStorage.getItem(COUNTRY_LIBRARY_KEY)') == before_bad_import, "invalid imports preserve every country")
    d.refresh()
    menu()
    check(len(d.find_elements(By.CSS_SELECTOR, "[data-open-country]")) == 3, "all imported countries survive reload")
    for width in [390, 760, 1440]:
        d.set_window_size(width, 1000)
        check(js('return document.documentElement.scrollWidth <= innerWidth'), f"menu fits {width}px")
    d.save_screenshot("/tmp/dndciv-countries-menu.png")
    click(f'[data-open-country="{ids[1]}"]')
    check(js('return state.gold') == 99, "edited imported country survives reload")
    click("#btn-countries")
    click('[data-open-country="legacy"]')
    check(js('return state.gold === 444 && state.log[0].text === "Dated event"'), "legacy country retains its own progress and journal")
    check(js('return localStorage.getItem(LS_KEY)') == legacy, "original legacy save remains untouched")
    before_failure = js('return localStorage.getItem(COUNTRY_LIBRARY_KEY)')
    js('Storage.prototype.setItem = function(){throw new Error("QuotaExceededError")};state.gold=445')
    click("#btn-countries")
    check(not d.find_element(By.CSS_SELECTOR, ".workspace").get_attribute("hidden"), "failed save blocks leaving the current country")
    check(js('return localStorage.getItem(COUNTRY_LIBRARY_KEY)') == before_failure, "failed save preserves the entire library")
    d.refresh()
    menu()
    js('localStorage.setItem(COUNTRY_LIBRARY_KEY, "broken-library")')
    d.refresh()
    menu()
    check(d.find_element(By.ID, "menu-export").is_displayed(), "unreadable library offers raw export")
    check(js('return localStorage.getItem(COUNTRY_LIBRARY_KEY)') == "broken-library", "unreadable library is not overwritten")
    click("#menu-new")
    w.until(lambda _: d.find_element(By.ID, "modal-confirm").is_displayed())
    click("#confirm-no")
    check(js('return localStorage.getItem(COUNTRY_LIBRARY_KEY)') == "broken-library", "cancel recovery keeps raw data intact")
    js('localStorage.setItem(COUNTRY_LIBRARY_KEY, arguments[0])', before_failure)
    d.get(url + '?country=river-union.json')
    menu()
    w.until(lambda _: len(d.find_elements(By.CSS_SELECTOR, '[data-open-country]')) == 4)
    check(len(d.find_elements(By.CSS_SELECTOR, '[data-open-country]')) == 4, "catalog loading adds a country without replacing imports")
    template_id = js('return countryLibrary.countries[3].id')
    click(f'[data-open-country="{template_id}"]')
    click('#btn-reset')
    click('#confirm-yes')
    check(js('return state.name === "Новая цивилизация" && readCountryLibrary(localStorage).countries[0].state.gold === 444'), "reset affects only the open country")
    errors = [entry for entry in d.get_log("browser") if entry["level"] == "SEVERE"]
    check(not errors, "clean browser console: " + str(errors))
    print("TOTAL CHECKS:", count)
finally:
    d.quit()
