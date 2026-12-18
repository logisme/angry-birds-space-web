import os, json
from playwright.sync_api import sync_playwright
EDGE=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
OUT=r'm:\愤怒的小鸟\analysis\web_shots'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=EDGE, headless=True, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1280,'height':760})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8765/'); pg.wait_for_function('window.app && window.app.screen==="menu"', timeout=60000)
    res=pg.evaluate('''() => {
      const app=window.app;
      function test(key, pullx, pully){
        const g=new window.Game(app,key);
        const dx=pullx, dy=pully;
        const sx=g.sling.x, sy=g.sling.y;
        g.dragVec={x:dx,y:dy}; g._launch();
        // predicted trajectory (same as preview)
        const K=5.45; let px=sx+dx, py=sy+dy, vx=-dx*K, vy=-dy*K;
        const dt=1/60; const gpx=g.gpx;
        let maxErr=0; let predAt={}; let actAt={};
        for(let i=1;i<=60;i++){
          const acc=g._wellAccel(g.wells,px,py);
          vx += acc[0]*dt; vy += (gpx+acc[1])*dt; px += vx*dt; py += vy*dt;
          g.update(1/60);
          const pos=g.activeBird.body.position;
          if(i===15||i===30||i===60){ predAt[i]=[Math.round(px),Math.round(py)]; actAt[i]=[Math.round(pos.x),Math.round(pos.y)]; }
          if(g.state!=='flying') break;
          if(i<=20){ const e=Math.hypot(pos.x-px,pos.y-py); if(e>maxErr) maxErr=e; }
        }
        return {key, gpx, wells:g.wells.length, spaceMode:g.spaceMode, predAt, actAt, maxErr:Math.round(maxErr)};
      }
      return [test('theme2/Level299',-70,60), test('theme1/Level191',-70,60), test('theme1/Level233',-70,60)];
    }''')
    print(json.dumps(res,ensure_ascii=False,indent=1))
    # screenshot with gravity fields: level 191 (pure space wells) & 233
    pg.evaluate('()=>{ window.app.startLevel("theme1/Level191"); }'); pg.wait_for_timeout(600)
    pg.locator('#game').screenshot(path=os.path.join(OUT,'web_level191_field.png'))
    print('errs', errs[:5])
    b.close()
