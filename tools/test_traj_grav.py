from playwright.sync_api import sync_playwright
EDGE=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=EDGE, headless=True, args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1280,'height':760})
    pg.goto('http://127.0.0.1:8765/'); pg.wait_for_function('window.app && window.app.screen==="menu"', timeout=60000)
    res=pg.evaluate('''() => {
      const app=window.app, D=window.GAME_DATA;
      // find first level with gpx>0
      let key=null; for(const ch of D.chapters){ for(const k of ch.levels){ const g=new window.Game(app,k); if(g.gpx>0){ key=k; break; } } if(key) break; }
      const g=new window.Game(app,key); const dx=-70,dy=60;
      g.dragVec={x:dx,y:dy}; g._launch();
      const K=4.6875; let px=g.sling.x+dx, py=g.sling.y+dy, vx=-dx*K, vy=-dy*K; const dt=1/60;
      let maxErr=0, actAt={}, predAt={};
      for(let i=1;i<=60;i++){
        const acc=g._wellAccel(g.wells,px,py);
        vx+=acc[0]*dt; vy+=(g.gpx+acc[1])*dt; px+=vx*dt; py+=vy*dt;
        g.update(1/60); const pos=g.activeBird.body.position;
        if(i===30||i===60){ predAt[i]=[Math.round(px),Math.round(py)]; actAt[i]=[Math.round(pos.x),Math.round(pos.y)]; }
        if(g.state!=='flying') break;
        if(i<=25){ const e=Math.hypot(pos.x-px,pos.y-py); if(e>maxErr) maxErr=e; }
      }
      return {key,gpx:g.gpx,maxErr:Math.round(maxErr),predAt,actAt};
    }''')
    print(res)
    b.close()
