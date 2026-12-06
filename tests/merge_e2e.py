# Adds a duplicate "Kong Kong" connected as Papa's father, merges with Ah Kong, checks nothing is lost.
import subprocess, time, os
from playwright.sync_api import sync_playwright
env = {**os.environ, 'PORT': '5701', 'AI_API_KEY': '', 'SUPABASE_URL': ''}
app = subprocess.Popen(['node', 'server.js'], env=env, stdout=subprocess.DEVNULL); time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:5701/'); pg.wait_for_selector('#o2'); pg.click('#o2')
        pg.click('#bFam'); pg.click('#addp'); pg.fill('#c', 'Kong Kong'); pg.select_option('#gd', 'm'); pg.select_option('#k', 'parent'); pg.select_option('#w', 'p-wei'); pg.click('#mk'); time.sleep(.5)
        print('implied note seen:', 'Connected' in pg.inner_text('#toast'))
        db = pg.evaluate('JSON.parse(localStorage.rooted_local_db_v1)'); kk = [x for x in db['people'] if x['name'] == 'Kong Kong'][0]
        print('Kong Kong parent of:', [r['b'] for r in db['relations'] if r['a'] == kk['id'] and r['kind'] == 'parent'])
        pg.select_option('#mg', 'p-ahkong'); pg.click('#merge'); pg.click('#merge'); time.sleep(.6)
        db = pg.evaluate('JSON.parse(localStorage.rooted_local_db_v1)')
        ak = [x for x in db['people'] if x['id'] == 'p-ahkong']
        print('kept Ah Kong:', bool(ak), 'aliases:', ak and ak[0]['aliases'], 'Kong Kong gone:', not any(x['name'] == 'Kong Kong' for x in db['people']))
        print('Ah Kong children:', sorted(r['b'] for r in db['relations'] if r['a'] == 'p-ahkong' and r['kind'] == 'parent'))
        pg.screenshot(path='tests/out/merge.png'); print('errors', errs); b.close()
finally: app.kill()
