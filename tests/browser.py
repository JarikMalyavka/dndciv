"""UI smoke: start a local HTTP server, then python3 -I tests/browser.py [URL]. Uses installed Selenium/Chromium."""
import sys
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.keys import Keys

url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8123/'
o=Options()
o.binary_location='/usr/bin/chromium'
o.add_argument('--headless=new')
o.add_argument('--window-size=1440,1100')
o.set_capability('goog:loggingPrefs',{'browser':'ALL'})
d=webdriver.Chrome(service=Service('/usr/bin/chromedriver'),options=o)
w=WebDriverWait(d,15)
count=0
def js(s,*a): return d.execute_script(s,*a)
def check(ok,label):
 global count
 assert ok,label
 count+=1
 print('PASS:',label)
def click(s):
 e=d.find_element(By.CSS_SELECTOR,s)
 js('arguments[0].scrollIntoView({block:"center"})',e)
 e.click()
def change(s,v,event='change'): js('const e=document.querySelector(arguments[0]);e.value=arguments[1];e.dispatchEvent(new Event(arguments[2],{bubbles:true}))',s,str(v),event)
def enter_country():
 w.until(lambda _:js('return typeof countryLibrary!=="undefined"'))
 buttons=d.find_elements(By.CSS_SELECTOR,'[data-open-country]')
 if buttons: click('[data-open-country]')
 else: click('#menu-new')
 w.until(lambda _:d.find_elements(By.ID,'profile-name'))
def load(p,s):
 d.get(url+p)
 if s=='#profile-name': enter_country()
 w.until(lambda _:d.find_elements(By.CSS_SELECTOR,s))
def nav(v): click('[data-view="'+v+'"]')
def fits(): return js('return document.documentElement.scrollWidth<=innerWidth')
def no_emoji(label):
 matches=js(r'return document.body.innerText.match(/\p{Extended_Pictographic}/gu) || []')
 check(not matches,label+' uses custom icons, not emoji: '+str(matches))
