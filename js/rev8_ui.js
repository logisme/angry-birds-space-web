/* REV8 UI — Angry Birds themed entry/Dave screens, multi-version bird codex, story-chain fixes. */
(function () {
  'use strict';
  const App = window.App, Bank = window.SpriteBank, Sound = window.Sound;
  const W = 1280, H = 720;
  if (!App) return;

  /* ---------------------------------------------------------------- helpers */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); window.roundRectPath(ctx, x, y, w, h, r); }
  function rf(ctx, x, y, w, h, r, fill, stroke, lw) {
    rr(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let cur = '';
      for (const ch of para) {
        if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch;
      }
      out.push(cur);
    }
    return out;
  }
  function strokeText(ctx, txt, x, y, font, fill, stroke, lw, align) {
    ctx.save();
    ctx.font = font; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (stroke) { ctx.lineWidth = lw || 6; ctx.strokeStyle = stroke; ctx.strokeText(txt, x, y); }
    ctx.fillStyle = fill; ctx.fillText(txt, x, y);
    ctx.restore();
  }
  function fitFont(ctx, txt, maxW, size, weight, family) {
    let s = size;
    const fam = family || '"Arial Black", Impact, "Microsoft YaHei", sans-serif';
    ctx.font = (weight || '900') + ' ' + s + 'px ' + fam;
    while (ctx.measureText(txt).width > maxW && s > 10) { s -= 1; ctx.font = (weight || '900') + ' ' + s + 'px ' + fam; }
    return s;
  }
  function drawCover(ctx, img, ax, ay, aw, ah) {
    if (!img) return;
    const k = Math.max(aw / img.width, ah / img.height);
    const dw = img.width * k, dh = img.height * k;
    ctx.drawImage(img, ax + (aw - dw) / 2, ay + (ah - dh) / 2, dw, dh);
  }

  /* ---------------------------------------------------------------- lazy dataset loading guard
     Rio / Star Wars / Star Wars II artwork preloads in the background. Sprites requested before their
     dataset finished loading used to be negative-cached as null forever (blank thumbnails / logos even
     after loading completed). Never keep nulls for an unloaded lazy dataset, and purge null caches
     as soon as the dataset arrives. */
  function rev8PurgeNullCaches() {
    const Art = window.ClassicArt;
    if (Art) {
      for (const cn of ['_maskCache', '_bgCache', '_tintCache']) {
        const c = Art[cn];
        if (!c) continue;
        for (const k in c) if (!c[k]) delete c[k];
      }
    }
    if (Bank && Bank._dsFor) {
      for (const m of ['rio', 'sw', 'sw2']) {
        const ds = Bank._dsFor(m);
        if (!ds) continue;
        for (const mn of ['spriteCache', 'compCache']) {
          const mp = ds[mn];
          if (mp && mp.forEach) { for (const kv of mp) if (!kv[1]) mp.delete(kv[0]); }
        }
      }
    }
  }
  window._rev8PurgeNullCaches = rev8PurgeNullCaches;
  if (Bank && !Bank.__rev8NoNegCache) {
    Bank.__rev8NoNegCache = true;
    const origGetSprite = Bank.getSprite;
    Bank.getSprite = function (name) {
      const lazyUnloaded = !!(name && this.loadedModes && !this.loadedModes[this.mode]);
      const r = origGetSprite.call(this, name);
      if (!r && lazyUnloaded && this.spriteCache && this.spriteCache.delete) {
        if (this.spriteCache.get(name) === null) this.spriteCache.delete(name);
      }
      return r;
    };
    const origLoadMode = Bank.loadMode;
    if (origLoadMode) {
      Bank.loadMode = function (mode, onProgress) {
        return origLoadMode.call(this, mode, onProgress).then(() => {
          rev8PurgeNullCaches();
          try { if (window.app) window.app._miniCache = {}; } catch (e) {}
        });
      };
    }
  }
  const _r8InitWelcome = App.prototype._initWelcome;
  if (_r8InitWelcome) {
    App.prototype._initWelcome = function () {
      _r8InitWelcome.call(this);
      try { if (this._preloadVersions) this._preloadVersions(); } catch (e) {}
    };
  }

  /* =====================================================================================
     1. Angry Birds themed backdrop (replaces the PvZ yard everywhere: entry / Dave / lobby) */
  App.prototype._drawYardBG = function (ctx, t, opts) {
    opts = opts || {};
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    sky.addColorStop(0, '#4fb4f5'); sky.addColorStop(0.55, '#a8e0ff'); sky.addColorStop(1, '#fff3c4');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // sun
    ctx.fillStyle = 'rgba(255,246,180,0.28)'; ctx.beginPath(); ctx.arc(W - 170, 104, 108, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(W - 170, 104, 58, 0, 6.2832); ctx.fill();
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const c of [[230, 84, 1], [610, 116, 0.72], [1000, 70, 0.86], [1160, 198, 0.6]]) {
      const dx = Math.sin(t * 0.16 + c[0]) * 20;
      ctx.beginPath(); ctx.ellipse(c[0] + dx, c[1], 82 * c[2], 26 * c[2], 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(c[0] + 46 * c[2] + dx, c[1] - 17 * c[2], 50 * c[2], 25 * c[2], 0, 0, 6.2832); ctx.fill();
    }
    // far hills / islands
    ctx.fillStyle = '#8ad06e';
    ctx.beginPath(); ctx.ellipse(180, H * 0.78, 430, 150, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1040, H * 0.79, 520, 165, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#6fbc58';
    ctx.beginPath(); ctx.ellipse(640, H * 0.82, 420, 110, 0, 0, 6.2832); ctx.fill();
    // lawn
    const lawn = ctx.createLinearGradient(0, 500, 0, H);
    lawn.addColorStop(0, '#7fd455'); lawn.addColorStop(1, '#3b9432');
    ctx.fillStyle = lawn; ctx.fillRect(0, 506, W, H - 506);
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(0, 506, W, 10);
    ctx.strokeStyle = 'rgba(26,86,22,0.20)'; ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      const gx = 16 + i * 56, gy = 532 + (i % 4) * 30;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 4, gy - 12); ctx.moveTo(gx + 9, gy); ctx.lineTo(gx + 13, gy - 10); ctx.stroke();
    }
    if (opts.dim) { ctx.fillStyle = 'rgba(16,12,8,' + opts.dim + ')'; ctx.fillRect(0, 0, W, H); }
  };

  /* prettier hand-picked display themes for cards / banner panels */
  App.prototype._hubCardTheme = function (id) {
    if (id === 'rio') return 'theme4';           // beach volley scene
    if (id === 'seasons') return 'theme27';      // cherry blossom scene
    if (id === 'sw') return 'theme_bespin_clouds_1';
    if (id === 'sw2') return 'theme_naboo_surface_2';
    if (id === 'space') return 'theme1';
    const D = window.CLASSIC_DATA || {}; const c = (D.chapters || [])[0];
    return (c && c.pages && c.pages[0] && c.pages[0].theme) || 'theme1';
  };

  /* same miniature renderer as hub, but only caches once that dataset's images are really loaded
     (prevents blank cached thumbnails while Rio / Star Wars art is still preloading). */
  App.prototype._miniCanvas = function (mode, theme) {
    this._miniCache = this._miniCache || {};
    const SB = window.SpriteBank;
    const loaded = SB && SB.loadedModes && !['classic', 'space', 'seasons'].includes(mode) ? !!SB.loadedModes[mode] : true;
    const key = mode + '|' + (theme || '') + '|' + (loaded ? '1' : '0');
    if (this._miniCache[key]) return this._miniCache[key];
    const c = document.createElement('canvas');
    c.width = 320; c.height = 180;
    const cx = c.getContext('2d');
    if (!loaded) {
      // dataset still preloading: soft placeholder (key flips to |1 once loaded, so it will repaint)
      const g = cx.createLinearGradient(0, 0, 0, 180);
      g.addColorStop(0, '#27407a'); g.addColorStop(1, '#6c9ada');
      cx.fillStyle = g; cx.fillRect(0, 0, 320, 180);
      cx.fillStyle = 'rgba(255,255,255,0.9)';
      cx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillText('载入中…', 160, 90);
      this._miniCache[key] = c;
      return c;
    }
    try {
      this._withDataset(mode, () => {
        cx.save();
        cx.scale(320 / W, 180 / H);
        if (mode === 'space') {
          if (window.ThemeBG) { try { window.ThemeBG.draw(cx, theme || 'theme1', 1.2, { x: 0, y: 0 }); } catch (e) { cx.fillStyle = '#152552'; cx.fillRect(0, 0, W, H); } }
          else { const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1638'); g.addColorStop(1, '#2a4a8a'); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
        } else if (window.ClassicArt) {
          window.ClassicArt.drawBackdrop(cx, theme, { camX: 90, groundY: H * 0.84, zoom: H / 768, time: 1.2 });
          try { window.ClassicArt.drawGround(cx, theme, { x: 300, y: (H / 2 - H * 0.84) / (H / 768), zoom: H / 768 }); } catch (e) {}
        } else { cx.fillStyle = '#223a66'; cx.fillRect(0, 0, W, H); }
        cx.restore();
      });
    } catch (e) { cx.fillStyle = '#223a66'; cx.fillRect(0, 0, 320, 180); }
    this._miniCache[key] = c;
    return c;
  };

  /* =====================================================================================
     2. Unified entry — official Angry Birds welcome art as the full-screen background,
        a randomly picked official title logo + "杂交版" at the top, and Crazy Dave on the right. */
  const ENTRY_TITLES = [
    { key: 'classic', ver: 'classic', theme: null, logo: 'MENU_LOGO', title: 'ANGRY BIRDS', cn: '经典原版', cast: [{ mode: 'classic', sprite: 'BIRD_RED' }], c1: '#ffe066', c2: '#e8841a', groundY: 0.855 },
    { key: 'space', ver: 'space', theme: 'theme1', logo: 'MAIN_MENU_LOGO', title: 'ANGRY BIRDS SPACE', cn: '太空版', cast: [{ mode: 'space', sprite: 'BIRD_SPACE_RED_NORMAL' }], c1: '#8fd8ff', c2: '#2b6fe0', groundY: 0.84 },
    { key: 'seasons', ver: 'seasons', theme: 'theme27', logo: 'MENU_LOGO_H', title: 'ANGRY BIRDS SEASONS', cn: '四季版', cast: [{ mode: 'seasons', sprite: 'BIRD_RED' }], c1: '#b8ffd8', c2: '#1f9a74', groundY: 0.855 },
    { key: 'rio', ver: 'rio', theme: 'theme4', logo: 'MAIN_LOGO', title: 'ANGRY BIRDS RIO', cn: '里约版', cast: [{ mode: 'rio', def: 'R2_RedBird' }], c1: '#ffd27a', c2: '#e05a2a', groundY: 0.855 },
    { key: 'sw', ver: 'sw', theme: 'theme_bespin_clouds_1', logo: 'MAIN_MENU_LOGO', title: 'ANGRY BIRDS STAR WARS', cn: '星球大战版', cast: [{ mode: 'sw', def: 'RedBird_3' }], c1: '#ffe066', c2: '#2a8ad8', groundY: 0.84 },
    { key: 'sw2', ver: 'sw2', theme: 'theme_naboo_surface_2', logo: null, title: 'ANGRY BIRDS STAR WARS II', cn: '星球大战 II', cast: [{ mode: 'sw2', def: 'BirdYoda' }, { mode: 'sw2', def: 'PigDarthMaul' }], c1: '#ffd0a0', c2: '#c0302a', groundY: 0.855 }
  ];
  App.prototype._entryTheme = function (p) {
    if (p.theme) return p.theme;
    return this._hubCardTheme(p.ver);
  };
  /* Full-resolution official welcome backdrop for the entry screen (cached per game/theme). */
  App.prototype._entryBackdropCanvas = function (ver, theme) {
    const key = 'bd|' + ver + '|' + (theme || '');
    this._entryBdCache = this._entryBdCache || {};
    if (this._entryBdCache[key]) return this._entryBdCache[key];
    const SB = window.SpriteBank;
    const loaded = SB && SB.loadedModes && !['classic', 'space', 'seasons'].includes(ver) ? !!SB.loadedModes[ver] : true;
    if (!loaded) return null;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const cx = c.getContext('2d');
    try {
      this._withDataset(ver, () => {
        cx.save();
        if (ver === 'space') {
          if (window.ThemeBG) { try { window.ThemeBG.draw(cx, theme || 'theme1', 1.2, { x: 0, y: 0 }); } catch (e) { cx.fillStyle = '#152552'; cx.fillRect(0, 0, W, H); } }
          else { const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1638'); g.addColorStop(1, '#2a4a8a'); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
        } else if (window.ClassicArt) {
          const zoom = H / 768, gyFrac = 0.855;
          window.ClassicArt.drawBackdrop(cx, theme, { camX: 40, groundY: H * gyFrac, zoom: zoom, time: 1.2 });
          const camY = (H / 2 - H * gyFrac) / zoom;
          try { window.ClassicArt.drawGround(cx, theme, { x: 40, y: camY, zoom: zoom, anchorOffsetX: 0, time: 1.2 }); } catch (e) {}
          try { window.ClassicArt.drawForeground(cx, theme, { x: 40, y: camY, zoom: zoom, time: 1.2 }); } catch (e) {}
        }
        cx.restore();
      });
    } catch (e) {}
    this._entryBdCache[key] = c;
    return c;
  };
  App.prototype._drawEntry = function (ctx) {
    const t = this.time;
    if (this._entryPick === undefined) this._entryPick = Math.floor(Math.random() * ENTRY_TITLES.length);
    const p = ENTRY_TITLES[((this._entryPick % ENTRY_TITLES.length) + ENTRY_TITLES.length) % ENTRY_TITLES.length];
    const theme = this._entryTheme(p);
    // ---------------- full-screen official welcome art
    const bd = this._entryBackdropCanvas(p.ver, theme);
    if (bd) ctx.drawImage(bd, 0, 0, W, H);
    else this._drawYardBG(ctx, t);
    // readability gradients
    let gg = ctx.createLinearGradient(0, 0, 0, 190);
    gg.addColorStop(0, 'rgba(8,12,28,0.62)'); gg.addColorStop(1, 'rgba(8,12,28,0)');
    ctx.fillStyle = gg; ctx.fillRect(0, 0, W, 190);
    gg = ctx.createLinearGradient(0, H - 190, 0, H);
    gg.addColorStop(0, 'rgba(8,10,20,0)'); gg.addColorStop(1, 'rgba(8,10,20,0.62)');
    ctx.fillStyle = gg; ctx.fillRect(0, H - 190, W, 190);
    // comic halftone at the top corners
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    for (let yy = 0; yy < 120; yy += 15) for (let xx = ((yy / 15) % 2 ? 0 : 7); xx < 300; xx += 15) { ctx.beginPath(); ctx.arc(xx, yy, 2.1, 0, 6.2832); ctx.fill(); }
    ctx.restore();
    // ---------------- top title: random official logo + 杂交版
    const logoR = this._entryLogo(p);
    const logoH = 92;
    let lw = 0;
    if (logoR) lw = Math.min(560, logoH * logoR.w / logoR.h);
    else lw = 480;
    const hybW = 250;                       // width reserved for 杂交版 stamp
    const groupW = lw + 26 + hybW;
    const gx = 520 - groupW / 2;           // centre the title over the left/centre stage (Dave stays right)
    const titleY = 84;
    if (logoR) {
      const lh = lw * logoR.h / logoR.w;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8;
      ctx.drawImage(logoR.canvas, gx, titleY - lh / 2, lw, lh);
      ctx.restore();
    } else {
      this._hubDrawLogoOrText(ctx, p.ver, null, p.title, gx + lw / 2, titleY, lw, 82, p.c1, p.c2);
    }
    // 杂交版 stamp (slightly tilted, bold red/gold)
    ctx.save();
    ctx.translate(gx + lw + 26 + hybW / 2, titleY + 4);
    ctx.rotate(-0.055);
    ctx.font = '900 66px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(46,10,4,0.96)'; ctx.strokeText('杂交版', 0, 0);
    ctx.lineWidth = 7; ctx.strokeStyle = '#ffe27a'; ctx.strokeText('杂交版', 0, 0);
    const hg = ctx.createLinearGradient(0, -36, 0, 36);
    hg.addColorStop(0, '#fff7a8'); hg.addColorStop(0.45, '#ffd53a'); hg.addColorStop(0.75, '#ff8a1c'); hg.addColorStop(1, '#e33a1c');
    ctx.fillStyle = hg; ctx.fillText('杂交版', 0, 0);
    ctx.restore();
    // subtitle ribbon
    const subTxt = p.cn + '  ·  ' + p.title + '  —  六部曲合集 · 官方欢迎画';
    const sy = 166;
    ctx.save();
    ctx.font = '900 17px "Microsoft YaHei", "Arial Black", sans-serif';
    const sw2 = Math.min(660, ctx.measureText(subTxt).width + 54);
    rf(ctx, 520 - sw2 / 2, sy - 19, sw2, 38, 19, 'rgba(24,12,6,0.78)', 'rgba(255,214,120,0.7)', 2);
    strokeText(ctx, subTxt, 520, sy + 1, '900 17px "Microsoft YaHei", "Arial Black", sans-serif', '#ffe9b8', null, 0);
    ctx.restore();
    // ---------------- official cast character(s) on the welcome ground (left/centre)
    const casts = (p.cast || []).map(c => {
      let nm = c.sprite || null;
      if (!nm && c.def && this._verDefSprite) nm = this._verDefSprite(c.mode, c.def);
      return { mode: c.mode, name: nm };
    });
    const groundSy = H * (p.groundY || 0.855);
    const castX = 208, castY = groundSy - 6;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(castX, castY, 112, 18, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
    if (casts.length === 1 && casts[0].name) {
      this._hubDrawSpriteFit(ctx, casts[0].mode, casts[0].name, castX, castY - 90 + Math.sin(t * 2.0) * 6, 186);
    } else if (casts.length >= 2) {
      if (casts[0].name) this._hubDrawSpriteFit(ctx, casts[0].mode, casts[0].name, castX - 72, castY - 78 + Math.sin(t * 2.1) * 5, 132);
      if (casts[1].name) this._hubDrawSpriteFit(ctx, casts[1].mode, casts[1].name, castX + 76, castY - 84 + Math.sin(t * 2.1 + 1.1) * 5, 142);
    }
    // whole screen starts the game (added before the pills/button so those stay clickable on top)
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => this._startFromEntry() });
    // official game pills (all six included, picked one highlighted)
    const pillY = 214;
    for (let i = 0; i < ENTRY_TITLES.length; i++) {
      const it = ENTRY_TITLES[i];
      const on = it.key === p.key;
      const bx = 36 + i * 112, bw = 104, bh = 32;
      rf(ctx, bx, pillY, bw, bh, 16, on ? '#ffd23a' : 'rgba(22,12,6,0.62)', on ? '#3b1e0a' : 'rgba(255,220,150,0.5)', on ? 3 : 2);
      strokeText(ctx, it.cn, bx + bw / 2, pillY + bh / 2 + 1, '900 14px "Microsoft YaHei", sans-serif', on ? '#3a1c06' : '#ffe9c8', null, 0);
      if (!on) this.buttons.push({ x: bx, y: pillY, w: bw, h: bh, cb: () => { this._entryPick = i; this._entryBdCache = {}; Sound.sfx('menu_select', 0.26); } });
    }
    strokeText(ctx, '点击上方版本可切换本次随机标题', 36, pillY + 46, 'bold 12px "Microsoft YaHei", sans-serif', 'rgba(255,245,220,0.85)', 'rgba(20,10,4,0.75)', 4, 'left');
    // ---------------- Crazy Dave standing on the right (official reanim, fixed top-left matrix)
    const daveX = 1160, daveFoot = 698, daveS = 0.45;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(daveX, daveFoot - 6, 84, 15, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
    const dt = t % 9;
    const anim = dt < 4.6 ? 'idle' : (dt < 5.2 ? 'blink' : (dt < 6.9 ? 'blahblah' : 'smalltalk'));
    if (window.DaveArt && window.DaveArt.ready) window.DaveArt.draw(ctx, daveX, daveFoot, daveS, anim, t, {});
    // speech bubble above Dave (tail points at his head, nothing overlaps)
    const bxc = 1046, byc = 158, bww = 232, bhh = 90;
    rf(ctx, bxc + 4, byc + 5, bww, bhh, 24, 'rgba(0,0,0,0.3)', null, 0);
    ctx.save(); ctx.fillStyle = '#fffaf0';
    ctx.beginPath(); ctx.moveTo(bxc + 148, byc + bhh - 4); ctx.lineTo(bxc + 164, byc + bhh + 44); ctx.lineTo(bxc + 188, byc + bhh - 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2e1a08'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bxc + 148, byc + bhh - 4); ctx.lineTo(bxc + 164, byc + bhh + 44); ctx.lineTo(bxc + 188, byc + bhh - 5); ctx.stroke();
    ctx.restore();
    rf(ctx, bxc, byc, bww, bhh, 24, '#fffaf0', '#2e1a08', 5);
    strokeText(ctx, '嘿！我是疯狂戴夫！', bxc + bww / 2, byc + 30, '900 20px "Microsoft YaHei", "Arial Black", sans-serif', '#4a2c0e', null, 0);
    strokeText(ctx, '点「点击进入」，我来带路！', bxc + bww / 2, byc + 62, 'bold 14px "Microsoft YaHei", sans-serif', '#6a4420', null, 0);
    // name tag under Dave's feet
    rf(ctx, daveX - 76, 696, 152, 22, 10, 'rgba(28,16,8,0.8)', 'rgba(255,220,150,0.55)', 2);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', daveX, 708, '900 11px "Arial Black", "Microsoft YaHei", sans-serif', '#ffe27a', null, 0);
    // ---------------- start button + hint (bottom-left/centre, clear of the cast sprite)
    const cx = 566, cy = 636, wdt = 372, hgt = 70;
    const hov = this._mx >= cx - wdt / 2 && this._mx <= cx + wdt / 2 && this._my >= cy - hgt / 2 && this._my <= cy + hgt / 2;
    const pulse = 1 + 0.022 * Math.sin(t * 3.4) + (hov ? 0.04 : 0);
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(pulse, pulse);
    rf(ctx, -wdt / 2 + 5, -hgt / 2 + 8, wdt, hgt, 26, 'rgba(0,0,0,0.42)', null, 0);
    const g = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
    g.addColorStop(0, hov ? '#ffe86a' : '#ffd84a'); g.addColorStop(1, hov ? '#f09a24' : '#e8841a');
    rf(ctx, -wdt / 2, -hgt / 2, wdt, hgt, 26, g, '#4a2408', 7);
    rf(ctx, -wdt / 2 + 12, -hgt / 2 + 9, wdt - 24, 19, 10, 'rgba(255,255,255,0.38)', null, 0);
    strokeText(ctx, '点 击 进 入  ▶', 0, 4, '900 32px "Microsoft YaHei", "Arial Black", sans-serif', '#fffbe8', '#5a2a06', 8);
    ctx.restore();
    strokeText(ctx, '点击进入 → 戴夫现身教学 → 进入六部曲大厅（六部原版 · 联动篇章 · 图鉴 · 孵化实验室）', cx, 692, 'bold 13px "Microsoft YaHei", Arial, sans-serif', '#fff6dc', 'rgba(24,12,4,0.86)', 5);
    // start button clickable area (topmost)
    this.buttons.push({ x: cx - wdt / 2 - 8, y: cy - hgt / 2 - 8, w: wdt + 16, h: hgt + 16, cb: () => this._startFromEntry() });
  };
  App.prototype._entryLogo = function (p) {
    if (!p.logo) return null;
    let r = null;
    this._withDataset(p.ver, () => { if (Bank.has(p.logo)) r = Bank.getSprite(p.logo); });
    return r;
  };

  /* =====================================================================================
     3. Crazy Dave tutorial — Angry Birds backdrop, official reanim Dave cleanly placed,
        original PvZ-style wooden dialogue box at the bottom */
  App.prototype._drawDaveArtPanel2 = function (ctx, art, t) {
    const px = 36, py = 88, pw = 704, ph = 424;
    rf(ctx, px + 6, py + 8, pw, ph, 24, 'rgba(0,0,0,0.34)', null, 0);
    rf(ctx, px, py, pw, ph, 24, 'rgba(255,251,238,0.94)', 'rgba(96,58,20,0.75)', 5);
    ctx.save();
    rr(ctx, px + 8, py + 8, pw - 16, ph - 16, 18); ctx.clip();
    const cx = px + pw / 2, cy = py + ph / 2;
    if (art === 'title') {
      // Angry Birds themed title card (no PvZ logo)
      const g = ctx.createLinearGradient(0, py, 0, py + ph);
      g.addColorStop(0, '#8fd4ff'); g.addColorStop(0.6, '#dff3ff'); g.addColorStop(1, '#a8e06a');
      ctx.fillStyle = g; ctx.fillRect(px, py, pw, ph);
      // clouds + sun
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const c of [[px + 110, py + 76, 62], [px + 560, py + 58, 50], [px + 620, py + 150, 44]]) { ctx.beginPath(); ctx.ellipse(c[0], c[1], c[2], c[2] * 0.35, 0, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(px + 116, py + 68, 34, 0, 6.2832); ctx.fill();
      strokeText(ctx, 'ANGRY BIRDS 六部曲', cx, py + 104, '900 40px "Arial Black", Impact, "Microsoft YaHei", sans-serif', '#ffe14a', '#2e1606', 12);
      strokeText(ctx, '疯狂戴夫的「六部曲大厅」', cx, py + 162, '900 28px "Microsoft YaHei", sans-serif', '#ffffff', 'rgba(40,18,6,0.92)', 8);
      // nest with 3 eggs on grass
      ctx.fillStyle = '#7fd455'; ctx.beginPath(); ctx.ellipse(cx - 120, py + ph - 70, 190, 46, 0, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(cx - 150, py + ph - 120, 110 - i * 5, 26, 0, 0.12 + i * 0.2, 0.72 + i * 0.2); ctx.stroke(); }
      for (const e of [[cx - 195, py + ph - 138, -0.22], [cx - 150, py + ph - 150, 0.08], [cx - 104, py + ph - 136, 0.26]]) {
        ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(e[2]);
        ctx.beginPath(); ctx.ellipse(0, 0, 27, 34, 0, 0, 6.2832);
        ctx.fillStyle = '#fff6e0'; ctx.fill(); ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
      }
      // classic pig sneaking away + birds
      this._hubDrawSpriteFit(ctx, 'classic', 'PIGLETTE_SMALL_01', cx + 150, py + ph - 150, 118);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', cx + 44, py + ph - 128, 92);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_YELLOW', cx + 250, py + ph - 110, 72);
      rf(ctx, cx + 136, py + 24, 202, 44, 14, '#fffdf2', '#7a4a1e', 4);
      strokeText(ctx, '坏蛋！偷蛋！', cx + 237, py + 47, '900 21px "Microsoft YaHei", sans-serif', '#7a3a10', null, 0);
      strokeText(ctx, '六部原版 · 一个大厅 · 全部英文原版素材', cx, py + ph - 22, 'bold 17px "Microsoft YaHei", sans-serif', '#fffbe8', 'rgba(30,16,4,0.8)', 4);
    } else if (art === 'sling') {
      const bx = px + 176, by = py + ph - 96;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#5a3416'; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 100); ctx.lineTo(bx - 40, by - 160); ctx.moveTo(bx, by - 100); ctx.lineTo(bx + 40, by - 160); ctx.stroke();
      ctx.strokeStyle = '#8a5426'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 100); ctx.lineTo(bx - 40, by - 160); ctx.moveTo(bx, by - 100); ctx.lineTo(bx + 40, by - 160); ctx.stroke();
      ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx - 40, by - 160); ctx.lineTo(bx - 78, by - 74); ctx.moveTo(bx + 40, by - 160); ctx.lineTo(bx - 78, by - 74); ctx.stroke();
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', bx - 78, by - 74, 92);
      ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx, by - 112); ctx.lineTo(bx - 78, by - 44); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 78, by - 44); ctx.lineTo(bx - 66, by - 74); ctx.moveTo(bx - 78, by - 44); ctx.lineTo(bx - 48, by - 52); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.setLineDash([12, 13]); ctx.beginPath(); ctx.moveTo(bx + 42, by - 164); ctx.quadraticCurveTo(bx + 190, by - 232, px + pw - 130, by - 110); ctx.stroke(); ctx.setLineDash([]);
      this._hubDrawSpriteFit(ctx, 'classic', 'PIGLETTE_SMALL_01', px + pw - 126, by - 96, 92);
      strokeText(ctx, '按住小鸟往后拉 → 松手发射', cx, py + ph - 26, '900 22px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
      ctx.restore();
    } else if (art === 'birds') {
      const list = [
        ['classic', 'BIRD_RED', '经典红鸟 · 无技能'], ['seasons', 'BIRD_RED', '四季红鸟 · 战吼'],
        ['space', 'BIRD_SPACE_RED_NORMAL', '太空红鸟 · 战吼'], ['rio', 'R2_RedBird', 'Rio 红鸟'],
        ['sw', 'RedBird_3', '星战卢克 · 光剑'], ['sw2', 'BirdYoda', '星战II 尤达 · 回旋'],
        ['classic', 'BIRD_PINK', '粉鸟 · 泡泡'], ['sw2', 'PigDarthMaul', '星战II 摩尔 · 光剑']
      ];
      for (let i = 0; i < list.length; i++) {
        const col = i % 4, row = (i / 4) | 0;
        const x = px + 96 + col * 170, y = py + 106 + row * 158;
        rf(ctx, x - 70, y - 58, 140, 126, 16, 'rgba(60,36,14,0.78)', 'rgba(255,225,170,0.55)', 3);
        const [mode, nm] = list[i];
        let sp = nm;
        if (mode === 'rio' || mode === 'sw' || mode === 'sw2') sp = this._verDefSprite ? this._verDefSprite(mode, nm) : nm;
        this._hubDrawSpriteFit(ctx, mode, sp, x, y - 12, 82);
        strokeText(ctx, list[i][2], x, y + 48, 'bold 12px "Microsoft YaHei", sans-serif', '#fff3d8', 'rgba(30,16,6,0.85)', 4);
      }
      strokeText(ctx, '飞行中点击 / 空格 = 释放必杀技！（粉鸟泡泡会托起方块与猪）', cx, py + ph - 24, '900 19px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
    } else if (art === 'worlds') {
      const cards = [
        ['classic', 'CLASSIC', '经典 4.0.0', 'BIRD_RED'], ['space', 'SPACE', '太空 1.4.1', 'BIRD_SPACE_RED_NORMAL'],
        ['seasons', 'SEASONS', '四季 4.1.0', 'BIRD_RED'], ['rio', 'RIO', 'Rio 2.2.0', 'R2_RedBird'],
        ['sw', 'STAR WARS', '星球大战', 'RedBird_3'], ['sw2', 'STAR WARS II', '原力双面', 'BirdYoda']
      ];
      for (let i = 0; i < cards.length; i++) {
        const col = i % 3, row = (i / 3) | 0;
        const cw = 208, chh = 166, gx = 18, x = px + (pw - (3 * cw + 2 * gx)) / 2 + col * (cw + gx), y = py + 24 + row * 184;
        const mode = cards[i][0], theme = this._hubCardTheme(mode);
        this._miniDraw(ctx, mode, theme, x, y, cw, chh, 14);
        rf(ctx, x, y, cw, chh, 14, null, 'rgba(255,220,150,0.7)', 3);
        let sp = cards[i][3];
        if (mode === 'rio' || mode === 'sw' || mode === 'sw2') sp = this._verDefSprite ? this._verDefSprite(mode, sp) : sp;
        this._hubDrawSpriteFit(ctx, mode, sp, x + cw - 46, y + chh - 50, 82);
        strokeText(ctx, cards[i][1], x + cw / 2, y + chh - 40, '900 21px "Arial Black", Impact, sans-serif', '#fff6dc', 'rgba(20,10,4,0.92)', 6);
        strokeText(ctx, cards[i][2], x + cw / 2, y + chh - 18, 'bold 12px "Microsoft YaHei", sans-serif', '#ffe27a', 'rgba(20,10,4,0.9)', 4);
      }
    } else if (art === 'stars') {
      for (let i = 0; i < 3; i++) {
        const sx = cx - 160 + i * 160, sy = py + 112;
        ctx.save(); ctx.beginPath();
        for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, rad = j % 2 ? 22 : 46; ctx[j ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * rad, sy + Math.sin(a) * rad); }
        ctx.closePath(); ctx.fillStyle = i === 2 ? '#ffd928' : '#ffe680'; ctx.fill(); ctx.strokeStyle = '#a86a00'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
      }
      this._hubDrawSpriteFit(ctx, 'classic', 'GOLDEN_EGG_1', cx, py + 244, 130);
      strokeText(ctx, '通关得星星 ★ + 鸟蛋 + 新伙伴（公/母）→ 孵化实验室', cx, py + ph - 30, '900 21px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
    } else if (art === 'hybrid') {
      rf(ctx, cx - 280, py + 46, 168, 148, 18, 'rgba(60,36,14,0.74)', 'rgba(255,225,170,0.55)', 3);
      rf(ctx, cx - 280, py + 216, 168, 148, 18, 'rgba(60,36,14,0.74)', 'rgba(255,225,170,0.55)', 3);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', cx - 196, py + 118, 102);
      strokeText(ctx, '♂', cx - 118, py + 110, '900 34px Arial, sans-serif', '#8fd0ff', 'rgba(20,10,4,0.8)', 5);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_YELLOW', cx - 196, py + 290, 100);
      strokeText(ctx, '♀', cx - 118, py + 282, '900 34px Arial, sans-serif', '#ff9bd0', 'rgba(20,10,4,0.8)', 5);
      strokeText(ctx, '+', cx - 86, py + 208, '900 40px "Arial Black", sans-serif', '#7a3a10', null, 0);
      strokeText(ctx, '→', cx - 20, py + 206, '900 44px "Arial Black", sans-serif', '#7a3a10', null, 0);
      try {
        const nm = this._ensureHybridSprite({ id: 'dave_preview_v8', pa: 'RedBird', pb: 'YellowBird', weapon: 'laser', ai: 'h_red_yellow' });
        const spr = Bank.globalSprites[nm];
        if (spr) ctx.drawImage(spr.canvas, cx + 30, py + 92, 200, 200);
      } catch (e) {}
      const wps = ['hammer', 'bomb', 'laser', 'boomerang', 'shield'];
      for (let i = 0; i < wps.length; i++) if (this._drawLabWeapon) this._drawLabWeapon(ctx, wps[i], cx + 110 + (i % 3) * 54, py + 286 + ((i / 3) | 0) * 52, 0.48);
      strokeText(ctx, '公鸟 + 母鸟 → 孵出子代：官方素材拼接种鸟 · 继承技能与属性 · 可装配武器', cx + 100, py + ph - 26, 'bold 16px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
    } else {
      strokeText(ctx, '六个世界 · 一个大厅', cx, py + 70, '900 34px "Microsoft YaHei", "Arial Black", sans-serif', '#7a3a10', null, 0);
      const names = [['CLASSIC', '#ffd84a'], ['SPACE', '#8fd0ff'], ['SEASONS', '#b8ffd8'], ['RIO', '#ffd27a'], ['STAR WARS', '#ffe066'], ['STAR WARS II', '#ffb0a0']];
      for (let i = 0; i < 6; i++) {
        const col = i % 3, row = (i / 3) | 0;
        const x = cx - 264 + col * 178, y = py + 116 + row * 92;
        rf(ctx, x, y, 166, 68, 14, names[i][1], 'rgba(40,20,8,0.85)', 4);
        strokeText(ctx, names[i][0], x + 83, y + 34, '900 18px "Arial Black", sans-serif', '#3a1c08', null, 0);
      }
      strokeText(ctx, '▶  进 入 大 厅', cx, py + ph - 76, '900 34px "Microsoft YaHei", sans-serif', '#c0401a', null, 0);
      strokeText(ctx, '联动剧情 · 图鉴 · 孵化实验室 · 原版画廊 都在里面', cx, py + ph - 32, 'bold 16px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
    }
    ctx.restore();
    rf(ctx, px, py, pw, ph, 24, null, 'rgba(90,52,16,0.78)', 5);
  };
  App.prototype._drawDave = function (ctx) {
    const d = this.dave;
    if (!d) return;
    const t = this.time;
    const st = d.steps[d.step];
    this._drawYardBG(ctx, t);
    const warm = ctx.createLinearGradient(0, 0, 0, H);
    warm.addColorStop(0, 'rgba(255,220,150,0.08)'); warm.addColorStop(1, 'rgba(16,40,10,0.20)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
    // top title bar
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '900 28px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(34,16,4,0.92)';
    ctx.strokeText('戴夫的教学时间', 40, 46);
    ctx.fillStyle = '#fff3c8'; ctx.fillText('戴夫的教学时间', 40, 46);
    ctx.font = '900 14px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
    ctx.fillText('CRAZY DAVE · TUTORIAL  ' + (d.step + 1) + ' / ' + d.steps.length, 274, 50);
    ctx.restore();
    // illustration panel (left)
    this._drawDaveArtPanel2(ctx, st.art, t);
    // official Crazy Dave reanim standing to the right, feet resting right above the dialogue box
    const daveX = 1024, daveFoot = 524;
    const dk = Math.min(1, d.t / 0.35), de = 1 - Math.pow(1 - dk, 3);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath(); ctx.ellipse(daveX, daveFoot, 98, 16, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
    const talkCycle = Math.floor(d.animT * 2.4) % 3;
    const animName = d.talk ? (talkCycle === 0 ? 'mediumtalk' : (talkCycle === 1 ? 'smalltalk' : 'blahblah')) : (st.anim || 'idle');
    ctx.save();
    ctx.globalAlpha = Math.min(1, dk + 0.1);
    if (window.DaveArt && window.DaveArt.ready) {
      window.DaveArt.draw(ctx, daveX + (1 - de) * 80, daveFoot, 0.54, animName, d.animT, {});
    } else if (this._drawDaveFigure) this._drawDaveFigure(ctx, daveX, daveFoot, 0.82, { talk: d.talk });
    ctx.restore();
    // name tag top-right (left of skip pill)
    rf(ctx, daveX - 104, 16, 204, 30, 12, 'rgba(28,16,8,0.78)', 'rgba(255,220,150,0.55)', 2);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', daveX - 2, 31, '900 13px "Arial Black", "Microsoft YaHei", sans-serif', '#ffe27a', null, 0);
    // ---------------- original PvZ-style wooden dialogue box (bottom)
    const px2 = 36, py2 = 530, pw2 = W - 72, ph2 = 176;
    const sk = Math.min(1, d.t / 0.28);
    ctx.save();
    ctx.globalAlpha = sk;
    ctx.translate(0, (1 - sk) * 24);
    rf(ctx, px2 + 6, py2 + 9, pw2, ph2, 22, 'rgba(0,0,0,0.42)', null, 0);
    // outer dark wood frame
    rf(ctx, px2, py2, pw2, ph2, 22, '#4a2a12', '#1f0f04', 6);
    // beveled mid wood
    rf(ctx, px2 + 9, py2 + 9, pw2 - 18, ph2 - 18, 16, '#8a5626', '#3a2008', 4);
    rf(ctx, px2 + 16, py2 + 15, pw2 - 32, 10, 5, 'rgba(255,220,160,0.35)', null, 0);
    // parchment paper
    rf(ctx, px2 + 22, py2 + 22, pw2 - 44, ph2 - 44, 10, '#f7ecd2', 'rgba(90,50,15,0.55)', 3);
    rf(ctx, px2 + 28, py2 + 28, pw2 - 56, 8, 4, 'rgba(120,80,30,0.14)', null, 0);
    // nameplate ribbon
    rf(ctx, px2 + 34, py2 - 22, 248, 46, 14, '#6a3c14', '#2e1606', 4);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', px2 + 158, py2 + 2, '900 19px "Microsoft YaHei", "Arial Black", sans-serif', '#ffe27a', null, 0);
    // typewriter text
    const full = st.text;
    const shown = full.slice(0, Math.floor(d.shown));
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 21px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#43280d';
    const lines = [];
    for (const para of shown.split('\n')) for (const ln of wrap(ctx, para || ' ', pw2 - 120)) lines.push(ln);
    lines.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, px2 + 50, py2 + 36 + i * 30));
    ctx.restore();
    const doneTyping = d.shown >= full.length;
    const blink = 0.55 + 0.45 * Math.sin(t * 6);
    ctx.save();
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.font = '900 17px "Microsoft YaHei", sans-serif';
    ctx.globalAlpha = sk * (doneTyping ? blink : 0.35);
    ctx.fillStyle = '#a0561a';
    const last = d.step === d.steps.length - 1;
    ctx.fillText(last ? '点击 / 空格：进入大厅 ▶' : '点击 / 空格：继续 ▶', px2 + pw2 - 40, py2 + ph2 - 34);
    ctx.globalAlpha = sk;
    for (let i = 0; i < d.steps.length; i++) {
      const dx = px2 + 50 + i * 20, dy = py2 + ph2 - 32;
      ctx.beginPath(); ctx.arc(dx, dy, 6, 0, 6.2832);
      ctx.fillStyle = i === d.step ? '#ffb020' : 'rgba(120,80,40,0.3)'; ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    this.buttons = [];
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => this._daveAdvance() });
    if (this._hubPill) this._hubPill(ctx, W - 88, 36, 136, 40, '跳过教学 ▶', () => { Sound.sfx('menu_back', 0.3); this._daveSkip(); },
      { bg: 'rgba(44,26,10,0.84)', bgHover: 'rgba(90,55,22,0.96)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.68)', fontSize: 16 });
  };

  /* =====================================================================================
     4. Bird codex — every species with its forms across all versions */
  const VER_ORDER = ['classic', 'space', 'seasons', 'rio', 'sw', 'sw2'];
  const VER_LABEL = { classic: '经典原版', space: '太空版', seasons: '四季版', rio: 'Rio', sw: '星战 I', sw2: '星战 II' };
  const VER_COLOR = { classic: ['#3f8f3a', '#1c4a18'], space: ['#2b4fd0', '#0c1640'], seasons: ['#2c8fb8', '#123a54'], rio: ['#e07a2a', '#4a1c08'], sw: ['#6a3ab8', '#1c0c3a'], sw2: ['#b82a22', '#3a0808'] };
  const F = (v, kind, def, sprite, title, ability, desc, stats, tut) => ({ v: v, kind: kind, def: def, sprite: sprite, title: title, ability: ability, desc: desc, stats: stats, tut: tut || '' });
  const BIRD_SPECIES = [
    { key: 'RedBird', cn: '红鸟', en: 'RED', ai: 'h_red_yellow', color: '#e8402a', forms: [
      F('classic', 'classic', 'RedBird', 'BIRD_RED', '经典原版 · 红鸟', '无必杀技 · 纯靠蛮力', '经典版的红鸟没有任何特殊技能，是最可靠的“基础炮弹”。撞角、撞玻璃都靠出手角度——别指望它在空中翻盘。', [3, 3, 4, 3], 'TUTORIAL_RED'),
      F('seasons', 'seasons', 'RedBird', 'BIRD_RED', '四季版 · 红鸟', '战吼 SOUND · 震退冲击波', '四季版的红鸟学会了战吼：飞行中再次点击，声波会把附近的猪和方块向外推开并震裂玻璃，清场能力大增。', [3, 3, 4, 3], 'TUTORIAL_RED'),
      F('rio', 'rio', 'R2_RedBird', 'R2_BIRD_RED_NORMAL', 'Rio 版 · 红鸟', '声波冲击 SOUND', '到了里约，红鸟同样带着战吼上场；面对笼子和木箱阵，一发声波就能撕开缺口。', [3, 3, 4, 3]),
      F('space', 'space', 'RedBird', 'BIRD_SPACE_RED_NORMAL', '太空版 · 红鸟', '战吼 SOUND · 冲击波清场', '太空版前期最吃香的小鸟：不需要瞄准弱点，随手一发战吼就能把成排方块与猪推散，是开荒绝对主力。', [3, 3, 4, 4]),
      F('sw', 'sw', 'RedBird_3', 'BIRD_SW_RED_BS_NORMAL', '星战版 · 卢克·天行者', '光剑 LASER · 直线穿透', '星球大战版的红鸟化身卢克，光剑可以笔直贯穿并切开沿途的方块与猪，是攻坚型红鸟。', [3, 3, 5, 3]),
      F('sw2', 'sw2', 'BirdAnakinEp2', 'BIRD_SW_ANAKIN_EPII_NORMAL', '星战 II · 安纳金·天行者', '光剑 LASER · 直线穿透', '星战 II 的安纳金使用光剑穿透斩击，和卢克同源；原力觉醒后同样适合正面突破。', [3, 3, 5, 3])
    ] },
    { key: 'YellowBird', cn: '黄鸟', en: 'CHUCK', ai: 'h_yellow_blue', color: '#f4c21a', forms: [
      F('classic', 'classic', 'YellowBird', 'BIRD_YELLOW', '经典原版 · 飞镖黄', '冲刺 BOOST · 高速突进', '经典版的飞镖黄：飞行中点击会沿当前方向瞬间加速，专门用来打击木材、穿透薄弱防线。', [2, 2, 4, 5], 'TUTORIAL_YELLOW'),
      F('seasons', 'seasons', 'YellowBird', 'BIRD_YELLOW', '四季版 · 飞镖黄', '冲刺 BOOST', '四季版手感与经典版一致：后程加速、高速撞击，是拆木结构的好手。', [2, 2, 4, 5], 'TUTORIAL_YELLOW'),
      F('rio', 'rio', 'R2_YellowBird', 'R2_BIRD_YELLOW_NORMAL', 'Rio 版 · 飞镖黄', '冲刺 BOOST', '里约版黄鸟同样拥有冲刺，穿过铁笼缝隙或追打高处的猴子都很顺手。', [2, 2, 4, 5]),
      F('space', 'space', 'LaserBird', 'BIRD_SPACE_LAZER_NORMAL', '太空版 · 激光鸟', '激光 LASER · 直线贯穿', '太空版没有经典黄鸟，快攻位由激光鸟接手：点击后发射穿透激光，适合打直线上一串目标。', [2, 2, 5, 4]),
      F('sw', 'sw', 'LaserBird_2', 'BIRD_SW_YELLOW_NORMAL', '星战版 · 汉·索罗', '爆能枪 LASER', '星战版的黄色激光鸟化身汉·索罗：点击发射爆能光束，远距离直线打击。', [2, 2, 5, 4]),
      F('sw2', 'sw2', 'BirdHanSolo', 'BIRD_SW_YELLOW_NORMAL', '星战 II · 汉·索罗', '爆能枪 LASER', '星战 II 的汉·索罗同样使用爆能枪，直线点射脆皮目标。', [2, 2, 5, 4])
    ] },
    { key: 'SmallBlueBird', cn: '蓝鸟', en: 'THE BLUES', ai: 'h_red_blue', color: '#4a9df4', forms: [
      F('classic', 'classic', 'SmallBlueBird', 'BIRD_BLUE', '经典原版 · 蓝弟弟', '分身 CLUSTER_BOMB · 一分为三', '点击后分裂成三只小蓝鸟，专门克制玻璃与冰块；对木头和石头效果很弱。', [1, 1, 2, 4], 'TUTORIAL_BLUE'),
      F('seasons', 'seasons', 'SmallBlueBird', 'BIRD_BLUE', '四季版 · 蓝弟弟', '分身 CLUSTER_BOMB', '四季版同样是一分为三的玻璃克星，打冰雕和玻璃阵的最佳选择。', [1, 1, 2, 4], 'TUTORIAL_BLUE'),
      F('rio', 'rio', 'R2_SmallBlueBird', 'R2_BIRD_BLUE_NORMAL', 'Rio 版 · 蓝弟弟', '分身 CLUSTER_BOMB', '里约版蓝鸟也保留三连分身，拆玻璃和笼锁很快。', [1, 1, 2, 4]),
      F('space', 'space', 'SmallBlueBird', 'BIRD_SPACE_BLUE_NORMAL', '太空版 · 蓝弟弟', '分身 CLUSTER_BOMB', '太空版蓝鸟会在零重力中分出三只，适合同时清掉多块玻璃或薄冰。', [1, 1, 2, 4]),
      F('sw', 'sw', 'SmallBlueBird_3', 'BIRD_SW_BLUE_NORMAL', '星战版 · 三连分身', '三重分裂 THREE_SPLIT_EXPLOSION', '星战版蓝鸟分裂成三只并各自带惯性，是清理爆能箱和玻璃的性价比之选。', [1, 1, 2, 4]),
      F('sw2', 'sw2', 'BirdPadawans', 'BIRD_SW_PADAWAN_NORMAL', '星战 II · 学徒小队', '三重分裂 THREE_SPLIT_EXPLOSION', '星战 II 的绝地学徒们同样三分身，小体型适合钻缝隙。', [1, 1, 2, 4])
    ] },
    { key: 'BlackBird', cn: '炸弹黑鸟', en: 'BOMB', ai: 'h_black_white', color: '#3a3a3a', forms: [
      F('classic', 'classic', 'BlackBird', 'BIRD_GREY', '经典原版 · 炸弹黑', '爆炸 BOMB · 范围爆破', '点击引爆自身，造成大范围爆炸并摧毁周围方块与猪；引爆后黑鸟消失。', [3, 4, 5, 2], 'TUTORIAL_BLACK'),
      F('seasons', 'seasons', 'BlackBird', 'BIRD_GREY', '四季版 · 炸弹黑', '爆炸 BOMB', '四季版黑鸟仍是范围爆破主力；遇到石头城堡和冰屋都能一发解决。', [3, 4, 5, 2], 'TUTORIAL_BLACK'),
      F('rio', 'rio', 'R2_BlackBird', 'R2_BIRD_BLACK_NORMAL', 'Rio 版 · 炸弹黑', '爆炸 BOMB', '里约版炸弹黑同样点击即爆，适合清掉堆叠木箱和猴群。', [3, 4, 5, 2]),
      F('space', 'space', 'BlackBird', 'BIRD_SPACE_BLACK_NORMAL', '太空版 · 炸弹黑', '爆炸 BOMB', '太空版黑鸟爆炸范围更大，还能引爆附近的 TNT 连锁。', [3, 4, 5, 2]),
      F('sw', 'sw', 'BlackBird_2', 'BIRD_SW_BLACK_NORMAL', '星战版 · 炸弹黑', '爆炸 BOMB', '星战版黑鸟（欧比旺/炸弹黑）能引发大范围爆炸，是拆 AT-AT 与基地的首选。', [3, 4, 5, 2]),
      F('sw2', 'sw2', 'BirdObiWan', 'BIRD_SW_OBI_WAN_NORMAL', '星战 II · 欧比旺', '原力爆震 BOMB', '星战 II 的欧比旺以原力爆震开路，同样属于点击范围爆破型。', [3, 4, 5, 3])
    ] },
    { key: 'BasicBird2', cn: '白鸟', en: 'MATILDA', ai: 'h_yellow_white', color: '#f2ead8', forms: [
      F('classic', 'classic', 'BasicBird2', 'BIRD_GREEN', '经典原版 · 白鸟玛蒂尔达', '下蛋 GRENADE · 投掷蛋雷', '点击后白鸟会向正下方投下一枚爆炸蛋，同时自身被反推向上；打屋顶和掩体后的猪很有效。', [3, 3, 3, 3], 'TUTORIAL_WHITE'),
      F('seasons', 'seasons', 'BasicBird2', 'BIRD_GREEN', '四季版 · 白鸟玛蒂尔达', '下蛋 GRENADE', '四季版白鸟同样投蛋，蛋落点可控，适合打吊顶结构。', [3, 3, 3, 3], 'TUTORIAL_WHITE'),
      F('rio', 'rio', 'R2_WhiteBird', 'R2_BIRD_WHITE_NORMAL', 'Rio 版 · 白鸟', '下蛋 GRENADE', '里约版白鸟依然靠蛋雷拆顶，笼子上方的木梁最怕它。', [3, 3, 3, 3])
    ] },
    { key: 'BoomerangBird', cn: '回旋鸟', en: 'HAL', ai: 'h_green_red', color: '#3fae4a', forms: [
      F('classic', 'classic', 'BoomerangBird', 'BIRD_BOOMERANG', '经典原版 · 回旋鸟哈尔', '回旋 BOOMERANG · 自动掉头', '点击后回旋鸟会减速、掉头并回旋飞向身后，再点一次可让它立即折返——可以打到弹弓后方够不着的目标。', [3, 3, 4, 3], 'TUTORIAL_BOOMERANG'),
      F('seasons', 'seasons', 'BoomerangBird', 'BIRD_BOOMERANG', '四季版 · 回旋鸟', '回旋 BOOMERANG', '四季版回旋轨迹与经典版一致，适合绕后偷袭。', [3, 3, 4, 3], 'TUTORIAL_BOOMERANG'),
      F('rio', 'rio', 'R2_BoomerangBird', 'R2_BIRD_BOOMERANG_NORMAL', 'Rio 版 · 回旋鸟', '回旋 BOOMERANG', '里约版回旋鸟同样会掉头，能绕过建筑正面击打后方的猴子。', [3, 3, 4, 3]),
      F('sw2', 'sw2', 'BirdYoda', 'BIRD_SW_YODA_NORMAL', '星战 II · 尤达大师', '光剑回旋 BOOMERANG', '星战 II 的尤达大师把回旋技变成了光剑回旋：掉头飞行并切割路径上的一切。', [2, 2, 5, 4]),
      F('sw2', 'sw2', 'BirdMaceWindu', 'BIRD_SW_MACE_NORMAL', '星战 II · 梅斯·温杜', '光剑回旋 SABER_BOOMERANG', '梅斯·温杜的紫色光剑同样会回旋折返，适合清理背后目标。', [2, 2, 5, 4])
    ] },
    { key: 'RedBigBird', cn: '大红鸟', en: 'TERENCE', ai: 'h_red_black', color: '#b23a2a', forms: [
      F('classic', 'classic', 'RedBigBird', 'BIRD_BIG_BROTHER', '经典原版 · 大红鸟特伦斯', '战吼 SOUND · 重量级冲击', '体型巨大、重量惊人，撞击力一流；经典版没有额外技能，靠质量和战吼余波推平建筑。', [5, 5, 5, 2]),
      F('seasons', 'seasons', 'RedBigBird', 'BIRD_BIG_BROTHER', '四季版 · 大红鸟', '战吼 SOUND', '四季版大红鸟同样带战吼，撞击后推开残骸，专治坚固堡垒。', [5, 5, 5, 2]),
      F('space', 'space', 'RedBigBird', 'BIRD_SPACE_BB_NORMAL', '太空版 · 大红鸟', '战吼 SOUND', '太空版大红鸟是重型推土机：体型最大、战吼冲击波范围也更广。', [5, 5, 5, 2]),
      F('rio', 'rio', 'R2_RedBigBird', 'R2_BIRD_BB_NORMAL', 'Rio 版 · 大红鸟', '战吼 SOUND', '里约版大红鸟负责拆大型木制舞台和铁笼，撞击力拔群。', [5, 5, 5, 2]),
      F('sw', 'sw', 'RedBigBird_2', 'BIRD_SW_BIG_NORMAL', '星战版 · 楚巴卡', '无必杀 · 纯重量碾压', '星战版的楚巴卡没有任何必杀技，但庞大的身躯就是最好的武器：专砸重甲与钢筋混凝土。', [5, 5, 5, 2]),
      F('sw2', 'sw2', 'BirdChewbacca', 'BIRD_SW_BIG_NORMAL', '星战 II · 楚巴卡', '无必杀 · 纯重量碾压', '星战 II 的楚巴卡同样是纯力量型巨鸟，一发就能撞塌整座塔。', [5, 5, 5, 2])
    ] },
    { key: 'PinkBird', cn: '粉鸟', en: 'STELLA', ai: 'h_pink_blue', color: '#ff8fc0', forms: [
      F('classic', 'classic', 'PinkBird', 'BIRD_PINK', '经典原版 · 粉鸟斯黛拉', '泡泡 BUBBLES · 托起方块与猪', '点击后释放粉色泡泡，把附近的猪和方块包进泡泡里向上漂浮（约 3 秒后泡泡破裂坠落）。原版重点：泡泡是“托起来”而不是爆破，用来瓦解堆叠结构。', [2, 2, 2, 4], 'TUTORIAL_PINK'),
      F('seasons', 'seasons', 'PinkBird', 'BIRD_PINK', '四季版 · 粉鸟斯黛拉', '泡泡 BUBBLES · 托起方块与猪', '四季版斯黛拉同样用泡泡让猪和方块失重上浮，泡泡破裂后重重摔落——非常克制高塔和悬空平台。', [2, 2, 2, 4], 'TUTORIAL_PINK'),
      F('rio', 'rio', 'R2_PinkBird', 'R2_STELLA_NORMAL', 'Rio 版 · 斯黛拉', '泡泡 BUBBLES', '里约版斯黛拉同样放出漂浮泡泡，让猴子和木箱一起升空再摔落。', [2, 2, 2, 4]),
      F('sw', 'sw', 'PinkBird_3', 'BIRD_SW_PINK_NORMAL', '星战版 · 莱娅公主', '引力干扰 SOUND', '星战版的粉色鸟是莱娅公主：以引力干扰波推开并震散周围物体。', [2, 2, 3, 4]),
      F('sw2', 'sw2', 'BirdLeia', 'BIRD_SW_PINK_NORMAL', '星战 II · 莱娅公主', '引力干扰 SOUND', '星战 II 的莱娅同样使用引力干扰波，把成排敌人推开。', [2, 2, 3, 4])
    ] },
    { key: 'GlobeBird', cn: '泡泡橙鸟', en: 'BUBBLES', ai: 'h_orange_green', color: '#ff9a2a', forms: [
      F('classic', 'classic', 'GlobeBird', 'BIRD_PUFFER_1', '经典原版 · 泡泡橙鸟', '充气/爆破 PUFFER', '第一次点击会充气膨胀把周围物体顶开，再点一次爆破；原版里它膨胀时质量变轻、可以弹开贴近的方块。', [2, 2, 3, 3], 'TUTORIAL_PUFFER'),
      F('seasons', 'seasons', 'GlobeBird', 'BIRD_PUFFER_1', '四季版 · 泡泡橙鸟', '充气/爆破 PUFFER', '四季版橙鸟同样二段触发：充气顶开障碍，再点爆破。', [2, 2, 3, 3], 'TUTORIAL_PUFFER'),
      F('rio', 'rio', 'R2_GlobeBird', 'R2_BIRD_PUFFER_1', 'Rio 版 · 泡泡橙鸟', '充气/爆破 PUFFER', '里约版橙鸟可以顶开笼子缝隙或把木箱挤落，第二下爆破清场。', [2, 2, 3, 3]),
      F('space', 'space', 'GlobeBird', 'BIRD_SPACE_PUFFER_1', '太空版 · 泡泡橙鸟', '充气/爆破 GLOBE', '太空版橙鸟膨胀后体型巨大、密度极低，再点爆破；零重力下推开的物体飞得更远。', [2, 2, 3, 3])
    ] },
    { key: 'LaserBird', cn: '激光鸟', en: 'LAZER', ai: 'h_yellow_blue', color: '#b8e84a', forms: [
      F('space', 'space', 'LaserBird', 'BIRD_SPACE_LAZER_NORMAL', '太空版 · 激光鸟', '激光 LASER · 直线贯穿', '太空版专属快攻手：点击发射穿透激光，能直线切开一排方块；对厚石头效果一般。', [2, 2, 5, 4]),
      F('sw', 'sw', 'LaserBird_2', 'BIRD_SW_YELLOW_NORMAL', '星战版 · 汉·索罗', '爆能枪 LASER', '星战版的黄鸟汉·索罗同样靠直线激光点射。', [2, 2, 5, 4]),
      F('sw2', 'sw2', 'BirdHanSolo', 'BIRD_SW_YELLOW_NORMAL', '星战 II · 汉·索罗', '爆能枪 LASER', '星战 II 中继续使用爆能枪直线攻击。', [2, 2, 5, 4])
    ] },
    { key: 'IceBird', cn: '冰鸟', en: 'ICE BIRD', ai: 'h_red_blue', color: '#8fd8ff', forms: [
      F('space', 'space', 'IceBird', 'BIRD_SPACE_ICE_NORMAL', '太空版 · 冰鸟', '冰冻爆破 BOMB', '太空版专属：点击后冻结并炸碎附近的冰块/水滴结构，是冰关卡钥匙。', [3, 3, 4, 3])
    ] },
    { key: 'BirdR2D2', cn: 'R2-D2', en: 'R2-D2', ai: 'h_pink_blue', color: '#8fb8e8', forms: [
      F('sw', 'sw', 'BirdR2D2_1', 'BIRD_SW_R2D2_NORMAL', '星战版 · R2-D2', '电击激光 LASER', '机器人小鸟 R2-D2：点击释放电击光束，可穿透并拆解电子与玻璃结构。', [2, 2, 4, 3]),
      F('sw2', 'sw2', 'BirdR2D2', 'BIRD_SW_R2D2_NORMAL', '星战 II · R2-D2', '电击激光 LASER', '星战 II 的 R2-D2 同样使用电击激光穿透攻击。', [2, 2, 4, 3])
    ] },
    { key: 'Bird3CPO', cn: 'C-3PO', en: 'C-3PO', ai: 'h_purple_star', color: '#f0c84a', forms: [
      F('sw', 'sw', 'Bird3CPO_1', 'BIRD_SW_3CPO_NORMAL', '星战版 · C-3PO', '战吼冲击 SOUND', '机器人小鸟 C-3PO：机械嗓门发出冲击波，把周围的方块和猪震开。', [3, 3, 3, 2]),
      F('sw2', 'sw2', 'BirdC3PO', 'BIRD_SW_3CPO_NORMAL', '星战 II · C-3PO', '战吼冲击 SOUND', '星战 II 的 C-3PO 仍是声波清场型，重量偏大、速度慢。', [3, 3, 3, 2])
    ] },
    { key: 'BirdQuiGon', cn: '魁刚·金', en: 'QUI-GON JINN', ai: 'h_red_yellow', color: '#d8b06a', forms: [
      F('sw2', 'sw2', 'BirdQuiGon', 'BIRD_SW_QUI_GON_NORMAL', '星战 II · 魁刚·金', '光剑 LASER · 穿透斩击', '星战 II 绝地大师魁刚·金：点击光剑直线穿透，适合从正面切开一整排方块。', [3, 3, 5, 3])
    ] },
    { key: 'BirdYoda', cn: '尤达大师', en: 'YODA', ai: 'h_purple_star', color: '#7fd45a', forms: [
      F('sw2', 'sw2', 'BirdYoda', 'BIRD_SW_YODA_NORMAL', '星战 II · 尤达大师', '光剑回旋 BOOMERANG', '星战 II 的尤达：光剑回旋折返，体积小但切割力极强，能打到弹弓背后的目标。', [2, 2, 5, 4])
    ] }
  ];
  window.BIRD_SPECIES = BIRD_SPECIES;
  window.BIRD_VER_ORDER = VER_ORDER;
  App.prototype._speciesForm = function (sp, ver) { return (sp.forms || []).find(f => f.v === ver) || null; };
  App.prototype._speciesDefaultVer = function (sp) {
    for (const v of VER_ORDER) if (this._speciesForm(sp, v)) return v;
    return (sp.forms[0] && sp.forms[0].v) || 'classic';
  };
  App.prototype._codexHas = function (kind, name) {
    if (!name) return false;
    const prev = Bank.mode;
    if (kind && prev !== kind) Bank.setMode(kind);
    let ok = false;
    try { ok = Bank.has(name); } catch (e) {}
    if (Bank.mode !== prev) Bank.setMode(prev);
    return ok;
  };
  App.prototype._openCodex = function (tab) {
    this.codexFrom = (this.screen && this.screen !== 'codex') ? this.screen : (this.codexFrom || 'lobby');
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic(); Sound.playMusic('title_theme');
    this.screen = 'codex'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this.codexTab = (tab === 'pigs') ? 'pigs' : (tab === 'hybrids' ? 'hybrids' : 'birds');
    if (this.codexHybrid === undefined) this.codexHybrid = 0;
    this.codexPage = 0; this.codexTutorial = null;
    if (this.codexSpecies === undefined || this.codexSpecies >= BIRD_SPECIES.length) this.codexSpecies = 0;
    if (this.codexVer === undefined) this.codexVer = null;
    this._fadeIn();
  };
  App.prototype._codexBack = function () {
    if (this.codexTutorial) { this.codexTutorial = null; Sound.sfx('menu_back', 0.25); return; }
    const from = this.codexFrom || 'lobby';
    if (from === 'lab') { this._openLab(); return; }
    if (from === 'story') { this._openStory(this._storyPage || 0); return; }
    if (from === 'c_episodes' || from === 'c_levels') { this._openClassicEpisodes(); return; }
    if (from === 's_episodes' || from === 's_levels') { this._openSeasonsEpisodes(); return; }
    if (from === 'episodes' || from === 'levels') { this._openEpisodes(null); return; }
    if (from === 'menu' && this._openGallery) { this.codexFrom = 'lobby'; }
    this.showMenu();
  };
  App.prototype._codexFlip = function (dir) {
    if (this.codexTutorial) return;
    if (this.codexTab === 'pigs') {
      const n = 10; const pages = Math.max(1, Math.ceil(n / 8));
      this.codexPage = ((this.codexPage || 0) + dir + pages) % pages; Sound.sfx('menu_select', 0.2); return;
    }
    if (this.codexTab === 'hybrids') {
      const hs = (this._ranchLoad().birds || []).filter(b => b.ai);
      if (hs.length) { this.codexHybrid = ((this.codexHybrid || 0) + dir + hs.length) % hs.length; Sound.sfx('menu_select', 0.24); }
      return;
    }
    const n = BIRD_SPECIES.length;
    this.codexSpecies = ((this.codexSpecies || 0) + dir + n) % n;
    this.codexVer = null;
    Sound.sfx('menu_select', 0.24);
  };
  /* Shared codex tab bar: 小鸟 / 猪猪 / 杂交小鸟 */
  App.prototype._codexTabs = function (ctx) {
    const tabY = 47;
    const tabBtn = (cx, label, key) => {
      const active = this.codexTab === key;
      const hov = Math.abs(this._mx - cx) < 58 && Math.abs(this._my - tabY) < 24;
      rf(ctx, cx - 55 + 2, tabY - 20 + 4, 110, 40, 20, 'rgba(0,0,0,0.3)', null, 0);
      rf(ctx, cx - 55, tabY - 20, 110, 40, 20, active ? '#ffd23a' : (hov ? '#8a5a2a' : '#6d3a16'), '#3b1e0a', 4);
      strokeText(ctx, label, cx, tabY + 1, '900 19px "Microsoft YaHei", "Arial Black", sans-serif', active ? '#4a2405' : '#ffe9b8', null, 0);
      if (!this.codexTutorial) this.buttons.push({ x: cx - 59, y: tabY - 24, w: 118, h: 48, cb: () => { if (this.codexTab !== key) { this.codexTab = key; this.codexPage = 0; Sound.sfx('menu_select', 0.3); } } });
    };
    tabBtn(W - 350, '小鸟', 'birds');
    tabBtn(W - 226, '猪猪', 'pigs');
    tabBtn(W - 102, '杂交', 'hybrids');
  };
  /* 杂交小鸟图鉴：展示鸟舍中所有培育出的杂交种（原版素材拼接种鸟立绘 + 父母/代数/技能/武器/属性） */
  App.prototype._drawCodexHybrids = function (ctx) {
    const t = this.time;
    this._drawYardBG(ctx, t, { dim: 0.62 });
    this._drawVignette(ctx, 0.44, 0.5);
    this._drawRibbon(ctx, '图鉴 · CODEX', '杂交小鸟图鉴');
    this._codexTabs(ctx);
    const r = this._ranchLoad();
    const hs = (r.birds || []).filter(b => b.ai);
    const sl = window.HYB_SPECIAL_LABEL || {};
    const wl = window.HYB_WEAPON_LABEL || {};
    // left list
    const lx = 28, ly = 86, lw = 268, lh = 506, rowH = 54;
    rf(ctx, lx + 5, ly + 7, lw, lh, 20, 'rgba(0,0,0,0.4)', null, 0);
    rf(ctx, lx, ly, lw, lh, 20, 'rgba(38,24,14,0.92)', 'rgba(240,192,96,0.75)', 4);
    ctx.save();
    rr(ctx, lx + 8, ly + 8, lw - 16, lh - 16, 14); ctx.clip();
    if (!hs.length) {
      strokeText(ctx, '还没有杂交小鸟', lx + lw / 2, ly + 120, '900 18px "Microsoft YaHei", sans-serif', '#ffe9c8', null, 0);
      strokeText(ctx, '去孵化实验室配对吧！', lx + lw / 2, ly + 150, 'bold 14px "Microsoft YaHei", sans-serif', '#c9a878', null, 0);
    } else {
      const si = clamp(this.codexHybrid || 0, 0, hs.length - 1); this.codexHybrid = si;
      const maxRows = Math.floor((lh - 20) / rowH);
      const start = Math.max(0, Math.min(si - Math.floor(maxRows / 2), Math.max(0, hs.length - maxRows)));
      for (let k = 0; k < maxRows && start + k < hs.length; k++) {
        const i = start + k; const b = hs[i];
        const y = ly + 10 + k * rowH;
        const sel = i === si;
        const hov = this._mx >= lx + 10 && this._mx <= lx + lw - 10 && this._my >= y && this._my <= y + rowH - 4;
        rf(ctx, lx + 10, y, lw - 20, rowH - 4, 12, sel ? '#ffd23a' : (hov ? 'rgba(255,225,170,0.2)' : 'rgba(255,255,255,0.06)'), sel ? '#3b1e0a' : 'rgba(120,80,40,0.4)', sel ? 3 : 1);
        const sn = this._ensureHybridSprite(b); const spr = sn ? Bank.getSprite(sn) : null;
        if (spr) {
          ctx.save(); ctx.beginPath(); ctx.arc(lx + 38, y + (rowH - 4) / 2, 20, 0, 6.2832); ctx.fillStyle = b.mutate ? '#6a4a9a' : '#e8c890'; ctx.fill(); ctx.clip();
          const k2 = 42 / Math.max(spr.w, spr.h);
          ctx.drawImage(spr.canvas, lx + 38 - spr.w * k2 / 2, y + (rowH - 4) / 2 - spr.h * k2 / 2, spr.w * k2, spr.h * k2);
          ctx.restore();
        }
        ctx.save();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = (sel ? '900 16px' : 'bold 15px') + ' "Microsoft YaHei", sans-serif';
        ctx.fillStyle = sel ? '#3a1c06' : '#ffe9c8';
        ctx.fillText(b.cn, lx + 64, y + 18);
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = sel ? '#5a3208' : '#c9a878';
        ctx.fillText((b.gender === 'F' ? '♀' : '♂') + ' · 第 ' + (b.gen || 1) + ' 代' + (b.mutate ? ' · 变异' : ''), lx + 64, y + 37);
        ctx.restore();
        this.buttons.push({ x: lx + 10, y: y, w: lw - 20, h: rowH - 4, cb: () => { if (this.codexHybrid !== i) { this.codexHybrid = i; Sound.sfx('menu_select', 0.24); } } });
      }
    }
    ctx.restore();
    // detail panel
    const dx = 304, dy = 86, dw = 948, dh = 506;
    rf(ctx, dx + 6, dy + 8, dw, dh, 22, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, dx, dy, dw, dh, 22, '#f6e9cd', '#6a3c14', 6);
    rf(ctx, dx + 8, dy + 8, dw - 16, dh - 16, 16, null, 'rgba(140,90,35,0.4)', 3);
    if (!hs.length) {
      strokeText(ctx, '杂交小鸟图鉴', dx + dw / 2, dy + 120, '900 32px "Microsoft YaHei", "Arial Black", sans-serif', '#5a2f0e', null, 0);
      strokeText(ctx, '在孵化实验室里选一只 ♂ 公鸟和一只 ♀ 母鸟，就能孵出继承父母特征的新品种！', dx + dw / 2, dy + 176, 'bold 17px "Microsoft YaHei", sans-serif', '#7a5220', null, 0);
      strokeText(ctx, '每只杂交鸟都会收录进这里，可查看它的父母、代数、必杀技、武器与属性。', dx + dw / 2, dy + 210, 'bold 15px "Microsoft YaHei", sans-serif', '#8a6238', null, 0);
      const bx = dx + dw / 2 - 150, by = dy + 270, bw2 = 300, bh2 = 58;
      const hov = this._mx >= bx && this._mx <= bx + bw2 && this._my >= by && this._my <= by + bh2;
      rf(ctx, bx + 3, by + 4, bw2, bh2, 18, 'rgba(0,0,0,0.25)', null, 0);
      rf(ctx, bx, by, bw2, bh2, 18, hov ? '#ffe86a' : '#ffd84a', '#4a2408', 4);
      strokeText(ctx, '去孵化实验室培育 ▶', bx + bw2 / 2, by + bh2 / 2 + 1, '900 21px "Microsoft YaHei", sans-serif', '#3a1c06', null, 0);
      this.buttons.push({ x: bx, y: by, w: bw2, h: bh2, cb: () => { Sound.sfx('menu_select', 0.3); this._openLab(); } });
    } else {
      const si = clamp(this.codexHybrid || 0, 0, hs.length - 1);
      const b = hs[si];
      // header
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.font = '900 30px "Microsoft YaHei", "Arial Black", sans-serif';
      ctx.fillStyle = '#5a2f0e'; ctx.fillText(b.cn, dx + 30, dy + 42);
      const nw = ctx.measureText(b.cn).width;
      ctx.font = '900 16px "Arial Black", sans-serif'; ctx.fillStyle = '#b06a24';
      ctx.fillText((b.ai ? (b.en || '').replace(/ · GEN.*/, '') : ''), dx + 42 + nw, dy + 46);
      ctx.restore();
      strokeText(ctx, (b.mutate ? '★ 变异种' : '普通杂交') + ' · ' + (b.gender === 'F' ? '♀ 母' : '♂ 公') + ' · 第 ' + (b.gen || 1) + ' 代', dx + dw - 24, dy + 42, 'bold 15px "Microsoft YaHei", sans-serif', b.mutate ? '#7a3a9a' : '#7a5220', null, 0, 'right');
      // art stage
      const ax = dx + 30, ay = dy + 78, aw = 330, ah = 300;
      ctx.save();
      rr(ctx, ax, ay, aw, ah, 16); ctx.clip();
      const ag = ctx.createLinearGradient(0, ay, 0, ay + ah);
      if (b.mutate) { ag.addColorStop(0, '#6a4aa8'); ag.addColorStop(1, '#2a1848'); }
      else { ag.addColorStop(0, '#ffd88a'); ag.addColorStop(1, '#b85a1c'); }
      ctx.fillStyle = ag; ctx.fillRect(ax, ay, aw, ah);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let s = 0; s < 10; s++) { ctx.save(); ctx.translate(ax + aw / 2, ay + ah * 0.48); ctx.rotate(s * Math.PI / 5 + t * 0.12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(260, -22); ctx.lineTo(260, 22); ctx.closePath(); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(ax + aw / 2, ay + ah - 38, 86, 14, 0, 0, 6.2832); ctx.fill();
      const sn = this._ensureHybridSprite(b); const spr = sn ? Bank.getSprite(sn) : null;
      if (spr) {
        const k = Math.min(236 / spr.w, 236 / spr.h);
        const bob = Math.sin(t * 2.2) * 5;
        ctx.drawImage(spr.canvas, ax + aw / 2 - spr.w * k / 2, ay + ah * 0.46 - spr.h * k / 2 + bob, spr.w * k, spr.h * k);
      }
      rf(ctx, ax + 10, ay + 10, 86, 30, 10, 'rgba(20,12,8,0.72)', 'rgba(255,220,150,0.7)', 2);
      strokeText(ctx, '杂交种', ax + 53, ay + 26, '900 15px "Microsoft YaHei", sans-serif', '#ffe27a', null, 0);
      ctx.restore();
      rf(ctx, ax, ay, aw, ah, 16, null, 'rgba(90,52,16,0.7)', 4);
      // parents line under stage
      const paCn = (b.parents && b.parents.pa && b.parents.pa.cn) || (this._speciesInfo(b.fa) || {}).cn || b.fa || '？';
      const pbCn = (b.parents && b.parents.pb && b.parents.pb.cn) || (this._speciesInfo(b.ma) || {}).cn || b.ma || '？';
      strokeText(ctx, '母方「' + pbCn + '」 × 父方「' + paCn + '」', ax + aw / 2, ay + ah + 28, '900 19px "Microsoft YaHei", "Arial Black", sans-serif', '#5a2f0e', null, 0);
      strokeText(ctx, '以母方为底 · 父方眼睛 / 眉毛 / 喙 / 尾巴 · 官方素材拼接', ax + aw / 2, ay + ah + 54, 'bold 13px "Microsoft YaHei", sans-serif', '#8a6238', null, 0);
      // info column
      const ix = dx + 386, iy = dy + 92, iw = dw - 386 - 34;
      ctx.save();
      ctx.font = '900 19px "Microsoft YaHei", sans-serif';
      const abTxt = '必杀技：' + (sl[b.specialty] || '无必杀');
      const abw = Math.min(iw, ctx.measureText(abTxt).width + 44);
      rf(ctx, ix + 3, iy + 4, abw, 44, 14, 'rgba(0,0,0,0.2)', null, 0);
      rf(ctx, ix, iy, abw, 44, 14, '#e07a1c', '#5a2c08', 3);
      strokeText(ctx, abTxt, ix + abw / 2, iy + 23, '900 19px "Microsoft YaHei", sans-serif', '#fff8e6', null, 0);
      ctx.restore();
      // weapon chip
      const wpn = wl[b.weapon || 'none'] || '无武器';
      rf(ctx, ix + abw + 12, iy + 3, 130, 40, 12, 'rgba(120,80,40,0.15)', 'rgba(90,52,16,0.5)', 2);
      strokeText(ctx, '武器：' + wpn, ix + abw + 77, iy + 24, '900 15px "Microsoft YaHei", sans-serif', '#5a2f0e', null, 0);
      // stats bars (derived from radius / density / generation / specialty)
      const spInfo = this._speciesInfo(b.sp) || {};
      const stats = [
        Math.max(1, Math.min(5, Math.round((b.radius || 1) * 2.2))),
        Math.max(1, Math.min(5, Math.round((b.density || 6) / 2.6))),
        Math.max(1, Math.min(5, Math.round(2 + (b.gen || 1) * 0.5 + ((b.radius || 1) - 0.9)))),
        Math.max(1, Math.min(5, Math.round(2 + (b.specialty === 'BOOST' ? 2 : 0) + (b.weapon === 'boomerang' ? 1 : 0))))
      ];
      const statNames = ['体型', '重量', '冲撞', '速度'];
      for (let i = 0; i < 4; i++) {
        const sy = iy + 72 + i * 34;
        strokeText(ctx, statNames[i], ix + 16, sy + 1, '900 16px "Microsoft YaHei", sans-serif', '#6a3c14', null, 0, 'left');
        for (let j = 0; j < 5; j++) rf(ctx, ix + 62 + j * 36, sy - 9, 30, 18, 6, j < stats[i] ? '#ffb020' : 'rgba(120,80,40,0.2)', 'rgba(80,45,15,0.45)', 2);
      }
      // description
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a3318';
      const descLines = [];
      const fullDesc = (b.desc || '') + '\n母方：' + pbCn + '（底模） · 父方：' + paCn + '（五官与尾巴） · 代数：第 ' + (b.gen || 1) + ' 代' + (b.mutate ? ' · 发生星辉变异' : '');
      for (const para of fullDesc.split('\n')) for (const ln of wrap(ctx, para, iw)) descLines.push(ln);
      descLines.slice(0, 6).forEach((ln, i) => ctx.fillText(ln, ix, iy + 226 + i * 27));
      ctx.restore();
      // lab button
      const bx2 = ix + iw - 186, by2 = dy + dh - 62, bw2 = 186, bh2 = 42;
      const hov = this._mx >= bx2 && this._mx <= bx2 + bw2 && this._my >= by2 && this._my <= by2 + bh2;
      rf(ctx, bx2 + 2, by2 + 3, bw2, bh2, 14, 'rgba(0,0,0,0.22)', null, 0);
      rf(ctx, bx2, by2, bw2, bh2, 14, hov ? '#ffd23a' : '#e8a02a', '#4a2408', 3);
      strokeText(ctx, '去孵化实验室 ▶', bx2 + bw2 / 2, by2 + bh2 / 2 + 1, '900 16px "Microsoft YaHei", sans-serif', '#3a1c06', null, 0);
      this.buttons.push({ x: bx2, y: by2, w: bw2, h: bh2, cb: () => { Sound.sfx('menu_select', 0.3); this._openLab(); } });
      // pager & back
      if (!this.codexTutorial) {
        const navY = H - 30;
        this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 52, navY, 38, () => this._codexFlip(-1), { glyph: '◀' });
        this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 52, navY, 38, () => this._codexFlip(1), { glyph: '▶', flipX: true });
        strokeText(ctx, (si + 1) + ' / ' + hs.length, W / 2, navY + 1, '900 16px "Arial Black", sans-serif', '#ffe9b8', 'rgba(20,10,4,0.85)', 4);
      }
    }
    if (!this.codexTutorial) this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._codexBack(); });
  };
  const _origCodexDrawPigs = App.prototype._drawCodex;
  App.prototype._drawCodex = function (ctx) {
    const t = this.time;
    if (this.codexTab === 'pigs') { _origCodexDrawPigs.call(this, ctx); return; }
    if (this.codexTab === 'hybrids') { this._drawCodexHybrids(ctx); return; }
    // Angry Birds sky backdrop + dark veil
    this._drawYardBG(ctx, t, { dim: 0.62 });
    this._drawVignette(ctx, 0.44, 0.5);
    this._drawRibbon(ctx, '图鉴 · CODEX', '小鸟多版本形态');
    this._codexTabs(ctx);
    const si = clamp(this.codexSpecies || 0, 0, BIRD_SPECIES.length - 1); this.codexSpecies = si;
    const sp = BIRD_SPECIES[si];
    if (!this.codexVer || !this._speciesForm(sp, this.codexVer)) this.codexVer = this._speciesDefaultVer(sp);
    const form = this._speciesForm(sp, this.codexVer);
    // ---------------- left species list
    const lx = 28, ly = 86, lw = 268, lh = 506, rowH = 30;
    rf(ctx, lx + 5, ly + 7, lw, lh, 20, 'rgba(0,0,0,0.4)', null, 0);
    rf(ctx, lx, ly, lw, lh, 20, 'rgba(38,24,14,0.92)', 'rgba(240,192,96,0.75)', 4);
    ctx.save();
    rr(ctx, lx + 8, ly + 8, lw - 16, lh - 16, 14); ctx.clip();
    for (let i = 0; i < BIRD_SPECIES.length; i++) {
      const s = BIRD_SPECIES[i];
      const y = ly + 8 + i * rowH;
      if (y + rowH > ly + lh - 4) break;
      const sel = i === si, hov = this._mx >= lx + 8 && this._mx <= lx + lw - 8 && this._my >= y && this._my <= y + rowH;
      rf(ctx, lx + 10, y + 1, lw - 20, rowH - 3, 9, sel ? '#ffd23a' : (hov ? 'rgba(255,225,170,0.18)' : 'rgba(255,255,255,0.05)'), sel ? '#3b1e0a' : null, sel ? 3 : 0);
      // mini icon of selected form/default form
      const dform = this._speciesForm(s, sel ? this.codexVer : this._speciesDefaultVer(s)) || s.forms[0];
      ctx.save();
      ctx.beginPath(); ctx.arc(lx + 30, y + rowH / 2, 12, 0, 6.2832); ctx.fillStyle = dform ? VER_COLOR[dform.v][0] : '#555'; ctx.fill();
      ctx.restore();
      if (dform) this._codexArt(ctx, dform.kind, dform.sprite, lx + 30, y + rowH / 2, 26, 26, 0);
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = (sel ? '900 16px' : 'bold 15px') + ' "Microsoft YaHei", sans-serif';
      ctx.fillStyle = sel ? '#3a1c06' : '#ffe9c8';
      ctx.fillText(s.cn, lx + 50, y + rowH / 2 + 1);
      ctx.textAlign = 'right'; ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = sel ? '#5a3208' : '#c9a878';
      ctx.fillText(s.forms.length + ' 形态', lx + lw - 18, y + rowH / 2 + 1);
      ctx.restore();
      this.buttons.push({ x: lx + 10, y: y, w: lw - 20, h: rowH - 2, cb: () => { if (this.codexSpecies !== i) { this.codexSpecies = i; this.codexVer = null; Sound.sfx('menu_select', 0.24); } } });
    }
    ctx.restore();
    // ---------------- detail panel
    const dx = 304, dy = 86, dw = 948, dh = 506;
    rf(ctx, dx + 6, dy + 8, dw, dh, 22, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, dx, dy, dw, dh, 22, '#f6e9cd', '#6a3c14', 6);
    rf(ctx, dx + 8, dy + 8, dw - 16, dh - 16, 16, null, 'rgba(140,90,35,0.4)', 3);
    // header
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '900 30px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.fillStyle = '#5a2f0e'; ctx.fillText(sp.cn, dx + 30, dy + 42);
    const nw = ctx.measureText(sp.cn).width;
    ctx.font = '900 17px "Arial Black", sans-serif'; ctx.fillStyle = '#b06a24';
    ctx.fillText(sp.en, dx + 42 + nw, dy + 46);
    ctx.restore();
    // availability
    const avail = sp.forms.map(f => VER_LABEL[f.v]);
    strokeText(ctx, '登场版本：' + avail.join(' / '), dx + dw - 24, dy + 42, 'bold 15px "Microsoft YaHei", sans-serif', '#7a5220', null, 0, 'right');
    // version tabs
    const tx0 = dx + 30, tabW = 142, tabH = 38, tabGap = 8, ty = dy + 72;
    for (let i = 0; i < VER_ORDER.length; i++) {
      const v = VER_ORDER[i], f = this._speciesForm(sp, v), active = v === this.codexVer;
      const x = tx0 + i * (tabW + tabGap), y = ty;
      const hov = this._mx >= x && this._mx <= x + tabW && this._my >= y && this._my <= y + tabH;
      rf(ctx, x + 2, y + 3, tabW, tabH, 12, 'rgba(0,0,0,0.2)', null, 0);
      const bg = active ? '#ffd23a' : (f ? (hov ? '#9a6a34' : '#7a4c1e') : 'rgba(120,90,60,0.25)');
      rf(ctx, x, y, tabW, tabH, 12, bg, active ? '#3b1e0a' : 'rgba(80,45,15,0.55)', active ? 4 : 2);
      strokeText(ctx, VER_LABEL[v] + (f ? '' : ' · 未登场'), x + tabW / 2, y + tabH / 2 + 1, '900 16px "Microsoft YaHei", "Arial Black", sans-serif', active ? '#3a1c06' : (f ? '#ffe9c8' : 'rgba(120,95,65,0.8)'), null, 0);
      if (f) this.buttons.push({ x: x, y: y, w: tabW, h: tabH, cb: () => { if (this.codexVer !== v) { this.codexVer = v; Sound.sfx('menu_select', 0.24); } } });
    }
    // art stage
    const ax = dx + 30, ay = dy + 128, aw = 330, ah = 292;
    ctx.save();
    rr(ctx, ax, ay, aw, ah, 16); ctx.clip();
    const col = VER_COLOR[form.v] || VER_COLOR.classic;
    const ag = ctx.createLinearGradient(0, ay, 0, ay + ah);
    ag.addColorStop(0, col[0]); ag.addColorStop(1, col[1]);
    ctx.fillStyle = ag; ctx.fillRect(ax, ay, aw, ah);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let s = 0; s < 10; s++) { ctx.save(); ctx.translate(ax + aw / 2, ay + ah * 0.48); ctx.rotate(s * Math.PI / 5 + t * 0.12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(260, -22); ctx.lineTo(260, 22); ctx.closePath(); ctx.fill(); ctx.restore(); }
    if (form.v === 'space' || form.v === 'sw') { ctx.fillStyle = '#fff'; for (let s = 0; s < 16; s++) { const sx = (s * 73 + 17) % (aw - 30) + ax + 15, sy = (s * 41 + 9) % (ah - 50) + ay + 14; ctx.globalAlpha = 0.45 + 0.45 * Math.sin(t * 2 + s); ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, 6.2832); ctx.fill(); } ctx.globalAlpha = 1; }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(ax + aw / 2, ay + ah - 36, 86, 14, 0, 0, 6.2832); ctx.fill();
    this._codexArt(ctx, form.kind, form.sprite, ax + aw / 2, ay + ah * 0.46 + Math.sin(t * 2.2) * 5, 236, 200, 0);
    // version corner badge
    rf(ctx, ax + 10, ay + 10, 96, 30, 10, 'rgba(20,12,8,0.72)', 'rgba(255,220,150,0.7)', 2);
    strokeText(ctx, VER_LABEL[form.v], ax + 58, ay + 26, '900 15px "Microsoft YaHei", sans-serif', '#ffe27a', null, 0);
    ctx.restore();
    rf(ctx, ax, ay, aw, ah, 16, null, 'rgba(90,52,16,0.7)', 4);
    // form title under stage
    strokeText(ctx, form.title, ax + aw / 2, ay + ah + 26, '900 20px "Microsoft YaHei", "Arial Black", sans-serif', '#5a2f0e', null, 0);
    // info column
    const ix = dx + 386, iy = dy + 132, iw = dw - 386 - 34;
    // ability chip
    ctx.save();
    ctx.font = '900 19px "Microsoft YaHei", sans-serif';
    const abTxt = '必杀技：' + form.ability;
    const abw = Math.min(iw, ctx.measureText(abTxt).width + 44);
    rf(ctx, ix + 3, iy + 4, abw, 44, 14, 'rgba(0,0,0,0.2)', null, 0);
    rf(ctx, ix, iy, abw, 44, 14, '#e07a1c', '#5a2c08', 3);
    strokeText(ctx, abTxt, ix + abw / 2, iy + 23, '900 19px "Microsoft YaHei", sans-serif', '#fff8e6', null, 0);
    ctx.restore();
    // stats bars
    const statNames = ['体型', '重量', '冲撞', '速度'];
    for (let i = 0; i < 4; i++) {
      const sy = iy + 68 + i * 34;
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6a3c14';
      ctx.fillText(statNames[i], ix, sy + 1);
      ctx.restore();
      const val = (form.stats && form.stats[i]) || 3;
      for (let j = 0; j < 5; j++) {
        rf(ctx, ix + 62 + j * 36, sy - 9, 30, 18, 6, j < val ? '#ffb020' : 'rgba(120,80,40,0.2)', 'rgba(80,45,15,0.45)', 2);
      }
    }
    // description
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a3318';
    const dlines = [];
    for (const para of form.desc.split('\n')) for (const ln of wrap(ctx, para, iw)) dlines.push(ln);
    dlines.slice(0, 5).forEach((ln, i) => ctx.fillText(ln, ix, iy + 222 + i * 28));
    ctx.restore();
    // tut button
    const tut = form.tut && this._codexHas(form.kind, form.tut) ? form.tut : null;
    if (tut) {
      const bx2 = ix, by2 = dy + dh - 62, bw2 = 186, bh2 = 42;
      const hov = this._mx >= bx2 && this._mx <= bx2 + bw2 && this._my >= by2 && this._my <= by2 + bh2;
      rf(ctx, bx2 + 2, by2 + 3, bw2, bh2, 14, 'rgba(0,0,0,0.22)', null, 0);
      rf(ctx, bx2, by2, bw2, bh2, 14, hov ? '#ffd23a' : '#e8a02a', '#4a2408', 3);
      strokeText(ctx, '查看首次展示图 ▶', bx2 + bw2 / 2, by2 + bh2 / 2 + 1, '900 16px "Microsoft YaHei", sans-serif', '#3a1c06', null, 0);
      this.buttons.push({ x: bx2, y: by2, w: bw2, h: bh2, cb: () => { this.codexTutorial = { comp: tut, t: 0 }; Sound.sfx('menu_select', 0.3); } });
    }
    // other forms strip (below stage, inside left bottom)
    strokeText(ctx, '其他版本形态：', ax + 4, ay + ah + 60, 'bold 13px "Microsoft YaHei", sans-serif', '#7a5220', null, 0, 'left');
    let ofx = ax + 96;
    for (let i = 0; i < sp.forms.length; i++) {
      const f = sp.forms[i];
      if (ofx + 40 > ax + aw) break;
      const sel = f.v === form.v;
      const cx2 = ofx + 17, cy2 = ay + ah + 60;
      ctx.save();
      ctx.beginPath(); ctx.arc(cx2, cy2, 16, 0, 6.2832); ctx.fillStyle = VER_COLOR[f.v][0]; ctx.fill();
      ctx.lineWidth = sel ? 4 : 2; ctx.strokeStyle = sel ? '#ffd23a' : 'rgba(60,30,8,0.7)'; ctx.stroke();
      ctx.restore();
      this._codexArt(ctx, f.kind, f.sprite, cx2, cy2, 27, 27, 0);
      this.buttons.push({ x: ofx, y: cy2 - 18, w: 36, h: 36, cb: () => { if (this.codexVer !== f.v) { this.codexVer = f.v; Sound.sfx('menu_select', 0.24); } } });
      ofx += 38;
    }
    // pager & back
    if (!this.codexTutorial) {
      const navY = H - 30;
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 52, navY, 38, () => this._codexFlip(-1), { glyph: '◀' });
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 52, navY, 38, () => this._codexFlip(1), { glyph: '▶', flipX: true });
      strokeText(ctx, (si + 1) + ' / ' + BIRD_SPECIES.length, W / 2, navY + 1, '900 16px "Arial Black", sans-serif', '#ffe9b8', 'rgba(20,10,4,0.85)', 4);
      this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._codexBack(); });
    } else {
      this._drawTutorialPanel(ctx, this.codexTutorial.comp, this.codexTutorial.t, 1);
      this.buttons = [{ x: 0, y: 0, w: W, h: H, cb: () => { if (this.codexTutorial && this.codexTutorial.t > 0.22) { this.codexTutorial = null; Sound.sfx('menu_select', 0.3); } } }];
    }
  };

  /* =====================================================================================
     5. Story-chain continuity — always follow STORY_ORDER2 when playing through story mode */
  App.prototype._storyChapterEndNext = function (meta) {
    if (!this.storyFlow || !meta || !meta.chapter || !meta.page) return false;
    const ch = meta.chapter, pg = meta.page;
    const lastLevel = meta.idx + 1 >= (pg.levels ? pg.levels.length : (meta.total || 1));
    const lastPage = meta.pageIdx + 1 >= (ch.pages ? ch.pages.length : 1);
    if (!(lastLevel && lastPage)) return false;
    const sid = this._stageIdOfChapter ? this._stageIdOfChapter(meta.kind, ch) : null;
    if (!sid || !this._storyChainNext) return false;
    this._storyChainNext(sid);
    return true;
  };
  App.prototype.nextClassicLevel = function (key) {
    const meta = this.classicLevelMeta(key) || {};
    const go = () => {
      if (this._storyChapterEndNext(meta)) return;
      if (meta.nextKey) { this.startClassicLevel(meta.nextKey, { skipIntro: true }); return; }
      this.backToClassicLevels();
    };
    if (meta.kind === 'classic' && meta.clear && this.playClassicCutscene) {
      // keep storyFlow across the clear cutscene
      const flow = this.storyFlow;
      this.playClassicCutscene(meta.clear, () => { this.storyFlow = flow; go(); });
      return;
    }
    go();
  };
  App.prototype.nextLevel = function (key) {
    const D = window.GAME_DATA || {};
    for (const ch of (D.chapters || [])) {
      const idx = (ch.entries || []).findIndex(e => e.type === 'level' && e.key === key);
      if (idx >= 0) { this._continueAfter(ch, idx); return; }
    }
    this.backToLevels();
  };
  App.prototype._continueAfter = function (ch, idx) {
    for (let i = idx + 1; i < (ch.entries || []).length; i++) {
      const e = ch.entries[i];
      if (e.type === 'level') { this.startLevel(e.key); return; }
      if (e.type === 'comic') { this.playComic(e, () => this._continueAfter(ch, i)); return; }
    }
    if (this.storyFlow && this._storyChainNext) {
      const sid = this._stageIdOfChapter && this._stageIdOfChapter('space', ch);
      if (sid) { this._storyChainNext(sid); return; }
    }
    this.backToLevels();
  };

})();
