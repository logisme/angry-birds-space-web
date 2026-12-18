import os, json
from playwright.sync_api import sync_playwright
EDGE=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
OUT=r'm:\愤怒的小鸟\analysis\web_shots'; os.makedirs(OUT,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=EDGE, headless=True, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1280,'height':760})
    pg.goto('http://127.0.0.1:8765/')
    pg.wait_for_function('window.app && window.app.screen === "menu"', timeout=60000)
    # missing defs detail
    md=pg.evaluate('''() => { const D=window.GAME_DATA, out=[]; for (const ch of D.chapters) for (const k of ch.levels){ const lv=D.levels[k]; for(const n in lv.world){ const o=lv.world[n]; if(!o.d || !D.defs[o.d]) out.push([k,n,o.d]); } } return out; }''')
    print('missing defs entries', len(md), md[:10])
    # screenshot sample levels
    for key in ['theme1/Level168','theme1/Level191','theme2/Level299','dangerZone/D_Level01']:
        if key not in pg.evaluate('Object.keys(window.GAME_DATA.levels)'):
            print('skip',key); continue
        pg.evaluate('(k)=>{ window.app.startLevel(k); }', key)
        pg.wait_for_timeout(600)
        fn=os.path.join(OUT, key.replace('/','_')+'.png')
        pg.locator('#game').screenshot(path=fn)
        print('shot',fn)
    b.close()
