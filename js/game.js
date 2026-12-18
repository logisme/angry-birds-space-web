/* Core gameplay for AngryBirdsWeb (PC Space 1.4.1 levels, Matter.js physics). */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  const { Engine, Bodies, Body, Composite, Events, Sleeping } = Matter;

  const PTW = 20.0;
  const LAUNCH_K = 5.45;        // calibrated against the official exe (~675 px/s at full pull)
  const MAX_PULL = 6.25 * PTW;  // measured from the official exe (~125 world px)
  const DEFAULT_GFM = 4.0;      // worldAttributes.defaultGravityForceMultiplier
  const DV_GATE = 240.0;      // px/s
  const DV_HALF = 120.0;
  const W = 1280, H = 720;

  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const num = (v, d) => (v === undefined || v === null || isNaN(+v)) ? (d || 0) : +v;

  function defSprite(defn, fallback) {
    if (!defn) return fallback || null;
    if (defn.sprite) return defn.sprite;
    if (defn.sprites && defn.sprites.default) return defn.sprites.default;
    return fallback || null;
  }

  class Game {
    constructor(app, levelKey) {
      this.app = app;
      this.key = levelKey;
      this.level = D.levels[levelKey];
      this.themeName = this.level.theme;
      this.theme = D.themes[this.themeName] || {};
      this.paused = false;
      this.pauseT = 0;       // official PausePage slide-in progress (0..1)
      this.showHelp = false; // pause page help overlay
      this.result = null;
      this.time = 0;
      this.score = 0;
      this.state = 'aim';
      this.birdIndex = 0;
      this.birds = [];
      this.splitBirds = [];
      this.activeBird = null;
      this.pigs = [];
      this.blocks = [];
      this.bubbles = [];
      this.decos = [];
      this.wells = [];
      this.tempWells = [];
      this.particles = [];
      this.beam = null;
      this.dragging = false;
      this.dragVec = { x: 0, y: 0 }; // y-up world px
      this.flyTimer = 0;
      this.birdSettle = 0;
      this.endTimer = 0;
      this.usedSpecial = false;
      this.messages = [];
      this.zoomFactor = 1;
      this.panX = 0; this.panY = 0;
      this.panDrag = null;
      this.pendingExplosions = [];
      this.explosions = [];
      this.shake = 0;
      this.mouse = { x: 0, y: 0 };
      this._patterns = {};
      this._shadeCache = {};
      this._fieldCache = {};
      this._build();
      this._buildBackground();
    }

    /* ------------------------------------------------------------ helpers */
    getPos(e) {
      if (e.body) return { x: e.body.position.x, y: e.body.position.y, ang: e.body.angle };
      return { x: e.x, y: e.y, ang: e.ang };
    }
    w2s(wx, wy) {
      return [(wx - this.cam.x) * this.cam.zoom + W / 2, (wy - this.cam.y) * this.cam.zoom + H / 2];
    }
    s2w(sx, sy) {
      return [(sx - W / 2) / this.cam.zoom + this.cam.x, (sy - H / 2) / this.cam.zoom + this.cam.y];
    }
    _materialProps(defn, o) {
      const matName = defn.materialName || defn.material || '';
      const mat = D.materials[matName] || {};
      let strength = num(o.strength, 0);
      if (strength <= 0) strength = num(defn.strength, 0) || num(mat.strength, 0) || 20;
      const defence = num(defn.defence, 0) || num(mat.defence, 0) || 1;
      let density = num(o.density, 0);
      if (density <= 0) density = num(defn.density, 0) || num(mat.density, 0) || 1;
      let friction = num(o.friction, 0) || num(defn.friction, 0) || num(mat.friction, 0) || 0.5;
      let rest = (o.restitution !== undefined) ? o.restitution : (defn.restitution !== undefined ? defn.restitution : mat.restitution);
      if (rest === undefined || rest === null) rest = 0.1;
      friction = clamp(friction, 0, 4);
      // Matter combines friction with min(); Box2D (the original engine) uses sqrt(fA*fB).
      // Lift planet/ground friction so wood/stone resting on planets gets comparable grip.
      if (matName === 'planet' || matName === 'staticGround' || matName === 'immovable') friction = Math.max(friction, 1.8);
      return {
        matName, mat, strength, defence, density, friction,
        frictionStatic: Math.max(0.6, friction),
        restitution: clamp(num(rest, 0.1), 0, 1)
      };
    }
    _birdDamage(defn) {
      const matName = defn.material || defn.materialName || '';
      const mat = D.materials[matName] || {};
      const tname = defn.damageFactors || mat.damageFactors || 'DefaultDamageFactors';
      const table = D.damage[tname] || D.damage['DefaultDamageFactors'] || {};
      return [table.damageMultiplier || {}, table.velocityMultiplier || {}];
    }
    /* Official bird sprite variants: default / blink / scream / fly / collided / cheer. */
    _birdAnimSprites(defn, base) {
      const pick = (...names) => { for (const n of names) if (n && Bank.has(n)) return n; return base; };
      let prefix = base || '';
      if (/_NORMAL$/.test(prefix)) prefix = prefix.replace(/_NORMAL$/, '');
      else if (/_\d$/.test(prefix)) prefix = prefix.replace(/_\d$/, '');
      else prefix = prefix.replace(/_[A-Z0-9]+$/, '');
      return {
        normal: base,
        blink: pick(prefix + '_BLINK', base),
        scream: pick(prefix + '_SCREAM', prefix + '_YELL', base),
        fly1: pick(prefix + '_FLY_1', prefix + '_1', base),
        fly2: pick(prefix + '_FLY_2', prefix + '__FLY_2', prefix + '_2', prefix + '_FLY_1', prefix + '_1', base),
        collided: pick(prefix + '_COLLIDED', prefix + '_YELL', base),
        cheer1: pick(prefix + '_CHEER_1', prefix + '_YELL', base),
        cheer2: pick(prefix + '_CHEER_2', prefix + '_BLINK', prefix + '_YELL', base)
      };
    }
    _shapeSizes(defn, o, isStatic) {
      const isCircle = defn.type === 'circle' || (num(defn.radius, 0) > 0 && defn.type !== 'box');
      const spr = defSprite(defn);
      const sz = spr ? Bank.getSprite(spr) : null;
      const scale = num(defn.scale, 1) || 1;
      if (isCircle) {
        let r = num(o.radius, 0) * PTW || num(defn.radius, 0) * PTW;
        if (r <= 0) r = sz ? (sz.w * 0.5 * 0.92 * scale) : 20;
        return { circle: true, r, w: r * 2, h: r * 2 };
      }
      let k = isStatic ? 1.0 : 0.92;
      let w = sz ? sz.w * k * scale : (num(defn.width, 0) || 40);
      let h = sz ? sz.h * k * scale : (num(defn.height, 0) || 40);
      return { circle: false, r: 0, w, h };
    }

    _makeBody(ent, posM, angM, opt) {
      let body;
      if (opt.circle) body = Bodies.circle(posM.x, posM.y, Math.max(1, opt.r), Object.assign({ angle: angM }, opt.bodyOpt));
      else body = Bodies.rectangle(posM.x, posM.y, Math.max(2, opt.w), Math.max(2, opt.h), Object.assign({ angle: angM }, opt.bodyOpt));
      body.plugin = { ent };
      ent.body = body;
      ent.isStatic = !!opt.bodyOpt.isStatic;
      if (!opt.bodyOpt.isStatic) {
        // frozen bodies stay at their authored pose until disturbed (custom sleeping)
        ent.frozen = true;
        ent._ox = posM.x; ent._oy = posM.y; ent._oang = angM;
      }
      Composite.add(this.engine.world, body);
      return body;
    }

    /* -------------------------------------------------------------- build */
    _build() {
      const lv = this.level;
      // Angry Birds Space has no classic downward gravity: gravity comes only from
      // gravitation sensor fields (verified against the official exe: levels with no
      // sensor are zero-g and floating structures stay put; levels with sensors also
      // have zero global gravity and only their planet/field wells pull objects).
      this.gpx = 0;
      this.gfm = (lv.gfm === undefined || lv.gfm === null) ? DEFAULT_GFM : num(lv.gfm, DEFAULT_GFM);
      this.engine = Engine.create({ enableSleeping: false });
      this.engine.gravity.scale = 0.001;
      this.engine.gravity.y = 0;
      this.engine.positionIterations = 10;
      this.engine.velocityIterations = 8;

      let hasWells = false;
      const world = lv.world || {};
      for (const name in world) {
        const o = world[name];
        const dname = o.d;
        const defn = D.defs[dname];
        const wx = num(o.x, 0) * PTW, wy = num(o.y, 0) * PTW;
        const a = num(o.a, 0);
        if (!defn) {
          if (dname && Bank.has(dname)) this.decos.push({ sprite: dname, x: wx, y: wy, ang: a, scale: 1 });
          continue;
        }
        const kind = defn.kind || 'block';
        if (kind === 'bird') {
          const spr = defSprite(defn);
          let radius = num(defn.radius, 0) * PTW;
          if (radius <= 0) { const sz = spr ? Bank.getSprite(spr) : null; radius = sz ? sz.w * 0.5 * 0.92 : 17; }
          const ent = {
            kind: 'bird', name, defn, defName: dname, sprite: spr, specialty: defn.specialty || '',
            radius, density: num(defn.density, 5) || 5,
            friction: clamp(num(defn.friction, 0.3) || 0.3, 0, 2),
            restitution: clamp(num(defn.restitution, 0.2), 0, 1),
            material: defn.material || defn.materialName || '', hp: 1e9, maxHp: 1e9, score: 10000,
            alive: true, used: false, hit: false, body: null,
            anim: this._birdAnimSprites(defn, spr),
            extra: { sn: (o.sn !== undefined ? o.sn : null), dm: this._birdDamage(defn), ox: wx, oy: wy }
          };
          this.birds.push(ent);
        } else if (kind === 'sensor') {
          if (defn.sensorType === 'gravitation') {
            const gmin = num(defn.gravitationMinForce, 0) || num(defn.gravitationForce, 0);
            const gmax = num(defn.gravitationMaxForce, 0) || gmin;
            const mm = defn.massMultiplier !== undefined ? num(defn.massMultiplier, 0.1) : 0.1;
            if (defn.type === 'box' || (defn.width && defn.height && !defn.radius)) {
              const w = (num(o.width, 0) || num(defn.width, 160)) * PTW;
              const h = (num(o.height, 0) || num(defn.height, 160)) * PTW;
              this.wells.push({ shape: 'box', x: wx, y: wy, w, h, ang: a, fmin: gmin, fmax: gmax, mm });
            } else {
              let r = num(o.radius, 0) * PTW || num(defn.radius, 0) * PTW;
              if (r <= 0) r = Math.max(num(defn.width, 160) || 160, num(defn.height, 160) || 160) * PTW / 2;
              this.wells.push({ shape: 'circle', x: wx, y: wy, r, fmin: gmin, fmax: gmax, mm });
            }
            hasWells = true;
          }
        } else if (kind === 'deco') {
          const spr = defSprite(defn, dname);
          if (spr && Bank.has(spr)) this.decos.push({ sprite: spr, x: wx, y: wy, ang: a, scale: num(defn.scale, 1) || 1 });
        } else if (kind === 'pig') {
          this._addPig(name, o, defn, wx, wy, a);
        } else if (kind === 'bubble') {
          this._addBubble(name, o, defn, wx, wy, a);
        } else if (kind === 'static') {
          this._addStatic(name, o, defn, wx, wy, a);
        } else {
          this._addBlock(name, o, defn, wx, wy, a);
        }
      }

      this.spaceMode = true;

      // bird queue: prefer startNumber, drop cage props
      let cands = this.birds.filter(b => !String(b.defName || '').includes('Cage'));
      const withSn = cands.filter(b => b.extra.sn !== null && b.extra.sn !== undefined);
      if (withSn.length) cands = withSn;
      cands.sort((a, b) => (a.extra.sn === null || a.extra.sn === undefined ? 999 : a.extra.sn) - (b.extra.sn === null || b.extra.sn === undefined ? 999 : b.extra.sn));
      this.birds = cands;
      this.pigsLeft = this.pigs.length;
      this.pigsTotal = this.pigs.length;

      // slingshot: first bird marks the base on the planet/ground surface; the
      // slingshot sprite stands on that surface (bottom tangent) and the bird sits at the fork.
      this._computeSling(this.birds.length ? this.birds[0] : null);
      this.activeBird = this.birds.length ? this.birds[0] : null;
      this.dragVec = { x: 0, y: 0 };

      this._linkBubbles();

      // collisions
      Events.on(this.engine, 'collisionStart', (ev) => this._onCollisions(ev));

      // camera bounds
      let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      for (const b of Composite.allBodies(this.engine.world)) {
        const ent = b.plugin && b.plugin.ent;
        if (ent && ent.kind === 'static') {
          // huge planets / ground slabs are backdrop-like; do not let them stretch the camera
          if ((ent.radius || 0) > 260 || (ent.width || 0) > 400 || (ent.height || 0) > 400 || ent.material === 'planet') continue;
        }
        let half = 24;
        if (ent) half = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2, 24);
        const wx = b.position.x, wy = b.position.y;
        minx = Math.min(minx, wx - half); maxx = Math.max(maxx, wx + half);
        miny = Math.min(miny, wy - half); maxy = Math.max(maxy, wy + half);
      }
      minx = Math.min(minx, this.sling.x); maxx = Math.max(maxx, this.sling.x);
      miny = Math.min(miny, this.sling.y); maxy = Math.max(maxy, this.sling.y);
      if (minx > maxx) { minx = -400; maxx = 400; miny = -300; maxy = 300; }
      const bw = Math.max(200, maxx - minx + 240), bh = Math.max(160, maxy - miny + 220);
      // original camera framing: birdCameraData = aiming view, castleCameraData = overview after launch
      // (iPad design is 1024x768; scale to our 720p canvas height)
      const camFrom = (cd) => {
        if (!cd) return null;
        const ipad = cd.ipad, iphone = cd.iphone;
        if (ipad && num(ipad.sx, 0) > 0) return { x: num(ipad.px, 0), y: num(ipad.py, 0), zoom: num(ipad.sx, 0.4) * (H / 768) };
        if (iphone && num(iphone.sx, 0) > 0) return { x: num(iphone.px, 0), y: num(iphone.py, 0), zoom: num(iphone.sx, 0.25) * (H / 320) };
        return null;
      };
      const birdCam = camFrom(lv.birdCameraData);
      const castleCam = camFrom(lv.castleCameraData);
      const fallbackZoom = clamp(Math.min(W / bw, H / bh), 0.16, 1.5);
      const aimZoom = birdCam ? clamp(birdCam.zoom, 0.12, 3.0) : fallbackZoom;
      const flightZoom = castleCam ? clamp(castleCam.zoom, 0.12, 3.0) : aimZoom;
      this.cam = {
        minx, miny, maxx, maxy,
        baseZoom: aimZoom,
        flightZoom: flightZoom,
        baseX: birdCam ? birdCam.x : (minx + maxx) / 2,
        baseY: birdCam ? birdCam.y : (miny + maxy) / 2,
        castleX: castleCam ? castleCam.x : (minx + maxx) / 2,
        castleY: castleCam ? castleCam.y : (miny + maxy) / 2,
        zoom: 1, x: 0, y: 0
      };
      this.cam.zoom = this.cam.baseZoom; this.cam.x = this.cam.baseX; this.cam.y = this.cam.baseY;
      if (this.theme.music) Sound.playMusic(this.theme.music);
    }

    _computeSling(bird0) {
      const bx = bird0 ? bird0.extra.ox : 0, by = bird0 ? bird0.extra.oy : 0;
      let baseX = bx, baseY = by, nx = 0, ny = -1;
      let best = null;
      const bodies = Composite.allBodies(this.engine.world);
      // 1) planet surface: slingshot stands radially on the small planet under the first bird
      for (const b of bodies) {
        const ent = b.plugin && b.plugin.ent;
        if (!ent || ent.kind !== 'static' || ent.shapeKind !== 'circle') continue;
        if (ent.material !== 'planet' || !(ent.radius > 0)) continue;
        const cx = b.position.x, cy = b.position.y, r = ent.radius;
        const d = Math.hypot(bx - cx, by - cy);
        if (d < 1) continue;
        const diff = Math.abs(d - r);
        if (diff <= 90 && (best === null || diff < best.diff)) best = { cx, cy, r, diff };
      }
      if (best) {
        let vx = bx - best.cx, vy = by - best.cy;
        const l = Math.hypot(vx, vy) || 1;
        nx = vx / l; ny = vy / l;
        if (ny < -0.85) { nx = 0; ny = -1; } // top of planet -> keep slingshot upright
        baseX = best.cx + nx * best.r;
        baseY = best.cy + ny * best.r;
      } else {
        // 2) static ground surface directly below the first bird
        let bestG = null;
        for (const b of bodies) {
          const ent = b.plugin && b.plugin.ent;
          if (!ent || ent.kind !== 'static' || ent.shapeKind !== 'box') continue;
          if (ent.material !== 'staticGround' && ent.material !== 'immovable' && ent.material !== 'planet') continue;
          const bb = b.bounds;
          if (bx < bb.min.x - 20 || bx > bb.max.x + 20) continue;
          const topY = bb.min.y;
          if (by <= topY + 80 && by >= topY - 140) {
            const diff = Math.abs(by - topY);
            if (bestG === null || diff < bestG.diff) bestG = { topY, diff };
          }
        }
        if (bestG) { baseY = bestG.topY; baseX = bx; nx = 0; ny = -1; }
        else { baseY = by; nx = 0; ny = -1; }
      }
      const theta = Math.atan2(nx, -ny);
      // sprite bottom-centre is about (+10, +171) px from the fork anchor in local space
      const lx = 10, ly = 171;
      const rx = lx * Math.cos(theta) - ly * Math.sin(theta);
      const ry = lx * Math.sin(theta) + ly * Math.cos(theta);
      this.sling = { x: baseX - rx, y: baseY - ry };
      this.slingBase = { x: baseX, y: baseY };
      this.slingAngle = theta;
      this.slingNormal = { x: nx, y: ny };
    }

    _rot(px, py, ang) {
      const c = Math.cos(ang), s = Math.sin(ang);
      return [px * c - py * s, px * s + py * c];
    }

    _addPig(name, o, defn, wx, wy, a) {
      const mp = this._materialProps(defn, o);
      const spr = defSprite(defn, name);
      const size = this._shapeSizes(defn, o, false);
      const ent = {
        kind: 'pig', name, defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: mp.defence, hp: Math.max(1, mp.strength), maxHp: Math.max(1, mp.strength),
        score: 5000, alive: true, radius: size.r, width: size.w, height: size.h,
        scale: num(defn.scale, 1) || 1, damageSprites: defn.damageSprites || {},
        holds: [], holder: null, tnt: false, shapeKind: size.circle ? 'circle' : 'box',
        anim: this._pigAnimSprites(spr), animSeed: ((name || '').length * 0.41 + Math.abs(wx * 0.0031 + wy * 0.0017)) % 6.2
      };
      this._makeBody(ent, { x: wx, y: wy }, a, {
        circle: true, r: size.r,
        bodyOpt: { density: mp.density * 0.001, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution, frictionAir: 0 }
      });
      this.pigs.push(ent);
    }

    /* Official pig emotion sprites: idle (default / snort / talk / blink) and damaged states. */
    _pigAnimSprites(base) {
      const m = /^(PIG_[A-Z0-9]+)_DEFAULT(_SPACE_HELMET)?$/.exec(base || '');
      if (!m) return null;
      const p = m[1], suf = m[2] || '';
      const pick = (name, fb) => {
        const n = p + '_' + name + suf;
        return Bank.has(n) ? n : (fb === undefined ? base : fb);
      };
      const d1 = pick('DAMAGED_1');
      const d2 = pick('DAMAGED_2', d1);
      return {
        normal: base,
        blink: pick('BLINK'),
        snort: pick('SNORT', pick('BLINK')),
        talk1: pick('TALK_1', pick('SNORT', base)),
        talk2: pick('TALK_2', pick('TALK_1', base)),
        dmg1: d1,
        dmg1Blink: pick('DAMAGED_1_BLINK', d1),
        dmg1Laugh1: pick('DAMAGED_1_LAUGHING_1', d1),
        dmg1Laugh2: pick('DAMAGED_1_LAUGHING_2', pick('DAMAGED_1_LAUGHING_1', d1)),
        dmg2: d2,
        dmg2Blink: pick('DAMAGED_2_BLINK', pick('DAMAGED_2', pick('DAMAGED_1_BLINK', d1))),
        dmg2Laugh1: pick('DAMAGED_2_LAUGHING_1', pick('DAMAGED_1_LAUGHING_1', d2)),
        dmg2Laugh2: pick('DAMAGED_2_LAUGHING_2', pick('DAMAGED_1_LAUGHING_2', pick('DAMAGED_1_LAUGHING_1', d2))),
        laugh1: pick('LAUGHING_1', base),
        laugh2: pick('LAUGHING_2', base)
      };
    }
    _pigSprite(ent) {
      const a = ent.anim;
      if (!a) return ent.sprite;
      // pigs change expression once hurt: damaged_1 after the first hit, damaged_2 when badly hurt
      const pct = (ent.maxHp > 0) ? ent.hp / ent.maxHp : 1;
      const c = (this.time + (ent.animSeed || 0)) % 6.2;
      const blinking = c < 0.16 || (c > 4.9 && c < 5.06);
      if (pct <= 0.4) {
        if (blinking) return a.dmg2Blink;
        if (c >= 1.5 && c < 2.7) return a.dmg2Laugh1;
        if (c >= 2.7 && c < 3.9) return a.dmg2Laugh2;
        return a.dmg2;
      }
      if (pct < 0.995) {
        if (blinking) return a.dmg1Blink;
        if (c >= 1.5 && c < 2.7) return a.dmg1Laugh1;
        if (c >= 2.7 && c < 3.9) return a.dmg1Laugh2;
        return a.dmg1;
      }
      if (blinking) return a.blink;
      if (c >= 1.8 && c < 3.0) return a.snort;
      if (c >= 3.0 && c < 4.2) return a.talk1;
      if (c >= 4.2 && c < 5.4) return a.talk2;
      return a.normal;
    }

    _addBubble(name, o, defn, wx, wy, a) {
      const mp = this._materialProps(defn, o);
      const spr = defSprite(defn);
      const size = this._shapeSizes(defn, o, false);
      const ent = {
        kind: 'bubble', name, defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: mp.defence, hp: Math.max(1, mp.strength), maxHp: Math.max(1, mp.strength),
        score: 300, alive: true, radius: size.r, width: size.w, height: size.h,
        scale: num(defn.scale, 1) || 1, damageSprites: {}, holds: [], holder: null, tnt: false,
        shapeKind: 'circle', isStatic: true
      };
      this._makeBody(ent, { x: wx, y: wy }, 0, { circle: true, r: size.r, bodyOpt: { isStatic: true, friction: 0.7, frictionStatic: 0.7, restitution: 0.4 } });
      this.bubbles.push(ent);
    }

    _addStatic(name, o, defn, wx, wy, a) {
      const mp = this._materialProps(defn, o);
      const spr = defSprite(defn, name);
      const size = this._shapeSizes(defn, o, true);
      const ent = {
        kind: 'static', name, defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: 1e9, hp: 1e9, maxHp: 1e9, score: 0, alive: true,
        radius: size.r, width: size.w, height: size.h, scale: num(defn.scale, 1) || 1,
        damageSprites: {}, holds: [], holder: null, tnt: false, shapeKind: size.circle ? 'circle' : 'box', isStatic: true,
        textured: (mp.matName === 'staticGround' || (mp.matName === 'planet' && String(defn.sprite || '').startsWith('BLOCK_STATIC'))) ? (this.theme.texture || null) : null
      };
      if (size.circle) {
        this._makeBody(ent, { x: wx, y: wy }, 0, { circle: true, r: size.r, bodyOpt: { isStatic: true, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution } });
      } else {
        this._makeBody(ent, { x: wx, y: wy }, a, { circle: false, w: size.w, h: size.h, bodyOpt: { isStatic: true, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution } });
      }
      return ent;
    }

    _addBlock(name, o, defn, wx, wy, a) {
      const mp = this._materialProps(defn, o);
      const isStatic = mp.matName === 'immovable' || mp.matName === 'staticGround' || mp.matName === 'planet' || o.density === 0;
      if (isStatic) return this._addStatic(name, o, defn, wx, wy, a);
      const spr = defSprite(defn, name);
      const size = this._shapeSizes(defn, o, false);
      const ent = {
        kind: 'block', name, defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: mp.defence, hp: Math.max(1, mp.strength), maxHp: Math.max(1, mp.strength),
        score: 500, alive: true, radius: size.r, width: size.w, height: size.h,
        scale: num(defn.scale, 1) || 1, damageSprites: defn.damageSprites || {},
        holds: [], holder: null, shapeKind: size.circle ? 'circle' : 'box',
        tnt: !!(defn.tnt || mp.matName === 'tnt' || defn.specialty === 'BOMB'), exploded: false
      };
      const opt = { density: mp.density * 0.001, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution, frictionAir: 0 };
      if (size.circle) this._makeBody(ent, { x: wx, y: wy }, 0, { circle: true, r: size.r, bodyOpt: opt });
      else this._makeBody(ent, { x: wx, y: wy }, a, { circle: false, w: size.w, h: size.h, bodyOpt: opt });
      this.blocks.push(ent);
    }

    _linkBubbles() {
      const byName = {};
      for (const b of Composite.allBodies(this.engine.world)) {
        const e = b.plugin && b.plugin.ent;
        if (e && e.name) byName[e.name] = e;
      }
      let gid = 1;
      for (const j of (this.level.joints || [])) {
        const a = byName[j[0]], b = byName[j[1]];
        if (!a || !b) continue;
        let holder, held;
        if (a.kind === 'bubble' && b.kind !== 'bubble') { holder = a; held = b; }
        else if (b.kind === 'bubble' && a.kind !== 'bubble') { holder = b; held = a; }
        else continue;
        if (holder.holds.includes(held)) continue;
        holder.holds.push(held); held.holder = holder;
        if (holder.body && held.body) {
          const g = -gid;
          holder.body.collisionFilter.group = g;
          held.body.collisionFilter.group = g;
          gid++;
        }
      }
    }

    /* --------------------------------------------------------- collisions */
    _wake(ent, radius) {
      if (!ent) return;
      const rr = radius || 0;
      if (rr <= 0) { ent.frozen = false; return; }
      const p = this.getPos(ent);
      for (const body of this.engine.world.bodies) {
        const e = body.plugin && body.plugin.ent;
        if (!e || !e.alive || e.isStatic || !e.frozen) continue;
        if (e === ent) { e.frozen = false; continue; }
        const q = this.getPos(e);
        if (Math.hypot(q.x - p.x, q.y - p.y) <= rr) e.frozen = false;
      }
    }

    /* Wake a frozen body together with every frozen body touching it (connected island),
       mirroring Box2D contact-based waking: a structure stays asleep until disturbed. */
    _wakeConnected(ent) {
      if (!ent || ent.isStatic || !ent.alive) return;
      if (ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'bubble') return;
      if (!ent.frozen) return;
      const bodies = this.engine.world.bodies;
      const queue = [ent];
      ent.frozen = false;
      while (queue.length) {
        const cur = queue.pop();
        const p = this.getPos(cur);
        const rc = Math.max(cur.radius || 0, (cur.width || 0) / 2, (cur.height || 0) / 2) + 12;
        for (const body of bodies) {
          const e = body.plugin && body.plugin.ent;
          if (!e || !e.alive || e.isStatic || !e.frozen) continue;
          if (e.kind !== 'block' && e.kind !== 'pig' && e.kind !== 'bubble') continue;
          const q = this.getPos(e);
          const rr = rc + Math.max(e.radius || 0, (e.width || 0) / 2, (e.height || 0) / 2);
          if (Math.hypot(q.x - p.x, q.y - p.y) <= rr) {
            e.frozen = false;
            queue.push(e);
          }
        }
      }
    }

    /* Wake frozen bodies that were in contact with ent (used when ent is destroyed). */
    _wakeAround(ent) {
      if (!ent) return;
      const p = this.getPos(ent);
      const rc = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2) + 12;
      const list = [];
      for (const body of this.engine.world.bodies) {
        const e = body.plugin && body.plugin.ent;
        if (!e || !e.alive || e.isStatic || !e.frozen || e === ent) continue;
        if (e.kind !== 'block' && e.kind !== 'pig' && e.kind !== 'bubble') continue;
        const q = this.getPos(e);
        const rr = rc + Math.max(e.radius || 0, (e.width || 0) / 2, (e.height || 0) / 2);
        if (Math.hypot(q.x - p.x, q.y - p.y) <= rr) list.push(e);
      }
      for (const e of list) this._wakeConnected(e);
    }

    _onCollisions(ev) {
      for (const pair of ev.pairs) {
        const a = pair.bodyA.plugin && pair.bodyA.plugin.ent;
        const b = pair.bodyB.plugin && pair.bodyB.plugin.ent;
        if (!a || !b) continue;
        // contact-based waking: any touch by a bird or an awake body wakes the frozen structure
        if (a.kind === 'bird') { this._wakeConnected(b); this._wake(a, 0); this._birdImpact(a, b); }
        else if (b.kind === 'bird') { this._wakeConnected(a); this._wake(b, 0); this._birdImpact(b, a); }
        else if (!a.isStatic && !b.isStatic && (!a.frozen || !b.frozen)) {
          if (a.frozen) this._wakeConnected(a);
          if (b.frozen) this._wakeConnected(b);
        }
        const n = pair.collision.normal;
        // use velocities captured before this physics step (collisionStart fires after the solver)
        const va = { x: pair.bodyA._pvx || 0, y: pair.bodyA._pvy || 0 };
        const vb = { x: pair.bodyB._pvx || 0, y: pair.bodyB._pvy || 0 };
        const dv = Math.abs((va.x - vb.x) * n.x + (va.y - vb.y) * n.y) * 60.0;
        if (dv <= 0) continue;
        // bomb bird auto-detonates on first impact
        for (const [bird, other] of [[a, b], [b, a]]) {
          if (bird.kind === 'bird' && bird.specialty === 'BOMB' && !bird.used && this.state === 'flying') {
            bird.used = true;
            const p = this.getPos(bird);
            this.pendingExplosions.push({ x: p.x, y: p.y, defn: bird.defn, source: bird });
          }
        }
        this._applyDamage(a, b, dv);
        this._applyDamage(b, a, dv);
      }
    }

    _birdImpact(bird, other) {
      if (!bird || bird.kind !== 'bird') return;
      if (other && other.kind === 'bird') return;
      bird.hit = true;
      if (this.time - (bird._hitSfxT || -9) > 0.22) {
        bird._hitSfxT = this.time;
        Sound.sfx('hit', 0.45);
      }
    }

    _applyDamage(target, source, dv) {
      if (!target || !target.alive) return;
      if (target.kind !== 'block' && target.kind !== 'pig' && target.kind !== 'bubble') return;
      if (target.isStatic && target.kind !== 'bubble') return;
      if (dv < DV_GATE) return;
      let dmg = (dv - DV_HALF) * 0.15;
      if (source && source.kind === 'bird') {
        const dm = (source.extra && source.extra.dm) ? source.extra.dm : [{}, {}];
        let mult = dm[0][target.material];
        if (mult === undefined || mult === null) mult = 1.0;
        if (mult <= 0) return;
        dmg *= mult;
        const vm = dm[1][target.material];
        if (vm) dmg *= vm;
        if (dmg > 6) Sound.sfx('hit', 0.35);
      } else {
        dmg *= 0.5;
      }
      this._damage(target, dmg, source);
    }

    _damage(target, dmg, source) {
      if (!target || !target.alive) return;
      dmg = dmg / (1 + 0.05 * Math.max(0, (target.defence || 1) - 1));
      target.hp -= dmg;
      if (target.hp <= 0) this._destroy(target);
      else if (target.frozen) this._wakeConnected(target);
    }

    _removeEnt(ent) {
      if (ent.body) {
        try { Composite.remove(this.engine.world, ent.body); } catch (e) {}
      }
      ent.alive = false;
    }

    _destroy(ent) {
      if (!ent.alive) return;
      ent.alive = false;
      this.score += ent.score || 0;
      const p = this.getPos(ent);
      if (ent.kind === 'pig') {
        this.pigs = this.pigs.filter(x => x !== ent);
        this.pigsLeft = this.pigs.length;
        this._spawnParticles(p.x, p.y, [120, 220, 90], 12);
        Sound.sfx('pig_destroyed', 0.55);
      } else if (ent.kind === 'bubble') {
        this.bubbles = this.bubbles.filter(x => x !== ent);
        for (const held of ent.holds) {
          held.holder = null;
          if (held.alive && held.body) {
            held.body.collisionFilter.group = 0;
            this._wakeConnected(held);
          }
        }
        ent.holds = [];
        this._spawnParticles(p.x, p.y, [180, 220, 255], 10);
      } else if (ent.kind === 'block') {
        this.blocks = this.blocks.filter(x => x !== ent);
        this._spawnParticles(p.x, p.y, [200, 180, 140], 10);
        Sound.sfx('block_destroyed', 0.35);
      }
      // wake bodies that were resting on / touching the destroyed object so supported structures collapse
      this._wakeAround(ent);
      const isTnt = ent.tnt && !ent.exploded;
      if (isTnt) {
        ent.exploded = true;
        // defer to after the physics step so blast velocities are not overwritten by the solver
        this.pendingExplosions.push({ x: p.x, y: p.y, defn: ent.defn, source: ent });
      }
      this._removeEnt(ent);
    }

    _drainExplosions() {
      let guard = 0;
      while (this.pendingExplosions.length && guard++ < 200) {
        const list = this.pendingExplosions.splice(0, this.pendingExplosions.length);
        for (const e of list) this._explodeAt(e.x, e.y, e.defn, e.source);
      }
      this.pendingExplosions.length = 0;
    }

    _explodeAt(wx, wy, defn, source) {
      defn = defn || {};
      let radius = num(defn.explosionRadius, 12) * PTW;
      if (radius <= 0) radius = 12 * PTW;
      const damage = num(defn.explosionDamage, 150) || 150;
      const force = num(defn.explosionForce, 15000) || 15000;
      this._spawnExplosion(wx, wy, radius);
      this.shake = Math.max(this.shake || 0, clamp(radius / 36, 4, 11));
      Sound.sfx('tnt_explosion', 0.75);
      const bodies = this.engine.world.bodies.slice();
      for (const body of bodies) {
        const ent = body.plugin && body.plugin.ent;
        if (!ent || ent === source || !ent.alive) continue;
        if (ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'bubble') continue;
        if (ent.isStatic && ent.kind !== 'bubble') continue;
        const ex = body.position.x, ey = body.position.y;
        const dx = ex - wx, dy = ey - wy;
        const d = Math.hypot(dx, dy);
        if (d > radius) continue;
        const falloff = 1 - d / radius;
        if (!ent.isStatic) {
          this._wakeConnected(ent);
          if (d > 1e-3) {
            const spd = clamp(force / 1400, 6, 20) * falloff; // px per step
            Body.setVelocity(body, {
              x: body.velocity.x + (dx / d) * spd,
              y: body.velocity.y + (dy / d) * spd
            });
          }
        }
        this._damage(ent, damage * falloff, source);
      }
    }

    _spawnExplosion(wx, wy, radius) {
      this.explosions.push({ x: wx, y: wy, r: radius, t: 0, life: 0.55, seed: (Math.random() - 0.5) * 0.7 });
      this._spawnParticles(wx, wy, [255, 170, 60], 26);
      this._spawnParticles(wx, wy, [255, 235, 150], 14);
    }

    _spawnParticles(wx, wy, color, n) {
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = 40 + Math.random() * 220;
        this.particles.push({
          x: wx, y: wy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          life: 0.35 + Math.random() * 0.5, max: 0.85, color, r: 2.5 + Math.random() * 3.5
        });
      }
    }

    /* -------------------------------------------------------------- input */
    pointerDown(sx, sy, btn) {
      this.mouse.x = sx; this.mouse.y = sy;
      if (btn === 2 || btn === 1) {
        this.panDrag = { sx, sy, panX: this.panX, panY: this.panY, camX: this.cam.x, camY: this.cam.y };
        return;
      }
      if (btn !== undefined && btn !== 0) return;
      if (this.result) { this._hit(this.resultButtons, sx, sy); return; }
      if (this.paused) { this._hit(this.pauseButtons, sx, sy); return; }
      // HUD buttons (official round pause / restart buttons, top-left)
      if (this.btnPause && sx >= this.btnPause.x && sx <= this.btnPause.x + this.btnPause.w && sy >= this.btnPause.y && sy <= this.btnPause.y + this.btnPause.h) {
        this.paused = true; return;
      }
      if (this.btnRestart && sx >= this.btnRestart.x && sx <= this.btnRestart.x + this.btnRestart.w && sy >= this.btnRestart.y && sy <= this.btnRestart.y + this.btnRestart.h) {
        Sound.sfx('launch', 0.4);
        this.app.startLevel(this.key); return;
      }
      if (this.state === 'aim' && this.activeBird) {
        const [axs, ays] = this.w2s(this.sling.x, this.sling.y);
        if (Math.hypot(sx - axs, sy - ays) < 190) {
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
        const dx = (sx - pd.sx) / this.cam.zoom, dy = (sy - pd.sy) / this.cam.zoom;
        this.panX = pd.panX - dx; this.panY = pd.panY - dy;
        this.cam.x = pd.camX - dx; this.cam.y = pd.camY - dy;
        return;
      }
      if (this.dragging) this._updateDrag(sx, sy);
    }
    pointerUp(sx, sy, btn) {
      if (this.panDrag) { this.panDrag = null; return; }
      if (this.dragging) {
        this.dragging = false;
        this._launch();
      }
    }
    _stateZoom() {
      return (this.state === 'aim') ? this.cam.baseZoom : this.cam.flightZoom;
    }
    wheel(delta, sx, sy) {
      if (this.paused || this.result) return;
      const oldF = this.zoomFactor;
      // normalize wheel delta: one typical notch (~100) = 10% zoom step
      const newF = clamp(oldF * Math.pow(1.1, -clamp(delta, -300, 300) / 100), 0.3, 12.0);
      if (newF === oldF) return;
      const hasMouse = (sx !== undefined && sy !== undefined && sx !== null);
      // world point under the cursor before zooming
      const wx = hasMouse ? (sx - W / 2) / this.cam.zoom + this.cam.x : this.cam.x;
      const wy = hasMouse ? (sy - H / 2) / this.cam.zoom + this.cam.y : this.cam.y;
      this.zoomFactor = newF;
      this.cam.zoom = this._stateZoom() * newF;
      if (hasMouse) {
        // move the camera so the world point stays exactly under the cursor
        const nx = wx - (sx - W / 2) / this.cam.zoom;
        const ny = wy - (sy - H / 2) / this.cam.zoom;
        const [tx, ty] = this._followTarget();
        const cxt = clamp(tx, this.cam.minx - 100, this.cam.maxx + 100);
        const cyt = clamp(ty, this.cam.miny - 100, this.cam.maxy + 100);
        this.panX = nx - cxt;
        this.panY = ny - cyt;
        this.cam.x = nx;
        this.cam.y = ny;
      }
    }
    _followTarget() {
      if (this.state === 'aim') return [this.cam.baseX, this.cam.baseY];
      return [this.cam.castleX, this.cam.castleY];
    }
    handleKey(k) {
      if (k === 'Escape') {
        if (this.result) { this.app.backToLevels(); return; }
        this.paused = !this.paused; this.showHelp = false; return;
      }
      if (k === 'r' || k === 'R') { this.app.startLevel(this.key); return; }
      if (this.paused) return;
      if (k === 'c' || k === 'C') {
        this.zoomFactor = 1; this.panX = 0; this.panY = 0;
        const [tx, ty] = this._followTarget();
        this.cam.zoom = this._stateZoom();
        this.cam.x = tx; this.cam.y = ty;
      }
      if (k === ' ') this._activateSpecial();
      const step = 90 / this.cam.zoom;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { this.panX -= step; this.cam.x -= step; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { this.panX += step; this.cam.x += step; }
      if (k === 'ArrowUp' || k === 'w' || k === 'W') { this.panY -= step; this.cam.y -= step; }
      if (k === 'ArrowDown' || k === 's' || k === 'S') { this.panY += step; this.cam.y += step; }
    }
    _hit(buttons, sx, sy) {
      if (!buttons) return;
      for (const b of buttons) {
        if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) { b.cb(); return; }
      }
    }
    _updateDrag(sx, sy) {
      const [mx, my] = this.s2w(sx, sy);
      let vx = mx - this.sling.x, vy = my - this.sling.y;
      const n = Math.hypot(vx, vy);
      if (n > MAX_PULL) { vx = vx / n * MAX_PULL; vy = vy / n * MAX_PULL; }
      this.dragVec = { x: vx, y: vy };
    }
    _launch() {
      const b = this.activeBird;
      if (!b) return;
      const dx = this.dragVec.x, dy = this.dragVec.y;
      const n = Math.hypot(dx, dy);
      if (n < 0.35 * PTW) { this.dragVec = { x: 0, y: 0 }; return; }
      const bx = this.sling.x + dx, by = this.sling.y + dy;
      const body = Bodies.circle(bx, by, Math.max(1, b.radius), {
        density: b.density * 0.001, friction: b.friction, frictionStatic: Math.max(0.6, b.friction), restitution: b.restitution, frictionAir: 0
      });
      body.plugin = { ent: b };
      b.body = body; b.isStatic = false; b.frozen = false;
      Composite.add(this.engine.world, body);
      Body.setVelocity(body, { x: (-dx * LAUNCH_K) / 60, y: (-dy * LAUNCH_K) / 60 });
      Body.setAngularVelocity(body, 0);
      b.used = false;
      this.state = 'flying';
      this.flyTimer = 0;
      this.usedSpecial = false;
      this.dragVec = { x: 0, y: 0 };
      Sound.sfx('bird 01 flying', 0.5);
      Sound.sfx('launch', 0.5);
    }

    _activateSpecial() {
      const b = this.activeBird;
      if (!b || b.used || !b.body || this.state !== 'flying') return;
      const sp = b.specialty;
      if (!sp) return;
      b.used = true;
      const pos = this.getPos(b);
      const wx = pos.x, wy = pos.y;
      const vel = b.body.velocity; // Matter step velocity
      if (sp === 'BOMB') {
        this._explodeAt(wx, wy, b.defn, b);
      } else if (sp === 'CLUSTER_BOMB') {
        const speed = Math.max(Math.hypot(vel.x, vel.y), 4);
        const ang = Math.atan2(vel.y, vel.x);
        for (const da of [-0.22, 0.22]) {
          const nb = Object.assign({}, b, {
            body: null, used: true, specialty: '', radius: b.radius * 0.8,
            name: b.name + '_split', extra: { dm: b.extra.dm, sn: null }
          });
          const body = Bodies.circle(wx, wy, nb.radius, {
            density: nb.density * 0.001, friction: nb.friction, restitution: nb.restitution, frictionAir: 0
          });
          body.plugin = { ent: nb };
          nb.body = body; nb.alive = true; nb.frozen = false;
          Composite.add(this.engine.world, body);
          Body.setVelocity(body, { x: Math.cos(ang + da) * speed, y: Math.sin(ang + da) * speed });
          this.splitBirds.push(nb);
        }
        Sound.sfx('split', 0.5);
      } else if (sp === 'BOOST') {
        const spd = Math.hypot(vel.x, vel.y);
        if (spd > 0.5) Body.setVelocity(b.body, { x: vel.x * 1.9, y: vel.y * 1.9 });
      } else if (sp === 'LASER') {
        let dx = vel.x, dy = vel.y;
        const l = Math.hypot(dx, dy);
        if (l < 0.5) { dx = 1; dy = -0.4; } else { dx /= l; dy /= l; }
        const len = 520;
        this.beam = { x1: wx, y1: wy, x2: wx + dx * len, y2: wy + dy * len, t: 0.35 };
        const ex = wx + dx * len, ey = wy + dy * len;
        for (const body of Composite.allBodies(this.engine.world)) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || ent === b || !ent.alive) continue;
          if (ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'bubble') continue;
          if (ent.isStatic && ent.kind !== 'bubble') continue;
          const tx = body.position.x, ty = body.position.y;
          const vx = ex - wx, vy = ey - wy, wxp = tx - wx, wyp = ty - wy;
          const t = clamp((wxp * vx + wyp * vy) / (vx * vx + vy * vy + 1e-6), 0, 1);
          const cx = wx + vx * t, cy = wy + vy * t;
          if (Math.hypot(tx - cx, ty - cy) <= 26 + Math.max(ent.radius || 0, 12)) {
            this._damage(ent, 55, b);
          }
        }
        Sound.sfx('laser', 0.5);
      } else if (sp === 'GRAVITY_FIELD') {
        this.tempWells.push({ x: wx, y: wy, r: 10 * PTW, t: 4.0 });
      } else if (sp === 'GLOBE') {
        this._explodeAt(wx, wy, { explosionRadius: 6, explosionDamage: 35 }, b);
      } else if (sp === 'SOUND') {
        this._explodeAt(wx, wy, { explosionRadius: 5, explosionDamage: 10 }, b);
      } else if (sp === 'TELEPORT') {
        const [mx, my] = this.s2w(this.mouse.x, this.mouse.y);
        Body.setPosition(b.body, { x: mx, y: my });
      }
    }

    /* ------------------------------------------------------------- update */
    update(dt) {
      this.time += dt;
      if (this.result) { this._updateResult(dt); return; }
      // official PausePage slides in/out with extendSpeed 5
      this.pauseT = clamp(this.pauseT + (this.paused ? 1 : -1) * dt * 5, 0, 1);
      if (this.paused) return;
      dt = Math.min(dt, 0.05);
      // temp gravity wells
      for (let i = this.tempWells.length - 1; i >= 0; i--) {
        const w = this.tempWells[i];
        w.t -= dt;
        if (w.t <= 0) { this.tempWells.splice(i, 1); continue; }
        this._applyWells([{ shape: 'circle', x: w.x, y: w.y, r: w.r, fmin: 4, fmax: 32, mm: 1 }]);
      }
      if (this.wells.length) this._applyWells(this.wells);
      // snapshot pre-step velocities for impact damage calculation
      const bodies = this.engine.world.bodies.slice();
      for (const b of bodies) { b._pvx = b.velocity.x; b._pvy = b.velocity.y; }
      Engine.update(this.engine, 1000 / 60);
      // hold frozen bodies at their authored pose
      for (const b of bodies) {
        const ent = b.plugin && b.plugin.ent;
        if (!ent || ent.isStatic || !ent.frozen || !ent.alive) continue;
        b.velocity.x = 0; b.velocity.y = 0; b.angularVelocity = 0;
        b.position.x = ent._ox; b.position.y = ent._oy;
        b.positionPrev.x = ent._ox; b.positionPrev.y = ent._oy;
        b.angle = ent._oang; b.anglePrev = ent._oang;
      }
      // out-of-bounds cleanup: pigs falling off screen count as destroyed, blocks vanish
      for (const b of bodies) {
        const ent = b.plugin && b.plugin.ent;
        if (!ent || !ent.alive || ent.isStatic) continue;
        if (ent.kind !== 'pig' && ent.kind !== 'block' && ent.kind !== 'bubble' && ent.kind !== 'bird') continue;
        const x = b.position.x, y = b.position.y;
        if (y > this.cam.maxy + 500 || y < this.cam.miny - 900 || x < this.cam.minx - 900 || x > this.cam.maxx + 900) {
          if (ent.kind === 'pig') {
            this._destroy(ent);
          } else if (ent.kind === 'block' && ent.tnt && !ent.exploded) {
            // TNT always detonates, even when knocked off-screen
            this._destroy(ent);
          } else if (ent.kind === 'block' || ent.kind === 'bubble') {
            if (ent.kind === 'block') this.blocks = this.blocks.filter(q => q !== ent);
            if (ent.kind === 'bubble') this.bubbles = this.bubbles.filter(q => q !== ent);
            this._removeEnt(ent);
          }
        }
      }
      // delayed explosions (bomb bird auto-detonation, TNT and chain reactions)
      this._drainExplosions();

      // particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 260 * dt; p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      // explosion effects + screen shake
      for (let i = this.explosions.length - 1; i >= 0; i--) {
        const e = this.explosions[i];
        e.t += dt;
        if (e.t >= e.life) this.explosions.splice(i, 1);
      }
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 32);
      if (this.beam) { this.beam.t -= dt; if (this.beam.t <= 0) this.beam = null; }

      // camera: aiming uses birdCameraData framing, after launch eases to castleCameraData overview
      if (this.state === 'aim') {
        this._follow(this.cam.baseX, this.cam.baseY, dt, 4, this.cam.baseZoom);
      } else {
        this._follow(this.cam.castleX, this.cam.castleY, dt, 2.4, this.cam.flightZoom);
      }
      this._checkState(dt);
    }

    _wellAccel(wells, px, py) {
      let ax = 0, ay = 0;
      for (const w of wells) {
        if (w.shape === 'box') {
          // Box gravity sensors (theme5 Red Planet): rotated box test in local space, but the pull is
          // toward the sensor centre in WORLD space. Calibrated against the official exe (T5_P1_72):
          // a ~= 33-42 px/s^2 toward the box centre = force * massMultiplier * gfm (no PTW scaling).
          const ca = Math.cos(-(w.ang || 0)), sa = Math.sin(-(w.ang || 0));
          const rx = px - w.x, ry = py - w.y;
          const lx = rx * ca - ry * sa, ly = rx * sa + ry * ca;
          const hw = w.w / 2, hh = w.h / 2;
          if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
            const dx = -rx, dy = -ry;
            const d = Math.hypot(dx, dy);
            const t = Math.max(Math.abs(lx) / hw, Math.abs(ly) / hh);
            const force = w.fmin + (w.fmax - w.fmin) * (1 - t);
            const a = force * w.mm * this.gfm;
            if (d > 1e-3) { ax += dx / d * a; ay += dy / d * a; }
          }
        } else {
          const dx = w.x - px, dy = w.y - py;
          const d2 = dx * dx + dy * dy;
          if (d2 > 1e-6 && d2 <= w.r * w.r) {
            const d = Math.sqrt(d2), t = d / w.r;
            const force = w.fmin + (w.fmax - w.fmin) * (1 - t);
            // calibrated against the official exe trajectory: a = force * massMultiplier * gfm * PTW
            const a = force * w.mm * this.gfm * PTW;
            ax += dx / d * a; ay += dy / d * a;
          }
        }
      }
      return [ax, ay];
    }

    _applyWells(wells) {
      for (const body of this.engine.world.bodies) {
        if (body.isStatic) continue;
        const ent = body.plugin && body.plugin.ent;
        if (!ent || !ent.alive || ent.frozen) continue;
        if (ent.kind !== 'bird' && ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'bubble') continue;
        const acc = this._wellAccel(wells, body.position.x, body.position.y);
        if (acc[0] || acc[1]) {
          // same scaling as Matter gravity: force = mass * accel / 1e6
          body.force.x += body.mass * acc[0] / 1e6;
          body.force.y += body.mass * acc[1] / 1e6;
        }
      }
    }

    _follow(tx, ty, dt, strength, targetZoom) {
      const k = Math.min(1, dt * strength);
      const zTarget = (targetZoom || this.cam.baseZoom) * this.zoomFactor;
      this.cam.zoom += (zTarget - this.cam.zoom) * k;
      if (this.panDrag) return;
      tx = clamp(tx, this.cam.minx - 100, this.cam.maxx + 100) + this.panX;
      ty = clamp(ty, this.cam.miny - 100, this.cam.maxy + 100) + this.panY;
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
    }

    _checkState(dt) {
      if ((this.state === 'aim' || this.state === 'flying') && this.pigsLeft <= 0) {
        this.state = 'won'; this.endTimer = 0; return;
      }
      if (this.state === 'won') {
        this.endTimer += dt;
        if (!this.result && this.endTimer > 1.5) this._finish(true);
        return;
      }
      if (this.state === 'lost') {
        this.endTimer += dt;
        if (!this.result && this.endTimer > 1.5) this._finish(false);
        return;
      }
      if (this.state !== 'flying') return;
      this.flyTimer += dt;
      const b = this.activeBird;
      let done = false, offscreen = false;
      if (!b || !b.body) { done = true; offscreen = true; }
      else {
        const p = this.getPos(b);
        const spd = Math.hypot(b.body.velocity.x, b.body.velocity.y) * 60;
        if (p.x < this.cam.minx - 420 || p.x > this.cam.maxx + 420 || p.y < this.cam.miny - 420 || p.y > this.cam.maxy + 420) {
          done = true; offscreen = true;
        } else if (this.flyTimer > 1.2 && spd < 30) {
          // let the bird rest visibly for a moment before the turn ends
          this.birdSettle += dt;
          if (this.birdSettle > 1.5) done = true;
        } else {
          this.birdSettle = 0;
        }
        if (!done && this.flyTimer > 6.5) done = true;
      }
      if (this.pigsLeft <= 0) { this.state = 'won'; this.endTimer = 0; return; }
      if (done) this._endTurn(offscreen);
    }

    _endTurn(offscreen) {
      // remove split clones
      if (this.splitBirds && this.splitBirds.length) {
        for (const nb of this.splitBirds) { if (nb.body) { try { Composite.remove(this.engine.world, nb.body); } catch (e) {} } }
        this.splitBirds = [];
      }
      // used bird stays where it came to rest (collided pose); only drop its body if it flew off-screen
      const used = this.activeBird;
      if (used) {
        used.resting = true;
        if (used.body && offscreen) {
          try { Composite.remove(this.engine.world, used.body); } catch (e) {}
          used.body = null;
        }
      }
      this.birdIndex++;
      if (this.pigsLeft <= 0) { this.state = 'won'; this.endTimer = 0; return; }
      if (this.birdIndex < this.birds.length) {
        this.activeBird = this.birds[this.birdIndex];
        this.dragVec = { x: 0, y: 0 };
        this.dragging = false;
        this.birdSettle = 0;
        this.state = 'aim';
      } else {
        this.state = 'lost'; this.endTimer = 0;
      }
    }

    _finish(won) {
      let bonus = 0;
      if (won) {
        const remaining = Math.max(0, this.birds.length - 1 - this.birdIndex);
        bonus = remaining * 10000;
        this.score += bonus;
      }
      const leaf = this.key.split('/').pop();
      const st = D.star[leaf];
      const silver = st ? num(st.silverScore, 25000) : 25000;
      const gold = st ? num(st.goldScore, 45000) : 45000;
      let stars = 0;
      if (won) stars = this.score >= gold ? 3 : (this.score >= silver ? 2 : 1);
      const prev = (this.app.save && this.app.save[this.key]) || null;
      const oldBest = prev && prev.score ? prev.score : 0;
      const newHighscore = won && this.score > oldBest;
      this.result = {
        won, score: this.score, bonus, stars, oldBest, newHighscore,
        t: 0, shade: 0, countT: 2.7,
        starShown: [false, false, false], starAge: [9, 9, 9],
        highT: -1, shakeT: 0, sparks: []
      };
      if (won) this.app.recordResult(this.key, this.score, stars);
      Sound.sfx(won ? 'level clear military a1' : 'level failed piglets a1', 0.5);
      this._buildResultButtons();
    }

    /* Official-style result buttons: round green icon buttons along the bottom (menu / restart / next). */
    _buildResultButtons() {
      this.resultButtons = [];
      const res = this.result;
      if (!res) return;
      const ws = H / 768;
      const spacing = 1024 * 0.1125 * ws;
      const by = H * 0.825;
      const items = res.won
        ? [
            { img: 'BTN_MENU', cb: () => this.app.backToLevels() },
            { img: 'BTN_RESTART', cb: () => this.app.startLevel(this.key) },
            { img: 'BTN_NEXT', cb: () => this.app.nextLevel(this.key) }
          ]
        : [
            { img: 'BTN_MENU', cb: () => this.app.backToLevels() },
            { img: 'BTN_RESTART', cb: () => this.app.startLevel(this.key) }
          ];
      const n = items.length;
      const bw = 99 * ws, bh = 103 * ws;
      for (let i = 0; i < n; i++) {
        const cx = W / 2 + (i - (n - 1) / 2) * spacing;
        const it = items[i];
        this.resultButtons.push({ x: cx - bw / 2, y: by - bh / 2, w: bw, h: bh, cx, cy: by, img: it.img, cb: it.cb, hover: 0 });
      }
    }

    _spawnResultSparks(cx, cy, n, colors) {
      const r = this.result;
      if (!r) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = 70 + Math.random() * 260;
        r.sparks.push({
          x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
          life: 0.4 + Math.random() * 0.5, max: 0.9,
          color: colors[(Math.random() * colors.length) | 0], r: 2 + Math.random() * 3.2
        });
      }
    }

    /* Result screen animation: shade fade, stars popping one by one, score count-up, highscore badge. */
    _updateResult(dt) {
      const r = this.result;
      if (!r) return;
      r.t += dt;
      r.shade = Math.min(0.65, r.shade + dt * 2.4);
      const ws = H / 768;
      if (r.won) {
        for (let i = 0; i < 3; i++) {
          r.starAge[i] += dt;
          const th = (i + 0.5) / 1.25; // 0.4s, 1.2s, 2.0s
          if (r.stars > i && r.t >= th && !r.starShown[i]) {
            r.starShown[i] = true; r.starAge[i] = 0;
            Sound.sfx('star_' + (i + 1), 0.6);
            this._spawnResultSparks(W / 2 + (i - 1) * 1024 * 0.125 * ws, H * 0.375, 16, ['255,235,120', '255,255,255', '255,200,60']);
          }
        }
        if (r.newHighscore && r.t >= r.countT + 1.0) {
          if (r.highT < 0) {
            r.highT = 0;
            Sound.sfx('highscore', 0.6);
            this._spawnResultSparks(W / 2 + 0.2 * 1024 * ws, H * 0.6, 20, ['255,235,120', '255,255,255', '255,190,60']);
          } else r.highT += dt;
          r.shakeT = r.highT < 0.25 ? 0.25 * (1 - r.highT / 0.25) : 0;
        }
      }
      for (let i = r.sparks.length - 1; i >= 0; i--) {
        const s = r.sparks[i];
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; s.life -= dt;
        if (s.life <= 0) r.sparks.splice(i, 1);
      }
      for (const b of (this.resultButtons || [])) {
        const over = this.mouse.x >= b.x && this.mouse.x <= b.x + b.w && this.mouse.y >= b.y && this.mouse.y <= b.y + b.h;
        b.hover += ((over ? 1 : 0) - b.hover) * Math.min(1, dt * 14);
      }
    }

    /* --------------------------------------------------------------- draw */
    _buildBackground() {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      const theme = this.theme || {};
      let base = [18, 36, 72];
      if (Array.isArray(theme.skyColor) && theme.skyColor.length >= 3) base = theme.skyColor.slice(0, 3).map(v => v | 0);
      else if (theme.skyColor && typeof theme.skyColor === 'object') base = [num(theme.skyColor.r, 19), num(theme.skyColor.g, 59), num(theme.skyColor.b, 108)];
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, `rgb(${base[0]},${base[1]},${base[2]})`);
      grad.addColorStop(1, `rgb(${(base[0] * 0.55) | 0},${(base[1] * 0.55) | 0},${(base[2] * 0.55) | 0})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      let layers = theme.bgLayers || {};
      let items = [];
      if (Array.isArray(layers)) items = layers.map((v, i) => [String(i + 1), v]);
      else items = Object.keys(layers).map(k => [k, layers[k]]).sort((a, b) => (+a[0]) - (+b[0]));
      const ds = H / 768; // layers are authored against the 1024x768 iPad design height
      for (const [, ly] of items) {
        if (!ly || typeof ly !== 'object' || !ly.sprite) continue;
        let spr = ly.sprite;
        if (!Bank.has(spr) && spr.endsWith('_BG_1')) {
          const alt = spr.slice(0, -5) + '_BG_BASE';
          if (Bank.has(alt)) spr = alt;
        }
        if (!Bank.has(spr)) continue;
        const r = Bank.getSprite(spr);
        if (!r || r.w < 8 || r.h < 8) continue;
        if (r.w >= 600 && r.h >= 400) {
          // full-screen backdrop (moon/space): cover the canvas, anchored to the top
          const k = Math.max(W / r.w, H / r.h);
          const dw = r.w * k, dh = r.h * k;
          ctx.drawImage(r.canvas, (W - dw) / 2, 0, dw, dh);
        } else {
          // parallax strip (clouds / ground / horizon): tiled horizontally at its authored offsetY
          const sc = (num(ly.scale, 1) || 1) * ds;
          const dw = r.w * sc, dh = r.h * sc;
          const y = num(ly.offsetY, 620) * ds;
          const ox = num(ly.offsetX, 0) * ds;
          for (let x = ((ox % dw) + dw) % dw - dw; x < W; x += dw) {
            ctx.drawImage(r.canvas, x, y, dw, dh);
          }
        }
      }
      this.bgCanvas = c;
    }

    _damageSprite(ent) {
      const ds = ent.damageSprites;
      if (!ds || !ent.maxHp || ent.maxHp > 1e8) return ent.sprite;
      const pct = 100 * Math.max(0, ent.hp) / ent.maxHp;
      for (const k in ds) {
        const info = ds[k];
        if (info && pct >= num(info.min, -1000) && pct <= num(info.max, 100)) {
          return info.sprite || ent.sprite;
        }
      }
      return ent.sprite;
    }

    _drawEnt(ctx, ent, spriteName, extraScale) {
      if (!spriteName) return;
      const p = this.getPos(ent);
      const [sx, sy] = this.w2s(p.x, p.y);
      Bank.draw(ctx, spriteName, sx, sy, p.ang, this.cam.zoom * (ent.scale || 1) * (extraScale || 1));
    }

    draw(ctx) {
      const cam = this.cam;
      ctx.drawImage(this.bgCanvas, 0, 0);
      // screen-space culling helper
      const vis = (sx, sy, br) => sx + br >= 0 && sx - br <= W && sy + br >= 0 && sy - br <= H;
      const worldBodies = this.engine.world.bodies;
      // camera shake for explosions
      let shx = 0, shy = 0;
      if (this.shake > 0.05) {
        shx = (Math.random() * 2 - 1) * this.shake;
        shy = (Math.random() * 2 - 1) * this.shake;
      }
      ctx.save();
      if (shx || shy) ctx.translate(shx, shy);

      // decos
      for (const d of this.decos) {
        const [sx, sy] = this.w2s(d.x, d.y);
        if (sx < -250 || sx > W + 250 || sy < -250 || sy > H + 250) continue;
        Bank.draw(ctx, d.sprite, sx, sy, d.ang, cam.zoom * d.scale, 0.92);
      }
      // static + blocks
      for (const body of worldBodies) {
        const ent = body.plugin && body.plugin.ent;
        if (!ent || !ent.alive) continue;
        if (ent.kind !== 'static' && ent.kind !== 'block') continue;
        const p = this.getPos(ent);
        const [sx, sy] = this.w2s(p.x, p.y);
        const br = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2) * Math.max(1, ent.scale || 1) * cam.zoom + 16;
        if (!vis(sx, sy, br)) continue;
        if (ent.textured && this._drawTextured(ctx, ent, ent.textured)) continue;
        const spr = ent.kind === 'block' ? this._damageSprite(ent) : ent.sprite;
        if (spr && Bank.has(spr)) Bank.draw(ctx, spr, sx, sy, p.ang, cam.zoom * (ent.scale || 1));
        else this._fallback(ctx, ent);
      }
      // bubbles + pigs
      for (const body of worldBodies) {
        const ent = body.plugin && body.plugin.ent;
        if (!ent || !ent.alive) continue;
        if (ent.kind === 'bubble') {
          const p = this.getPos(ent);
          const [sx, sy] = this.w2s(p.x, p.y);
          const br = (ent.radius || 20) * Math.max(1, ent.scale || 1) * cam.zoom + 16;
          if (!vis(sx, sy, br)) continue;
          if (ent.sprite && Bank.has(ent.sprite)) this._drawEnt(ctx, ent, ent.sprite);
          else {
            ctx.strokeStyle = 'rgba(170,220,255,0.9)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(4, ent.radius * cam.zoom), 0, Math.PI * 2); ctx.stroke();
          }
        } else if (ent.kind === 'pig') {
          const p = this.getPos(ent);
          const [sx, sy] = this.w2s(p.x, p.y);
          const br = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2) * Math.max(1, ent.scale || 1) * cam.zoom + 16;
          if (!vis(sx, sy, br)) continue;
          const spr = this._pigSprite(ent);
          if (spr && Bank.has(spr)) this._drawEnt(ctx, ent, spr);
          else if (ent.sprite && Bank.has(ent.sprite)) this._drawEnt(ctx, ent, ent.sprite);
          else this._fallback(ctx, ent, '#78d25a');
        }
      }

      this._drawSlingBack(ctx);

      // birds: idle / pull-face / flying / collided resting / cheering on level clear
      const tAnim = this.time;
      const cheering = (this.state === 'won');
      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        const anim = b.anim || (b.anim = this._birdAnimSprites(b.defn, b.sprite));
        if (i < this.birdIndex) {
          // used bird stays visible where it came to rest
          if (!b.body || !b.alive) continue;
          const p = this.getPos(b);
          const [sx, sy] = this.w2s(p.x, p.y);
          const spd = Math.hypot(b.body.velocity.x, b.body.velocity.y) * 60;
          let spr = anim.collided;
          let hop = 0;
          if (cheering && spd < 160) {
            spr = (Math.floor((tAnim + i * 0.37) / 0.16) % 2 === 0) ? anim.cheer1 : anim.cheer2;
            hop = Math.abs(Math.sin((tAnim + i * 0.5) * 6)) * 7 * cam.zoom;
            Bank.draw(ctx, spr, sx, sy - hop, 0, cam.zoom);
          } else {
            Bank.draw(ctx, spr, sx, sy, p.ang, cam.zoom);
          }
          continue;
        }
        if (b === this.activeBird) {
          if (this.state === 'aim') {
            const [sx, sy] = this.w2s(this.sling.x + this.dragVec.x, this.sling.y + this.dragVec.y);
            let spr = anim.normal;
            const pull = Math.hypot(this.dragVec.x, this.dragVec.y);
            if (this.dragging && pull > MAX_PULL * 0.8) spr = anim.scream;
            else if (!this.dragging && ((tAnim + i * 1.3) % 3.8) > 3.62) spr = anim.blink;
            Bank.draw(ctx, spr, sx, sy, this.slingAngle || 0, cam.zoom);
          } else if (b.body) {
            const p = this.getPos(b);
            const [sx, sy] = this.w2s(p.x, p.y);
            const spd = Math.hypot(b.body.velocity.x, b.body.velocity.y) * 60;
            let spr;
            if (cheering && spd < 160) {
              spr = (Math.floor((tAnim + i * 0.37) / 0.16) % 2 === 0) ? anim.cheer1 : anim.cheer2;
              const hop = Math.abs(Math.sin((tAnim + i * 0.5) * 6)) * 7 * cam.zoom;
              Bank.draw(ctx, spr, sx, sy - hop, 0, cam.zoom);
              continue;
            } else if (this.state === 'flying' || this.state === 'won') {
              spr = (b.hit && spd < 90) ? anim.collided : ((Math.floor(tAnim / 0.07) % 2 === 0) ? anim.fly1 : anim.fly2);
            } else {
              spr = anim.collided;
            }
            Bank.draw(ctx, spr, sx, sy, p.ang, cam.zoom);
          }
        } else {
          // waiting bird on the slingshot planet
          const [sx, sy] = this.w2s(b.extra.ox, b.extra.oy);
          let spr = anim.normal;
          let hop = 0;
          if (cheering) {
            spr = (Math.floor((tAnim + i * 0.37) / 0.16) % 2 === 0) ? anim.cheer1 : anim.cheer2;
            hop = Math.abs(Math.sin((tAnim + i * 0.5) * 6)) * 7 * cam.zoom;
          } else if (((tAnim + i * 1.1) % 4.4) > 4.22) {
            spr = anim.blink;
          }
          Bank.draw(ctx, spr, sx, sy - hop, 0, cam.zoom);
        }
      }
      if (this.splitBirds) {
        for (const nb of this.splitBirds) {
          if (nb.alive && nb.body && nb.sprite && Bank.has(nb.sprite)) {
            const spr = (Math.floor(tAnim / 0.07) % 2 === 0 && Bank.has('BIRD_SPACE_BLUE_FLY_1')) ? 'BIRD_SPACE_BLUE_FLY_1' : nb.sprite;
            this._drawEnt(ctx, nb, spr);
          }
        }
      }

      this._drawSlingFront(ctx);

      // gravity fields (planet gravity wells / temporary fields)
      this._drawGravityFields(ctx);

      // explosion effects
      this._drawExplosions(ctx);

      // particles
      for (const p of this.particles) {
        const [sx, sy] = this.w2s(p.x, p.y);
        if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = `rgb(${p.color[0]},${p.color[1]},${p.color[2]})`;
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, p.r * cam.zoom), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // laser beam
      if (this.beam) {
        const [x1, y1] = this.w2s(this.beam.x1, this.beam.y1);
        const [x2, y2] = this.w2s(this.beam.x2, this.beam.y2);
        ctx.strokeStyle = '#ff4040'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }

      // trajectory preview
      if (this.state === 'aim' && this.dragging && this.activeBird) this._drawTrajectory(ctx);

      ctx.restore();

      if (!this.paused) this._drawHud(ctx);
      if (this.pauseT > 0) this._drawPause(ctx);
      if (this.result) this._drawResult(ctx);
    }

    _drawExplosions(ctx) {
      if (!this.explosions || !this.explosions.length) return;
      const z = this.cam.zoom;
      const frames = ['PARTICLE_EXPLOSSION_1', 'PARTICLE_EXPLOSSION_2', 'PARTICLE_EXPLOSSION_3', 'PARTICLE_EXPLOSSION_4', 'PARTICLE_EXPLOSSION_5'];
      for (const e of this.explosions) {
        const k = clamp(e.t / e.life, 0, 1);
        const [sx, sy] = this.w2s(e.x, e.y);
        const r = e.r * z;
        if (sx + r < 0 || sx - r > W || sy + r < 0 || sy - r > H) continue;
        // expanding shockwave ring
        const ringR = r * (0.25 + 0.85 * k);
        ctx.strokeStyle = `rgba(255,225,170,${(1 - k) * 0.55})`;
        ctx.lineWidth = Math.max(1, (1 - k) * 8 * z);
        ctx.beginPath(); ctx.arc(sx, sy, ringR, 0, Math.PI * 2); ctx.stroke();
        // bright flash core early on
        if (k < 0.5) {
          const a = (1 - k / 0.5) * 0.85;
          const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.75);
          g.addColorStop(0, `rgba(255,255,235,${a})`);
          g.addColorStop(0.45, `rgba(255,190,80,${a * 0.7})`);
          g.addColorStop(1, 'rgba(255,120,30,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(sx, sy, r * 0.75, 0, Math.PI * 2); ctx.fill();
        }
        // cartoon explosion cloud sequence
        const idx = Math.min(frames.length - 1, Math.floor(k * frames.length));
        const spr = frames[idx];
        if (Bank.has(spr)) {
          const scale = (r * 1.55 * (0.45 + 0.75 * k)) / 100;
          Bank.draw(ctx, spr, sx, sy, e.seed || 0, scale, Math.max(0, 1 - k * k));
        }
      }
    }

    _drawTextured(ctx, ent, texName) {
      if (!this._texCache) this._texCache = {};
      if (!(texName in this._texCache)) {
        const img = Bank.images[texName] || Bank.images[texName + '.png'] || null;
        this._texCache[texName] = img;
      }
      const img = this._texCache[texName];
      if (!img) return false;
      const isCircle = (ent.shapeKind === 'circle' || ent.radius > 0);
      const w = isCircle ? ent.radius * 2 : ent.width;
      const h = isCircle ? ent.radius * 2 : ent.height;
      if (!this._texEntCache) this._texEntCache = {};
      const key = texName + '|' + (isCircle ? 'c' + ent.radius.toFixed(1) : 'b' + ent.width.toFixed(1) + 'x' + ent.height.toFixed(1));
      let tc = this._texEntCache[key];
      if (!tc) {
        // pre-render the textured shape once (pattern fills every frame are very slow)
        const res = Math.min(2, 768 / Math.max(w, h, 1));
        tc = document.createElement('canvas');
        tc.width = Math.max(2, Math.round(w * res));
        tc.height = Math.max(2, Math.round(h * res));
        const c = tc.getContext('2d');
        c.scale(tc.width / w, tc.height / h);
        c.translate(w / 2, h / 2);
        const pat = c.createPattern(img, 'repeat');
        if (!pat) return false;
        c.fillStyle = pat;
        if (isCircle) {
          const r = ent.radius;
          c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.closePath();
          c.fill();
          const grad = c.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
          grad.addColorStop(0, 'rgba(255,255,255,0.10)');
          grad.addColorStop(0.7, 'rgba(0,0,0,0)');
          grad.addColorStop(1, 'rgba(0,0,0,0.35)');
          c.fillStyle = grad;
          c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
        } else {
          c.fillRect(-w / 2, -h / 2, w, h);
          c.strokeStyle = 'rgba(0,0,0,0.18)';
          c.lineWidth = 1;
          c.strokeRect(-w / 2, -h / 2, w, h);
        }
        this._texEntCache[key] = tc;
      }
      const p = this.getPos(ent);
      const [sx, sy] = this.w2s(p.x, p.y);
      const z = this.cam.zoom;
      const dw = w * z, dh = h * z;
      if (p.ang) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(p.ang);
        ctx.drawImage(tc, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(tc, sx - dw / 2, sy - dh / 2, dw, dh);
      }
      return true;
    }

    _fallback(ctx, ent, color) {
      if (!ent.body) return;
      const p = this.getPos(ent);
      const [sx, sy] = this.w2s(p.x, p.y);
      ctx.fillStyle = color || '#aaa';
      if (ent.shapeKind === 'circle' || ent.radius > 0) {
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, ent.radius * this.cam.zoom), 0, Math.PI * 2); ctx.fill();
      } else {
        const w = Math.max(2, ent.width * this.cam.zoom), h = Math.max(2, ent.height * this.cam.zoom);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(p.ang); ctx.fillRect(-w / 2, -h / 2, w, h); ctx.restore();
      }
    }

    _fieldSprite(tint, R) {
      const key = tint + '|' + R;
      let cv = this._fieldCache[key];
      if (cv) return cv;
      const pad = 2;
      cv = document.createElement('canvas');
      cv.width = (R + pad) * 2; cv.height = (R + pad) * 2;
      const c = cv.getContext('2d');
      const cx = R + pad, cy = R + pad;
      const g = c.createRadialGradient(cx, cy, R * 0.5, cx, cy, R);
      g.addColorStop(0, `rgba(${tint},0)`);
      g.addColorStop(0.70, `rgba(${tint},0.03)`);
      g.addColorStop(0.88, `rgba(${tint},0.10)`);
      g.addColorStop(0.955, `rgba(140,205,255,0.34)`);
      g.addColorStop(0.982, 'rgba(215,242,255,0.80)');
      g.addColorStop(0.995, 'rgba(255,255,255,0.92)');
      g.addColorStop(1, 'rgba(180,230,255,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(205,240,255,0.55)'; c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, R * 0.978, 0, Math.PI * 2); c.stroke();
      this._fieldCache[key] = cv;
      const keys = Object.keys(this._fieldCache);
      if (keys.length > 80) for (let i = 0; i < 40; i++) delete this._fieldCache[keys[i]];
      return cv;
    }

    _drawGravityFields(ctx) {
      const z = this.cam.zoom;
      const drawCircleField = (sx, sy, r, tint) => {
        if (r < 3) return;
        if (sx + r < 0 || sx - r > W || sy + r < 0 || sy - r > H) return;
        const R = Math.max(4, Math.round(r));
        const cv = this._fieldSprite(tint, R);
        ctx.drawImage(cv, sx - R - 2, sy - R - 2);
      };
      for (const w of this.wells) {
        // box gravity sensors are invisible in the official game (only circular planet fields are shown)
        if (w.shape === 'box') continue;
        const [sx, sy] = this.w2s(w.x, w.y);
        drawCircleField(sx, sy, w.r * z, '110,180,255');
      }
      for (const w of this.tempWells) {
        const [sx, sy] = this.w2s(w.x, w.y);
        drawCircleField(sx, sy, w.r * z, '170,140,255');
      }
    }

    _drawSlingBack(ctx) {
      const [sx, sy] = this.w2s(this.sling.x, this.sling.y);
      const z = this.cam.zoom;
      const th = this.slingAngle || 0;
      if (Bank.has('SLING_SHOT_01_BACK')) {
        Bank.draw(ctx, 'SLING_SHOT_01_BACK', sx, sy, th, z);
      } else {
        ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = Math.max(2, 7 * z);
        ctx.beginPath(); ctx.moveTo(sx, sy + 46 * z); ctx.lineTo(sx - 13 * z, sy - 8 * z);
        ctx.moveTo(sx, sy + 46 * z); ctx.lineTo(sx + 13 * z, sy - 8 * z); ctx.stroke();
      }
    }

    _drawSlingFront(ctx) {
      const [sx, sy] = this.w2s(this.sling.x, this.sling.y);
      const z = this.cam.zoom;
      const th = this.slingAngle || 0;
      if (this.state === 'aim' && this.activeBird) {
        const [bsx, bsy] = this.w2s(this.sling.x + this.dragVec.x, this.sling.y + this.dragVec.y);
        const [olx, oly] = this._rot(-13, -19, th);
        const [orx, ory] = this._rot(14, -19, th);
        const [tlx, tly] = this.w2s(this.sling.x + olx, this.sling.y + oly);
        const [trx, try_] = this.w2s(this.sling.x + orx, this.sling.y + ory);
        ctx.strokeStyle = '#2e1c12'; ctx.lineWidth = Math.max(2, 4 * z);
        ctx.beginPath(); ctx.moveTo(tlx, tly); ctx.lineTo(bsx, bsy); ctx.moveTo(trx, try_); ctx.lineTo(bsx, bsy); ctx.stroke();
        if (Bank.has('SLING_HOLDER')) Bank.draw(ctx, 'SLING_HOLDER', bsx, bsy, th, z);
      }
      if (Bank.has('SLING_SHOT_01_FRONT')) Bank.draw(ctx, 'SLING_SHOT_01_FRONT', sx, sy, th, z);
    }

    _drawTrajectory(ctx) {
      const dx = this.dragVec.x, dy = this.dragVec.y;
      let px = this.sling.x + dx, py = this.sling.y + dy;
      let vx = -dx * LAUNCH_K, vy = -dy * LAUNCH_K;
      const g = this.gpx;
      const dt = 1 / 60;
      const wells = this.wells.slice();
      for (let i = 0; i < 150; i++) {
        const acc = this._wellAccel(wells, px, py);
        const ax = acc[0], ay = g + acc[1];
        vx += ax * dt; vy += ay * dt;
        px += vx * dt; py += vy * dt;
        if (i % 3 === 0) {
          const [sx, sy] = this.w2s(px, py);
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) {
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, 3 * this.cam.zoom + 1), 0, Math.PI * 2); ctx.fill();
          }
        }
        if (py < this.cam.miny - 500 || py > this.cam.maxy + 500 || px > this.cam.maxx + 500 || px < this.cam.minx - 500) break;
      }
    }

    _drawHud(ctx) {
      const ws = H / 768;
      const bs = ws * 0.66;
      // official HUD: round pause / restart buttons at top-left
      const pcx = 46, pcy = 46, rcx = 46 + 99 * bs * 1.05, rcy = 46;
      const half = 99 * bs * 0.5;
      this.btnPause = { x: pcx - half, y: pcy - half, w: half * 2, h: half * 2 };
      this.btnRestart = { x: rcx - half, y: rcy - half, w: half * 2, h: half * 2 };
      const hovP = this._hover(this.btnPause), hovR = this._hover(this.btnRestart);
      if (Bank.has('BTN_PAUSE')) Bank.draw(ctx, 'BTN_PAUSE', pcx, pcy, 0, bs * (1 + 0.07 * hovP));
      else { ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.arc(pcx, pcy, half, 0, Math.PI * 2); ctx.fill(); }
      if (Bank.has('BTN_RESTART')) Bank.draw(ctx, 'BTN_RESTART', rcx, rcy, 0, bs * (1 + 0.07 * hovR));
      else { ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.arc(rcx, rcy, half, 0, Math.PI * 2); ctx.fill(); }
      // official score readout at top-right: small SCORE label + big number
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText('SCORE', W - 24, 22);
      ctx.font = '900 38px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(10,20,40,0.75)'; ctx.lineWidth = 6;
      ctx.strokeText(String(this.score), W - 24, 54);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(this.score), W - 24, 54);
      // ability hint
      const b = this.activeBird;
      if (this.state === 'flying' && b && b.specialty && !b.used) {
        const hints = { BOMB: '点击引爆！', CLUSTER_BOMB: '点击分裂成三只！', BOOST: '点击加速！', LASER: '点击发射激光！', GRAVITY_FIELD: '点击生成引力场！', GLOBE: '点击膨胀冲击！', SOUND: '点击发出声波！', TELEPORT: '点击传送到鼠标位置！' };
        const hint = hints[b.specialty];
        if (hint) {
          ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
          const tw = ctx.measureText(hint).width;
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          roundRect(ctx, W / 2 - tw / 2 - 18, H - 70, tw + 36, 42, 10); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
          ctx.fillText(hint, W / 2, H - 49);
        }
      }
      ctx.textAlign = 'left';
    }
    _hover(r) {
      return this.mouse.x >= r.x && this.mouse.x <= r.x + r.w && this.mouse.y >= r.y && this.mouse.y <= r.y + r.h;
    }

    _levelLabel() {
      const folder = this.key.split('/')[0];
      const ci = D.chapters.findIndex(c => c.id === folder);
      const ch = ci >= 0 ? D.chapters[ci] : null;
      let no = 1;
      if (ch && ch.levels) {
        const idx = ch.levels.indexOf(this.key);
        if (idx >= 0) no = idx + 1;
      }
      return (ci >= 0 ? ci + 1 : 1) + '-' + no;
    }
    /* Official PausePage: left slide-out panel with MENU_PAUSE_BG / BACKGROUND / STARS and round icon buttons. */
    _drawPause(ctx) {
      const t = this.pauseT;
      if (t <= 0) return;
      const ws = H / 768;
      const outline = Bank.getSprite('MENU_PAUSE_BG');
      const totalW = (outline ? outline.w : 283) * ws;
      const outlineH = outline ? outline.h : 767;
      // dim the frozen level behind the sliding panel
      ctx.fillStyle = `rgba(0,0,0,${0.55 * t})`;
      ctx.fillRect(0, 0, W, H);
      // official slideFrame: x = (extendState - 1) * totalW
      const fx = (t - 1) * totalW;
      ctx.save();
      ctx.translate(fx, 0);
      const fillH = H / outlineH;
      const bg = Bank.getSprite('MENU_PAUSE_BACKGROUND');
      if (bg) ctx.drawImage(bg.canvas, totalW / 2 - bg.ax * ws, H / 2 - bg.ay * fillH, bg.w * ws, bg.h * fillH);
      const stars = Bank.getSprite('MENU_PAUSE_STARS');
      if (stars) ctx.drawImage(stars.canvas, totalW / 2 - stars.ax * ws, H / 2 - stars.ay * fillH, stars.w * ws, stars.h * fillH);
      if (outline) ctx.drawImage(outline.canvas, totalW / 2 - outline.ax * ws, H / 2 - outline.ay * fillH, outline.w * ws, outline.h * fillH);
      // contentFrame layout from PausePage.lua
      const frameTop = Bank.getSprite('FRAME_MENU_TOP');
      const offX = 82 * 0.1 * ws;
      const offY = 86 * 0.1 * ws + Math.max(0, H / outlineH - 1) * (frameTop ? frameTop.h : 16);
      const cw = totalW - offX;
      const chh = H - offY - 82 * 0.5 * ws;
      const resume = { x: offX + 41 * ws, y: offY + 43 * ws };
      const help = { x: offX + cw * 0.5 + 41 * ws, y: offY + chh - 41 * ws };
      const restart = { x: (resume.x + help.x) / 2, y: offY + H * 0.5 - 103 * ws };
      const menu = { x: restart.x, y: restart.y + 103 * 1.2 * ws };
      const sounds = { x: resume.x, y: help.y };
      this.pauseButtons = [];
      const addBtn = (name, pt, size, cb) => {
        const r = Bank.getSprite(name);
        const w = (r ? r.w : size[0]) * ws, h = (r ? r.h : size[1]) * ws;
        const rect = { x: fx + pt.x - w / 2, y: pt.y - h / 2, w, h };
        const hov = this._hover(rect);
        if (r) Bank.draw(ctx, name, pt.x, pt.y, 0, ws * (1 + 0.07 * hov));
        this.pauseButtons.push({ x: rect.x, y: rect.y, w, h, cb });
      };
      addBtn('BTN_RESUME_SMALL', resume, [82, 86], () => { this.paused = false; this.showHelp = false; });
      addBtn('BTN_RESTART', restart, [99, 103], () => this.app.startLevel(this.key));
      addBtn('BTN_MENU', menu, [99, 103], () => this.app.backToLevels());
      addBtn(Sound.enabled ? 'BTN_SFX_SMALL' : 'BTN_SFX_OFF_SMALL', sounds, [82, 86], () => { Sound.toggle(); });
      addBtn('BTN_HELP_SMALL', help, [82, 86], () => { this.showHelp = !this.showHelp; });
      // level number in official green headline style (e.g. 1-1)
      const label = this._levelLabel();
      ctx.font = `900 ${Math.round(34 * ws)}px "Arial Black", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = 6 * ws;
      ctx.strokeStyle = '#1f3d12'; ctx.strokeText(label, offX + cw * 0.65, resume.y);
      ctx.fillStyle = '#8ee23a'; ctx.fillText(label, offX + cw * 0.65, resume.y);
      ctx.textAlign = 'left';
      if (this.showHelp) {
        ctx.fillStyle = 'rgba(8,16,32,0.86)';
        ctx.fillRect(0, 0, W, H);
        const lines = [
          '操作说明',
          '左键拖拽弹弓上的小鸟发射',
          '飞行中点击 / 空格 释放小鸟技能',
          '右键或中键拖动画面 · WASD 移动视角',
          '滚轮以鼠标位置缩放 · C 复位视角',
          'R 重新开始 · ESC 暂停 / 继续',
          '',
          '点击任意位置关闭'
        ];
        ctx.textAlign = 'center';
        lines.forEach((s, i) => {
          ctx.font = (i === 0 ? 'bold 34px' : 'bold 22px') + ' "Microsoft YaHei", sans-serif';
          ctx.fillStyle = i === 0 ? '#ffe680' : (i === lines.length - 1 ? 'rgba(255,255,255,0.7)' : '#ffffff');
          ctx.fillText(s, W / 2, H / 2 - 150 + i * 44);
        });
        ctx.textAlign = 'left';
        this.pauseButtons.unshift({ x: 0, y: 0, w: W, h: H, cb: () => { this.showHelp = false; } });
      }
      ctx.restore();
      ctx.textAlign = 'left';
    }

    _drawResult(ctx) {
      const r = this.result;
      if (!r) return;
      const ws = H / 768;      // official reference scale (ReferenceScaler.getWorldScale)
      const refW = 1024;
      // dim the frozen scene (official shade max 0.65)
      ctx.fillStyle = `rgba(0,0,0,${r.shade.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      let shx = 0, shy = 0;
      if (r.shakeT > 0) {
        const k = r.shakeT / 0.25;
        shx = (Math.random() * 2 - 1) * 7 * k;
        shy = (Math.random() * 2 - 1) * 7 * k;
      }
      ctx.save();
      ctx.translate(shx, shy);
      // official level-end backdrop: dark blue banner + star strip + rounded frame
      if (Bank.has('MENU_LEVEL_END_BACKGROUND')) Bank.draw(ctx, 'MENU_LEVEL_END_BACKGROUND', W / 2, H / 2, 0, ws);
      if (Bank.has('MENU_LEVEL_END_STARS')) Bank.draw(ctx, 'MENU_LEVEL_END_STARS', W / 2, H / 2, 0, ws);
      if (Bank.has('MENU_RESULT_BG')) {
        const fr = Bank.getSprite('MENU_RESULT_BG');
        if (fr) {
          ctx.save();
          ctx.translate(W / 2, H / 2);
          ctx.scale(ws, H / fr.h);
          ctx.drawImage(fr.canvas, -fr.ax, -fr.ay);
          ctx.restore();
        }
      }
      // title
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const title = r.won ? '关卡完成！' : '关卡失败！';
      const ty = H * (r.won ? 0.12 : 0.15);
      ctx.font = `900 ${Math.round(46 * ws * 1.1)}px "Arial Black", "Microsoft YaHei", sans-serif`;
      ctx.strokeStyle = '#16243f'; ctx.lineWidth = 10;
      ctx.strokeText(title, W / 2, ty);
      const tg = ctx.createLinearGradient(0, ty - 28, 0, ty + 28);
      tg.addColorStop(0, r.won ? '#fff8c8' : '#ffdede');
      tg.addColorStop(1, r.won ? '#ffc93c' : '#ff8a8a');
      ctx.fillStyle = tg;
      ctx.fillText(title, W / 2, ty);

      if (r.won) {
        // three big stars: empty outline -> gold star pops in one by one
        const starY = H * 0.375;
        const spacing = refW * 0.125 * ws;
        for (let i = 0; i < 3; i++) {
          const cx = W / 2 + (i - 1) * spacing;
          const shown = r.starShown[i];
          const base = shown ? ('BIG_STAR_' + (i + 1)) : ('BIG_STAR_EMPTY_' + (i + 1));
          let sc = ws * 1.02;
          if (shown && r.starAge[i] < 0.38) {
            const k = r.starAge[i] / 0.38;
            sc *= 1 + 0.55 * Math.sin(k * Math.PI) * (1 - k * 0.35);
          }
          if (Bank.has(base)) Bank.draw(ctx, base, cx, starY, 0, sc);
          else {
            ctx.fillStyle = shown ? '#ffd740' : '#44506a';
            ctx.beginPath(); ctx.arc(cx, starY, 36 * ws, 0, Math.PI * 2); ctx.fill();
          }
        }
        // score counter counts up like the original
        const countT = r.countT;
        const shownScore = r.t < countT ? Math.floor(r.score * Math.min(1, r.t / countT)) : r.score;
        ctx.font = `900 ${Math.round(46 * ws * 1.05)}px "Arial Black", "Microsoft YaHei", sans-serif`;
        ctx.strokeStyle = '#16243f'; ctx.lineWidth = 9;
        ctx.strokeText(String(shownScore), W / 2, H * 0.555);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(shownScore), W / 2, H * 0.555);
        // best score line (shown when beating the previous best)
        if (r.newHighscore && r.oldBest > 0 && r.t >= countT + 1.0) {
          const bx = W / 2 - 128, by2 = H * 0.648;
          ctx.font = `bold ${Math.round(18 * ws)}px "Microsoft YaHei", sans-serif`;
          ctx.strokeStyle = 'rgba(10,18,32,0.85)'; ctx.lineWidth = 5;
          const bestTxt = '最佳分数 ' + r.oldBest;
          ctx.strokeText(bestTxt, bx, by2);
          ctx.fillStyle = '#ffe680'; ctx.fillText(bestTxt, bx, by2);
        }
        // new highscore badge pops in after the count-up
        if (r.newHighscore && r.highT >= 0) {
          const hx = W / 2 + 0.2 * refW * ws, hy = H * 0.6;
          const lt = r.highT;
          let sc = ws * 1.02;
          if (lt < 0.45) {
            const k = lt / 0.45;
            sc = ws * (0.25 + 1.02 * (1 - Math.pow(1 - k, 3)) + 0.28 * Math.sin(k * Math.PI));
          }
          const wob = lt < 0.45 ? Math.sin(lt * 26) * 0.07 * (1 - lt / 0.45) : 0;
          if (Bank.has('NEW_HIGHSCORE_BADGE')) Bank.draw(ctx, 'NEW_HIGHSCORE_BADGE', hx, hy, wob, sc);
        }
      } else {
        // level failed: bobbing laughing pig in a bubble (official frame cycle 0.07s)
        const frame = 1 + (Math.floor(r.t / 0.07) % 6);
        const pname = 'PIG_FAIL_LEVEL_' + frame;
        const px = W / 2;
        const py = H * 0.37 - 25 * Math.sin(r.t) * ws;
        if (Bank.has(pname)) Bank.draw(ctx, pname, px, py, 0, ws * 1.12);
        else if (Bank.has('PIG_LAUGHING_FAILED_' + frame)) Bank.draw(ctx, 'PIG_LAUGHING_FAILED_' + frame, px, py, 0, ws * 1.12);
      }
      // sparkles
      for (const s of r.sparks) {
        ctx.globalAlpha = Math.max(0, s.life / s.max);
        ctx.fillStyle = `rgb(${s.color})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // official round green icon buttons along the bottom
      for (const b of (this.resultButtons || [])) {
        const sc = ws * (1 + 0.08 * b.hover);
        if (Bank.has(b.img)) Bank.draw(ctx, b.img, b.cx, b.cy, 0, sc);
        else {
          ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.arc(b.cx, b.cy, b.w / 2, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
      ctx.textAlign = 'left';
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  window.Game = Game;
  window.roundRect = roundRect;
})();
