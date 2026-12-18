from playwright.sync_api import sync_playwright
EDGE=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=EDGE, headless=True, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1280,'height':760})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8765/'); pg.wait_for_function('window.app && window.app.screen==="menu"', timeout=60000)
    r=pg.evaluate('''() => {
      const app=window.app; const g=new window.Game(app,'theme1/Level30');
      const pig=g.pigs[0]; const pp=g.getPos(pig);
      const birdDef=g.activeBird.defn;
      g._explodeAt(pp.x, pp.y, birdDef, null);
      for(let i=0;i<30;i++) g.update(1/60);
      const g2=new window.Game(app,'theme1/Level30');
      g2.dragVec={x:-70,y:60}; g2._launch(); for(let i=0;i<3;i++) g2.update(1/60);
      const before=g2.activeBird.used; g2.pointerDown(640,360,0);
      return {pigDestroyed: !pig.alive, pigsLeft:g.pigsLeft, score:g.score, clickUsedBefore:before, clickUsedAfter:g2.activeBird.used};
    }''')
    print(r, 'errs', errs)
    b.close()
