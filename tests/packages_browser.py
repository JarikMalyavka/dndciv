"""Run the generated editions after moving each into its own temporary folder.
Requires the same installed Selenium/Chromium as browser.py.
"""
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait

ROOT = Path(__file__).resolve().parents[1]
options = Options()
options.binary_location = "/usr/bin/chromium"
options.add_argument("--headless=new")
options.add_argument("--window-size=1440,1000")
options.set_capability("goog:loggingPrefs", {"browser": "ALL"})
driver = webdriver.Chrome(service=Service("/usr/bin/chromedriver"), options=options)
wait = WebDriverWait(driver, 15)


def page_ready(role, selector):
    if role == "player":
        wait.until(lambda _: driver.execute_script('return typeof countryLibrary !== "undefined"'))
        buttons = driver.find_elements(By.CSS_SELECTOR, "[data-open-country]")
        (buttons[0] if buttons else driver.find_element(By.ID, "menu-new")).click()
    wait.until(lambda _: driver.find_elements(By.CSS_SELECTOR, selector))


def ready(process, url):
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise AssertionError(process.communicate()[0])
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except (OSError, urllib.error.URLError):
            time.sleep(0.1)
    raise AssertionError("launcher did not serve the page")


try:
    for role, port in [("player", 8765), ("gm", 8766)]:
        with tempfile.TemporaryDirectory(prefix="dndciv-" + role + "-") as temp:
            folder = Path(temp) / role
            shutil.copytree(ROOT / role, folder)
            assert (folder / "start.bat").is_file()
            process = subprocess.Popen([sys.executable, "-I", str(folder / "launcher.py"), "--no-browser"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            url = f"http://127.0.0.1:{port}/"
            selector = "#profile-name" if role == "player" else "#view-tech .card"
            try:
                ready(process, url)
                driver.get(url)
                page_ready(role, selector)
                assert not driver.execute_script(r'return [...document.querySelectorAll("a[href]")].some(a => /countries\/|Хаб игрока|Справочник ГМа/.test(a.getAttribute("href")))')
                if role == "player":
                    driver.find_element(By.CSS_SELECTOR, '[data-adjust="gold"][data-group="balance"][data-delta="1"]').click()
                    assert driver.execute_script("return state.gold") == 101
                    driver.find_element(By.CSS_SELECTOR, '[data-view="maps"]').click()
                    wait.until(lambda _: driver.execute_script('return document.querySelector("#map-img")?.naturalWidth > 0'))
                else:
                    assert len(driver.find_elements(By.CSS_SELECTOR, "#view-tech .card")) == 150
                    driver.find_element(By.ID, "tab-civic").click()
                    assert len(driver.find_elements(By.CSS_SELECTOR, "#view-civic .card")) == 85
                driver.save_screenshot(f"/tmp/dndciv-package-{role}.png")
                first = driver.current_window_handle
                driver.switch_to.new_window("tab")
                driver.get(url)
                page_ready(role, selector)
                driver.switch_to.window(first)
                driver.close()
                driver.switch_to.window(driver.window_handles[0])
                time.sleep(6)  # longer than final-tab grace; remaining tab must keep server alive
                assert process.poll() is None, "closing one of two tabs stopped the server"
                driver.refresh()
                page_ready(role, selector)
                if role == "player":
                    assert driver.execute_script("return state.gold") == 101
                errors = [entry for entry in driver.get_log("browser") if entry["level"] == "SEVERE"]
                assert not errors, errors
                driver.get("about:blank")
                output, _ = process.communicate(timeout=12)
                assert process.returncode == 0, output
                assert "Local server stopped." in output, output
                print(f"PASS: moved {role} package, content, interaction, refresh, multi-tab, final-tab shutdown, clean console")
            finally:
                if process.poll() is None:
                    process.terminate()
                    process.communicate(timeout=5)
finally:
    driver.quit()
