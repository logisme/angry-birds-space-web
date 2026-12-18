# -*- coding: utf-8 -*-
"""Playwright audit of the web remake: builds every level, checks missing assets,
simulates a shot per level, and unit-tests bomb / TNT / out-of-bounds / turn flow."""
import json, sys, time
from playwright.sync_api import sync_playwright

EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
URL = 'http://127.0.0.1:8765/'


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=EDGE, headless=True,
                                    args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport={'width': 1280, 'height': 760})
        errs = []
        page.on('pageerror', lambda e: errs.append('PAGEERR: ' + str(e)))
        page.on('console', lambda m: errs.append('CONSOLE: ' + m.text) if m.type == 'error' else None)
        page.goto(URL)
        page.wait_for_function('window.app && window.app.screen === "menu"', timeout=60000)
        page.wait_for_timeout(500)

        # ---- 1) build all levels + audit missing defs/sprites
        res = page.evaluate(r'''() => {
          const D = window.GAME_DATA, Bank = window.SpriteBank, app = window.app;
          const out = { levels: 0, errors: [], missingDefs: {}, missingSprites: {}, noBirds: [], noPigs: [], stats: [] };
          for (const ch of D.chapters) {
            for (const key of ch.levels) {
              out.levels++;
              try {
                const g = new window.Game(app, key);
                const lv = D.levels[key];
                let nb = 0, np = 0, ntnt = 0;
                for (const n in lv.world) {
                  const o = lv.world[n];
                  const df = D.defs[o.d];
                  if (!df) { out.missingDefs[o.d] = (out.missingDefs[o.d] || 0) + 1; continue; }
                  const spr = df.sprite || (df.sprites && df.sprites.default);
                  if (spr && !D.sprites[spr] && !D.comps[spr]) out.missingSprites[spr] = (out.missingSprites[spr] || 0) + 1;
                  if (df.kind === 'bird') nb++;
                  if (df.kind === 'pig') np++;
                  if (df.tnt) ntnt++;
                }
                if (!nb) out.noBirds.push(key);
                if (!np) out.noPigs.push(key);
                out.stats.push({ key, nb, np, ntnt, blocks: g.blocks.length, pigs: g.pigs.length, bubbles: g.bubbles.length,
                                 sling: [Math.round(g.sling.x), Math.round(g.sling.y)],
                                 cam: [Math.round(g.cam.minx), Math.round(g.cam.miny), Math.round(g.cam.maxx), Math.round(g.cam.maxy)] });
              } catch (e) {
                out.errors.push([key, String(e)]);
              }
            }
          }
          return out;
        }''')
        print('levels built:', res['levels'], 'errors:', len(res['errors']))
        for e in res['errors'][:10]:
            print('  BUILD ERR', e)
        print('missingDefs:', sorted(res['missingDefs'].items(), key=lambda x: -x[1])[:10])
        print('missingSprites:', sorted(res['missingSprites'].items(), key=lambda x: -x[1])[:15])
        print('noBirds:', res['noBirds'][:10], 'noPigs:', res['noPigs'][:10])

        # ---- 2) simulate one shot per level toward the pig centroid
        sim = page.evaluate(r'''() => {
          const D = window.GAME_DATA, app = window.app;
          const out = { total: 0, scored: 0, zero: [], errs: [], tntLevels: [] };
          for (const ch of D.chapters) {
            for (const key of ch.levels) {
              out.total++;
              try {
                const g = new window.Game(app, key);
                if (!g.activeBird) { out.errs.push([key, 'no active bird']); continue; }
                // aim at centroid of pigs
                let cx = 0, cy = 0, n = 0;
                for (const b of g.engine.world.bodies) {
                  const e = b.plugin && b.plugin.ent;
                  if (e && e.kind === 'pig') { cx += b.position.x; cy += b.position.y; n++; }
                }
                if (!n) { out.errs.push([key, 'no pigs']); continue; }
                cx /= n; cy /= n;
                let dx = cx - g.sling.x, dy = cy - g.sling.y;
                const dl = Math.hypot(dx, dy) || 1;
                // choose launch direction 45deg-ish toward target; pull opposite
                const ang = Math.atan2(dy, dx);
                const a = Math.max(-1.2, Math.min(1.1, ang)) - 0.25;
                const pull = 105;
                g.dragVec = { x: -Math.cos(a) * pull, y: -Math.sin(a) * pull };
                g._launch();
                for (let i = 0; i < 420; i++) {
                  g.update(1 / 60);
                  if (g.state !== 'flying' && g.state !== 'aim') break;
                  if (g.result) break;
                }
                if (g.score > 0) out.scored++; else out.zero.push(key);
              } catch (e) {
                out.errs.push([key, String(e)]);
              }
            }
          }
          return out;
        }''')
        print('sim shots:', sim['total'], 'scored>0:', sim['scored'], 'zero:', len(sim['zero']), 'errs:', len(sim['errs']))
        print('zero sample:', sim['zero'][:12])
        for e in sim['errs'][:8]:
            print('  SIM ERR', e)

        # ---- 2b) sweep multiple angles for the zero levels
        sweep = page.evaluate(r'''(zeroList) => {
          const app = window.app;
          const still = [], hit = [];
          for (const key of zeroList) {
            let best = 0, bestAng = null;
            try {
              for (const off of [-0.6, -0.3, 0.0, 0.3, 0.6, 0.9]) {
                const g = new window.Game(app, key);
                let cx = 0, cy = 0, n = 0;
                for (const b of g.engine.world.bodies) { const e = b.plugin && b.plugin.ent; if (e && e.kind === 'pig') { cx += b.position.x; cy += b.position.y; n++; } }
                if (!n) continue;
                cx /= n; cy /= n;
                let dx = cx - g.sling.x, dy = cy - g.sling.y;
                const ang = Math.atan2(dy, dx);
                // try a few ballistic elevations instead of aiming straight
                const a = off;
                const pull = 105;
                g.dragVec = { x: -Math.cos(a) * pull, y: -Math.sin(a) * pull };
                g._launch();
                for (let i = 0; i < 420; i++) { g.update(1/60); if (g.state !== 'flying' && g.state !== 'aim') break; if (g.result) break; }
                if (g.score > best) { best = g.score; bestAng = a; }
              }
            } catch (e) { still.push([key, String(e)]); continue; }
            if (best > 0) hit.push([key, best, bestAng]); else still.push(key);
          }
          return { hit: hit.length, still: still.length, stillList: still.slice(0, 40), hitSample: hit.slice(0, 8) };
        }''', sim['zero'])
        print('zero-level sweep: hit', sweep['hit'], 'still zero', sweep['still'], 'sample', sweep['stillList'][:15])

        # ---- 3) mechanics unit tests
        mech = page.evaluate(r'''() => {
          const app = window.app, D = window.GAME_DATA;
          const out = {};
          // find a level with TNT blocks
          let tntKey = null;
          for (const ch of D.chapters) { for (const k of ch.levels) {
            const lv = D.levels[k];
            for (const n in lv.world) { const df = D.defs[lv.world[n].d]; if (df && df.tnt) { tntKey = k; break; } }
            if (tntKey) break;
          } if (tntKey) break; }
          out.tntKey = tntKey;
          if (tntKey) {
            const g = new window.Game(app, tntKey);
            const t = g.blocks.find(b => b.tnt);
            const before = g.blocks.length + g.pigs.length;
            g._damage(t, 50, null);
            for (let i = 0; i < 60; i++) g.update(1/60);
            out.tnt = { before, after: g.blocks.length + g.pigs.length, score: g.score };
          }
          // bomb bird: launch then click ability mid-flight
          const g2 = new window.Game(app, 'theme1/Level30');
          g2.dragVec = { x: -80, y: 70 };
          g2._launch();
          for (let i = 0; i < 20; i++) g2.update(1/60);
          const usedBefore = g2.activeBird.used;
          g2._activateSpecial();
          for (let i = 0; i < 120; i++) g2.update(1/60);
          out.bomb = { usedBefore, usedAfter: g2.activeBird.used, score: g2.score, pigsLeft: g2.pigsLeft };
          // pig out of bounds (must be awake first)
          const g3 = new window.Game(app, 'theme1/Level30');
          const pig = g3.pigs[0];
          pig.frozen = false;
          window.Matter.Body.setPosition(pig.body, { x: g3.cam.minx - 2000, y: g3.cam.maxy + 2000 });
          for (let i = 0; i < 10; i++) g3.update(1/60);
          out.oob = { pigsLeft: g3.pigsLeft, score: g3.score };
          // used bird removal
          const g4 = new window.Game(app, 'theme1/Level30');
          const nbirds = g4.birds.length;
          g4.dragVec = { x: -60, y: 60 }; g4._launch();
          for (let i = 0; i < 420; i++) { g4.update(1/60); if (g4.state === 'aim' || g4.state === 'lost' || g4.state === 'won') break; }
          out.turn = { state: g4.state, birdIndex: g4.birdIndex, oldBodyRemoved: !g4.birds[0].body, nbirds };
          return out;
        }''')
        print('mechanics:', json.dumps(mech, ensure_ascii=False))
        print('console/page errors:', len(errs))
        for e in errs[:10]:
            print(' ', e)
        browser.close()


if __name__ == '__main__':
    main()
