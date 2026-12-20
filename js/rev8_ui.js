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
  /* 点击戴夫：播放从 PvZ 原版提取的 Crazy Dave 语音（assets/audio/dave/*.mp3）+ 对应字幕气泡 */
  const DAVE_VOICE_DIR = 'assets/audio/dave/';
  const DAVE_BARKS = [
    { clip: 'crazydaveshort1', dur: 1.12, text: '歪比巴卜！' },
    { clip: 'crazydaveshort2', dur: 0.94, text: '嘿！有脑子吗？' },
    { clip: 'crazydaveshort3', dur: 1.20, text: '戴夫来了！' },
    { clip: 'crazydavelong1', dur: 1.91, text: '我脑子里全是玉米卷！' },
    { clip: 'crazydavelong2', dur: 2.04, text: '别碰我的车，佩内洛普！' },
    { clip: 'crazydavelong3', dur: 1.99, text: '嘿！我想起什么了……算了！' },
    { clip: 'crazydaveextralong1', dur: 3.24, text: '僵尸爱脑子，我爱玉米卷！' },
    { clip: 'crazydaveextralong2', dur: 2.82, text: '鸟蛋、猪，全在我的车里！' },
    { clip: 'crazydaveextralong3', dur: 2.30, text: '你需要更多小鸟！听戴夫的！' },
    { clip: 'crazydavescream', dur: 1.46, text: '啊——！别动玉米卷！' },
    { clip: 'crazydavescream2', dur: 1.49, text: '哇啊啊——！佩内洛普！' },
    { clip: 'crazydavecrazy', dur: 2.38, text: '歪比歪比，巴卜巴卜！' }
  ];
  /* 教学步骤开场语音：从较长的戴夫原版语音里随机挑一条（避免和上一条重复） */
  const DAVE_STEP_CLIPS = ['crazydavelong1', 'crazydavelong2', 'crazydavelong3', 'crazydaveextralong1', 'crazydaveextralong2', 'crazydaveextralong3', 'crazydavecrazy'];
  App.prototype._daveStepVoice = function () {
    let idx = Math.floor(Math.random() * DAVE_STEP_CLIPS.length);
    if (DAVE_STEP_CLIPS.length > 1 && idx === this._daveStepVoiceLast) idx = (idx + 1) % DAVE_STEP_CLIPS.length;
    this._daveStepVoiceLast = idx;
    try { Sound.voice(DAVE_VOICE_DIR + DAVE_STEP_CLIPS[idx] + '.mp3', 0.72); } catch (e) {}
  };
  App.prototype._daveBarkNow = function () {
    let idx = Math.floor(Math.random() * DAVE_BARKS.length);
    if (DAVE_BARKS.length > 1 && idx === this._daveBarkLast) idx = (idx + 1) % DAVE_BARKS.length;
    this._daveBarkLast = idx;
    const b = DAVE_BARKS[idx];
    this._daveBarkText = b.text;
    this._daveBarkDur = Math.max(1.2, (b.dur || 1.6) + 0.45);
    this._daveBarkT0 = performance.now();
    try { Sound.voice(DAVE_VOICE_DIR + b.clip + '.mp3', 0.88); } catch (e) {}
  };
  App.prototype._daveBarkActive = function () {
    if (!this._daveBarkText) return null;
    const bt = (performance.now() - (this._daveBarkT0 || 0)) / 1000;
    const dur = this._daveBarkDur || 2.6;
    if (bt > dur) { this._daveBarkText = null; return null; }
    return { text: this._daveBarkText, t: bt, k: Math.min(1, bt / 0.16), out: bt > dur - 0.35 ? Math.max(0, (dur - bt) / 0.35) : 1 };
  };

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
          try { if (window.app) { window.app._miniCache = {}; window.app._entryBdCache = {}; } } catch (e) {}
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
  const ENTRY_ROTATE_MS = 6500;
  const ENTRY_FADE_MS = 650;
  App.prototype._entrySwitch = function (idx, auto) {
    const n = ENTRY_TITLES.length;
    const next = ((idx % n) + n) % n;
    if (this._entryPick === undefined) this._entryPick = 0;
    if (next === this._entryPick) { this._entryPickAt = performance.now(); return; }
    this._entryPrev = this._entryPick;
    this._entryPick = next;
    this._entryPickAt = performance.now();
    this._entryFadeT0 = this._entryPickAt;
    if (!auto) { try { Sound.sfx('menu_select', 0.26); } catch (e) {} }
    try { if (this._preloadVersions) this._preloadVersions(); } catch (e) {}
  };
  App.prototype._drawSoundIcon = function (ctx, x, y, on, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -4); ctx.lineTo(-4, -4); ctx.lineTo(3, -10); ctx.lineTo(3, 10); ctx.lineTo(-4, 4); ctx.lineTo(-9, 4); ctx.closePath();
    ctx.fill();
    if (on) {
      ctx.beginPath(); ctx.arc(4, 0, 7, -0.85, 0.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(4, 0, 12, -0.85, 0.85); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(7, -5); ctx.lineTo(15, 5); ctx.moveTo(15, -5); ctx.lineTo(7, 5); ctx.stroke();
    }
    ctx.restore();
  };
  App.prototype._drawEntry = function (ctx) {
    const t = this.time;
    const now = performance.now();
    // 全屏点击先入栈（最低优先级），后面的版本标签 / 车 / 戴夫 / 开始 / 声音按钮才能覆盖它
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => this._startFromEntry() });
    if (this._entryPick === undefined) { this._entryPick = 0; this._entryPickAt = now; }
    if (!this._entryPickAt) this._entryPickAt = now;
    // 自动轮播六部曲欢迎页
    if (now - this._entryPickAt > ENTRY_ROTATE_MS) this._entrySwitch((this._entryPick + 1) % ENTRY_TITLES.length, true);
    const n = ENTRY_TITLES.length;
    const p = ENTRY_TITLES[((this._entryPick % n) + n) % n];
    const prevP = (this._entryPrev !== undefined && this._entryPrev !== null && this._entryPrev !== this._entryPick) ? ENTRY_TITLES[((this._entryPrev % n) + n) % n] : null;
    const fadeK = prevP ? clamp((now - (this._entryFadeT0 || 0)) / ENTRY_FADE_MS, 0, 1) : 1;
    const ease = fadeK < 0.5 ? 2 * fadeK * fadeK : 1 - Math.pow(-2 * fadeK + 2, 2) / 2;
    if (prevP && fadeK >= 1) this._entryPrev = null;

    // ---------------- 各版本官方欢迎画面背景（切换时交叉淡入淡出）
    const bdCur = this._entryBackdropCanvas(p.ver, this._entryTheme(p));
    const bdPrev = prevP ? this._entryBackdropCanvas(prevP.ver, this._entryTheme(prevP)) : null;
    if (!bdCur) this._drawYardBG(ctx, t);
    if (prevP && bdPrev) { ctx.save(); ctx.globalAlpha = 1 - ease; ctx.drawImage(bdPrev, 0, 0, W, H); ctx.restore(); }
    if (bdCur) { ctx.save(); ctx.globalAlpha = prevP ? ease : 1; ctx.drawImage(bdCur, 0, 0, W, H); ctx.restore(); }
    // 统一色调：顶部/底部压暗 + 右侧暖光
    let gg = ctx.createLinearGradient(0, 0, 0, 170);
    gg.addColorStop(0, 'rgba(6,10,24,0.62)'); gg.addColorStop(1, 'rgba(6,10,24,0)');
    ctx.fillStyle = gg; ctx.fillRect(0, 0, W, 170);
    gg = ctx.createLinearGradient(0, H - 250, 0, H);
    gg.addColorStop(0, 'rgba(6,8,18,0)'); gg.addColorStop(0.55, 'rgba(6,8,18,0.52)'); gg.addColorStop(1, 'rgba(6,8,18,0.86)');
    ctx.fillStyle = gg; ctx.fillRect(0, H - 250, W, 250);
    const glow = ctx.createRadialGradient(1050, 470, 40, 1050, 470, 390);
    glow.addColorStop(0, 'rgba(255,236,170,0.30)'); glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow; ctx.fillRect(650, 50, 630, 670);

    const STAGE_CX = 492;
    const drawTitleGroup = (pp, alpha) => {
      ctx.save(); ctx.globalAlpha = alpha;
      const logoR = this._entryLogo(pp);
      const logoH = 86;
      let lw = logoR ? Math.min(474, logoH * logoR.w / logoR.h) : 420;
      const badgeW = 146;
      const groupW = lw + 14 + badgeW;
      const gx = STAGE_CX - groupW / 2;
      const titleY = 80;
      if (logoR) {
        const lh = lw * logoR.h / logoR.w;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 7;
        ctx.drawImage(logoR.canvas, gx, titleY - lh / 2, lw, lh);
        ctx.restore();
      } else {
        this._hubDrawLogoOrText(ctx, pp.ver, null, pp.title, gx + lw / 2, titleY, lw, 74, pp.c1, pp.c2);
      }
      // 重做「杂交版」徽章：暗红烫金圆角印章，取代原先拉伸描边大字
      const bx = gx + lw + 14 + badgeW / 2, by = titleY + 2;
      ctx.save();
      ctx.translate(bx, by); ctx.rotate(-0.045);
      rf(ctx, -badgeW / 2 + 3, -31 + 5, badgeW, 62, 18, 'rgba(0,0,0,0.42)', null, 0);
      const bg = ctx.createLinearGradient(0, -31, 0, 31);
      bg.addColorStop(0, '#ee5540'); bg.addColorStop(0.48, '#c62b22'); bg.addColorStop(1, '#8a1814');
      rf(ctx, -badgeW / 2, -31, badgeW, 62, 18, bg, '#ffe6a8', 3.5);
      rf(ctx, -badgeW / 2 + 5, -26, badgeW - 10, 52, 14, null, 'rgba(255,230,168,0.55)', 1.5);
      const gl = ctx.createLinearGradient(0, -26, 0, 6);
      gl.addColorStop(0, 'rgba(255,255,255,0.34)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      rf(ctx, -badgeW / 2 + 8, -25, badgeW - 16, 26, 10, gl, null, 0);
      strokeText(ctx, '杂交版', 0, -6, '900 31px "Microsoft YaHei", "Arial Black", sans-serif', '#fff8e6', 'rgba(78,12,8,0.9)', 5);
      strokeText(ctx, 'H Y B R I D', 0, 19, '900 9px "Arial Black", Arial, sans-serif', '#ffe6a8', null, 0);
      ctx.restore();
      ctx.restore();
    };
    const drawSub = (pp, alpha) => {
      const subTxt = pp.cn + '  ·  ' + pp.title + '  —  六部曲合集';
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.font = '900 15px "Microsoft YaHei", "Arial Black", sans-serif';
      const sw2 = Math.min(580, ctx.measureText(subTxt).width + 52);
      rf(ctx, STAGE_CX - sw2 / 2, 142, sw2, 32, 16, 'rgba(18,10,6,0.72)', 'rgba(255,214,120,0.55)', 2);
      strokeText(ctx, subTxt, STAGE_CX, 159, '900 15px "Microsoft YaHei", "Arial Black", sans-serif', '#ffe9b8', null, 0);
      ctx.restore();
    };
    const drawCast = (pp, alpha) => {
      const casts = (pp.cast || []).map(c => {
        let nm = c.sprite || null;
        if (!nm && c.def && this._verDefSprite) nm = this._verDefSprite(c.mode, c.def);
        return { mode: c.mode, name: nm };
      });
      const groundSy = H * (pp.groundY || 0.855);
      const castX = 238, castY = groundSy + 4;
      ctx.save(); ctx.globalAlpha = alpha;
      const sp = ctx.createRadialGradient(castX, castY, 10, castX, castY, 170);
      sp.addColorStop(0, 'rgba(255,250,210,0.32)'); sp.addColorStop(1, 'rgba(255,250,210,0)');
      ctx.fillStyle = sp; ctx.beginPath(); ctx.ellipse(castX, castY, 170, 44, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.beginPath(); ctx.ellipse(castX, castY, 104, 17, 0, 0, 6.2832); ctx.fill();
      if (casts.length === 1 && casts[0].name) {
        this._hubDrawSpriteFit(ctx, casts[0].mode, casts[0].name, castX, castY - 92 + Math.sin(t * 2.0) * 6, 190);
      } else if (casts.length >= 2) {
        if (casts[0].name) this._hubDrawSpriteFit(ctx, casts[0].mode, casts[0].name, castX - 74, castY - 80 + Math.sin(t * 2.1) * 5, 136);
        if (casts[1].name) this._hubDrawSpriteFit(ctx, casts[1].mode, casts[1].name, castX + 78, castY - 86 + Math.sin(t * 2.1 + 1.1) * 5, 146);
      }
      ctx.restore();
    };
    if (prevP) { drawTitleGroup(prevP, 1 - ease); drawSub(prevP, 1 - ease); drawCast(prevP, 1 - ease); }
    drawTitleGroup(p, prevP ? ease : 1);
    drawSub(p, prevP ? ease : 1);
    drawCast(p, prevP ? ease : 1);

    // ---------------- 版本标签栏 + 轮播进度条
    const pillY = 186, pw2 = 102, ph2 = 34, gap = 8;
    const rowW = ENTRY_TITLES.length * pw2 + (ENTRY_TITLES.length - 1) * gap;
    const px0 = STAGE_CX - rowW / 2;
    rf(ctx, px0 - 12, pillY - 8, rowW + 24, ph2 + 16, 25, 'rgba(14,9,6,0.52)', 'rgba(255,220,150,0.28)', 2);
    for (let i = 0; i < ENTRY_TITLES.length; i++) {
      const it = ENTRY_TITLES[i];
      const on = it.key === p.key;
      const bx = px0 + i * (pw2 + gap);
      const hov = this._mx >= bx && this._mx <= bx + pw2 && this._my >= pillY && this._my <= pillY + ph2;
      if (on) {
        const pg = ctx.createLinearGradient(0, pillY, 0, pillY + ph2);
        pg.addColorStop(0, '#ffe86a'); pg.addColorStop(1, '#f0a020');
        rf(ctx, bx, pillY, pw2, ph2, 17, pg, '#3b1e0a', 3);
      } else {
        rf(ctx, bx, pillY, pw2, ph2, 17, hov ? 'rgba(255,230,170,0.26)' : 'rgba(24,14,8,0.72)', hov ? 'rgba(255,230,170,0.8)' : 'rgba(255,220,150,0.4)', 2);
      }
      strokeText(ctx, it.cn, bx + pw2 / 2, pillY + ph2 / 2 + 1, '900 14px "Microsoft YaHei", sans-serif', on ? '#3a1c06' : '#ffe9c8', null, 0);
      if (!on) this.buttons.push({ x: bx, y: pillY, w: pw2, h: ph2, cb: () => { this._entrySwitch(i, false); } });
    }
    const prog = clamp((now - this._entryPickAt) / ENTRY_ROTATE_MS, 0, 1);
    const pby = pillY + ph2 + 8;
    rf(ctx, px0, pby, rowW, 4, 2, 'rgba(255,255,255,0.16)', null, 0);
    if (prog > 0.01) rf(ctx, px0, pby, Math.max(4, rowW * prog), 4, 2, '#ffc83a', null, 0);
    strokeText(ctx, '自动轮播六部曲欢迎画面 · 点击标签可切换', STAGE_CX, pby + 20, 'bold 12px "Microsoft YaHei", sans-serif', 'rgba(255,245,220,0.82)', 'rgba(16,10,4,0.7)', 3);

    // ---------------- 戴夫的车（可点击进入孵化基地）+ 戴夫
    const car = window.HubArt && HubArt.imgs && HubArt.imgs.car;
    const carCx = 1082, carBottom = 682, carW = 476;
    const daveX = 962, daveFoot = 704, daveS = 0.52;
    const daveHov = this._mx >= daveX - 96 && this._mx <= daveX + 96 && this._my >= 282 && this._my <= 706;
    const carHov = !daveHov && this._mx >= 850 && this._mx <= 1264 && this._my >= 318 && this._my <= 688;
    if (car) {
      const cw = carW, ch = cw * car.height / car.width;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath(); ctx.ellipse(carCx, carBottom - 10, cw * 0.44, 22, 0, 0, 6.2832); ctx.fill();
      if (carHov) { ctx.shadowColor = 'rgba(255,214,110,0.95)'; ctx.shadowBlur = 26; }
      else { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8; }
      ctx.drawImage(car, carCx - cw / 2, carBottom - ch, cw, ch);
      ctx.restore();
      if (carHov) {
        rf(ctx, carCx - 96, 274, 192, 32, 16, 'rgba(20,12,6,0.9)', '#ffd47a', 2.5);
        strokeText(ctx, '点击车 → 孵化基地', carCx, 291, '900 15px "Microsoft YaHei", sans-serif', '#ffe9b8', null, 0);
      }
    }
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(daveX, daveFoot - 8, 96, 17, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
    const bark = this._daveBarkActive ? this._daveBarkActive() : null;
    const dt = t % 9;
    const idleAnim = dt < 4.6 ? 'idle' : (dt < 5.2 ? 'blink' : (dt < 6.9 ? 'blahblah' : 'smalltalk'));
    const barkAnim = (Math.floor(t * 7) % 3 === 0) ? 'mediumtalk' : (Math.floor(t * 7) % 3 === 1 ? 'smalltalk' : 'blahblah');
    const anim = bark ? barkAnim : idleAnim;
    if (window.DaveArt && window.DaveArt.ready) {
      if (window.DaveArt.shadow) window.DaveArt.shadow(ctx, daveX, daveFoot, daveS, 0.28);
      window.DaveArt.draw(ctx, daveX, daveFoot, daveS, anim, t, {});
    } else if (this._drawDaveFigure) this._drawDaveFigure(ctx, daveX, daveFoot, daveS * 1.5, { talk: !!bark });
    // 戴夫气泡
    const bww = 286, bhh = 100, bxc = 838, byc = 122;
    const bk = bark ? bark.k : 1;
    ctx.save();
    if (bark) { ctx.translate(bxc + bww / 2, byc + bhh); ctx.scale(0.9 + 0.1 * bk, 0.9 + 0.1 * bk); ctx.translate(-(bxc + bww / 2), -(byc + bhh)); }
    ctx.save();
    ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#2e1a08'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(bxc + 176, byc + bhh - 5); ctx.lineTo(bxc + 206, byc + bhh + 44); ctx.lineTo(bxc + 222, byc + bhh - 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    rf(ctx, bxc + 4, byc + 5, bww, bhh, 26, 'rgba(0,0,0,0.28)', null, 0);
    rf(ctx, bxc, byc, bww, bhh, 26, '#fffaf0', '#2e1a08', 5);
    if (bark) {
      strokeText(ctx, bark.text, bxc + bww / 2, byc + bhh / 2 + 1, '900 19px "Microsoft YaHei", "Arial Black", sans-serif', '#4a2c0e', null, 0);
    } else {
      strokeText(ctx, '嘿！我是疯狂戴夫！', bxc + bww / 2, byc + 28, '900 20px "Microsoft YaHei", "Arial Black", sans-serif', '#4a2c0e', null, 0);
      strokeText(ctx, '点「点击进入」，我来带路！', bxc + bww / 2, byc + 56, 'bold 15px "Microsoft YaHei", sans-serif', '#6a4420', null, 0);
      strokeText(ctx, '（点我说话 · 点车进孵化基地）', bxc + bww / 2, byc + 81, 'bold 12px "Microsoft YaHei", sans-serif', '#a07a4a', null, 0);
    }
    ctx.restore();
    // 戴夫名牌
    rf(ctx, daveX - 82, 690, 164, 22, 10, 'rgba(28,16,8,0.82)', 'rgba(255,220,150,0.55)', 2);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', daveX, 702, '900 11px "Arial Black", "Microsoft YaHei", sans-serif', '#ffe27a', null, 0);

    // ---------------- 开始按钮
    const cx = STAGE_CX, cy = 640, wdt = 372, hgt = 70;
    const hov = this._mx >= cx - wdt / 2 && this._mx <= cx + wdt / 2 && this._my >= cy - hgt / 2 && this._my <= cy + hgt / 2;
    const pulse = 1 + 0.018 * Math.sin(t * 3.4) + (hov ? 0.04 : 0);
    ctx.save();
    const bgl = ctx.createRadialGradient(cx, cy, 20, cx, cy, 250);
    bgl.addColorStop(0, 'rgba(255,200,90,0.32)'); bgl.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = bgl; ctx.fillRect(cx - 280, cy - 120, 560, 240);
    ctx.restore();
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(pulse, pulse);
    rf(ctx, -wdt / 2 + 5, -hgt / 2 + 8, wdt, hgt, 26, 'rgba(0,0,0,0.42)', null, 0);
    const g = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
    g.addColorStop(0, hov ? '#ffe86a' : '#ffd84a'); g.addColorStop(0.55, hov ? '#ffb63a' : '#f5a02a'); g.addColorStop(1, hov ? '#e87a1c' : '#d86c14');
    rf(ctx, -wdt / 2, -hgt / 2, wdt, hgt, 26, g, '#4a2408', 7);
    rf(ctx, -wdt / 2 + 12, -hgt / 2 + 8, wdt - 24, 20, 10, 'rgba(255,255,255,0.42)', null, 0);
    rf(ctx, -wdt / 2 + 12, hgt / 2 - 16, wdt - 24, 8, 4, 'rgba(120,50,6,0.28)', null, 0);
    strokeText(ctx, '点 击 进 入  ▶', 0, 4, '900 32px "Microsoft YaHei", "Arial Black", sans-serif', '#fffbe8', '#5a2a06', 8);
    ctx.restore();
    strokeText(ctx, '点击进入由戴夫带路 · 点车进出孵化基地 · 点戴夫听原版语音', cx, 696, 'bold 13px "Microsoft YaHei", Arial, sans-serif', '#fff6dc', 'rgba(18,10,4,0.86)', 4);

    // ---------------- 右上角声音开关
    const sbx = 1144, sby = 20, sbw = 116, sbh = 40;
    const sOn = !!Sound.enabled;
    const sHov = this._mx >= sbx && this._mx <= sbx + sbw && this._my >= sby && this._my <= sby + sbh;
    rf(ctx, sbx + 2, sby + 3, sbw, sbh, 20, 'rgba(0,0,0,0.35)', null, 0);
    rf(ctx, sbx, sby, sbw, sbh, 20, sOn ? (sHov ? 'rgba(64,42,20,0.94)' : 'rgba(28,18,10,0.80)') : (sHov ? 'rgba(110,40,30,0.94)' : 'rgba(76,26,20,0.88)'),
      sOn ? (sHov ? '#ffe27a' : 'rgba(255,225,160,0.72)') : 'rgba(255,150,130,0.8)', sHov ? 3 : 2.5);
    this._drawSoundIcon(ctx, sbx + 28, sby + sbh / 2, sOn, sOn ? '#ffe27a' : '#ffb3a6');
    strokeText(ctx, sOn ? '声音 开' : '声音 关', sbx + 70, sby + sbh / 2 + 1, '900 15px "Microsoft YaHei", sans-serif', sOn ? '#ffe9b8' : '#ffd0c6', null, 0);

    // ---------------- 点击优先级：全屏开始 → 车 → 戴夫 → 开始按钮 → 声音开关
    if (car) this.buttons.push({ x: 850, y: 320, w: 410, h: 366, cb: () => { Sound.sfx('menu_select', 0.3); this._openLab(); } });
    this.buttons.push({ x: daveX - 96, y: 282, w: 192, h: 424, cb: () => { this._daveBarkNow(); } });
    this.buttons.push({ x: cx - wdt / 2 - 8, y: cy - hgt / 2 - 8, w: wdt + 16, h: hgt + 16, cb: () => this._startFromEntry() });
    this.buttons.push({ x: sbx, y: sby, w: sbw, h: sbh, cb: () => { const on = Sound.toggle(); if (on) { try { Sound.sfx('menu_select', 0.3); } catch (e) {} } } });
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
    const px = 50, py = 100, pw = 684, ph = 414;
    const cx = px + pw / 2, cy = py + ph / 2;
    ctx.save();
    rr(ctx, px, py, pw, ph, 14); ctx.clip();
    // paper base
    const base = ctx.createLinearGradient(0, py, 0, py + ph);
    base.addColorStop(0, '#fffdf5'); base.addColorStop(1, '#f4e8cc');
    ctx.fillStyle = base; ctx.fillRect(px, py, pw, ph);
    if (art === 'title') {
      const g = ctx.createLinearGradient(0, py, 0, py + ph);
      g.addColorStop(0, '#6fc3fb'); g.addColorStop(0.56, '#dff3ff'); g.addColorStop(1, '#a6e066');
      ctx.fillStyle = g; ctx.fillRect(px, py, pw, ph);
      // clouds + sun
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (const c of [[px + 104, py + 72, 58], [px + 548, py + 56, 46], [px + 604, py + 144, 40]]) { ctx.beginPath(); ctx.ellipse(c[0], c[1], c[2], c[2] * 0.35, 0, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,246,170,0.5)'; ctx.beginPath(); ctx.arc(px + 108, py + 64, 48, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(px + 108, py + 64, 30, 0, 6.2832); ctx.fill();
      strokeText(ctx, 'ANGRY BIRDS 六部曲', cx, py + 98, '900 40px "Arial Black", Impact, "Microsoft YaHei", sans-serif', '#ffe14a', '#2e1606', 11);
      strokeText(ctx, '疯狂戴夫的「六部曲大厅」', cx, py + 154, '900 26px "Microsoft YaHei", sans-serif', '#ffffff', 'rgba(40,18,6,0.92)', 7);
      // nest with 3 eggs on grass
      ctx.fillStyle = '#7fd455'; ctx.beginPath(); ctx.ellipse(cx - 120, py + ph - 54, 200, 44, 0, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(cx - 150, py + ph - 102, 110 - i * 5, 26, 0, 0.12 + i * 0.2, 0.72 + i * 0.2); ctx.stroke(); }
      for (const e of [[cx - 195, py + ph - 120, -0.22], [cx - 150, py + ph - 132, 0.08], [cx - 104, py + ph - 118, 0.26]]) {
        ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(e[2]);
        ctx.beginPath(); ctx.ellipse(0, 0, 26, 33, 0, 0, 6.2832);
        ctx.fillStyle = '#fff6e0'; ctx.fill(); ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
      }
      this._hubDrawSpriteFit(ctx, 'classic', 'PIGLETTE_SMALL_01', cx + 150, py + ph - 126, 112);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', cx + 44, py + ph - 110, 88);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_YELLOW', cx + 250, py + ph - 94, 68);
      rf(ctx, cx + 132, py + 22, 198, 42, 14, '#fffdf2', '#7a4a1e', 4);
      strokeText(ctx, '坏蛋！偷蛋！', cx + 231, py + 44, '900 20px "Microsoft YaHei", sans-serif', '#7a3a10', null, 0);
      strokeText(ctx, '六部原版 · 一个大厅 · 全部英文原版素材', cx, py + ph - 20, 'bold 16px "Microsoft YaHei", sans-serif', '#fffbe8', 'rgba(30,16,4,0.8)', 4);
    } else if (art === 'sling') {
      const bx = px + 176, by = py + ph - 86;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#5a3416'; ctx.lineWidth = 24; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 92); ctx.lineTo(bx - 38, by - 148); ctx.moveTo(bx, by - 92); ctx.lineTo(bx + 38, by - 148); ctx.stroke();
      ctx.strokeStyle = '#8a5426'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 92); ctx.lineTo(bx - 38, by - 148); ctx.moveTo(bx, by - 92); ctx.lineTo(bx + 38, by - 148); ctx.stroke();
      ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx - 38, by - 148); ctx.lineTo(bx - 74, by - 68); ctx.moveTo(bx + 38, by - 148); ctx.lineTo(bx - 74, by - 68); ctx.stroke();
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', bx - 74, by - 68, 88);
      ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx, by - 104); ctx.lineTo(bx - 74, by - 38); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 74, by - 38); ctx.lineTo(bx - 62, by - 68); ctx.moveTo(bx - 74, by - 38); ctx.lineTo(bx - 44, by - 46); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.setLineDash([12, 13]); ctx.beginPath(); ctx.moveTo(bx + 40, by - 152); ctx.quadraticCurveTo(bx + 188, by - 216, px + pw - 120, by - 100); ctx.stroke(); ctx.setLineDash([]);
      this._hubDrawSpriteFit(ctx, 'classic', 'PIGLETTE_SMALL_01', px + pw - 118, by - 88, 88);
      strokeText(ctx, '按住小鸟往后拉 → 松手发射', cx, py + ph - 24, '900 22px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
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
        const x = px + 88 + col * 170, y = py + 100 + row * 156;
        rf(ctx, x - 70, y - 56, 140, 122, 16, 'rgba(60,36,14,0.82)', 'rgba(255,225,170,0.55)', 3);
        const [mode, nm] = list[i];
        let sp = nm;
        if (mode === 'rio' || mode === 'sw' || mode === 'sw2') sp = this._verDefSprite ? this._verDefSprite(mode, nm) : nm;
        this._hubDrawSpriteFit(ctx, mode, sp, x, y - 12, 80);
        strokeText(ctx, list[i][2], x, y + 48, 'bold 12px "Microsoft YaHei", sans-serif', '#fff3d8', 'rgba(30,16,6,0.85)', 4);
      }
      strokeText(ctx, '飞行中点击 / 空格 = 释放必杀技！（粉鸟泡泡会托起方块与猪）', cx, py + ph - 22, '900 18px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
    } else if (art === 'worlds' || art === 'go') {
      strokeText(ctx, '六个世界 · 一个大厅', cx, py + 40, '900 31px "Microsoft YaHei", "Arial Black", sans-serif', '#7a3a10', null, 0);
      ctx.save();
      ctx.strokeStyle = 'rgba(160,110,50,0.55)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 150, py + 64); ctx.lineTo(cx + 150, py + 64); ctx.stroke();
      ctx.restore();
      const cards = [
        ['classic', 'CLASSIC', '经典 4.0.0', 'BIRD_RED'], ['space', 'SPACE', '太空 1.4.1', 'BIRD_SPACE_RED_NORMAL'],
        ['seasons', 'SEASONS', '四季 4.1.0', 'BIRD_RED'], ['rio', 'RIO', 'Rio 2.2.0', 'R2_RedBird'],
        ['sw', 'STAR WARS', '星球大战', 'RedBird_3'], ['sw2', 'STAR WARS II', '原力双面', 'BirdYoda']
      ];
      const cw = 200, chh = 120, gx = 14, gy = 14;
      const x0 = px + (pw - (3 * cw + 2 * gx)) / 2, y0 = py + 82;
      for (let i = 0; i < cards.length; i++) {
        const col = i % 3, row = (i / 3) | 0;
        const x = x0 + col * (cw + gx), y = y0 + row * (chh + gy);
        const mode = cards[i][0], theme = this._hubCardTheme(mode);
        ctx.save();
        rr(ctx, x, y, cw, chh, 14); ctx.clip();
        if (this._miniDraw) this._miniDraw(ctx, mode, theme, x, y, cw, chh, 14);
        else { const cg = ctx.createLinearGradient(x, y, x, y + chh); cg.addColorStop(0, '#4a8ad8'); cg.addColorStop(1, '#1a3a6a'); ctx.fillStyle = cg; ctx.fillRect(x, y, cw, chh); }
        const sg = ctx.createLinearGradient(0, y + chh - 54, 0, y + chh);
        sg.addColorStop(0, 'rgba(12,8,4,0)'); sg.addColorStop(1, 'rgba(12,8,4,0.9)');
        ctx.fillStyle = sg; ctx.fillRect(x, y + chh - 54, cw, 54);
        ctx.restore();
        rf(ctx, x, y, cw, chh, 14, null, 'rgba(255,220,150,0.75)', 3);
        let sp = cards[i][3];
        if (mode === 'rio' || mode === 'sw' || mode === 'sw2') sp = this._verDefSprite ? this._verDefSprite(mode, sp) : sp;
        this._hubDrawSpriteFit(ctx, mode, sp, x + cw - 36, y + chh - 36, 62);
        strokeText(ctx, cards[i][1], x + cw / 2 - 10, y + chh - 32, '900 19px "Arial Black", Impact, sans-serif', '#fff6dc', 'rgba(20,10,4,0.92)', 5);
        strokeText(ctx, cards[i][2], x + cw / 2 - 10, y + chh - 13, 'bold 11px "Microsoft YaHei", sans-serif', '#ffe27a', 'rgba(20,10,4,0.9)', 3);
      }
      if (art === 'go') {
        strokeText(ctx, '▶  进 入 大 厅', cx, py + ph - 42, '900 29px "Microsoft YaHei", "Arial Black", sans-serif', '#c0401a', null, 0);
        strokeText(ctx, '联动剧情 · 图鉴 · 孵化实验室 · 原版画廊 都在里面', cx, py + ph - 15, 'bold 13px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
      } else {
        strokeText(ctx, '全部英文原版素材 · 选章 / 选关 / 暂停 / 结算统一动效', cx, py + ph - 20, 'bold 15px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
      }
    } else if (art === 'stars') {
      for (let i = 0; i < 3; i++) {
        const sx = cx - 156 + i * 156, sy = py + 104;
        ctx.save(); ctx.beginPath();
        for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, rad = j % 2 ? 22 : 46; ctx[j ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * rad, sy + Math.sin(a) * rad); }
        ctx.closePath(); ctx.fillStyle = i === 2 ? '#ffd928' : '#ffe680'; ctx.fill(); ctx.strokeStyle = '#a86a00'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
      }
      this._hubDrawSpriteFit(ctx, 'classic', 'GOLDEN_EGG_1', cx, py + 236, 124);
      strokeText(ctx, '通关得星星 ★ + 小鸟卡（新伙伴公/母）→ 孵化实验室', cx, py + ph - 24, '900 20px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
    } else if (art === 'hybrid') {
      rf(ctx, cx - 272, py + 40, 162, 140, 18, 'rgba(60,36,14,0.78)', 'rgba(255,225,170,0.55)', 3);
      rf(ctx, cx - 272, py + 204, 162, 140, 18, 'rgba(60,36,14,0.78)', 'rgba(255,225,170,0.55)', 3);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', cx - 191, py + 108, 96);
      strokeText(ctx, '♂', cx - 114, py + 102, '900 32px Arial, sans-serif', '#8fd0ff', 'rgba(20,10,4,0.8)', 5);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_YELLOW', cx - 191, py + 272, 94);
      strokeText(ctx, '♀', cx - 114, py + 266, '900 32px Arial, sans-serif', '#ff9bd0', 'rgba(20,10,4,0.8)', 5);
      strokeText(ctx, '+', cx - 84, py + 192, '900 38px "Arial Black", sans-serif', '#7a3a10', null, 0);
      strokeText(ctx, '→', cx - 20, py + 190, '900 42px "Arial Black", sans-serif', '#7a3a10', null, 0);
      try {
        const nm = this._ensureHybridSprite({ id: 'dave_preview_v8', pa: 'RedBird', pb: 'YellowBird', weapon: 'laser', ai: 'h_red_yellow' });
        const spr = Bank.globalSprites[nm];
        if (spr) ctx.drawImage(spr.canvas, cx + 24, py + 80, 190, 190);
      } catch (e) {}
      const wps = ['hammer', 'bomb', 'laser', 'boomerang', 'shield'];
      for (let i = 0; i < wps.length; i++) if (this._drawLabWeapon) this._drawLabWeapon(ctx, wps[i], cx + 104 + (i % 3) * 52, py + 266 + ((i / 3) | 0) * 50, 0.46);
      strokeText(ctx, '公鸟 + 母鸟 → AI 合成子代：继承技能与属性 · 可装配武器 · 还能继续杂交', cx + 96, py + ph - 22, 'bold 15px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
    }
    ctx.restore();
    rf(ctx, px, py, pw, ph, 14, null, 'rgba(120,80,35,0.55)', 2.5);
  };
  App.prototype._drawDave = function (ctx) {
    const d = this.dave;
    if (!d) return;
    const t = this.time;
    const st = d.steps[d.step];
    // ---------------- 官方经典版欢迎画面作底 + 柔和压暗
    const bd = this._entryBackdropCanvas('classic', this._entryTheme(ENTRY_TITLES[0]));
    if (bd) ctx.drawImage(bd, 0, 0, W, H);
    else this._drawYardBG(ctx, t);
    let vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(10,14,28,0.42)'); vg.addColorStop(0.42, 'rgba(10,14,28,0.16)'); vg.addColorStop(1, 'rgba(8,10,18,0.74)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    const sun = ctx.createRadialGradient(1080, 120, 30, 1080, 120, 420);
    sun.addColorStop(0, 'rgba(255,240,180,0.28)'); sun.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = sun; ctx.fillRect(640, 0, 640, 560);

    // ---------------- 顶部标题条
    rf(ctx, 34, 22, 356, 50, 25, 'rgba(0,0,0,0.28)', null, 0);
    rf(ctx, 30, 18, 356, 50, 25, 'rgba(28,18,10,0.86)', 'rgba(255,220,150,0.72)', 2.5);
    ctx.save();
    const ig = ctx.createLinearGradient(0, 28, 0, 58);
    ig.addColorStop(0, '#ffe27a'); ig.addColorStop(1, '#e89a22');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(58, 43, 15, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#5a2c0c'; ctx.font = '900 16px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('D', 58, 44);
    ctx.restore();
    strokeText(ctx, '戴夫的教学时间', 82, 37, '900 22px "Microsoft YaHei", "Arial Black", sans-serif', '#fff1c2', 'rgba(20,10,4,0.9)', 5, 'left');
    strokeText(ctx, 'CRAZY DAVE · TUTORIAL', 83, 57, '900 10px "Arial Black", "Microsoft YaHei", sans-serif', '#ffd47a', null, 0, 'left');
    rf(ctx, 300, 29, 70, 28, 14, 'rgba(255,210,60,0.16)', 'rgba(255,220,120,0.6)', 2);
    strokeText(ctx, (d.step + 1) + ' / ' + d.steps.length, 335, 44, '900 14px "Arial Black", "Microsoft YaHei", sans-serif', '#ffe27a', null, 0);

    // ---------------- 插画卡片（圆角纸卡）
    const fx = 34, fy = 86, fw = 716, fh = 448;
    rf(ctx, fx + 6, fy + 10, fw, fh, 26, 'rgba(0,0,0,0.34)', null, 0);
    const cg2 = ctx.createLinearGradient(0, fy, 0, fy + fh);
    cg2.addColorStop(0, '#fffdf6'); cg2.addColorStop(1, '#f6ecd4');
    rf(ctx, fx, fy, fw, fh, 26, cg2, '#e2b35a', 4.5);
    rf(ctx, fx + 7, fy + 7, fw - 14, fh - 14, 20, null, 'rgba(150,100,40,0.32)', 2);
    rf(ctx, fx + 24, fy + 12, fw - 48, 5, 2.5, 'rgba(255,255,255,0.85)', null, 0);
    this._drawDaveArtPanel2(ctx, st.art, t);

    // ---------------- 戴夫 + 车（车可点击进孵化基地）
    const car = window.HubArt && HubArt.imgs && HubArt.imgs.car;
    const carCx = 1046, carBottom = 552, carW = 398;
    const daveX = 966, daveFoot = 552;
    const daveHov = this._mx >= daveX - 96 && this._mx <= daveX + 96 && this._my >= 90 && this._my <= 556;
    const carHov = !daveHov && this._mx >= 856 && this._mx <= 1264 && this._my >= 244 && this._my <= 560;
    if (car) {
      const cw = carW, ch = cw * car.height / car.width;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath(); ctx.ellipse(carCx, carBottom - 8, cw * 0.44, 17, 0, 0, 6.2832); ctx.fill();
      if (carHov) { ctx.shadowColor = 'rgba(255,214,110,0.95)'; ctx.shadowBlur = 24; }
      else { ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6; }
      ctx.drawImage(car, carCx - cw / 2, carBottom - ch, cw, ch);
      ctx.restore();
    }
    const dk = Math.min(1, d.t / 0.35), de = 1 - Math.pow(1 - dk, 3);
    const bark = this._daveBarkActive ? this._daveBarkActive() : null;
    const talkCycle = Math.floor(d.animT * 2.4) % 3;
    const stepAnim = d.talk ? (talkCycle === 0 ? 'mediumtalk' : (talkCycle === 1 ? 'smalltalk' : 'blahblah')) : (st.anim || 'idle');
    const barkAnim = (Math.floor(t * 7) % 3 === 0) ? 'mediumtalk' : (Math.floor(t * 7) % 3 === 1 ? 'smalltalk' : 'blahblah');
    const animName = bark ? barkAnim : stepAnim;
    ctx.save();
    ctx.globalAlpha = Math.min(1, dk + 0.1);
    if (window.DaveArt && window.DaveArt.ready) {
      if (window.DaveArt.shadow) window.DaveArt.shadow(ctx, daveX, daveFoot, 0.52, 0.26);
      window.DaveArt.draw(ctx, daveX + (1 - de) * 80, daveFoot, 0.52, animName, d.animT, {});
    } else if (this._drawDaveFigure) this._drawDaveFigure(ctx, daveX, daveFoot, 0.8, { talk: d.talk || !!bark });
    ctx.restore();
    // 车悬停提示（画在戴夫之上，避免被挡住）
    if (car && carHov) {
      const lbx = carCx - 40, lby = 206;
      rf(ctx, lbx - 96, lby, 192, 32, 16, 'rgba(20,12,6,0.92)', '#ffd47a', 2.5);
      strokeText(ctx, '点击车 → 孵化基地', lbx, lby + 17, '900 15px "Microsoft YaHei", sans-serif', '#ffe9b8', null, 0);
    }
    // 点击戴夫提示 / 语音气泡
    if (bark) {
      const bw = 252, bh = 72, bx = 812, by = 22;
      ctx.save();
      ctx.translate(bx + bw / 2, by + bh); ctx.scale(0.9 + 0.1 * bark.k, 0.9 + 0.1 * bark.k); ctx.translate(-(bx + bw / 2), -(by + bh));
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#2e1a08'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(bx + 136, by + bh - 4); ctx.lineTo(bx + 166, by + bh + 36); ctx.lineTo(bx + 186, by + bh - 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      rf(ctx, bx + 4, by + 5, bw, bh, 22, 'rgba(0,0,0,0.26)', null, 0);
      rf(ctx, bx, by, bw, bh, 22, '#fffaf0', '#2e1a08', 5);
      strokeText(ctx, bark.text, bx + bw / 2, by + bh / 2 + 1, '900 17px "Microsoft YaHei", "Arial Black", sans-serif', '#4a2c0e', null, 0);
      ctx.restore();
    } else {
      rf(ctx, daveX - 62, 38, 124, 30, 15, daveHov ? 'rgba(255,250,236,0.98)' : 'rgba(40,24,12,0.72)', daveHov ? '#3a2410' : 'rgba(255,220,150,0.5)', 2);
      strokeText(ctx, '点我说话！', daveX, 54, '900 14px "Microsoft YaHei", sans-serif', daveHov ? '#4a2c0e' : '#ffe9c8', null, 0);
    }

    // ---------------- 底部对话面板（羊皮纸卡片）
    const px2 = 34, py2 = 560, pw2 = W - 68, ph2 = 138;
    const sk = Math.min(1, d.t / 0.28);
    ctx.save();
    ctx.globalAlpha = sk;
    ctx.translate(0, (1 - sk) * 24);
    rf(ctx, px2 + 5, py2 + 8, pw2, ph2, 24, 'rgba(0,0,0,0.4)', null, 0);
    const dg = ctx.createLinearGradient(0, py2, 0, py2 + ph2);
    dg.addColorStop(0, '#fffaf0'); dg.addColorStop(1, '#f7ecd4');
    rf(ctx, px2, py2, pw2, ph2, 24, dg, '#5a3212', 4.5);
    rf(ctx, px2 + 7, py2 + 7, pw2 - 14, ph2 - 14, 18, null, 'rgba(190,140,70,0.45)', 2);
    // 名牌
    const ng = ctx.createLinearGradient(0, py2 - 20, 0, py2 + 18);
    ng.addColorStop(0, '#d06a22'); ng.addColorStop(1, '#96400f');
    rf(ctx, px2 + 26, py2 - 20, 252, 38, 19, ng, '#3a1c08', 3);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', px2 + 152, py2 - 1, '900 16px "Microsoft YaHei", "Arial Black", sans-serif', '#fff3d6', null, 0);
    // 打字机正文
    const full = st.text;
    const shown = full.slice(0, Math.floor(d.shown));
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 21px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#43280d';
    const lines = [];
    for (const para of shown.split('\n')) for (const ln of wrap(ctx, para || ' ', pw2 - 140)) lines.push(ln);
    lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, px2 + 46, py2 + 30 + i * 28));
    ctx.restore();
    const doneTyping = d.shown >= full.length;
    const blink = 0.55 + 0.45 * Math.sin(t * 6);
    ctx.save();
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.font = '900 15px "Microsoft YaHei", sans-serif';
    ctx.globalAlpha = sk * (doneTyping ? blink : 0.35);
    ctx.fillStyle = '#a0561a';
    const last = d.step === d.steps.length - 1;
    ctx.fillText(last ? '点击 / 空格：进入大厅 ▶' : '点击 / 空格：继续 ▶', px2 + pw2 - 40, py2 + ph2 - 22);
    ctx.globalAlpha = sk;
    for (let i = 0; i < d.steps.length; i++) {
      const dx = px2 + 46 + i * 20, dy = py2 + ph2 - 22;
      ctx.beginPath(); ctx.arc(dx, dy, 5.5, 0, 6.2832);
      ctx.fillStyle = i === d.step ? '#ffb020' : 'rgba(120,80,40,0.28)'; ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    // ---------------- 按钮：全屏继续 → 跳过教学 → 车 → 戴夫
    this.buttons = [];
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => this._daveAdvance() });
    if (this._hubPill) this._hubPill(ctx, W - 88, 44, 136, 40, '跳过教学 ▶', () => { Sound.sfx('menu_back', 0.3); this._daveSkip(); },
      { bg: 'rgba(44,26,10,0.84)', bgHover: 'rgba(90,55,22,0.96)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.68)', fontSize: 16 });
    if (car) this.buttons.push({ x: 856, y: 244, w: 408, h: 318, cb: () => { Sound.sfx('menu_select', 0.3); this._openLab(); } });
    this.buttons.push({ x: daveX - 96, y: 90, w: 192, h: 466, cb: () => { this._daveBarkNow(); } });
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
      F('space', 'space', 'LaserBird', 'BIRD_SPACE_LAZER_NORMAL', '太空版 · 雷射鸟', '雷射冲刺 LASER · 指向点击位置', '太空版没有经典黄鸟，快攻位由雷射鸟接手：点击后先短暂蓄力，再朝点击位置高速冲刺（原版能力），适合直插薄弱点。', [2, 2, 5, 4]),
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
      F('space', 'space', 'LaserBird', 'BIRD_SPACE_LAZER_NORMAL', '太空版 · 雷射鸟', '雷射冲刺 LASER · 指向点击位置', '太空版专属快攻手：点击后朝点击位置高速冲刺并短暂无视行星重力，直接撞穿目标。', [2, 2, 5, 4]),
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
    ] },
    /* ---- 原创原始鸟（AI 立绘 + 全新必杀技）：加入经典卡池，可抽卡升星、可与任意原始鸟杂交 ---- */
    { key: 'CyanBird', cn: '青鸟·青岚', en: 'GALE', fam: 'cyan', color: '#2ec4b6', forms: [
      Object.assign(F('classic', 'classic', 'CyanBird', 'AI_CYAN', '原创鸟 · 青鸟·青岚', '风刃 GALE · 横向风刃推切', '来自风之谷的原创青鸟：点击释放一道横向风刃，推切一整条直线上的方块与猪；体型轻、速度快，适合打穿整排防线。', [3, 2, 4, 4]), { ai: 'nb_cyan' })
    ] },
    { key: 'VioletBird', cn: '紫鸟·紫电', en: 'VIOLET', fam: 'violet', color: '#8e5cf0', forms: [
      Object.assign(F('classic', 'classic', 'VioletBird', 'AI_VIOLET', '原创鸟 · 紫鸟·紫电', '连锁闪电 CHAIN · 最多跳劈 4 个目标', '带电的原创紫鸟：点击放出连锁闪电，自动跳劈附近最多 4 个目标，适合清理分散的小猪和木架。', [2, 2, 4, 4]), { ai: 'nb_violet' })
    ] },
    { key: 'GoldBird', cn: '金鸟·金羽', en: 'AURUM', fam: 'gold', color: '#f5c542', forms: [
      Object.assign(F('classic', 'classic', 'GoldBird', 'AI_GOLD', '原创鸟 · 金鸟·金羽', '黄金震击 QUAKE · 范围掀飞震裂', '披着金甲的原创重量级金鸟：点击砸出黄金震击，把周围大范围内的目标掀飞并震裂，专治密集堡垒。', [5, 5, 5, 2]), { ai: 'nb_gold' })
    ] },
    { key: 'SilverBird', cn: '银鸟·银铃', en: 'CHIME', fam: 'silver', color: '#c8d4e0', forms: [
      Object.assign(F('classic', 'classic', 'SilverBird', 'AI_SILVER', '原创鸟 · 银鸟·银铃', '追踪羽箭 HOMING · 锁定最近 3 个目标', '银羽如铃的原创追踪者：点击射出 3 支追踪羽箭，自动锁定最近的 3 个目标，不愁打偏。', [2, 2, 4, 4]), { ai: 'nb_silver' })
    ] }
  ];
  window.BIRD_SPECIES = BIRD_SPECIES;
  window.BIRD_VER_ORDER = VER_ORDER;
  /* 猪猪百科：原版 10 种 + 4 种捣蛋猪强化形态（AI 立绘） */
  const PIG_CODEX_ALL = [
    { key: 'SmallPiglette', kind: 'classic', sprite: 'PIGLETTE_SMALL_01', cn: '小猪', en: 'SMALL PIG', hp: 4, desc: '最常见的小猪，轻轻一碰就会爆开。' },
    { key: 'MediumPiglette', kind: 'classic', sprite: 'PIGLETTE_MEDIUM_01', cn: '中猪', en: 'MEDIUM PIG', hp: 10, desc: '需要更重的撞击才能消灭。' },
    { key: 'LargePiglette', kind: 'classic', sprite: 'PIGLETTE_BIG_01', cn: '大猪', en: 'LARGE PIG', hp: 20, desc: '皮糙肉厚，适合用爆炸或重物解决。' },
    { key: 'HelmetPiglette', kind: 'classic', sprite: 'PIGLETTE_HELMET_01', cn: '头盔猪', en: 'HELMET PIG', hp: 15, desc: '戴着金属头盔，能抵挡轻击，怕爆炸和重压。' },
    { key: 'GrandpaPiglette', kind: 'classic', sprite: 'PIGLETTE_GRANDPA_01', cn: '猪爷爷', en: 'GRANDPA PIG', hp: 30, desc: '年纪大胡子长，血量很厚，需要连续重击。' },
    { key: 'KingPiglette', kind: 'classic', sprite: 'PIGLETTE_KING_01', cn: '猪国王', en: 'KING PIG', hp: 100, desc: '猪猪们的首领，血量极高，用爆炸集中招呼它。' },
    { key: 'PIG_MOUSTACHE', kind: 'space', sprite: 'PIG_MOUSTACHE_DEFAULT', cn: '胡子猪', en: 'MOUSTACHE PIG', hp: 30, desc: '太空版胡子猪，皮实耐打。' },
    { key: 'PIG_FATTY', kind: 'space', sprite: 'PIG_FATTY_DEFAULT', cn: '巨型猪', en: 'FATTY PIG', hp: 100, desc: '太空版的大块头 Boss 猪，血量高达 100。' },
    { key: 'PIG_MIRROR', kind: 'space', sprite: 'PIG_MIRROR_DEFAULT', cn: '镜面猪', en: 'MIRROR PIG', hp: 25, desc: '太空版特殊猪猪，藏在镜面方块里。' },
    { key: 'PIG_KING', kind: 'space', sprite: 'PIG_KING_DEFAULT', cn: '太空猪王', en: 'SPACE KING', hp: 100, desc: '太空版猪王，坐镇要塞的最终目标。' },
    { key: 'pig_armor', art: 'pig_armor', kind: 'classic', cn: '铁盔将军猪', en: 'IRONCLAD PIG', hp: '强化', trait: '铁壁', desc: '披着铆钉铁盔的重装猪将军：减伤 25%，生命再 +25%。' },
    { key: 'pig_shield', art: 'pig_shield', kind: 'classic', cn: '盾卫猪', en: 'SHIELD PIG', hp: '强化', trait: '盾卫', desc: '举着铁边木盾的盾卫：防御大幅提升，普通撞击很难打动它。' },
    { key: 'pig_berserk', art: 'pig_berserk', kind: 'classic', cn: '狂战猪', en: 'BERSERK PIG', hp: '强化', trait: '狂战', desc: '绑着红头巾的狂战猪：生命 +50%，体重更大、更难被撞飞。' },
    { key: 'pig_king', art: 'pig_king', kind: 'classic', cn: '泰坦猪王', en: 'TITAN KING', hp: '强化', trait: '猪王', desc: '披着王袍的泰坦猪王：生命 +80%、防御 +10，是强化后最硬的首领。' }
  ];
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
  App.prototype._openCodex = function (tab, from) {
    this.codexFrom = from || ((this.screen && this.screen !== 'codex') ? this.screen : (this.codexFrom || 'lobby'));
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic(); Sound.playMusic('title_theme');
    this.screen = 'codex'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this.codexTab = (tab === 'pigs') ? 'pigs' : (tab === 'hybrids' ? 'hybrids' : (tab === 'cards' ? 'cards' : 'birds'));
    if (this.codexHybrid === undefined) this.codexHybrid = 0;
    if (this.codexCard === undefined) this.codexCard = 0;
    if (this.codexPig === undefined) this.codexPig = 0;
    if (this.codexHybTier === undefined) this.codexHybTier = 1;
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
      const n = PIG_CODEX_ALL.length;
      this.codexPig = ((this.codexPig || 0) + dir + n) % n;
      Sound.sfx('menu_select', 0.24); return;
    }
    if (this.codexTab === 'hybrids') {
      const n = this.codexHybTier === 2 ? ((window.HYB_F2_KEYS || []).length || 10) : ((window.HYB_HYBRID_KEYS || []).length || 10);
      this.codexHybrid = ((this.codexHybrid || 0) + dir + n) % n;
      Sound.sfx('menu_select', 0.24);
      return;
    }
    if (this.codexTab === 'cards') {
      const n = BIRD_SPECIES.length;
      this.codexCard = ((this.codexCard || 0) + dir + n) % n;
      Sound.sfx('menu_select', 0.24);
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
    tabBtn(W - 474, '鸟卡', 'cards');
    tabBtn(W - 350, '小鸟', 'birds');
    tabBtn(W - 226, '猪猪', 'pigs');
    tabBtn(W - 102, '杂交', 'hybrids');
  };
  /* 杂交小鸟图鉴：一代 F1 / 二代 F2 各 10 种，含未发现剪影、配方、遗传规则与培育记录 */
  App.prototype._drawCodexHybrids = function (ctx) {
    const t = this.time;
    this._drawYardBG(ctx, t, { dim: 0.62 });
    this._drawVignette(ctx, 0.44, 0.5);
    this._drawRibbon(ctx, '图鉴 · CODEX', '杂交小鸟图鉴');
    this._codexTabs(ctx);
    const r = this._ranchLoad();
    const tier = this.codexHybTier === 2 ? 2 : 1;
    const f1 = window.HYB_F1_ARTS || window.HYB_HYBRID_ARTS || {};
    const f2 = window.HYB_F2_ARTS || {};
    const arts = tier === 2 ? f2 : f1;
    const keys = Object.keys(arts);
    const fcn = window.HYB_FAMILY_CN || {};
    const HArt = window.HybridArt || { imgs: {} };
    const disc = r.discovered || {};
    const log = r.hybridLog || [];
    const si = clamp(this.codexHybrid || 0, 0, Math.max(0, keys.length - 1)); this.codexHybrid = si;
    const artKey = keys[si] || 'h_red_yellow';
    const art = arts[artKey] || {};
    const isFound = k => !!((disc[k] && disc[k].count > 0) || (r.birds || []).some(b => b.ai === k));
    const found = isFound(artKey);
    const foundCount = Math.max((disc[artKey] && disc[artKey].count) || 0, (r.birds || []).filter(b => b.ai === artKey).length);
    const records = log.filter(e => e.ai === artKey).slice().reverse();
    const isStar = artKey === 'h_purple_star' || artKey === 'f2_purple_star';
    // ---------------- left panel: tier tabs + list
    const lx = 28, ly = 86, lw = 268, lh = 506;
    rf(ctx, lx + 5, ly + 7, lw, lh, 20, 'rgba(0,0,0,0.4)', null, 0);
    rf(ctx, lx, ly, lw, lh, 20, 'rgba(38,24,14,0.92)', 'rgba(240,192,96,0.75)', 4);
    const tierTab = (x, w, label, val) => {
      const act = tier === val, hov = this._mx >= x && this._mx <= x + w && this._my >= ly + 8 && this._my <= ly + 40;
      rf(ctx, x, ly + 8, w, 32, 11, act ? '#ffd23a' : (hov ? '#8a5a2a' : 'rgba(255,255,255,0.08)'), act ? '#3b1e0a' : 'rgba(255,220,150,0.45)', act ? 3 : 2);
      strokeText(ctx, label, x + w / 2, ly + 25, '900 15px "Microsoft YaHei", sans-serif', act ? '#3a1c06' : '#ffe9c8', null, 0);
      this.buttons.push({ x: x, y: ly + 8, w: w, h: 32, cb: () => { if (this.codexHybTier !== val) { this.codexHybTier = val; this.codexHybrid = 0; Sound.sfx('menu_select', 0.24); } } });
    };
    tierTab(lx + 10, 120, '一代 F1', 1);
    tierTab(lx + 138, 120, '二代 F2', 2);
    const foundKinds = keys.filter(isFound).length;
    strokeText(ctx, '已发现 ' + foundKinds + ' / ' + keys.length + ' 种 · 已培育 ' + ((r.stats && r.stats.hatched) || 0) + ' 只', lx + lw / 2, ly + 54, 'bold 13px "Microsoft YaHei", sans-serif', '#ffd47a', null, 0);
    ctx.save();
    rr(ctx, lx + 8, ly + 68, lw - 16, lh - 76, 14); ctx.clip();
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], a = arts[k] || {}, y = ly + 70 + i * 42;
      if (y + 42 > ly + lh - 2) break;
      const sel = i === si;
      const hov = this._mx >= lx + 10 && this._mx <= lx + lw - 10 && this._my >= y && this._my <= y + 38;
      const kFound = isFound(k);
      rf(ctx, lx + 10, y, lw - 20, 38, 10, sel ? '#ffd23a' : (hov ? 'rgba(255,225,170,0.2)' : 'rgba(255,255,255,0.06)'), sel ? '#3b1e0a' : 'rgba(120,80,40,0.4)', sel ? 3 : 1);
      const cx = lx + 32, cy = y + 19;
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 6.2832); ctx.fillStyle = (k === 'h_purple_star' || k === 'f2_purple_star') ? '#4a3478' : (tier === 2 ? '#c8a850' : '#e8c890'); ctx.fill();
      ctx.clip();
      const im = HArt.imgs && HArt.imgs[k];
      if (im) {
        const sc = 32 / Math.max(im.width, im.height);
        if (kFound) ctx.drawImage(im, cx - im.width * sc / 2, cy - im.height * sc / 2, im.width * sc, im.height * sc);
        else { ctx.globalAlpha = 0.32; ctx.filter = 'grayscale(1) brightness(0.25)'; ctx.drawImage(im, cx - im.width * sc / 2, cy - im.height * sc / 2, im.width * sc, im.height * sc); ctx.filter = 'none'; ctx.globalAlpha = 1; }
      }
      ctx.restore();
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = (sel ? '900 15px' : 'bold 14px') + ' "Microsoft YaHei", sans-serif';
      ctx.fillStyle = sel ? '#3a1c06' : (kFound ? '#ffe9c8' : 'rgba(220,200,170,0.55)');
      ctx.fillText(kFound ? a.cn : '？？？', lx + 54, y + 12);
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = sel ? '#5a3208' : '#c9a878';
      ctx.fillText((k === 'h_purple_star' || k === 'f2_purple_star') ? '★ 变异' : (tier === 2 ? '杂交二代' : '杂交一代'), lx + 54, y + 27);
      ctx.textAlign = 'right';
      ctx.fillStyle = kFound ? (sel ? '#5a3208' : '#ffd47a') : 'rgba(200,180,150,0.45)';
      ctx.fillText(kFound ? '已培育 ' + Math.max((disc[k] && disc[k].count) || 0, (r.birds || []).filter(b => b.ai === k).length) : '未发现', lx + lw - 18, y + 19);
      ctx.restore();
      this.buttons.push({ x: lx + 10, y: y, w: lw - 20, h: 38, cb: () => { if (this.codexHybrid !== i) { this.codexHybrid = i; Sound.sfx('menu_select', 0.24); } } });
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
    ctx.fillStyle = '#5a2f0e'; ctx.fillText(found ? art.cn : '？？？', dx + 30, dy + 40);
    const nw = ctx.measureText(found ? art.cn : '？？？').width;
    ctx.font = '900 16px "Arial Black", sans-serif'; ctx.fillStyle = '#b06a24';
    ctx.fillText(found ? (art.en || '') : 'UNDISCOVERED', dx + 42 + nw, dy + 44);
    ctx.restore();
    const tierBadge = tier === 2 ? (isStar ? '★ 变异二代' : '杂交二代') : (isStar ? '★ 变异种' : '杂交种');
    strokeText(ctx, tierBadge + ' · ' + (found ? '已发现 · 已培育 ' + foundCount + ' 只' : '未发现 · 按配方培育解锁'), dx + dw - 24, dy + 40, 'bold 15px "Microsoft YaHei", sans-serif', isStar ? '#7a3a9a' : (tier === 2 ? '#1f5a8a' : '#7a5220'), null, 0, 'right');
    // art stage
    const ax = dx + 28, ay = dy + 72, aw = 300, ah = 276;
    ctx.save();
    rr(ctx, ax, ay, aw, ah, 16); ctx.clip();
    const ag = ctx.createLinearGradient(0, ay, 0, ay + ah);
    if (isStar) { ag.addColorStop(0, '#6a4aa8'); ag.addColorStop(1, '#2a1848'); }
    else if (tier === 2) { ag.addColorStop(0, '#8fd0ff'); ag.addColorStop(0.55, '#ffe29a'); ag.addColorStop(1, '#d07a22'); }
    else { ag.addColorStop(0, '#ffd88a'); ag.addColorStop(1, '#c06a22'); }
    ctx.fillStyle = ag; ctx.fillRect(ax, ay, aw, ah);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let s = 0; s < 10; s++) { ctx.save(); ctx.translate(ax + aw / 2, ay + ah * 0.48); ctx.rotate(s * Math.PI / 5 + t * 0.12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(260, -22); ctx.lineTo(260, 22); ctx.closePath(); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(ax + aw / 2, ay + ah - 34, 82, 13, 0, 0, 6.2832); ctx.fill();
    const im = HArt.imgs && HArt.imgs[artKey];
    if (im) {
      const bob = Math.sin(t * 2.2) * 5;
      const k = Math.min(240 / im.width, 240 / im.height);
      if (found) {
        ctx.drawImage(im, ax + aw / 2 - im.width * k / 2, ay + ah * 0.47 - im.height * k / 2 + bob, im.width * k, im.height * k);
      } else {
        ctx.save();
        ctx.globalAlpha = 0.5; ctx.filter = 'brightness(0.16) grayscale(1)';
        ctx.drawImage(im, ax + aw / 2 - im.width * k / 2, ay + ah * 0.47 - im.height * k / 2 + bob, im.width * k, im.height * k);
        ctx.restore();
        strokeText(ctx, '?', ax + aw / 2, ay + ah * 0.47, '900 84px "Arial Black", sans-serif', 'rgba(255,240,200,0.88)', 'rgba(30,16,6,0.75)', 8);
      }
    } else {
      const sn = this._ensureHybridSprite({ id: 'codex_' + artKey, ai: artKey, ma: 'YellowBird', fa: 'RedBird', weapon: 'none', mutate: isStar });
      const spr = sn ? Bank.getSprite(sn) : null;
      if (spr) { const k = Math.min(236 / spr.w, 236 / spr.h); ctx.globalAlpha = found ? 1 : 0.4; ctx.drawImage(spr.canvas, ax + aw / 2 - spr.w * k / 2, ay + ah * 0.46 - spr.h * k / 2, spr.w * k, spr.h * k); ctx.globalAlpha = 1; }
    }
    rf(ctx, ax + 10, ay + 10, 92, 30, 10, 'rgba(20,12,8,0.72)', 'rgba(255,220,150,0.7)', 2);
    strokeText(ctx, tierBadge, ax + 56, ay + 26, '900 14px "Microsoft YaHei", sans-serif', '#ffe27a', null, 0);
    if (!found) {
      rf(ctx, ax + aw - 102, ay + 10, 92, 30, 10, 'rgba(20,12,8,0.72)', 'rgba(255,220,150,0.5)', 2);
      strokeText(ctx, '未发现', ax + aw - 56, ay + 26, '900 14px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0);
    }
    ctx.restore();
    rf(ctx, ax, ay, aw, ah, 16, null, 'rgba(90,52,16,0.7)', 4);
    // recipe box under stage
    let recipeTxt;
    if (tier === 2) {
      if (artKey === 'f2_purple_star') recipeTxt = '觉醒变异：F2 配对 10% 概率 → 星辉二代';
      else { const base = f1[art.base] || {}; recipeTxt = '觉醒：由「' + (base.cn || '') + '」× 原始 / 不同杂交互配'; }
    } else if (artKey === 'h_purple_star') recipeTxt = '变异配方：原始 × 不同原始 时 12% 概率 → 星辉紫鸟';
    else recipeTxt = '杂交配方：' + ((art.fam || []).map(f => fcn[f] || f).join(' × ')) + '（原始 × 不同原始）';
    rf(ctx, ax, ay + ah + 12, aw, 62, 12, 'rgba(120,80,40,0.12)', 'rgba(90,52,16,0.45)', 2);
    strokeText(ctx, recipeTxt, ax + aw / 2, ay + ah + 30, '900 13px "Microsoft YaHei", sans-serif', '#5a2f0e', null, 0);
    strokeText(ctx, '同种杂交 × 同种杂交 → 仍为该品种（属性固定同父母）', ax + aw / 2, ay + ah + 52, 'bold 11px "Microsoft YaHei", sans-serif', '#8a6238', null, 0);
    // ---------------- info column
    const ix = dx + 352, iy = dy + 82, iw = dw - 352 - 30;
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a3318';
    const dtext = found ? (art.desc || '') : (tier === 2 ? '尚未发现这个杂交二代。用杂交一代 × 原始，或两种不同的杂交鸟配对，就有机会觉醒出它！' : '尚未发现这个杂交品种。按左侧配方，在孵化实验室选一公一母不同小鸟孵化，就有机会遇见它！');
    const dl = wrap(ctx, dtext, iw);
    dl.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, ix, iy + i * 24));
    ctx.restore();
    // breeding rules box (5 lines)
    const ry = iy + 80;
    rf(ctx, ix, ry, iw, 140, 12, 'rgba(120,80,40,0.10)', 'rgba(90,52,16,0.4)', 2);
    strokeText(ctx, '遗传规律 · BREEDING RULES', ix + 14, ry + 16, '900 14px "Microsoft YaHei", sans-serif', '#7a3a10', null, 0, 'left');
    const rules = [
      '同种原版 × 同种原版 → 原版鸟 · 抽卡 1~5★（属性随机）',
      '原始 × 不同原始 → F1 杂交 · 技能 45% / 45% / 10%',
      '杂交 × 原始 或 不同杂交互配 → F2 · 原版技能各 25%',
      '同种杂交 × 同种杂交 → 同种杂交鸟 · 属性固定同父母',
      '变异：F1 配对 12% → 星辉紫鸟；F2 配对 10% → 星辉二代'
    ];
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#5a3a1a';
    rules.forEach((ln, i) => ctx.fillText(ln, ix + 16, ry + 38 + i * 20, iw - 28));
    ctx.restore();
    // breeding records
    strokeText(ctx, '培育记录 · ' + (records.length ? records.length + ' 条' : '暂无'), ix, ry + 154, '900 15px "Microsoft YaHei", sans-serif', '#7a3a10', null, 0, 'left');
    if (!records.length) {
      strokeText(ctx, '还没有培育过这个品种，去孵化实验室试试上面的配方吧！', ix, ry + 180, 'bold 13px "Microsoft YaHei", sans-serif', '#8a6238', null, 0, 'left');
    } else {
      for (let i = 0; i < Math.min(4, records.length); i++) {
        const e = records[i], yy = ry + 178 + i * 23;
        const pn = e.parents ? (((e.parents.pb && e.parents.pb.cn) || '？') + ' × ' + ((e.parents.pa && e.parents.pa.cn) || '？')) : '？';
        ctx.save();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = e.released ? 'rgba(90,60,30,0.55)' : '#4a3318';
        ctx.fillText((e.gender === 'F' ? '♀' : '♂') + ' 第' + (e.gen || 1) + '代 ★' + (e.stars || 1) + ' · ' + (e.released ? '已放飞' : '在鸟舍') + ' · 父母：' + pn, ix, yy, iw - 4);
        ctx.restore();
      }
      if (records.length > 4) strokeText(ctx, '… 另有 ' + (records.length - 4) + ' 条更早记录', ix + iw, ry + 178 + 4 * 23, 'bold 12px "Microsoft YaHei", sans-serif', '#8a6238', null, 0, 'right');
    }
    // lab button
    const bx2 = dx + dw - 30 - 190, by2 = dy + dh - 58, bw2 = 190, bh2 = 42;
    const hov2 = this._mx >= bx2 && this._mx <= bx2 + bw2 && this._my >= by2 && this._my <= by2 + bh2;
    rf(ctx, bx2 + 2, by2 + 3, bw2, bh2, 14, 'rgba(0,0,0,0.22)', null, 0);
    rf(ctx, bx2, by2, bw2, bh2, 14, hov2 ? '#ffd23a' : '#e8a02a', '#4a2408', 3);
    strokeText(ctx, '去孵化实验室 ▶', bx2 + bw2 / 2, by2 + bh2 / 2 + 1, '900 16px "Microsoft YaHei", sans-serif', '#3a1c06', null, 0);
    this.buttons.push({ x: bx2, y: by2, w: bw2, h: bh2, cb: () => { Sound.sfx('menu_select', 0.3); this._openLab(); } });
    // pager & back
    if (!this.codexTutorial) {
      const navY = H - 30;
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 52, navY, 38, () => this._codexFlip(-1), { glyph: '◀' });
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 52, navY, 38, () => this._codexFlip(1), { glyph: '▶', flipX: true });
      strokeText(ctx, (tier === 2 ? 'F2 ' : 'F1 ') + (si + 1) + ' / ' + keys.length, W / 2, navY + 1, '900 16px "Arial Black", sans-serif', '#ffe9b8', 'rgba(20,10,4,0.85)', 4);
    }
    if (!this.codexTutorial) this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._codexBack(); });
  };
  /* 鸟卡图鉴：PvZ 式每关赢牌收集册 — 全物种小鸟卡（含原创青/紫/金/银鸟），展示解锁、最高星级与赢牌关卡 */
  App.prototype._drawCodexCards = function (ctx) {
    const t = this.time;
    this._drawYardBG(ctx, t, { dim: 0.62 });
    this._drawVignette(ctx, 0.44, 0.5);
    this._drawRibbon(ctx, '图鉴 · CODEX', '小鸟卡册');
    this._codexTabs(ctx);
    const r = this._ranchLoad();
    const cards = r.cards || {};
    const bestStars = r.bestStars || {};
    const ci = clamp(this.codexCard || 0, 0, BIRD_SPECIES.length - 1); this.codexCard = ci;
    const sp = BIRD_SPECIES[ci];
    const card = cards[sp.key];
    const unlocked = !!(card && card.unlocked);
    const form = this._speciesDefaultForm(sp.key) || sp.forms[0];
    // ---------------- left panel: selected card details
    const lx = 28, ly = 86, lw = 268, lh = 506;
    rf(ctx, lx + 5, ly + 7, lw, lh, 20, 'rgba(0,0,0,0.4)', null, 0);
    rf(ctx, lx, ly, lw, lh, 20, 'rgba(38,24,14,0.92)', 'rgba(240,192,96,0.75)', 4);
    strokeText(ctx, '小鸟卡册', lx + lw / 2, ly + 24, '900 19px "Microsoft YaHei", "Arial Black", sans-serif', '#fff1c2', null, 0);
    const unlockedCount = BIRD_SPECIES.filter(s => cards[s.key] && cards[s.key].unlocked).length;
    strokeText(ctx, '已解锁 ' + unlockedCount + ' / ' + BIRD_SPECIES.length + ' 张', lx + lw / 2, ly + 48, 'bold 13px "Microsoft YaHei", sans-serif', '#ffd47a', null, 0);
    const sax = lx + 24, say = ly + 66, saw = lw - 48, sah = 176;
    ctx.save();
    rr(ctx, sax, say, saw, sah, 14); ctx.clip();
    const sg = ctx.createLinearGradient(0, say, 0, say + sah);
    if (unlocked) { sg.addColorStop(0, '#8fd4ff'); sg.addColorStop(0.72, '#e6f7ff'); sg.addColorStop(1, '#9fe06a'); }
    else { sg.addColorStop(0, '#4a4e58'); sg.addColorStop(1, '#2a2c34'); }
    ctx.fillStyle = sg; ctx.fillRect(sax, say, saw, sah);
    if (unlocked) { ctx.fillStyle = '#7fd455'; ctx.beginPath(); ctx.ellipse(sax + saw / 2, say + sah + 22, saw * 0.62, 46, 0, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(sax + saw / 2, say + sah - 22, 62, 10, 0, 0, 6.2832); ctx.fill();
    if (unlocked && form) this._drawFormArt(ctx, form, sax + saw / 2, say + sah * 0.5 + Math.sin(t * 2.4) * 4, 150, 132, 0);
    else {
      if (form) { ctx.save(); ctx.globalAlpha = 0.22; ctx.filter = 'grayscale(1) brightness(0.4)'; this._drawFormArt(ctx, form, sax + saw / 2, say + sah * 0.5, 150, 132, 0); ctx.restore(); }
      strokeText(ctx, '🔒', sax + saw / 2, say + sah * 0.5, '900 54px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0);
    }
    ctx.restore();
    rf(ctx, sax, say, saw, sah, 14, null, unlocked ? 'rgba(255,225,150,0.75)' : 'rgba(120,110,95,0.55)', 3);
    strokeText(ctx, sp.cn + ' 卡', lx + lw / 2, ly + 268, '900 22px "Microsoft YaHei", "Arial Black", sans-serif', unlocked ? '#fff6dc' : '#d8c49c', '#2a1204', 5);
    strokeText(ctx, sp.en + ' · BIRD CARD', lx + lw / 2, ly + 293, '900 12px "Arial Black", sans-serif', '#ffd47a', null, 0);
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    let yy = ly + 318;
    const line = (label, val, col) => {
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9a878'; ctx.fillText(label, lx + 20, yy);
      ctx.font = '900 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = col || '#fff1c2'; ctx.fillText(val, lx + 88, yy, lw - 104);
      yy += 23;
    };
    line('状态', unlocked ? '已解锁 · 可出战 / 可杂交' : '未解锁 · 通关赢牌获得', unlocked ? '#9bff9b' : '#d8c49c');
    line('最高星级', unlocked ? ('★'.repeat(clamp(bestStars[sp.key] || 1, 1, 5)) + ' (' + clamp(bestStars[sp.key] || 1, 1, 5) + '★)') : '—', '#ffd23a');
    line('赢取次数', unlocked ? ((card.count || 1) + ' 张') : '0 张');
    let srcTotal = 0; const srcKinds = [];
    const SHORT_VER = { classic: '经典', space: '太空', seasons: '四季', rio: 'Rio', sw: '星战I', sw2: '星战II' };
    for (const kind of VER_ORDER) {
      const keys2 = this._cardLevelKeys ? this._cardLevelKeys(kind) : [];
      const pool = this._cardPool ? this._cardPool(kind) : [];
      const pos = pool.indexOf(sp.key);
      if (pos < 0) continue;
      const n = keys2.length > pos ? Math.floor((keys2.length - 1 - pos) / pool.length) + 1 : 0;
      srcTotal += n;
      if (n > 0) srcKinds.push(SHORT_VER[kind] || VER_LABEL[kind] || kind);
    }
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9a878'; ctx.fillText('赢牌关卡', lx + 20, yy);
    ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe9c8';
    ctx.fillText(srcKinds.join(' / ') || '—', lx + 88, yy, lw - 104); yy += 21;
    if (srcTotal > 0) { ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9a878'; ctx.fillText('共 ' + srcTotal + ' 关首通可赢取 · 重复卡送新伙伴', lx + 20, yy, lw - 36); }
    ctx.restore();
    const bx2 = lx + 26, by2 = ly + lh - 58, bw2 = lw - 52, bh2 = 42;
    const hov2 = this._mx >= bx2 && this._mx <= bx2 + bw2 && this._my >= by2 && this._my <= by2 + bh2;
    rf(ctx, bx2 + 2, by2 + 3, bw2, bh2, 14, 'rgba(0,0,0,0.25)', null, 0);
    rf(ctx, bx2, by2, bw2, bh2, 14, hov2 ? '#ffe86a' : '#ffd84a', '#4a2408', 3);
    strokeText(ctx, '去孵化实验室杂交 ▶', bx2 + bw2 / 2, by2 + bh2 / 2 + 1, '900 16px "Microsoft YaHei", sans-serif', '#3a1c06', null, 0);
    this.buttons.push({ x: bx2, y: by2, w: bw2, h: bh2, cb: () => { Sound.sfx('menu_select', 0.3); this._openLab(); } });
    // ---------------- right: dynamic seed-packet grid (5 cols)
    const dx = 304, dy = 86, dw = 948, dh = 506;
    rf(ctx, dx + 6, dy + 8, dw, dh, 22, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, dx, dy, dw, dh, 22, '#f6e9cd', '#6a3c14', 6);
    rf(ctx, dx + 8, dy + 8, dw - 16, dh - 16, 16, null, 'rgba(140,90,35,0.4)', 3);
    const cols = 5, rows = Math.max(1, Math.ceil(BIRD_SPECIES.length / cols));
    const cw = 168, gx = 14, gy = 10, gx0 = dx + 26, gy0 = dy + 22;
    const chh = Math.floor((dh - 44 - (rows - 1) * gy) / rows);
    const artH = chh - 48, stripY = chh - 38;
    for (let i = 0; i < BIRD_SPECIES.length; i++) {
      const s = BIRD_SPECIES[i], col = i % cols, row = (i / cols) | 0;
      const x = gx0 + col * (cw + gx), y = gy0 + row * (chh + gy);
      const c = cards[s.key], on = !!(c && c.unlocked);
      const sel = i === ci;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      const df = this._speciesDefaultForm(s.key) || s.forms[0];
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const kk = sel ? 1.04 : (hov ? 1.03 : 1); ctx.scale(kk, kk); ctx.translate(-cw / 2, -chh / 2);
      rf(ctx, 3, 4, cw, chh, 13, 'rgba(0,0,0,0.28)', null, 0);
      rf(ctx, 0, 0, cw, chh, 13, on ? '#f6e3a6' : '#b8b0a0', sel ? '#ffb020' : '#3a2410', sel ? 6 : 4);
      rf(ctx, 6, 6, cw - 12, artH, 8, on ? '#bfe9ff' : 'rgba(90,88,84,0.75)', null, 0);
      if (on) {
        ctx.fillStyle = '#7fd455'; ctx.beginPath(); ctx.ellipse(cw / 2, 6 + artH + 2, 58, 20, 0, 0, 6.2832); ctx.fill();
        if (df) this._drawFormArt(ctx, df, cw / 2, 6 + artH * 0.52 + Math.sin(t * 2 + i) * 2, cw - 42, artH - 8, 0);
      } else {
        if (df) { ctx.save(); ctx.globalAlpha = 0.28; ctx.filter = 'grayscale(1) brightness(0.5)'; this._drawFormArt(ctx, df, cw / 2, 6 + artH * 0.5, cw - 42, artH - 8, 0); ctx.restore(); }
        strokeText(ctx, '🔒', cw / 2, 6 + artH * 0.5, '900 28px "Microsoft YaHei", sans-serif', '#e8e0d0', null, 0);
      }
      if (on) {
        const bs = clamp(bestStars[s.key] || 1, 1, 5);
        strokeText(ctx, '★'.repeat(bs), cw - 10, 18, '900 12px Arial, sans-serif', '#ffb020', 'rgba(40,20,4,0.85)', 3, 'right');
      }
      rf(ctx, 8, stripY, cw - 16, 30, 8, on ? '#5a3418' : '#6e6458', null, 0);
      strokeText(ctx, on ? s.cn + '卡' : '未解锁', cw / 2, stripY + 16, '900 14px "Microsoft YaHei", sans-serif', on ? '#fff6dc' : '#e0d8c8', null, 0);
      if (on && c && c.count > 1) strokeText(ctx, '×' + c.count, cw - 13, stripY + 16, '900 11px Arial, sans-serif', '#ffe27a', 'rgba(30,14,4,0.8)', 3, 'right');
      if (on && c && c.firstLevel && c.firstLevel !== '初始伙伴' && c.firstLevel !== '既有伙伴' && (c.count || 1) === 1) {
        rf(ctx, 8, 8, 42, 20, 7, '#ff5a5a', '#4a1010', 2);
        strokeText(ctx, 'NEW', 29, 19, '900 10px "Arial Black", sans-serif', '#ffffff', null, 0);
      }
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => { if (this.codexCard !== i) { this.codexCard = i; Sound.sfx('menu_select', 0.24); } } });
    }
    // pager & back
    if (!this.codexTutorial) {
      const navY = H - 30;
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 52, navY, 38, () => this._codexFlip(-1), { glyph: '◀' });
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 52, navY, 38, () => this._codexFlip(1), { glyph: '▶', flipX: true });
      strokeText(ctx, (ci + 1) + ' / ' + BIRD_SPECIES.length, W / 2, navY + 1, '900 16px "Arial Black", sans-serif', '#ffe9b8', 'rgba(20,10,4,0.85)', 4);
    }
    if (!this.codexTutorial) this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._codexBack(); });
  };
  /* 猪猪百科：原版 10 种 + 4 种捣蛋猪强化形态 + 强化规则 */
  App.prototype._drawCodexPigs = function (ctx) {
    const t = this.time;
    this._drawYardBG(ctx, t, { dim: 0.62 });
    this._drawVignette(ctx, 0.44, 0.5);
    this._drawRibbon(ctx, '图鉴 · CODEX', '猪猪百科');
    this._codexTabs(ctx);
    const pi = clamp(this.codexPig || 0, 0, PIG_CODEX_ALL.length - 1); this.codexPig = pi;
    const p = PIG_CODEX_ALL[pi];
    const artForm = { ai: p.art || null, kind: p.kind || 'classic', sprite: p.sprite || '' };
    // ---------------- left list
    const lx = 28, ly = 86, lw = 268, lh = 506, rowH = 32;
    rf(ctx, lx + 5, ly + 7, lw, lh, 20, 'rgba(0,0,0,0.4)', null, 0);
    rf(ctx, lx, ly, lw, lh, 20, 'rgba(38,24,14,0.92)', 'rgba(240,192,96,0.75)', 4);
    strokeText(ctx, '原版猪猪 10 种 + 强化形态 4 种', lx + lw / 2, ly + 20, 'bold 13px "Microsoft YaHei", sans-serif', '#ffd47a', null, 0);
    ctx.save();
    rr(ctx, lx + 8, ly + 34, lw - 16, lh - 42, 14); ctx.clip();
    for (let i = 0; i < PIG_CODEX_ALL.length; i++) {
      const pg = PIG_CODEX_ALL[i], y = ly + 36 + i * rowH;
      if (y + rowH > ly + lh - 2) break;
      const sel = i === pi, hov = this._mx >= lx + 10 && this._mx <= lx + lw - 10 && this._my >= y && this._my <= y + rowH - 2;
      rf(ctx, lx + 10, y, lw - 20, rowH - 2, 8, sel ? '#ffd23a' : (hov ? 'rgba(255,225,170,0.18)' : 'rgba(255,255,255,0.05)'), sel ? '#3b1e0a' : null, sel ? 3 : 0);
      ctx.save();
      ctx.beginPath(); ctx.arc(lx + 28, y + (rowH - 2) / 2, 12, 0, 6.2832); ctx.fillStyle = pg.art ? '#7a3a2a' : (pg.kind === 'space' ? '#2b4a8a' : '#3f7a2a'); ctx.fill();
      ctx.clip();
      this._drawFormArt(ctx, { ai: pg.art || null, kind: pg.kind, sprite: pg.sprite }, lx + 28, y + (rowH - 2) / 2, 26, 26, 0);
      ctx.restore();
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = (sel ? '900 14px' : 'bold 13px') + ' "Microsoft YaHei", sans-serif';
      ctx.fillStyle = sel ? '#3a1c06' : (pg.art ? '#ffd9b8' : '#ffe9c8');
      ctx.fillText(pg.cn, lx + 46, y + (rowH - 2) / 2 + 1);
      ctx.textAlign = 'right'; ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = sel ? '#5a3208' : (pg.art ? '#ff9a6a' : '#c9a878');
      ctx.fillText(pg.art ? '★ ' + pg.trait : 'HP ' + pg.hp, lx + lw - 18, y + (rowH - 2) / 2 + 1);
      ctx.restore();
      this.buttons.push({ x: lx + 10, y: y, w: lw - 20, h: rowH - 2, cb: () => { if (this.codexPig !== i) { this.codexPig = i; Sound.sfx('menu_select', 0.24); } } });
    }
    ctx.restore();
    // ---------------- detail panel
    const dx = 304, dy = 86, dw = 948, dh = 506;
    rf(ctx, dx + 6, dy + 8, dw, dh, 22, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, dx, dy, dw, dh, 22, '#f6e9cd', '#6a3c14', 6);
    rf(ctx, dx + 8, dy + 8, dw - 16, dh - 16, 16, null, 'rgba(140,90,35,0.4)', 3);
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '900 30px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.fillStyle = '#5a2f0e'; ctx.fillText(p.cn, dx + 30, dy + 40);
    const nw = ctx.measureText(p.cn).width;
    ctx.font = '900 16px "Arial Black", sans-serif'; ctx.fillStyle = '#b06a24';
    ctx.fillText(p.en, dx + 42 + nw, dy + 44);
    ctx.restore();
    strokeText(ctx, p.art ? ('捣蛋猪强化形态 · 特性：' + p.trait) : (p.kind === 'space' ? '太空版猪猪' : '经典版猪猪'), dx + dw - 24, dy + 40, 'bold 15px "Microsoft YaHei", sans-serif', p.art ? '#c0401a' : '#7a5220', null, 0, 'right');
    // art stage
    const ax = dx + 28, ay = dy + 72, aw = 300, ah = 276;
    ctx.save();
    rr(ctx, ax, ay, aw, ah, 16); ctx.clip();
    const ag = ctx.createLinearGradient(0, ay, 0, ay + ah);
    if (p.art) { ag.addColorStop(0, '#ff9a6a'); ag.addColorStop(1, '#5a1e14'); }
    else if (p.kind === 'space') { ag.addColorStop(0, '#3a6ad0'); ag.addColorStop(1, '#0c1640'); }
    else { ag.addColorStop(0, '#a8e070'); ag.addColorStop(1, '#2f7a2a'); }
    ctx.fillStyle = ag; ctx.fillRect(ax, ay, aw, ah);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let s = 0; s < 10; s++) { ctx.save(); ctx.translate(ax + aw / 2, ay + ah * 0.48); ctx.rotate(s * Math.PI / 5 + t * 0.12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(260, -22); ctx.lineTo(260, 22); ctx.closePath(); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(ax + aw / 2, ay + ah - 34, 82, 13, 0, 0, 6.2832); ctx.fill();
    this._drawFormArt(ctx, artForm, ax + aw / 2, ay + ah * 0.47 + Math.sin(t * 2.2) * 5, 240, 230, 0);
    rf(ctx, ax + 10, ay + 10, 108, 30, 10, 'rgba(20,12,8,0.72)', 'rgba(255,220,150,0.7)', 2);
    strokeText(ctx, p.art ? '★ 强化形态' : '原版猪猪', ax + 64, ay + 26, '900 14px "Microsoft YaHei", sans-serif', p.art ? '#ffb07a' : '#ffe27a', null, 0);
    ctx.restore();
    rf(ctx, ax, ay, aw, ah, 16, null, 'rgba(90,52,16,0.7)', 4);
    // stat box under stage
    rf(ctx, ax, ay + ah + 12, aw, 62, 12, 'rgba(120,80,40,0.12)', 'rgba(90,52,16,0.45)', 2);
    strokeText(ctx, '基础生命：' + (p.art ? '按鸟队战力强化' : p.hp) + (p.trait ? ' · 特性：' + p.trait : ''), ax + aw / 2, ay + ah + 32, '900 15px "Microsoft YaHei", sans-serif', '#5a2f0e', null, 0);
    strokeText(ctx, p.art ? '开启「关卡出战」后出现在强化猪群中' : '原版关卡中的常规猪猪', ax + aw / 2, ay + ah + 54, 'bold 12px "Microsoft YaHei", sans-serif', '#8a6238', null, 0);
    // info column
    const ix = dx + 352, iy = dy + 82, iw = dw - 352 - 30;
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a3318';
    const dl = wrap(ctx, p.desc, iw);
    dl.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, ix, iy + i * 25));
    ctx.restore();
    // enhancement rules box
    const ry = iy + 92;
    rf(ctx, ix, ry, iw, 156, 12, 'rgba(120,80,40,0.10)', 'rgba(90,52,16,0.4)', 2);
    strokeText(ctx, '捣蛋猪强化规则 · PIG UPGRADE', ix + 14, ry + 18, '900 14px "Microsoft YaHei", sans-serif', '#7a3a10', null, 0, 'left');
    const rules = [
      '· 开启「关卡出战」后，猪猪按鸟队战力强化：生命 ×1.10 ~ ×2.50',
      '· 铁壁（铁盔将军猪）：减伤 25%，生命再 +25%',
      '· 盾卫（盾卫猪）：防御 +14，普通撞击很难打动',
      '· 狂战（狂战猪）：生命 +50%，体重 ×1.4 更难撞飞',
      '· 猪王（泰坦猪王）：场上最大的猪，生命 +80%、防御 +10',
      '· 强化随机按关卡固定，重试同一关结果一致；原版阵容不强化'
    ];
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#5a3a1a';
    rules.forEach((ln, i) => ctx.fillText(ln, ix + 16, ry + 44 + i * 21, iw - 28));
    ctx.restore();
    strokeText(ctx, '提示：鸟队星级越高、代数越强，猪猪的生命加成和特性猪数量就越多。', ix, ry + 184, 'bold 13px "Microsoft YaHei", sans-serif', '#8a6238', null, 0, 'left');
    // pager & back
    if (!this.codexTutorial) {
      const navY = H - 30;
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 52, navY, 38, () => this._codexFlip(-1), { glyph: '◀' });
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 52, navY, 38, () => this._codexFlip(1), { glyph: '▶', flipX: true });
      strokeText(ctx, (pi + 1) + ' / ' + PIG_CODEX_ALL.length, W / 2, navY + 1, '900 16px "Arial Black", sans-serif', '#ffe9b8', 'rgba(20,10,4,0.85)', 4);
    }
    if (!this.codexTutorial) this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._codexBack(); });
  };
  App.prototype._drawCodex = function (ctx) {
    const t = this.time;
    if (this.codexTab === 'pigs') { this._drawCodexPigs(ctx); return; }
    if (this.codexTab === 'hybrids') { this._drawCodexHybrids(ctx); return; }
    if (this.codexTab === 'cards') { this._drawCodexCards(ctx); return; }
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
    const lx = 28, ly = 86, lw = 268, lh = 506;
    const rowH = BIRD_SPECIES.length > 15 ? 24 : 30;
    const compact = rowH < 28;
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
      const ir = compact ? 10 : 12, isz = compact ? 22 : 26;
      ctx.save();
      ctx.beginPath(); ctx.arc(lx + 30, y + rowH / 2, ir, 0, 6.2832); ctx.fillStyle = dform ? VER_COLOR[dform.v][0] : '#555'; ctx.fill();
      ctx.restore();
      if (dform) this._drawFormArt(ctx, dform, lx + 30, y + rowH / 2, isz, isz, 0);
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = (sel ? '900 ' : 'bold ') + (compact ? 13 : 15) + 'px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = sel ? '#3a1c06' : '#ffe9c8';
      ctx.fillText(s.cn, lx + 50, y + rowH / 2 + 1);
      ctx.textAlign = 'right'; ctx.font = 'bold ' + (compact ? 10 : 11) + 'px "Microsoft YaHei", sans-serif';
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
    this._drawFormArt(ctx, form, ax + aw / 2, ay + ah * 0.46 + Math.sin(t * 2.2) * 5, 236, 200, 0);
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
      this._drawFormArt(ctx, f, cx2, cy2, 27, 27, 0);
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
