/* Angry Birds Classic 4.0.0 gameplay engine (Box2D via boxengine.js, Canvas 2D).
   Uses window.CLASSIC_DATA (decrypted & decompiled from the official PC 4.0.0 build):
   real level files, official block/bird/pig definitions, materials and theme art. */
(function () {
  'use strict';
  const CD = new Proxy({}, { get: function (t, p) { const d = window.ACTIVE_CD || window.CLASSIC_DATA || {}; return d[p]; } });
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  const { Engine, Bodies, Body, Composite, Events } = window.Box2D;

  const PTW = 20.0;
  const W = 1280, H = 720;
  // Classic gamelogic.lua values
  const SHOOT_MAX = 5.4 * PTW;      // shootRange 2.2 + 3.2
  const SHOOT_MIN = 3.0 * PTW;      // shootMinLength 3
  const POWER_MODIFIER = 0.25;
  const MIN_POWER = 0.2, MAX_POWER = 2.5;
  const LAUNCH_IMPULSE = 18.75;     // speed = power * 18.75 physics units / s
  const GRAV_UNITS = 20;            // objects.worldGravity default 20
  const GRAV_PX = GRAV_UNITS * PTW; // px/s^2
  const DEFAULT_DRAG = 0.15;
  const SCORE_BLOCK = 500, SCORE_PIG = 5000, SCORE_BIRD = 10000, SCORE_DMG = 10;
  const AIM_DOT_STEP = 0.05, AIM_MAX_DOTS = 18;

  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const num = (v, d) => (v === undefined || v === null || isNaN(+v)) ? (d || 0) : +v;
  const lerp = (a, b, t) => a + (b - a) * t;

  function colStr(c, mul) {
    if (!c) return 'rgb(120,180,220)';
    const m = mul === undefined ? 1 : mul;
    return 'rgb(' + Math.min(255, Math.round((c.r || 0) * m)) + ',' + Math.min(255, Math.round((c.g || 0) * m)) + ',' + Math.min(255, Math.round((c.b || 0) * m)) + ')';
  }

  /* ------------------------------------------------------------------
     Classic theme art helpers shared by gameplay, menus and cutscenes. */
  function normLayer(lay) {
    if (Array.isArray(lay)) {
      return { tex: lay[0] || '', spr: lay[1] || '', f: num(lay[2], 0), sc: num(lay[3], 1) || 1, yoff: 0 };
    }
    if (lay && typeof lay === 'object') {
      return { tex: lay['1'] || '', spr: lay['2'] || '', f: num(lay['3'], 0), sc: num(lay['4'], 1) || 1, yoff: num(lay.v, 0) };
    }
    return null;
  }

  const Art = {
    _maskCache: {}, _bgCache: {},
    /* Returns {canvas, w, h, ax, ay} for a theme layer, filling masked sprites with the tile texture. */
    layerSprite(lay) {
      if (!lay || !lay.spr) return null;
      const key = lay.spr + '|' + (lay.tex || '');
      if (this._maskCache[key] !== undefined) return this._maskCache[key];
      const r = Bank.getSprite(lay.spr);
      let out = r;
      const tx = lay.tex ? Bank.texture(lay.tex) : null;
      if (r && tx) {
        const c = document.createElement('canvas');
        c.width = r.w; c.height = r.h;
        const cx = c.getContext('2d');
        cx.drawImage(r.canvas, 0, 0);
        cx.globalCompositeOperation = 'source-in';
        const pat = cx.createPattern(tx, 'repeat');
        if (pat) { cx.fillStyle = pat; cx.fillRect(0, 0, r.w, r.h); }
        out = { canvas: c, ax: r.ax, ay: r.ay, w: r.w, h: r.h };
      }
      this._maskCache[key] = out || null;
      return out || null;
    },
    /* Draws the Classic theme backdrop: sky gradient + parallax layers.
       opts: {camX, camY, zoom, groundY (screen y of world ground), time, tint} */
    drawBackdrop(ctx, themeName, opts) {
      const theme = (CD.themes || {})[themeName] || (CD.themes || {}).theme1 || {};
      const gy = (opts && opts.groundY !== undefined) ? opts.groundY : H * 0.8;
      const camX = (opts && opts.camX) || 0;
      const zoom = (opts && opts.zoom) || (H / 768);
      // sky gradient from theme.color
      const g = ctx.createLinearGradient(0, 0, 0, gy + 40);
      g.addColorStop(0, colStr(theme.color, 0.92));
      g.addColorStop(0.55, colStr(theme.color, 1.02));
      g.addColorStop(1, colStr(theme.color, 1.12));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const rawLayers = theme.bgLayers || [];
      const list = Array.isArray(rawLayers) ? rawLayers : Object.keys(rawLayers).map(k => rawLayers[k]);
      const ds = H / 768;
      for (const raw of list) {
        const lay = normLayer(raw);
        if (!lay) continue;
        const r = this.layerSprite(lay);
        if (!r) continue;
        const s = lay.sc * ds;
        const dw = r.w * s, dh = r.h * s;
        if (dw < 4 || dh < 4) continue;
        // parallax: layer shifts with camera x (world px) scaled by factor
        const shift = camX * lay.f * 0.6;
        const y = gy + 6 + lay.yoff * ds - dh + (r.ay ? 0 : 0);
        let x = W / 2 - r.ax * s - shift;
        x = ((x % dw) + dw) % dw - dw;
        for (; x < W + 2; x += dw) {
          ctx.drawImage(r.canvas, x, y, dw, dh);
        }
      }
      this._skyGrad = g;
    },
    /* Ground band below world y=0 + themed foreground grass strip. Works in screen space. */
    drawGround(ctx, themeName, cam) {
      const theme = (CD.themes || {})[themeName] || {};
      const zoom = cam.zoom, cx = cam.x, cy = cam.y;
      const left = cx - W / 2 / zoom - 80, right = cx + W / 2 / zoom + 80;
      const bottomY = cy + H / 2 / zoom + 120;
      const gc = theme.groundColor || { r: 60, g: 110, b: 40 };
      const gy = (0 - cy) * zoom + H / 2; // screen y of the ground surface (world y = 0)
      if (gy > H + 8) return;
      ctx.save();
      // soil fill (world space pattern so it pans/zooms with the camera)
      ctx.translate(W / 2 - cx * zoom, H / 2 - cy * zoom);
      ctx.scale(zoom, zoom);
      ctx.fillStyle = colStr(gc, 1);
      ctx.fillRect(left, 0, right - left, bottomY);
      const tx = theme.texture ? Bank.texture(theme.texture) : null;
      if (tx) {
        const pat = ctx.createPattern(tx, 'repeat');
        if (pat) {
          ctx.save();
          // the 256px tile texture represents ~4 physics units (80 px) of ground detail
          ctx.scale(0.5, 0.5);
          ctx.fillStyle = pat;
          ctx.fillRect(left * 2, 0, (right - left) * 2, bottomY * 2);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(left, 30, right - left, bottomY - 30);
      }
      // foreground strip (grass edge / shrub silhouette) tiled in world space at y = 0
      const fg = theme.fgLayers || [];
      const fgList = Array.isArray(fg) ? fg : Object.keys(fg).map(k => fg[k]);
      for (let li = 0; li < fgList.length; li++) {
        const lay = normLayer(fgList[li]);
        if (!lay) continue;
        const r = this.layerSprite(lay);
        if (!r) continue;
        const scF = lay.sc || 1;
        const dw = r.w * scF;
        if (dw < 8) continue;
        const baseX = -r.ax * scF;
        let x0 = ((baseX % dw) + dw) % dw;
        x0 += Math.floor((left - x0) / dw) * dw - dw;
        // align each strip to world y = 0: fg[0] = underground dirt + grass fringe (top fringe at ground line),
        // fg[1..] = grass blades strip (pivot near its bottom, blades rise above the ground line)
        let topY = -r.ay * scF;
        if (li === 0) topY -= 5 * scF;
        for (let x = x0; x < right + dw; x += dw) {
          ctx.drawImage(r.canvas, x, topY, r.w * scF, r.h * scF);
        }
      }
      ctx.restore();
    },
    /* Static terrain block: sprite silhouette filled with a tiled theme texture. */
    texturedBlock(sprName, texName) {
      const key = 'blk|' + sprName + '|' + texName;
      if (this._maskCache[key] !== undefined) return this._maskCache[key];
      const r = Bank.getSprite(sprName);
      let out = r;
      const tx = texName ? Bank.texture(texName) : null;
      if (r && tx) {
        const c = document.createElement('canvas');
        c.width = r.w; c.height = r.h;
        const cx = c.getContext('2d');
        cx.drawImage(r.canvas, 0, 0);
        cx.globalCompositeOperation = 'source-atop';
        const pat = cx.createPattern(tx, 'repeat');
        if (pat) { cx.fillStyle = pat; cx.fillRect(0, 0, r.w, r.h); }
        out = { canvas: c, ax: r.ax, ay: r.ay, w: r.w, h: r.h };
      }
      this._maskCache[key] = out || null;
      return out || null;
    }
  };
  window.ClassicArt = Art;

  /* ================================================================== ClassicGame */
  class ClassicGame {
    constructor(app, levelKey) {
      this.app = app;
      this.key = levelKey;
      this.level = CD.levels[levelKey];
      this.meta = (app && app.classicLevelMeta) ? app.classicLevelMeta(levelKey) : {};
      this.themeName = this.level.theme || 'theme1';
      this.theme = CD.themes[this.themeName] || {};
      this.paused = false;
      this.pauseT = 0;
      this.result = null;
      this.resultButtons = [];
      this.pauseButtons = [];
      this.time = 0;
      this.score = 0; this.scoreShown = 0; this.scorePulse = 0; this._lastScore = 0;
      this.state = 'enter';
      this.birdIndex = 0;
      this.birds = [];
      this.activeBird = null;
      this.splitBirds = [];
      this.eggs = [];
      this.pigs = [];
      this.blocks = [];
      this.decos = [];
      this.particles = [];
      this.scorePops = [];
      this.explosions = [];
      this.pendingExplosions = [];
      this.trailPts = [];
      this.aimDots = [];
      this.dragging = false;
      this.dragRaw = { x: 0, y: 0 };
      this.dragVec = { x: 0, y: 0 };
      this.panDrag = null;
      this.panX = 0; this.panY = 0; this.zoomMul = 1;
      this.mouse = { x: -1, y: -1 };
      this.flyTimer = 0; this.birdSettle = 0; this.endTimer = 0;
      this.birdEnter = null;
      this.winPops = []; this.winBonusQueue = null; this.nextWinPopT = 0; this.lastWinPopT = 0;
      this.shake = 0;
      this.usedSpecial = false;
      this.bubbles = [];
      this.rings = [];
      this.jointList = [];
      this.destroyLinks = [];
      this._pendingDestroys = [];
      this._byName = {};
      this._fuse = null;
      this._hintT = 0;
      this.tutorial = null;
      this._build();
      this._warmup();
      this._maybeTutorial(this.activeBird);
    }

    /* Official first-show tutorial cards (TUTORIAL_RED/BLUE/YELLOW/BLACK/WHITE/BOOMERANG/BIG_BROTHER/PUFFER). */
    _maybeTutorial(bird) {
      if (!bird || this.tutorial || !this.app || !this.app._needsBirdTutorial) return;
      if (this.app.noTutorials) return;
      const map = { RedBird: 'TUTORIAL_RED', SmallBlueBird: 'TUTORIAL_BLUE', YellowBird: 'TUTORIAL_YELLOW', BlackBird: 'TUTORIAL_BLACK',
        BasicBird2: 'TUTORIAL_WHITE', BoomerangBird: 'TUTORIAL_BOOMERANG', RedBigBird: 'TUTORIAL_BIG_BROTHER', GlobeBird: 'TUTORIAL_PUFFER' };
      const comp = map[bird.defName];
      if (!comp || !Bank.has(comp)) return;
      const kind = (this.meta && this.meta.kind) || 'classic';
      if (!this.app._needsBirdTutorial(kind, bird.defName)) return;
      this.app._markBirdTutorial(kind, bird.defName);
      this.tutorial = { comp: comp, bird: bird.defName, t: 0 };
      Sound.stopMusic && Sound.stopMusic();
    }
    _dismissTutorial() {
      if (!this.tutorial) return;
      this.tutorial = null;
      Sound.sfx('menu_select', 0.35);
      const th = (this.theme || {});
      if (th.music) Sound.playMusic(th.music);
    }
    _drawTutorialOverlay(ctx) {
      const t = this.tutorial;
      if (!t) return;
      const r = Bank.getSprite(t.comp);
      if (!r) { this.tutorial = null; return; }
      const k = clamp(t.t / 0.22, 0, 1);
      const ease = 1 - Math.pow(1 - k, 3);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,' + (0.5 * k) + ')';
      ctx.fillRect(0, 0, W, H);
      const maxW = 860, maxH = 470;
      const sc = Math.min(maxW / r.w, maxH / r.h);
      const dw = r.w * sc, dh = r.h * sc;
      const pw = dw + 76, ph = dh + 136;
      const px = (W - pw) / 2, py = (H - ph) / 2 - 8;
      ctx.translate(W / 2, H / 2);
      const pk = 0.84 + 0.16 * ease;
      ctx.scale(pk, pk);
      ctx.translate(-W / 2, -H / 2);
      // wooden panel + cream paper
      ctx.beginPath(); window.roundRectPath(ctx, px + 8, py + 10, pw, ph, 26); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
      ctx.beginPath(); window.roundRectPath(ctx, px, py, pw, ph, 26); ctx.fillStyle = '#8b4f1c'; ctx.fill(); ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 7; ctx.stroke();
      ctx.beginPath(); window.roundRectPath(ctx, px + 16, py + 16, pw - 32, ph - 32, 16); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = 'rgba(90,50,15,0.55)'; ctx.lineWidth = 3; ctx.stroke();
      // official tutorial scene art
      ctx.drawImage(r.canvas, W / 2 - dw / 2, py + 34, dw, dh);
      // OK button
      const ok = Bank.getSprite('TUTORIAL_OK');
      const bob = Math.sin(this.time * 5) * 3;
      if (ok) {
        const oks = 0.72;
        ctx.drawImage(ok.canvas, px + pw - ok.w * oks - 22, py + ph - ok.h * oks - 18 + bob, ok.w * oks, ok.h * oks);
      }
      // tiny hint (minimal text)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 17px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(90,50,15,0.72)';
      ctx.fillText('CLICK / SPACE', W / 2, py + ph - 40);
      ctx.restore();
    }

    getPos(e) { if (e.body) return { x: e.body.position.x, y: e.body.position.y, ang: e.body.angle }; return { x: e.x || 0, y: e.y || 0, ang: e.ang || 0 }; }
    w2s(wx, wy) { return [(wx - (this.cam.x + this.panX)) * this.cam.zoom + W / 2, (wy - (this.cam.y + this.panY)) * this.cam.zoom + H / 2]; }
    s2w(sx, sy) { return [(sx - W / 2) / this.cam.zoom + this.cam.x + this.panX, (sy - H / 2) / this.cam.zoom + this.cam.y + this.panY]; }

    /* ---------------------------------------------------------- definitions */
    _matProps(defn, o) {
      const matName = defn.materialName || defn.material || '';
      const mat = CD.materials[matName] || {};
      let strength = (o && o.strength !== undefined && o.strength !== null && +o.strength > 0) ? +o.strength : (num(defn.strength, 0) || num(mat.strength, 0) || 20);
      const defence = (defn.defence !== undefined) ? num(defn.defence, 0) : num(mat.defence, 0);
      const rawDensity = (defn.density !== undefined) ? defn.density : mat.density;
      const zeroDensity = (rawDensity !== undefined && rawDensity !== null && +rawDensity === 0);
      let density = num(rawDensity, 1);
      if (!zeroDensity && density <= 0) density = 1;
      let friction = (defn.friction !== undefined) ? num(defn.friction, 0.5) : num(mat.friction, 0.5);
      let rest = (defn.restitution !== undefined) ? num(defn.restitution, 0.1) : num(mat.restitution, 0.1);
      friction = clamp(friction, 0, 5);
      return {
        matName, mat, strength, defence, density, zeroDensity, friction,
        restitution: clamp(rest, -20, 3)
      };
    }
    _damageFactors(ent) {
      if (!ent) return [{}, {}];
      if (ent.kind === 'bird' && ent.extra && ent.extra.dm) return ent.extra.dm;
      const defn = ent.defn || {};
      const mat = (CD.materials || {})[ent.material] || {};
      const tname = defn.damageFactors || mat.damageFactors || 'DefaultDamageFactors';
      const table = (CD.damage || {})[tname] || (CD.damage || {})['DefaultDamageFactors'] || {};
      return [table.damageMultiplier || {}, table.velocityMultiplier || {}];
    }
    _shapeSizes(defn) {
      const spr = defn.sprite ? Bank.getSprite(defn.sprite) : null;
      const scale = num(defn.scale, 1) || 1;
      if (defn.type === 'circle') {
        let r = num(defn.radius, 0) * PTW;
        if (r <= 0) r = spr ? Math.min(spr.w, spr.h) * 0.5 * scale : 20;
        return { circle: true, r: r, w: r * 2, h: r * 2 };
      }
      const w = spr ? spr.w * scale : 40;
      const h = spr ? spr.h * scale : 40;
      if (defn.type === 'polygon' && Array.isArray(defn.vertices) && defn.vertices.length >= 3) {
        const verts = defn.vertices.map(v => ({ x: (num(v.x, 0.5) - 0.5) * w, y: (num(v.y, 0.5) - 0.5) * h }));
        return { circle: false, poly: true, verts: verts, r: 0, w: w, h: h };
      }
      return { circle: false, r: 0, w: w, h: h };
    }

    _makeBody(ent, wx, wy, ang, opt) {
      let body;
      const bodyOpt = Object.assign({ angle: ang }, opt.bodyOpt || {});
      if (opt.circle) body = Bodies.circle(wx, wy, Math.max(1, opt.r), bodyOpt);
      else if (opt.poly) body = Bodies.polygon(wx, wy, opt.verts, bodyOpt);
      else body = Bodies.rectangle(wx, wy, Math.max(2, opt.w), Math.max(2, opt.h), bodyOpt);
      body.plugin = { ent: ent };
      ent.body = body;
      ent.isStatic = !!bodyOpt.isStatic;
      ent._ox = wx; ent._oy = wy; ent._oang = ang;
      if (!ent.isStatic) body.setDamping(ent.kind === 'bird' || ent.kind === 'egg' ? 0 : DEFAULT_DRAG);
      Composite.add(this.engine.world, body);
      return body;
    }

    /* ---------------------------------------------------------------- build */
    _build() {
      const lv = this.level;
      this.engine = Engine.create({ enableSleeping: true, gravity: { x: 0, y: GRAV_PX } });
      const world = lv.world || {};
      const firstBirdDef = null;
      for (const name in world) {
        const o = world[name];
        const defn = CD.blocks[o.d];
        const wx = num(o.x, 0) * PTW, wy = num(o.y, 0) * PTW, a = num(o.a, 0);
        if (!defn) {
          // unknown definition: draw its sprite as a decoration when available
          if (Bank.has(o.d)) this.decos.push({ sprite: o.d, x: wx, y: wy, ang: a, scale: 1 });
          continue;
        }
        const group = defn.group || '';
        if (group === 'birds') {
          if (defn.controllable === false) continue;
          if (String(o.d).indexOf('BaitSardine') >= 0 || String(o.d).indexOf('MightyEagle') >= 0) continue;
          this._addBird(name, o, defn, wx, wy);
        } else if (group === 'piglettes' && defn.levelGoal) {
          this._addPig(name, o, defn, wx, wy, a);
        } else if (group === 'ground') {
          this._addGround(name, o, defn);
        } else if (defn.collision === false) {
          const spr = defn.sprite || o.d;
          if (spr && Bank.has(spr)) this.decos.push({ sprite: spr, x: wx, y: wy, ang: a, scale: num(defn.scale, 1) || 1 });
        } else {
          this._addBlock(name, o, defn, wx, wy, a);
        }
      }
      this._setupJoints();
      // bird queue by startNumber
      const withSn = this.birds.filter(b => b.extra.sn !== null && b.extra.sn !== undefined);
      let cands = withSn.length ? withSn.slice() : this.birds.slice();
      cands.sort((a, b) => (a.extra.sn === null || a.extra.sn === undefined ? 999 : a.extra.sn) - (b.extra.sn === null || b.extra.sn === undefined ? 999 : b.extra.sn));
      this.birds = cands;
      this.pigsLeft = this.pigs.length;
      this.pigsTotal = this.pigs.length;

      // slingshot geometry (official gamelogic: slingShotBasePosition = first bird spot;
      // levelStartPosition.y = bird.y - (backSpriteHeight - pivotY) * physicsScale + radius + 0.2)
      const first = this.birds.length ? this.birds[0] : null;
      const bx = first ? first.extra.ox : 0, by = first ? first.extra.oy : 0;
      const back = Bank.getSprite('SLING_SHOT_01_BACK');
      const backH = back ? back.h : 199, backPivY = back ? back.ay : 30;
      const rU = first ? (first.radius / PTW) : 0.85;
      const anchor = { x: bx, y: by - (backH - backPivY) + rU * PTW + 0.2 * PTW };
      // bird rest on the fork = levelStartPosition - 0.1 units (official)
      this.sling = { x: anchor.x - 0.1 * PTW, y: anchor.y - 0.1 * PTW };
      this.slingAnchor = anchor;
      this.slingBase = { x: bx, y: by };
      this.activeBird = first;
      this.dragVec = { x: 0, y: 0 }; this.dragRaw = { x: 0, y: 0 };

      // camera (iPad design 1024x768 scaled to 720p height)
      const camFrom = (cd) => {
        if (!cd) return null;
        const ip = cd.ipad || cd.iphone;
        if (!ip) return null;
        const sx = num(ip.sx, 0);
        if (sx <= 0) return null;
        return { x: num(ip.px, 0), y: num(ip.py, 0), zoom: sx * (H / 768) };
      };
      const birdCam = camFrom(lv.birdCameraData);
      const castleCam = camFrom(lv.castleCameraData);
      // bounds from static objects + pigs / blocks
      let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      for (const b of Composite.allBodies(this.engine.world)) {
        const ent = b.plugin && b.plugin.ent;
        if (!ent) continue;
        if (ent.kind === 'ground') continue;
        const hw = ent.width ? ent.width / 2 : (ent.radius || 20);
        const hh = ent.height ? ent.height / 2 : (ent.radius || 20);
        minx = Math.min(minx, b.position.x - hw); maxx = Math.max(maxx, b.position.x + hw);
        miny = Math.min(miny, b.position.y - hh); maxy = Math.max(maxy, b.position.y + hh);
      }
      if (minx > maxx) { minx = -400; maxx = 600; miny = -400; maxy = 100; }
      minx = Math.min(minx, this.sling.x - 120); maxx = Math.max(maxx, this.sling.x + 120);
      miny = Math.min(miny, this.sling.y - 120); maxy = Math.max(maxy, 40);
      const fallbackZoom = clamp(Math.min(W / (maxx - minx + 320), H / (maxy - miny + 260)), 0.16, 1.4);
      const aimZoom = birdCam ? clamp(birdCam.zoom, 0.14, 3.0) : fallbackZoom;
      const flightZoom = castleCam ? clamp(castleCam.zoom, 0.14, 3.0) : Math.min(aimZoom, fallbackZoom * 1.15);
      this.cam = {
        minx: minx, miny: miny, maxx: maxx, maxy: maxy,
        baseZoom: aimZoom, flightZoom: flightZoom,
        baseX: birdCam ? birdCam.x : (minx + maxx) / 2,
        baseY: birdCam ? birdCam.y : (miny + maxy) / 2,
        castleX: castleCam ? castleCam.x : (minx + maxx) / 2,
        castleY: castleCam ? castleCam.y : (miny + maxy) / 2,
        zoom: aimZoom, x: birdCam ? birdCam.x : (minx + maxx) / 2, y: birdCam ? birdCam.y : (miny + maxy) / 2
      };
      {
        const bhw = W / 2 / aimZoom, bhh = H / 2 / aimZoom, chw = W / 2 / flightZoom, chh = H / 2 / flightZoom;
        let L = Math.min(this.cam.baseX - bhw, this.cam.castleX - chw);
        let R = Math.max(this.cam.baseX + bhw, this.cam.castleX + chw);
        let T = Math.min(this.cam.baseY - bhh, this.cam.castleY - chh);
        let B = Math.max(this.cam.baseY + bhh, this.cam.castleY + chh);
        const padX = (R - L) * 0.06, padY = (B - T) * 0.06;
        L -= padX; R += padX; T -= padY; B += padY;
        this.cam.limits = { left: L, right: R, top: T, bottom: B };
        this.cam.minWorldScale = Math.min(W / (R - L), H / (B - T));
      }
      this._startBird(0);
      if (this.theme.music) Sound.playMusic(this.theme.music);
      this._hudButtons();
    }

    /* Let structures settle before play starts; collisions & damage only begin after warmup. */
    _warmup() {
      for (let i = 0; i < 14; i++) Engine.update(this.engine, 1000 / 60);
      // Official levels start with every placed object asleep so authored structures stay
      // untouched (and undamaged) until a bird or a blast wakes them.
      Engine.sleepInitial(this.engine);
      Events.on(this.engine, 'collisionStart', (ev) => this._onCollisions(ev));
    }

    _hudButtons() {
      const ws = H / 768;
      const s = 0.56;
      const pr = Bank.getSprite('INGAME_BUTTON_PAUSE');
      const rr = Bank.getSprite('INGAME_BUTTON_RESTART');
      const bw = pr ? pr.w * s : 62, bh = pr ? pr.h * s : 62;
      this.btnPause = { x: 16, y: 14, w: bw, h: bh, sprite: pr ? 'INGAME_BUTTON_PAUSE' : null };
      this.btnRestart = { x: 16 + bw + 8, y: 14, w: rr ? rr.w * s : bw, h: bh, sprite: rr ? 'INGAME_BUTTON_RESTART' : null };
    }

    _addGround(name, o, defn) {
      const mp = this._matProps(defn);
      mp.matName = 'staticGround';
      const w = 2000 * PTW, h = 10 * PTW;
      const cx = num(o.x, 20) * PTW, cy = 5 * PTW;
      const ent = {
        kind: 'ground', name: name, defn: defn, defName: o.d, material: 'staticGround',
        hp: 1e9, maxHp: 1e9, defence: 1e6, alive: true, destructible: false,
        width: w, height: h, radius: 0, score: 0, shapeKind: 'box', sprite: ''
      };
      this._makeBody(ent, cx, cy, 0, { w: w, h: h, bodyOpt: { isStatic: true, friction: 0.8, restitution: 0, density: 0 } });
      this._byName[name] = ent;
    }

    _addBird(name, o, defn, wx, wy) {
      const spr = defn.sprite || name;
      let radius = num(defn.radius, 0) * PTW;
      if (radius <= 0) { const sz = Bank.getSprite(spr); radius = sz ? sz.w * 0.5 : 17; }
      const dmT = defn.damageFactors || (CD.materials[defn.materialName || ''] || {}).damageFactors || 'DefaultDamageFactors';
      const tbl = (CD.damage || {})[dmT] || (CD.damage || {})['DefaultDamageFactors'] || {};
      const ent = {
        kind: 'bird', name: name, defn: defn, defName: o.d, sprite: spr, specialty: defn.specialty || '',
        radius: radius, density: num(defn.density, 5) || 5,
        friction: clamp(num(defn.friction, 0.3) || 0.3, 0, 2),
        restitution: clamp(num(defn.restitution, 0.2), 0, 1),
        material: defn.materialName || '', hp: 1e9, maxHp: 1e9, alive: true, used: false, hit: false,
        body: null, visScale: num(defn.scale, 1) || 1, inflated: false, shot: false,
        extra: {
          sn: (o.sn !== undefined && o.sn !== null) ? o.sn : null,
          dm: [tbl.damageMultiplier || {}, tbl.velocityMultiplier || {}],
          ox: wx, oy: wy, rot: 0, sounds: defn
        }
      };
      this.birds.push(ent);
    }

    _startBird(idx) {
      this.birdIndex = idx;
      const nb = this.birds[idx];
      if (!nb) return;
      this.activeBird = nb;
      this.splitBirds = [];
      this.dragging = false; this.dragVec = { x: 0, y: 0 }; this.dragRaw = { x: 0, y: 0 };
      this.aimDots = []; this.birdSettle = 0; this.flyTimer = 0; this.usedSpecial = false;
      const sx = nb.extra.ox, sy = nb.extra.oy;
      this.birdEnter = { t: 0, dur: 1.0, bird: nb, sx: sx, sy: sy, ex: this.sling.x, ey: this.sling.y,
        height: Math.max(0, (this.sling.y - sy) * 1.33), rot0: 0 };
      this.state = 'enter';
      this._maybeTutorial(nb);
    }

    _addPig(name, o, defn, wx, wy, a) {
      const mp = this._matProps(defn, o);
      const spr = defn.sprite || name;
      const r = num(defn.radius, 0) * PTW || (Bank.getSprite(spr) ? Math.min(Bank.getSprite(spr).w, Bank.getSprite(spr).h) * 0.5 : 20);
      const hp = Math.max(1, num(defn.strength, 0) || mp.strength);
      const ent = {
        kind: 'pig', name: name, defn: defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: (defn.defence !== undefined) ? num(defn.defence, 0) : mp.defence,
        hp: hp, maxHp: hp, alive: true, radius: r, width: r * 2, height: r * 2,
        score: num(defn.destroyedScoreInc, 0) || SCORE_PIG, shapeKind: 'circle',
        damageSprites: defn.damageSprites || {}, blinkT: 1.5 + Math.random() * 2.5, blinking: 0,
        hitFlash: 0, _hitT: -9, _dmgSfxT: -9, deadT: 0
      };
      this._makeBody(ent, wx, wy, a, {
        circle: true, r: r,
        bodyOpt: { density: mp.density, friction: mp.friction, restitution: mp.restitution }
      });
      this.pigs.push(ent);
      this._byName[name] = ent;
    }

    _addBlock(name, o, defn, wx, wy, a) {
      const mp = this._matProps(defn, o);
      const matName = mp.matName;
      const staticMat = (matName === 'immovable' || matName === 'staticGround' || matName === 'immovableFragile' || matName === 'decoration' || matName === 'clouds');
      const isStatic = mp.zeroDensity || staticMat || matName === 'immovableRubber';
      const destructible = isStatic && matName !== 'immovable' && matName !== 'staticGround' && matName !== 'decoration' && matName !== 'immovableRubber' && mp.strength > 0 && mp.defence < 100000;
      const size = this._shapeSizes(defn);
      const spr = defn.sprite || '';
      const hp = Math.max(1, mp.strength);
      const hasExpl = num(defn.explosionForce, 0) > 0 && num(defn.explosionRadius, 0) > 0;
      const ent = {
        kind: isStatic ? 'static' : 'block', name: name, defn: defn, defName: o.d, sprite: spr,
        texture: defn.texture || '', material: matName, defence: mp.defence,
        hp: hp, maxHp: hp, alive: true, destructible: destructible,
        radius: size.r, width: size.w, height: size.h, scale: num(defn.scale, 1) || 1,
        damageSprites: defn.damageSprites || {}, shapeKind: size.circle ? 'circle' : (size.poly ? 'poly' : 'box'),
        score: num(defn.destroyedScoreInc, 0) || (matName === 'clouds' ? 500 : SCORE_BLOCK),
        tnt: hasExpl && (defn.specialty === 'EXPLOSION' || defn.specialty === 'BOMB' || matName === 'tnt' || defn.explosionForce >= 10000),
        exploded: false, hitFlash: 0, _dmgSfxT: -9, _collT: -9, _dustT: -9,
        zOrder: num(defn.z_order, 0), isStatic: isStatic
      };
      const bodyOpt = isStatic
        ? { isStatic: true, density: 1, friction: mp.friction, restitution: mp.restitution }
        : { density: mp.density, friction: mp.friction, restitution: mp.restitution };
      if (size.circle) this._makeBody(ent, wx, wy, 0, { circle: true, r: size.r, bodyOpt: bodyOpt });
      else if (size.poly) this._makeBody(ent, wx, wy, a, { poly: true, verts: size.verts, w: size.w, h: size.h, bodyOpt: bodyOpt });
      else this._makeBody(ent, wx, wy, a, { w: size.w, h: size.h, bodyOpt: bodyOpt });
      this.blocks.push(ent);
      this._byName[name] = ent;
    }

    /* ------------------------------------------------ official Classic joints
       Level joint entries: type 1 distance / 2 weld / 3 revolute / 4 prismatic / 5 delayed destroy link.
       x1,y1 / x2,y2 are local anchors in physics units (coordType 2) or world positions (coordType 0, type 1). */
    _setupJoints() {
      const js = this.level.joints;
      if (!js || typeof js !== 'object') return;
      const list = Array.isArray(js) ? js : Object.keys(js).map(k => js[k]);
      const PTW2 = PTW * PTW;
      const wpt = (ent, lx, ly) => {
        const b = ent.body, c = Math.cos(b.angle), s = Math.sin(b.angle);
        return { x: b.position.x + (lx * c - ly * s) * PTW, y: b.position.y + (lx * s + ly * c) * PTW };
      };
      const lpt = (ent, wx, wy) => {
        const b = ent.body, c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const dx = (wx - b.position.x) / PTW, dy = (wy - b.position.y) / PTW;
        return { x: dx * c - dy * s, y: dx * s + dy * c };
      };
      const seenWeld = {};
      for (const j of list) {
        if (!j || typeof j !== 'object') continue;
        const A = this._byName[j.end1], B = this._byName[j.end2];
        if (!A || !B || !A.alive || !B.alive || !A.body || !B.body || A === B) continue;
        if (A.body === B.body) continue;
        const t = num(j.type, 0);
        if (t === 5) {
          this.destroyLinks.push({ a: A, b: B, delay: Math.max(0.05, num(j.destroyTimer, 1)), done: false });
          continue;
        }
        if (A.body.isStatic && B.body.isStatic) continue;
        const x1 = num(j.x1, 0), y1 = num(j.y1, 0), x2 = num(j.x2, 0), y2 = num(j.y2, 0);
        let p1, p2;
        if (t === 1 && num(j.coordType, 2) === 0) {
          // world-space anchor points (e.g. tires hanging on others)
          p1 = { x: x1 * PTW, y: y1 * PTW };
          p2 = { x: x2 * PTW, y: y2 * PTW };
        } else {
          p1 = wpt(A, x1, y1); p2 = wpt(B, x2, y2);
        }
        let jw = null;
        if (t === 1) {
          const la = (t === 1 && num(j.coordType, 2) === 0) ? lpt(A, p1.x, p1.y) : { x: x1, y: y1 };
          const lb = (t === 1 && num(j.coordType, 2) === 0) ? lpt(B, p2.x, p2.y) : { x: x2, y: y2 };
          const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          const freq = (j.frequency !== undefined && j.frequency !== null) ? num(j.frequency, 0) : 0;
          const damp = (j.dampingRatio !== undefined && j.dampingRatio !== null) ? num(j.dampingRatio, 0.5) : (freq > 0 ? 0.5 : 0);
          jw = window.Box2D.Engine.addJoint(this.engine, {
            kind: 'distance', bodyA: A.body, bodyB: B.body,
            ax: la.x * PTW, ay: la.y * PTW, bx: lb.x * PTW, by: lb.y * PTW,
            length: len, frequency: freq, damping: damp, collideConnected: !!j.collideConnected
          });
        } else if (t === 2) {
          const key = A.name < B.name ? (A.name + '|' + B.name) : (B.name + '|' + A.name);
          if (seenWeld[key]) continue;
          seenWeld[key] = 1;
          jw = window.Box2D.Engine.addJoint(this.engine, {
            kind: 'weld', bodyA: A.body, bodyB: B.body,
            anchorX: (p1.x + p2.x) / 2, anchorY: (p1.y + p2.y) / 2,
            collideConnected: !!j.collideConnected,
            breakable: !!j.breakable, breakForce: num(j.breakForce, 0)
          });
        } else if (t === 3) {
          jw = window.Box2D.Engine.addJoint(this.engine, {
            kind: 'revolute', bodyA: A.body, bodyB: B.body,
            anchorX: p1.x, anchorY: p1.y,
            motor: !!j.motor, motorSpeed: num(j.motorSpeed, 0),
            maxTorque: Math.min(1e9, Math.max(1, num(j.maxTorque, 10000) * PTW2)),
            limit: !!j.limit, lower: num(j.lowerLimit, 0), upper: num(j.upperLimit, 0),
            collideConnected: !!j.collideConnected,
            meta: { baf: !!j.backAndForth, motor: !!j.motor, lo: num(j.lowerLimit, 0), hi: num(j.upperLimit, 0), ms: num(j.motorSpeed, 0) }
          });
        } else if (t === 4) {
          let axX = num(j.worldAxisX, 1), axY = num(j.worldAxisY, 0);
          const axL = Math.hypot(axX, axY) || 1;
          axX /= axL; axY /= axL;
          const lo = num(j.lowerLimit, 0) * PTW, hi = num(j.upperLimit, 0) * PTW;
          jw = window.Box2D.Engine.addJoint(this.engine, {
            kind: 'prismatic', bodyA: A.body, bodyB: B.body,
            anchorX: p1.x, anchorY: p1.y,
            axisX: axX, axisY: axY,
            motor: !!j.motor, motorSpeed: num(j.motorSpeed, 0) * PTW,
            maxForce: Math.min(1e9, Math.max(1, num(j.maxTorque, 10000) * PTW)),
            limit: !!j.limit, lower: lo, upper: hi,
            collideConnected: !!j.collideConnected,
            meta: { baf: !!j.backAndForth, motor: !!j.motor, lo: lo, hi: hi, ms: num(j.motorSpeed, 0) * PTW }
          });
        }
        if (jw) {
          jw.meta = jw.meta || null;
          this.jointList.push(jw);
          (A.joints = A.joints || []).push(jw);
          (B.joints = B.joints || []).push(jw);
        }
      }
    }

    _dropJointsOf(ent) {
      if (!ent || !ent.body) return;
      const keep = [];
      for (const j of this.jointList || []) {
        if (j._destroyed) continue;
        if (j.bodyA === ent.body || j.bodyB === ent.body) {
          try { window.Box2D.Composite.remove(this.engine.world, j); } catch (e) {}
          j._destroyed = true;
        } else keep.push(j);
      }
      this.jointList = keep;
      // also clean references on other ents
      for (const b of this.engine.world.bodies) {
        const oe = b.plugin && b.plugin.ent;
        if (oe && oe.joints) oe.joints = oe.joints.filter(x => !x._destroyed);
      }
      ent.joints = [];
    }

    _stressJoints(ent, dv) {
      if (!ent || !ent.joints || !ent.joints.length) return;
      for (const j of ent.joints.slice()) {
        if (!j || j._destroyed || !j.breakable) continue;
        // breakForce values: 1 (default) .. 1.25 etc -> impact speed threshold
        const limit = 130 + Math.max(0, Math.min(4, j.breakForce || 1)) * 90;
        if (dv > limit) {
          try { window.Box2D.Composite.remove(this.engine.world, j); } catch (e) {}
          j._destroyed = true;
          const p = this.getPos(ent);
          this._spawnParticles(p.x, p.y, [230, 215, 180], 4);
          Sound.sfx('wood_damage', 0.2);
        }
      }
      if (ent.joints.some(x => x._destroyed)) ent.joints = ent.joints.filter(x => !x._destroyed);
      this.jointList = (this.jointList || []).filter(x => !x._destroyed);
    }

    _updateJoints(dt) {
      for (const j of this.jointList || []) {
        if (j._destroyed) continue;
        const m = j.meta;
        if (!m || !m.baf || !m.motor) continue;
        const spd = Math.abs(m.ms) || (j.kind === 'prismatic' ? 20 : 1);
        if (j.kind === 'revolute') {
          const a = j.getJointAngle();
          if (a <= m.lo + 0.02) { if (j._dir !== 1) { j._dir = 1; j.setMotorSpeed(spd); } }
          else if (a >= m.hi - 0.02) { if (j._dir !== -1) { j._dir = -1; j.setMotorSpeed(-spd); } }
        } else if (j.kind === 'prismatic') {
          const t = j.getJointTranslation();
          if (t <= m.lo + 2) { if (j._dir !== 1) { j._dir = 1; j.setMotorSpeed(spd); } }
          else if (t >= m.hi - 2) { if (j._dir !== -1) { j._dir = -1; j.setMotorSpeed(-spd); } }
        }
      }
      // delayed destroy links (official joint type 5): when one endpoint dies, the linked object dies after delay
      if (this._pendingDestroys && this._pendingDestroys.length) {
        for (const pd of this._pendingDestroys) {
          pd.t -= dt;
          if (pd.t <= 0 && pd.ent && pd.ent.alive) this._destroy(pd.ent, pd.src || null);
        }
        this._pendingDestroys = this._pendingDestroys.filter(pd => pd.t > 0);
      }
    }

    /* ------------------------------------------------------------ collisions */
    _wake(ent) { if (ent && !ent.isStatic && ent.body && ent.alive) { try { ent.body.wake(); } catch (e) {} } }
    _wakeAround(ent) {
      if (!ent) return;
      const p = this.getPos(ent);
      const rc = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2) + 16;
      for (const body of this.engine.world.bodies) {
        const e = body.plugin && body.plugin.ent;
        if (!e || !e.alive || e.isStatic || e === ent) continue;
        if (e.kind !== 'block' && e.kind !== 'pig') continue;
        const q = this.getPos(e);
        const rr = rc + Math.max(e.radius || 0, (e.width || 0) / 2, (e.height || 0) / 2);
        if (Math.hypot(q.x - p.x, q.y - p.y) <= rr) { try { body.wake(); } catch (er) {} }
      }
    }

    _onCollisions(ev) {
      for (const pair of ev.pairs) {
        const a = pair.bodyA.plugin && pair.bodyA.plugin.ent;
        const b = pair.bodyB.plugin && pair.bodyB.plugin.ent;
        if (!a || !b) continue;
        const n = pair.collision.normal;
        const pa = pair.va || { x: 0, y: 0 }, pb = pair.vb || { x: 0, y: 0 };
        const dv = Math.abs((pa.x - pb.x) * n.x + (pa.y - pb.y) * n.y) * 60.0;
        // egg grenade detonates on any contact except with the bird that dropped it
        for (const [egg, other] of [[a, b], [b, a]]) {
          if (egg.kind === 'egg' && other.kind !== 'egg' && other !== egg.owner && !egg.exploded) {
            egg.exploded = true;
            const ep = this.getPos(egg);
            this.pendingExplosions.push({ x: ep.x, y: ep.y, defn: CD.blocks.EggGranade || { explosionRadius: 8, explosionForce: 15000, explosionDamage: 120, explosionDamageRadius: 4 }, source: egg, egg: true });
            this._destroy(egg, other);
          }
        }
        for (const [bird, other] of [[a, b], [b, a]]) {
          if (bird.kind === 'bird' && other.kind !== 'bird' && !bird.hit) {
            bird.hit = true;
            bird._collTime = 0;
            if (bird.specialty === 'BOMB' && !bird.used && this.state === 'flying' && bird._fuse == null && bird.body) bird._fuse = 1.5;
          }
        }
        if (dv <= 0) continue;
        // sounds
        if (dv > 75) {
          const bird = (a.kind === 'bird') ? a : (b.kind === 'bird' ? b : null);
          const other = bird ? (bird === a ? b : a) : a;
          if (bird && this.time - (bird._collT || -9) > 0.16) {
            bird._collT = this.time;
            Sound.sfx((bird.defn && bird.defn.collisionSound) || 'bird_01_collision', clamp(dv / 1500, 0.16, 0.42));
          }
          const sndEnt = (other && other.kind !== 'bird') ? other : null;
          if (sndEnt && this.time - (sndEnt._collT || -9) > 0.09) {
            sndEnt._collT = this.time;
            const mat = (CD.materials || {})[sndEnt.material] || {};
            const snd = (sndEnt.defn && sndEnt.defn.collisionSound) || mat.collisionSound;
            if (snd) Sound.sfx(snd, clamp(dv / 1800, 0.1, 0.42));
            else if (sndEnt.kind === 'ground' || sndEnt.material === 'immovable') Sound.sfx('ground_collision', clamp(dv / 2000, 0.08, 0.3));
          }
        }
        const impact = this._pairImpact(a, b, pa, pb);
        this._prepareDamage(a, b, dv, impact);
        this._prepareDamage(b, a, dv, impact);
        this._applyDamage(a, b, dv, impact);
        this._applyDamage(b, a, dv, impact);
      }
    }

    /* Breakable welds: stress check before damage so glued structures split on heavy hits. */
    _prepareDamage(target, source, dv, impact) {
      if (!target || target.kind === 'egg' || (source && source.kind === 'egg')) return;
      if (dv > 120) this._stressJoints(target, dv);
    }

    _pairImpact(a, b, vaIn, vbIn) {
      const ba = a && a.body, bb = b && b.body;
      if (!ba || !bb) return 0;
      const va = ba.isStatic ? { x: 0, y: 0 } : { x: (vaIn ? vaIn.x : ba.velocity.x) * 60, y: (vaIn ? vaIn.y : ba.velocity.y) * 60 };
      const vb = bb.isStatic ? { x: 0, y: 0 } : { x: (vbIn ? vbIn.x : bb.velocity.x) * 60, y: (vbIn ? vbIn.y : bb.velocity.y) * 60 };
      const ma = ba.isStatic ? 0 : (ba.mass || 0), mb = bb.isStatic ? 0 : (bb.mass || 0);
      const ws = Math.max(0.1, this.cam.zoom * (768 / H));
      const denom = PTW * ws;
      const isBird = (a.kind === 'bird') || (b.kind === 'bird');
      if (isBird) {
        const sa = Math.hypot(va.x, va.y), sb = Math.hypot(vb.x, vb.y);
        const pickA = (ma > 0 && (mb <= 0 || sa >= sb));
        return (pickA ? ma * sa : mb * sb) / denom;
      }
      const dpx = mb * vb.x - ma * va.x, dpy = mb * vb.y - ma * va.y;
      return Math.hypot(dpx, dpy) / denom;
    }

    _applyDamage(target, source, dv, impact) {
      if (!target || !target.alive) return;
      if (target.kind === 'egg' || (source && source.kind === 'egg')) return;
      const allowed = (target.kind === 'block' || target.kind === 'pig' || target.kind === 'egg' || (target.kind === 'static' && target.destructible));
      if (!allowed || (target.isStatic && !target.destructible)) return;
      if (dv <= 0 || !(impact > 0) || impact < 2) return;
      const dm = this._damageFactors(source);
      let mult = dm[0][target.material];
      if (mult === undefined || mult === null) mult = 1.0;
      if (mult <= 0) return;
      let raw = impact * mult;
      const vm = dm[1][target.material];
      if (vm && vm !== 1) raw *= vm;
      const def = Math.max(0, target.defence || 0);
      if (def > raw) return;
      const dmg = Math.floor(raw - def);
      if (dmg < 1) return;
      this._damage(target, dmg, source, true);
    }

    _damage(target, dmg, source, defended) {
      if (!target || !target.alive) return;
      if (target.kind === 'static' && !target.destructible) return;
      if (target.kind === 'ground') return;
      if (!defended) {
        dmg = dmg / (1 + 0.05 * Math.max(0, (target.defence || 1) - 1));
      }
      if (dmg <= 0.01) return;
      const preHp = target.hp;
      target.hp -= dmg;
      if (defended && target.kind === 'block' && source && source.kind !== 'bird') {
        target.score = (target.score || 0) + Math.floor(Math.min(dmg, Math.max(0, preHp))) * SCORE_DMG;
      }
      if (target.hp <= 0) { this._destroy(target, source); return; }
      target.hitFlash = 0.15;
      if (this.time - (target._dmgSfxT || -9) > 0.15 && dmg > 1.5) {
        target._dmgSfxT = this.time;
        const mat = (CD.materials || {})[target.material] || {};
        const snd = (target.defn && target.defn.damageSound) || mat.damageSound;
        if (snd) Sound.sfx(snd, 0.26);
      }
    }

    _destroy(ent, source) {
      if (!ent.alive) return;
      ent.alive = false;
      this.score += ent.score || 0;
      const p = this.getPos(ent);
      this._scorePop(p.x, p.y, ent.score || 0);
      const mat = (CD.materials || {})[ent.material] || {};
      if (ent.kind === 'pig') {
        this.pigs = this.pigs.filter(x => x !== ent);
        this.pigsLeft = this.pigs.length;
        this._spawnParticles(p.x, p.y, [120, 200, 60], 10);
        Sound.sfx(mat.destroyedSound || 'piglette_destroyed', 0.5);
      } else if (ent.kind === 'egg') {
        this.eggs = this.eggs.filter(x => x !== ent);
      } else {
        if (ent.kind === 'block') this.blocks = this.blocks.filter(x => x !== ent);
        const col = this._matColor(ent.material);
        this._spawnParticles(p.x, p.y, col, ent.material === 'rock' ? 12 : 9);
        const snd = (ent.defn && ent.defn.destroyedSound) || mat.destroyedSound;
        if (snd) Sound.sfx(snd, 0.42);
      }
      this._wakeAround(ent);
      if (ent.tnt && !ent.exploded) {
        ent.exploded = true;
        this.pendingExplosions.push({ x: p.x, y: p.y, defn: ent.defn, source: ent });
      }
      // delayed destroy links (official joint type 5)
      if (this.destroyLinks && this.destroyLinks.length) {
        for (const lk of this.destroyLinks) {
          if (lk.done) continue;
          if (lk.a === ent || lk.b === ent) {
            lk.done = true;
            const other = lk.a === ent ? lk.b : lk.a;
            if (other && other.alive) this._pendingDestroys.push({ ent: other, t: lk.delay, src: ent });
          }
        }
      }
      this._dropJointsOf(ent);
      if (ent.body) { try { Composite.remove(this.engine.world, ent.body); } catch (e) {} }
      ent.body = null;
    }

    _matColor(matName) {
      switch (matName) {
        case 'wood': case 'BP_wood': return [205, 150, 80];
        case 'rock': case 'metal': return [150, 150, 155];
        case 'light': return [170, 225, 245];
        case 'extras': return [220, 200, 160];
        case 'piglette': return [120, 200, 70];
        case 'immovableFragile': return [200, 190, 170];
        default: return [210, 195, 170];
      }
    }

    _scorePop(wx, wy, amount) {
      if (!amount) return;
      this.scorePops.push({ x: wx, y: wy - 10, text: String(amount), t: 0, life: 0.95 });
    }

    _spawnParticles(wx, wy, color, n) {
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = 50 + Math.random() * 210;
        this.particles.push({
          x: wx, y: wy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 60,
          life: 0.35 + Math.random() * 0.5, max: 0.85, color: color, r: 2.5 + Math.random() * 3.5, rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 12
        });
      }
    }

    _drainExplosions() {
      let guard = 0;
      while (this.pendingExplosions.length && guard++ < 100) {
        const list = this.pendingExplosions.splice(0, this.pendingExplosions.length);
        for (const e of list) this._explodeAt(e.x, e.y, e.defn, e.source);
      }
    }

    _explodeAt(wx, wy, defn, source) {
      defn = defn || {};
      const freeR = Math.max(1, num(defn.explosionRadius, 8)) * PTW;
      let dmgUnits = num(defn.explosionDamageRadius, 0);
      if (!(dmgUnits > 0)) dmgUnits = num(defn.explosionRadius, 8);
      const dmgR = Math.max(1, dmgUnits) * PTW;
      const damage = num(defn.explosionDamage, 150);
      const force = num(defn.explosionForce, 15000);
      const rad = Math.max(freeR, dmgR);
      this.explosions.push({ x: wx, y: wy, r: rad, t: 0, life: 0.5, seed: Math.random() * 0.7 });
      this._spawnParticles(wx, wy, [255, 170, 60], 22);
      this._spawnParticles(wx, wy, [255, 235, 150], 12);
      this.shake = Math.max(this.shake || 0, clamp(rad / 40, 2, 10));
      if (source && source.kind === 'egg') Sound.sfx('special_egg_explosion', 0.55);
      else if (!(source && source.kind === 'bird')) Sound.sfx('tnt_box_explodes', 0.6);
      const bodies = this.engine.world.bodies.slice();
      const fmag = clamp(Math.abs(force) / 1400, 4, 20);
      for (const body of bodies) {
        const ent = body.plugin && body.plugin.ent;
        if (!ent || ent === source || !ent.alive) continue;
        if (ent.kind === 'ground') continue;
        const targetable = ent.kind === 'block' || ent.kind === 'pig' || (ent.kind === 'static' && ent.destructible) || ent.kind === 'bird';
        if (!targetable) continue;
        if (ent.isStatic && !ent.destructible) continue;
        const dx = body.position.x - wx, dy = body.position.y - wy;
        const d = Math.hypot(dx, dy);
        if (d > rad) continue;
        if (!ent.isStatic && ent.body && d <= freeR && ent.kind !== 'bird') {
          this._wake(ent);
          if (d > 1e-3) {
            const falloff = 1 - d / freeR;
            const spd = fmag * falloff;
            Body.setVelocity(body, { x: body.velocity.x + (dx / d) * spd, y: body.velocity.y + (dy / d) * spd });
          }
        }
        if (damage > 0 && d <= dmgR && ent.kind !== 'bird') {
          const falloff = Math.max(0.06, 1 - d / dmgR);
          this._damage(ent, damage * falloff, source);
        }
      }
    }

    /* ---------------------------------------------------------------- input */
    pointerDown(sx, sy, btn) {
      this.mouse.x = sx; this.mouse.y = sy;
      if (this.tutorial) { if (this.tutorial.t > 0.22) { this.tutorial.t = 0; this._dismissTutorial(); } return; }
      if (this.result) { this._hit(this.resultButtons, sx, sy); return; }
      if (this.paused) { this._hit(this.pauseButtons, sx, sy); return; }
      if (btn === 2 || btn === 1) {
        this.panDrag = { sx: sx, sy: sy, ox: this.panX, oy: this.panY };
        return;
      }
      if (btn !== undefined && btn !== 0) return;
      if (this._inRect(sx, sy, this.btnPause)) { this.paused = true; this._buildPauseButtons(); return; }
      if (this._inRect(sx, sy, this.btnRestart)) { Sound.sfx('menu_select', 0.3); this.app.startClassicLevel(this.key); return; }
      if (this.state === 'aim' && this.activeBird) {
        const a = this.w2s(this.sling.x, this.sling.y);
        if (Math.hypot(sx - a[0], sy - a[1]) < 210) {
          this.dragging = true;
          this._updateDrag(sx, sy);
        }
      } else if (this.state === 'flying' && this.activeBird) {
        this._activateSpecial();
      }
    }
    pointerMove(sx, sy) {
      this.mouse.x = sx; this.mouse.y = sy;
      if (this.panDrag) {
        const pd = this.panDrag;
        this.panX = pd.ox - (sx - pd.sx) / this.cam.zoom;
        this.panY = pd.oy - (sy - pd.sy) / this.cam.zoom;
        return;
      }
      if (this.dragging) this._updateDrag(sx, sy);
    }
    pointerUp(sx, sy, btn) {
      if (this.panDrag) { this.panDrag = null; return; }
      if (this.dragging) { this.dragging = false; this._launch(); }
    }
    wheel(delta) {
      if (this.paused || this.result || this.tutorial) return;
      const d = clamp(delta, -300, 300);
      this.zoomMul = clamp(this.zoomMul * Math.pow(1.12, -d / 100), 0.55, 1.55);
    }
    handleKey(k) {
      if (this.tutorial) {
        if (k === ' ' || k === 'Enter' || k === 'Escape') { if (this.tutorial.t > 0.2) this._dismissTutorial(); }
        return;
      }
      if (k === 'Escape') {
        if (this.result) { this.app.backToClassicLevels(); return; }
        this.paused = !this.paused;
        if (this.paused) this._buildPauseButtons();
        return;
      }
      if (k === 'r' || k === 'R') { this.app.startClassicLevel(this.key); return; }
      if (this.paused) return;
      if (k === 'c' || k === 'C') { this.panX = 0; this.panY = 0; this.zoomMul = 1; }
      if (k === ' ') this._activateSpecial();
      const step = 90 / this.cam.zoom;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.panX -= step;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') this.panX += step;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') this.panY -= step;
      if (k === 'ArrowDown' || k === 's' || k === 'S') this.panY += step;
    }
    _inRect(x, y, r) { return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
    _hit(buttons, sx, sy) {
      if (!buttons) return;
      for (const b of buttons) if (this._inRect(sx, sy, b)) { b.cb(); return; }
    }

    _updateDrag(sx, sy) {
      const m = this.s2w(sx, sy);
      const rx = m[0] - this.sling.x, ry = m[1] - this.sling.y;
      this.dragRaw = { x: rx, y: ry };
      const n = Math.hypot(rx, ry);
      let vx = rx, vy = ry;
      if (n > SHOOT_MAX) { vx = rx / n * SHOOT_MAX; vy = ry / n * SHOOT_MAX; }
      this.dragVec = { x: vx, y: vy };
      this._updateAimDots();
    }

    _updateAimDots() {
      this.aimDots = [];
      const raw = this.dragRaw || { x: 0, y: 0 };
      const rawN = Math.hypot(raw.x, raw.y);
      if (rawN <= SHOOT_MIN) return;
      const power = clamp((rawN / PTW) * POWER_MODIFIER, MIN_POWER, MAX_POWER);
      const speed = power * LAUNCH_IMPULSE * PTW;
      let px = this.sling.x + this.dragVec.x, py = this.sling.y + this.dragVec.y;
      let vx = (-raw.x / rawN) * speed, vy = (-raw.y / rawN) * speed;
      const dt = 1 / 60;
      let nextDot = 0, tAcc = 0;
      for (let i = 0; i < 150 && this.aimDots.length < AIM_MAX_DOTS; i++) {
        vy += GRAV_PX * dt;
        px += vx * dt; py += vy * dt; tAcc += dt;
        if (tAcc >= nextDot) { this.aimDots.push({ x: px, y: py }); nextDot += AIM_DOT_STEP; }
        if (py > 10) break;
      }
    }

    _launch() {
      const b = this.activeBird;
      if (!b) return;
      const raw = this.dragRaw || { x: 0, y: 0 };
      const rawN = Math.hypot(raw.x, raw.y);
      this.aimDots = [];
      if (rawN <= SHOOT_MIN || !isFinite(rawN)) {
        this.dragVec = { x: 0, y: 0 }; this.dragRaw = { x: 0, y: 0 };
        return;
      }
      const bx = this.sling.x + this.dragVec.x, by = this.sling.y + this.dragVec.y;
      const body = Bodies.circle(bx, by, Math.max(1, b.radius), {
        density: b.density, friction: b.friction, frictionStatic: Math.max(0.6, b.friction),
        restitution: b.restitution, angle: Math.atan2(-raw.y, -raw.x)
      });
      body.plugin = { ent: b };
      b.body = body; b.isStatic = false; b._collTime = null; b.hit = false; b.used = false; b._fuse = null;
      Composite.add(this.engine.world, body);
      const power = clamp((rawN / PTW) * POWER_MODIFIER, MIN_POWER, MAX_POWER);
      const speedPx = power * LAUNCH_IMPULSE * PTW;
      const dirx = -raw.x / rawN, diry = -raw.y / rawN;
      Body.setVelocity(body, { x: dirx * speedPx / 60, y: diry * speedPx / 60 });
      Body.setAngularVelocity(body, 0);
      b.shot = true; b._launched = true; b.resting = false;
      this.state = 'flying';
      this.flyTimer = 0; this.usedSpecial = false; this.birdSettle = 0;
      this.dragVec = { x: 0, y: 0 }; this.dragRaw = { x: 0, y: 0 };
      Sound.sfx((b.defn && b.defn.launchSound) || 'bird_01_flying', 0.45);
      this.trailPts = [{ x: bx, y: by }];
      this._lastTrailX = bx; this._lastTrailY = by;
    }

    _activateSpecial() {
      const b = this.activeBird;
      if (!b || b.used || !b.body || this.state !== 'flying') return;
      const sp = b.specialty;
      if (!sp) return;
      const defn = b.defn || {};
      const p = this.getPos(b);
      const wx = p.x, wy = p.y;
      const vel = b.body.velocity;
      const sdef = b.extra && b.extra.sounds ? b.extra.sounds : defn;
      if ((sp === 'PUFFER' || sp === 'GLOBE') && !b.inflated) {
        // Orange bird (GlobeBird): first tap inflates, second bursts
        b.inflated = true;
        const baseR = num(defn.radius, 0.85);
        const k = 3.2;
        b.radius *= k; Body.scale(b.body, k, k); Body.setDensity(b.body, 1.2);
        b.visScale *= k; b.inflateSprite = defn.spriteSpecial || 'BIRD_PUFFER_2';
        Sound.sfx(defn.specialSound || 'globe_special', 0.45);
        return;
      }
      b.used = true;
      Sound.sfx(sdef.specialSound || defn.specialSound || '', 0.45);
      if (sp === 'BOMB') {
        this._explodeAt(wx, wy, Object.assign({ explosionRadius: 8, explosionDamage: 200, explosionDamageRadius: 4, explosionForce: 22000 }, defn), b);
        // official: the bomb bird is removed by its own blast
        b.used = true; b.alive = false; b.hit = true;
        if (b.body) { try { Composite.remove(this.engine.world, b.body); } catch (e) {} b.body = null; }
      } else if (sp === 'CLUSTER_BOMB' || sp === 'CLUSTER_BOMB_EXPLODE') {
        const speed = Math.max(Math.hypot(vel.x, vel.y), 4);
        const ang = Math.atan2(vel.y, vel.x);
        const clones = [];
        for (const da of [-0.24, 0.24]) {
          const nb = {
            kind: 'bird', name: b.name + '_split', defName: b.defName, defn: b.defn,
            sprite: b.sprite, specialty: '', radius: b.radius * 0.86, density: b.density,
            friction: b.friction, restitution: b.restitution, material: b.material,
            hp: 1e9, maxHp: 1e9, alive: true, used: true, hit: false, body: null,
            visScale: b.visScale, shot: true, _launched: true, extra: { dm: b.extra.dm, sn: null, sounds: b.extra.sounds }
          };
          const body = Bodies.circle(wx, wy, nb.radius, { density: nb.density, friction: nb.friction, restitution: nb.restitution });
          body.plugin = { ent: nb };
          nb.body = body; Composite.add(this.engine.world, body);
          Body.setVelocity(body, { x: Math.cos(ang + da) * speed, y: Math.sin(ang + da) * speed });
          clones.push(nb);
        }
        this.splitBirds = clones;
      } else if (sp === 'BOOST') {
        // official: impulse along current velocity with boostForce (-925 * 0.05 * mass -> +46.25 units/s)
        const vi = { x: vel.x * 60, y: vel.y * 60 };
        const spd = Math.hypot(vi.x, vi.y);
        if (spd > 1) {
          const add = 46.25 * PTW; // 925 px/s
          Body.setVelocity(b.body, { x: (vi.x + vi.x / spd * add) / 60, y: (vi.y + vi.y / spd * add) / 60 });
        }
        b.boostSprite = 'BIRD_YELLOW_SPECIAL';
        this._spawnParticles(wx, wy, [255, 230, 120], 10);
        this.trailPts.push({ x: wx, y: wy });
      } else if (sp === 'GRENADE') {
        // Matilda (BasicBird2): drops one explosive egg (official: radius = bird radius, 100 units/s downward)
        const eggDef = CD.blocks.EggGranade || { explosionRadius: 10, explosionForce: 10000, explosionDamage: 400, explosionDamageRadius: 8 };
        const r = Math.max(15, b.radius);
        const ent = { kind: 'egg', name: '__egg', defn: eggDef, defName: 'EggGranade', sprite: 'DROPPABLE_EGG', material: 'immovable', radius: r, width: r * 2, height: r * 2, hp: 1e9, maxHp: 1e9, alive: true, exploded: false, score: 0, shapeKind: 'circle', owner: b, timer: 5.0 };
        const body = Bodies.circle(wx, wy + b.radius * 2, r, { density: b.density, friction: b.friction, restitution: b.restitution, angle: p.ang });
        body.plugin = { ent: ent }; ent.body = body; ent.isStatic = false; Composite.add(this.engine.world, body);
        Body.setVelocity(body, { x: 0, y: 100 * PTW / 60 });
        this.eggs.push(ent);
        b.eggSprite = 'BIRD_GREEN_SPECIAL';
        // official small forward/upward impulse for the bird
        Body.setVelocity(b.body, { x: (vel.x * 60 + 37) / 60, y: (vel.y * 60 - 74) / 60 });
      } else if (sp === 'BOOMERANG') {
        // official boomerang physics: constant horizontal acceleration -2.5*vx0 and upward lift while falling
        const vx = vel.x * 60, vy = vel.y * 60;
        const vxu = vx / PTW, vyu = vy / PTW;
        b.boomerang = true; b.boomT = 0;
        b.boomAX = -2.5 * vx; // px/s^2
        const yCoeff = (Math.abs(vxu) > 1e-3) ? Math.max(0, 2 - Math.min(Math.abs(vyu / vxu), 2)) : 0;
        b.boomAY = -350 * yCoeff; // px/s^2 (upward while falling)
        b.boomSprite = 'BIRD_BOOMERANG_SPECIAL';
      } else if (sp === 'SOUND') {
        // official Seasons red bird: battle cry (audio only, no physics push)
        this.rings = this.rings || [];
        this.rings.push({ x: wx, y: wy, r: 5 * PTW, t: 0 });
        this._spawnParticles(wx, wy, [255, 255, 255], 6);
      } else if (sp === 'BUBBLES') {
        // Pink bird: inflates nearby pigs/blocks with floaty bubbles for 3s
        const R = 7 * PTW;
        this.bubbles.push({ x: wx, y: wy, r: R, t: 0, life: 3.0 });
        for (const body of this.engine.world.bodies.slice()) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || !ent.alive || ent.isStatic || ent === b || ent.kind === 'bird') continue;
          if (ent.kind !== 'block' && ent.kind !== 'pig') continue;
          const dx = body.position.x - wx, dy = body.position.y - wy;
          const d = Math.hypot(dx, dy);
          if (d > R) continue;
          ent.floatT = 3.0;
          this._wake(ent);
          Body.setVelocity(body, { x: body.velocity.x, y: body.velocity.y - 5.5 });
        }
      } else if (sp === 'PUFFER' || sp === 'GLOBE') {
        const g2 = { explosionRadius: 8, explosionDamage: 0, explosionDamageRadius: 1, explosionForce: 45000 };
        this._explodeAt(wx, wy, g2, b);
      } else {
        // unknown specialty: give a tiny nudge of white particles so feedback still appears
        this._spawnParticles(wx, wy, [255, 255, 255], 5);
      }
    }

    /* --------------------------------------------------------------- update */
    update(dt) {
      this.time += dt;
      if (this.tutorial) { this.tutorial.t += dt; return; }
      // boomerang bird (official): constant horizontal acceleration + lift while falling + spin
      for (const fb of [this.activeBird].concat(this.splitBirds || [])) {
        if (!fb || !fb.boomerang || !fb.body || !fb.alive) continue;
        const vi = { x: fb.body.velocity.x * 60, y: fb.body.velocity.y * 60 };
        let nvx = vi.x, nvy = vi.y;
        if (vi.x >= -1000 && vi.x <= 1000) nvx = vi.x + fb.boomAX * dt;
        if (vi.y > 100) nvy = vi.y + fb.boomAY * dt;
        Body.setVelocity(fb.body, { x: nvx / 60, y: nvy / 60 });
        const wMax = 20 / 60;
        const cur = fb.body.angularVelocity;
        if (cur < wMax) Body.setAngularVelocity(fb.body, Math.min(wMax, cur + (20 * dt) / 60));
      }
      // bird-to-slingshot entry animation (official 1s arc + 2pi spin)
      if (this.state === 'enter' && this.birdEnter) {
        const e = this.birdEnter;
        e.t += dt;
        if (e.t >= e.dur) {
          this.birdEnter = null;
          if (this.activeBird) this.activeBird.rot = 0;
          this.state = 'aim';
        }
      }
      if (this.score !== this._lastScore) { if (this.score > this._lastScore) this.scorePulse = 1; this._lastScore = this.score; }
      if (this.scorePulse > 0) this.scorePulse = Math.max(0, this.scorePulse - dt * 3.2);
      if (Math.abs(this.score - this.scoreShown) > 0.5) this.scoreShown += (this.score - this.scoreShown) * Math.min(1, dt * 12);
      else this.scoreShown = this.score;
      if (this.result) { this._updateResult(dt); return; }
      this.pauseT = clamp(this.pauseT + (this.paused ? 1 : -1) * dt * 5, 0, 1);
      if (this.paused) return;
      dt = Math.min(dt, 0.05);
      if (this._fuse != null) {
        this._fuse -= dt;
        if (this._fuse <= 0 && this.activeBird && this.state === 'flying' && !this.activeBird.used) this._activateSpecial();
      }
      // bird drag after first collision (official 3s timer)
      for (const b of this.birds.concat(this.splitBirds || [])) {
        if (!b || b._collTime == null || b._dragSet) continue;
        b._collTime += dt;
        if (b._collTime >= 3.0 && b.body && b.alive) { b.body.setDamping(DEFAULT_DRAG); b._dragSet = true; }
      }
      // fused bomb bird
      for (const b of this.birds.concat(this.splitBirds || [])) {
        if (b && b._fuse != null && !b.used && b.body) {
          b._fuse -= dt;
          if (b._fuse <= 0 && this.activeBird === b && this.state === 'flying') this._activateSpecial();
        }
      }
      // floating bubble effect
      for (const bb of this.bubbles) bb.t += dt;
      this.bubbles = this.bubbles.filter(bb => bb.t < bb.life);
      for (const ent of this.blocks.concat(this.pigs)) {
        if (ent && ent.floatT > 0 && ent.alive && ent.body && !ent.isStatic) {
          ent.floatT -= dt;
          Body.setVelocity(ent.body, { x: ent.body.velocity.x, y: ent.body.velocity.y - 22 * dt * 60 * dt });
        }
      }
      // physics step (fixed 1/60 inside Engine.update)
      Engine.update(this.engine, 1000 / 60);
      this._updateJoints(Math.min(dt, 0.05));
      this._drainExplosions();
      // egg grenades: 5s fuse / detonate when timer expires
      for (const egg of this.eggs.slice()) {
        if (!egg.alive || egg.exploded) continue;
        egg.timer -= dt;
        if (egg.timer <= 0) {
          egg.exploded = true;
          const ep = this.getPos(egg);
          this.pendingExplosions.push({ x: ep.x, y: ep.y, defn: egg.defn || CD.blocks.EggGranade || {}, source: egg, egg: true });
          this._destroy(egg, null);
          this._drainExplosions();
        }
      }
      // record flight trail
      if (this.state === 'flying' && this.activeBird && this.activeBird.body) {
        const p = this.getPos(this.activeBird);
        if (Math.hypot(p.x - this._lastTrailX, p.y - this._lastTrailY) > 80) {
          this.trailPts.push({ x: p.x, y: p.y });
          this._lastTrailX = p.x; this._lastTrailY = p.y;
        }
      }
      // particles / pops
      for (const pt of this.particles) {
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 420 * dt; pt.life -= dt;
        pt.rot += pt.vr * dt;
      }
      this.particles = this.particles.filter(pt => pt.life > 0);
      for (const sp of this.scorePops) sp.t += dt;
      this.scorePops = this.scorePops.filter(sp => sp.t < sp.life);
      for (const ex of this.explosions) ex.t += dt;
      this.explosions = this.explosions.filter(ex => ex.t < ex.life);
      if (this.rings) {
        for (const r of this.rings) r.t += dt;
        this.rings = this.rings.filter(r => r.t < 0.45);
      }
      // pig blinking + damage flash timers
      for (const pg of this.pigs) {
        if (pg.hitFlash > 0) pg.hitFlash -= dt;
        if (pg.blinkT > 0) { pg.blinkT -= dt; }
        else if (pg.blinking > 0) { pg.blinking -= dt; if (pg.blinking <= 0) pg.blinkT = 1.8 + Math.random() * 2.6; }
        else { pg.blinking = 0.14; }
      }
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
      // camera
      this._updateCamera(dt);
      // state machine
      this._checkState(dt);
    }

    _updateCamera(dt) {
      if (this.state === 'flying') {
        this._flyCamT = Math.min(1, (this._flyCamT || 0) + dt * 2.2);
      } else {
        this._flyCamT = Math.max(0, (this._flyCamT || 0) - dt * 2.6);
      }
      const f = this._flyCamT || 0;
      const ease = f * f * (3 - 2 * f);
      const aimZoom = this.cam.baseZoom * this.zoomMul;
      const flyZoom = Math.max(this.cam.flightZoom, this.cam.minWorldScale) * this.zoomMul;
      // follow flying bird position (clamped to level limits)
      let followX = this.cam.castleX, followY = this.cam.castleY;
      const b = this.activeBird;
      const bodies = (this.state === 'flying') ? [b].concat(this.splitBirds || []) : [];
      if (bodies.length && b && b.body) {
        let sx = 0, sy = 0, n = 0;
        for (const bb of bodies) { if (bb && bb.body && bb.alive) { const p = bb.body.position; sx += p.x; sy += p.y; n++; } }
        if (n) {
          const px = sx / n, py = sy / n;
          followX = lerp(this.cam.castleX, px + 70, 0.78);
          followY = lerp(this.cam.castleY, py, 0.62);
        }
      }
      const zoom = lerp(aimZoom, flyZoom, ease);
      let tx = lerp(this.cam.baseX, followX, ease);
      let ty = lerp(this.cam.baseY, followY, ease);
      // clamp inside camera limits so level edges never show emptiness
      const lim = this.cam.limits;
      if (lim) {
        const halfW = W / 2 / zoom, halfH = H / 2 / zoom;
        if (lim.right - lim.left > halfW * 2) tx = clamp(tx, lim.left + halfW, lim.right - halfW);
        else tx = (lim.left + lim.right) / 2;
        if (lim.bottom - lim.top > halfH * 2) ty = clamp(ty, lim.top + halfH, lim.bottom - halfH);
        else ty = (lim.top + lim.bottom) / 2;
        ty = Math.min(ty, halfH - 24); // never show above top of world too far
      }
      const k = Math.min(1, dt * (this.state === 'flying' ? 5.0 : 4.2));
      this.cam.zoom += (zoom - this.cam.zoom) * Math.min(1, dt * 3.6);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
    }

    _checkState(dt) {
      if ((this.state === 'aim' || this.state === 'flying') && this.pigsLeft <= 0) {
        this.state = 'won'; this.endTimer = 0; this.winBonusQueue = null; return;
      }
      if (this.state === 'won') {
        this.endTimer += dt;
        if (!this.winBonusQueue) this._initWinBonus();
        if (this.winBonusQueue.length && this.endTimer >= this.nextWinPopT) {
          const b = this.winBonusQueue.shift();
          const px = b.extra.ox, py = b.extra.oy - 26;
          this.winPops.push({ x: px, y: py, t: 0, score: SCORE_BIRD });
          this.score += SCORE_BIRD;
          Sound.sfx('star_collect', 0.35);
          this.lastWinPopT = this.endTimer; this.nextWinPopT = this.endTimer + 0.45;
        }
        for (const p of this.winPops) p.t += dt;
        this.winPops = this.winPops.filter(p => p.t < 1.05);
        const waitDone = Math.max(1.4, this.lastWinPopT + 0.6);
        if (!this.result && this.endTimer > waitDone && !this.winBonusQueue.length) this._finish(true);
        return;
      }
      if (this.state === 'lost') {
        this.endTimer += dt;
        if (!this.result && this.endTimer > 1.4) this._finish(false);
        return;
      }
      if (this.state !== 'flying') return;
      this.flyTimer += dt;
      const b = this.activeBird;
      let done = false, offscreen = false;
      const flying = [b].concat(this.splitBirds || []).filter(x => x && x.body && x.alive);
      if (!b || !b.body) { done = true; offscreen = true; }
      else {
        const p = this.getPos(b);
        let maxSpd = 0, anyIn = false;
        for (const fb of flying) {
          const q = this.getPos(fb);
          const sp = Math.hypot(fb.body.velocity.x, fb.body.velocity.y) * 60;
          if (sp > maxSpd) maxSpd = sp;
          if (q.x > this.cam.minx - 560 && q.x < this.cam.maxx + 560 && q.y > this.cam.miny - 700 && q.y < this.cam.maxy + 560) anyIn = true;
        }
        if (!anyIn) { done = true; offscreen = true; }
        else if (this.flyTimer > 1.1 && maxSpd < 28) {
          this.birdSettle += dt;
          if (this.birdSettle > 1.4) done = true;
        } else this.birdSettle = 0;
        if (!done && this.flyTimer > 9) done = true;
      }
      if (this.pigsLeft <= 0) { this.state = 'won'; this.endTimer = 0; return; }
      if (done) this._endTurn(offscreen);
    }

    _endTurn(offscreen) {
      if (this.splitBirds && this.splitBirds.length) {
        for (const nb of this.splitBirds) if (nb.body) { try { Composite.remove(this.engine.world, nb.body); } catch (e) {} }
        this.splitBirds = [];
      }
      for (const egg of this.eggs) {
        if (egg && egg.alive && !egg.exploded) {
          egg.exploded = true;
          const ep = this.getPos(egg);
          this.pendingExplosions.push({ x: ep.x, y: ep.y, defn: egg.defn || CD.blocks.EggGranade || {}, source: egg, egg: true });
          this._destroy(egg, null);
        }
      }
      this._drainExplosions();
      this.eggs = [];
      const used = this.activeBird;
      if (used) { used.resting = true; if (used.body && offscreen) { try { Composite.remove(this.engine.world, used.body); } catch (e) {} used.body = null; } }
      if (this.pigsLeft <= 0) { this.state = 'won'; this.endTimer = 0; this.winBonusQueue = null; return; }
      const next = this.birdIndex + 1;
      if (next < this.birds.length) {
        this._startBird(next);
      } else {
        this.state = 'lost'; this.endTimer = 0;
      }
    }

    _initWinBonus() {
      this.winBonusQueue = this.birds.slice(this.birdIndex + 1).filter(b => b && !b._launched);
      this.nextWinPopT = 0.25;
      this.winPops = [];
      this.lastWinPopT = 0;
      this.usedSpecial = true;
    }

    _finish(won) {
      this.score += 0;
      const st = (CD.stars || {})[this.key] || { silverScore: 30000, goldScore: 45000 };
      const stars = won ? (this.score >= st.goldScore ? 3 : (this.score >= st.silverScore ? 2 : 1)) : 0;
      const prev = (this.app && this.app.classicSave && this.app.classicSave[this.key]) || null;
      const oldBest = prev && prev.score ? prev.score : 0;
      this.result = {
        won: won, score: this.score, stars: stars, oldBest: oldBest, newHighscore: won && this.score > oldBest,
        t: 0, starShown: [false, false, false], starAge: [9, 9, 9], sparks: []
      };
      if (won && this.app && this.app.recordClassicResult) this.app.recordClassicResult(this.key, this.score, stars);
      Sound.sfx(won ? 'level_complete' : 'level_failed', 0.5);
      this.resultButtons = [];
      const ws = H / 768;
      const by = H * 0.86, sp = 150 * ws, bw = 96 * ws, bh = 96 * ws;
      const items = won
        ? [['BUTTON_MENU', () => this.app.backToClassicLevels()], ['BUTTON_RESTART', () => this.app.startClassicLevel(this.key)], ['BUTTON_NEXTLEVEL', () => this.app.nextClassicLevel(this.key)]]
        : [['BUTTON_MENU', () => this.app.backToClassicLevels()], ['BUTTON_RESTART', () => this.app.startClassicLevel(this.key)]];
      const n = items.length;
      for (let i = 0; i < n; i++) {
        const cx = W / 2 + (i - (n - 1) / 2) * sp;
        const spr = Bank.has(items[i][0]) ? items[i][0] : null;
        this.resultButtons.push({ x: cx - bw / 2, y: by - bh / 2, w: bw, h: bh, cx: cx, cy: by, sprite: spr, cb: items[i][1] });
      }
    }

    _buildPauseButtons() {
      this.pauseButtons = [];
      const ws = H / 768, by = H * 0.57, sp = 150 * ws, bw = 96 * ws, bh = 96 * ws;
      const items = [['BUTTON_RESUME', () => { this.paused = false; }], ['BUTTON_RESTART', () => this.app.startClassicLevel(this.key)], ['BUTTON_MENU', () => this.app.backToClassicLevels()]];
      for (let i = 0; i < items.length; i++) {
        const cx = W / 2 + (i - 1) * sp;
        const spr = Bank.has(items[i][0]) ? items[i][0] : null;
        this.pauseButtons.push({ x: cx - bw / 2, y: by - bh / 2, w: bw, h: bh, cx: cx, cy: by, sprite: spr, cb: items[i][1] });
      }
    }

    _updateResult(dt) {
      const r = this.result;
      r.t += dt;
      const ws = H / 768;
      if (r.won) {
        for (let i = 0; i < 3; i++) {
          r.starAge[i] += dt;
          const th = 0.45 + i * 0.55;
          if (r.stars > i && r.t >= th && !r.starShown[i]) {
            r.starShown[i] = true; r.starAge[i] = 0;
            Sound.sfx('star_' + (i + 1), 0.55);
          }
        }
      }
    }

    /* ---------------------------------------------------------------- draw */
    _drawSpriteCentered(ctx, r, sx, sy, ang, scale, fit) {
      ctx.save();
      ctx.translate(sx, sy);
      if (ang) ctx.rotate(ang);
      const k = (fit || 1) * scale;
      ctx.drawImage(r.canvas, -r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k);
      ctx.restore();
    }

    _drawSling(ctx, part) {
      const a = this.w2s(this.slingAnchor.x, this.slingAnchor.y);
      const sc = this.cam.zoom;
      const name = part === 'back' ? 'SLING_SHOT_01_BACK' : 'SLING_SHOT_01_FRONT';
      const r = Bank.getSprite(name);
      if (!r) return;
      // raw classic pivot: anchor lands on the fork point
      ctx.drawImage(r.canvas, a[0] - r.ax * sc, a[1] - r.ay * sc, r.w * sc, r.h * sc);
    }

    _bandPoints(name) {
      // fork tip positions relative to sling anchor (measured from the official sprites)
      const a = this.w2s(this.slingAnchor.x, this.slingAnchor.y);
      const sc = this.cam.zoom;
      if (name === 'back') return [a[0] - 12 * sc, a[1] - 24 * sc];
      return [a[0] + 12 * sc, a[1] - 25 * sc];
    }

    _drawBands(ctx) {
      if (this.state !== 'aim' && this.state !== 'enter') return;
      if (this.state === 'enter' && this.birdEnter && this.birdEnter.t < 0.85) return;
      const b = this.activeBird;
      if (!b) return;
      const bp = this._birdScreenPos();
      const p1 = this._bandPoints('back'), p2 = this._bandPoints('front');
      const sc = this.cam.zoom;
      // back band from back fork tip to bird
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3b2412';
      ctx.lineWidth = Math.max(4, 11 * sc);
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(bp[0] - 8 * sc, bp[1] + 2 * sc); ctx.stroke();
      ctx.strokeStyle = '#5a3a1e';
      ctx.lineWidth = Math.max(3, 7 * sc);
      ctx.beginPath(); ctx.moveTo(p2[0], p2[1]); ctx.lineTo(bp[0] + 8 * sc, bp[1] + 2 * sc); ctx.stroke();
      ctx.restore();
    }

    _birdScreenPos() {
      // screen position of the active bird while aiming / entering
      const b = this.activeBird;
      if (!b) return [0, 0];
      if (this.state === 'aim') {
        return this.w2s(this.sling.x + this.dragVec.x, this.sling.y + this.dragVec.y);
      }
      if (this.state === 'enter' && this.birdEnter) {
        const e = this.birdEnter;
        const k = clamp(e.t / e.dur, 0, 1);
        // cubic ease along x, sine arc for y (official animateBirdToSlingshot)
        const x = lerp(e.sx, e.ex, k);
        const y = lerp(e.sy, e.ey, k) - Math.sin(Math.PI * k) * Math.abs(e.height > 0 ? e.height : (this.sling.y - e.sy) * 1.2);
        return this.w2s(x, y);
      }
      return this.w2s(this.sling.x, this.sling.y);
    }

    /* Uniform visual scale: bird art is drawn at about 1.35x its physics diameter
       (verified against the official sprites: Red 46px vs radius 0.85u etc.). */
    _birdScale(b, sprName) {
      const base = Bank.getSprite(b.defn.sprite || b.sprite) || Bank.getSprite(sprName);
      if (!base) return 1;
      let k = (b.radius * 2 * 1.35) / Math.max(1, Math.max(base.w, base.h));
      if (sprName !== b.defn.sprite && sprName !== b.sprite) {
        const cur = Bank.getSprite(sprName);
        if (cur) k = (b.radius * 2 * 1.35) / Math.max(1, Math.max(cur.w, cur.h));
      }
      return k;
    }

    _drawSlingBird(ctx) {
      const b = this.activeBird;
      if (!b) return;
      const bp = this._birdScreenPos();
      const sc = this.cam.zoom;
      let ang = 0;
      if (this.state === 'enter' && this.birdEnter) {
        ang = (this.birdEnter.t / this.birdEnter.dur) * Math.PI * 2;
      } else if (this.dragging) {
        const raw = this.dragRaw;
        const n = Math.hypot(raw.x, raw.y);
        if (n > SHOOT_MIN * 0.5) ang = Math.atan2(-raw.y, -raw.x);
      }
      // pouch holder behind the bird when resting
      if (this.state === 'aim' && !this.dragging) {
        const holder = Bank.getSprite('SLING_HOLDER');
        if (holder) {
          const hs = 1.3 * sc;
          ctx.drawImage(holder.canvas, bp[0] - holder.ax * hs, bp[1] - holder.ay * hs, holder.w * hs, holder.h * hs);
        }
      }
      const sprName = b.defn.sprite || b.sprite;
      const r = Bank.getSprite(sprName);
      if (!r) return;
      const k = this._birdScale(b, sprName);
      this._drawSpriteCentered(ctx, r, bp[0], bp[1], ang, sc * k, 1);
    }

    _drawWaitingBird(ctx, b) {
      if (b.shot) return;
      if (this.state === 'enter' && this.birdEnter && this.birdEnter.bird === b) return;
      const p = this.w2s(b.extra.ox, b.extra.oy);
      if (p[0] < -120 || p[0] > W + 120 || p[1] < -120 || p[1] > H + 120) return;
      const sprName = (b.defn.spriteBlink && Math.sin(this.time * 0.7 + b.extra.ox) > 0.985) ? b.defn.spriteBlink : (b.defn.sprite || b.sprite);
      const r = Bank.getSprite(sprName);
      if (!r) return;
      const sc = this.cam.zoom;
      const k = this._birdScale(b, sprName);
      this._drawSpriteCentered(ctx, r, p[0], p[1], 0, sc * k, 1);
    }

    _drawFlyingBird(ctx, b) {
      if (!b.body || !b.alive) return;
      const p = this.getPos(b);
      const sp = this.w2s(p.x, p.y);
      const sc = this.cam.zoom;
      const vel = b.body.velocity;
      const spd = Math.hypot(vel.x, vel.y);
      let ang = p.ang;
      let sprName = b.sprite;
      if (b.inflated) {
        sprName = b.inflateSprite || (b.defn && b.defn.spriteSpecial) || b.sprite;
        const r0 = Bank.getSprite(sprName);
        if (r0) {
          const k = (b.radius * 2 * 1.12) / Math.max(1, Math.max(r0.w, r0.h));
          this._drawSpriteCentered(ctx, r0, sp[0], sp[1], ang, sc * k, 1);
          return;
        }
      }
      if (b.eggSprite && Bank.has(b.eggSprite)) {
        sprName = b.eggSprite;
        if (spd > 30) ang = Math.atan2(vel.y, vel.x);
      } else if (b.boostSprite && Bank.has(b.boostSprite)) {
        sprName = b.boostSprite;
        ang = Math.atan2(vel.y, vel.x);
      } else if (b.boomerang && b.boomSprite && Bank.has(b.boomSprite)) {
        sprName = b.boomSprite;
        ang = p.ang; // spin driven by boomerang angular velocity
      } else if (b._fuse != null && !b.used && b.specialty === 'BOMB') {
        const fs = b._fuse > 1.0 ? 'BIRD_GREY_1' : (b._fuse > 0.45 ? 'BIRD_GREY_2' : 'BIRD_GREY_3');
        sprName = Bank.has(fs) ? fs : (b.defn.spriteCollision || sprName);
        if (spd > 30) ang = Math.atan2(vel.y, vel.x);
      } else if (b.hit && !b._launched) sprName = b.defn.spriteCollision || sprName;
      else if (b.hit) sprName = b.defn.spriteCollision || sprName;
      else if (b.defn.spriteFlying) sprName = b.defn.spriteFlying;
      const r = Bank.getSprite(sprName);
      if (!r) return;
      if (spd > 40 && !b.hit && !b.boomerang) {
        ang = Math.atan2(vel.y, vel.x);
      }
      const k = this._birdScale(b, sprName);
      this._drawSpriteCentered(ctx, r, sp[0], sp[1], ang, sc * k, 1);
    }

    _drawAimDots(ctx) {
      if (this.state !== 'aim' || !this.dragging) return;
      const sc = this.cam.zoom;
      for (let i = 0; i < this.aimDots.length; i++) {
        const d = this.aimDots[i];
        const sp = this.w2s(d.x, d.y);
        const a = 0.9 * (1 - i / (this.aimDots.length + 3));
        ctx.globalAlpha = a;
        const rr = Math.max(2.5, 5.2 * sc);
        ctx.fillStyle = 'rgba(40,25,10,0.75)';
        ctx.beginPath(); ctx.arc(sp[0], sp[1], rr + 1.6, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#fffef4';
        ctx.beginPath(); ctx.arc(sp[0], sp[1], rr, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    draw(ctx) {
      const cam = this.cam;
      const groundScr = this.w2s(0, 0)[1];
      ClassicArt.drawBackdrop(ctx, this.themeName, { camX: cam.x + this.panX, groundY: groundScr, zoom: cam.zoom, time: this.time });
      // ground using camera transform (pan-aware): temporarily fold pan into a cam copy
      ClassicArt.drawGround(ctx, this.themeName, { x: cam.x + this.panX, y: cam.y + this.panY, zoom: cam.zoom, anchorOffsetX: 0 });
      // world entities
      this._drawEntitiesOnly(ctx);
      // HUD
      this._drawHud(ctx);
      // pause overlay
      if (this.pauseT > 0.01) this._drawPause(ctx);
      // result overlay
      if (this.result) this._drawResult(ctx);
      // bird first-show tutorial overlay
      if (this.tutorial) this._drawTutorialOverlay(ctx);
    }

    /* Draws everything except backdrop & ground (kept separate so pan/zoom applies uniformly). */
    _drawEntitiesOnly(ctx) {
      const cam = this.cam;
      const sh = this.shake || 0;
      ctx.save();
      if (sh) ctx.translate((Math.random() - 0.5) * sh * 2, (Math.random() - 0.5) * sh * 2);
      // decorations
      for (const d of this.decos) {
        const p = this.w2s(d.x, d.y);
        if (p[0] < -260 || p[0] > W + 260 || p[1] < -260 || p[1] > H + 260) continue;
        Bank.draw(ctx, d.sprite, p[0], p[1], d.ang, d.scale * cam.zoom, 1);
      }
      // blocks
      const drawables = this.blocks.slice();
      drawables.sort((a, b) => (a.zOrder || 0) - (b.zOrder || 0) || (a.isStatic ? 0 : 1) - (b.isStatic ? 0 : 1));
      for (const e of drawables) {
        if (!e.alive || !e.body) continue;
        const bp = e.body.position;
        const sp = this.w2s(bp.x, bp.y);
        const bound = (Math.max(e.width || 0, e.height || 0, (e.radius || 0) * 2) * cam.zoom) + 200;
        if (sp[0] < -bound || sp[0] > W + bound || sp[1] < -bound || sp[1] > H + bound) continue;
        let sprName = e.sprite;
        if (e.damageSprites && !e.isStatic) {
          const ratio = e.hp / e.maxHp;
          const pick = (key) => { const d = e.damageSprites[key]; return d && d.sprite ? d.sprite : null; };
          if (ratio <= 0.5) sprName = pick('damage3') || sprName;
          else if (ratio <= 0.75) sprName = pick('damage2') || sprName;
          else if (ratio < 0.999) sprName = pick('damage1') || sprName;
        }
        const r = (e.isStatic && e.texture) ? ClassicArt.texturedBlock(sprName, e.texture) : Bank.getSprite(sprName);
        if (!r) continue;
        ctx.save();
        if (e.hitFlash > 0) ctx.globalAlpha = 0.88;
        ctx.translate(sp[0], sp[1]);
        ctx.rotate(e.body.angle);
        const sc = cam.zoom;
        ctx.drawImage(r.canvas, -r.ax * sc, -r.ay * sc, r.w * sc, r.h * sc);
        ctx.restore();
      }
      this._drawSling(ctx, 'back');
      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        if (i === this.birdIndex) continue;
        if (b.shot) continue;
        this._drawWaitingBird(ctx, b);
      }
      for (const pg of this.pigs) {
        if (!pg.alive || !pg.body) continue;
        const bp = pg.body.position;
        const sp = this.w2s(bp.x, bp.y);
        const bound = (pg.radius * 2) * cam.zoom + 140;
        if (sp[0] < -bound || sp[0] > W + bound || sp[1] < -bound || sp[1] > H + bound) continue;
        let sprName = pg.sprite;
        const ds = pg.damageSprites;
        if (ds) {
          const ratio = pg.hp / pg.maxHp;
          const key = ratio <= 0.5 ? 'damage3' : (ratio <= 0.85 ? 'damage2' : 'damage1');
          const st = ds[key] || ds.damage1;
          if (st) sprName = (pg.blinking > 0 && st.blinkSprite) ? st.blinkSprite : (st.sprite || sprName);
        }
        const r = Bank.getSprite(sprName);
        if (!r) continue;
        ctx.save();
        ctx.translate(sp[0], sp[1]);
        ctx.rotate(pg.body.angle);
        const sc = cam.zoom * (pg.radius * 2 / Math.max(1, Math.max(r.w, r.h))) * 1.08;
        if (pg.hitFlash > 0) ctx.globalAlpha = 0.88;
        ctx.drawImage(r.canvas, -r.ax * sc, -r.ay * sc, r.w * sc, r.h * sc);
        ctx.restore();
      }
      for (const egg of this.eggs) {
        if (!egg.alive || !egg.body) continue;
        const sp = this.w2s(egg.body.position.x, egg.body.position.y);
        const r = Bank.getSprite(egg.sprite || 'DROPPABLE_EGG');
        if (r) {
          const k = (egg.radius * 2.25) / Math.max(r.w, r.h);
          this._drawSpriteCentered(ctx, r, sp[0], sp[1], egg.body.angle, cam.zoom, k);
        } else { ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(sp[0], sp[1], egg.radius * cam.zoom, 0, 6.28); ctx.fill(); }
      }
      for (const b of this.birds.concat(this.splitBirds || [])) {
        if (b && b.body && b.alive) this._drawFlyingBird(ctx, b);
      }
      if (this.activeBird && (this.state === 'aim' || this.state === 'enter')) {
        this._drawSlingBird(ctx);
        this._drawBands(ctx);
      }
      this._drawAimDots(ctx);
      this._drawSling(ctx, 'front');
      // particles
      for (const pt of this.particles) {
        const sp = this.w2s(pt.x, pt.y);
        const k = clamp(pt.life / pt.max, 0, 1);
        ctx.globalAlpha = 0.35 + 0.65 * k;
        ctx.fillStyle = 'rgb(' + pt.color[0] + ',' + pt.color[1] + ',' + pt.color[2] + ')';
        ctx.beginPath();
        ctx.arc(sp[0], sp[1], pt.r * cam.zoom * 1.6, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const ex of this.explosions) {
        const sp = this.w2s(ex.x, ex.y);
        const k = ex.t / ex.life;
        const rad = ex.r * cam.zoom * (0.35 + 0.85 * k);
        const g = ctx.createRadialGradient(sp[0], sp[1], rad * 0.1, sp[0], sp[1], rad);
        g.addColorStop(0, 'rgba(255,255,220,' + (0.95 * (1 - k)) + ')');
        g.addColorStop(0.5, 'rgba(255,170,60,' + (0.8 * (1 - k)) + ')');
        g.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sp[0], sp[1], rad, 0, 6.2832); ctx.fill();
      }
      for (const bb of this.bubbles) {
        const sp = this.w2s(bb.x, bb.y);
        const k = bb.t / bb.life;
        ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, k)) * 0.8;
        ctx.strokeStyle = '#ffd0ee'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(sp[0], sp[1], bb.r * cam.zoom * (0.5 + 0.5 * k), 0, 6.2832); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (this.rings) {
        for (const r of this.rings) {
          const sp = this.w2s(r.x, r.y);
          const k = Math.min(1, r.t / 0.45);
          ctx.globalAlpha = (1 - k) * 0.85;
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6 * (1 - k) + 1;
          ctx.beginPath(); ctx.arc(sp[0], sp[1], r.r * cam.zoom * (0.25 + 0.75 * k), 0, 6.2832); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      // score pops (world) + win bird bonus pops
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const pop of this.scorePops) {
        const sp = this.w2s(pop.x, pop.y);
        const k = pop.t / pop.life;
        ctx.globalAlpha = 1 - Math.max(0, k - 0.62) / 0.38;
        const fs = Math.round(30 * (1 + 0.25 * (1 - Math.min(1, k * 5))));
        ctx.font = '900 ' + fs + 'px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,20,10,0.85)';
        ctx.strokeText(pop.text, sp[0], sp[1] - k * 36);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(pop.text, sp[0], sp[1] - k * 36);
      }
      for (const pop of this.winPops) {
        const sp = this.w2s(pop.x, pop.y);
        const k = pop.t / 1.05;
        ctx.globalAlpha = 1 - Math.max(0, k - 0.65) / 0.35;
        const fs = 30;
        ctx.font = '900 ' + fs + 'px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,20,10,0.85)';
        ctx.strokeText(String(pop.score), sp[0], sp[1] - k * 40);
        ctx.fillStyle = '#ffe85a';
        ctx.fillText(String(pop.score), sp[0], sp[1] - k * 40);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
      ctx.restore();
    }

    _drawHud(ctx) {
      const t = this.time;
      // score top-right with pulsing scale
      const ws = H / 768;
      const pulse = 1 + 0.12 * this.scorePulse;
      ctx.save();
      ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.font = '900 ' + Math.round(44 * ws * pulse) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(30,20,10,0.85)';
      const scoreTxt = String(Math.round(this.scoreShown));
      ctx.strokeText(scoreTxt, W - 24, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(scoreTxt, W - 24, 16);
      ctx.restore();
      // round HUD buttons: pause / restart (official INGAME_BUTTON_* sprites, fallback drawn circles)
      const drawRound = (rect, sprName, icon, hoverBoost) => {
        const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2, rr = rect.w / 2;
        const spr = sprName ? Bank.getSprite(sprName) : null;
        if (spr) {
          const k = (rect.w / spr.w) * (hoverBoost ? 1.07 : 1);
          ctx.drawImage(spr.canvas, cx - spr.w * k / 2, cy - spr.h * k / 2, spr.w * k, spr.h * k);
          return;
        }
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath(); ctx.arc(cx, cy + 2, rr, 0, 6.2832); ctx.fill();
        ctx.fillStyle = hoverBoost ? '#ffd24a' : '#f6b21b';
        ctx.strokeStyle = '#7a4a0a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, rr - 2, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5a2e05';
        if (icon === 'pause') {
          ctx.fillRect(cx - 12, cy - 15, 8, 30); ctx.fillRect(cx + 4, cy - 15, 8, 30);
        } else {
          ctx.lineWidth = 6; ctx.strokeStyle = '#5a2e05';
          ctx.beginPath(); ctx.arc(cx, cy, 14, -0.4, Math.PI * 1.45); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(cx + 14, cy - 14); ctx.lineTo(cx + 18, cy - 1); ctx.lineTo(cx + 5, cy - 4); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      };
      drawRound(this.btnPause, this.btnPause.sprite, 'pause', this._inRect(this.mouse.x, this.mouse.y, this.btnPause));
      drawRound(this.btnRestart, this.btnRestart.sprite, 'restart', this._inRect(this.mouse.x, this.mouse.y, this.btnRestart));
      // level label bottom-left
      if (this.meta && this.meta.label) {
        ctx.save();
        ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        ctx.font = '900 ' + Math.round(22 * ws) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(30,20,10,0.7)';
        ctx.strokeText(this.meta.label, 20, H - 14);
        ctx.fillStyle = '#ffffff'; ctx.fillText(this.meta.label, 20, H - 14);
        ctx.restore();
      }
      // bird ability hint while flying
      if (this.state === 'flying' && this.activeBird && !this.activeBird.used) {
        const sp = this.activeBird.specialty;
        const hints = { BOMB: '点击引爆!', CLUSTER_BOMB: '点击分裂!', CLUSTER_BOMB_EXPLODE: '点击分裂!', BOOST: '点击加速!', GRENADE: '点击投蛋!', BOOMERANG: '点击回旋!', SOUND: '点击冲击波!', BUBBLES: '点击泡泡!', PUFFER: this.activeBird.inflated ? '再点一下爆破!' : '点击充气!', GLOBE: this.activeBird.inflated ? '再点一下爆破!' : '点击充气!' };
        const hint = hints[sp];
        if (hint) {
          ctx.save();
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = '900 ' + Math.round(26 * ws) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
          const a = 0.75 + 0.25 * Math.sin(t * 8);
          ctx.globalAlpha = a;
          ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,20,10,0.8)';
          ctx.strokeText(hint, W / 2, H - 66);
          ctx.fillStyle = '#ffe85a'; ctx.fillText(hint, W / 2, H - 66);
          ctx.restore();
        }
      }
    }

    _drawPause(ctx) {
      const k = this.pauseT;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,' + (0.55 * k) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = k;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 54px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(40,20,5,0.9)';
      ctx.strokeText('PAUSED', W / 2, H * 0.27);
      ctx.fillStyle = '#ffe85a'; ctx.fillText('PAUSED', W / 2, H * 0.27);
      const ws = H / 768, bw = 110 * ws, bh = 130 * ws;
      for (const b of this.pauseButtons) {
        const r = b.sprite ? Bank.getSprite(b.sprite) : null;
        const hov = this._inRect(this.mouse.x, this.mouse.y, b);
        const sc = (bw / Math.max(1, r ? r.w : 100)) * (hov ? 1.08 : 1);
        if (r) Bank.draw(ctx, b.sprite, b.cx, b.cy, 0, sc);
        else {
          ctx.fillStyle = '#f6b21b'; ctx.strokeStyle = '#7a4a0a'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(b.cx, b.cy, bw / 2, 0, 6.2832); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.font = '900 20px "Microsoft YaHei", sans-serif';
          ctx.fillText(b.sprite === 'LS_BACK_BUTTON' ? '←' : (b.cb ? '' : ''), b.cx, b.cy);
        }
      }
      ctx.restore();
    }

    _drawResult(ctx) {
      const r = this.result;
      if (!r) return;
      const k = Math.min(1, r.t / 0.35);
      const ws = H / 768;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,' + (0.58 * k) + ')';
      ctx.fillRect(0, 0, W, H);
      // wooden panel
      const pw = 760 * ws, ph = 420 * ws, px = (W - pw) / 2, py = H * 0.12;
      ctx.globalAlpha = k;
      ctx.fillStyle = '#8b4f1c';
      ctx.strokeStyle = '#3d2108'; ctx.lineWidth = 8;
      ctx.beginPath();
      roundRectPath(ctx, px, py, pw, ph, 26); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,220,150,0.12)';
      ctx.beginPath(); roundRectPath(ctx, px + 12, py + 10, pw - 24, ph * 0.34, 18); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(46 * ws) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(40,20,5,0.95)';
      const title = r.won ? 'LEVEL CLEARED!' : 'LEVEL FAILED!';
      ctx.strokeText(title, W / 2, py + 62 * ws);
      ctx.fillStyle = r.won ? '#ffe85a' : '#ff9a7a';
      ctx.fillText(title, W / 2, py + 62 * ws);
      // stars (official BIG_STAR_1/2/3 art; un-earned slots are dimmed silhouettes)
      if (r.won) {
        for (let i = 0; i < 3; i++) {
          const cx = W / 2 + (i - 1) * 118 * ws, cy = py + 162 * ws;
          const shown = r.starShown[i];
          const pop = shown ? Math.min(1, r.starAge[i] / 0.28) : 0;
          const got = r.stars > i;
          const sprName = i === 0 ? 'BIG_STAR_2' : (i === 1 ? 'BIG_STAR_3' : 'BIG_STAR_1');
          const rs = Bank.getSprite(sprName);
          const baseSize = 150 * ws;
          const size = baseSize * (got ? 1 : 0.78) * (shown ? (0.55 + 0.45 * pop) : 1) * (got ? 1.06 : 1);
          if (rs) {
            ctx.save();
            if (!got) ctx.globalAlpha = k * 0.35;
            ctx.drawImage(rs.canvas, cx - size / 2, cy - size / 2, size, size * rs.h / rs.w);
            ctx.restore();
          } else {
            drawStar(ctx, cx, cy, size * 0.42, size * 0.2, 5, got ? '#ffd928' : 'rgba(40,24,10,0.55)', got ? '#a86a00' : 'rgba(0,0,0,0.4)');
          }
        }
      }
      // score
      ctx.font = '900 ' + Math.round(40 * ws) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(40,20,5,0.95)';
      const scTxt = 'SCORE  ' + r.score;
      ctx.strokeText(scTxt, W / 2, py + 246 * ws);
      ctx.fillStyle = '#ffffff'; ctx.fillText(scTxt, W / 2, py + 246 * ws);
      if (r.newHighscore) {
        ctx.font = '900 ' + Math.round(22 * ws) + 'px "Arial Black", sans-serif';
        ctx.fillStyle = '#9dfb6a';
        ctx.fillText('NEW BEST SCORE!', W / 2, py + 286 * ws);
      }
      // round buttons
      const bw = 92 * ws, bh = 112 * ws;
      for (const b of (this.resultButtons || [])) {
        const hov = this._inRect(this.mouse.x, this.mouse.y, b);
        const r0 = b.sprite ? Bank.getSprite(b.sprite) : null;
        if (r0) {
          const sc = (bw / Math.max(1, r0.w)) * (hov ? 1.08 : 1);
          Bank.draw(ctx, b.sprite, b.cx, b.cy, 0, sc);
        } else {
          ctx.fillStyle = hov ? '#ffd24a' : '#f6b21b'; ctx.strokeStyle = '#7a4a0a'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.arc(b.cx, b.cy, bw / 2, 0, 6.2832); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#5a2e05'; ctx.font = '900 34px "Arial Black", sans-serif';
          const glyph = b.sprite === 'LS_BACK_BUTTON' || b.sprite === 'BTN_MENU' ? '☰' : (b.sprite === 'BTN_RESTART' || b.sprite === 'MENU_RESTART_EN' ? '↻' : '➜');
          ctx.fillText(glyph, b.cx, b.cy + 2);
        }
      }
      ctx.restore();
    }
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawStar(ctx, cx, cy, outer, inner, points, fill, stroke) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = (i % 2 === 0) ? outer : inner;
      const a = -Math.PI / 2 + i * Math.PI / points;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2, outer * 0.09); ctx.stroke(); }
  }

  window.ClassicGame = ClassicGame;
  window.drawStarShape = drawStar;
  window.roundRectPath = roundRectPath;
})();
