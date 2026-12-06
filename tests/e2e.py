# End-to-end browser test in demo mode with the mock AI. Run: python3 tests/e2e.py [width height]
import subprocess, time, sys, os, json
from playwright.sync_api import sync_playwright
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1440, 900)
out = f'tests/out/{W}'; os.makedirs(out, exist_ok=True)
env = {**os.environ, 'PORT': '5700', 'AI_BASE_URL': 'http://localhost:5711/v1', 'AI_API_KEY': 'test', 'SUPABASE_URL': '', 'SUPABASE_ANON_KEY': ''}
mock = subprocess.Popen(['node', 'tests/mock-ai.mjs', '5711'], stdout=subprocess.DEVNULL)
app = subprocess.Popen(['node', 'server.js'], env=env, stdout=subprocess.DEVNULL)
time.sleep(1.2)
errs = []
def shot(pg, n, full=False): pg.screenshot(path=f'{out}/{n}.png', full_page=full)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': W, 'height': H}, permissions=['microphone'], has_touch=W < 700)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e))); pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errs.append(m.text))
        pg.goto('http://localhost:5700/'); pg.wait_for_selector('#o2', timeout=8000); time.sleep(.8); shot(pg, '01-opening')
        pg.click('#o2'); time.sleep(1); shot(pg, '02-path')
        # story chat with follow-ups
        pg.click('#bAdd'); pg.wait_for_selector('.msg.ai'); time.sleep(.6); shot(pg, '03-chat-open')
        pg.fill('#txt', 'She said when she was 15 she worked at the tin mine, water up to her knees.'); pg.click('#send')
        pg.wait_for_function("document.querySelectorAll('.msg.ai').length>=2"); time.sleep(.3)
        # voice answer with the fake mic + mock ASR
        pg.click('#rec'); time.sleep(1.6); pg.click('#rec'); pg.wait_for_function("document.querySelector('#txt').value.length>0", timeout=8000)
        print('ASR text:', pg.input_value('#txt'))
        pg.click('#send'); pg.wait_for_selector('#finish2'); time.sleep(.3); shot(pg, '04-chat-ready')
        pg.click('#finish2'); pg.wait_for_selector('#place', timeout=10000); time.sleep(.4); shot(pg, '05-review', True)
        rows = pg.eval_on_selector_all('.who-row', 'rs=>rs.map(r=>r.querySelector("b").textContent+" => "+r.querySelector("select").selectedOptions[0].textContent)')
        print('people decisions:', rows)
        pg.click('#place'); time.sleep(2); shot(pg, '06-path-after-save')
        snap = pg.evaluate("JSON.parse(localStorage.rooted_local_db_v1)")
        new = [s for s in snap['stories'] if s['title'] == 'Fifteen at the tin mine'][0]
        names = {p['id']: p['name'] for p in snap['people']}
        print('new story audio:', bool(new['audio_path']), 'links:', [names[l['person_id']] for l in snap['story_people'] if l['story_id'] == new['id']])
        seng = [p for p in snap['people'] if p['name'] == 'Ah Seng'][0]
        print('Ah Seng parents:', [names[r['a']] for r in snap['relations'] if r['kind'] == 'parent' and r['b'] == seng['id']])
        # family tree + merge the duplicate "Kong Kong" into Ah Kong
        pg.click('#bFam'); time.sleep(.6); shot(pg, '07-family', True)
        kk = [p for p in snap['people'] if p['name'] == 'Kong Kong']
        if kk:
            pg.click(f'[data-p="{kk[0]["id"]}"]'); time.sleep(.4)
            pg.select_option('#mg', 'p-ahkong'); pg.click('#merge'); pg.click('#merge'); time.sleep(.8); shot(pg, '08-merged', True)
            snap = pg.evaluate("JSON.parse(localStorage.rooted_local_db_v1)")
            print('after merge people:', len(snap['people']), 'Kong Kong left:', any(p['name']=='Kong Kong' or p['name']=='Lim Ah Kow' and False for p in snap['people']), 'aliases kept on:', [p['name']+str(p['aliases']) for p in snap['people'] if p['aliases']])
        pg.click('#x'); time.sleep(.3)
        # film
        pg.click('#seg button[data-v=film]'); time.sleep(1.5); shot(pg, '09-film')
        pg.click('#bMore'); time.sleep(.4); shot(pg, '10-chapter', True); pg.click('#x')
        # who they are with AI portrait
        pg.click('#bWho'); time.sleep(.3); pg.click('#re'); time.sleep(1.5); shot(pg, '11-who', True); pg.click('#x')
        # elder mode: one big button
        pg.click('#bElder'); pg.wait_for_selector('#eBig'); time.sleep(1.2); shot(pg, '12-elder')
        for i in range(2):
            pg.wait_for_function("!document.querySelector('#eBig').classList.contains('busy')", timeout=10000)
            pg.click('#eBig'); time.sleep(1.5); 
            if i == 0: shot(pg, '13-elder-rec')
            pg.click('#eBig'); time.sleep(2.5)
        pg.wait_for_function("document.querySelector('#eSaved').textContent.includes('Saved')", timeout=15000); time.sleep(.5); shot(pg, '14-elder-saved')
        snap = pg.evaluate("JSON.parse(localStorage.rooted_local_db_v1)")
        print('drafts:', [s['title'] for s in snap['stories'] if s['status'] == 'draft'])
        print('ok elder exit button present:', pg.is_visible('#eExit'))
        b.close()
finally:
    app.kill(); mock.kill()
print('ERRORS:', errs)
