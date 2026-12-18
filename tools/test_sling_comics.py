import os, json
from playwright.sync_api import sync_playwright
EDGE=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
OUT=r'm:\愤怒的小鸟\analysis\web_shots'; os.makedirs(OUT,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=EDGE, headless=True, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1280,'height':760})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8765/'); pg.wait_for_function('window.app && window.app.screen==="menu"', timeout=60000)
    pg.wait_for_timeout(400)
    # check chapter order/entries
    info=pg.evaluate('''() => { const D=window.GAME_DATA; return D.chapters.map(c=>({id:c.id,en:c.en,n:c.levels.length,entries:c.entries.length,first:c.entries.slice(0,4).map(e=>e.type==='comic'?'COMIC:'+e.id:e.key.split('/').pop())})); }''')
    print('chapters:', json.dumps(info,ensure_ascii=False))
    # sling placement audit: anchor/base vs planet
    audit=pg.evaluate('''() => { const app=window.app, out={total:0, noSling:0, off:[]};
      for (const ch of window.GAME_DATA.chapters) for (const k of ch.levels) {
        const g=new window.Game(app,k); out.total++;
        if (!g.slingBase) { out.noSling++; continue; }
        // verify anchor is 171px above base along normal
        const dx=g.sling.x-g.slingBase.x, dy=g.sling.y-g.slingBase.y;
        const dist=Math.hypot(dx,dy);
        if (Math.abs(dist-171)>2) out.off.push([k, Math.round(dist)]);
      }
      return {total:out.total,noSling:out.noSling,off:out.off.slice(0,10),offN:out.off.length};
    }''')
    print('sling audit:', audit)
    # screenshots: level select theme1 (with comics), comic screen, level 233 gameplay
    pg.evaluate('()=>{ window.app._openLevels("theme1"); }'); pg.wait_for_timeout(300)
    pg.locator('#game').screenshot(path=os.path.join(OUT,'web_levels_theme1.png'))
    pg.evaluate('()=>{ const ch=window.GAME_DATA.chapters[0]; window.app.playComic(ch.entries[0], ()=>{}); }'); pg.wait_for_timeout(500)
    pg.locator('#game').screenshot(path=os.path.join(OUT,'web_comic1.png'))
    pg.evaluate('()=>{ window.app.startLevel("theme1/Level233"); }'); pg.wait_for_timeout(700)
    pg.locator('#game').screenshot(path=os.path.join(OUT,'web_level233.png'))
    print('errors', errs[:5])
    b.close()
