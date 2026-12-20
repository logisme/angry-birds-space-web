/* AngryBirdsWeb: screens (menu / episode select / level select) + game loop. */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  const W = 1280, H = 720;
  const SAVE_KEY = 'ab_space_pc_web_save_v1';

  /* Official menu visuals: episode planets + title signs (blocks/menu.lua) and level node planets. */
  const EPISODE_VIS = {
    theme1: { planet: 'PLANET_CIRCLE_ROCK_1', scale: 0.68, titles: ['EPISODE_TITLE_1'] },
    theme2: { planet: 'PLANET_BASE_CIRCLE_ICE_1', scale: 0.68, titles: ['EPISODE_TITLE_2'] },
    theme3: { planet: 'BUTTON_EPISODE_DANGER_1', scale: 1.02, titles: ['EPISODE_TITLE_3'] },
    theme4: { planet: 'MOON_BASE_1', scale: 0.95, titles: ['EPISODE_TITLE_6', 'EPISODE_TITLE_7'] },
    theme5: { planet: 'PLANET_CIRCLE_FIRE_1', scale: 0.68, titles: ['EPISODE_TITLE_9'] },
    theme6: { planet: 'PLANET_CIRCLE_WATER_2', scale: 0.68, titles: ['EPISODE_TITLE_10'] },
    dangerZone: { planet: 'BUTTON_EPISODE_DANGER_1', scale: 1.02, titles: ['EPISODE_TITLE_3'] },
    eggLevels: { planet: 'BUTTON_EGGSTEROID', scale: 0.6, titles: ['EPISODE_TITLE_4'] },
    bonus: { planet: 'BUTTON_LEVEL_EGGSTEROID_1', scale: 3.4, titles: ['EPISODE_TITLE_5'] }
  };
  const LEVEL_NODE_SPRITES = {
    theme1: 'BUTTON_LEVEL_THEME_1', theme2: 'BUTTON_LEVEL_THEME_2', theme3: 'BUTTON_LEVEL_DANGER_1',
    theme4: 'BUTTON_LEVEL_THEME_4', theme5: 'BUTTON_LEVEL_THEME_5', theme6: 'BUTTON_LEVEL_THEME_6',
    dangerZone: 'BUTTON_LEVEL_DANGER_1', eggLevels: 'BUTTON_LEVEL_EGGSTEROID_1', bonus: 'BUTTON_LEVEL_EGGSTEROID_1'
  };
  // 10 level node slots per page (traced from the official level select screen)
  const LEVEL_SLOTS = [
    [338, 119], [519, 113], [706, 156], [881, 106], [1031, 163],
    [206, 425], [381, 431], [581, 363], [763, 375], [944, 369]
  ];

  /* Animated official theme backgrounds (themes.json bgLayers):
     full-screen backdrop + horizontally drifting cloud/ground strips + floating element
     layers (planets, clouds, lights, cubes, pretzels, jellyfish, asteroid pieces, stars).
     Menus and gameplay share this renderer; parallax is a screen-space camera offset. */
  function tbgRand(seed) {
    let s = seed | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  window.ThemeBG = {
    _cache: {},
    _state(themeName) {
      if (this._cache[themeName]) return this._cache[themeName];
      const theme = (D.themes && D.themes[themeName]) || {};
      let raw = theme.bgLayers || {};
      let items;
      if (Array.isArray(raw)) items = raw.map((v, i) => [String(i + 1), v]);
      else items = Object.keys(raw).map(k => [k, raw[k]]).sort((a, b) => (+a[0]) - (+b[0]));
      const ds = H / 768;
      const st = { theme, backdrops: [], strips: [], elems: [] };
      for (let li = 0; li < items.length; li++) {
        const ly = items[li][1];
        if (!ly || typeof ly !== 'object') continue;
        const z = Number(ly.zDistance) || 0;
        if (ly.sprite) {
          let spr = ly.sprite;
          if (!Bank.has(spr) && /_BG_1$/.test(spr)) {
            const alt = spr.slice(0, -5) + '_BG_BASE';
            if (Bank.has(alt)) spr = alt;
          }
          const r = Bank.has(spr) ? Bank.getSprite(spr) : null;
          if (r && r.w >= 8 && r.h >= 8) {
            if (r.w >= 600 && r.h >= 400) st.backdrops.push({ spr, z });
            else st.strips.push({
              spr, z,
              scale: (Number(ly.scale) || 1) * ds,
              x: (Number(ly.offsetX) || 0) * ds,
              y: (ly.offsetY === undefined ? 620 : Number(ly.offsetY) || 0) * ds,
              speed: 3 + (ly.xMult !== undefined ? Math.abs(Number(ly.xMult) || 0.2) : 0.2) * 9
            });
          }
        }
        const el = ly.elements;
        if (el && Number(el.amount) > 0 && Array.isArray(el.sprites)) {
          const valid = el.sprites.filter(n => n && Bank.has(n));
          if (!valid.length) continue;
          const rng = tbgRand((themeName.length * 7919 + li * 104729 + 17) | 0);
          const rawAmt = Number(el.amount) || 1;
          const amt = Math.min(rawAmt, rawAmt > 60 ? 46 : 24);
          const lscale = (Number(ly.scale) || 1) * ds;
          const velX = el.velX === undefined ? 0.2 : Number(el.velX) || 0;
          const wFrac = Number(el.w) || 0.1, hFrac = Number(el.h) || 0.1;
          for (let k = 0; k < amt; k++) {
            const spr = valid[Math.floor(rng() * valid.length)];
            const r = Bank.getSprite(spr);
            if (!r) continue;
            const nm = spr.toUpperCase();
            let yF;
            if (nm.includes('CLOUD')) yF = 0.04 + rng() * 0.5;
            else if (nm.includes('PRETZEL')) yF = 0.08 + rng() * 0.72;
            else if (nm.includes('JELLYFISH')) yF = 0.1 + rng() * 0.74;
            else if (nm.includes('JUPITER')) yF = 0.18 + rng() * 0.34;
            else if (nm.includes('SHOOT')) yF = rng() * 0.55;
            else if (nm.includes('PIECE') || nm.includes('ASTEROID')) yF = rng() * 0.82;
            else yF = rng();
            let sc = lscale;
            if (rawAmt >= 100) sc *= 0.15;                 // theme2 light field: tiny twinkling points
            else if (nm.includes('CLOUD') && r.w > 280) sc *= 0.62;
            else if (nm.includes('CLOUD')) sc *= 0.78;
            else if (nm.includes('JUPITER')) sc *= 0.7;
            const ph = rng() * Math.PI * 2;
            const small = r.w < 34 && r.h < 34;
            const twinkle = small || /LIGHT|STAR|SHINE|SHOOT|PIECE|SPARK/.test(nm);
            const shoot = /SHOOT/.test(nm);
            const isCloud = /CLOUD/.test(nm);
            let speed;
            if (shoot) speed = 110 + rng() * 100;
            else if (/PRETZEL/.test(nm)) speed = (velX || 0.4) * 32;
            else if (isCloud) speed = (velX || 0.3) * 26;
            else speed = (velX || 0.2) * 24;
            st.elems.push({
              spr, r, x: rng() * W, y: yF * H, sc, speed, ph, twinkle, shoot, z,
              alpha: rawAmt >= 100 ? 0.45 + rng() * 0.4 : (small ? 0.8 : 0.95),
              bob: /JELLYFISH/.test(nm) ? 12 : (isCloud ? 5 : 4),
              bobSpeed: 0.35 + rng() * 0.6,
              rotAmp: isCloud ? 0.025 : (small || /PIECE|PRETZEL|CUBE/.test(nm) ? 0.3 : 0.07),
              rotSpd: 0.22 + rng() * 0.3,
              twSpd: 1.4 + rng() * 2.6,
              pulse: 0.03 + rng() * 0.05,
              wFrac, hFrac
            });
          }
        }
      }
      this._cache[themeName] = st;
      return st;
    },
    draw(ctx, themeName, time, parallax) {
      const st = this._state(themeName || 'theme1');
      const theme = st.theme || {};
      let base = [18, 36, 72];
      if (Array.isArray(theme.skyColor) && theme.skyColor.length >= 3) base = theme.skyColor.slice(0, 3).map(v => v | 0);
      else if (theme.skyColor && typeof theme.skyColor === 'object') base = [theme.skyColor.r | 0, theme.skyColor.g | 0, theme.skyColor.b | 0];
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, `rgb(${base[0]},${base[1]},${base[2]})`);
      g.addColorStop(1, `rgb(${(base[0] * 0.55) | 0},${(base[1] * 0.55) | 0},${(base[2] * 0.55) | 0})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const px = (parallax && parallax.x) || 0;
      const py = (parallax && parallax.y) || 0;
      const t = time || 0;
      // far backdrops (moon / nebula / distant space)
      for (const b of st.backdrops) {
        const r = Bank.getSprite(b.spr);
        if (!r) continue;
        const k = Math.max(W / r.w, H / r.h);
        const dw = r.w * k, dh = r.h * k;
        ctx.drawImage(r.canvas, (W - dw) / 2 - px * b.z * 0.5, -py * b.z * 0.5, dw, dh);
      }
      // slowly drifting parallax strips (bottom clouds / ground / rays)
      for (const s of st.strips) {
        const r = Bank.getSprite(s.spr);
        if (!r) continue;
        const dw = r.w * s.scale, dh = r.h * s.scale;
        if (dw < 8 || dh < 8) continue;
        const off = s.x + t * s.speed - px * s.z * 0.45;
        for (let x = ((off % dw) + dw) % dw - dw; x < W + 4; x += dw) {
          ctx.drawImage(r.canvas, x, s.y - py * s.z * 0.3, dw, dh);
        }
      }
      // floating element layers (planets, clouds, lights, cubes, jellyfish...)
      const span = W + 300;
      for (const e of st.elems) {
        let x = e.x + e.speed * t;
        x = ((x % span) + span) % span - 150 - px * e.z * 0.6;
        let y = e.y + Math.sin(t * e.bobSpeed + e.ph) * e.bob - py * e.z * 0.6;
        let rot = Math.sin(t * e.rotSpd + e.ph) * e.rotAmp;
        const scale = e.sc * (1 + e.pulse * Math.sin(t * 0.9 + e.ph));
        let alpha = e.alpha;
        if (e.twinkle) alpha *= 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * e.twSpd + e.ph));
        if (e.shoot) {
          // shooting stars: short fading trail behind the star
          for (let k = 3; k >= 1; k--) Bank.draw(ctx, e.spr, x - k * 16, y - k * 4, 0, scale * (1 - k * 0.12), alpha * (0.24 - k * 0.055));
        }
        Bank.draw(ctx, e.spr, x, y, rot, scale, alpha);
      }
    }
  };

  /* ================= Official menu scenes (decoration renderer) =================
     The original PC builds its start page / episode map / level-select maps from real
     level JSON scenes (MainMenu, EpisodeSelection, themeN/LevelSelection). They are
     packed into GAME_DATA.menuScenes (objects + joints + cameras) and drawn here with
     the same sprite scale convention as gameplay (raw * 20 = world px, sprite px = world px). */
  const MenuScene = {
    _cache: {},
    parse(key) {
      if (this._cache[key]) return this._cache[key];
      const sc = (D.menuScenes || {})[key];
      if (!sc) return null;
      const items = [];
      const byName = {};
      for (const name in (sc.world || {})) {
        const o = sc.world[name];
        const df = D.defs[o.d];
        if (!df) continue;
        if (df.kind === 'sensor') continue;
        const it = {
          name, d: o.d, df, x: (o.x || 0) * 20, y: (o.y || 0) * 20, a: o.a || 0,
          sn: (o.sn !== undefined ? o.sn : o.startNumber),
          kind: df.kind || 'block',
          tex: o.themeTexture || null,
          isBtn: !!df.isLevelButton,
          isLevel: /^BLOCK_MENU_LEVEL_BUTTON_([1-6]|DANGER_1)$/.test(o.d),
          isBonus: /^BLOCK_MENU_LEVEL_BUTTON_BONUS/.test(o.d),
          isEgg: /STAR_EGG|STAR_LEVEL_BUTTON/.test(o.d),
          isComic: /^BLOCK_MENU_COMIC_BUTTON/.test(o.d),
          isFeather: /FEATHER_BONUS/.test(o.d),
          isEpisode: /^BLOCK_MENU_EPISODE_BUTTON/.test(o.d),
          isStars: /^BLOCK_LEVEL_STARS/.test(o.d),
          isLink: /BLOCK_MENU_LINK|CURIOSITY_BUTTON|OCEAN_ELDERS|ISS_BUTTON|SAMSUNG/.test(o.d),
          isNote: /^BLOCK_MENU_NOTE/.test(o.d)
        };
        const spr = df.sprite || (df.sprites && df.sprites.default) || o.d;
        it.spr = (spr && Bank.has(spr)) ? spr : ((df.sprites && df.sprites.default && Bank.has(df.sprites.default)) ? df.sprites.default : null);
        items.push(it);
        byName[name] = it;
      }
      const starsFor = {};
      for (const j of (sc.joints || [])) {
        if (!j || typeof j !== 'object') continue;
        const A = byName[j.a], B = byName[j.b];
        if (!A || !B) continue;
        if (A.isStars && B.isBtn) starsFor[B.name] = A.name;
        else if (B.isStars && A.isBtn) starsFor[A.name] = B.name;
      }
      const zOf = (it) => {
        if (it.isStars) return 150;
        if (it.isLevel || it.isBonus) return 160;
        if (it.isBtn || it.isComic || it.isLink || it.isEgg || it.isFeather) return 155;
        if (typeof it.df.z_order === 'number') return it.df.z_order;
        if (it.tex) return 2;
        if (it.kind === 'static') return 3;
        if (it.isEpisode) return 12;
        return 9;
      };
      items.sort((a, b) => zOf(a) - zOf(b));
      const bcd = (sc.birdCameraData || {}).ipad || (sc.birdCameraData || {}).iphone || {};
      const ccd = (sc.castleCameraData || {}).ipad || {};
      const hs = (bcd.screenHeight || 768);
      const P = {
        key, theme: sc.theme || 'theme1', items, byName, starsFor,
        cam: { x: bcd.px || 0, y: bcd.py || 0, zoom: (bcd.sx || 0.5) * (H / hs) },
        castle: { x: ccd.px || bcd.px || 0, y: ccd.py || bcd.py || 0, zoom: (ccd.sx || bcd.sx || 0.5) * (H / hs) }
      };
      this._cache[key] = P;
      return P;
    },
    _texCache: {},
    _texCanvas(tex) {
      if (this._texCache[tex] !== undefined) return this._texCache[tex];
      const img = Bank.images[tex];
      if (!img) { this._texCache[tex] = null; return null; }
      const cv = document.createElement('canvas');
      const tw = 512, th = 512;
      cv.width = tw; cv.height = th;
      const c2 = cv.getContext('2d');
      if (c2.createPattern) {
        const pat = c2.createPattern(img, 'repeat');
        c2.fillStyle = pat;
        c2.fillRect(0, 0, tw, th);
        const gr = c2.createLinearGradient(0, 0, 0, th);
        gr.addColorStop(0, 'rgba(255,255,255,0.06)');
        gr.addColorStop(1, 'rgba(0,0,0,0.2)');
        c2.fillStyle = gr; c2.fillRect(0, 0, tw, th);
      } else {
        c2.fillStyle = '#6b5a4a'; c2.fillRect(0, 0, tw, th);
      }
      this._texCache[tex] = cv;
      return cv;
    },
    _matColor(mat) {
      switch (mat) {
        case 'wood': return '#c8813b';
        case 'stone': return '#8d8f99';
        case 'glass': case 'ice': return '#a8d8ea';
        case 'sand': return '#d9b26a';
        case 'pig': return '#7ac943';
        case 'bumper': return '#e8c34a';
        case 'bubble': return 'rgba(190,230,255,0.35)';
        case 'tnt': return '#b23a2e';
        default: return '#6b5a4a';
      }
    },
    drawItem(ctx, it, cam, t, opts) {
      const z = cam.zoom;
      const wob = (it.df.material === 'bubble' || it.kind === 'bubble') ? Math.sin(t * 1.5 + it.x * 0.013 + it.y * 0.01) * 5 : 0;
      const sx = (it.x - cam.x) * z + W / 2;
      const sy = (it.y - cam.y) * z + H / 2 + wob;
      const sc = (it.df.scale || 1) * z;
      const bound = 460 * (it.df.scale || 1);
      if (sx < -bound || sx > W + bound || sy < -bound || sy > H + bound) return;
      const alpha = (opts && opts.alpha !== undefined) ? opts.alpha : 1;
      if (alpha < 1) ctx.globalAlpha = alpha;
      // textured terrain blocks (themeTexture from the level JSON)
      if (it.tex && it.kind === 'static') {
        const texCv = this._texCanvas(it.tex);
        if (texCv) {
          const df = it.df;
          const sprR = it.spr && Bank.has(it.spr) ? Bank.getSprite(it.spr) : null;
          const scDf = df.scale || 1;
          let w, h, isCircle = (df.type === 'circle');
          if (isCircle) { const r = (df.radius || 6) * 20; w = h = r * 2; }
          else {
            w = df.width ? df.width * 20 : (sprR ? sprR.w : 160) * scDf;
            h = df.height ? df.height * 20 : (sprR ? sprR.h : 160) * scDf;
          }
          const sw = w * z, sh = h * z;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(it.a || 0);
          if (isCircle) {
            ctx.beginPath(); ctx.arc(0, 0, sw / 2, 0, Math.PI * 2); ctx.clip();
          }
          ctx.drawImage(texCv, -sw / 2, -sh / 2, sw, sh);
          ctx.restore();
          if (alpha < 1) ctx.globalAlpha = 1;
          return;
        }
      }
      if (it.spr && Bank.has(it.spr)) {
        Bank.draw(ctx, it.spr, sx, sy, (it.a || 0) + (wob ? Math.sin(t * 1.1 + it.x * 0.01) * 0.03 : 0), sc);
      } else if (it.kind === 'block' || it.kind === 'static' || it.kind === 'pig') {
        // fallback shape so decorations never vanish if a sprite is missing
        const df = it.df;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(it.a || 0);
        ctx.fillStyle = this._matColor(df.material || (it.kind === 'pig' ? 'pig' : ''));
        if (df.type === 'circle' || it.kind === 'pig') {
          const r = (df.radius || 1.4) * 20 * z;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        } else {
          const sw = (df.width ? df.width * 20 : (df.sprite && Bank.has(df.sprite) ? Bank.getSprite(df.sprite).w : 40) * (df.scale || 1)) * z;
          const sh = (df.height ? df.height * 20 : (df.sprite && Bank.has(df.sprite) ? Bank.getSprite(df.sprite).h : 40) * (df.scale || 1)) * z;
          ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
        }
        ctx.restore();
      }
      if (alpha < 1) ctx.globalAlpha = 1;
    },
    draw(ctx, key, cam, opts) {
      const P = this.parse(key);
      if (!P) return null;
      const t = (opts && opts.t) || 0;
      const skip = opts && opts.skip;
      for (const it of P.items) {
        if (skip && skip(it)) continue;
        this.drawItem(ctx, it, cam, t, opts);
      }
      return P;
    }
  };
  window.MenuScene = MenuScene;

  function App() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.screen = 'menu';
    this.chapterId = null;
    this.game = null;
    this.buttons = [];
    this.scroll = 0;
    this.maxScroll = 0;
    this.noTutorials = /[?&]tut=0/.test(location.search); // regression-test switch only
    this.epSel = 0; this.epPos = 0;   // episode carousel selection (target / animated)
    this.epCam = null; this.lvCam = null; // official menu-scene camera smoothing
    this.lvPage = 0;                  // level select page (10 levels per page)
    this.menuPanel = null;            // main menu overlay ('options' | 'help' | null)
    this.quitConfirm = false;         // official PC exit-button confirmation dialog
    this.quitConfirmed = false;
    this.menuBirds = [];              // official mainMenuShotNextBird fly-bys
    this.menuBubbles = [];            // official mainMenuSpawnNextObject floating bubbles
    this.menuPops = [];               // bubble pop puffs on the main menu
    this.menuSpawn = { bird: 1.1, bubble: 0.7 };
    this.save = this._loadSave();
    this.bgCache = {};
    this.time = 0;
    this.comic = null;
    this._mx = -1; this._my = -1;
    this.fade = 0;                    // screen-change fade timer (seconds)
    if (this._initWelcome) this._initWelcome(); // rotating Classic/Space/Seasons welcome slideshow + saves
    this._bindInput();
    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  App.prototype._loadSave = function () {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  };
  App.prototype._save = function () {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) {}
  };
  App.prototype.recordResult = function (key, score, stars) {
    const rec = this.save[key] || { stars: 0, score: 0 };
    rec.stars = Math.max(rec.stars || 0, stars);
    rec.score = Math.max(rec.score || 0, score);
    this.save[key] = rec;
    this._save();
  };
  App.prototype.totalStars = function () {
    let s = 0;
    for (const k in this.save) s += (this.save[k].stars || 0);
    return s;
  };
  App.prototype.chapterStars = function (ch) {
    let s = 0;
    for (const k of ch.levels) s += ((this.save[k] || {}).stars || 0);
    return s;
  };

  App.prototype._resize = function () {
    const c = this.canvas;
    // Match the official 16:9 canvas footprint (1280x720 logical -> max 1024x576 on-screen),
    // keeping the board centred instead of blowing it up to the full browser window.
    const s = Math.min(window.innerWidth / W, window.innerHeight / H, 0.8);
    c.style.width = Math.floor(W * s) + 'px';
    c.style.height = Math.floor(H * s) + 'px';
  };

  App.prototype._pos = function (ev) {
    const r = this.canvas.getBoundingClientRect();
    return [(ev.clientX - r.left) * W / r.width, (ev.clientY - r.top) * H / r.height];
  };

  App.prototype._bindInput = function () {
    const c = this.canvas;
    c.addEventListener('mousedown', (ev) => {
      const [x, y] = this._pos(ev);
      if (this.screen === 'game' && this.game) this.game.pointerDown(x, y, ev.button);
      else if (ev.button === 0) this._down(x, y);
      ev.preventDefault();
    });

    c.addEventListener('mousemove', (ev) => {
      const [x, y] = this._pos(ev);
      if (this.screen === 'game' && this.game) this.game.pointerMove(x, y);
    });
    window.addEventListener('mouseup', (ev) => {
      const [x, y] = this._pos(ev);
      if (this.screen === 'game' && this.game) this.game.pointerUp(x, y, ev.button);
    });
    c.addEventListener('wheel', (ev) => {
      const dir = ev.deltaY > 0 ? 1 : -1;
      if (this.screen === 'game' && this.game) {
        const [x, y] = this._pos(ev);
        this.game.wheel(ev.deltaY, x, y);
        ev.preventDefault();
        return;
      }
      // throttle page-flip wheels (trackpads fire dozens of events per swipe)
      const now = Date.now();
      if (now - (this._lastWheelAt || 0) < 140) { ev.preventDefault(); return; }
      this._lastWheelAt = now;
      if (this.screen === 'menu' && this._switchWelcome) {
        this._switchWelcome(this.welcome.idx + dir, true);
      } else if (this.screen === 'story' && this._flipStory) {
        this._flipStory(dir);
      } else if (this.screen === 'bridge' && this._bridgeWheel) {
        this._bridgeWheel(dir);
      } else if (this.screen === 'comic') {
        if (dir > 0) this._comicAdvance();
      } else if (this.screen === 'c_levels' && this._flipClassicLevels) {
        this._flipClassicLevels(dir);
      } else if (this.screen === 's_levels' && this._flipSeasonsLevels) {
        this._flipSeasonsLevels(dir);
      } else if (this.screen === 's_episodes' && this._flipSeasonsEpisodes) {
        this._flipSeasonsEpisodes(dir);
      } else if (this.screen === 'v_levels' && this._flipVerLevels) {
        this._flipVerLevels(dir);
      } else if (this.screen === 'v_episodes' && this._flipVerEpisodes) {
        this._flipVerEpisodes(dir);
      } else if (this.screen === 'levels') {
        this._lvMove(dir);
      } else if (this.screen === 'episodes') {
        this._epMove(dir);
      } else if (this.screen === 'codex' && this._codexFlip) {
        this._codexFlip(dir);
      } else {
        this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll + ev.deltaY * 0.7));
      }
      ev.preventDefault();
    }, { passive: false });
    c.addEventListener('contextmenu', (ev) => ev.preventDefault());
    window.addEventListener('keydown', (ev) => {
      if (this.screen === 'comic') {
        if (ev.key === ' ' || ev.key === 'Enter') this._comicAdvance();
        else if (ev.key === 'Escape') this._comicFinish();
        ev.preventDefault();
        return;
      }
      if (this.screen === 'cutscene' || this.screen === 'bridge') {
        if (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'Escape') { this._advanceStoryOverlay(); ev.preventDefault(); }
        return;
      }
      if (this.screen === 'entry') {
        if (ev.key === ' ' || ev.key === 'Enter') { if (this._startFromEntry) this._startFromEntry(); ev.preventDefault(); return; }
      }
      if (this.screen === 'dave') {
        if (ev.key === ' ' || ev.key === 'Enter') { if (this._daveAdvance) this._daveAdvance(); ev.preventDefault(); return; }
        if (ev.key === 'Escape' || ev.key === 'Backspace') { if (this._daveSkip) this._daveSkip(); ev.preventDefault(); return; }
      }
      if (this.screen === 'lab') {
        if (ev.key === 'Escape' || ev.key === 'Backspace') { if (this._labBack) this._labBack(); ev.preventDefault(); return; }
        return;
      }
      if (this.screen === 'codex') {
        if (ev.key === 'Escape' || ev.key === 'Backspace' || ev.key === ' ' || ev.key === 'Enter') { if (this._codexBack) this._codexBack(); ev.preventDefault(); }
        return;
      }
      if (this.screen === 'menu' && this.quitConfirm) {
        if (ev.key === 'Escape' || ev.key === 'Backspace') this.quitConfirm = false;
        ev.preventDefault();
        return;
      }
      if (this.screen === 'menu' && this.galleryMode && (ev.key === 'Escape' || ev.key === 'Backspace')) {
        if (this._closeGallery) this._closeGallery();
        ev.preventDefault();
        return;
      }
      if (this.screen === 'game' && this.game) { this.game.handleKey(ev.key); ev.preventDefault(); }
      else if (ev.key === 'Escape' || ev.key === 'Backspace') {
        if (this.menuPanel) this.menuPanel = null;
        else if (this.screen === 'levels') this._openEpisodes(this.chapterId);
        else if (this.screen === 'episodes') { this.showMenu(); }
        else if (this.screen === 'c_levels') this._openClassicEpisodes();
        else if (this.screen === 's_levels') this._openSeasonsEpisodes();
        else if (this.screen === 'v_levels' && this._openVerEpisodes) this._openVerEpisodes(this.verMode);
        else if (this.screen === 'c_episodes' || this.screen === 's_episodes' || this.screen === 'v_episodes' || this.screen === 'story') this.showMenu();
      } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        const dir = ev.key === 'ArrowLeft' ? -1 : 1;
        if (this.screen === 'episodes') this._epMove(dir);
        else if (this.screen === 'levels') this._lvMove(dir);
        else if (this.screen === 'v_levels' && this._flipVerLevels) this._flipVerLevels(dir);
        else if (this.screen === 'v_episodes' && this._flipVerEpisodes) this._flipVerEpisodes(dir);
      }
    });
    // basic touch support
    c.addEventListener('touchstart', (ev) => {
      const t = ev.touches[0];
      if (!t) return;
      const [x, y] = this._pos(t);
      this._down(x, y);
      ev.preventDefault();
    }, { passive: false });
    c.addEventListener('touchmove', (ev) => {
      const t = ev.touches[0];
      if (!t) return;
      const [x, y] = this._pos(t);
      if (this.screen === 'game' && this.game) this.game.pointerMove(x, y);
      ev.preventDefault();
    }, { passive: false });
    c.addEventListener('touchend', (ev) => {
      if (this.screen === 'game' && this.game) this.game.pointerUp(this.game.mouse.x, this.game.mouse.y);
      ev.preventDefault();
    }, { passive: false });
  };

  App.prototype._down = function (x, y) {
    if (this.screen === 'comic') { this._comicAdvance(); return; }
    if (this.screen === 'cutscene' || this.screen === 'bridge') { if (this._advanceStoryOverlay) this._advanceStoryOverlay(); return; }
    if (this.screen === 'game' && this.game) {
      this.game.pointerDown(x, y);
      return;
    }
    // topmost (last drawn) button wins
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.cb(); return; }
    }
  };

  /* ------------------------------------------------------------- comics */
  App.prototype._fadeIn = function () { this.fade = 0.38; };
  App.prototype._drawFade = function (ctx) {
    if (!this.fade || this.fade <= 0) return;
    const k = Math.min(1, this.fade / 0.38);
    ctx.save();
    // black-hole style iris closing/opening with a cool blue rim
    const rad = Math.min(W, H) * (0.06 + 0.52 * (1 - k));
    const gr = ctx.createRadialGradient(W / 2, H / 2, rad * 0.62, W / 2, H / 2, Math.max(W, H) * 0.7);
    gr.addColorStop(0, `rgba(2,5,14,${0.94 * k})`);
    gr.addColorStop(0.6, `rgba(4,10,24,${0.75 * k})`);
    gr.addColorStop(1, `rgba(6,16,40,${0.25 * k})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.65 * k;
    ctx.strokeStyle = 'rgba(130,210,255,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, rad + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, rad + 14, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  };
  /* Official comic player (menus_space/comicPage1.lua):
     - black screen, the whole comic page is an assembly of jigsaw frame sprites drawn around
       the screen centre using their raw sprite pivots (negative pivots are signed int16),
       scaled by the frame scale (default 0.75);
     - after initialTimer the frames appear one by one: each slides in from the corner given
       by its pos (1=top-left, 2=top-right, 3=bottom-left, 4=bottom-right) over 0.3s while
       shrinking from 1.5x to its final scale, then its sound plays;
     - each frame has its own timer, when the last timer expires BTN_CHECK appears;
     - first click/space reveals everything and shows the button, second click closes. */
  App.prototype.playComic = function (entry, onDone) {
    const data = D.comics[entry.id];
    if (!data || !data.frames || !data.frames.length) { if (onDone) onDone(); return; }
    const W0 = W, H0 = H, DEF_S = 0.75;
    const signedPivot = (v, fb) => {
      if (v === undefined || v === null) return fb;
      v = +v;
      if (v > 32767) v -= 65536;
      return v;
    };
    const frames = data.frames.map(f => {
      const r = Bank.getSprite(f.sprite);
      const rawE = D.sprites[f.sprite] || [];
      const ax = rawE[5] !== undefined ? signedPivot(rawE[5], r ? r.ax : 0) : (r ? r.ax : 0);
      const ay = rawE[6] !== undefined ? signedPivot(rawE[6], r ? r.ay : 0) : (r ? r.ay : 0);
      const sc = (f.scale && f.scale > 0) ? f.scale : DEF_S;
      const pos = f.pos || 1;
      const startX = (pos === 2 || pos === 4) ? 1.5 * W0 : -1.5 * W0;
      const startY = (pos === 3 || pos === 4) ? 1.5 * H0 : -1.5 * H0;
      return {
        f, r, ax, ay, sc, timer: Math.max(0.05, +f.timer || 2),
        left: Math.max(0.05, +f.timer || 2),
        visible: false, anim: 0, soundPlayed: false,
        startX, startY, offX: +f.offsetX || 0, offY: +f.offsetY || 0
      };
    });
    this.screen = 'comic';
    this.game = null;
    this.comic = {
      entry, data, frames, onDone,
      initial: (data.initialTimer !== undefined && data.initialTimer !== null) ? Math.max(0, +data.initialTimer) : 1.0,
      t: 0, cur: 0, started: false, rdyToClose: false, revealedAll: false
    };
    this._fadeIn();
  };
  App.prototype._comicAdvance = function () {
    const c = this.comic;
    if (!c) return;
    if (!c.rdyToClose) {
      // reveal the whole page and show the close button (official first click)
      for (const fr of c.frames) { fr.visible = true; fr.anim = 1; fr.soundPlayed = true; fr.left = 0; }
      c.revealedAll = true;
      c.rdyToClose = true;
      Sound.sfx('menu_select', 0.35);
    } else {
      this._comicFinish();
    }
  };
  App.prototype._comicNext = function () { this._comicAdvance(); };
  App.prototype._comicFinish = function () {
    if (!this.comic) return;
    const cb = this.comic.onDone;
    this.comic = null;
    if (cb) cb(); else this.backToLevels();
  };
  App.prototype._continueAfter = function (ch, idx) {
    // advance to the next playable level in chapter entries, playing comics encountered on the way
    for (let i = idx + 1; i < ch.entries.length; i++) {
      const e = ch.entries[i];
      if (e.type === 'level') { this.startLevel(e.key); return; }
      if (e.type === 'comic') {
        this.playComic(e, () => this._continueAfter(ch, i));
        return;
      }
    }
    if (this.storyFlow && this._storyChainNext) {
      const sid = this._stageIdOfChapter && this._stageIdOfChapter('space', ch);
      if (sid) { this._storyChainNext(sid); return; }
    }
    this.backToLevels();
  };

  App.prototype.startLevel = function (key) {
    if (this._setDataset) this._setDataset('space');
    this.screen = 'game';
    this.game = new window.Game(this, key);
    this._fadeIn();
  };
  App.prototype.nextLevel = function (key) {
    for (const ch of D.chapters) {
      const idx = ch.entries.findIndex(e => e.type === 'level' && e.key === key);
      if (idx >= 0) { this._continueAfter(ch, idx); return; }
    }
    this.backToLevels();
  };
  App.prototype.backToLevels = function () {
    if (this.game) {
      const folder = this.game.key.split('/')[0];
      this._openLevels(folder);
    } else this.screen = 'menu';
    this.game = null;
  };
  App.prototype.showMenu = function () {
    this.screen = 'menu'; this.game = null; this.menuPanel = null; this.storyFlow = false;
    this.quitConfirm = false; this.quitConfirmed = false;
    if (this.welcome) { this.welcome.t = 0; this.welcome.fade = 1; }
    if (this._applyWelcomeSlide) this._applyWelcomeSlide();
    else Sound.playMusic('AB_space_theme');
    this._fadeIn();
  };
  App.prototype._openEpisodes = function (focusId) {
    if (this._setDataset) this._setDataset('space');
    this.storyFlow = false;
    this.screen = 'episodes';
    this.menuPanel = null; this.quitConfirm = false;
    this.chapterId = focusId || null;
    this.scroll = 0;
    let idx = D.chapters.findIndex(c => c.id === focusId);
    if (focusId && !EPISODE_SN[focusId]) idx = D.chapters.findIndex(c => c.id === 'bonus');
    if (idx < 0) idx = 0;
    this.epSel = idx; this.epPos = idx;
    this._fadeIn();
    Sound.playMusic('AB_space_theme');
  };
  App.prototype._openLevels = function (chapterId, fromStory) {
    if (this._setDataset) this._setDataset('space');
    if (typeof fromStory === 'boolean') this.storyFlow = fromStory;
    this.screen = 'levels';
    this.chapterId = chapterId;
    this.scroll = 0;
    this.lvPage = 0;
    this._fadeIn();
  };
  App.prototype._epMove = function (dir) {
    const n = D.chapters.length;
    for (let k = 0; k < n; k++) {
      this.epSel = (this.epSel + dir + n) % n;
      if (EPISODE_SN[D.chapters[this.epSel].id]) break;
    }
  };
  App.prototype._lvMove = function (dir) {
    const ch = D.chapters.find(c => c.id === this.chapterId) || D.chapters[0];
    const pages = Math.max(1, Math.ceil((ch.levels || []).length / 10));
    this.lvPage = (this.lvPage + dir + pages) % pages;
  };
  App.prototype._chapterTheme = function (ch) {
    if (!ch) return 'theme1';
    if (ch.id === 'dangerZone') return D.themes.themedanger ? 'themedanger' : 'theme1';
    if (ch.id === 'eggLevels' || ch.id === 'bonus') return D.themes.themeEggsteroid ? 'themeEggsteroid' : 'theme1';
    return D.themes[ch.id] ? ch.id : 'theme1';
  };

  App.prototype._bg = function (themeName) {
    if (this.bgCache[themeName]) return this.bgCache[themeName];
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const theme = D.themes[themeName] || {};
    let base = [18, 36, 72];
    if (Array.isArray(theme.skyColor) && theme.skyColor.length >= 3) base = theme.skyColor.slice(0, 3).map(v => v | 0);
    else if (theme.skyColor && typeof theme.skyColor === 'object') base = [theme.skyColor.r | 0, theme.skyColor.g | 0, theme.skyColor.b | 0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgb(${base[0]},${base[1]},${base[2]})`);
    g.addColorStop(1, `rgb(${(base[0] * 0.55) | 0},${(base[1] * 0.55) | 0},${(base[2] * 0.55) | 0})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const layers = theme.bgLayers || {};
    const items = Array.isArray(layers) ? layers.map((v, i) => [String(i + 1), v])
      : Object.keys(layers).map(k => [k, layers[k]]).sort((a, b) => (+a[0]) - (+b[0]));
    const ds = H / 768;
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
        // full-screen backdrop (moon / space / stars)
        const k = Math.max(W / r.w, H / r.h);
        ctx.drawImage(r.canvas, (W - r.w * k) / 2, 0, r.w * k, r.h * k);
      } else {
        // parallax strip (clouds / ground): tiled horizontally at its authored offsetY
        const sc = (+ly.scale || 1) * ds;
        const dw = r.w * sc, dh = r.h * sc;
        const y = (ly.offsetY === undefined ? 620 : +ly.offsetY) * ds;
        const ox = (+ly.offsetX || 0) * ds;
        for (let x = ((ox % dw) + dw) % dw - dw; x < W; x += dw) ctx.drawImage(r.canvas, x, y, dw, dh);
      }
    }
    this.bgCache[themeName] = c;
    return c;
  };

  /* --------------------------------------------------------------- update */
  App.prototype.update = function (dt) {
    this.time += dt;
    if (this.codexTutorial) this.codexTutorial.t += dt;
    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt);
    if (this.screen === 'dave' && this._updateDave) { this._updateDave(dt); return; }
    if (this.screen === 'lab' && this._updateLab) { this._updateLab(dt); return; }
    if (this.screen === 'cutscene') { if (this.cutscene) this.cutscene.update(dt); return; }
    if (this.screen === 'bridge') { if (this._updateBridge) this._updateBridge(dt); return; }
    if (this.screen === 'comic' && this.comic) {
      const c = this.comic;
      c.t += dt;
      if (!c.revealedAll) {
        if (!c.started) {
          if (c.t >= c.initial) {
            c.started = true;
            if (c.frames[0]) { c.frames[0].visible = true; c.frames[0].anim = 0; }
          }
        } else if (c.cur < c.frames.length) {
          const fr = c.frames[c.cur];
          if (fr.visible) {
            fr.anim = Math.min(1, fr.anim + dt / 0.3);
            if (fr.anim >= 1 && !fr.soundPlayed) {
              fr.soundPlayed = true;
              if (fr.f.sound) Sound.sfx(fr.f.sound, 0.5);
            }
            fr.left -= dt;
            if (fr.left <= 0) {
              if (c.cur + 1 < c.frames.length) {
                c.cur++;
                const nx = c.frames[c.cur];
                nx.visible = true; nx.anim = 0;
              } else {
                c.rdyToClose = true;
                Sound.sfx('menu_select', 0.3);
              }
            }
          }
        }
      }
      return;
    }
    if (this.screen === 'game' && this.game) this.game.update(dt);
    if (this.screen === 'episodes') {
      this.epPos += (this.epSel - this.epPos) * Math.min(1, dt * 10);
      if (Math.abs(this.epSel - this.epPos) < 0.002) this.epPos = this.epSel;
    }
    if (this.screen === 'menu') {
      if (this._updateWelcome) this._updateWelcome(dt);
      if (!this.welcome || this.welcome.phase === 'space') this._updateMenu(dt);
    }
  };

  /* Official main menu actions: mainMenuShotNextBird launches a small bird across the screen
     every 3.5s; mainMenuSpawnNextObject floats a new pig-bubble in every 3.75s. */
  App.prototype._updateMenu = function (dt) {
    // flying birds
    this.menuSpawn.bird -= dt;
    if (this.menuSpawn.bird <= 0) {
      this.menuSpawn.bird = 3.5;
      if (this.menuBirds.length < 6) {
        const sprs = ['BIRD_SPACE_RED_FLY_1', 'BIRD_SPACE_RED_FLY_2', 'BIRD_SPACE_RED_FLY_3'].filter(n => Bank.has(n));
        if (sprs.length) {
          const ys = [120, 470, 600];
          const y = ys[Math.floor(Math.random() * ys.length)] + (Math.random() * 60 - 30);
          this.menuBirds.push({
            spr: sprs[Math.floor(Math.random() * sprs.length)],
            x: -90, y, vx: 620 + Math.random() * 180, vy: (Math.random() - 0.5) * 110,
            sc: 0.24 + Math.random() * 0.05, ph: Math.random() * 6.28
          });
        }
      }
    }
    for (let i = this.menuBirds.length - 1; i >= 0; i--) {
      const b = this.menuBirds[i];
      b.x += b.vx * dt; b.y += b.vy * dt + Math.sin(this.time * 5 + b.ph) * 14 * dt;
      if (b.x > W + 110) this.menuBirds.splice(i, 1);
    }
    // floating pig bubbles
    this.menuSpawn.bubble -= dt;
    if (this.menuSpawn.bubble <= 0) {
      this.menuSpawn.bubble = 3.75;
      if (this.menuBubbles.length < 8) {
        const sprs = ['PIG_NORMAL_DEFAULT_BUBBLE', 'PIG_MOUSTACHE_DEFAULT_BUBBLE', 'PIG_HELMET_DEFAULT_BUBBLE'].filter(n => Bank.has(n));
        if (sprs.length) {
          const fromLeft = Math.random() < 0.5;
          const spr = sprs[Math.floor(Math.random() * sprs.length)];
          this.menuBubbles.push({
            spr, sc: 0.5 + Math.random() * 0.12,
            x: fromLeft ? -70 : W + 70,
            y: 100 + Math.random() * 420,
            vx: (fromLeft ? 1 : -1) * (26 + Math.random() * 22),
            vy: (Math.random() - 0.5) * 12, ph: Math.random() * 6.28
          });
        }
      }
    }
    for (let i = this.menuBubbles.length - 1; i >= 0; i--) {
      const b = this.menuBubbles[i];
      b.x += b.vx * dt; b.y += b.vy * dt + Math.sin(this.time * 1.1 + b.ph) * 4 * dt;
      if (b.x < -110 || b.x > W + 110) this.menuBubbles.splice(i, 1);
    }
    for (let i = this.menuPops.length - 1; i >= 0; i--) {
      const p = this.menuPops[i];
      p.t += dt;
      if (p.t >= p.life) this.menuPops.splice(i, 1);
    }
  };

  /* ----------------------------------------------------------------- draw */
  App.prototype.draw = function () {
    const ctx = this.ctx;
    this.buttons = [];
    if (this.screen === 'game' && this.game) {
      this.game.draw(ctx);
      this._drawFade(ctx);
      return;
    }
    if (this.screen === 'comic') { this._drawComic(ctx); this._drawFade(ctx); return; }
    if (this.screen === 'cutscene') { if (this._drawCutsceneScreen) this._drawCutsceneScreen(ctx); this._drawFade(ctx); return; }
    if (this.screen === 'bridge') { if (this._drawBridgeScreen) this._drawBridgeScreen(ctx); this._drawFade(ctx); return; }
    if (this.screen === 'entry') { if (this._drawEntry) this._drawEntry(ctx); }
    else if (this.screen === 'lobby') { if (this._drawLobby) this._drawLobby(ctx); }
    else if (this.screen === 'menu') { if (this._drawWelcome) this._drawWelcome(ctx); else this._drawSpaceWelcome(ctx); }
    else if (this.screen === 'episodes') this._drawEpisodes(ctx);
    else if (this.screen === 'story') { if (this._drawStory) this._drawStory(ctx); }
    else if (this.screen === 'c_episodes') { if (this._drawClassicEpisodes) this._drawClassicEpisodes(ctx); }
    else if (this.screen === 'c_levels') { if (this._drawClassicLevels) this._drawClassicLevels(ctx); }
    else if (this.screen === 's_episodes') { if (this._drawSeasonsEpisodes) this._drawSeasonsEpisodes(ctx); }
    else if (this.screen === 's_levels') { if (this._drawSeasonsLevels) this._drawSeasonsLevels(ctx); }
    else if (this.screen === 'v_episodes') { if (this._drawVerEpisodes) this._drawVerEpisodes(ctx); }
    else if (this.screen === 'v_levels') { if (this._drawVerLevels) this._drawVerLevels(ctx); }
    else if (this.screen === 'codex') { if (this._drawCodex) this._drawCodex(ctx); }
    else if (this.screen === 'dave') { if (this._drawDave) this._drawDave(ctx); }
    else if (this.screen === 'lab') { if (this._drawLab) this._drawLab(ctx); }
    else this._drawLevels(ctx);
    if ((this.screen === 'episodes' || this.screen === 'levels') && this._codexStoryPills) this._codexStoryPills(ctx, true);
    this._drawFade(ctx);
  };

  App.prototype._drawComic = function (ctx) {
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, W, H);
    const c = this.comic;
    if (!c) return;
    const easeOut = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
    for (const fr of c.frames) {
      if (!fr.visible || !fr.r) continue;
      const e = easeOut(fr.anim);
      const dx = fr.startX * (1 - e), dy = fr.startY * (1 - e);
      const sc = fr.sc + (1.5 - fr.sc) * (1 - e);
      const px = W / 2 + fr.offX + dx - fr.ax * sc;
      const py = H / 2 + fr.offY + dy - fr.ay * sc;
      ctx.drawImage(fr.r.canvas, px, py, fr.r.w * sc, fr.r.h * sc);
    }
    // official BTN_CHECK appears at the bottom-right of the assembled comic page
    if (c.rdyToClose && Bank.has('BTN_CHECK')) {
      const pulse = 1 + 0.05 * Math.sin(this.time * 6);
      Bank.draw(ctx, 'BTN_CHECK', W / 2 + 276, H / 2 + 222, 0, 0.8 * pulse);
    }
  };

  App.prototype._iconButton = function (ctx, x, y, r, sprite, cb) {
    ctx.fillStyle = 'rgba(20,40,70,0.85)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (sprite && Bank.has(sprite)) Bank.draw(ctx, sprite, x, y, 0, (r * 1.2) / 46);
    this.buttons.push({ x: x - r, y: y - r, w: r * 2, h: r * 2, cb: cb });
  };

  /* Official PC main menu (menus_space/main_menu.lua + actions.lua mainMenu actions):
     theme1 background, MAIN_MENU_LOGO top-centre, BUTTON_PLAY at (0.5W, 0.555H),
     bottom-left BTN_EXIT (quit confirm), bottom-right BTN_OPTIONS (gear + slider) and
     BTN_VIDEO (trailer / help flag). Small menu birds fly across every 3.5s and pig
     bubbles drift in every 3.75s (tap to pop). */
  App.prototype._menuRound = function (ctx, name, cx, cy, s, cb) {
    const r = Bank.getSprite(name);
    if (!r) return;
    const hw = r.w * s / 2, hh = r.h * s / 2;
    const hov = this._hover(cx - hw, cy - hh, hw * 2, hh * 2);
    Bank.draw(ctx, name, cx, cy, 0, s * (1 + 0.07 * hov));
    if (cb) this.buttons.push({ x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2, cb });
  };

  App.prototype._drawSpaceWelcome = function (ctx) {
    const ws = H / 768;
    const t = this.time;
    const mpx = this._mx >= 0 ? (this._mx - W / 2) * 0.12 : 0;
    const mpy = this._my >= 0 ? (this._my - H / 2) * 0.08 : 0;
    if (window.ThemeBG) window.ThemeBG.draw(ctx, 'theme1', t, { x: mpx, y: mpy });
    else ctx.drawImage(this._bg('theme1'), 0, 0);
    if (this.quitConfirmed) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff'; ctx.font = 'bold 30px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillText('Thanks for playing! You can close this tab now.', W / 2, H / 2);
      ctx.textAlign = 'left';
      return;
    }
    // floating pig bubbles (official mainMenuSpawnNextObject); tap to pop
    for (let i = this.menuBubbles.length - 1; i >= 0; i--) {
      const b = this.menuBubbles[i];
      if (!Bank.has(b.spr)) continue;
      const r = Bank.getSprite(b.spr);
      const wob = Math.sin(t * 1.6 + b.ph) * 4;
      const sc = b.sc * (1 + 0.02 * Math.sin(t * 1.3 + b.ph));
      Bank.draw(ctx, b.spr, b.x, b.y + wob, Math.sin(t * 0.8 + b.ph) * 0.05, sc);
      const rr = (r ? Math.max(r.w, r.h) * 0.5 : 60) * sc * 0.86;
      this.buttons.push({
        x: b.x - rr, y: b.y + wob - rr, w: rr * 2, h: rr * 2,
        cb: () => {
          this.menuPops.push({ x: b.x, y: b.y + wob, t: 0, life: 0.45 });
          Sound.sfx('bubble_break', 0.45);
          const idx = this.menuBubbles.indexOf(b);
          if (idx >= 0) this.menuBubbles.splice(idx, 1);
        }
      });
    }
    for (const p of this.menuPops) {
      const k = Math.min(1, p.t / p.life);
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = 'rgba(200,240,255,0.95)'; ctx.lineWidth = 3 * (1 - k) + 1;
      for (let a = 0; a < 6; a++) {
        const ang = a * Math.PI / 3 + p.t * 3;
        const rad = 10 + k * 46;
        ctx.beginPath(); ctx.arc(p.x + Math.cos(ang) * rad, p.y + Math.sin(ang) * rad, 4 + 6 * (1 - k), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    // small birds flying across the screen (official mainMenuShotNextBird)
    for (const b of this.menuBirds) {
      if (!Bank.has(b.spr)) continue;
      Bank.draw(ctx, b.spr, b.x, b.y, Math.atan2(b.vy, b.vx) * 0.6 + Math.sin(t * 4 + b.ph) * 0.08, b.sc);
    }
    // logo
    if (Bank.has('MAIN_MENU_LOGO')) Bank.draw(ctx, 'MAIN_MENU_LOGO', W / 2, 74, 0, 0.78);
    else {
      ctx.fillStyle = '#ffe680'; ctx.font = 'bold 64px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('ANGRY BIRDS SPACE', W / 2, 90);
    }
    // asteroid PLAY button at the official position (x = W*0.5, y = H*0.555)
    const px = W / 2, py = H * 0.555;
    const pr = { x: px - 82, y: py - 82, w: 164, h: 164 };
    const hovP = this._hover(pr.x, pr.y, pr.w, pr.h);
    if (typeof ctx.createRadialGradient === 'function') {
      const gr = ctx.createRadialGradient(px, py, 20, px, py, 150);
      const ga = 0.10 + 0.06 * Math.sin(t * 2.2);
      gr.addColorStop(0, `rgba(180,235,140,${ga + 0.06 * hovP})`);
      gr.addColorStop(1, 'rgba(120,200,90,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(px, py, 150, 0, Math.PI * 2); ctx.fill();
    }
    const psc = 0.78 * (1 + 0.025 * Math.sin(t * 2.3) + 0.05 * hovP);
    if (Bank.has('BUTTON_PLAY')) Bank.draw(ctx, 'BUTTON_PLAY', px, py, Math.sin(t * 0.9) * 0.02, psc);
    else if (Bank.has('BUTTON_SPACE_PLAY')) Bank.draw(ctx, 'BUTTON_SPACE_PLAY', px, py, 0, psc * 0.72);
    else { ctx.fillStyle = '#4c9a2a'; ctx.beginPath(); ctx.ellipse(px, py, 110, 70, 0, 0, Math.PI * 2); ctx.fill(); }
    this.buttons.push({ x: pr.x, y: pr.y, w: pr.w, h: pr.h, cb: () => { Sound.sfx('launch', 0.3); this._openEpisodes(null); } });
    // official corner buttons: BTN_EXIT (bottom-left), BTN_OPTIONS + BTN_VIDEO (bottom-right)
    const bs = ws * 0.80;
    this._menuRound(ctx, 'BTN_EXIT', 40, H - 43, bs, () => {
      this.menuPanel = null; this.quitConfirm = true; Sound.sfx('menu_select', 0.3);
    });
    this._menuRound(ctx, 'BTN_OPTIONS', W - 131, H - 43, bs, () => {
      this.menuPanel = this.menuPanel === 'options' ? null : 'options'; Sound.sfx('menu_select', 0.25);
    });
    this._menuRound(ctx, 'BTN_VIDEO', W - 38, H - 43, bs, () => {
      this.menuPanel = this.menuPanel === 'help' ? null : 'help'; Sound.sfx('menu_select', 0.25);
    });
    // options slider stacked above the gear (sound / fullscreen / about)
    if (this.menuPanel === 'options') {
      this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => { this.menuPanel = null; } });
      const items = [
        [Sound.enabled ? 'BTN_SFX_SMALL' : 'BTN_SFX_OFF_SMALL', () => { Sound.toggle(); }],
        ['BTN_FULL_SCREEN', () => {
          try {
            if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
            else document.exitFullscreen && document.exitFullscreen();
          } catch (e) { }
        }],
        ['BTN_ABOUT_SMALL', () => { this.menuPanel = 'help'; }]
      ];
      items.forEach(([nm, cb], i) => {
        if (!Bank.has(nm)) return;
        this._menuRound(ctx, nm, W - 131, H - 43 - 76 * (i + 1), bs * 0.86, cb);
      });
    }
    if (this.menuPanel === 'help') this._drawMenuPanel(ctx);
    // quit confirmation dialog (official PC exit prompt)
    if (this.quitConfirm) {
      this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => { } });
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
      const pw = 600, ph = 230, x = (W - pw) / 2, y = (H - ph) / 2;
      ctx.fillStyle = '#1d4f86'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
      window.roundRect(ctx, x, y, pw, ph, 26); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff'; ctx.font = '900 27px "Arial Black", Arial, sans-serif';
      ctx.fillText('ARE YOU SURE YOU WANT TO QUIT?', W / 2, y + 84);
      ctx.textAlign = 'left';
      this._menuRound(ctx, 'BTN_CHECK', W / 2 + 72, y + ph - 50, 0.66, () => {
        Sound.sfx('menu_select', 0.35);
        this.quitConfirm = false;
        this.quitConfirmed = true;
        try { window.close(); } catch (e) { }
      });
      this._menuRound(ctx, 'BTN_X', W / 2 - 72, y + ph - 50, 0.66, () => {
        Sound.sfx('menu_select', 0.3);
        this.quitConfirm = false;
      });
    }
  };

  App.prototype._drawMenuPanel = function (ctx) {
    const pw = 640, ph = 470, x = (W - pw) / 2, y = (H - ph) / 2;
    ctx.fillStyle = 'rgba(10,22,44,0.94)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    window.roundRect(ctx, x, y, pw, ph, 18); ctx.fill(); ctx.stroke();
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => { this.menuPanel = null; } });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe680'; ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillText('HOW TO PLAY', W / 2, y + 46);
    const lines = [
      'Drag the bird on the slingshot to launch',
      'Tap / Space in flight — or tap a bubble to pop it',
      'Some birds freeze pigs and blocks; frozen pigs shatter',
      'Pigs in outer space freeze without a bubble around them',
      'Right or middle drag: pan  ·  WASD: move camera',
      'Wheel: zoom at cursor  ·  C: reset view',
      'R: restart  ·  ESC: pause / resume'
    ];
    ctx.font = 'bold 20px "Arial", sans-serif'; ctx.fillStyle = '#ffffff';
    lines.forEach((s, i) => ctx.fillText(s, W / 2, y + 106 + i * 42));
    ctx.font = '15px "Arial", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('Fan recreation of Angry Birds Space 1.4.1 PC · original assets © Rovio Entertainment', W / 2, y + ph - 32);
    ctx.textAlign = 'left';
  };

  App.prototype._totalLevels = function () {
    let n = 0; for (const c of D.chapters) n += c.levels.length; return n;
  };

  const EPISODE_SN = { theme1: 1, theme2: 2, theme3: 3, theme4: 4, theme5: 5, theme6: 6, bonus: 7, dangerZone: 8 };
  const LEVEL_SCENE_BY_CHAPTER = { theme1: 'theme1', theme2: 'theme2', theme3: 'theme3', theme4: 'theme4', theme5: 'theme5', theme6: 'theme6', dangerZone: 'dangerZone', bonus: 'bonus' };

  /* Official EpisodeSelection scene (level JSON EpisodeSelection.json): every episode planet with
     its official decorations (plants, pigs, pipes, signs, buttons). The camera pans to the selected
     planet like the original map. */
  App.prototype._episodeSceneButton = function (chId) {
    const P = MenuScene.parse('EpisodeSelection');
    if (!P) return null;
    const sn = EPISODE_SN[chId];
    if (!sn) return null;
    for (const it of P.items) if (it.isEpisode && it.sn === sn) return it;
    return null;
  };

  App.prototype._drawEpisodes = function (ctx) {
    const ws = H / 768;
    const t = this.time;
    const mpx = this._mx >= 0 ? (this._mx - W / 2) * 0.12 : 0;
    const mpy = this._my >= 0 ? (this._my - H / 2) * 0.08 : 0;
    if (window.ThemeBG) window.ThemeBG.draw(ctx, 'theme1', t, { x: mpx, y: mpy });
    else ctx.drawImage(this._bg('theme1'), 0, 0);
    const P = MenuScene.parse('EpisodeSelection');
    if (!P) return;
    const chs = D.chapters;
    const selIdx = Math.max(0, Math.min(chs.length - 1, Math.round(this.epPos)));
    const selCh = chs[selIdx] || chs[0];
    const selBtn = this._episodeSceneButton(selCh.id);
    const zoom = Math.max(0.3, P.cam.zoom);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const it of P.items) {
      if (!it.isEpisode) continue;
      if (it.x < minX) minX = it.x; if (it.x > maxX) maxX = it.x;
      if (it.y < minY) minY = it.y; if (it.y > maxY) maxY = it.y;
    }
    let tx = selBtn ? selBtn.x : P.cam.x;
    let ty = selBtn ? selBtn.y : P.cam.y;
    tx = Math.max(minX - 120, Math.min(maxX + 120, tx));
    ty = Math.max(minY - 90, Math.min(maxY + 90, ty));
    if (!this.epCam) this.epCam = { x: tx, y: ty };
    this.epCam.x += (tx - this.epCam.x) * 0.12;
    this.epCam.y += (ty - this.epCam.y) * 0.12;
    const cam = { x: this.epCam.x, y: this.epCam.y, zoom };
    // glow behind the selected planet
    if (selBtn) {
      const gx = (selBtn.x - cam.x) * zoom + W / 2, gy = (selBtn.y - cam.y) * zoom + H / 2;
      const sprR = selBtn.spr && Bank.has(selBtn.spr) ? Bank.getSprite(selBtn.spr) : null;
      const rad = (sprR ? Math.max(sprR.w, sprR.h) * 0.5 : 120) * (selBtn.df.scale || 1) * zoom;
      const gr = ctx.createRadialGradient(gx, gy, rad * 0.3, gx, gy, rad * 1.4);
      const ga = 0.18 + 0.08 * Math.sin(t * 2.2);
      gr.addColorStop(0, `rgba(255,240,170,${ga})`);
      gr.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(gx, gy, rad * 1.4, 0, Math.PI * 2); ctx.fill();
    }
    MenuScene.draw(ctx, 'EpisodeSelection', cam, { t });
    // selected score box + clickable episode planets
    for (const it of P.items) {
      if (!it.isEpisode) continue;
      let chIdx = -1;
      for (let i = 0; i < chs.length; i++) if (EPISODE_SN[chs[i].id] === it.sn) { chIdx = i; break; }
      if (chIdx < 0) continue;
      const sx = (it.x - cam.x) * zoom + W / 2, sy = (it.y - cam.y) * zoom + H / 2;
      const sprR = it.spr && Bank.has(it.spr) ? Bank.getSprite(it.spr) : null;
      const rad = (sprR ? Math.max(sprR.w, sprR.h) * 0.5 : 110) * (it.df.scale || 1) * zoom;
      const selected = chIdx === selIdx;
      if (selected) {
        const ch = chs[chIdx];
        const bs = 0.84 * Math.min(1.15, Math.max(0.72, rad / 145));
        const by = Math.min(H - 104, sy + rad * 0.62);
        if (Bank.has('SCORE_BOX_NORMAL')) Bank.draw(ctx, 'SCORE_BOX_NORMAL', sx, by, 0, bs);
        let sum = 0, stars = 0;
        for (const key of ch.levels) { const r = this.save[key] || {}; sum += (r.score || 0); stars += (r.stars || 0); }
        const k = bs / 0.84;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `bold ${Math.round(12 * k)}px "Arial Black", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fillText('SCORE', sx - 54 * k, by - 13 * k);
        ctx.font = `900 ${Math.round(22 * k)}px "Arial Black", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(sum), sx - 54 * k, by + 13 * k);
        if (Bank.has('SCORE_BOX_STAR')) Bank.draw(ctx, 'SCORE_BOX_STAR', sx + 30 * k, by - 13 * k, 0, 1.1 * k);
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(22 * k)}px "Arial Black", "Microsoft YaHei", sans-serif`;
        ctx.fillText(stars + '/' + (ch.levels.length * 3), sx + 56 * k, by + 13 * k);
        ctx.textAlign = 'left';
      }
      if (sx > -rad && sx < W + rad && sy > -rad && sy < H + rad) {
        const rr = rad * 0.85;
        this.buttons.push({
          x: sx - rr, y: sy - rr, w: rr * 2, h: rr * 2,
          cb: () => {
            if (selected) { Sound.sfx('launch', 0.25); this._openLevels(chs[chIdx].id); }
            else { this.epSel = chIdx; Sound.sfx('menu_select', 0.3); }
          }
        });
      }
    }
    // bottom nav: back button + prev / dots / next
    const bs = ws * 0.66, navY = H - 44;
    const drawNav = (name, x, y, cb) => {
      const r = Bank.getSprite(name);
      const hw = (r ? r.w : 99) * bs / 2, hh = (r ? r.h : 103) * bs / 2;
      const hov = this._hover(x - hw, y - hh, hw * 2, hh * 2);
      if (r) Bank.draw(ctx, name, x, y, 0, bs * (1 + 0.07 * hov));
      this.buttons.push({ x: x - hw, y: y - hh, w: hw * 2, h: hh * 2, cb });
    };
    const eps = [];
    for (let i = 0; i < chs.length; i++) if (EPISODE_SN[chs[i].id]) eps.push(i);
    drawNav('BTN_BACK', 44, navY, () => { this.screen = 'menu'; this.menuPanel = null; Sound.playMusic('AB_space_theme'); });
    drawNav('BTN_ARROW_LEFT', W / 2 - 78, navY, () => this._epMove(-1));
    drawNav('BTN_ARROW_RIGHT', W / 2 + 78, navY, () => this._epMove(1));
    for (let j = 0; j < eps.length; j++) {
      const dot = eps[j] === selIdx ? 'ICON_DOT_1' : 'ICON_DOT_2';
      if (Bank.has(dot)) Bank.draw(ctx, dot, W / 2 + (j - (eps.length - 1) / 2) * 22, navY, 0, 1.3);
    }
  };

  /* Official LevelSelection scenes (themeN/LevelSelection.json): planets, terrain, plants, pigs,
     bubbles, comic TV, eggsteroid and level nodes with live star bars. */
  App.prototype._drawLevels = function (ctx) {
    const ws = H / 768;
    const t = this.time;
    const ch = D.chapters.find(c => c.id === this.chapterId) || D.chapters[0];
    const mpx = this._mx >= 0 ? (this._mx - W / 2) * 0.12 : 0;
    const mpy = this._my >= 0 ? (this._my - H / 2) * 0.08 : 0;
    const levels = ch.levels || [];
    const sceneKey = LEVEL_SCENE_BY_CHAPTER[ch.id];
    const P = sceneKey ? MenuScene.parse(sceneKey) : null;
    const theme = (P && D.themes[P.theme]) ? P.theme : this._chapterTheme(ch);
    if (window.ThemeBG) window.ThemeBG.draw(ctx, theme, t, { x: mpx, y: mpy });
    else ctx.drawImage(this._bg(theme), 0, 0);

    let pages = 1, page = 0;
    if (P) {
      const allLv = P.items.filter(it => it.isLevel || it.isBonus);
      allLv.sort((a, b) => (a.sn || 0) - (b.sn || 0));
      const B = allLv.length || 1;
      const reuse = B < 20; // bonus scene: 9 buttons reused across pages for 18 bonus levels
      const perPage = reuse ? B : 10;
      pages = Math.max(1, Math.ceil(levels.length / perPage));
      page = Math.max(0, Math.min(pages - 1, this.lvPage || 0));
      this.lvPage = page;
      const off = (!reuse && allLv.length && allLv[0].sn === 2) ? 2 : (allLv.length && allLv[0].sn === 1 ? 1 : 0);
      const levelOf = (it) => reuse ? (page * B + allLv.indexOf(it)) : ((it.sn || 0) - off);
      let cx = P.cam.x, cy = P.cam.y;
      if (!reuse) {
        const cur = allLv.filter(it => { const li = levelOf(it); return li >= page * 10 && li < page * 10 + 10; });
        if (cur.length) {
          let sx = 0, sy = 0;
          for (const it of cur) { sx += it.x; sy += it.y; }
          cx = sx / cur.length; cy = sy / cur.length;
        }
      }
      const zoom = Math.max(0.32, P.cam.zoom);
      const halfW = W / 2 / zoom, halfH = H / 2 / zoom;
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (const it of P.items) {
        if (it.x < minX) minX = it.x; if (it.x > maxX) maxX = it.x;
        if (it.y < minY) minY = it.y; if (it.y > maxY) maxY = it.y;
      }
      cx = Math.max(minX + halfW - 260, Math.min(maxX - halfW + 260, cx));
      cy = Math.max(minY + halfH - 220, Math.min(maxY - halfH + 220, cy));
      const ck = ch.id + '|' + page;
      if (!this.lvCam || this.lvCam.key !== ck) this.lvCam = { key: ck, x: cx, y: cy };
      this.lvCam.x += (cx - this.lvCam.x) * 0.14;
      this.lvCam.y += (cy - this.lvCam.y) * 0.14;
      const cam = { x: this.lvCam.x, y: this.lvCam.y, zoom };
      const w2s = (wx, wy) => [(wx - cam.x) * zoom + W / 2, (wy - cam.y) * zoom + H / 2];
      // scene decorations (level nodes + star bars are drawn below with live save data)
      MenuScene.draw(ctx, sceneKey, cam, { t, skip: (it) => it.isLevel || it.isBonus || it.isStars });
      // scene shortcuts: comic TV, eggsteroid, feather bonus
      const comicEntries = (ch.entries || []).filter(e => e.type === 'comic');
      const sceneComics = P.items.filter(it => it.isComic).sort((a, b) => (a.sn || 0) - (b.sn || 0));
      const comicIndex = {};
      sceneComics.forEach((it, i) => { comicIndex[it.name] = i; });
      for (const it of P.items) {
        if (!(it.isComic || it.isEgg || it.isFeather)) continue;
        const [sx, sy] = w2s(it.x, it.y);
        if (sx < -160 || sx > W + 160 || sy < -160 || sy > H + 160) continue;
        const spr = it.spr && Bank.has(it.spr) ? Bank.getSprite(it.spr) : null;
        const rr = (spr ? Math.max(spr.w, spr.h) * 0.5 : 45) * (it.df.scale || 1) * zoom * 1.06;
        let cb = null;
        if (it.isComic) {
          const ce = comicEntries[Math.min(comicIndex[it.name] || 0, Math.max(0, comicEntries.length - 1))];
          if (ce) cb = () => this.playComic(ce, () => this._openLevels(ch.id));
        } else if (it.isEgg) {
          if (ch.id !== 'eggLevels') cb = () => this._openLevels('eggLevels');
        } else if (it.isFeather) {
          cb = () => this._openLevels('eggLevels');
        }
        if (cb) this.buttons.push({ x: sx - rr, y: sy - rr, w: rr * 2, h: rr * 2, cb });
      }
      // custom level nodes with official hover / number label / live star bar
      for (const it of allLv) {
        const li = levelOf(it);
        if (li < 0 || li >= levels.length) continue;
        if (!reuse && (li < page * 10 || li >= page * 10 + 10)) continue;
        const key = levels[li];
        const [sx0, sy0] = w2s(it.x, it.y);
        const spr = it.spr && Bank.has(it.spr) ? Bank.getSprite(it.spr) : null;
        const scBase = (it.df.scale || 1) * zoom;
        const rr = (spr ? Math.max(spr.w, spr.h) * 0.5 : 70) * scBase;
        if (sx0 < -rr * 1.6 || sx0 > W + rr * 1.6 || sy0 < -rr * 1.6 || sy0 > H + rr * 1.6) continue;
        const bob = Math.sin(t * 1.8 + li * 0.7) * 2.5;
        const sy = sy0 + bob;
        const hov = spr ? (this._mx >= sx0 - rr && this._mx <= sx0 + rr && this._my >= sy - rr && this._my <= sy + rr) : false;
        const sc = scBase * (1 + 0.1 * (hov ? 1 : 0) + 0.012 * Math.sin(t * 2.2 + li * 0.9));
        if (spr) Bank.draw(ctx, it.spr, sx0, sy - (hov ? 3 : 0), (it.a || 0) + Math.sin(t * 0.8 + li) * 0.025, sc);
        else { ctx.fillStyle = '#c97a2b'; ctx.beginPath(); ctx.arc(sx0, sy, rr, 0, Math.PI * 2); ctx.fill(); }
        // level number
        const fs = Math.max(12, Math.round((spr ? Math.min(spr.w, spr.h) : 60) * scBase * 0.46));
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `900 ${fs}px "Arial Black", "Microsoft YaHei", sans-serif`;
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, fs * 0.18);
        ctx.strokeStyle = 'rgba(40,20,10,0.92)';
        ctx.strokeText(String(li + 1), sx0, sy - fs * 0.06 - (hov ? 3 : 0));
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(li + 1), sx0, sy - fs * 0.06 - (hov ? 3 : 0));
        ctx.textAlign = 'left';
        // live star bar at the official stars anchor of this button
        const rec = this.save[key] || { stars: 0 };
        const starName = 'BUTTON_LEVEL_STAR_' + Math.max(0, Math.min(3, rec.stars || 0));
        const stIt = P.starsFor[it.name] ? P.byName[P.starsFor[it.name]] : null;
        if (Bank.has(starName)) {
          if (stIt) {
            const ss = w2s(stIt.x, stIt.y);
            Bank.draw(ctx, starName, ss[0], ss[1] + bob * 0.5, 0, (stIt.df.scale || 1) * zoom);
          } else {
            Bank.draw(ctx, starName, sx0, sy + rr * 0.9, 0, zoom * 1.5);
          }
        }
        if (this._drawLevelCardBadge) this._drawLevelCardBadge(ctx, sx0 + rr * 0.78, sy - rr * 0.78, Math.max(24, rr * 0.62), key, !!(rec && rec.stars > 0));
        this.buttons.push({ x: sx0 - rr, y: sy - rr, w: rr * 2, h: rr * 2, cb: () => this.startLevel(key) });
      }
    } else {
      // chapters without a dedicated scene (Eggsteroids, Feathers): classic planet-node grid
      const pages2 = Math.max(1, Math.ceil(levels.length / 10));
      page = Math.max(0, Math.min(pages2 - 1, this.lvPage || 0));
      this.lvPage = page; pages = pages2;
      const nodeSpr = LEVEL_NODE_SPRITES[ch.id] || 'BUTTON_LEVEL_THEME_1';
      const isDanger = nodeSpr === 'BUTTON_LEVEL_DANGER_1';
      const nodeScale = isDanger ? 0.48 : 0.86;
      for (let k = 0; k < 10; k++) {
        const idx = page * 10 + k;
        if (idx >= levels.length) break;
        const key = levels[idx];
        const [x, y0] = LEVEL_SLOTS[k];
        const y = y0 + Math.sin(t * 1.8 + k * 0.75) * 3;
        const rec = this.save[key] || { stars: 0, score: 0 };
        const hov = this._hover(x - 46, y - 46, 92, 92);
        if (Bank.has(nodeSpr)) Bank.draw(ctx, nodeSpr, x, y - hov * 3, Math.sin(t * 0.8 + k) * 0.03, nodeScale * (1 + 0.09 * hov + 0.015 * Math.sin(t * 2.2 + k * 0.9)));
        else { ctx.fillStyle = '#c97a2b'; ctx.beginPath(); ctx.arc(x, y, 42, 0, Math.PI * 2); ctx.fill(); }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `900 ${isDanger ? 22 : 24}px "Arial Black", "Microsoft YaHei", sans-serif`;
        ctx.lineJoin = 'round'; ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(40,20,10,0.9)';
        ctx.strokeText(String(idx + 1), x, y - 2 - hov * 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(idx + 1), x, y - 2 - hov * 3);
        const bar = 'BUTTON_LEVEL_STAR_' + Math.max(0, Math.min(3, rec.stars || 0));
        if (Bank.has(bar)) Bank.draw(ctx, bar, x, y + 54 - hov * 3, 0, 0.82);
        ctx.textAlign = 'left';
        if (this._drawLevelCardBadge) this._drawLevelCardBadge(ctx, x + 34, y - 36, 26, key, !!(rec && rec.stars > 0));
        this.buttons.push({ x: x - 46, y: y - 46, w: 92, h: 104, cb: () => this.startLevel(key) });
      }
    }
    // bottom nav: back button + prev / dots / next page
    const bs = ws * 0.66, navY = H - 44;
    const drawNav = (name, x, y, cb, dim) => {
      const r = Bank.getSprite(name);
      const hw = (r ? r.w : 99) * bs / 2, hh = (r ? r.h : 103) * bs / 2;
      const hov = this._hover(x - hw, y - hh, hw * 2, hh * 2);
      if (r) Bank.draw(ctx, name, x, y, 0, bs * (1 + 0.07 * hov), dim ? 0.35 : 1);
      if (!dim) this.buttons.push({ x: x - hw, y: y - hh, w: hw * 2, h: hh * 2, cb });
    };
    drawNav('BTN_BACK', 44, navY, () => this._openEpisodes(ch.id));
    drawNav('BTN_ARROW_LEFT', W / 2 - 78, navY, () => this._lvMove(-1), pages <= 1);
    drawNav('BTN_ARROW_RIGHT', W / 2 + 78, navY, () => this._lvMove(1), pages <= 1);
    for (let i = 0; i < pages; i++) {
      const dot = i === this.lvPage ? 'ICON_DOT_1' : 'ICON_DOT_2';
      if (Bank.has(dot)) Bank.draw(ctx, dot, W / 2 + (i - (pages - 1) / 2) * 22, navY, 0, 1.3);
    }
    ctx.textAlign = 'left';
  };

  App.prototype._hover = function (x, y, w, h) {
    return this._mx >= x && this._mx <= x + w && this._my >= y && this._my <= y + h;
  };
  App.prototype._trackMouse = function () {
    const c = this.canvas;
    c.addEventListener('mousemove', (ev) => {
      const [x, y] = this._pos(ev);
      this._mx = x; this._my = y;
    });
  };

  window.App = App;

  /* ----------------------------------------------------------------- boot */
  function boot() {
    const pct = document.getElementById('loadpct');
    const loading = document.getElementById('loading');
    if (!D || !Bank || !Sound || !window.Box2D || !window.Game) {
      if (loading) loading.textContent = '加载失败: 缺少游戏脚本（请刷新页面或检查本地服务器）';
      return;
    }
    const loadClassic = () => {
      if (window.CLASSIC_DATA && Bank.loadClassic) return Bank.loadClassic((p) => { if (pct) pct.textContent = Math.round(40 + p * 35) + '%'; });
      return Promise.resolve();
    };
    const loadSeasons = () => {
      if (window.SEASONS_DATA && Bank.loadSeasons) return Bank.loadSeasons((p) => { if (pct) pct.textContent = Math.round(75 + p * 25) + '%'; });
      return Promise.resolve();
    };
    Bank.load((p) => { if (pct) pct.textContent = Math.round(p * 40) + '%'; }).then(loadClassic).then(loadSeasons).then(() => {
      try {
        if (loading) loading.style.display = 'none';
        const app = new App();
        app._trackMouse();
        window.app = app;
        setTimeout(() => { if (app._maybeDaveIntro) app._maybeDaveIntro(); }, 600);
        let last = performance.now(), acc = 0;
        const step = 1 / 60;
        function frame(now) {
          const dt = Math.min(0.1, (now - last) / 1000);
          last = now;
          acc += dt;
          let guard = 0;
          while (acc >= step && guard < 6) { app.update(step); acc -= step; guard++; }
          if (acc > step) acc = 0;
          app.draw();
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      } catch (err) {
        if (loading) { loading.style.display = ''; loading.textContent = '启动失败: ' + (err && err.message ? err.message : err); }
        console.error(err);
      }
    }).catch((err) => {
      if (loading) { loading.style.display = ''; loading.textContent = '资源加载失败: ' + (err && err.message ? err.message : err); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
