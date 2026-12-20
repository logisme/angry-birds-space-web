/* Core gameplay for AngryBirdsWeb (PC Space 1.4.1 levels, Matter.js physics). */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  // Official engine is Box2D; js/boxengine.js adapts planck.js to web pixel units.
  const { Engine, Bodies, Body, Composite, Events } = window.Box2D;

  const PTW = 20.0;
  // Official PC launch constants (gamelogic.lua): shootRange 2.2 + 3.2 = 5.4 physics units max band
  // stretch, shootMinLength 3 (release below this cancels), power = clamp(pull * 0.25, 0.2, 2.5),
  // impulse = 50 * mass * power (defaultForce -800 * physicsScale 0.05 * mass * 5 * 0.25).
  const SHOOT_MAX = 5.4 * PTW;
  const MAX_PULL = SHOOT_MAX;
  const SHOOT_MIN = 3.0 * PTW;
  const POWER_MODIFIER = 0.25;
  const MIN_POWER = 0.2;
  const MAX_POWER = 2.5;
  // Official runtime values (game.lua updateValues() is called at boot by gamelogic.lua):
  // defaultForce = -300 (overrides the -800 init), physicsScale = 0.05, impulse multiplier
  // = 300 * 0.05 * mass * 5 * 0.25 = 18.75 * mass  ->  dv = power * 18.75 physics units/s
  // (= power * 375 px/s in web px-space, NOT power * 1000).
  const LAUNCH_IMPULSE = 300 * 0.05 * 5 * 0.25; // 18.75
  const DEFAULT_PHYSICS_DRAG = 0.15;            // gamelogic defaultPhysicsDrag for all non-bird bodies
  const BIRD_DRAG_TIMER = 3.0;                  // birdDragTimer before collided birds get drag
  const AIM_DOT_STEP = 0.05;   // timeBetweenDots
  const AIM_MAX_DOTS = 20;     // maxDots
  const TRAIL_POINT_STEP = 80; // official recorded path spacing (world px)
  const DEFAULT_GFM = 4.0;      // worldAttributes.defaultGravityForceMultiplier
  // Official native collision handler (0x4839F0) has no minimum relative-speed gate:
  // any impact whose momentum exceeds the target's defence deals damage.
  const PIG_SENSOR_B = 13.0 * 20;  // BLOCK_SENSOR_PIG_B radius 13 units (useEmotionSensor)
  const PIG_SENSOR_A = 7.5 * 20;   // BLOCK_SENSOR_PIG_A radius 7.5 units
  const GRAVITY_ANGLE_STEP = 0.003 * 60; // drawGravityBubble: areaAngle += 0.003 per frame
  // Official bird tutorial cards (blocks_menu tutorialInfo + TutorialFrame.lua / comps TUTORIAL_*)
  const TUTORIAL_MAP = {
    RedBird: { frames: 'RED', badge: 'RED', label: 'RED' },
    SmallBlueBird: { frames: 'BLUE', badge: 'BLUE', label: 'BLUE' },
    RedBigBird: { frames: 'BIG_BROTHER', badge: 'GREEN', label: 'GREEN' },
    LaserBird: { frames: 'LAZER', badge: 'LAZER', label: 'LAZER' },
    BlackBird: { frames: 'BOMB', badge: 'BOMB', label: 'BOMB' },
    GlobeBird: { frames: 'ORANGE', badge: 'ORANGE', label: 'ORANGE' },
    IceBird: { frames: 'ICE', badge: 'ICE', label: 'ICE' },
    BirdAntennaEgg: { frames: 'EGG', badge: 'ANTENNA_EGG', label: 'EGG' }
  };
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
      this.lastBirdFailedTime = -9;
      this.eatChance = 0; // episode metadata pigsEatingChance (0 in space episodes)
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
      this.fx = [];
      this.scorePops = [];
      this.trailT = 0;
      this.birdEnter = null; // official bird-to-slingshot fly-in animation (gamelogic.lua animBirdToSlingshot)
    this.winPops = [];
    this.winBonusQueue = null;
    this.nextWinPopT = 0;
    this.lastWinPopT = 0;
    this.dragRaw = { x: 0, y: 0 };
    this.camAnim = null;
    this.aimDots = [];
    this.pathDots = [];
    this.birdTrajectory = [[], [], []];
      this._slingSnap = 0;
      this.scoreShown = 0;
      this.scorePulse = 0;
      this._lastScore = 0;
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
      this.pendingSpawns = [];
      this.tutorial = null;
      this.tutorialQueue = [];
      this.rings = [];
      this.spawnCounter = 0;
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
      // Official Box2D density may be exactly 0 (static/fixed body: snow, bumper, score items...).
      const rawDensity = (o.density !== undefined) ? o.density
        : (defn.density !== undefined ? defn.density : mat.density);
      const zeroDensity = (rawDensity !== undefined && rawDensity !== null && +rawDensity === 0);
      let density = num(rawDensity, 1);
      if (!zeroDensity && density <= 0) density = 1;
      let friction = num(o.friction, 0) || num(defn.friction, 0) || num(mat.friction, 0) || 0.5;
      let rest = (o.restitution !== undefined) ? o.restitution : (defn.restitution !== undefined ? defn.restitution : mat.restitution);
      if (rest === undefined || rest === null) rest = 0.1;
      friction = clamp(friction, 0, 5);
      // Box2D mixes friction as sqrt(fA*fB) and restitution as max(rA, rB): use the official
      // material values directly (bumpers rely on their authored restitution > 1).
      return {
        matName, mat, strength, defence, density, friction, zeroDensity,
        frictionStatic: friction,
        restitution: clamp(num(rest, 0.1), -20, 3)
      };
    }
    _birdDamage(defn) {
      const matName = defn.material || defn.materialName || '';
      const mat = D.materials[matName] || {};
      const tname = defn.damageFactors || mat.damageFactors || 'DefaultDamageFactors';
      const table = D.damage[tname] || D.damage['DefaultDamageFactors'] || {};
      return [table.damageMultiplier || {}, table.velocityMultiplier || {}];
    }
    /* Official bird sprite map (from the decrypted birds config): default/flying/timer/collision/yell/blink. */
    _birdAnimSprites(defn, base) {
      const pick = (...names) => { for (const n of names) if (n && Bank.has(n)) return n; return base; };
      let prefix = base || '';
      if (/_NORMAL$/.test(prefix)) prefix = prefix.replace(/_NORMAL$/, '');
      else if (/_\d$/.test(prefix)) prefix = prefix.replace(/_\d$/, '');
      else prefix = prefix.replace(/_[A-Z0-9]+$/, '');
      const off = defn && defn.sprites;
      if (off && off.default && Bank.has(off.default)) {
        const fly1 = pick(off.flying, off.default, base);
        let fly2 = fly1;
        if (Array.isArray(off.timer) && off.timer.length > 1) {
          const tf = off.timer.filter(n => n && Bank.has(n));
          if (tf.length > 1 && /_FLY_/.test(fly1)) fly2 = tf[1];
        } else {
          // SmallBlueBird uses a double underscore sprite name (BIRD_SPACE_BLUE__FLY_2)
          const cands = [fly1.replace('_FLY_1', '_FLY_2'), fly1.replace('_FLY_1', '__FLY_2')];
          for (const cand of cands) if (cand !== fly1 && Bank.has(cand)) { fly2 = cand; break; }
        }
        return {
          normal: off.default,
          blink: pick(off.blink, off.default, base),
          scream: pick(off.yell, off.action, off.collision, off.default, base),
          fly1, fly2,
          collided: pick(off.collision, off.yell, off.default, base),
          lookL: pick(prefix + '_LOOK_LEFT', off.default, base),
          lookR: pick(prefix + '_LOOK_RIGHT', off.default, base),
          fuse: Array.isArray(off.timer) ? off.timer.filter(n => n && Bank.has(n)) : null,
          cheer1: pick(prefix + '_CHEER_1', off.yell, off.default, base),
          cheer2: pick(prefix + '_CHEER_2', off.blink, off.yell, off.default, base)
        };
      }
      return {
        normal: base,
        blink: pick(prefix + '_BLINK', base),
        scream: pick(prefix + '_SCREAM', prefix + '_YELL', base),
        fly1: pick(prefix + '_FLY_1', prefix + '_1', base),
        fly2: pick(prefix + '_FLY_2', prefix + '__FLY_2', prefix + '_2', prefix + '_FLY_1', prefix + '_1', base),
        collided: pick(prefix + '_COLLIDED', prefix + '_YELL', base),
        lookL: pick(prefix + '_LOOK_LEFT', base),
        lookR: pick(prefix + '_LOOK_RIGHT', base),
        fuse: null,
        cheer1: pick(prefix + '_CHEER_1', prefix + '_YELL', base),
        cheer2: pick(prefix + '_CHEER_2', prefix + '_BLINK', prefix + '_YELL', base)
      };
    }
    /* Play the official material sound field (collisionSound / damageSound / destroyedSound). */
    _matSfx(ent, field, vol) {
      if (!ent || !ent.material) return;
      const mat = D.materials[ent.material] || {};
      const name = mat[field] || (ent.defn && ent.defn[field]);
      if (name) Sound.sfx(name, vol);
    }
    _birdSfx(b, key, vol) {
      const s = (b && b.extra && b.extra.sounds) || (b && b.defn && b.defn.sounds) || {};
      if (s[key]) Sound.sfx(s[key], vol);
      else if (key === 'launch') Sound.sfx('red_launch', vol);
      else if (key === 'special') Sound.sfx('special boost', vol);
    }
    _shapeSizes(defn, o, isStatic) {
      const isCircle = defn.type === 'circle' || (num(defn.radius, 0) > 0 && defn.type !== 'box' && defn.type !== 'polygon');
      const spr = defSprite(defn);
      const sz = spr ? Bank.getSprite(spr) : null;
      const scale = num(defn.scale, 1) || 1;
      if (isCircle) {
        // Official circles use radius (physics units * PTW); per-object radius override wins.
        let r = num(o.radius, 0) * PTW || num(defn.radius, 0) * PTW;
        if (r <= 0) r = sz ? (sz.w * 0.5 * scale) : 20;
        return { circle: true, r, w: r * 2, h: r * 2 };
      }
      // Official boxes with explicit width/height use those physics units directly (final size);
      // otherwise the physics box equals the sprite pixel size * scale (1 sprite px = 1 world px).
      let w = num(o.width, 0) * PTW || num(defn.width, 0) * PTW || (sz ? sz.w * scale : 40);
      let h = num(o.height, 0) * PTW || num(defn.height, 0) * PTW || (sz ? sz.h * scale : 40);
      // Official polygon defs (wood/ice/stone triangles, boss masks): vertices are normalized
      // [0..1] across the sprite box (anchor = sprite center).
      if (defn.type === 'polygon' && Array.isArray(defn.vertices) && defn.vertices.length >= 3) {
        const verts = defn.vertices.map(v => ({ x: (num(v.x, 0.5) - 0.5) * w, y: (num(v.y, 0.5) - 0.5) * h }));
        return { circle: false, poly: true, verts, r: 0, w, h };
      }
      return { circle: false, r: 0, w, h };
    }

    _makeBody(ent, posM, angM, opt) {
      let body;
      if (opt.circle) body = Bodies.circle(posM.x, posM.y, Math.max(1, opt.r), Object.assign({ angle: angM }, opt.bodyOpt));
      else if (opt.poly) body = Bodies.polygon(posM.x, posM.y, opt.verts, Object.assign({ angle: angM }, opt.bodyOpt));
      else body = Bodies.rectangle(posM.x, posM.y, Math.max(2, opt.w), Math.max(2, opt.h), Object.assign({ angle: angM }, opt.bodyOpt));
      body.plugin = { ent };
      ent.body = body;
      ent.isStatic = !!opt.bodyOpt.isStatic;
      ent.frozen = false;
      ent._ox = posM.x; ent._oy = posM.y; ent._oang = angM;
      // Official createObject: controllable (birds) damping 0, every other dynamic body 0.15.
      if (!opt.bodyOpt.isStatic) body.setDamping(ent.kind === 'bird' ? 0 : DEFAULT_PHYSICS_DRAG);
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
      // real Box2D world (planck.js) with island sleeping like the official engine
      this.engine = Engine.create({ enableSleeping: true });

      let hasWells = false;
      const world = lv.world || {};
      this.markers = {};
      this.boss1 = null;
      this._bossParts = null;
      this._bossLimitSensors = [];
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
        // 太空 boss1（第一大关最终战）特殊对象：
        // BOSS_1_DUMMY_OBJECT_1 在原版是隐形靶点（isVisible=false, collision=false），只记录坐标不建实体；
        // BLOCK_SENSOR_BOSS_1_LIMIT 是触发式传感器（onTriggerEnter=ChangeBossDirection），只记录边界。
        if (dname === 'BOSS_1_DUMMY_OBJECT_1') { this.markers[name] = { x: wx, y: wy, a: a }; continue; }
        if (dname === 'BLOCK_SENSOR_BOSS_1_LIMIT') {
          const sw = (num(o.width, 0) || num(defn.width, 160)) * PTW;
          const sh = (num(o.height, 0) || num(defn.height, 160)) * PTW;
          this._bossLimitSensors.push({ x: wx, y: wy, w: sw, h: sh });
          continue;
        }
        if (kind === 'bird') {
          const spr = defSprite(defn);
          let radius = num(defn.radius, 0) * PTW;
          if (radius <= 0) { const sz = spr ? Bank.getSprite(spr) : null; radius = sz ? sz.w * 0.5 : 17; }
          if (o.radius) radius = num(o.radius, 0) * PTW;
          const ent = {
            kind: 'bird', name, defn, defName: dname, sprite: spr, specialty: defn.specialty || '',
            radius, density: num(defn.density, 5) || 5,
            friction: clamp(num(defn.friction, 0.3) || 0.3, 0, 2),
            restitution: clamp(num(defn.restitution, 0.2), 0, 1),
            material: defn.material || defn.materialName || '', hp: 1e9, maxHp: 1e9, score: 10000,
            alive: true, used: false, hit: false, body: null,
            anim: this._birdAnimSprites(defn, spr),
            visScale: 1, inflated: false,
            extra: { sn: (o.sn !== undefined ? o.sn : null), dm: this._birdDamage(defn), ox: wx, oy: wy, sounds: defn.sounds || {} }
          };
          this.birds.push(ent);
        } else if (kind === 'sensor') {
          if (defn.sensorType === 'gravitation') {
            // per-object overrides (raw PC level JSON) win over the definition values
            const gmin = num(o.gravitationMinForce, num(defn.gravitationMinForce, 0) || num(defn.gravitationForce, 0));
            const gmax = num(o.gravitationMaxForce, num(defn.gravitationMaxForce, 0)) || gmin;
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
          if (defn.material === 'plant' && num(defn.strength, 0) > 0) {
            // official "plant" decorations are destructible fixed blocks (10 points each)
            this._addBlock(name, o, defn, wx, wy, a);
          } else {
            const spr = defSprite(defn, dname);
            if (spr && Bank.has(spr)) this.decos.push({ sprite: spr, x: wx, y: wy, ang: a, scale: num(defn.scale, 1) || 1 });
          }
        } else if (kind === 'pig') {
          this._addPig(name, o, defn, wx, wy, a);
          this._tagBossEnt(this.pigs[this.pigs.length - 1], name, dname, defn);
        } else if (kind === 'bubble') {
          this._addBubble(name, o, defn, wx, wy, a);
        } else if (kind === 'static') {
          this._addStatic(name, o, defn, wx, wy, a);
          this._tagBossEnt(this.blocks[this.blocks.length - 1], name, dname, defn);
        } else {
          this._addBlock(name, o, defn, wx, wy, a);
          this._tagBossEnt(this.blocks[this.blocks.length - 1], name, dname, defn);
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

      this._setupJoints();
      // Official levels start with every placed object asleep: gravity is applied without waking
      // sleeping bodies, so structures stay exactly as authored until a bird / blast wakes them.
      Engine.sleepInitial(this.engine);
      // motorised platforms / orbiting arms start running immediately
      for (const j of (this.jointList || [])) {
        if (j.meta && j.meta.motor) {
          if (j.bodyA && !j.bodyA.isStatic) j.bodyA.wake();
          if (j.bodyB && !j.bodyB.isStatic) j.bodyB.wake();
        }
      }
      // 太空 boss1 初始化（若本关是带猪王坦克的 boss 关）
      this._setupBoss1();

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
      // Official camera limits (camera.lua recalculateCameraLimits): union of the bird / castle camera
      // views plus a margin; minWorldScale is the minimum zoom that fits this whole level box.
      {
        const bhw = W / 2 / aimZoom, bhh = H / 2 / aimZoom, chw = W / 2 / flightZoom, chh = H / 2 / flightZoom;
        let L = Math.min(this.cam.baseX - bhw, this.cam.castleX - chw);
        let R = Math.max(this.cam.baseX + bhw, this.cam.castleX + chw);
        let T = Math.min(this.cam.baseY - bhh, this.cam.castleY - chh);
        let B = Math.max(this.cam.baseY + bhh, this.cam.castleY + chh);
        const padX = (R - L) * 0.08, padY = (B - T) * 0.08;
        L -= padX; R += padX; T -= padY; B += padY;
        this.cam.limits = { left: L, right: R, top: T, bottom: B };
        this.cam.minWorldScale = Math.min(W / (R - L), H / (B - T));
        this.cam.maxWorldScale = Math.max(aimZoom, flightZoom);
      }
      this.currentZoomedScale = aimZoom;
      this.cam.zoom = this.cam.baseZoom; this.cam.x = this.cam.baseX; this.cam.y = this.cam.baseY;
      // Official camera state: lerp between birdCameraData and castleCameraData via a speed-driven
      // slider, spring-following the flying bird (camera.lua doItAllCamera).
      this.camAnim = {
        slider: 0, sliderTarget: 0,
        x: this.cam.baseX, y: this.cam.baseY,
        scale: this.cam.baseZoom, scale2: this.cam.baseZoom,
        target: null, resetTimer: 0, sweepDelay: 0
      };
      this.aimDots = [];
      this.pathDots = [];
      this.birdTrajectory = [[], [], []];
      if (this.theme.music) Sound.playMusic(this.theme.music);
      // official setupLevelTutorials: introduce each controllable bird type once
      this._setupTutorials();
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
        score: (num(defn.destroyedScoreInc, 0) || num(defn.score, 0) || 5000) + Math.round(num(defn.strength, 0) * 10), alive: true, radius: size.r, width: size.w, height: size.h,
        scale: num(defn.scale, 1) || 1, damageSprites: defn.damageSprites || {},
        holds: [], holder: null, tnt: false, shapeKind: size.circle ? 'circle' : 'box',
        spawnOnDestroy: defn.spawnedObjects || null, spriteFreeze: defn.spriteFreeze || null, frozenState: 0,
        spaceFrozen: false, timeOutside: 0, ignoreFreeze: !!defn.ignoreFreeze,
        anim: this._pigAnimSprites(spr), animSeed: ((name || '').length * 0.41 + Math.abs(wx * 0.0031 + wy * 0.0017)) % 6.2
      };
      // Official pig emotion state machine (actions_pigEmotions.lua + blocks_levelgoals.json).
      ent.emo = {
        anims: this._pigCompileStates(defn),
        state: 'idleState', time: 0, maxTime: 12,
        inDamaged: false, disabled: false,
        sub: 0, frame: 0, frameT: 0, frameDur: 1, idleT: 0, threshT: 0,
        inB: false, inA: false, enteredB: false, exitedB: false, enteredA: false,
        _setA: null
      };
      this._makeBody(ent, { x: wx, y: wy }, a, {
        circle: true, r: size.r,
        bodyOpt: { density: mp.density, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution, frictionAir: 0 }
      });
      this.pigs.push(ent);
      this._setPigEmoState(ent, 'idleState');
    }

    /* Compile the official stateAnimations table of a pig definition into frame arrays.
       Each state has sprites[] where a sub-animation is either {"1":sprite,"2":sprite,"sound":id}
       or a plain ordered list of sprite names. Frames missing from the texture bank are skipped. */
    _pigCompileStates(defn) {
      if (defn._compiledStates !== undefined) return defn._compiledStates;
      let out = null;
      if (defn.useStateAnimations && defn.stateAnimations) {
        out = {};
        for (const st in defn.stateAnimations) {
          const sc = defn.stateAnimations[st];
          if (!sc) continue;
          const subs = [];
          for (const sub of (sc.sprites || [])) {
            let names = [], sound = null;
            if (Array.isArray(sub)) {
              names = sub.filter(x => typeof x === 'string');
            } else if (sub && typeof sub === 'object') {
              const keys = Object.keys(sub).filter(k => !isNaN(+k)).sort((x, y) => +x - +y);
              for (const k of keys) if (typeof sub[k] === 'string') names.push(sub[k]);
              if (sub.sound) sound = sub.sound;
            } else if (typeof sub === 'string') {
              names = [sub];
            }
            names = names.filter(n => Bank.has(n));
            if (names.length) subs.push({ frames: names, sound });
          }
          if (subs.length) {
            out[st] = {
              subs,
              frameTime: sc.frameTime || [1, 1.3],
              idleTime: sc.idleTime || [0, 6],
              thresholdTime: sc.thresholdTime || [0.5, 0.5],
              defaultAnim: !!sc.defaultAnim,
              sound: sc.sound || null
            };
          }
        }
        if (!Object.keys(out).length) out = null;
      }
      defn._compiledStates = out;
      return out;
    }

    /* Enter an official pig emotion state. Like gamelogic.lua setCurrentState, a pig that
       survived damage (inDamagedState) routes every state to damagedState. */
    _setPigEmoState(p, st) {
      const emo = p && p.emo;
      if (!emo) return;
      const real = emo.inDamaged ? 'damagedState' : st;
      emo.state = real;
      emo.time = 0;
      switch (real) {
        case 'idleState': emo.maxTime = 12; break;
        case 'nervousState': emo.maxTime = 3 + Math.random() * 2; break;
        case 'relievedState': emo.maxTime = 2 + Math.random() * 2; break;
        case 'happyState': emo.maxTime = 5; break;
        case 'sleepyState': emo.maxTime = 2 + Math.random() * 3; break;
        case 'sleepState': emo.maxTime = 6 + Math.random() * 6; break;
        case 'eatingState': emo.maxTime = 8; break;
        case 'damagedState': emo.maxTime = 10 + Math.random() * 5; break;
        default: emo.maxTime = 5;
      }
      const anims = emo.anims;
      const cfg = anims && (anims[real] || anims.idleState);
      emo.frame = 0; emo.frameT = 0;
      if (cfg) {
        if (cfg.defaultAnim) {
          emo.sub = 0;
          emo.idleT = cfg.idleTime[0] + Math.random() * Math.max(0, cfg.idleTime[1] - cfg.idleTime[0]);
        } else {
          emo.sub = Math.floor(Math.random() * cfg.subs.length);
          emo.idleT = 0;
        }
        emo.frameDur = cfg.frameTime[0] + Math.random() * Math.max(0, cfg.frameTime[1] - cfg.frameTime[0]);
        const sub = cfg.subs[Math.min(emo.sub, cfg.subs.length - 1)];
        if (sub) this._pigVoice(p, sub.sound);
      }
    }

    _pigVoice(p, sn) {
      if (!sn) return;
      if (this.time - (p._voiceT === undefined ? -9 : p._voiceT) < 0.55) return;
      if (this.time - (this._pigVoiceT === undefined ? -9 : this._pigVoiceT) < 0.12) return;
      p._voiceT = this.time;
      this._pigVoiceT = this.time;
      Sound.sfx(sn, 0.2);
    }

    /* Advance the current state's sprite sequence (frameTime seconds per frame, sub-animation
       switching with idleTime / thresholdTime, looped state sounds such as snoring). */
    _advancePigAnim(p, cfg, dt) {
      const emo = p.emo;
      const subs = cfg.subs;
      if (emo.sub >= subs.length) emo.sub = 0;
      if (cfg.defaultAnim) {
        if (emo.sub === 0) emo.idleT = Math.max(0, (emo.idleT || 0) - dt);
        else emo.threshT = Math.max(0, (emo.threshT || 0) - dt);
      }
      // state-level looping sound (sleepState sound {name, loop})
      if (cfg.sound && cfg.sound.name) {
        const now = this.time;
        if (now - (p._loopSndT === undefined ? -9 : p._loopSndT) > 1.9) {
          p._loopSndT = now;
          Sound.sfx(cfg.sound.name, 0.14);
        }
      }
      emo.frameT += dt;
      if (emo.frameT < emo.frameDur) return;
      emo.frameT = 0;
      const cur = subs[emo.sub];
      emo.frame++;
      if (emo.frame < cur.frames.length) return;
      emo.frame = 0;
      emo.frameDur = cfg.frameTime[0] + Math.random() * Math.max(0, cfg.frameTime[1] - cfg.frameTime[0]);
      if (cfg.defaultAnim) {
        if (emo.sub === 0) {
          if (emo.idleT <= 0 && subs.length > 1) {
            emo.sub = 1 + Math.floor(Math.random() * (subs.length - 1));
            emo.threshT = cfg.thresholdTime[0] + Math.random() * Math.max(0, cfg.thresholdTime[1] - cfg.thresholdTime[0]);
            this._pigVoice(p, subs[emo.sub].sound);
          }
        } else if ((emo.threshT || 0) <= 0) {
          emo.sub = 0;
          emo.idleT = cfg.idleTime[0] + Math.random() * Math.max(0, cfg.idleTime[1] - cfg.idleTime[0]);
          this._pigVoice(p, subs[0].sound);
        }
      } else if (subs.length > 1) {
        emo.sub = Math.floor(Math.random() * subs.length);
        this._pigVoice(p, subs[emo.sub].sound);
      } else {
        this._pigVoice(p, subs[0].sound);
      }
    }

    /* Official pig emotions (actions_pigEmotions.lua):
       - sensor B (r=13u): controllable bird enters / exits -> nervousState / relievedState
       - sensor A (r=7.5u, active after 1s): any new object enters -> nervousState
       - own speed > 3 u/s -> nervousState (sleep wakes above 4 u/s)
       - after a bird fails the pigs laugh (happyState)
       - damaged pigs stay in damagedState for 10..15s (re-entered with refreshed timer) */
    _updatePigEmotions(dt) {
      if (!this.pigs || !this.pigs.length) return;
      const lost = this.state === 'lost';
      for (const p of this.pigs) {
        if (!p || !p.alive || !p.body) continue;
        const emo = p.emo;
        if (!emo) continue;
        if (emo.disabled) continue;
        if (p.frozenState > 0) continue;
        const pp = p.body.position;
        const spd = Math.hypot(p.body.velocity.x, p.body.velocity.y) * 60;
        // sensor B: controllable birds
        let inB = false;
        const checkBird = (b) => {
          if (!b || b === p || !b.alive || !b.body) return;
          if (b.kind !== 'bird') return;
          if (b.defn && b.defn.controllable === 0) return;
          const dx = b.body.position.x - pp.x, dy = b.body.position.y - pp.y;
          if (dx * dx + dy * dy <= PIG_SENSOR_B * PIG_SENSOR_B) inB = true;
        };
        for (const b of this.birds) checkBird(b);
        if (this.splitBirds) for (const b of this.splitBirds) checkBird(b);
        if (inB && !emo.inB) emo.enteredB = true;
        else if (!inB && emo.inB) emo.exitedB = true;
        emo.inB = inB;
        // sensor A: newly entering dynamic objects after the first second of level time
        if (this.time > 1) {
          const curA = new Set();
          const checkA = (e) => {
            if (!e || e === p || !e.alive || !e.body || e.isStatic) return;
            if (e.kind !== 'block' && e.kind !== 'pig' && e.kind !== 'bubble') return;
            const dx = e.body.position.x - pp.x, dy = e.body.position.y - pp.y;
            const rr = PIG_SENSOR_A + Math.min(28, (e.radius || 0) * 0.5 + Math.max(e.width || 0, e.height || 0) * 0.15);
            if (dx * dx + dy * dy <= rr * rr) curA.add(e);
          };
          for (const e of this.blocks) checkA(e);
          for (const e of this.pigs) checkA(e);
          for (const e of this.bubbles) checkA(e);
          if (emo._setA) {
            for (const e of curA) { if (!emo._setA.has(e)) { emo.enteredA = true; break; } }
          }
          emo._setA = curA;
        } else {
          emo._setA = null;
        }
        const set = (st) => this._setPigEmoState(p, st);
        const failed = (this.time - this.lastBirdFailedTime) < 0.1;
        let st = emo.state;
        if (lost && !emo.inDamaged) {
          if (st !== 'happyState') { set('happyState'); st = emo.state; }
        }
        switch (st) {
          case 'idleState':
            if (emo.enteredB || emo.enteredA || spd > 3 * PTW) {
              emo.enteredB = emo.enteredA = emo.exitedB = false; emo._setA = null;
              set('nervousState');
            } else if (failed) {
              set('happyState');
            } else if (emo.time > emo.maxTime) {
              if (Math.random() < this.eatChance) set('eatingState');
              else if (Math.random() < 0.05) set('sleepyState');
              else if (Math.random() < 0.25) set('happyState');
              else set('idleState');
            } else emo.time += dt;
            break;
          case 'nervousState':
            if (emo.exitedB || failed) {
              emo.exitedB = false;
              set('relievedState');
            } else if (emo.time > emo.maxTime) {
              set('idleState');
            } else emo.time += dt;
            break;
          case 'relievedState':
            if (emo.enteredB) {
              emo.enteredB = false; emo.exitedB = false;
              set('nervousState');
            } else if (emo.time > emo.maxTime) {
              set('happyState');
            } else emo.time += dt;
            break;
          case 'happyState':
            if (emo.time > emo.maxTime) set('idleState');
            else emo.time += dt;
            break;
          case 'sleepyState':
            if (emo.enteredB || emo.enteredA) {
              emo.enteredB = emo.enteredA = emo.exitedB = false;
              set('nervousState');
            } else if (emo.time > emo.maxTime) {
              set('sleepState');
            } else emo.time += dt;
            break;
          case 'sleepState':
            if (emo.enteredA || spd > 4 * PTW) {
              emo.enteredA = emo.enteredB = emo.exitedB = false;
              set('nervousState');
            } else if (emo.time > emo.maxTime) {
              set(Math.random() > 0.5 ? 'happyState' : 'idleState');
            } else emo.time += dt;
            break;
          case 'eatingState':
            if (emo.enteredB) {
              emo.enteredB = emo.exitedB = false;
              set('nervousState');
            } else if (emo.time > emo.maxTime) {
              set(Math.random() > 0.5 ? 'happyState' : 'idleState');
            } else emo.time += dt;
            break;
          case 'damagedState':
            // setCurrentState maps every transition back to damagedState, refreshing its timer
            if (emo.enteredB || emo.enteredA || spd > 3 * PTW) {
              emo.enteredB = emo.enteredA = emo.exitedB = false; emo._setA = null;
              set('damagedState');
            } else if (failed) {
              set('damagedState');
            } else if (emo.time > emo.maxTime) {
              set(Math.random() < 0.25 ? 'happyState' : 'idleState');
            } else emo.time += dt;
            break;
          default:
            emo.time += dt;
            if (emo.time > emo.maxTime) set('idleState');
        }
        // advance current state's animation frames
        if (emo.anims) {
          const cfg = emo.anims[emo.state] || emo.anims.idleState;
          if (cfg) this._advancePigAnim(p, cfg, dt);
        }
      }
    }

    /* Official pig emotion sprites fallback (definitions without stateAnimations). */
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
        scared: pick('SCARED', pick('BLINK')),
        relieved: pick('RELIEVED', base),
        happy: pick('HAPPY', base),
        sleepy: pick('SLEEPY', base),
        sleep1: pick('SLEEPING_1', base),
        sleep2: pick('SLEEPING_2', pick('SLEEPING_1', base)),
        yawn1: pick('YAWN_1', base),
        yawn2: pick('YAWN_2', pick('YAWN_1', base)),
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
      if ((ent.frozenState > 0 || ent.spaceFrozen) && ent.spriteFreeze && Bank.has(ent.spriteFreeze)) return ent.spriteFreeze;
      // official stateAnimations driven frame (idle / nervous / relieved / happy / sleepy /
      // sleep / eating / damaged with their multi-frame sub-animations)
      const emo = ent.emo;
      if (emo && emo.anims) {
        const cfg = emo.anims[emo.state] || emo.anims.idleState;
        if (cfg && cfg.subs.length) {
          const sub = cfg.subs[Math.min(emo.sub || 0, cfg.subs.length - 1)];
          const spr = sub.frames[Math.min(Math.max(0, emo.frame || 0), sub.frames.length - 1)];
          if (spr && Bank.has(spr)) return spr;
        }
      }
      const a = ent.anim;
      if (!a) return ent.sprite;
      const seed = ent.animSeed || 0;
      const c = (this.time + seed) % 11.5;
      const blinking = c < 0.16 || (c > 5.0 && c < 5.16);
      // pigs mock the player with a laughing loop when the level is failed
      const failed = this.state === 'failed' || (this.result && !this.result.won);
      if (failed) return (Math.floor((this.time + seed) / 0.15) % 2 === 0) ? a.laugh1 : a.laugh2;
      // frightened while the active bird is flying close, relieved for a moment afterwards
      const b = this.activeBird;
      if (this.state === 'flying' && b && b.body && ent.body) {
        const d = Math.hypot(b.body.position.x - ent.body.position.x, b.body.position.y - ent.body.position.y);
        if (d < 430) {
          ent._wasScared = true;
          ent._reliefT = 0.75;
          return a.scared;
        }
      }
      if (ent._wasScared) {
        if ((ent._reliefT || 0) > 0) { ent._reliefT -= 1 / 60; return a.relieved; }
        ent._wasScared = false;
      }
      // pigs change expression once hurt: damaged_1 after the first hit, damaged_2 when badly hurt
      const pct = (ent.maxHp > 0) ? ent.hp / ent.maxHp : 1;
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
      // long idle: yawn, get sleepy, then doze (woken instantly when the structure is hit)
      if (c >= 8.0 && c < 8.7) return a.yawn1;
      if (c >= 8.7 && c < 9.3) return a.yawn2;
      if (c >= 9.3 && c < 9.9) return a.sleepy;
      if (c >= 9.9 && c < 11.0) return (Math.floor((this.time + seed) * 2.4) % 2 === 0) ? a.sleep1 : a.sleep2;
      return a.normal;
    }

    _addBubble(name, o, defn, wx, wy, a) {
      const mp = this._materialProps(defn, o);
      const spr = defSprite(defn);
      const size = this._shapeSizes(defn, o, false);
      // Official BUBBLE_* defs are dynamic circles (material "bubble" density 0.75,
      // BUBBLE_6/7/8 density 0.1) and destructible (strength/defence + destroyableByTap).
      const ent = {
        kind: 'bubble', name, defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: mp.defence, hp: Math.max(1, mp.strength), maxHp: Math.max(1, mp.strength),
        score: (num(defn.destroyedScoreInc, 0) || 300) + (mp.defence <= 1000 ? Math.round(mp.strength * 10) : 0), alive: true, radius: size.r, width: size.w, height: size.h,
        scale: num(defn.scale, 1) || 1, damageSprites: {}, holds: [], holder: null, tnt: false,
        spawnOnDestroy: defn.spawnedObjects || null, shapeKind: 'circle', isStatic: false,
        destructible: true, frozenState: 0,
        bounceAmp: num(defn.bounceAmplitudeMultiplier, 0), bounceFreq: num(defn.bounceFrequencyMultiplier, 0)
      };
      this._makeBody(ent, { x: wx, y: wy }, 0, {
        circle: true, r: size.r,
        bodyOpt: { density: mp.density, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution, frictionAir: 0 }
      });
      this.bubbles.push(ent);
    }

    _addStatic(name, o, defn, wx, wy, a, opts) {
      opts = opts || {};
      const mp = opts.mp || this._materialProps(defn, o);
      const spr = defSprite(defn, name);
      const size = this._shapeSizes(defn, o, true);
      const fromBlock = !!opts.fromBlock;
      // Blocks whose official density is 0 are fixed, but snow / plants / score items / snowmen
      // are still destructible (hp = strength, score = destroyedScoreInc). Planets, ground,
      // hazards, bumpers and massively armoured fixtures stay indestructible.
      const indestructible = !fromBlock || mp.matName === 'planet' || mp.matName === 'hazard' ||
        mp.matName === 'staticGround' || mp.matName === 'staticGroundIce' || mp.matName === 'immovable' ||
        mp.matName === 'bumper' || mp.defence >= 1e6 || mp.strength >= 1e6;
      const ent = {
        kind: 'static', name, defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: indestructible ? 1e9 : mp.defence, hp: indestructible ? 1e9 : Math.max(1, mp.strength),
        maxHp: indestructible ? 1e9 : Math.max(1, mp.strength),
        score: indestructible ? 0 : (num(defn.destroyedScoreInc, 0) || 300) + (mp.defence <= 1000 ? Math.round(mp.strength * 10) : 0), alive: true, destructible: !indestructible,
        radius: size.r, width: size.w, height: size.h, scale: num(defn.scale, 1) || 1,
        damageSprites: defn.damageSprites || {}, holds: [], holder: null, frozenState: 0,
        tnt: fromBlock && !!(defn.tnt || mp.matName === 'tnt' || defn.specialty === 'BOMB' || defn.spawningBomb), exploded: false,
        explDef: this._explDef(defn, o),
        spawnOnDestroy: fromBlock ? (defn.spawnedObjects || null) : null,
        shapeKind: size.circle ? 'circle' : 'box', isStatic: true,
        textured: o.themeTexture || ((mp.matName === 'staticGround' || (mp.matName === 'planet' && String(defn.sprite || '').startsWith('BLOCK_STATIC'))) ? (this.theme.texture || null) : null)
      };
      const sopt = { isStatic: true, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution };
      if (size.circle) {
        this._makeBody(ent, { x: wx, y: wy }, 0, { circle: true, r: size.r, bodyOpt: sopt });
      } else if (size.poly) {
        this._makeBody(ent, { x: wx, y: wy }, a, { poly: true, verts: size.verts, w: size.w, h: size.h, bodyOpt: sopt });
      } else {
        this._makeBody(ent, { x: wx, y: wy }, a, { circle: false, w: size.w, h: size.h, bodyOpt: sopt });
      }
      return ent;
    }

    /* Explosion parameters: raw level object overrides win over the definition. */
    _explDef(defn, o) {
      o = o || {};
      const keys = ['explosionForce', 'explosionRadius', 'explosionDamageRadius', 'explosionDamage', 'freezeBomb'];
      let d = defn;
      for (const k of keys) {
        if (o[k] !== undefined && +o[k] !== +defn[k]) {
          if (d === defn) d = Object.assign({}, defn);
          d[k] = o[k];
        }
      }
      return d;
    }
    _addBlock(name, o, defn, wx, wy, a) {
      const mp = this._materialProps(defn, o);
      const isStatic = mp.zeroDensity || mp.matName === 'immovable' || mp.matName === 'staticGround' ||
        mp.matName === 'staticGroundIce' || mp.matName === 'planet' || mp.matName === 'bumper' || mp.matName === 'hazard';
      if (isStatic) return this._addStatic(name, o, defn, wx, wy, a, { mp, fromBlock: true });
      const spr = defSprite(defn, name);
      const size = this._shapeSizes(defn, o, false);
      const ent = {
        kind: 'block', name, defn, defName: o.d, sprite: spr, material: mp.matName,
        defence: mp.defence, hp: Math.max(1, mp.strength), maxHp: Math.max(1, mp.strength),
        score: (num(defn.destroyedScoreInc, 0) || 300) + (mp.defence <= 1000 ? Math.round(mp.strength * 10) : 0), alive: true, radius: size.r, width: size.w, height: size.h,
        scale: num(defn.scale, 1) || 1, damageSprites: defn.damageSprites || {},
        holds: [], holder: null, shapeKind: size.circle ? 'circle' : 'box', frozenState: 0,
        spawnOnDestroy: defn.spawnedObjects || null,
        tnt: !!(defn.tnt || mp.matName === 'tnt' || defn.spawningBomb || defn.specialty === 'BOMB'), exploded: false,
        explDef: this._explDef(defn, o)
      };
      const opt = { density: mp.density, friction: mp.friction, frictionStatic: mp.frictionStatic, restitution: mp.restitution, frictionAir: 0 };
      if (size.circle) this._makeBody(ent, { x: wx, y: wy }, 0, { circle: true, r: size.r, bodyOpt: opt });
      else if (size.poly) {
        ent.shapeKind = 'poly';
        this._makeBody(ent, { x: wx, y: wy }, a, { poly: true, verts: size.verts, w: size.w, h: size.h, bodyOpt: opt });
      } else this._makeBody(ent, { x: wx, y: wy }, a, { circle: false, w: size.w, h: size.h, bodyOpt: opt });
      this.blocks.push(ent);
      return ent;
    }

    /* Spawn objects listed in the official def's spawnedObjects (corn seeds -> popcorn,
       ice asteroid -> fragments, pearl shell -> open shell + pearl, boss pig -> ...). */
    _spawnFromDef(dname, wx, wy, vx, vy) {
      const defn = D.defs[dname];
      if (!defn) return;
      const sname = '__spawn_' + (this.spawnCounter++);
      const kind = defn.kind || 'block';
      const o = { d: dname, x: wx / PTW, y: wy / PTW, a: 0 };
      let ent = null;
      if (kind === 'pig') { this._addPig(sname, o, defn, wx, wy, 0); ent = this.pigs[this.pigs.length - 1]; }
      else if (kind === 'bubble') { this._addBubble(sname, o, defn, wx, wy, 0); ent = this.bubbles[this.bubbles.length - 1]; }
      else { this._addBlock(sname, o, defn, wx, wy, 0); ent = this.blocks[this.blocks.length - 1]; }
      if (ent && ent.body && !ent.isStatic) {
        ent._ox = wx; ent._oy = wy; ent._oang = 0;
        ent.frozen = false;
        Body.setVelocity(ent.body, { x: vx / 60, y: vy / 60 });
        Body.setAngularVelocity(ent.body, (Math.random() - 0.5) * 0.08);
      }
      return ent;
    }

    /* Official level joints (raw PC level JSON "joints"):
       t=1 distance (frequency/damping), t=2 weld (local anchors x1,y1,x2,y2 in physics units),
       t=3 revolute (motor / limits / backAndForth), t=4 prismatic (worldAxisX/Y),
       t=5 delayed destroy link (destroyTimer, no physics constraint).
       All Box2D joints are created through boxengine (planck.js). */
    _setupJoints() {
      const byName = {};
      for (const b of Composite.allBodies(this.engine.world)) {
        const e = b.plugin && b.plugin.ent;
        if (e && e.name) byName[e.name] = e;
      }
      this.jointList = [];
      this.destroyLinks = [];
      // Official joint loader (native 0x47FCD0): x1,y1 / x2,y2 are local offsets in physics units
      // rotated by each body's angle; weld/revolute/prismatic anchors are solved in world px.
      const wpt = (ent, lx, ly) => {
        const b = ent.body;
        const c = Math.cos(b.angle), sn = Math.sin(b.angle);
        return { x: b.position.x + (lx * c - ly * sn) * PTW, y: b.position.y + (lx * sn + ly * c) * PTW };
      };
      const seen = {};
      for (const j of (this.level.joints || [])) {
        if (!j || typeof j !== 'object') continue;
        const A = byName[j.a], B = byName[j.b];
        if (!A || !B || !A.body || !B.body) continue;
        if (A.body === B.body) continue;
        if (A.body.isStatic && B.body.isStatic) continue;
        const pk = (j.t === 2 ? 'w:' : 'x:') + (j.a < j.b ? j.a + '|' + j.b : j.b + '|' + j.a);
        if (j.t === 2 && seen[pk]) continue;
        if (j.t === 2) seen[pk] = 1;
        const x1 = num(j.x1, 0), y1 = num(j.y1, 0), x2 = num(j.x2, 0), y2 = num(j.y2, 0);
        const p1 = wpt(A, x1, y1), p2 = wpt(B, x2, y2);
        let jw = null;
        if (j.t === 2) {
          // bubble <-> content links (official linkedBubble / linkedObject / linkedPigs)
          if (A.kind === 'bubble' && B.kind !== 'bubble') {
            if (!A.holds.includes(B)) { A.holds.push(B); B.holder = A; }
          } else if (B.kind === 'bubble' && A.kind !== 'bubble') {
            if (!B.holds.includes(A)) { B.holds.push(A); A.holder = B; }
          }
          jw = Engine.addJoint(this.engine, {
            kind: 'weld', bodyA: A.body, bodyB: B.body,
            anchorX: (p1.x + p2.x) / 2, anchorY: (p1.y + p2.y) / 2,
            collideConnected: !!j.cc, breakable: !!j.brk, breakForce: num(j.bf, 0)
          });
        } else if (j.t === 3) {
          jw = Engine.addJoint(this.engine, {
            kind: 'revolute', bodyA: A.body, bodyB: B.body,
            anchorX: p1.x, anchorY: p1.y,
            motor: !!j.motor, motorSpeed: num(j.ms, 0), maxTorque: num(j.mt, 10000) * PTW * PTW,
            limit: !!j.lim, lower: num(j.lo, 0), upper: num(j.hi, 0),
            collideConnected: !!j.cc,
            meta: { baf: !!j.baf, motor: !!j.motor, lo: num(j.lo, 0), hi: num(j.hi, 0), ms: num(j.ms, 0) }
          });
        } else if (j.t === 4) {
          jw = Engine.addJoint(this.engine, {
            kind: 'prismatic', bodyA: A.body, bodyB: B.body,
            anchorX: p1.x, anchorY: p1.y,
            axisX: num(j.wx, 1), axisY: num(j.wy, 0),
            motor: !!j.motor, motorSpeed: num(j.ms, 0) * PTW, maxForce: num(j.mt, 10000) * PTW,
            limit: !!j.lim, lower: num(j.lo, 0) * PTW, upper: num(j.hi, 0) * PTW,
            collideConnected: !!j.cc,
            meta: { baf: !!j.baf, motor: !!j.motor, lo: num(j.lo, 0) * PTW, hi: num(j.hi, 0) * PTW, ms: num(j.ms, 0) * PTW }
          });
        } else if (j.t === 1) {
          jw = Engine.addJoint(this.engine, {
            kind: 'distance', bodyA: A.body, bodyB: B.body,
            ax: x1 * PTW, ay: y1 * PTW, bx: x2 * PTW, by: y2 * PTW,
            frequency: num(j.freq, 4), damping: num(j.damp, 0.5), collideConnected: !!j.cc
          });
        } else if (j.t === 5) {
          this.destroyLinks.push({ a: A, b: B, delay: Math.max(0, num(j.dt, 1)) });
          continue;
        }
        if (jw) {
          (A.joints = A.joints || []).push(jw);
          (B.joints = B.joints || []).push(jw);
          this.jointList.push(jw);
        }
      }
    }

    /* --------------------------------------------------------- collisions */
    /* Wake helpers: Box2D wakes touching islands automatically on contact; these helpers
       only wake the given body (and nearby bodies when a support is destroyed). */
    _wake(ent, radius) {
      if (!ent || ent.isStatic || !ent.alive) return;
      const rr = radius || 0;
      if (rr <= 0) { if (ent.body) ent.body.wake(); return; }
      const p = this.getPos(ent);
      for (const body of this.engine.world.bodies) {
        const e = body.plugin && body.plugin.ent;
        if (!e || !e.alive || e.isStatic) continue;
        const q = this.getPos(e);
        if (e === ent || Math.hypot(q.x - p.x, q.y - p.y) <= rr) body.wake();
      }
    }
    _wakeConnected(ent) {
      if (!ent || ent.isStatic || !ent.alive) return;
      if (ent.body) ent.body.wake();
    }
    /* Destroying a support wakes bodies that were resting on it so structures collapse. */
    _wakeAround(ent) {
      if (!ent) return;
      const p = this.getPos(ent);
      const rc = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2) + 14;
      for (const body of this.engine.world.bodies) {
        const e = body.plugin && body.plugin.ent;
        if (!e || !e.alive || e.isStatic || e === ent) continue;
        if (e.kind !== 'block' && e.kind !== 'pig' && e.kind !== 'bubble') continue;
        const q = this.getPos(e);
        const rr = rc + Math.max(e.radius || 0, (e.width || 0) / 2, (e.height || 0) / 2);
        if (Math.hypot(q.x - p.x, q.y - p.y) <= rr) body.wake();
      }
    }

    _onCollisions(ev) {
      for (const pair of ev.pairs) {
        const a = pair.bodyA.plugin && pair.bodyA.plugin.ent;
        const b = pair.bodyB.plugin && pair.bodyB.plugin.ent;
        if (!a || !b) continue;
        if (a.bossRole) this._bossCollide(a, b);
        if (b.bossRole) this._bossCollide(b, a);
        if (a.kind === 'bird') this._birdImpact(a, b);
        else if (b.kind === 'bird') this._birdImpact(b, a);
        const n = pair.collision.normal;
        // contact-time velocities captured by boxengine at begin-contact (before the solver impulse)
        const pa = pair.va || { x: pair.bodyA._pvx || 0, y: pair.bodyA._pvy || 0 };
        const pbv = pair.vb || { x: pair.bodyB._pvx || 0, y: pair.bodyB._pvy || 0 };
        const dv = Math.abs((pa.x - pbv.x) * n.x + (pa.y - pbv.y) * n.y) * 60.0;
        if (dv <= 0) continue;
        // rubber bumper feedback (the bounce itself comes from official Box2D restitution 2.5)
        for (const [bump, dyn] of [[a, b], [b, a]]) {
          if (bump && dyn && bump.material === 'bumper' && !dyn.isStatic && dyn.body) {
            if (this.time - (dyn._bumpT || -9) > 0.05) {
              dyn._bumpT = this.time;
              const po = this.getPos(dyn);
              this._spawnParticles(po.x, po.y, [255, 220, 120], 5);
              Sound.sfx('bumper_collision', 0.34);
            }
          }
        }
        // bomb birds (black / ice / egg) detonate shortly after their first impact
        for (const [bird, other] of [[a, b], [b, a]]) {
          if (bird.kind === 'bird' && bird.specialty === 'BOMB' && !bird.used && this.state === 'flying') {
            if (other.kind === 'bird') continue;
            if (dv > 40 && bird._fuse == null) bird._fuse = 0.2;
          }
        }
        // Official birdCollision: the bird's particlesCollision (redBuff feathers, blueBuff,
        // greenBuff, violetBuff, blackBuff, orangeBuff, eggShells, smallSteamBuff) bursts out
        // whenever the collision exceeds collisionParticleForceThreshold (10).
        for (const [bEnt, oEnt] of [[a, b], [b, a]]) {
          if (!bEnt || bEnt.kind !== 'bird' || !oEnt || oEnt.kind === 'bird') continue;
          if (dv <= 55) continue;
          if (this.time - (bEnt._featherT === undefined ? -9 : bEnt._featherT) <= 0.16) continue;
          const fxName = bEnt.defn && bEnt.defn.particlesCollision;
          const cfg = fxName && (D.particles || {})[fxName];
          if (!cfg) continue;
          bEnt._featherT = this.time;
          const cnt = num(cfg.amount, 0) || (cfg.animation === 'lifeTime' ? 5 : 12 + Math.floor(Math.random() * 9));
          const bp = this.getPos(bEnt);
          const bv = bEnt.body ? bEnt.body.velocity : { x: 0, y: 0 };
          this._spawnFx(fxName, bp.x, bp.y, {
            count: cnt, scale: 1.5, velScale: 1.9,
            vx: bv.x * 60 * 0.14, vy: bv.y * 60 * 0.14,
            life: cfg.animation === 'lifeTime' ? undefined : num(cfg.lifeTime, 1) * (0.85 + Math.random() * 0.35)
          });
        }
        // official material collision sound (with a small throttle per object)
        if (dv > 90) {
          const bird = (a.kind === 'bird') ? a : (b.kind === 'bird' ? b : null);
          const other = bird ? (bird === a ? b : a) : a;
          if (bird) {
            if (this.time - (bird._collT || -9) > 0.18) { bird._collT = this.time; this._birdSfx(bird, 'collision', clamp(dv / 1500, 0.18, 0.42)); }
          }
          if (other && this.time - (other._collT || -9) > 0.1) {
            other._collT = this.time;
            this._matSfx(other, 'collisionSound', clamp(dv / 1800, 0.12, 0.42));
          }
        }
        const impact = this._pairImpact(a, b, pa, pbv);
        for (const e of [a, b]) {
          if (!e || !e.alive) continue;
          if (e.kind === 'block' || e.kind === 'pig' || e.kind === 'bubble' || (e.kind === 'static' && e.destructible)) {
            if (dv > 40) this._triggerBounce(e, impact);
            if (dv > 165) {
              this._spawnDust(e, n.x, n.y);
              this._stressWeld(e, dv);
            }
          }
        }
        this._applyDamage(a, b, dv, impact);
        this._applyDamage(b, a, dv, impact);
      }
    }

    _birdImpact(bird, other) {
      if (!bird || bird.kind !== 'bird') return;
      if (other && other.kind === 'bird') return;
      bird.hit = true;
      if (bird.laserField || bird.laserBoost) bird._laserCollided = true;
      if (bird._collTime == null) bird._collTime = 0; // starts official post-collision gravity revert
      if (this.time - (bird._hitSfxT || -9) > 0.22) {
        bird._hitSfxT = this.time;
        this._matSfx(bird, 'collisionSound', 0.4);
        if (bird.material && !(D.materials[bird.material] || {}).collisionSound) Sound.sfx('generic_collision', 0.32);
      }
    }

    /* Official collision impact from native handler 0x4839F0:
       physics momentum / worldScale. planck body.mass is the official physics mass
       (density/PTW^2 * area_px); velocities px/s -> physics units/s divide by PTW (20).
       worldScale = camera zoom (official Lua global = camera.sx).
       Bird collisions use the faster body's mass*speed; others use |m2v2 - m1v1|. */
    _pairImpact(a, b, vaIn, vbIn) {
      const ba = a && a.body, bb = b && b.body;
      if (!ba || !bb) return 0;
      const va = ba.isStatic ? { x: 0, y: 0 } : { x: (vaIn ? vaIn.x : ba.velocity.x) * 60, y: (vaIn ? vaIn.y : ba.velocity.y) * 60 };
      const vb = bb.isStatic ? { x: 0, y: 0 } : { x: (vbIn ? vbIn.x : bb.velocity.x) * 60, y: (vbIn ? vbIn.y : bb.velocity.y) * 60 };
      const ma = ba.isStatic ? 0 : (ba.mass || 0), mb = bb.isStatic ? 0 : (bb.mass || 0);
      const ws = Math.max(0.08, (this.cam ? this.cam.zoom : 0.45) * (768 / H));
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

    _damageFactors(ent) {
      if (!ent) return [{}, {}];
      if (ent.kind === 'bird' && ent.extra && ent.extra.dm) return ent.extra.dm;
      const defn = ent.defn || {};
      const mat = D.materials[ent.material] || {};
      const tname = defn.damageFactors || mat.damageFactors || 'DefaultDamageFactors';
      const table = D.damage[tname] || D.damage['DefaultDamageFactors'] || {};
      return [table.damageMultiplier || {}, table.velocityMultiplier || {}];
    }

    _triggerBounce(ent, impact) {
      if (!ent || !ent.alive) return;
      const defn = ent.defn || {};
      const ampMul = num(defn.bounceAmplitudeMultiplier, 1);
      if (ampMul <= 0) return;
      const amp = Math.min(0.1, Math.max(0, impact * 0.02)) * Math.min(4, ampMul);
      if (amp <= 0.004) return;
      const cur = ent._bounce ? ent._bounce.amp * (1 - ent._bounce.t) : 0;
      if (cur >= amp) return;
      ent._bounce = { t: 0, amp, freq: num(defn.bounceFrequencyMultiplier, 1) || 1 };
    }

    _applyDamage(target, source, dv, impact) {
      if (!target || !target.alive) return;
      const allowed = target.kind === 'block' || target.kind === 'pig' || target.kind === 'bubble' ||
        (target.kind === 'static' && target.destructible);
      if (!allowed) return;
      if (target.isStatic && !target.destructible) return;
      if (dv <= 0) return;
      if (impact === undefined) impact = 0;
      if (impact <= 0) return;
      const dm = this._damageFactors(source);
      let mult = dm[0][target.material];
      if (mult === undefined || mult === null) mult = 1.0;
      if (mult <= 0) return;
      let raw = impact * mult;
      // velocity-based factor from official damage table (when present)
      const vm = dm[1][target.material];
      if (vm && vm !== 1) raw *= vm;
      const def = Math.max(0, target.defence || 0);
      if (def > raw) return;
      const dmg = Math.floor(raw - def);
      if (dmg < 1) return;
      this._damage(target, dmg, source, true);
    }

    _damage(target, dmg, source, collisionDefended) {
      if (!target || !target.alive) return;
      if (target.bossInvulnerable) return;
      if (target.kind === 'static' && !target.destructible) return;
      // frozen pigs are brittle ice (material glass in the official code): any hit shatters them
      if (target.kind === 'pig' && (target.frozenState > 0 || target.spaceFrozen)) { this._shatterPig(target); return; }
      const frozen = target.frozenState > 0;
      if (!collisionDefended) {
        dmg = dmg * (frozen ? 1.5 : 1) / (1 + 0.05 * Math.max(0, (frozen ? 1 : (target.defence || 1)) - 1));
      } else if (frozen) {
        dmg *= 1.5;
      }
      if (dmg <= 0.01) return;
      const preHp = target.hp;
      target.hp -= dmg;
      // Official blockCollision scoring: damage dealt by non-bird collisions is worth
      // floor(damage) * worldAttributes.scoreDamageMultiplier (10) points on destruction.
      if (collisionDefended && target.kind === 'block' && source && source.kind !== 'bird') {
        target.score = (target.score || 0) + Math.floor(Math.min(dmg, Math.max(0, preHp))) * 10;
      }
      if (target.hp <= 0) { this._destroy(target); return; }
      target._hitFlash = 0.14;
      // Official native damagePig (gamelogic f88): a pig that survives damage sets
      // inDamagedState and switches to damagedState (10 + rand*5 s, refreshed on every hit).
      if (target.kind === 'pig') {
        target._hitFlash = 0.24;
        if (target.emo) {
          target.emo.inDamaged = true;
          this._setPigEmoState(target, 'damagedState');
        }
      }
      if (this.time - (target._dmgSfxT || -9) > 0.16 && dmg > 2) {
        target._dmgSfxT = this.time;
        this._matSfx(target, 'damageSound', 0.28);
      }
      if (target.frozen && !target.isStatic) this._wakeConnected(target);
    }

    /* Break one official breakable weld joint (level joints with breakable=1/true). */
    _breakJoint(ent, j) {
      if (!ent || !j) return;
      this._removeJoint(j);
      const p = this.getPos(ent);
      this._spawnParticles(p.x, p.y, [230, 215, 180], 5);
    }
    _removeJoint(j) {
      if (!j || j._destroyed) return;
      try { Composite.remove(this.engine.world, j); } catch (e) {}
      for (const b of [j.bodyA, j.bodyB]) {
        const oe = b && b.plugin && b.plugin.ent;
        if (oe && oe.joints) oe.joints = oe.joints.filter(x => x !== j);
      }
      if (this.jointList) this.jointList = this.jointList.filter(x => x !== j);
    }
    _releaseJoints(ent) {
      if (!ent || !ent.joints || !ent.joints.length) return;
      const list = ent.joints.slice();
      for (const j of list) this._removeJoint(j);
      ent.joints = [];
    }
    _stressWeld(ent, dv) {
      if (!ent || !ent.joints || !ent.joints.length) return;
      const list = ent.joints.slice();
      for (const j of list) {
        if (!j.breakable) continue;
        // official breakForce is 0.01 (default) / 0 override: stress threshold in impact speed
        const limit = 140 + Math.max(0, Math.min(0.2, j.breakForce || 0.01)) * 3500;
        if (dv > limit) this._breakJoint(ent, j);
      }
    }

    _removeEnt(ent) {
      this._releaseJoints(ent);
      ent.joints = null;
      if (ent.body) {
        try { Composite.remove(this.engine.world, ent.body); } catch (e) {}
      }
      ent.alive = false;
    }

    _matColor(matName) {
      switch (matName) {
        case 'wood': return [200, 180, 140];
        case 'stone': case 'rockAsteroid': return [150, 150, 150];
        case 'glass': case 'light': case 'iceAsteroid': case 'icePlanet': return [190, 230, 255];
        case 'snow': case 'snowPlant': return [240, 247, 255];
        case 'popcorn': case 'popcorn_seed': return [255, 230, 140];
        case 'bumper': case 'inflatedRubber': return [255, 120, 120];
        case 'materialEggsteroid': return [255, 240, 130];
        case 'hazard': case 'burningAsteroid': return [255, 140, 60];
        default: return [205, 190, 165];
      }
    }
    _destroy(ent) {
      if (!ent.alive) return;
      ent.alive = false;
      if (ent.bossProjectile && this.boss1) {
        this.boss1.livingBubbles = (this.boss1.livingBubbles || []).filter(x => x !== ent);
      }
      this.score += ent.score || 0;
      const p = this.getPos(ent);
      this._scorePop(p.x, p.y, ent.score || 0);
      if (ent.kind === 'pig') {
        this.pigs = this.pigs.filter(x => x !== ent);
        this.pigsLeft = this.pigs.length;
        if (!this._materialFx(ent, p.x, p.y)) this._spawnParticles(p.x, p.y, [220, 230, 230], 8);
        this._matSfx(ent, 'destroyedSound', 0.55);
        if (!(ent.defn && D.materials[ent.material] && D.materials[ent.material].destroyedSound)) Sound.sfx('piglette_destroyed', 0.55);
      } else if (ent.kind === 'bubble') {
        this.bubbles = this.bubbles.filter(x => x !== ent);
        for (const held of ent.holds) {
          held.holder = null;
          if (held.alive && held.body) {
            this._wakeConnected(held);
          }
        }
        ent.holds = [];
        if (!this._spawnFx('bubblePopBuff', p.x, p.y, { count: 15, scale: 1.5 })) this._spawnParticles(p.x, p.y, [180, 220, 255], 10);
        this._matSfx(ent, 'destroyedSound', 0.4);
        Sound.sfx('bubble_break', 0.35);
      } else {
        if (ent.kind === 'block') this.blocks = this.blocks.filter(x => x !== ent);
        if (!this._materialFx(ent, p.x, p.y)) this._spawnParticles(p.x, p.y, this._matColor(ent.material), 6);
        this._matSfx(ent, 'destroyedSound', 0.42);
        if (ent.material === 'materialEggsteroid' && this.app && this.app.save) {
          const eggs = this.app.save.__eggs = this.app.save.__eggs || {};
          eggs[this.key] = 1;
          if (this.app._save) this.app._save();
        }
      }
      // official spawnedObjects: corn -> popcorn, ice asteroid -> fragments, pearl shell -> open shell + pearl
      if (Array.isArray(ent.spawnOnDestroy) && ent.spawnOnDestroy.length) {
        const n = ent.spawnOnDestroy.length;
        for (let i = 0; i < n; i++) {
          const ang = (Math.PI * 2) * i / n + Math.random() * 0.6;
          const sp = 110 + Math.random() * 110;
          this.pendingSpawns.push({
            name: ent.spawnOnDestroy[i], x: p.x + Math.cos(ang) * 10, y: p.y + Math.sin(ang) * 10,
            vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp
          });
        }
      }
      // wake bodies that were resting on / touching the destroyed object so supported structures collapse
      this._wakeAround(ent);
      const isTnt = ent.tnt && !ent.exploded;
      if (isTnt) {
        ent.exploded = true;
        // defer to after the physics step so blast velocities are not overwritten by the solver
        this.pendingExplosions.push({ x: p.x, y: p.y, defn: ent.explDef || ent.defn, source: ent });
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
      guard = 0;
      while (this.pendingSpawns.length && guard++ < 200) {
        const list = this.pendingSpawns.splice(0, this.pendingSpawns.length);
        for (const s of list) this._spawnFromDef(s.name, s.x, s.y, s.vx, s.vy);
      }
    }

    _freezeEnt(ent, dur) {
      if (!ent || ent.kind === 'bird') return;
      if (ent.kind === 'static' && !ent.destructible) return;
      if (ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'static' && ent.kind !== 'bubble') return;
      // official freezeBomb: definitions with destroyWhenFrozen (bubbles, plants, asteroids...)
      // are destroyed immediately instead of being frozen in place.
      if (ent.defn && ent.defn.destroyWhenFrozen) { this._destroy(ent); return; }
      if (ent.frozenState > 0) return;
      ent.frozenState = dur || 9;
      if (ent.kind === 'pig') Sound.sfx('pigfreeze', 0.3);
    }

    /* Official outer-space rule (gamescene.lua update loop over levelGoals):
       a pig outside every gravity field (not protected by a live linked bubble) starts
       freezing at once (frozen sprite + iceExplosionPig), and after 1.5s outside atmosphere
       it shatters (deadBlocks). Re-entering a gravity area thaws it. */
    _updateSpaceFreeze(dt) {
      if (this.time <= 1 || !this.pigs || !this.pigs.length) return;
      const inWell = (x, y) => {
        for (const w of this.wells) {
          if (w.shape === 'box') {
            const ca = Math.cos(w.ang || 0), sa = Math.sin(w.ang || 0);
            const rx = x - w.x, ry = y - w.y;
            const lx = rx * ca + ry * sa, ly = -rx * sa + ry * ca;
            if (Math.abs(lx) <= w.w / 2 && Math.abs(ly) <= w.h / 2) return true;
          } else {
            const dx = x - w.x, dy = y - w.y;
            if (dx * dx + dy * dy <= w.r * w.r) return true;
          }
        }
        for (const w of this.tempWells) {
          const dx = x - w.x, dy = y - w.y;
          if (dx * dx + dy * dy <= w.r * w.r) return true;
        }
        return false;
      };
      for (const p of this.pigs) {
        if (!p || !p.alive || !p.body) continue;
        if (p.frozenState > 0 || p.ignoreFreeze) continue;
        const pp = p.body.position;
        const grav = inWell(pp.x, pp.y);
        const protectedByBubble = !!(p.holder && p.holder.alive);
        if (grav || protectedByBubble) {
          if (p.spaceFrozen) {
            p.spaceFrozen = false;
            p.timeOutside = 0;
            Sound.sfx('pigfreeze', 0.18);
          } else {
            p.timeOutside = 0;
          }
          continue;
        }
        p.timeOutside = (p.timeOutside || 0) + dt;
        if (!p.spaceFrozen) {
          p.spaceFrozen = true;
          this._spawnFx('iceExplosionPig', pp.x, pp.y, { count: 1, scale: 1.0 });
          Sound.sfx('pigfreeze', 0.28);
        }
        if (p.timeOutside > 1.5 && !p.inflated) this._shatterPig(p);
      }
    }

    /* Frozen pigs (outer space exposure or IceBird blast) shatter into ice pieces. */
    _shatterPig(p) {
      if (!p || !p.alive) return;
      const pos = this.getPos(p);
      p.spaceFrozen = false;
      p.frozenState = 0;
      this._spawnFx('iceExplosionPig', pos.x, pos.y, { count: 2, scale: 1.3 });
      this._spawnFx('iceExplosionBuff', pos.x, pos.y, { count: 4, scale: 0.6 });
      this._spawnParticles(pos.x, pos.y, [190, 235, 255], 10);
      Sound.sfx('pigfreeze', 0.4);
      this._destroy(p);
    }

    /* ------------------------------------------------------- bird tutorials
       Official setupLevelTutorials/setupTutorial + menus_space/TutorialFrame.lua:
       the first time a controllable bird type appears, the game pauses and shows the
       official TUTORIAL_<BIRD>_3/4/5 card cycling at 2 fps with the bird badge
       (TUTORIAL_CHARACTER_*) popping in and docking on the card's top-left corner. */
    _setupTutorials() {
      if (this.app && this.app.noTutorials) return;
      const save = (this.app && this.app.save) || {};
      const shown = save.__tutorials = save.__tutorials || {};
      const seen = {};
      for (const b of this.birds) {
        if (!b || !b.defName || seen[b.defName]) continue;
        const dfn = b.defn || {};
        if (dfn.controllable === 0) continue;
        const t = TUTORIAL_MAP[b.defName];
        if (!t) continue;
        seen[b.defName] = true;
        const frames = [3, 4, 5].map(i => 'TUTORIAL_' + t.frames + '_' + i).filter(n => Bank.has(n));
        const badge = 'TUTORIAL_CHARACTER_' + t.badge;
        if (!frames.length || !Bank.has(badge)) continue;
        if (shown[b.defName]) continue;
        shown[b.defName] = true;
        this.tutorialQueue.push({ birdName: b.defName, label: t.label, frames, badge });
      }
      if (this.tutorialQueue.length && this.app && this.app._save) {
        try { this.app._save(); } catch (e) { }
      }
      this._nextTutorial();
    }
    _nextTutorial() {
      if (!this.tutorialQueue.length) { this.tutorial = null; return; }
      const q = this.tutorialQueue.shift();
      this.tutorial = Object.assign({ t: 0, closeVisible: false }, q);
      if (Sound.playMusic) Sound.playMusic('ab_space_newbird_tutorial');
    }
    _tutorialClick() {
      const tu = this.tutorial;
      if (!tu) return;
      if (tu.closeVisible) { this._closeTutorial(); return; }
      // first click skips the intro animation and shows the close button
      tu.t = 10; tu.closeVisible = true;
      Sound.sfx('menu_select', 0.3);
    }
    _closeTutorial() {
      Sound.sfx('menu_select', 0.3);
      this.tutorial = null;
      if (this.tutorialQueue.length) this._nextTutorial();
      else if (this.theme && this.theme.music) Sound.playMusic(this.theme.music);
    }
    _updateTutorial(dt) {
      const tu = this.tutorial;
      if (!tu) return;
      tu.t += dt;
      if (tu.t >= 2.0) tu.closeVisible = true;
    }
    _drawTutorial(ctx) {
      const tu = this.tutorial;
      if (!tu) return;
      const t = tu.t;
      const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(0, 0, W, H);
      const first = Bank.getSprite(tu.frames[0]);
      if (!first) { ctx.restore(); return; }
      const S = 0.92;
      const cw = first.w * S, ch = first.h * S;
      const cardCx = W / 2, cardCy = H / 2;
      let corner;
      // card slides in from the left during 1.4..2.0s (official appearTutorialFromLeft 0.6s + shake)
      if (t >= 1.4) {
        const off = t < 2.0 ? (1 - ease((t - 1.4) / 0.6)) : 0;
        let cx = cardCx - off * (W * 0.5 + cw * 0.5);
        let cy = cardCy;
        if (t >= 1.7 && t < 1.95) {
          const k = 1 - (t - 1.7) / 0.25;
          cx += Math.sin((t - 1.7) * 80) * 5 * k;
          cy += Math.cos((t - 1.7) * 70) * 3 * k;
        }
        let sprName = tu.frames[0];
        if (t >= 2.0) {
          const fi = Math.min(tu.frames.length - 1, Math.floor((t - 2.0) * 2) % tu.frames.length);
          sprName = tu.frames[fi];
        }
        if (Bank.has(sprName)) Bank.draw(ctx, sprName, cx, cy, 0, S);
        corner = { x: cx - cw / 2 + 20, y: cy - ch / 2 + 12 };
      } else {
        corner = { x: cardCx - cw / 2 + 20, y: cardCy - ch / 2 + 12 };
      }
      // bird badge: pops in at centre (0..0.55s, scale to 2S), holds, then flies to the
      // card's top-left corner during 1.0..1.4s while shrinking to S
      let bx = W / 2, by = H / 2, bs = 0;
      if (t < 0.55) {
        bs = ease(t / 0.55) * 2 * S;
      } else if (t < 1.0) {
        bs = 2 * S;
      } else if (t < 1.4) {
        const k = ease((t - 1.0) / 0.4);
        bx = W / 2 + (corner.x - W / 2) * k;
        by = H / 2 + (corner.y - H / 2) * k;
        bs = 2 * S + (S - 2 * S) * k;
      } else {
        bx = corner.x; by = corner.y; bs = S;
      }
      if (bs > 0.01) Bank.draw(ctx, tu.badge, bx, by, 0, bs);
      // close button (BTN_CHECK) after the intro / after the first click
      if (tu.closeVisible && Bank.has('BTN_CHECK')) {
        const pulse = 1 + 0.05 * Math.sin(t * 6);
        Bank.draw(ctx, 'BTN_CHECK', cardCx + cw / 2 - 70, cardCy + ch / 2 - 58, 0, 0.72 * pulse);
      }
      ctx.restore();
    }

    /* Tap-to-pop for bubbles (official destroyableByTap defs, e.g. BUBBLE_1..8):
       pointer hit test in world space; returns true when a bubble was popped. */
    _tapBubble(sx, sy) {
      const [wx, wy] = this.s2w(sx, sy);
      let best = null, bestD = 1e9;
      for (const b of (this.bubbles || [])) {
        if (!b || !b.alive || !b.body) continue;
        if (!(b.defn && b.defn.destroyableByTap)) continue;
        const p = b.body.position;
        const rr = Math.max(b.radius || 30, 30) * 1.35 + 12;
        const d = Math.hypot(p.x - wx, p.y - wy);
        if (d <= rr && d < bestD) { bestD = d; best = b; }
      }
      // 太空 boss1 的炮弹气泡（原版 destroyableByTap，可点击戳破掉落内容物）
      if (this.boss1 && this.boss1.livingBubbles) {
        for (const b of this.boss1.livingBubbles) {
          if (!b || !b.alive || !b.body) continue;
          const p = b.body.position;
          const rr = Math.max(b.radius || 120, 60) * 1.25 + 12;
          const d = Math.hypot(p.x - wx, p.y - wy);
          if (d <= rr && d < bestD) { bestD = d; best = b; }
        }
      }
      if (best) {
        this._destroy(best);
        return true;
      }
      return false;
    }

    _explodeAt(wx, wy, defn, source) {
      defn = defn || {};
      const freeR = Math.max(1, num(defn.explosionRadius, 12)) * PTW;
      let dmgUnits = num(defn.explosionDamageRadius, 0);
      if (!(dmgUnits > 0)) dmgUnits = num(defn.explosionRadius, 12);
      const dmgR = Math.max(1, dmgUnits) * PTW;
      const damage = num(defn.explosionDamage, 150);
      const force = num(defn.explosionForce, 15000);
      const freeze = !!defn.freezeBomb;
      const rad = Math.max(freeR, dmgR);
      this._spawnExplosion(wx, wy, Math.min(rad, 300));
      // extra billowing smoke cloud for TNT / egg / globe blasts (bird specials add their own fx)
      if (!freeze && !(source && source.kind === 'bird')) this._spawnFx('explosionBuff', wx, wy, { scale: 1.15 });
      this.shake = Math.max(this.shake || 0, clamp(rad / 36, 3, 11));
      if (!(source && source.kind === 'bird')) Sound.sfx('tnt_box_explodes', 0.7);
      const bodies = this.engine.world.bodies.slice();
      const pull = force < 0;
      const fmag = clamp(Math.abs(force) / 1400, 4, 20);
      for (const body of bodies) {
        const ent = body.plugin && body.plugin.ent;
        if (!ent || ent === source || !ent.alive) continue;
        const targetable = ent.kind === 'block' || ent.kind === 'pig' || ent.kind === 'bubble' ||
          (ent.kind === 'static' && ent.destructible) || ent.kind === 'bird';
        if (!targetable) continue;
        if (ent.kind === 'static' && !ent.destructible) continue;
        const ex = body.position.x, ey = body.position.y;
        const dx = ex - wx, dy = ey - wy;
        const d = Math.hypot(dx, dy);
        if (d > rad) continue;
        if (!ent.isStatic && ent.body && d <= freeR) {
          this._wakeConnected(ent);
          if (d > 1e-3) {
            const falloff = 1 - d / freeR;
            if (pull) {
              const v = body.velocity;
              Body.setVelocity(body, { x: v.x * 0.45 - (dx / d) * fmag * falloff * 0.9, y: v.y * 0.45 - (dy / d) * fmag * falloff * 0.9 });
            } else {
              const spd = fmag * falloff;
              Body.setVelocity(body, {
                x: body.velocity.x + (dx / d) * spd,
                y: body.velocity.y + (dy / d) * spd
              });
            }
          }
        }
        if ((damage > 0 || freeze) && d <= dmgR) {
          const falloff = Math.max(0.06, 1 - d / dmgR);
          if (freeze) this._freezeEnt(ent, 9);
          if (damage > 0) this._damage(ent, damage * falloff, source);
        }
      }
      if (freeze) this._spawnParticles(wx, wy, [190, 235, 255], 16);
      // 太空 boss1：爆炸冲击波会伤到猪王坦克（原版 onReceivedExplosionForce -> bossGotDamage）
      const bBoss = this.boss1;
      if (bBoss && !bBoss.tankDestroyed && !(source && source.bossRole)) {
        const tankPos = (bBoss.tank && bBoss.tank.body) ? bBoss.tank.body.position : ((bBoss.bubble && bBoss.bubble.body) ? bBoss.bubble.body.position : null);
        if (tankPos) {
          const d = Math.hypot(tankPos.x - wx, tankPos.y - wy);
          if (d <= rad + 140 && (this.time - (bBoss.lastExplDmgT || -9)) > 0.35) {
            bBoss.lastExplDmgT = this.time;
            this._bossGotDamage(bBoss.tank);
          }
        }
      }
    }

    _spawnExplosion(wx, wy, radius) {
      this.explosions.push({ x: wx, y: wy, r: radius, t: 0, life: 0.55, seed: (Math.random() - 0.5) * 0.7 });
      this._spawnFx('explosion', wx, wy, { life: 0.32, scale: 1.3 });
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

    /* Official sprite-based particle effects from particles.json
       (debris bursts with minVel/scale ranges, or lifeTime sprite sequences). */
    _spawnFx(name, wx, wy, opts) {
      const cfg = (D.particles || {})[name];
      if (!cfg) return false;
      const sprites = (cfg.sprites || []).filter(n => Bank.has(n));
      if (!sprites.length) return false;
      opts = opts || {};
      const anim = cfg.animation === 'lifeTime';
      const defCount = anim ? Math.max(1, Math.min(8, num(cfg.amount, 1))) : Math.min(18, Math.max(8, num(cfg.amount, 10)));
      const count = Math.max(1, Math.floor(num(opts.count, defCount)));
      const life = num(opts.life, num(cfg.lifeTime, 0.6)) || 0.6;
      const rnd = (a, b) => a + Math.random() * (b - a);
      const vScale = num(opts.velScale, 1) || 1;
      for (let i = 0; i < count; i++) {
        const emitAng = rnd(num(cfg.minAngleEmitter, -180), num(cfg.maxAngleEmitter, 180)) * Math.PI / 180;
        const vel = rnd(num(cfg.minVel, 0), num(cfg.maxVel, 0)) * vScale;
        this.fx.push({
          name, wx: wx + (opts.dx || 0), wy: wy + (opts.dy || 0),
          vx: Math.cos(emitAng) * vel + (opts.vx || 0),
          vy: Math.sin(emitAng) * vel + (opts.vy || 0),
          gx: num(cfg.gravityX, 0), gy: num(cfg.gravityY, 0),
          rot: rnd(num(cfg.minAngle, -180), num(cfg.maxAngle, 180)) * Math.PI / 180,
          av: rnd(num(cfg.minAngleVel, 0), num(cfg.maxAngleVel, 0)) * Math.PI / 180,
          s0: rnd(num(cfg.minScaleBegin, 1), num(cfg.maxScaleBegin, 1)),
          s1: rnd(num(cfg.minScaleEnd, 0), num(cfg.maxScaleEnd, 0)),
          t: 0, life, sprites, anim, fade: !!opts.fade,
          frame: Math.floor(Math.random() * sprites.length),
          scaleMul: num(opts.scale, 1) || 1
        });
      }
      return true;
    }

    /* Material destroyed particle effect (materials.json -> particlesDestroyed). */
    _materialFx(ent, wx, wy) {
      if (!ent || !ent.material) return false;
      const mat = D.materials[ent.material] || {};
      let name = mat.particlesDestroyed;
      if (!name && ent.kind === 'pig') name = 'pigSmokeBuff';
      if (!name || !(D.particles || {})[name]) return false;
      const cfg = D.particles[name];
      return this._spawnFx(name, wx, wy, cfg.animation === 'lifeTime' ? { scale: 1.8 } : { count: 14, scale: 2.0, velScale: 2.1 });
    }

    /* Small debris/dust burst when a block/pig/static item is struck but survives. */
    _spawnDust(ent, nx, ny) {
      if (!ent || !ent.alive || !ent.material) return;
      if (this.time - (ent._dustT === undefined ? -9 : ent._dustT) < 0.26) return;
      ent._dustT = this.time;
      const mat = D.materials[ent.material] || {};
      const name = mat.particlesDestroyed;
      const cfg = name && (D.particles || {})[name];
      if (!cfg) return;
      const p = this.getPos(ent);
      const count = cfg.animation === 'lifeTime' ? 1 : 3;
      this._spawnFx(name, p.x, p.y, {
        count, life: Math.min(0.5, num(cfg.lifeTime, 0.5)), scale: 1.0, velScale: 1.4,
        vx: (nx || 0) * 110 + (Math.random() - 0.5) * 70,
        vy: (ny || 0) * 110 + (Math.random() - 0.5) * 70,
        dx: (Math.random() - 0.5) * Math.min(26, ent.width || 16),
        dy: (Math.random() - 0.5) * Math.min(26, ent.height || 16)
      });
    }

    _trailName(b) {
      if (!b || !b.defName) return null;
      const map = {
        RedBird: 'redBirdTrail', SmallBlueBird: 'blueBirdTrail', RedBigBird: 'bigBrotherBirdTrail',
        LaserBird: 'lazerBirdTrail', BlackBird: 'bombBirdTrail', GlobeBird: 'orangeBirdTrail',
        IceBird: 'iceBirdTrail', BirdAntennaEgg: 'antennaEggTrail'
      };
      return map[b.defName] || null;
    }

    _scorePop(wx, wy, amount) {
      if (!amount) return;
      this.scorePops.push({ x: wx, y: wy - 8, text: '+' + amount, t: 0, life: 0.95 });
    }

    /* -------------------------------------------------------------- input */
    pointerDown(sx, sy, btn) {
      this.mouse.x = sx; this.mouse.y = sy;
      if (this.tutorial) { if (btn === undefined || btn === 0) this._tutorialClick(); return; }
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
      // tapping a bubble pops it in any play state (official destroyableByTap)
      if (this._tapBubble(sx, sy)) return;
      if (this.state === 'aim' && this.activeBird) {
        const [axs, ays] = this.w2s(this.sling.x, this.sling.y);
        if (Math.hypot(sx - axs, sy - ays) < 190) {
          this.dragging = true;
          this.camAnim.sliderTarget = 0;
          this._updateDrag(sx, sy);
        }
      } else if (this.state === 'flying' && this.activeBird) {
        if (this._tapBubble(sx, sy)) return;
        this._activateSpecial();
      }
    }
    pointerMove(sx, sy) {
      this.mouse.x = sx; this.mouse.y = sy;
      if (this.tutorial) return;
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
      if (this.tutorial) return;
      if (this.panDrag) { this.panDrag = null; return; }
      if (this.dragging) {
        this.dragging = false;
        this._launch();
      }
    }
    /* Persistent recorded flight path (official birdTrajectory + addToTrajectory): a dot is stored
       every 80 world px along the bird flight and stays visible for the whole level. */
    _recordTrajectory(slot, x, y, force) {
      if (!this.birdTrajectory) this.birdTrajectory = [[], [], []];
      const arr = this.birdTrajectory[slot] || (this.birdTrajectory[slot] = []);
      const last = arr[arr.length - 1];
      if (!force && last && Math.hypot(x - last.x, y - last.y) <= TRAIL_POINT_STEP) return;
      arr.push({ x, y });
      if (this.pathDots.length < 400) this.pathDots.push({ x, y, slot });
    }
    _stateZoom() {
      if (!this.camAnim) return this.cam.baseZoom;
      return clamp(this.currentZoomedScale || this.cam.baseZoom, this.cam.minWorldScale, this.cam.baseZoom);
    }
    /* Official PC wheel zoom (camera.lua currentZoomedScale): strictly clamped between
       minWorldScale (whole level fits on screen) and the bird camera zoom — no zooming in
       beyond the authored aiming view, no unlimited zoom-out; view stays inside level limits. */
    wheel(delta, sx, sy) {
      if (this.paused || this.result) return;
      const d = clamp(delta, -300, 300);
      const cur = this._stateZoom();
      // one official wheel notch (~100) = ~16% scale step, smoothed and clamped
      const next = clamp(cur * Math.pow(1.16, -d / 100), this.cam.minWorldScale, this.cam.baseZoom);
      if (Math.abs(next - cur) < 1e-5) return;
      this.currentZoomedScale = next;
    }
    _followTarget() {
      if (this.state === 'aim') return [this.cam.baseX, this.cam.baseY];
      return [this.cam.castleX, this.cam.castleY];
    }
    handleKey(k) {
      if (this.tutorial) {
        if (k === 'Escape' || k === ' ' || k === 'Enter') this._tutorialClick();
        return;
      }
      if (k === 'Escape') {
        if (this.result) { this.app.backToLevels(); return; }
        this.paused = !this.paused; this.showHelp = false; return;
      }
      if (k === 'r' || k === 'R') { this.app.startLevel(this.key); return; }
      if (this.paused) return;
      if (k === 'c' || k === 'C') {
        this.zoomFactor = 1; this.panX = 0; this.panY = 0;
        this.currentZoomedScale = this.cam.baseZoom;
        if (this.camAnim && !this.camAnim.target) {
          this.camAnim.slider = 0; this.camAnim.sliderTarget = 0;
          this.camAnim.x = this.cam.baseX; this.camAnim.y = this.cam.baseY;
          this.camAnim.scale = this.cam.baseZoom; this.camAnim.scale2 = this.cam.baseZoom;
        }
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
      const rx = mx - this.sling.x, ry = my - this.sling.y;
      this.dragRaw = { x: rx, y: ry };
      const n = Math.hypot(rx, ry);
      // band / bird visual target is clamped to shootMaxLength (5.4 units); power still follows
      // the raw cursor pull (official PC new launch: cursorToUse = cursorPhysics).
      let vx = rx, vy = ry;
      if (n > SHOOT_MAX) { vx = rx / n * SHOOT_MAX; vy = ry / n * SHOOT_MAX; }
      this.dragVec = { x: vx, y: vy };
      this._updateAimSim();
    }
    _updateAimSim() {
      this.aimDots = [];
      const raw = this.dragRaw || { x: 0, y: 0 };
      const rawN = Math.hypot(raw.x, raw.y);
      if (rawN <= SHOOT_MIN || !this.wells) return;
      const b = this.activeBird;
      const power = clamp((rawN / PTW) * POWER_MODIFIER, MIN_POWER, MAX_POWER);
      const speed = power * LAUNCH_IMPULSE * PTW;
      let px = this.sling.x + this.dragVec.x, py = this.sling.y + this.dragVec.y;
      let vx = (-raw.x / rawN) * speed, vy = (-raw.y / rawN) * speed;
      const dt = 1 / 60;
      const simBird = { kind: 'bird', _collTime: null };
      const r = (b ? b.radius : 17) * 0.85;
      const bodies = this.engine.world.bodies.slice();
      const near = (e, x, y) => {
        if (!e || !e.alive) return false;
        const bd = e.body; if (!bd) return false;
        const q = bd.position;
        if (e.shapeKind === 'circle' || e.radius > 0) return Math.hypot(x - q.x, y - q.y) <= (e.radius || 0) + r;
        const dx = x - q.x, dy = y - q.y;
        const c = Math.cos(-bd.angle), sn = Math.sin(-bd.angle);
        const lx = dx * c - dy * sn, ly = dx * sn + dy * c;
        return Math.abs(lx) <= (e.width || 20) / 2 + r && Math.abs(ly) <= (e.height || 20) / 2 + r;
      };
      let nextDot = 0, tAcc = 0;
      for (let step = 0; step < 80 && this.aimDots.length < AIM_MAX_DOTS; step++) {
        const acc = this._wellAccel(this.wells, px, py, simBird);
        vx += acc[0] * dt; vy += acc[1] * dt;
        const nx = px + vx * dt, ny = py + vy * dt;
        let hit = false;
        for (const bd of bodies) {
          const e = bd.plugin && bd.plugin.ent;
          if (!e || e === b) continue;
          if (e.kind !== 'block' && e.kind !== 'pig' && e.kind !== 'bubble' && e.kind !== 'static') continue;
          if (near(e, nx, ny)) { hit = true; break; }
        }
        px = nx; py = ny; tAcc += dt;
        if (tAcc >= nextDot) {
          this.aimDots.push({ x: px, y: py });
          nextDot += AIM_DOT_STEP;
        }
        if (hit) { this.aimDots.push({ x: px, y: py, hit: true }); break; }
        if (px < this.cam.minx - 700 || px > this.cam.maxx + 700 || py < this.cam.miny - 700 || py > this.cam.maxy + 700) break;
      }
    }
    _launch() {
      const b = this.activeBird;
      if (!b) return;
      const raw = this.dragRaw || { x: 0, y: 0 };
      const rawN = Math.hypot(raw.x, raw.y);
      const dx = this.dragVec.x, dy = this.dragVec.y;
      this.aimDots = [];
      // Official PC release: raw pull <= shootMinLength (3 units = 60px) cancels the shot.
      if (rawN <= SHOOT_MIN || !isFinite(rawN)) {
        this.dragVec = { x: 0, y: 0 }; this.dragRaw = { x: 0, y: 0 };
        return;
      }
      const bx = this.sling.x + dx, by = this.sling.y + dy;
      const body = Bodies.circle(bx, by, Math.max(1, b.radius), {
        density: b.density, friction: b.friction, frictionStatic: Math.max(0.6, b.friction), restitution: b.restitution, frictionAir: 0
      });
      body.plugin = { ent: b };
      b.body = body; b.isStatic = false; b.frozen = false;
      b._collTime = null;
      Composite.add(this.engine.world, body);
      // Official launch (gamelogic applyForceToSelectedBird):
      // power = clamp(|cursor - start| * 0.25, 0.2, 2.5); impulse = 50 * mass * power physics units.
      const power = clamp((rawN / PTW) * POWER_MODIFIER, MIN_POWER, MAX_POWER);
      const speedPx = power * LAUNCH_IMPULSE * PTW; // px/s (official dv = power * 18.75 units/s)
      const dirx = -raw.x / rawN, diry = -raw.y / rawN;
      Body.setVelocity(body, { x: dirx * speedPx / 60, y: diry * speedPx / 60 });
      Body.setAngularVelocity(body, 0);
      // face the launch direction like the official bird sprites
      Body.setAngle(body, Math.atan2(diry, dirx));
      b.used = false;
      b._fuse = null;
      b._inWell = false;
      b._featherT = -9;
      b.shot = true;
      b._launched = true;
      b._scoreStart = this.score;
      b._earned = 0;
      this.state = 'flying';
      this.flyTimer = 0;
      this.usedSpecial = false;
      this.dragVec = { x: 0, y: 0 };
      this.dragRaw = { x: 0, y: 0 };
      this._slingSnap = 0.32;
      this._birdSfx(b, 'launch', 0.5);
      // official: camera target = flying bird, cameraResetTimer = g_defaultCameraResetTime (2s),
      // birdTrajectory table reset for the new shot (rendered trail dots persist).
      if (this.camAnim) { this.camAnim.target = b; this.camAnim.resetTimer = 2.0; this.camAnim.sweepDelay = 0; }
      this.birdTrajectory = [[], [], []];
      this._recordTrajectory(0, bx, by, true);
    }

    _activateSpecial() {
      const b = this.activeBird;
      if (!b || b.used || !b.body || this.state !== 'flying') return;
      const sp = b.specialty;
      if (!sp) return;
      const pos = this.getPos(b);
      const wx = pos.x, wy = pos.y;
      const vel = b.body.velocity; // Matter step velocity
      const defn = b.defn || {};
      if (sp === 'GLOBE' && !b.inflated) {
        // Orange bird: first tap inflates (official GlobeBird2: radius 3.25, density 0.1)
        b.inflated = true;
        const baseR = num(defn.radius, 0.85);
        const bigR = num(D.defs.GlobeBird2 && D.defs.GlobeBird2.radius, 3.25);
        const k = bigR / baseR;
        b.radius = b.radius * k;
        Body.scale(b.body, k, k);
        Body.setDensity(b.body, 0.1);
        b.visScale = k;
        b.inflatedSprite = ['BIRD_SPACE_PUFFER_3', 'BIRD_SPACE_PUFFER_2'].find(n => Bank.has(n)) || b.sprite;
        this._birdSfx(b, 'special', 0.5);
        // expanding body shoves nearby objects away
        for (const body of this.engine.world.bodies) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || ent === b || ent.isStatic || !ent.alive || !ent.body) continue;
          if (ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'bubble') continue;
          const dx = body.position.x - wx, dy = body.position.y - wy;
          const d = Math.hypot(dx, dy);
          if (d > b.radius + 30 || d < 1e-3) continue;
          this._wakeConnected(ent);
          Body.setVelocity(body, { x: body.velocity.x + (dx / d) * 4, y: body.velocity.y + (dy / d) * 4 });
        }
        return; // stays tappable for the burst
      }
      b.used = true;
      this._recordTrajectory(0, wx, wy, true);
      if (sp === 'BOMB') {
        this._birdSfx(b, 'special', 0.55);
        if (defn.freezeBomb) {
          this._spawnFx('iceExplosion', wx, wy);
          this._spawnFx('iceExplosionBuff', wx, wy, { count: 8 });
        } else {
          this._spawnFx('blackBirdSpecial_Explosion', wx, wy);
          this._spawnFx('explosionBuff', wx, wy);
        }
        this._explodeAt(wx, wy, defn, b);
      } else if (sp === 'CLUSTER_BOMB') {
        const speed = Math.max(Math.hypot(vel.x, vel.y), 4);
        const ang = Math.atan2(vel.y, vel.x);
        this._birdSfx(b, 'special', 0.5);
        this._spawnFx('birdSpecial_blue_activation', wx, wy);
        for (const da of [-0.22, 0.22]) {
          const nb = Object.assign({}, b, {
            body: null, used: true, specialty: '', radius: b.radius * 0.8,
            name: b.name + '_split', extra: { dm: b.extra.dm, sn: null, sounds: b.extra.sounds || {} }
          });
          const body = Bodies.circle(wx, wy, nb.radius, {
            density: nb.density, friction: nb.friction, restitution: nb.restitution, frictionAir: 0
          });
          body.plugin = { ent: nb };
          nb.body = body; nb.alive = true; nb.frozen = false;
          Composite.add(this.engine.world, body);
          Body.setVelocity(body, { x: Math.cos(ang + da) * speed, y: Math.sin(ang + da) * speed });
          this.splitBirds.push(nb);
        }
      } else if (sp === 'BOOST') {
        const spd = Math.hypot(vel.x, vel.y);
        if (spd > 0.5) Body.setVelocity(b.body, { x: vel.x * 1.9, y: vel.y * 1.9 });
        this._birdSfx(b, 'special', 0.5);
      } else if (sp === 'LASER') {
        // 原版太空雷射鸟（actions_birds.lua useBirdSpecialty LASER）：
        // 点击后先原地蓄力 0.1s，随后朝点击位置高速冲刺（4 倍 boost 冲量），期间关闭行星重力 10s / 撞击后恢复。
        let tx, ty;
        if (this.mouse && (this.mouse.x > 0 || this.mouse.y > 0)) {
          const tp = this.s2w(this.mouse.x, this.mouse.y);
          tx = tp[0]; ty = tp[1];
        } else {
          tx = wx + (vel.x || 1) * 200; ty = wy + (vel.y || -0.4) * 200;
        }
        let dx = tx - wx, dy = ty - wy;
        let l = Math.hypot(dx, dy);
        if (l < 1e-3) { dx = vel.x || 1; dy = vel.y || -0.4; l = Math.hypot(dx, dy) || 1; }
        dx /= l; dy /= l;
        b.laserBoost = { x: dx, y: dy, timer: 0.1, posX: wx, posY: wy, speed: 3750 };
        b.laserField = { x: wx, y: wy, time: 0, scale: 1 };
        b.boostAim = { x: tx, y: ty };
        b.ignoreGravityTimer = 10;
        b._laserNoGravity = true;
        b._laserCollided = false;
        Body.setVelocity(b.body, { x: 0, y: 0 });
        Body.setAngularVelocity(b.body, 0);
        this._birdSfx(b, 'special', 0.55);
        this._spawnFx('birdSpecial_laser_activation', wx, wy);
      } else if (sp === 'GRAVITY_FIELD') {
        this.tempWells.push({ x: wx, y: wy, r: 10 * PTW, t: 4.0 });
        this._spawnFx('gravityBuff', wx, wy);
      } else if (sp === 'GLOBE') {
        // inflated orange bird bursts (official GlobeBird2: radius 29, force 32000, no damage)
        const g2 = D.defs.GlobeBird2 || { explosionRadius: 29, explosionForce: 32000, explosionDamage: 0, explosionDamageRadius: 1 };
        this._birdSfx(b, 'special', 0.55);
        Sound.sfx('orange_deflate', 0.4);
        this._spawnFx('explosionBuff', wx, wy);
        this._explodeAt(wx, wy, g2, b);
      } else if (sp === 'SOUND') {
        // Red / big brother: sonic shockwave (soundRadius, soundForce from official config)
        const R = num(defn.soundRadius, 10) * PTW;
        const F = num(defn.soundForce, 150);
        this.rings.push({ x: wx, y: wy, maxR: R, t: 0, life: 0.42 });
        this._birdSfx(b, 'special', 0.5);
        this._spawnFx(b.defName === 'RedBigBird' ? 'birdSpecial_green_activation' : 'birdSpecial_red_activation', wx, wy, { scale: Math.max(1, R / 200) });
        const bodies = this.engine.world.bodies.slice();
        for (const body of bodies) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || ent === b || !ent.alive) continue;
          if (ent.isStatic && !(ent.kind === 'static' && ent.destructible)) continue;
          if (ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'bubble' && !(ent.kind === 'static' && ent.destructible)) continue;
          const dx = body.position.x - wx, dy = body.position.y - wy;
          const d = Math.hypot(dx, dy);
          if (d > R) continue;
          const fall = 1 - d / R;
          if (!ent.isStatic && d > 1e-3) {
            this._wakeConnected(ent);
            const push = clamp(F * 0.06, 2, 12) * fall;
            Body.setVelocity(body, { x: body.velocity.x + (dx / d) * push, y: body.velocity.y + (dy / d) * push });
          }
          this._damage(ent, F * 0.22 * fall, b);
        }
      } else if (sp === 'GALE') {
        // 青鸟·风刃：沿飞行方向斩出宽阔风刃，推切直线上的目标
        let dx = vel.x, dy = vel.y; const l = Math.hypot(dx, dy);
        if (l < 0.5) { dx = 1; dy = -0.4; } else { dx /= l; dy /= l; }
        const maxDist = 22 * PTW, halfW = 52;
        const ex = wx + dx * maxDist, ey = wy + dy * maxDist;
        this._skillFx = this._skillFx || [];
        this._skillFx.push({ kind: 'gale', x1: wx, y1: wy, x2: ex, y2: ey, w: 62, born: performance.now(), life: 0.42 });
        for (const body of this.engine.world.bodies.slice()) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || ent === b || !ent.alive) continue;
          if (!(ent.kind === 'block' || ent.kind === 'pig' || ent.kind === 'bubble' || (ent.kind === 'static' && ent.destructible))) continue;
          if (ent.isStatic && !(ent.kind === 'static' && ent.destructible)) continue;
          const bx2 = body.position.x - wx, by2 = body.position.y - wy;
          const proj = bx2 * dx + by2 * dy;
          if (proj < -20 || proj > maxDist) continue;
          const perp = Math.abs(bx2 * (-dy) + by2 * dx);
          const rr2 = Math.max(ent.radius || 0, 16) + halfW;
          if (perp > rr2) continue;
          if (!ent.isStatic) { this._wakeConnected(ent); Body.setVelocity(body, { x: body.velocity.x + dx * 5.5, y: body.velocity.y + dy * 5.5 - 1.2 }); }
          this._damage(ent, 95, b);
        }
        this._spawnFx('birdSpecial_green_activation', wx, wy);
      } else if (sp === 'CHAIN') {
        // 紫鸟·连锁闪电：自动跳劈附近最多 4 个目标
        const R = 22 * PTW, targets = [];
        for (const body of this.engine.world.bodies.slice()) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || ent === b || !ent.alive) continue;
          if (!(ent.kind === 'pig' || ent.kind === 'block' || ent.kind === 'bubble' || (ent.kind === 'static' && ent.destructible))) continue;
          if (ent.isStatic && !(ent.kind === 'static' && ent.destructible)) continue;
          const d = Math.hypot(body.position.x - wx, body.position.y - wy);
          if (d <= R) targets.push({ ent: ent, body: body, d: d });
        }
        targets.sort((a2, b2) => a2.d - b2.d);
        const pick = targets.slice(0, 4);
        let px = wx, py = wy;
        this._skillFx = this._skillFx || [];
        for (const tg of pick) {
          if (!tg.ent.isStatic) this._wakeConnected(tg.ent);
          this._skillFx.push({ kind: 'bolt', x1: px, y1: py, x2: tg.body.position.x, y2: tg.body.position.y, born: performance.now(), life: 0.36 });
          this._damage(tg.ent, 125, b);
          px = tg.body.position.x; py = tg.body.position.y;
        }
        this._spawnFx('birdSpecial_blue_activation', wx, wy);
      } else if (sp === 'QUAKE') {
        // 金鸟·黄金震击：大范围掀飞并震裂
        const R = 11 * PTW;
        this.rings = this.rings || [];
        this.rings.push({ x: wx, y: wy, maxR: R, t: 0, life: 0.5 });
        this.rings.push({ x: wx, y: wy, maxR: R * 0.62, t: 0, life: 0.4 });
        for (const body of this.engine.world.bodies.slice()) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || ent === b || !ent.alive) continue;
          if (!(ent.kind === 'pig' || ent.kind === 'block' || ent.kind === 'bubble' || (ent.kind === 'static' && ent.destructible))) continue;
          if (ent.isStatic && !(ent.kind === 'static' && ent.destructible)) continue;
          const dx = body.position.x - wx, dy = body.position.y - wy;
          const d = Math.hypot(dx, dy);
          if (d > R) continue;
          const f = 1 - d / R;
          if (!ent.isStatic) {
            this._wakeConnected(ent);
            Body.setVelocity(body, { x: body.velocity.x + (dx / Math.max(1, d)) * 2.2, y: body.velocity.y + (dy / Math.max(1, d)) * 2.2 - 5.2 * f - 1.0 });
          }
          this._damage(ent, 70 + 80 * f, b);
        }
        this._spawnFx('birdSpecial_red_activation', wx, wy);
      } else if (sp === 'HOMING') {
        // 银鸟·追踪羽箭：锁定最近 3 个目标
        const targets = [];
        for (const body of this.engine.world.bodies.slice()) {
          const ent = body.plugin && body.plugin.ent;
          if (!ent || ent === b || !ent.alive) continue;
          if (!(ent.kind === 'pig' || ent.kind === 'block' || ent.kind === 'bubble' || (ent.kind === 'static' && ent.destructible))) continue;
          if (ent.isStatic && !(ent.kind === 'static' && ent.destructible)) continue;
          const d = Math.hypot(body.position.x - wx, body.position.y - wy);
          targets.push({ ent: ent, body: body, d: d });
        }
        targets.sort((a2, b2) => a2.d - b2.d);
        const pick = targets.slice(0, 3);
        this._skillFx = this._skillFx || [];
        for (const tg of pick) {
          if (!tg.ent.isStatic) this._wakeConnected(tg.ent);
          this._skillFx.push({ kind: 'feather', x1: wx, y1: wy, x2: tg.body.position.x, y2: tg.body.position.y, born: performance.now(), life: 0.42 });
          this._damage(tg.ent, 110, b);
        }
        this._spawnFx('birdSpecial_blue_activation', wx, wy);
      } else if (sp === 'TELEPORT') {
        const [mx, my] = this.s2w(this.mouse.x, this.mouse.y);
        Body.setPosition(b.body, { x: mx, y: my });
      }
    }

    /* ------------------------------------------------------------- update */
    update(dt) {
      if (this.tutorial) { this._updateTutorial(dt); return; }
      this.time += dt;
      // official timeSinceCollision for controllable birds (Lua param 31 = t*2)
      for (const b of this.birds) {
        if (!b || b._collTime == null) continue;
        b._collTime += dt;
        // Official birds.lua: birdDragTimer (3s) after collision, then defaultPhysicsDrag 0.15
        if (b._collTime >= BIRD_DRAG_TIMER && !b._dragSet && b.body && b.alive) {
          b.body.setDamping(DEFAULT_PHYSICS_DRAG); b._dragSet = true;
        }
      }
      // official bird-to-slingshot fly-in: 1s arc (sin(0.75*pi*t) * height, height=(slingY-y)*1.33)
      // with a full 2*pi spin, physics body inactive until arrival.
      if (this.state === 'enter' && this.birdEnter) {
        const e = this.birdEnter;
        e.t += dt;
        if (e.t >= e.dur) {
          this.birdEnter = null;
          if (this.activeBird) { this.activeBird.rot = 0; }
          this.dragVec = { x: 0, y: 0 };
          this.dragging = false;
          this.birdSettle = 0;
          this.state = 'aim';
        }
      }
      if (this._slingSnap > 0) this._slingSnap = Math.max(0, this._slingSnap - dt);
      // score counter easing + pulse when points are added
      if (this.score !== this._lastScore) {
        if (this.score > this._lastScore) this.scorePulse = 1;
        this._lastScore = this.score;
      }
      if (this.scorePulse > 0) this.scorePulse = Math.max(0, this.scorePulse - dt * 3.2);
      if (this.scoreShown === undefined) this.scoreShown = this.score;
      if (Math.abs(this.score - this.scoreShown) > 0.5) this.scoreShown += (this.score - this.scoreShown) * Math.min(1, dt * 12);
      else this.scoreShown = this.score;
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
        this._applyWells([{ shape: 'circle', x: w.x, y: w.y, r: w.r, fmin: 4, fmax: 32, mm: 1, custom: true }]);
      }
      // 原版雷射鸟：0.1s 蓄力（原地小幅抖动）后朝点击点冲刺；期间忽略重力，撞到物体或 10s 后恢复
      for (const lbBird of this.birds) {
        if (!lbBird || !lbBird.alive || !lbBird.body) continue;
        if (lbBird.ignoreGravityTimer !== undefined && lbBird.ignoreGravityTimer > 0) {
          lbBird.ignoreGravityTimer -= dt;
          if (lbBird.ignoreGravityTimer <= 0 || lbBird._laserCollided) {
            lbBird.ignoreGravityTimer = -1;
            lbBird._laserNoGravity = false;
          }
        }
        if (lbBird.laserField) lbBird.laserField.time += dt;
        if (lbBird.laserBoost) {
          const lb = lbBird.laserBoost;
          if (lb.timer > 0) {
            lb.timer -= dt;
            const wob = Math.sin((lbBird.laserField ? lbBird.laserField.time : 0) * 50) * 2;
            lb.posX += wob; lb.posY += wob;
            Body.setPosition(lbBird.body, { x: lb.posX, y: lb.posY });
            Body.setVelocity(lbBird.body, { x: 0, y: 0 });
          } else {
            Body.setVelocity(lbBird.body, { x: lb.x * lb.speed / 60, y: lb.y * lb.speed / 60 });
            Body.setAngularVelocity(lbBird.body, 0);
            lbBird.laserBoost = null;
            if (lbBird.laserField) lbBird.laserField.scale = 1;
          }
        }
        if (lbBird.laserField && lbBird._laserCollided && lbBird.laserField.fade === undefined) lbBird.laserField.fade = 0.1;
        if (lbBird.laserField && lbBird.laserField.fade !== undefined) {
          lbBird.laserField.fade -= dt;
          if (lbBird.laserField.fade <= 0) lbBird.laserField = null;
        }
      }
      // 醉酒小鸟（喂食二锅头）：飞行时左右摇摆，弹道乱晃
      if (this.state === 'flying') {
        for (const db of this.birds) {
          if (!db || !db.body || !db.alive || !db.drunk || !db.shot) continue;
          const v = db.body.velocity;
          const vs = Math.hypot(v.x, v.y);
          if (vs * 60 < 40) continue;
          const seed = db._drunkSeed !== undefined ? db._drunkSeed : (db._drunkSeed = Math.random() * 6.28);
          const nx = v.x / (vs || 1), ny = v.y / (vs || 1);
          const wob = Math.sin(this.time * 8.5 + seed) * 190 + Math.sin(this.time * 15.3 + seed * 2) * 70;
          Body.setVelocity(db.body, { x: v.x + (-ny) * wob * dt / 60, y: v.y + nx * wob * dt / 60 });
        }
      }
      if (this.wells.length) this._applyWells(this.wells);
      this._updateGravityVisuals(dt);
      // snapshot pre-step velocities for impact damage calculation
      const bodies = this.engine.world.bodies.slice();
      for (const b of bodies) { b._pvx = b.velocity.x; b._pvy = b.velocity.y; }
      // flying bird turns smoothly to face its velocity vector (official flight animation)
      const flyB = this.activeBird;
      if (flyB && flyB.body && this.state === 'flying' && !flyB.inflated && flyB.alive) {
        const v = flyB.body.velocity;
        const sp = Math.hypot(v.x, v.y);
        if (sp > 1.0) {
          let diff = Math.atan2(v.y, v.x) - flyB.body.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          Body.setAngularVelocity(flyB.body, clamp(diff * 0.42, -0.28, 0.28));
        }
      }
      Engine.update(this.engine, 1000 / 60);
      this._updateJoints();
      this._updatePigEmotions(dt);
      this._updateSpaceFreeze(dt);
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
      // ice freeze timers
      for (const b of bodies) {
        const ent = b.plugin && b.plugin.ent;
        if (!ent || !ent.alive) continue;
        if (ent.frozenState > 0) {
          ent.frozenState = Math.max(0, ent.frozenState - dt);
        }
        if (ent._hitFlash > 0) ent._hitFlash = Math.max(0, ent._hitFlash - dt);
        if (ent._bounce) {
          ent._bounce.t += dt;
          if (ent._bounce.t >= 1) ent._bounce = null;
        }
      }
      // bomb bird fuse after first impact
      const ab = this.activeBird;
      if (ab && ab._fuse !== null && ab._fuse !== undefined && !ab.used && this.state === 'flying') {
        ab._fuse -= dt;
        if (ab._fuse <= 0) { ab._fuse = null; this._activateSpecial(); }
      }
      // delayed explosions (bomb bird auto-detonation, TNT and chain reactions)
      this._drainExplosions();

      // particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 260 * dt; p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      // official sprite effects (debris / smoke / shockwaves / bird trails)
      for (let i = this.fx.length - 1; i >= 0; i--) {
        const p = this.fx[i];
        p.t += dt;
        if (p.t >= p.life) { this.fx.splice(i, 1); continue; }
        p.wx += p.vx * dt; p.wy += p.vy * dt; p.vx += p.gx * dt; p.vy += p.gy * dt; p.rot += p.av * dt;
      }
      for (let i = this.scorePops.length - 1; i >= 0; i--) {
        const s = this.scorePops[i]; s.t += dt; s.y += 38 * dt;
        if (s.t >= s.life) this.scorePops.splice(i, 1);
      }
      // official recorded flight path (TRAIL_BIRD_1 dots every 80 world px, kept for the level)
      if (this.state === 'flying') {
        const rb = this.activeBird;
        if (rb && rb.body && rb.alive) {
          const rp = this.getPos(rb);
          this._recordTrajectory(0, rp.x, rp.y, false);
          // official enter/exit gravitation sensor trigger (actions_birds.lua f3):
          // entering a non-water gravity field bursts enterGravitationParticles (gravityBuff)
          // and plays enter_atmosphere; the flight trail switches to atmosphereTailParticles.
          let inWell = false;
          for (const w of this.wells) {
            if (w.shape === 'box') {
              const wa = w.ang || 0, ca = Math.cos(wa), sa = Math.sin(wa);
              const rx = rp.x - w.x, ry = rp.y - w.y;
              const lx = rx * ca + ry * sa, ly = -rx * sa + ry * ca;
              if (Math.abs(lx) <= w.w / 2 && Math.abs(ly) <= w.h / 2) { inWell = true; break; }
            } else {
              const dx = rp.x - w.x, dy = rp.y - w.y;
              if (dx * dx + dy * dy <= w.r * w.r) { inWell = true; break; }
            }
          }
          if (inWell && !rb._inWell) {
            rb._inWell = true;
            const defb = rb.defn || {};
            const gfx = defb.enterGravitationParticles || 'gravityBuff';
            if ((D.particles || {})[gfx]) this._spawnFx(gfx, rp.x, rp.y, { count: 10, scale: 1.0 });
            Sound.sfx('enter_atmosphere', 0.3);
          } else if (!inWell) {
            rb._inWell = false;
          }
          if (this.camAnim && this.camAnim.target) {
            const sp = Math.hypot(rb.body.velocity.x, rb.body.velocity.y) * 60;
            if (sp > 40) this.camAnim.resetTimer = 2.0; else this.camAnim.resetTimer -= dt;
            if (this.camAnim.resetTimer <= 0) { this.camAnim.target = null; this.camAnim.sliderTarget = 0; }
          }
        }
        if (this.splitBirds) {
          for (let si = 0; si < this.splitBirds.length && si < 2; si++) {
            const sb = this.splitBirds[si];
            if (sb && sb.body && sb.alive && !sb.used) { }
            if (sb && sb.body && sb.alive) {
              const sp = this.getPos(sb);
              this._recordTrajectory(si + 1, sp.x, sp.y, false);
            }
          }
        }
      }
      // bird flight trail (official *BirdTrail particle configs)
      const tb = this.activeBird;
      if (tb && tb.body && this.state === 'flying') {
        this.trailT -= dt;
        const spd = Math.hypot(tb.body.velocity.x, tb.body.velocity.y) * 60;
        if (this.trailT <= 0 && spd > 120) {
          this.trailT = 0.038;
          let tn = null;
          const tdef = tb.defn || {};
          if (tb._inWell && tdef.atmosphereTailParticles && (D.particles || {})[tdef.atmosphereTailParticles]) {
            tn = tdef.atmosphereTailParticles;
          }
          if (!tn) tn = (tb.defName === 'GlobeBird' && tb.inflated) ? 'orangeBirdTrail' : this._trailName(tb);
          if (tn) {
            const tp = this.getPos(tb);
            const vx = tb.body.velocity.x * 60, vy = tb.body.velocity.y * 60;
            const nx = vx / (spd || 1), ny = vy / (spd || 1);
            this._spawnFx(tn, tp.x - nx * 12, tp.y - ny * 12, {
              count: 1, fade: true, scale: 0.58,
              vx: -nx * 16, vy: -ny * 16,
              dx: (Math.random() - 0.5) * 10, dy: (Math.random() - 0.5) * 10
            });
          }
        }
      }
      // explosion effects + screen shake
      for (let i = this.explosions.length - 1; i >= 0; i--) {
        const e = this.explosions[i];
        e.t += dt;
        if (e.t >= e.life) this.explosions.splice(i, 1);
      }
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 32);
      if (this.beam) { this.beam.t -= dt; if (this.beam.t <= 0) this.beam = null; }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i]; r.t += dt;
        if (r.t >= r.life) this.rings.splice(i, 1);
      }

      // 太空版 boss1 脚本（原版 actions_boss1.lua）：移动 / 发射气泡 / 受击 4 命 / UFO 逃跑结算
      this._updateBoss1(dt);
      // official camera (camera.lua doItAllCamera): speed-driven bird/castle blend + spring follow
      this._updateCamera(dt);
      this._checkState(dt);
    }

    /* Official camera (camera.lua): the camera target blends between birdCameraData (slider 0) and
       castleCameraData (slider 1). While a bird is flying the slider grows with its speed and the
       view keeps the bird inside a 350px world margin, spring-following with constant 3.5; without
       a target it springs back toward the camera data (constant 2.0). */
    _updateCamera(dt) {
      const A = this.camAnim;
      if (!A) return;
      const bc = this.cam; // baseX/baseY/baseZoom = bird camera, castleX/Y/flightZoom = castle camera
      const target = A.target;
      // Official currentZoomedScale: clamped between minWorldScale (fit level) and bird camera zoom.
      const userZ = clamp(this.currentZoomedScale || bc.baseZoom, bc.minWorldScale, bc.baseZoom);
      const birdS = Math.min(userZ, bc.baseZoom);
      const castleS = Math.min(userZ, bc.flightZoom);
      let k = dt * (target ? 3.5 : 2.0);
      if (!target) {
        if (A.sweepDelay > 0) {
          A.sweepDelay -= dt;
          if (A.sweepDelay <= 0) A.sliderTarget = 0;
        }
        const ease = 1 - Math.pow(0.7, dt * 60); // 0.3 per frame @60fps
        A.slider += (A.sliderTarget - A.slider) * ease;
        if (A.slider < 0) A.slider = 0; else if (A.slider > 1) A.slider = 1;
      } else if (target.body) {
        const dxAbs = Math.max(1, Math.abs(bc.castleX - bc.baseX));
        const dyAbs = Math.max(1, Math.abs(bc.castleY - bc.baseY));
        const vx = target.body.velocity.x * 60, vy = target.body.velocity.y * 60;
        if (vx > 0) A.slider += Math.abs(vx) * dt * 10 / dxAbs;
        else if (dxAbs < dyAbs) A.slider += Math.abs(vy) * dt * 10 / dyAbs;
        if (A.slider > 1) A.slider = 1;
      }
      const tScale = target ? (birdS + (castleS - birdS) * A.slider) : birdS;
      const tX = bc.baseX + (bc.castleX - bc.baseX) * A.slider;
      const tY = bc.baseY + (bc.castleY - bc.baseY) * A.slider;
      A.scale -= (A.scale - tScale) * k;
      A.x -= (A.x - tX) * k;
      A.y -= (A.y - tY) * k;
      let fx = A.x, fy = A.y;
      const fz = Math.max(bc.minWorldScale, Math.min(bc.baseZoom, Math.max(0.03, A.scale)));
      const lim = bc.limits;
      // g_allowFreeZoom limits: view box always kept inside the level limits (centered if larger)
      const clampView = (px, py, zoom) => {
        if (!lim) return [px, py];
        const hw = W / 2 / zoom, hh = H / 2 / zoom;
        if (hw * 2 >= (lim.right - lim.left)) px = (lim.left + lim.right) / 2;
        else px = clamp(px, lim.left + hw, lim.right - hw);
        if (hh * 2 >= (lim.bottom - lim.top)) py = (lim.top + lim.bottom) / 2;
        else py = clamp(py, lim.top + hh, lim.bottom - hh);
        return [px, py];
      };
      if (target && target.body) {
        const bp = target.body.position;
        const hw = (W * 0.5) / fz, hh = (H * 0.5) / fz;
        const margin = 350;
        let ml = Math.min(fx - hw, bp.x - margin), mt = Math.min(fy - hh, bp.y - margin);
        let mr = Math.max(fx + hw, bp.x + margin), mb = Math.max(fy + hh, bp.y + margin);
        if (lim) {
          ml = Math.max(lim.left, ml); mr = Math.min(lim.right, mr);
          mt = Math.max(lim.top, mt); mb = Math.min(lim.bottom, mb);
          if (mr < ml) { const c = (lim.left + lim.right) / 2; ml = mr = c; }
          if (mb < mt) { const c = (lim.top + lim.bottom) / 2; mt = mb = c; }
        }
        const nx = (ml + mr) / 2, ny = (mt + mb) / 2;
        fx -= (fx - nx) * k; fy -= (fy - ny) * k;
      }
      A.scale2 -= (A.scale2 - A.scale) * k;
      const finalZoom = clamp(Math.max(0.03, A.scale2), bc.minWorldScale, bc.baseZoom);
      // user drag / WASD pan is clamped by the same level limits (cannot leave the level box)
      const hwF = W / 2 / finalZoom, hhF = H / 2 / finalZoom;
      if (lim) {
        if (hwF * 2 >= (lim.right - lim.left)) this.panX = 0;
        else this.panX = clamp(this.panX, lim.left + hwF - fx, lim.right - hwF - fx);
        if (hhF * 2 >= (lim.bottom - lim.top)) this.panY = 0;
        else this.panY = clamp(this.panY, lim.top + hhF - fy, lim.bottom - hhF - fy);
      }
      const cp = clampView(fx + this.panX, fy + this.panY, finalZoom);
      this.cam.x = cp[0];
      this.cam.y = cp[1];
      this.cam.zoom = finalZoom;
    }

    /* Official Lua checkJointLimits: motorised joints flagged backAndForth bounce between
       their lower / upper limit by flipping motor direction at the ends. */
    _updateJoints() {
      if (!this.jointList || !this.jointList.length) return;
      for (const j of this.jointList) {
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
    }

    /* ============================================================
       太空版 boss1（Pig Bang 第一大关最终战）脚本
       逆向自原版 data/scripts/actions_boss1.lua + blocks_bosses.lua：
       - 猪王坦克由两个带马达的轮子驱动，在星球表面左右往返（5.5~12s 或碰到边界传感器换向）
       - 坦克交替用左右两侧的炮台发射“炮弹气泡”（小行星 / 胡萝卜 / 萝卜），气泡追踪 4 个靶点并互相排斥
       - 气泡可点击戳破或撞破，掉落内部物体；小行星/蔬菜撞到坦克或轮子会扣猪王 1 条命（共 4 条命）
       - 爆炸冲击波也会扣命；4 条命耗尽后坦克爆炸，猪王乘 UFO 升起 → 飞向弹弓 → 大笑 → 逃向天空 → 过关
       ============================================================ */
    _tagBossEnt(ent, name, dname, defn) {
      if (!ent || !dname) return;
      if (!this._bossParts) this._bossParts = { wheels: [], cannons: [], springs: [] };
      const P = this._bossParts;
      if (dname === 'BOSS_1_TANK_BODY') { ent.bossRole = 'tank'; P.tank = ent; }
      else if (dname === 'BOSS_1_WHEEL') { ent.bossRole = 'wheel'; P.wheels.push(ent); }
      else if (dname === 'BOSS_1_SPRING') { ent.bossRole = 'spring'; P.springs.push(ent); this._setNoCollide(ent); }
      else if (dname === 'BOSS_1_BUBBLE') { ent.bossRole = 'bubble'; P.bubble = ent; }
      else if (dname === 'BOSS_1_BUBBLE_2') { ent.bossRole = 'shipDup'; P.shipDup = ent; ent.hidden = true; this._setNoCollide(ent); }
      else if (dname.indexOf('BLOCK_BOSS_CANNON_') === 0) { ent.bossRole = 'cannon'; P.cannons.push(ent); this._setNoCollide(ent); }
      else if (dname === 'PIG_KING') { ent.bossRole = 'pig'; P.pig = ent; }
      if (ent.bossRole) ent.bossInvulnerable = true;
    }
    _setNoCollide(ent) {
      ent.noCollide = true;
      const b = ent && ent.body;
      if (b && b._fix) {
        try { if (b._fix.setFilterMaskBits) b._fix.setFilterMaskBits(0); } catch (e) {}
      }
    }
    _setupBoss1() {
      const P = this._bossParts;
      if (!P || !P.tank || !P.pig) return;
      const markers = this.markers || {};
      const B = this.boss1 = {
        parts: P, tank: P.tank, pig: P.pig, bubble: P.bubble || null, shipDup: P.shipDup || null,
        wheels: P.wheels || [], cannons: P.cannons || [], springs: P.springs || [],
        joints: [], markers: markers, limitSensors: this._bossLimitSensors || [],
        lives: 4, maxLives: 4, tankDestroyed: false, ending: false, finished: false,
        minSpeed: 1, maxSpeed: 2, minDecision: 5.5, maxDecision: 12,
        direction: -1, speed: 1.5, decisionT: 4, ignoreDirT: 0,
        cannonSide: 'left', maxBubbles: 8, livingBubbles: [], bubbleSeq: 0,
        shootT: 0.5, pendingShots: [], lastExplDmgT: -9, tauntT: -9, tauntSfxT: -9, laughSfxT: -9,
        phase: null, phaseT: 0, shipOffset: { x: 0, y: 0 }, shipScale: 2, endTurnPending: false,
        cannonSprites: [], cannonReadySprites: []
      };
      // 轮子马达关节（BOSS_1_WHEEL_1/2 ↔ BOSS_1_SPRING_3/1）
      for (const j of (this.jointList || [])) {
        if (j.kind === 'revolute' && j.meta && j.meta.motor) B.joints.push(j);
      }
      // 原版 BOSS_1_BUBBLE_2 初始在场景外、无碰撞、不可见
      if (B.shipDup) {
        B.shipDup.hidden = true; B.shipDup.noDamage = true; B.shipDup.bossInvulnerable = true;
        B.shipDup.sprite = 'PIG_KING_BEATEN_UFO_1';
      }
      // 原版 boss1Created：猪王 emotionsDisabled=true、defence=1000（不可被普通伤害击杀，只能随坦克爆炸消失）
      B.pig.bossInvulnerable = true; B.pig.hp = 1e9; B.pig.maxHp = 1e9; B.pig.defence = 1e9;
      if (B.pig.emo) B.pig.emo.disabled = true;
      // 炮台原始 / 开火 / 受损贴图（原版 BLOCK_BOSS_CANNON_* 的 spriteFiring / damagedSprite）
      const cannonDmg = ['BOSS_CANNON_1_DAMAGE', 'BOSS_CANNON_2_DAMAGE', 'BOSS_CANNON_3_DAMAGE', 'BOSS_CANNON_4_DAMAGE'];
      const cannonReady = ['BOSS_CANNON_1_READY', 'BOSS_CANNON_2_READY', 'BOSS_CANNON_3_READY', 'BOSS_CANNON_4_READY'];
      const cannonReadyDmg = ['BOSS_CANNON_1_READY_DAMAGE', 'BOSS_CANNON_2_READY_DAMAGE', 'BOSS_CANNON_3_READY_DAMAGE', 'BOSS_CANNON_4_READY_DAMAGE'];
      for (let i = 0; i < 4; i++) {
        B.cannonSprites[i] = Bank.has(cannonDmg[i]) ? cannonDmg[i] : ('BOSS_CANNON_' + (i + 1));
        B.cannonReadySprites[i] = Bank.has(cannonReady[i]) ? cannonReady[i] : ('BOSS_CANNON_' + (i + 1) + '_READY');
      }
      B.cannonDmgSprites = cannonDmg;
      B.cannonReadyDmgSprites = cannonReadyDmg;
      // 初始方向/速度：原版 boss1Logic 立刻在 0 秒后执行一次，方向取反并设为 1~2
      B.speed = B.minSpeed + Math.random() * (B.maxSpeed - B.minSpeed);
      B.direction = -1;
      B.decisionT = B.minDecision + Math.random() * (B.maxDecision - B.minDecision);
      this._bossSetMotor(B.speed * B.direction);
      // 唤醒整个坦克装配
      for (const e of [B.tank, B.pig, B.bubble, B.shipDup].concat(B.wheels, B.cannons, B.springs)) {
        if (e && e.body && !e.isStatic) { try { e.body.wake(); } catch (err) {} }
      }
      try { Sound.sfx('bossbuggy01', 0.45); } catch (e) {}
    }
    _bossSetMotor(spd) {
      const B = this.boss1;
      if (!B) return;
      for (const j of B.joints) {
        try {
          if (j.setMotorEnabled) j.setMotorEnabled(true);
          if (j.setMotorSpeed) j.setMotorSpeed(-spd);
        } catch (e) {}
      }
    }
    _bossPickBubbleTarget(bb) {
      const B = this.boss1;
      if (!B) return;
      const keys = ['BOSS_1_DUMMY_OBJECT_1_1', 'BOSS_1_DUMMY_OBJECT_1_2', 'BOSS_1_DUMMY_OBJECT_1_3', 'BOSS_1_DUMMY_OBJECT_1_4'];
      const m = B.markers[keys[Math.floor(Math.random() * keys.length)]];
      if (m) bb._bossTarget = { x: m.x, y: m.y };
    }
    _bossShootObject() {
      const B = this.boss1;
      if (!B || B.tankDestroyed || B.lives <= 0) return;
      const M = B.markers;
      const tkeys = ['BOSS_1_DUMMY_OBJECT_1_1', 'BOSS_1_DUMMY_OBJECT_1_2', 'BOSS_1_DUMMY_OBJECT_1_3', 'BOSS_1_DUMMY_OBJECT_1_4'];
      const tgt = M[tkeys[Math.floor(Math.random() * tkeys.length)]];
      if (!tgt || !B.pig || !B.pig.alive) return;
      let idx;
      if (B.cannonSide === 'left') {
        idx = 1 + Math.floor(Math.random() * 2); // 左侧 1 或 2 号炮台
        B.cannonSide = 'right';
      } else {
        idx = 3 + Math.floor(Math.random() * 2); // 右侧 3 或 4 号炮台
        B.cannonSide = 'left';
      }
      const sp = M['BOSS_1_DUMMY_OBJECT_1_' + (4 + idx)]; // 炮口生成点 5..8
      if (sp && B.livingBubbles.length < B.maxBubbles) {
        const ci = idx - 1;
        const cannon = B.cannons[ci];
        if (cannon) {
          const spr = (B.lives === 2) ? B.cannonReadyDmgSprites[ci] : B.cannonReadySprites[ci];
          if (Bank.has(spr)) cannon.sprite = spr;
        }
        B.pendingShots.push({ idx: idx, t: 0.5, x: sp.x, y: sp.y });
        B.shootT = 1 + Math.random() * 1.5;
      } else {
        B.shootT = 4.5;
      }
    }
    _bossSpawnBubble(x, y) {
      const B = this.boss1;
      if (!B) return null;
      let veg = 0, ast = 0;
      for (const bb of B.livingBubbles) {
        if (bb && bb.alive) { if (bb.defName === 'BOSS_1_CANNON_ASTEROID_BUBBLE') ast++; else veg++; }
      }
      // 原版 createBubble：蔬菜气泡比小行星多到阈值后改出小行星
      const pool = ((veg - ast) < (B.maxBubbles / 2 + 0.5))
        ? ['BOSS_1_CANNON_ASTEROID_BUBBLE', 'BOSS_1_CANNON_ASTEROID_BUBBLE']
        : ['BOSS_1_CANNON_TURNIP_BUBBLE', 'BOSS_1_CANNON_CARROT_BUBBLE'];
      const dname = pool[Math.floor(Math.random() * pool.length)];
      const defn = D.defs[dname];
      if (!defn) return null;
      const name = 'CANNON_BUBBLE_' + (B.bubbleSeq++);
      const ent = this._addBlock(name, { d: dname, x: x / PTW, y: y / PTW, a: 0 }, defn, x, y, 0);
      if (!ent) return null;
      ent.bossProjectile = true;
      ent._bossBubble = true;
      ent.tnt = false; ent.exploded = true; // 戳破只掉落内容物，不产生默认 150 伤害爆炸
      ent.bossInvulnerable = false;
      ent.score = 500;
      if (ent.body) { Body.setAngle(ent.body, 0); Body.setVelocity(ent.body, { x: 0, y: 0 }); }
      B.livingBubbles.push(ent);
      return ent;
    }
    _bossTaunt() {
      const B = this.boss1;
      if (!B) return;
      if (this.time - (B.tauntT || -9) < 1.1) return;
      B.tauntT = this.time;
      try { Sound.sfx(Math.random() < 0.5 ? 'kingpiglaugh' : ('piglaugh0' + (1 + Math.floor(Math.random() * 5))), 0.35); } catch (e) {}
    }
    _bossCollide(part, other) {
      const B = this.boss1;
      if (!B || B.tankDestroyed || !other || !other.alive) return;
      if (part.bossRole === 'shipDup') return;
      const isBird = other.kind === 'bird';
      const isAsteroid = other.kind === 'block' && (
        other.material === 'stoneAsteroid' || other.material === 'iceAsteroid' ||
        other.defName === 'BLOCK_ASTEROID_ROCK_1' || other.defName === 'BLOCK_ASTEROID_ROCK_2' ||
        other.defName === 'BLOCK_TURNIP_1' || other.defName === 'BLOCK_CARROT_1'
      );
      if (isAsteroid) {
        if ((part.bossRole === 'wheel' || part.bossRole === 'tank' || part.bossRole === 'bubble') && !other._bossAsteroidHit) {
          other._bossAsteroidHit = true;
          this._bossGotDamage(part);
          if (other.alive) this._destroy(other);
        }
        return;
      }
      if (isBird) {
        if (part.bossRole === 'wheel') {
          // 原版 BossWheelCollision：轮子碾到小鸟会直接 removeBird
          if (!other._bossPopped && this.state === 'flying') {
            other._bossPopped = true;
            other.alive = false;
            if (other.body) { try { Composite.remove(this.engine.world, other.body); } catch (e) {} other.body = null; }
            this._bossTaunt();
            if (other === this.activeBird) B.endTurnPending = true;
          }
        } else if (!other._bossTauntT || this.time - other._bossTauntT > 1.2) {
          other._bossTauntT = this.time;
          this._bossTaunt();
        }
      }
    }
    _bossGotDamage(part) {
      const B = this.boss1;
      if (!B || B.tankDestroyed || B.lives <= 0) return;
      B.lives -= 1;
      B.maxBubbles += 2;
      B.maxSpeed += 10; B.minSpeed += 5;
      const p = (part && part.body) ? { x: part.body.position.x, y: part.body.position.y } : this.getPos(B.tank);
      this._spawnFx('tankDamageBuff', p.x, p.y, { count: 12, scale: 1.2 });
      this._spawnFx('tankExplosionBuff', p.x, p.y, { count: 10, scale: 1.0 });
      this._spawnParticles(p.x, p.y, [255, 170, 60], 12);
      this.shake = Math.max(this.shake || 0, 8);
      try { Sound.sfx('bossbuggydamage01', 0.6); } catch (e) {}
      if (B.lives <= 0) {
        try { Sound.sfx('bossbuggydestroy', 0.7); } catch (e) {}
        this._bossDestroyTank(p.x, p.y);
        return;
      }
      // 受损贴图（随剩余命数递进）
      const stage = clamp(B.maxLives - B.lives, 1, 3);
      const ts = 'BOSS_1_DAMAGE_' + stage;
      if (Bank.has(ts)) B.tank.sprite = ts;
      const bs = 'BOSS_1_BUBBLE_DAMAGE_' + stage;
      if (B.bubble && Bank.has(bs)) B.bubble.sprite = bs;
      if (B.lives === 2) {
        for (let i = 0; i < B.cannons.length && i < 4; i++) {
          const dmg = B.cannonDmgSprites[i];
          if (Bank.has(dmg)) B.cannons[i].sprite = dmg;
          B.cannonReadySprites[i] = Bank.has(B.cannonReadyDmgSprites[i]) ? B.cannonReadyDmgSprites[i] : B.cannonReadySprites[i];
        }
      }
    }
    _bossDestroyTank(x, y) {
      const B = this.boss1;
      if (!B || B.tankDestroyed) return;
      B.tankDestroyed = true;
      B.ending = true;
      B.phase = 'rise';
      B.phaseT = 0;
      B.endTurnPending = false;
      const shipPos = (B.bubble && B.bubble.body) ? { x: B.bubble.body.position.x, y: B.bubble.body.position.y } : { x, y };
      const pigPos = (B.pig && B.pig.body) ? { x: B.pig.body.position.x, y: B.pig.body.position.y } : shipPos;
      B.shipOffset = { x: pigPos.x - shipPos.x, y: pigPos.y - shipPos.y };
      this.shake = Math.max(this.shake || 0, 14);
      for (const off of [[0, 0], [-90, 40], [90, -30], [40, 70]]) {
        this._spawnFx('tankExplosionBuff', x + off[0], y + off[1], { count: 14, scale: 1.4 });
        this._spawnFx('tankDamageBuff', x + off[0], y + off[1], { count: 12, scale: 1.2 });
        this._spawnExplosion(x + off[0], y + off[1], 120);
      }
      // 清掉坦克本体 / 气泡护盾 / 炮台 / 弹簧 / 所有炮弹气泡
      for (const e of [B.tank, B.bubble].concat(B.cannons, B.springs, B.livingBubbles.slice())) {
        if (e && e.alive) this._removeEnt(e);
      }
      B.livingBubbles = [];
      B.pendingShots = [];
      // 猪王随坦克一起消失（原版 destroyObject(boss1PigName, true)）
      if (B.pig && B.pig.alive) {
        B.pig.bossInvulnerable = false;
        this._destroy(B.pig);
      }
      this.pigsLeft = Math.max(1, this.pigsLeft); // 逃跑演出期间不让关卡立刻结算
      // 激活 UFO 复制体
      if (B.shipDup && B.shipDup.body) {
        B.shipDup.hidden = false;
        B.shipDup.alive = true;
        B.shipDup.scale = num((D.defs && D.defs.BOSS_1_BUBBLE_2 && D.defs.BOSS_1_BUBBLE_2.scale), 2) || 2;
        B.shipScale = B.shipDup.scale;
        if (Bank.has('PIG_KING_BEATEN_UFO_1')) B.shipDup.sprite = 'PIG_KING_BEATEN_UFO_1';
        Body.setPosition(B.shipDup.body, { x: shipPos.x, y: shipPos.y });
        Body.setAngle(B.shipDup.body, 0);
        Body.setVelocity(B.shipDup.body, { x: 0, y: -5 * PTW / 60 });
        try { B.shipDup.body.wake(); } catch (e) {}
      }
      if (this.camAnim) {
        this.camAnim.target = B.shipDup;
        this.camAnim.sliderTarget = 1;
        this.camAnim.slider = 1;
      }
      try { Sound.sfx('ufoflying', 0.5); } catch (e) {}
    }
    _updateBoss1(dt) {
      const B = this.boss1;
      if (!B) return;
      if (B.endTurnPending) {
        B.endTurnPending = false;
        if (this.state === 'flying') this._endTurn(false);
      }
      if (B.tankDestroyed) {
        // 逃跑演出：rise(4s) → 飞向弹弓 → 大笑(2s) → 逃向天空(2s) → 过关
        const ship = B.shipDup;
        if (!B.finished && ship && ship.body) {
          const sp = ship.body.position;
          const M = B.markers;
          B.phaseT += dt;
          if (B.phase === 'rise') {
            Body.setVelocity(ship.body, { x: 0, y: -5 * PTW / 60 });
            Body.setAngle(ship.body, 0);
            if (B.phaseT >= 4) { B.phase = 'fly'; B.phaseT = 0; }
          } else if (B.phase === 'fly') {
            const tg = M['BOSS_1_DUMMY_OBJECT_1_9'] || { x: this.sling.x, y: this.sling.y };
            const dx = tg.x - sp.x, dy = tg.y - sp.y, d = Math.hypot(dx, dy);
            if (d > 10 * PTW) {
              Body.setVelocity(ship.body, { x: dx / d * 30 * PTW / 60, y: dy / d * 30 * PTW / 60 });
              Body.setAngle(ship.body, 0);
            } else {
              Body.setVelocity(ship.body, { x: 0, y: 0 });
              B.phase = 'laugh'; B.phaseT = 0;
            }
          } else if (B.phase === 'laugh') {
            Body.setVelocity(ship.body, { x: 0, y: 0 });
            if (this.time - (B.laughSfxT || -9) > 0.5) {
              B.laughSfxT = this.time;
              try { Sound.sfx(Math.random() < 0.5 ? 'kingpiglaugh' : 'kingpiglaugh02', 0.5); } catch (e) {}
            }
            if (B.phaseT >= 2) { B.phase = 'escape'; B.phaseT = 0; }
          } else if (B.phase === 'escape') {
            const tg = M['BOSS_1_DUMMY_OBJECT_1_10'] || { x: sp.x - 200, y: sp.y - 2000 };
            if (B.phaseT < 2) {
              const rem = Math.max(0.05, 2 - B.phaseT);
              Body.setVelocity(ship.body, { x: (tg.x - sp.x) / rem / 60, y: (tg.y - sp.y) / rem / 60 });
              const baseSc = num((ship.defn && ship.defn.scale), 2) || 2;
              ship.scale = baseSc + (B.phaseT / 2) * 1.2;
            } else {
              B.finished = true;
              B.ending = false;
              this._removeEnt(ship);
              this.pigsLeft = 0;
            }
          }
        } else if (!B.finished) {
          B.finished = true; B.ending = false; this.pigsLeft = 0;
        }
        return;
      }
      // ---- 正常战斗阶段
      if (B.ignoreDirT > 0) B.ignoreDirT -= dt;
      // 方向决策计时（原版 5.5~12s 随机换向，速度 1~2）
      B.decisionT -= dt;
      if (B.decisionT <= 0) {
        B.direction *= -1;
        B.speed = B.minSpeed + Math.random() * (B.maxSpeed - B.minSpeed);
        B.decisionT = B.minDecision + Math.random() * (B.maxDecision - B.minDecision);
        this._bossSetMotor(B.speed * B.direction);
      }
      // 边界传感器（BLOCK_SENSOR_BOSS_1_LIMIT）：坦克进入后立刻换向，4 秒内忽略再次触发
      if (B.tank && B.tank.body && B.limitSensors && B.limitSensors.length) {
        const tp = B.tank.body.position;
        for (const s of B.limitSensors) {
          if (Math.abs(tp.x - s.x) <= s.w / 2 && Math.abs(tp.y - s.y) <= s.h / 2) {
            if (B.ignoreDirT <= 0) {
              B.direction *= -1;
              B.speed = B.minSpeed + Math.random() * (B.maxSpeed - B.minSpeed);
              B.decisionT = B.minDecision + Math.random() * (B.maxDecision - B.minDecision);
              B.ignoreDirT = 4;
              this._bossSetMotor(B.speed * B.direction);
            }
            break;
          }
        }
      }
      // 发射炮弹气泡
      B.shootT -= dt;
      if (B.shootT <= 0) {
        if (B.lives > 0 && B.pig && B.pig.alive) this._bossShootObject();
        else B.shootT = 1.0;
      }
      // 炮台开火延迟 0.5s
      for (let i = B.pendingShots.length - 1; i >= 0; i--) {
        const ps = B.pendingShots[i];
        ps.t -= dt;
        if (ps.t <= 0) {
          const ci = ps.idx - 1;
          const cannon = B.cannons[ci];
          if (cannon) {
            const base = B.cannonSprites[ci];
            if (Bank.has(base)) cannon.sprite = base;
          }
          if (B.lives > 0) {
            this._bossSpawnBubble(ps.x, ps.y);
            try { Sound.sfx('bossbuggy01', 0.3); } catch (e) {}
          }
          B.pendingShots.splice(i, 1);
        }
      }
      // 炮弹气泡 AI（原版 bossBubbleAI + calculateBubbleEvasion）
      const alive = [];
      for (const bb of B.livingBubbles) {
        if (!bb || !bb.alive || !bb.body) continue;
        alive.push(bb);
        const bp = bb.body.position;
        if (!bb._bossTarget) this._bossPickBubbleTarget(bb);
        let tg = bb._bossTarget;
        if (!tg) { this._bossPickBubbleTarget(bb); tg = bb._bossTarget; }
        if (tg) {
          let dx = tg.x - bp.x, dy = tg.y - bp.y;
          let dist = Math.hypot(dx, dy);
          if (dist < 20 * PTW) {
            this._bossPickBubbleTarget(bb); tg = bb._bossTarget;
            dx = tg.x - bp.x; dy = tg.y - bp.y; dist = Math.hypot(dx, dy) || 1;
          }
          dx /= dist; dy /= dist;
          let ex = 0, ey = 0;
          const evR = 40 * PTW;
          const addEv = (ox, oy) => {
            const ddx = bp.x - ox, ddy = bp.y - oy;
            const d = Math.hypot(ddx, ddy);
            if (d < evR && d > 1e-3) {
              const str = (1 / (d / PTW + 0.1) - 1 / (40 + 0.1));
              ex += (ddx / d) * str; ey += (ddy / d) * str;
            }
          };
          for (const ob of alive) { if (ob !== bb && ob.body) addEv(ob.body.position.x, ob.body.position.y); }
          if (B.bubble && B.bubble.alive && B.bubble.body) addEv(B.bubble.body.position.x, B.bubble.body.position.y);
          let vx = 20 * dx + 500 * ex, vy = 20 * dy + 500 * ey; // physics units/s
          const sp = Math.hypot(vx, vy), maxSp = 90;
          if (sp > maxSp) { vx *= maxSp / sp; vy *= maxSp / sp; }
          Body.setVelocity(bb.body, { x: vx * PTW / 60, y: vy * PTW / 60 });
          Body.setAngle(bb.body, 0);
          Body.setAngularVelocity(bb.body, 0);
        }
      }
      B.livingBubbles = alive;
    }

    /* Gravity susceptibility factor, reversed from GameLua physics step 0x477800:
       - non-controllable objects (blocks/pigs/bubbles): factor 1
       - controllable birds before their first collision: factor = gravityForceMultiplier (level value / 4.0)
       - after collision: factor = max(1, gfm - 2.6 * timeSinceCollision) (Lua param 31 = timeSinceCollision*2,
         engine computes gfm - param31*1.3 and falls back to 1.0 once <= 1.0). */
    _gravFactor(ent) {
      if (!ent || ent.kind !== 'bird') return 1;
      if (ent._collTime == null) return this.gfm;
      const f = this.gfm - (ent._collTime * 2) * 1.3;
      return f > 1 ? f : 1;
    }

    /* Gravitation sensors, matching native engine function 0x477800:
       circle: F = maxF - (maxF - minF) * (dist / radius), direction to sensor centre.
       box: uniform field along the box local +Y axis (-sin(a), cos(a)); anchor is the centre
            shifted by +Y * height/2, magnitude F = maxF - (maxF - minF) * (dist(anchor)/height).
       Engine acceleration = force * massMultiplier(0.1) * targetFactor in physics units.
       Web world pixels = physics units * PTW(20), so accel(px/s^2) = force * 0.1 * factor * PTW. */
    _wellAccel(wells, px, py, ent) {
      let ax = 0, ay = 0;
      for (const w of wells) {
        if (w.shape === 'box') {
          const ang = w.ang || 0;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const rx = px - w.x, ry = py - w.y;
          const lx = rx * ca + ry * sa;
          const ly = -rx * sa + ry * ca;
          const hw = w.w / 2, hh = w.h / 2;
          if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
            const dirx = -sa, diry = ca;
            const anchorX = w.x + dirx * hh, anchorY = w.y + diry * hh;
            const dist = Math.hypot(px - anchorX, py - anchorY);
            const t = clamp(dist / Math.max(1, w.h), 0, 1);
            const force = w.fmax - (w.fmax - w.fmin) * t;
            const a = w.custom ? force * w.mm * this.gfm : force * 0.1 * this._gravFactor(ent) * PTW;
            ax += dirx * a;
            ay += diry * a;
          }
        } else {
          const dx = w.x - px, dy = w.y - py;
          const d2 = dx * dx + dy * dy;
          if (d2 > 1e-6 && d2 <= w.r * w.r) {
            const d = Math.sqrt(d2), t = d / w.r;
            const force = w.fmax - (w.fmax - w.fmin) * t;
            const a = w.custom ? force * w.mm * this.gfm : force * 0.1 * this._gravFactor(ent) * PTW;
            ax += dx / d * a;
            ay += dy / d * a;
          }
        }
      }
      return [ax, ay];
    }

    _applyWells(wells) {
      for (const body of this.engine.world.bodies) {
        if (body.isStatic) continue;
        const ent = body.plugin && body.plugin.ent;
        if (!ent || !ent.alive) continue;
        if (ent.kind !== 'bird' && ent.kind !== 'block' && ent.kind !== 'pig' && ent.kind !== 'bubble') continue;
        if (ent.defn && ent.defn.gravityFilterCategory === 'NONE') continue;
        if (ent._laserNoGravity || (ent.ignoreGravityTimer || 0) > 0) continue;
        if (ent._bossBubble) continue;
        const acc = this._wellAccel(wells, body.position.x, body.position.y, ent);
        if (acc[0] || acc[1]) {
          // planck force = mass * acceleration (acc is already px/s^2)
          body.applyForceFX(body.mass * acc[0], body.mass * acc[1], false);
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
      // boss1 逃跑演出期间不触发过关/失败判定，直到 UFO 飞走后再结算
      if (this.boss1 && this.boss1.ending && !this.boss1.finished) return;
      if ((this.state === 'aim' || this.state === 'flying') && this.pigsLeft <= 0) {
        this.state = 'won'; this.endTimer = 0; this.winBonusQueue = null; return;
      }
      if (this.state === 'won') {
        this.endTimer += dt;
        if (!this.winBonusQueue) this._initWinBonus();
        // Official level-complete sequence (gamelogic f154): every unused bird awards
        // birdsLeftScoreIncrement (10000) one by one, with its SCORE_10K_* popup.
        if (this.winBonusQueue.length && this.endTimer >= this.nextWinPopT) {
          const b = this.winBonusQueue.shift();
          const px = (b.extra && b.extra.ox !== undefined) ? b.extra.ox : this.sling.x;
          const py = (b.extra && b.extra.oy !== undefined) ? b.extra.oy : this.sling.y;
          const spr = (b.defn && b.defn.sprites && b.defn.sprites.score) || null;
          const val = num(b.defn && b.defn.birdLeftScore, 0) || 10000;
          this.winPops.push({ x: px, y: py - 26, t: 0, sprite: spr, score: val });
          Sound.sfx('bird_misc', 0.35);
          this.lastWinPopT = this.endTimer;
          this.nextWinPopT = this.endTimer + 0.5;
        }
        for (const p of this.winPops) p.t += dt;
        this.winPops = this.winPops.filter(p => p.t < 1.05);
        const waitDone = Math.max(1.5, this.lastWinPopT + 0.6);
        if (!this.result && this.endTimer > waitDone && !this.winBonusQueue.length) this._finish(true);
        else if (!this.result && this.endTimer > 1.5 + 0.5 * 12) this._finish(true);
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
      // official lastBirdFailedTime: pigs laugh for a moment when a shot fails to clear them
      if (this.pigsLeft > 0) this.lastBirdFailedTime = this.time;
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
      if (used && used._launched && used._scoreStart !== undefined) used._earned = Math.max(0, this.score - used._scoreStart);
      if (this.camAnim) { this.camAnim.target = null; this.camAnim.sweepDelay = 1.4; }
      this.birdIndex++;
      if (this.pigsLeft <= 0) { this.state = 'won'; this.endTimer = 0; this.winBonusQueue = null; return; }
      if (this.birdIndex < this.birds.length) {
        const nb = this.activeBird = this.birds[this.birdIndex];
        this.dragVec = { x: 0, y: 0 };
        this.dragRaw = { x: 0, y: 0 };
        this.aimDots = [];
        this.dragging = false;
        this.birdSettle = 0;
        // Official transition: the next bird flies from its waiting spot to the slingshot
        // over 1s along a sine arc while spinning 2*pi, then becomes ready.
        const sx = (nb.extra && nb.extra.ox !== undefined) ? nb.extra.ox : this.sling.x;
        const sy = (nb.extra && nb.extra.oy !== undefined) ? nb.extra.oy : this.sling.y;
        const startRot = (nb.extra && nb.extra.rot !== undefined) ? nb.extra.rot : 0;
        this.birdEnter = {
          t: 0, dur: 1.0, bird: nb,
          sx, sy, ex: this.sling.x, ey: this.sling.y,
          height: (this.sling.y - sy) * 1.33,
          angle: Math.PI * 0.75, rot0: startRot
        };
        this.state = 'enter';
      } else {
        this.state = 'lost'; this.endTimer = 0;
      }
    }

    _initWinBonus() {
      this.winBonusQueue = [];
      for (const b of this.birds) {
        if (b && !b._launched) this.winBonusQueue.push(b);
      }
      this.nextWinPopT = 0.15;
      this.winPops = [];
      this.lastWinPopT = 0;
    }
    _finish(won) {
      let bonus = 0;
      const details = [];
      if (won) {
        // Per-bird score breakdown: earned points of each used bird (score delta during its shot)
        // and birdsLeftScoreIncrement (+10000) for every unused bird, like the original.
        const curB = this.activeBird;
        if (curB && curB._launched && curB._scoreStart !== undefined && !curB._earned) {
          curB._earned = Math.max(0, this.score - curB._scoreStart);
        }
        for (const b of this.birds) {
          if (!b) continue;
          const bdef = b.defn || {};
          const spr = (bdef.sprites && (bdef.sprites.default || bdef.sprites.flying)) || b.sprite;
          if (b._launched) {
            details.push({ sprite: spr, used: true, pts: Math.round(Math.max(0, b._earned || 0)), bonus: 0 });
          } else {
            const val = num(bdef.birdLeftScore, 0) || 10000;
            bonus += val;
            details.push({ sprite: spr, used: false, pts: 0, bonus: val });
          }
        }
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
        won, score: this.score, bonus, details, stars, oldBest, newHighscore,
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

    /* Official hit-bounce sprite animation (native update 0x486370):
       amplitude clamps at 0.1 and decays over 1s; horizontal/vertical scales oscillate
       in opposite phase with frequency bounceFrequencyMultiplier*5 + amp*100. */
    _drawSpriteBounce(ctx, ent, spriteName, sx, sy, ang, baseScale) {
      const b = ent && ent._bounce;
      if (!b || b.t >= 1) {
        Bank.draw(ctx, spriteName, sx, sy, ang, baseScale);
        return;
      }
      const r = Bank.getSprite(spriteName);
      if (!r) return;
      const amp = b.amp * (1 - b.t);
      const osc = Math.sin(b.t * (b.freq * 5 + b.amp * 100)) * amp;
      ctx.save();
      ctx.translate(sx, sy);
      if (ang) ctx.rotate(ang);
      ctx.scale(baseScale * (1 + osc), baseScale * (1 - osc));
      ctx.drawImage(r.canvas, -r.ax, -r.ay);
      ctx.restore();
    }

    _drawEnt(ctx, ent, spriteName, extraScale) {
      if (!spriteName) return;
      const p = this.getPos(ent);
      const [sx, sy] = this.w2s(p.x, p.y);
      this._drawSpriteBounce(ctx, ent, spriteName, sx, sy, p.ang, this.cam.zoom * (ent.scale || 1) * (extraScale || 1));
    }

    draw(ctx) {
      const cam = this.cam;
      if (window.ThemeBG) {
        let tn = this.themeName || 'theme1';
        if (!D.themes[tn]) {
          if (tn === 'theme3' && D.themes.themedanger) tn = 'themedanger';
          else if (!D.themes[tn]) tn = 'theme1';
        }
        const bx = cam.castleX !== undefined ? cam.castleX : (cam.baseX !== undefined ? cam.baseX : cam.x);
        const by = cam.castleY !== undefined ? cam.castleY : (cam.baseY !== undefined ? cam.baseY : cam.y);
        const px = (cam.x - bx) * cam.zoom;
        const py = (cam.y - by) * cam.zoom;
        window.ThemeBG.draw(ctx, tn, this.time, { x: px, y: py });
      } else ctx.drawImage(this.bgCanvas, 0, 0);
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

      // gravity fields (planet gravity wells / temporary fields): official gamescene draws the
      // atmosphere bubble + inward fading rings after the background and BEFORE all objects
      // (blocks, planets, pigs, birds), so the collapsing rings pass behind the planet.
      this._drawGravityFields(ctx);

      // decos
      for (const d of this.decos) {
        const [sx, sy] = this.w2s(d.x, d.y);
        if (sx < -250 || sx > W + 250 || sy < -250 || sy > H + 250) continue;
        Bank.draw(ctx, d.sprite, sx, sy, d.ang, cam.zoom * d.scale, 0.92);
      }
      // static + blocks
      for (const body of worldBodies) {
        const ent = body.plugin && body.plugin.ent;
        if (!ent || !ent.alive || ent.hidden) continue;
        if (ent.kind !== 'static' && ent.kind !== 'block') continue;
        const p = this.getPos(ent);
        const [sx, sy] = this.w2s(p.x, p.y);
        const br = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2) * Math.max(1, ent.scale || 1) * cam.zoom + 16;
        if (!vis(sx, sy, br)) continue;
        if (ent.textured && this._drawTextured(ctx, ent, ent.textured)) continue;
        const spr = (ent.kind === 'block' || ent.destructible) ? this._damageSprite(ent) : ent.sprite;
        if (spr && Bank.has(spr)) this._drawSpriteBounce(ctx, ent, spr, sx, sy, p.ang, cam.zoom * (ent.scale || 1));
        else this._fallback(ctx, ent);
        if (ent._hitFlash > 0 && spr && Bank.has(spr)) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.55, ent._hitFlash * 4.5);
          ctx.globalCompositeOperation = 'lighter';
          Bank.draw(ctx, spr, sx, sy, p.ang, cam.zoom * (ent.scale || 1));
          ctx.restore();
        }
        if (ent.frozenState > 0) {
          const br = Math.max(ent.radius || 0, (ent.width || 0) / 2, (ent.height || 0) / 2) * cam.zoom + 2;
          ctx.save();
          ctx.globalAlpha = 0.42;
          ctx.fillStyle = 'rgba(170,225,255,0.9)';
          ctx.strokeStyle = 'rgba(235,250,255,0.95)'; ctx.lineWidth = 2;
          ctx.beginPath();
          if (ent.shapeKind === 'circle') ctx.arc(sx, sy, br, 0, Math.PI * 2);
          else { const s2 = ent.scale || 1; roundRect(ctx, sx - (ent.width || br) / 2 * s2 * cam.zoom, sy - (ent.height || br) / 2 * s2 * cam.zoom, (ent.width || br) * s2 * cam.zoom, (ent.height || br) * s2 * cam.zoom, 5); }
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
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
          if (ent._hitFlash > 0 && spr && Bank.has(spr)) {
            ctx.save();
            ctx.globalAlpha = Math.min(0.5, ent._hitFlash * 4.2);
            ctx.globalCompositeOperation = 'lighter';
            this._drawEnt(ctx, ent, spr);
            ctx.restore();
          }
          if (ent.frozenState > 0 || ent.spaceFrozen) {
            ctx.save();
            ctx.globalAlpha = 0.45;
            ctx.fillStyle = 'rgba(170,225,255,0.95)';
            ctx.strokeStyle = 'rgba(240,252,255,0.95)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(8, ent.radius * cam.zoom * 1.02), 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
            ctx.restore();
          }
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
            Bank.draw(ctx, spr, sx, sy - hop, 0, cam.zoom * (b.visScale || 1));
          } else {
            Bank.draw(ctx, spr, sx, sy, p.ang, cam.zoom * (b.visScale || 1));
          }
          continue;
        }
        if (b === this.activeBird) {
          if (this.state === 'enter' && this.birdEnter) {
            const e = this.birdEnter;
            const k = clamp(e.t / e.dur, 0, 1);
            const wx = e.sx * (1 - k) + e.ex * k;
            const wy = e.sy + Math.sin(e.angle * k) * e.height;
            const rot = e.rot0 + Math.PI * 2 * k;
            const [sx, sy] = this.w2s(wx, wy);
            Bank.draw(ctx, anim.normal, sx, sy, rot, cam.zoom * (b.visScale || 1));
          } else if (this.state === 'aim') {
            const [sx, sy] = this.w2s(this.sling.x + this.dragVec.x, this.sling.y + this.dragVec.y);
            let spr = anim.normal;
            const pull = Math.hypot(this.dragRaw.x, this.dragRaw.y);
            if (this.dragging && pull > SHOOT_MAX * 0.85) spr = anim.scream;
            else if (!this.dragging && ((tAnim + i * 1.3) % 3.8) > 3.62) spr = anim.blink;
            // official handleBirdIsBeingMoved: rotation = pi + atan2(pull)
            const aimRot = (this.dragging && pull > 1) ? (Math.PI + Math.atan2(this.dragRaw.y, this.dragRaw.x)) : 0;
            Bank.draw(ctx, spr, sx, sy, aimRot, cam.zoom * (b.visScale || 1));
          } else if (b.body) {
            const p = this.getPos(b);
            const [sx, sy] = this.w2s(p.x, p.y);
            const spd = Math.hypot(b.body.velocity.x, b.body.velocity.y) * 60;
            let spr;
            if (cheering && spd < 160) {
              spr = (Math.floor((tAnim + i * 0.37) / 0.16) % 2 === 0) ? anim.cheer1 : anim.cheer2;
              const hop = Math.abs(Math.sin((tAnim + i * 0.5) * 6)) * 7 * cam.zoom;
              Bank.draw(ctx, spr, sx, sy - hop, 0, cam.zoom * (b.visScale || 1));
              continue;
            } else if (b.inflated && b.inflatedSprite) {
              spr = b.inflatedSprite;
            } else if (this.state === 'flying' || this.state === 'won') {
              if (b._fuse != null && b._fuse > 0 && anim.fuse && anim.fuse.length) {
                // bomb birds flash/blow up while the fuse burns
                const fk = clamp(1 - b._fuse / 0.2, 0, 0.999);
                spr = anim.fuse[Math.min(anim.fuse.length - 1, Math.floor(fk * anim.fuse.length))];
              } else {
                spr = (b.hit && spd < 90) ? anim.collided : ((Math.floor(tAnim / 0.07) % 2 === 0) ? anim.fly1 : anim.fly2);
              }
            } else {
              spr = anim.collided;
            }
            Bank.draw(ctx, spr, sx, sy, p.ang, cam.zoom * (b.visScale || 1));
          }
        } else {
          // waiting bird on the slingshot planet: blinks, looks around, hops when cheering
          const [sx, sy] = this.w2s(b.extra.ox, b.extra.oy);
          let spr = anim.normal;
          let hop = 0;
          if (cheering) {
            spr = (Math.floor((tAnim + i * 0.37) / 0.16) % 2 === 0) ? anim.cheer1 : anim.cheer2;
            hop = Math.abs(Math.sin((tAnim + i * 0.5) * 6)) * 7 * cam.zoom;
          } else {
            const cs = (tAnim + i * 1.7) % 8.2;
            if (cs > 6.9 && cs < 7.5) spr = anim.lookR;
            else if (cs > 7.5 && cs < 8.05) spr = anim.lookL;
            else if (((tAnim + i * 1.1) % 4.4) > 4.22) spr = anim.blink;
          }
          Bank.draw(ctx, spr, sx, sy - hop, 0, cam.zoom * (b.visScale || 1));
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
      // sonic shockwave rings (Red / big brother special)
      for (const r of this.rings) {
        const [sx, sy] = this.w2s(r.x, r.y);
        const k = r.life > 0 ? r.t / r.life : 1;
        const rad = r.maxR * cam.zoom * Math.min(1, k * 1.6 + 0.08);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.75;
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, 6 * (1 - k));
        ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.35;
        ctx.strokeStyle = 'rgba(120,200,255,0.95)'; ctx.lineWidth = Math.max(1, 3 * (1 - k));
        ctx.beginPath(); ctx.arc(sx, sy, rad * 0.88, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      this._drawSlingFront(ctx);
      this._drawPathDots(ctx);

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

      // official sprite particle effects (debris, smoke, shockwave rings, flight trails)
      const TRAIL_COL = {
        redBirdTrail: '255,80,60', blueBirdTrail: '90,165,255', bigBrotherBirdTrail: '120,225,80',
        lazerBirdTrail: '255,225,90', bombBirdTrail: '255,150,60', orangeBirdTrail: '255,170,50',
        iceBirdTrail: '190,240,255', antennaEggTrail: '255,255,255'
      };
      for (const p of this.fx) {
        const [sx, sy] = this.w2s(p.wx, p.wy);
        if (sx < -140 || sx > W + 140 || sy < -140 || sy > H + 140) continue;
        const k = clamp(p.t / p.life, 0, 1);
        // particles.json scaleFactor=2: config scales are in 2x texture pixels;
        // 0.72 keeps debris/smoke readable at the gameplay camera zoom.
        const scale = (p.s0 + (p.s1 - p.s0) * k) * 0.72 * p.scaleMul * cam.zoom;
        const spr = p.anim ? p.sprites[Math.min(p.sprites.length - 1, Math.floor(k * p.sprites.length))] : p.sprites[p.frame];
        const alpha = p.fade ? Math.max(0, 1 - k) : (k > 0.82 ? Math.max(0, (1 - k) / 0.18) : 1);
        const tcol = TRAIL_COL[p.name];
        if (tcol) {
          // official trail textures are very faint dark puffs; add a luminous coloured glow
          // so the bird trail reads clearly against dark space, matching the PC look.
          const rad = Math.max(5, (7 + 26 * (1 - k)) * cam.zoom * (p.scaleMul || 1) * 1.5);
          const ga = (1 - k) * 0.65;
          const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
          gr.addColorStop(0, `rgba(${tcol},${ga})`);
          gr.addColorStop(0.55, `rgba(${tcol},${ga * 0.45})`);
          gr.addColorStop(1, `rgba(${tcol},0)`);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = gr;
          ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          Bank.draw(ctx, spr, sx, sy, p.rot, scale * 2.0, Math.min(1, alpha * 3.2));
        } else {
          Bank.draw(ctx, spr, sx, sy, p.rot, scale, alpha);
        }
      }
      // floating score popups
      for (const s of this.scorePops) {
        const k = clamp(s.t / s.life, 0, 1);
        const [sx, sy] = this.w2s(s.x, s.y);
        ctx.save();
        ctx.globalAlpha = k > 0.62 ? Math.max(0, (1 - k) / 0.38) : 1;
        ctx.font = `bold ${Math.max(11, Math.round(42 * cam.zoom))}px Arial, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(2, 6 * cam.zoom);
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.strokeText(s.text, sx, sy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(s.text, sx, sy);
        ctx.restore();
      }

      // laser beam
      if (this.beam) {
        const [x1, y1] = this.w2s(this.beam.x1, this.beam.y1);
        const [x2, y2] = this.w2s(this.beam.x2, this.beam.y2);
        ctx.strokeStyle = '#ff4040'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }

      // 原版雷射鸟：点击目标准星（RETICLE_1）+ 冲刺激光拖尾（LASER_TRAIL_3 / LASER_EFFECT_1）
      {
        const lzB = this.activeBird;
        if (lzB && lzB.alive) {
          if (lzB.boostAim) {
            const [rx, ry] = this.w2s(lzB.boostAim.x, lzB.boostAim.y);
            if (Bank.has('RETICLE_1')) Bank.draw(ctx, 'RETICLE_1', rx, ry, 0, cam.zoom * 2, 0.95);
            else {
              ctx.save();
              ctx.strokeStyle = '#ff7be6'; ctx.lineWidth = 2.5;
              ctx.beginPath(); ctx.arc(rx, ry, 14, 0, 6.2832); ctx.moveTo(rx - 22, ry); ctx.lineTo(rx + 22, ry); ctx.moveTo(rx, ry - 22); ctx.lineTo(rx, ry + 22); ctx.stroke();
              ctx.restore();
            }
          }
          if (lzB.laserField && lzB.body) {
            const fade = lzB.laserField.fade !== undefined ? clamp(lzB.laserField.fade / 0.1, 0, 1) : 1;
            const [x1, y1] = this.w2s(lzB.laserField.x, lzB.laserField.y);
            const [x2, y2] = this.w2s(lzB.body.position.x, lzB.body.position.y);
            const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
            ctx.save();
            ctx.globalAlpha = fade;
            if (len > 3) {
              ctx.lineCap = 'round';
              ctx.strokeStyle = 'rgba(255,90,230,0.4)'; ctx.lineWidth = Math.max(3, 18 * cam.zoom);
              ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
              ctx.strokeStyle = 'rgba(255,220,255,0.9)'; ctx.lineWidth = Math.max(1.5, 5 * cam.zoom);
              ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
              if (Bank.has('LASER_TRAIL_3')) {
                const n = Math.max(1, Math.min(10, Math.floor(len / 46)));
                for (let i = 0; i < n; i++) {
                  const k = (i + 0.5) / n;
                  Bank.draw(ctx, 'LASER_TRAIL_3', x1 + dx * k, y1 + dy * k, ang, cam.zoom * 1.6, 0.8 * fade);
                }
              }
            }
            if (Bank.has('LASER_EFFECT_1') && lzB.laserBoost) Bank.draw(ctx, 'LASER_EFFECT_1', x1, y1, lzB.laserField.time * 6, cam.zoom * 2.2, 0.9);
            ctx.restore();
          }
        }
      }

      // trajectory preview
      if (this.state === 'aim' && this.dragging && this.activeBird) this._drawTrajectory(ctx);

      ctx.restore();

      if (!this.paused) this._drawHud(ctx);
      if (this.pauseT > 0) this._drawPause(ctx);
      // official level-complete bird bonus popups (SCORE_10K_* sprite per unused bird)
      for (const p of (this.winPops || [])) {
        const [psx, psy] = this.w2s(p.x, p.y - p.t * 70);
        const pa = p.t < 0.68 ? 1 : Math.max(0, 1 - (p.t - 0.68) / 0.37);
        ctx.globalAlpha = pa;
        if (p.sprite && Bank.has(p.sprite)) {
          Bank.draw(ctx, p.sprite, psx, psy, 0, 0.62 + this.cam.zoom * 0.55);
        } else {
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = '900 26px "Arial Black", Arial, sans-serif';
          ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(12,22,40,0.9)';
          ctx.strokeText('+' + p.score, psx, psy); ctx.fillStyle = '#ffe680';
          ctx.fillText('+' + p.score, psx, psy); ctx.textAlign = 'left';
        }
        ctx.globalAlpha = 1;
      }
      if (this.result) this._drawResult(ctx);
      if (this.tutorial) this._drawTutorial(ctx);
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

    /* Official gamescene.lua gravity visual timer for every circular gravitation sensor:
       addVisualTimer counts down from 4.5s; each fire inserts gravityVisuals[i] with
       timer=9 and the sprite gravitySliceSpriteFaded; every frame scale = timer/9*0.97 and
       timer -= dt, removing it at 0. So two faded ring sets continuously collapse inward. */
    _updateGravityVisuals(dt) {
      const upd = (w) => {
        if (w.shape !== 'circle' && w.shape !== undefined) return;
        if (!w._vis) w._vis = [];
        if (w._visT === undefined || w._visT === null) w._visT = 0;
        else w._visT -= dt;
        if (w._visT <= 0) {
          w._visT = 4.5;
          w._vis.push({ scale: 1, timer: 9 });
        }
        for (let i = w._vis.length - 1; i >= 0; i--) {
          const v = w._vis[i];
          v.scale = (v.timer / 9) * 0.97;
          v.timer -= dt;
          if (v.timer <= 0) w._vis.splice(i, 1);
        }
      };
      for (const w of this.wells) upd(w);
      for (const w of this.tempWells) upd(w);
    }

    _drawGravityFields(ctx) {
      const z = this.cam.zoom;
      const tn = this.themeName || 'theme1';
      const theme = (D.themes && (D.themes[tn] || D.themes.theme1)) || {};
      const sliceName = (theme.gravitySliceSprite && Bank.has(theme.gravitySliceSprite)) ? theme.gravitySliceSprite
        : (Bank.has('THEME_1_GRAVITY_SLICE') ? 'THEME_1_GRAVITY_SLICE' : '');
      const sliceSpr = sliceName ? Bank.getSprite(sliceName) : null;
      const fadedName = (theme.gravitySliceSpriteFaded && Bank.has(theme.gravitySliceSpriteFaded)) ? theme.gravitySliceSpriteFaded : sliceName;
      const fadedSpr = fadedName ? Bank.getSprite(fadedName) : sliceSpr;
      const drawCircleField = (sx, sy, r, tint) => {
        if (r < 3) return;
        if (sx + r < 0 || sx - r > W || sy + r < 0 || sy - r > H) return;
        const R = Math.max(4, Math.round(r));
        const cv = this._fieldSprite(tint, R);
        ctx.drawImage(cv, sx - R - 2, sy - R - 2);
      };
      const pivots = (name, spr) => {
        const rawE = D.sprites[name] || [];
        const pvx = (rawE[5] > 0 && rawE[5] < 5000) ? rawE[5] : spr.w / 2;
        const pvy = (rawE[6] > 0 && rawE[6] < 5000) ? rawE[6] : spr.h / 2;
        return [pvx, pvy];
      };
      // Draw the official 8-copy ring: 4 copies at 90deg steps + 4 copies rotated 45deg.
      // The caller has already translated to the field centre.
      const drawRing = (spr, name, sc, ang) => {
        if (!spr || sc <= 0.0005) return;
        const [pvx, pvy] = pivots(name, spr);
        const dw = spr.w * sc, dh = spr.h * sc;
        for (let pass = 0; pass < 2; pass++) {
          const base = ang + (pass ? Math.PI * 0.25 : 0);
          for (let k = 0; k < 4; k++) {
            ctx.save();
            ctx.rotate(base + k * Math.PI * 0.5);
            ctx.drawImage(spr.canvas, -pvx * sc, -pvy * sc, dw, dh);
            ctx.restore();
          }
        }
      };
      // The faded slice texture has very low alpha; the official renderer draws the
      // gravityVisuals ripples as bright additive glow bands (measured ~10x premultiplied
      // brightness over the sky). Pre-boost the tiny sprite once and draw it additively.
      const boostFade = (name, spr) => {
        this._gravFadeCache = this._gravFadeCache || {};
        if (this._gravFadeCache[name]) return this._gravFadeCache[name];
        let out = spr;
        try {
          const c = document.createElement('canvas');
          c.width = spr.canvas.width; c.height = spr.canvas.height;
          const g = c.getContext('2d');
          g.drawImage(spr.canvas, 0, 0);
          const id = g.getImageData(0, 0, c.width, c.height);
          const dd = id.data;
          for (let i = 0; i < dd.length; i += 4) {
            if (!dd[i + 3]) continue;
            dd[i] = Math.min(255, dd[i] * 7);
            dd[i + 1] = Math.min(255, dd[i + 1] * 7);
            dd[i + 2] = Math.min(255, dd[i + 2] * 7);
          }
          g.putImageData(id, 0, 0);
          out = { canvas: c, w: spr.w, h: spr.h };
        } catch (e) { out = spr; }
        this._gravFadeCache[name] = out;
        return out;
      };
      // Official drawGravityBubble (gamelogic.lua f284): areaAngle += 0.003 per frame
      // (= 0.18 rad/s); sprite scale = sensorRadius * 3 * worldScale * 0.019.
      // In screen px that is fieldRadius * 0.057 / 20 = rr * 0.00285.
      const drawSliceField = (w, sx, sy, rr) => {
        if (!sliceSpr || rr < 6) return false;
        if (sx + rr < 0 || sx - rr > W || sy + rr < 0 || sy - rr > H) return false;
        const baseSc = rr * 0.00285;
        const ang = this.time * GRAVITY_ANGLE_STEP;
        ctx.save();
        ctx.translate(sx, sy);
        // official gravityVisuals rings: faded slice sets shrinking from 0.97 to 0 over 9s
        if (w && w._vis && fadedSpr) {
          const boost = boostFade(fadedName, fadedSpr);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (const v of w._vis) drawRing(boost, fadedName, baseSc * v.scale, 0);
          ctx.restore();
        }
        // main bubble: 8 copies of the bright theme slice, slowly rotating
        drawRing(sliceSpr, sliceName, baseSc, ang);
        // bloom-like additive halo pass (official rim glow is wider and brighter)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.75;
        drawRing(sliceSpr, sliceName, baseSc, ang);
        ctx.restore();
        // soft inner atmosphere glow hugging the inside of the rim
        const gIn = rr * 0.82;
        const rg = ctx.createRadialGradient(0, 0, gIn, 0, 0, rr);
        rg.addColorStop(0, 'rgba(120,215,240,0)');
        rg.addColorStop(0.55, 'rgba(120,215,240,0.07)');
        rg.addColorStop(0.88, 'rgba(120,215,240,0.17)');
        rg.addColorStop(0.97, 'rgba(120,215,240,0.10)');
        rg.addColorStop(1, 'rgba(120,215,240,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.restore();
        return true;
      };
      for (const w of this.wells) {
        // box gravity sensors (Mars gravity streams) are not drawn here
        if (w.shape === 'box') continue;
        const [sx, sy] = this.w2s(w.x, w.y);
        if (!drawSliceField(w, sx, sy, w.r * z)) drawCircleField(sx, sy, w.r * z, '110,180,255');
      }
      for (const w of this.tempWells) {
        const [sx, sy] = this.w2s(w.x, w.y);
        if (!drawSliceField(w, sx, sy, w.r * z)) drawCircleField(sx, sy, w.r * z, '170,140,255');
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
      const [olx, oly] = this._rot(-13, -19, th);
      const [orx, ory] = this._rot(14, -19, th);
      const [tlx, tly] = this.w2s(this.sling.x + olx, this.sling.y + oly);
      const [trx, try_] = this.w2s(this.sling.x + orx, this.sling.y + ory);
      const band = (x1, y1, x2, y2, mul) => {
        const bw = Math.max(2.5, 5.6 * z) * (mul || 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#3a2114'; ctx.lineWidth = bw;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = 'rgba(150,100,58,0.85)'; ctx.lineWidth = Math.max(1, bw * 0.34);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      };
      if (this.state === 'aim' && this.activeBird) {
        const [bsx, bsy] = this.w2s(this.sling.x + this.dragVec.x, this.sling.y + this.dragVec.y);
        band(tlx, tly, bsx, bsy);
        band(trx, try_, bsx, bsy);
        // leather pouch under the bird
        if (Bank.has('SLING_HOLDER')) Bank.draw(ctx, 'SLING_HOLDER', bsx, bsy, th, z);
        else {
          ctx.save();
          ctx.translate(bsx, bsy); ctx.rotate(th);
          ctx.fillStyle = '#4a2c18'; ctx.strokeStyle = '#2a170c'; ctx.lineWidth = Math.max(1, 2 * z);
          ctx.beginPath(); ctx.ellipse(0, 2 * z, 11 * z + 3, 7 * z + 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      } else if (this.state === 'flying' && this._slingSnap > 0) {
        // elastic band snaps back and vibrates after launch
        const k = this._slingSnap / 0.32;
        const mx = (tlx + trx) / 2 + Math.sin(this.time * 46) * 11 * k;
        const my = (tly + try_) / 2 + 6 * k + Math.sin(this.time * 39) * 5 * k;
        band(tlx, tly, mx, my, 0.9);
        band(trx, try_, mx, my, 0.9);
        if (Bank.has('SLING_HOLDER')) Bank.draw(ctx, 'SLING_HOLDER', mx, my, th, z * 0.85);
      }
      if (Bank.has('SLING_SHOT_01_FRONT')) Bank.draw(ctx, 'SLING_SHOT_01_FRONT', sx, sy, th, z);
    }

    /* Official aiming aid: predicted trajectory dots using the bird's aimingAidSprite
       (TRAIL_AIM_<colour>), one dot every 0.05s up to 20 dots (timeBetweenDots / maxDots). */
    _drawTrajectory(ctx) {
      if (!this.aimDots || !this.aimDots.length) return;
      const b = this.activeBird;
      const spr = (b && b.defn && b.defn.aimingAidSprite) || 'TRAIL_WHITE_1';
      const z = this.cam.zoom;
      const n = this.aimDots.length;
      for (let i = 0; i < n; i++) {
        const d = this.aimDots[i];
        const [sx, sy] = this.w2s(d.x, d.y);
        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
        ctx.globalAlpha = 0.95 - 0.45 * (i / Math.max(1, n));
        if (Bank.has(spr)) Bank.draw(ctx, spr, sx, sy, 0, z * 0.95);
        else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, 4 * z), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    /* Official recorded flight path dots (TRAIL_BIRD_1), kept visible for the whole level. */
    _drawPathDots(ctx) {
      if (!this.pathDots || !this.pathDots.length) return;
      const z = this.cam.zoom;
      for (let i = 0; i < this.pathDots.length; i++) {
        const d = this.pathDots[i];
        const [sx, sy] = this.w2s(d.x, d.y);
        if (sx < -8 || sx > W + 8 || sy < -8 || sy > H + 8) continue;
        ctx.globalAlpha = 0.88;
        if (Bank.has('TRAIL_BIRD_1')) Bank.draw(ctx, 'TRAIL_BIRD_1', sx, sy, 0, z * 1.8);
        else { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.5, 2.6 * z), 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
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
      // official score readout at top-right: small SCORE label + big animated number
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText('SCORE', W - 24, 22);
      const disp = Math.round(this.scoreShown === undefined ? this.score : this.scoreShown);
      const sp = 1 + (this.scorePulse || 0) * 0.16;
      ctx.save();
      ctx.translate(W - 24, 54);
      ctx.scale(sp, sp);
      ctx.font = '900 38px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(10,20,40,0.75)'; ctx.lineWidth = 6;
      ctx.strokeText(String(disp), 0, 0);
      ctx.fillStyle = this.scorePulse > 0.05 ? '#fff6c4' : '#ffffff';
      ctx.fillText(String(disp), 0, 0);
      ctx.restore();
      // ability hint
      const b = this.activeBird;
      if (this.state === 'flying' && b && b.specialty && !b.used) {
        const hints = { BOMB: 'TAP to explode!', CLUSTER_BOMB: 'TAP to split into three!', BOOST: 'TAP to boost!', LASER: 'TAP to dash to the target!', GRAVITY_FIELD: 'TAP for gravity field!', GLOBE: b.inflated ? 'TAP again to burst!' : 'TAP to inflate!', SOUND: 'TAP for shockwave!', TELEPORT: 'TAP to teleport!', GALE: 'TAP for wind blade!', CHAIN: 'TAP for chain lightning!', QUAKE: 'TAP for golden quake!', HOMING: 'TAP for homing feathers!' };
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
          'HOW TO PLAY',
          'Drag the bird on the slingshot to launch',
          'Tap / Space in flight to use the bird special',
          'Right or middle drag: pan  ·  WASD: move camera',
          'Wheel: zoom at cursor  ·  C: reset view',
          'R: restart  ·  ESC: pause / resume',
          '',
          'Tap anywhere to close'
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
      const tx = (window.GAME_DATA && window.GAME_DATA.texts) || {};
      const title = r.won ? (tx.MT_LEVEL_COMPLETE || 'Level cleared!') : (tx.MT_LEVEL_FAILED || 'Level failed!');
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
          const bestTxt = (tx.MI_HIGH_SCORE || 'highscore') + ' ' + r.oldBest;
          ctx.strokeText(bestTxt, bx, by2);
          ctx.fillStyle = '#ffe680'; ctx.fillText(bestTxt, bx, by2);
        }
        // Per-bird score breakdown: each bird with the points it earned (unused birds +10000).
        if (r.details && r.details.length && r.t > countT * 0.55) {
          const n = r.details.length;
          const sp = Math.min(104 * ws, (W * 0.64) / Math.max(1, n));
          const bx0 = W / 2 - (n - 1) * sp / 2;
          const rowY = H * 0.70;
          for (let i = 0; i < n; i++) {
            const d = r.details[i];
            const age = r.t - (countT * 0.55 + i * 0.08);
            if (age <= 0) continue;
            const pop = age < 0.22 ? (0.35 + 0.65 * Math.min(1, age / 0.22)) : 1;
            const ix = bx0 + i * sp;
            ctx.globalAlpha = Math.min(1, age / 0.16);
            if (d.sprite && Bank.has(d.sprite)) Bank.draw(ctx, d.sprite, ix, rowY - 6 * ws, 0, ws * 0.62 * pop);
            else {
              ctx.fillStyle = '#ffffff';
              ctx.beginPath(); ctx.arc(ix, rowY - 6 * ws, 15 * ws * pop, 0, Math.PI * 2); ctx.fill();
            }
            const txt = d.used ? String(d.pts) : ('+' + d.bonus);
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.font = `900 ${Math.round(19 * ws)}px "Arial Black", "Microsoft YaHei", sans-serif`;
            ctx.lineJoin = 'round'; ctx.lineWidth = 5;
            ctx.strokeStyle = 'rgba(12,22,40,0.9)';
            ctx.strokeText(txt, ix, rowY + 30 * ws);
            ctx.fillStyle = d.used ? (d.pts > 0 ? '#ffffff' : 'rgba(255,255,255,0.45)') : '#ffe680';
            ctx.fillText(txt, ix, rowY + 30 * ws);
          }
          ctx.globalAlpha = 1;
          ctx.textAlign = 'left';
        }
        // new highscore badge pops in after the count-up
        if (r.newHighscore && r.highT >= 0) {
          const hx = W / 2 + 0.27 * refW * ws, hy = H * 0.6;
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
      // sparkles (official gold/white shine particles)
      for (const s of r.sparks) {
        const sa = Math.max(0, s.life / s.max);
        const gold = String(s.color || '').startsWith('255,2');
        const spr = gold ? 'PARTICLE_GOLD_SHINE' : 'PARTICLE_WHITE_SHINE';
        if (Bank.has(spr)) {
          const sc = ws * (0.45 + 0.75 * sa) * (0.7 + s.r / 7);
          Bank.draw(ctx, spr, s.x, s.y, s.life * 2 + s.x * 0.01, sc, sa);
        } else {
          ctx.globalAlpha = sa;
          ctx.fillStyle = `rgb(${s.color})`;
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        }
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