eras=['ancient','classical','medieval','renaissance','industrial','modern','atomic','information']
try:
 load('','#epoch-picker button')
 check(not d.find_elements(By.ID,'country-grid'),'starter section removed')
 for era in eras:
  click('[data-epoch="'+era+'"]')
  for mode in ['light','dark']:
   Select(d.find_element(By.ID,'color-mode')).select_by_value(mode)
   check(js('return document.documentElement.dataset.era')==era and js('return getComputedStyle(document.documentElement).colorScheme')==mode,'landing '+era+' '+mode)
 no_emoji('landing')
 d.save_screenshot('/tmp/dndciv-home.png')
 load('Хаб игрока.html','#profile-name')
 check(js('return state.maps.length')==2,'original PNG maps available')
 check(not d.find_elements(By.CSS_SELECTOR,'#stock-summary input, #stock-summary button, #stock-summary select, #treasury-summary input, #treasury-summary button, #treasury-summary select'),'both summaries are read-only')
 check(js('return document.querySelector("#stock-summary h2").textContent==="Склад" && document.querySelector("#treasury-summary h2").textContent==="Казна и развитие"'),'warehouse and treasury have separate summaries')
 check(not d.find_elements(By.CSS_SELECTOR,'#stock-summary [data-stock-stat="gold"], #treasury-summary [data-stock-stat="iron"]'),'materials and treasury are not mixed')
 for widget in ['stock-summary','treasury-summary','age-widget','year-widget','gold-widget','sci-widget','cult-widget','prod-widget','treasury-widget','realm-widget','advice-widget','warehouse-widget']:
  click('#'+widget+' > summary')
  check(js('const e=document.getElementById(arguments[0]); return !e.open && !e.querySelector("summary").nextElementSibling.checkVisibility()',widget),'collapse '+widget)
  d.find_element(By.CSS_SELECTOR,'#'+widget+' > summary').send_keys(Keys.ENTER)
  check(js('return document.getElementById(arguments[0]).open',widget),'keyboard expand '+widget)
 click('#warehouse-widget > summary')
 change('[data-number="gold"][data-group="balance"]',140)
 check(not js('return document.getElementById("warehouse-widget").open'),'editing preserves collapsed widgets')
 click('#warehouse-widget > summary')
 click('[data-adjust="gold"][data-group="balance"][data-delta="1"]')
 check(js('return state.gold')==141,'balance increment')
 click('[data-adjust="gold"][data-group="balance"][data-delta="-1"]')
 change('[data-number="baseProdIncome"]',3)
 change('[data-number="iron"][data-group="stock"]',9)
 change('[data-number="iron"][data-group="income"]',4)
 before_year_edit=js('return JSON.stringify([state.gold,state.sci,state.cult,state.prod,state.resources])')
 change('#current-year',42)
 check(js('return state.currentYear')==42 and js('return JSON.stringify([state.gold,state.sci,state.cult,state.prod,state.resources])')==before_year_edit,'manual year changes only the year, without income')
 for invalid_year in [0,-1,1.5,'']:
  change('#current-year',invalid_year)
  check(js('return state.currentYear')==42,'invalid manual year rejected: '+str(invalid_year))
 d.refresh();enter_country()
 check(js('return state.currentYear')==42 and d.find_element(By.ID,'current-year').get_attribute('value')=='42','manual year survives reload')
 click('#btn-next-year')
 check(js('return state.currentYear')==43,'end year advances the manually corrected year')
 check(js('return state.gold===145 && state.prod===3 && state.resources.iron===13'),'annual manual incomes')
 check(js('return document.querySelector("[data-stock-stat=gold]").textContent==="145" && document.querySelector("[data-stock-stat=iron]").textContent==="13"'),'read-only stock summary updates with balances and annual income')
 change('[data-number="iron"][data-group="stock"]',0)
 check(not d.find_elements(By.CSS_SELECTOR,'[data-stock-stat="iron"]'),'zero stocks are omitted from summary')
 change('[data-number="iron"][data-group="stock"]',13)
 change('#current-era','industrial')
 check(js('return currentEraId()==="industrial" && Object.keys(state.techs).length===0'),'current era editable without resetting research')
 d.refresh();enter_country()
 check(js('return state.era==="industrial" && state.resourceIncome.iron===4'),'new fields persist')
 no_emoji('profile')
 for width in [390,760,1440]:
  d.set_window_size(width,1000)
  check(fits(),'profile width '+str(width))
  d.save_screenshot('/tmp/dndciv-profile-'+str(width)+'.png')
 nav('cities');click('#btn-add-city')
 check(d.find_element(By.ID,'btn-add-district').is_enabled(),'zero population allows the first district')
 click('#btn-add-district')
 check(js('return editingCityDraft.population===0 && editingCityDraft.districtsData.length===1') and not d.find_element(By.ID,'btn-add-district').is_enabled(),'zero population has exactly one district slot without adding residents')
 change('#city-edit-pop',499999,'input')
 check(not d.find_element(By.ID,'btn-add-district').is_enabled(),'below 500k the first district fills the minimum slot')
 change('#city-edit-pop',500000,'input')
 check(js('return editingCityDraft.population===500000 && editingCityDraft.districtsData.length===1'),'district does not increase editable population')
 check(not d.find_element(By.ID,'btn-add-district').is_enabled(),'one district exhausts 500k limit')
 js('document.getElementById("btn-add-district").onclick()')
 check(js('return editingCityDraft.districtsData.length')==1,'add handler also enforces district limit')
 change('#city-edit-pop',999999,'input')
 check(not d.find_element(By.ID,'btn-add-district').is_enabled(),'incomplete second 500k does not grant a slot')
 change('#city-edit-pop',1000000,'input');click('#btn-add-district')
 check(js('return getCityYields(editingCityDraft).pop===1000000 && editingCityDraft.districtsData.length===2'),'million population grants two district slots')
 no_emoji('city editor')
 d.save_screenshot('/tmp/dndciv-city-editor.png')
 click('#city-modal-save');click('[onclick^="openCityEditor"]')
 change('#city-edit-pop',500000,'input');click('[data-remove-district="0"]');click('#city-modal-cancel')
 check(js('return state.cities[0].population===1000000 && state.cities[0].districtsData.length===2'),'cancel preserves population and districts')
 click('[onclick^="openCityEditor"]');change('#city-edit-pop',499999,'input')
 check(not d.find_element(By.ID,'btn-add-district').is_enabled() and 'Лимит превышен' in d.find_element(By.ID,'district-limit').text,'over-limit districts are retained with a warning')
 check(not d.find_element(By.CSS_SELECTOR,'[data-toggle-building="0:townhall"]').is_enabled(),'building requirements use editable population')
 change('#city-edit-pop',500000,'input')
 check(d.find_element(By.CSS_SELECTOR,'[data-toggle-building="0:townhall"]').is_enabled(),'population change refreshes available buildings')
 change('#city-edit-pop',499999,'input');click('#city-modal-save')
 check(js('return state.cities[0].population===499999 && state.cities[0].districtsData.length===2'),'saving lower population does not delete existing districts')
 click('[onclick^="openCityEditor"]');change('#city-edit-pop',-1,'input');click('#city-modal-save')
 check(js('return state.cities[0].population===499999 && document.querySelector("#modal-city").classList.contains("show")'),'invalid population cannot replace saved city')
 click('#city-modal-cancel');nav('profile')
 check(js('return getTotalEmpireYields().pop')==499999,'empire population uses editable city populations')
 d.refresh();enter_country()
 check(js('return state.cities[0].population===499999 && state.cities[0].districtsData.length===2'),'population and districts survive reload')
 nav('maps');w.until(lambda _:js('return document.querySelector("#map-img").naturalWidth>0'))
 check(not js('return document.querySelector("#map-img").draggable'),'image native dragging disabled')
 canvas=d.find_element(By.ID,'map-canvas')
 x=js('return mapState.tx')
 ActionChains(d).move_to_element_with_offset(canvas,-100,-60).click_and_hold().move_by_offset(100,60).release().perform()
 check(js('return mapState.tx')==x+100 and not js('return mapState.dragging'),'mouse pans map and releases pointer')
 nav('tree');click('#tv-graph')
 check(len(d.find_elements(By.CSS_SELECTOR,'.gnode'))==150,'all science graph nodes')
 surfaces=set()
 for era in eras:
  Select(d.find_element(By.ID,'theme-select')).select_by_value(era)
  for mode in ['light','dark']:
   Select(d.find_element(By.ID,'color-mode')).select_by_value(mode)
   surfaces.add(js('return getComputedStyle(document.querySelector(".graph-wrap")).backgroundColor'))
   check(js('return document.documentElement.dataset.era')==era and js('return document.documentElement.dataset.mode')==mode,'graph '+era+' '+mode)
 check(len(surfaces)>=12,'graph surfaces vary by era and mode')
 no_emoji('research graph')
 d.save_screenshot('/tmp/dndciv-graph.png')
 click('#tt-civic');check(len(d.find_elements(By.CSS_SELECTOR,'.gnode'))==85,'all culture graph nodes')
 for view in ['cities','armies','maps','refs','dice','log','notes']:
  nav(view)
  no_emoji(view)
 load('Справочник ГМа.html','.era')
 check(len(d.find_elements(By.CSS_SELECTOR,'#view-tech .card'))==150,'GM science full content')
 click('#tab-civic');check(len(d.find_elements(By.CSS_SELECTOR,'#view-civic .card'))==85,'GM culture full content')
 for width in [390,760,1440]:
  d.set_window_size(width,1000);check(fits(),'GM width '+str(width))
 no_emoji('GM reference')
 d.save_screenshot('/tmp/dndciv-gm.png')
 load('countries/','#country-grid .country-card')
 no_emoji('country catalog')
 errors=[e for e in d.get_log('browser') if e['level']=='SEVERE']
 check(not errors,'browser console: '+str(errors))
 print('TOTAL CHECKS:',count)
finally: d.quit()
