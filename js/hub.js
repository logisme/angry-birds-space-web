/* REV7 — Unified hub:
   entry screen (click → Crazy Dave appears) → Crazy Dave tutorial with official PvZ reanim art → Lobby page.
   The lobby gathers all six official versions + story / codex / hatch lab / original gallery in one place. */
(function () {
  'use strict';
  const App = window.App;
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  const W = 1280, H = 720;
  const ENTRY_KEY = 'ab_lobby_dave_done_v1';
  if (!App) return;

  /* ---------------------------------------------------------------- local helpers */
  function clampU(v, a, b) { return Math.max(a, Math.min(b, v)); }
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
        if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; }
        else cur += ch;
      }
      out.push(cur);
    }
    return out;
  }
  function starShape(ctx, cx, cy, r, fill, stroke) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r;
      ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2, r * 0.16); ctx.lineJoin = 'round'; ctx.stroke(); }
    ctx.restore();
  }
  function strokeText(ctx, txt, x, y, font, fill, stroke, lw) {
    ctx.save();
    ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (stroke) { ctx.lineWidth = lw || 6; ctx.strokeStyle = stroke; ctx.strokeText(txt, x, y); }
    ctx.fillStyle = fill; ctx.fillText(txt, x, y);
    ctx.restore();
  }
  function fitFont(ctx, txt, maxW, size, weight, family) {
    let s = size;
    ctx.font = (weight || '900') + ' ' + s + 'px ' + (family || '"Arial Black", Impact, "Microsoft YaHei", sans-serif');
    while (ctx.measureText(txt).width > maxW && s > 10) {
      s -= 1;
      ctx.font = (weight || '900') + ' ' + s + 'px ' + (family || '"Arial Black", Impact, "Microsoft YaHei", sans-serif');
    }
    return s;
  }

  /* ---------------------------------------------------------------- static hub art */
  const HubArt = {
    imgs: {}, loaded: false, loading: null,
    load() {
      if (this.loading) return this.loading;
      const files = { logo: 'assets/dave/pvz_logo.png', car: 'assets/dave/store_car.png', sign: 'assets/dave/store_sign.png', bubble: 'assets/dave/speech_bubble.png', bubble2: 'assets/dave/speech_bubble2.png', almanac: 'assets/pvz/almanac.png', almanacHl: 'assets/pvz/almanac_hl.png', almanacShadow: 'assets/pvz/almanac_shadow.png', almanacPage: 'assets/pvz/almanac_page.png', labBg: 'assets/pvz/lab_bg.png' };
      const keys = Object.keys(files);
      this.loading = new Promise((resolve) => {
        let left = keys.length;
        const done = () => { if (--left <= 0) { this.loaded = true; resolve(); } };
        keys.forEach((k) => {
          const im = new Image();
          im.onload = () => { this.imgs[k] = im; done(); };
          im.onerror = () => { done(); };
          im.src = files[k];
        });
      });
      return this.loading;
    }
  };
  window.HubArt = HubArt;

  /* ---------------------------------------------------------------- data */
  const DAVE_FULL = [
    { art: 'title', anim: 'blahblah', text: '嘿！新邻居！我是疯狂戴夫——就住在猪猪旁边、头上扣着花盆的那位！\n听说绿猪偷走了鸟蛋，还把六个世界搅成了一锅粥……别慌，我的车库大厅已经收拾得整整齐齐啦！' },
    { art: 'sling', anim: 'mediumtalk', text: '先教你两招：按住弹弓上的小鸟，往后拉得越远，松手飞得越快！\n屏幕上的虚线是飞行轨迹——对准绿猪，松手！' },
    { art: 'birds', anim: 'smalltalk', text: '小鸟飞到半空时，再点一下屏幕（或者按空格）——它会用出独门必杀技！\n红鸟声波、黄鸟冲刺、蓝鸟分身、黑鸟爆炸、回旋鸟掉头、四季/太空/Rio/星战的小鸟各有绝活！' },
    { art: 'worlds', anim: 'crazy', text: '大厅里排好了六部原版：经典、太空、四季、Rio、星球大战、星球大战 II！\n全部是英文原版素材，选章、选关、暂停、结算都给你统一成太空版动效了！' },
    { art: 'hybrid', anim: 'mediumtalk', text: '每关首通都能赢一张「小鸟卡」，小鸟立刻能上场，还能到我的「孵化实验室」里继续杂交！\n原始配原始、杂交配原始、杂交配杂交都行——子代全是 AI 合成的新立绘！' },
    { art: 'go', anim: 'idle', text: '好啦！点下面的按钮进大厅，六个世界随便挑；想再听我唠叨，大厅右上角点「戴夫教学」！\n对了，看见我的玉米饼了吗？……算了，先去打猪！' }
  ];
  const DAVE_SHORT = [
    { art: 'go', anim: 'smalltalk', text: '嘿！又见面啦！车库大厅我都给你收拾好了——\n六部原版、联动篇章、图鉴、孵化实验室全在里面，一眼就能找到！' },
    { art: 'worlds', anim: 'idle', text: '点「进入大厅」吧！我就在大厅右边待着，有事点我——记得帮我留意玉米饼！' }
  ];
  const HINTS = [
    '点一张游戏卡片，马上开打！',
    '六个版本都在这儿啦，随便挑！',
    '攒星星和鸟蛋，去孵化实验室孵新鸟！',
    '联动篇章里有我亲自出演的漫画！',
    '想再听我唠叨？点右上角「戴夫教学」！'
  ];
  const LOBBY_UTILS = [
    { id: 'story', title: '联动篇章', en: 'STORY', sub: '7 页剧情 · 8 期漫画桥段', c1: '#ffb45a', c2: '#7a3a12', sym: 'comic' },
    { id: 'codex', title: '图鉴', en: 'CODEX', sub: '15 物种 · 猪猪 · 鸟卡 · 杂交图鉴', c1: '#7ad4ff', c2: '#143a56', sym: 'book' },
    { id: 'lab', title: '孵化实验室', en: 'HATCH LAB', sub: 'AI 杂交 · 鸟队 · 放飞 · 武器', c1: '#e2a8ff', c2: '#3c1c52', sym: 'egg' },
    { id: 'gallery', title: '原版画廊', en: 'GALLERY', sub: '六部曲官方画面 · 幻灯片', c1: '#ffe27a', c2: '#4a3a12', sym: 'play' }
  ];

  /* ---------------------------------------------------------------- data helpers */
  App.prototype._withDataset = function (mode, fn) {
    const prev = this.dataset || 'classic';
    this._setDataset(mode);
    try { fn(); } finally { this._setDataset(prev); }
  };
  App.prototype._hubCardTheme = function (id) {
    if (id === 'classic') {
      const D = window.CLASSIC_DATA || {}; const c = (D.chapters || [])[0];
      return (c && c.pages && c.pages[0] && c.pages[0].theme) || 'theme1';
    }
    if (id === 'seasons') {
      const S = window.SEASONS_DATA || {}; const c = (S.chapters || [])[0];
      return (c && ((c.pages && c.pages[0] && c.pages[0].theme) || c.themeKey)) || 'theme16';
    }
    if (id === 'space') return 'theme1';
    const d = this._verData ? this._verData(id) : null;
    if (d && d.chapters && d.chapters[0]) {
      const c = d.chapters[0];
      return ((c.pages && c.pages[0] && c.pages[0].theme) || c.themeKey || Object.keys(d.themes || {})[0] || '');
    }
    return '';
  };
  /* Cached 320x180 miniature render of a game's official menu theme (fast in lobby cards). */
  App.prototype._miniCanvas = function (mode, theme) {
    const key = mode + '|' + (theme || '');
    this._miniCache = this._miniCache || {};
    if (this._miniCache[key]) return this._miniCache[key];
    const c = document.createElement('canvas');
    c.width = 320; c.height = 180;
    const cx = c.getContext('2d');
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
  App.prototype._miniDraw = function (ctx, mode, theme, ax, ay, aw, ah, rad) {
    const c = this._miniCanvas(mode, theme);
    ctx.save();
    rr(ctx, ax, ay, aw, ah, rad === undefined ? 10 : rad); ctx.clip();
    ctx.drawImage(c, ax, ay, aw, ah);
    const sg = ctx.createLinearGradient(0, ay + ah * 0.5, 0, ay + ah);
    sg.addColorStop(0, 'rgba(10,8,18,0)'); sg.addColorStop(1, 'rgba(10,8,18,0.62)');
    ctx.fillStyle = sg; ctx.fillRect(ax, ay, aw, ah);
    ctx.restore();
  };
  App.prototype._hubDefSprite = function (mode, defName) {
    if (mode === 'rio' || mode === 'sw' || mode === 'sw2') return this._verDefSprite ? this._verDefSprite(mode, defName) : null;
    return null;
  };
  App.prototype._hubDrawSpriteFit = function (ctx, mode, spriteName, cx, cy, maxH) {
    if (!spriteName) return false;
    this._withDataset(mode, () => {
      const r = Bank.getSprite(spriteName);
      if (!r) return;
      const k = Math.min(maxH / r.h, (maxH * 1.45) / r.w);
      ctx.save(); ctx.translate(cx, cy);
      ctx.drawImage(r.canvas, -r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k);
      ctx.restore();
    });
    return true;
  };
  App.prototype._hubDrawLogoOrText = function (ctx, mode, logo, big, cx, cy, maxW, maxH, c1, c2) {
    let drawn = false;
    if (logo) {
      this._withDataset(mode, () => {
        if (!Bank.has(logo)) return;
        const r = Bank.getSprite(logo);
        if (!r) return;
        const k = Math.min(maxW / r.w, maxH / r.h, 1.4);
        ctx.save(); ctx.translate(cx, cy);
        const w = r.w * k, h = r.h * k;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        rr(ctx, -w / 2 + 3, -h / 2 + 4, w, h, 10); ctx.fill();
        ctx.drawImage(r.canvas, -w / 2, -h / 2, w, h);
        ctx.restore();
        drawn = true;
      });
    }
    if (!drawn) {
      const g = ctx.createLinearGradient(0, cy - 20, 0, cy + 20);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      const fs = fitFont(ctx, big, maxW, 34);
      ctx.save();
      ctx.font = '900 ' + fs + 'px "Arial Black", Impact, "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(6, fs * 0.22); ctx.strokeStyle = 'rgba(16,8,4,0.92)';
      ctx.strokeText(big, cx, cy);
      ctx.fillStyle = g; ctx.fillText(big, cx, cy);
      ctx.restore();
    }
  };

  /* ---------------------------------------------------------------- stats */
  App.prototype._computeHubStats = function () {
    const cards = {};
    let total = 0;
    const count = (levels, save) => {
      let st = 0, done = 0, tot = 0;
      for (const k of levels) { tot++; const r = save && save[k]; if (r) { st += r.stars || 0; if ((r.stars || 0) > 0) done++; } }
      return { stars: st, max: tot * 3, done: done, total: tot };
    };
    // classic
    { const D = window.CLASSIC_DATA || {}; const lv = []; for (const ch of (D.chapters || [])) for (const k of (ch.levels || [])) lv.push(k);
      cards.classic = count(lv, this.classicSave || {}); total += cards.classic.stars; }
    // space
    { const D = window.GAME_DATA || {}; const lv = []; for (const ch of (D.chapters || [])) for (const k of (ch.levels || [])) lv.push(k);
      cards.space = count(lv, this.save || {}); total += cards.space.stars; }
    // seasons
    { const S = window.SEASONS_DATA || {}; const lv = []; for (const ch of (S.chapters || [])) for (const k of (ch.levels || [])) lv.push(k);
      cards.seasons = count(lv, this.seasonsSave || {}); total += cards.seasons.stars; }
    for (const mode of ['rio', 'sw', 'sw2']) {
      const d = this._verData ? this._verData(mode) : null;
      if (!d) continue;
      const lv = []; for (const ch of (d.chapters || [])) for (const k of (ch.levels || [])) lv.push(k);
      cards[mode] = count(lv, this._verSave ? this._verSave(mode) : {});
      total += cards[mode].stars;
    }
    this._hubStats = { cards: cards, total: total };
    return this._hubStats;
  };

  /* ---------------------------------------------------------------- shared front-yard backdrop */
  App.prototype._drawYardBG = function (ctx, t, opts) {
    opts = opts || {};
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.68);
    sky.addColorStop(0, '#7cc8ff'); sky.addColorStop(0.6, '#c9ecff'); sky.addColorStop(1, '#f6f7dc');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // sun + glow
    ctx.fillStyle = 'rgba(255,240,150,0.25)';
    ctx.beginPath(); ctx.arc(W - 170, 108, 96, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,170,0.95)';
    ctx.beginPath(); ctx.arc(W - 170, 108, 54, 0, 6.2832); ctx.fill();
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    for (const c of [[240, 88, 1], [620, 122, 0.72], [980, 74, 0.86]]) {
      const dx = Math.sin(t * 0.18 + c[0]) * 18;
      ctx.beginPath(); ctx.ellipse(c[0] + dx, c[1], 78 * c[2], 26 * c[2], 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(c[0] + 46 * c[2] + dx, c[1] - 16 * c[2], 48 * c[2], 24 * c[2], 0, 0, 6.2832); ctx.fill();
    }
    // hills
    ctx.fillStyle = '#8fc97a';
    ctx.beginPath(); ctx.ellipse(220, H * 0.68, 430, 122, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(950, H * 0.68, 490, 132, 0, 0, 6.2832); ctx.fill();
    // house on the left
    ctx.fillStyle = '#f2e2c4'; ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 5;
    ctx.fillRect(30, 236, 286, 228); ctx.strokeRect(30, 236, 286, 228);
    ctx.fillStyle = '#b4482f';
    ctx.beginPath(); ctx.moveTo(2, 244); ctx.lineTo(176, 120); ctx.lineTo(348, 244); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(138, 336, 86, 128); ctx.strokeRect(138, 336, 86, 128);
    ctx.fillStyle = '#9fd8ff'; ctx.fillRect(60, 302, 62, 62); ctx.strokeRect(60, 302, 62, 62);
    ctx.beginPath(); ctx.moveTo(91, 302); ctx.lineTo(91, 364); ctx.moveTo(60, 333); ctx.lineTo(122, 333); ctx.stroke();
    // picket fence
    for (let x = 348; x < W + 20; x += 46) {
      ctx.fillStyle = '#fbf7ee'; ctx.strokeStyle = '#8b8475'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, 340); ctx.lineTo(x + 14, 320); ctx.lineTo(x + 28, 340); ctx.lineTo(x + 28, 470); ctx.lineTo(x, 470); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#fbf7ee'; ctx.strokeStyle = '#8b8475'; ctx.lineWidth = 3;
    ctx.fillRect(340, 376, W - 340, 14); ctx.strokeRect(340, 376, W - 340, 14);
    ctx.fillRect(340, 432, W - 340, 14); ctx.strokeRect(340, 432, W - 340, 14);
    // lawn
    const lawn = ctx.createLinearGradient(0, 458, 0, H);
    lawn.addColorStop(0, '#86d957'); lawn.addColorStop(1, '#3f9a34');
    ctx.fillStyle = lawn; ctx.fillRect(0, 458, W, H - 458);
    ctx.strokeStyle = 'rgba(30,90,25,0.16)'; ctx.lineWidth = 3;
    for (let i = 0; i < 22; i++) {
      const gx = 20 + i * 60, gy = 492 + (i % 4) * 26;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 4, gy - 12); ctx.moveTo(gx + 8, gy); ctx.lineTo(gx + 12, gy - 10); ctx.stroke();
    }
    if (opts.dim) { ctx.fillStyle = 'rgba(14,10,6,' + opts.dim + ')'; ctx.fillRect(0, 0, W, H); }
  };

  /* =====================================================================================
     WELCOME / GALLERY routing — old slideshow is kept as the "原版画廊" (gallery) from the lobby. */
  const _origInitWelcome = App.prototype._initWelcome;
  const _origUpdateWelcome = App.prototype._updateWelcome;
  const _origDrawWelcome = App.prototype._drawWelcome;
  App.prototype._initWelcome = function () {
    if (_origInitWelcome) _origInitWelcome.call(this);
    this.galleryMode = false;
    this.screen = 'entry';
    this.entryT = 0;
    this._lobbyStats = null;
    if (window.DaveArt) window.DaveArt.load();
    HubArt.load();
    setTimeout(() => { try { if (this._preloadVersions) this._preloadVersions(); } catch (e) {} }, 900);
  };
  App.prototype._maybeDaveIntro = function () {}; // unified entry replaces the old auto-popup
  App.prototype._updateWelcome = function (dt) {
    if (!this.galleryMode) { if (this.screen === 'menu') this._openLobby(); return; }
    if (_origUpdateWelcome) _origUpdateWelcome.call(this, dt);
  };
  App.prototype._drawWelcome = function (ctx) {
    if (_origDrawWelcome) _origDrawWelcome.call(this, ctx);
    if (this.galleryMode) {
      this._hubPill(ctx, W - 96, 82, 152, 38, '◀ 返回大厅', () => { Sound.sfx('menu_back', 0.3); this._closeGallery(); },
        { bg: 'rgba(28,18,10,0.78)', bgHover: 'rgba(80,52,24,0.95)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.6)', fontSize: 17 });
      rf(ctx, 16, H - 96, 372, 34, 16, 'rgba(22,14,8,0.72)', 'rgba(255,225,160,0.45)', 2);
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe9b8';
      ctx.fillText('原版画廊 · 点击箭头 / 滚轮 / 键盘 ←→ 翻页', 34, H - 78);
      ctx.restore();
    }
  };
  App.prototype._openGallery = function () {
    this.galleryMode = true;
    this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this.screen = 'menu';
    if (this.welcome) { this.welcome.t = 0; this.welcome.fade = 1; this.welcome.prev = null; this.welcome.auto = false; }
    if (this._applyWelcomeSlide) this._applyWelcomeSlide();
    this._fadeIn();
  };
  App.prototype._closeGallery = function () { this.galleryMode = false; this._openLobby(); };
  /* all legacy "back to menu" paths now land in the lobby */
  App.prototype.showMenu = function () {
    this.galleryMode = false;
    this._openLobby();
  };

  /* =====================================================================================
     ENTRY — the single unified entrance. Click → Crazy Dave appears. */
  App.prototype._openEntry = function () {
    this.galleryMode = false;
    this.screen = 'entry'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this._entryPickAt = performance.now();
    this._entryPrev = null;
    this._setDataset('classic');
    this._fadeIn();
    try { Sound.playMusic('title_theme'); } catch (e) {}
  };
  App.prototype._startFromEntry = function () {
    if (this.screen !== 'entry') return;
    Sound.sfx('menu_select', 0.4);
    let seen = false;
    try { seen = localStorage.getItem(ENTRY_KEY) === '1'; } catch (e) {}
    this._openDave('entry', { short: seen });
  };
  App.prototype._drawEntry = function (ctx) {
    const t = this.time;
    this._drawYardBG(ctx, t);
    // warm vignette
    const vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(12,10,26,0.34)'); vg.addColorStop(0.35, 'rgba(12,10,26,0)'); vg.addColorStop(1, 'rgba(12,10,26,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // official PvZ logo
    const logo = HubArt.imgs.logo;
    if (logo) {
      const lw = 400, lh = lw * logo.height / logo.width;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8;
      ctx.drawImage(logo, W / 2 - lw / 2, 30 + Math.sin(t * 1.1) * 3, lw, lh);
      ctx.restore();
    }
    strokeText(ctx, '疯狂戴夫的六部曲大厅', W / 2, logo ? 152 : 92, '900 46px "Microsoft YaHei", "Arial Black", sans-serif', '#fff3c8', 'rgba(40,18,6,0.92)', 12);
    strokeText(ctx, 'ANGRY BIRDS 6-IN-1 COLLECTION  ·  CLASSIC × SPACE × SEASONS × RIO × STAR WARS × STAR WARS II', W / 2, logo ? 196 : 136, '900 17px "Arial Black", "Microsoft YaHei", sans-serif', '#ffe27a', 'rgba(30,14,4,0.9)', 6);
    // Dave's van (Penelope) parked on the right
    const car = HubArt.imgs.car;
    if (car) {
      const cw = 360, ch = cw * car.height / car.width;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath(); ctx.ellipse(1110, 616, cw * 0.42, 20, 0, 0, 6.2832); ctx.fill();
      ctx.drawImage(car, 1112 - cw / 2, 612 - ch, cw, ch);
      ctx.restore();
    }
    // Crazy Dave next to his van (official PvZ reanim)
    const dt = t % 9;
    const anim = dt < 4.6 ? 'idle' : (dt < 5.2 ? 'blink' : (dt < 6.9 ? 'blahblah' : 'smalltalk'));
    if (window.DaveArt && window.DaveArt.ready) {
      window.DaveArt.shadow(ctx, 962, 624, 0.42, 0.28);
      window.DaveArt.draw(ctx, 962, 626, 0.42, anim, t, {});
    }
    // speech bubble
    rf(ctx, 664, 238, 300, 98, 26, 'rgba(255,250,236,0.96)', '#3a2410', 5);
    ctx.save();
    ctx.fillStyle = 'rgba(255,250,236,0.96)';
    ctx.beginPath(); ctx.moveTo(938, 296); ctx.lineTo(982, 330); ctx.lineTo(924, 330); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(938, 296); ctx.lineTo(982, 330); ctx.lineTo(924, 330); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#4a2c0e'; ctx.font = 'bold 22px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('嘿！点一下下面的按钮，', 690, 272);
    ctx.fillText('我就出来给你带路！', 690, 304);
    ctx.restore();
    // big pulsing start button
    const bx = 452, by = 548, bw = 400, bh = 108;
    const hov = this._mx >= bx - bw / 2 && this._mx <= bx + bw / 2 && this._my >= by - bh / 2 && this._my <= by + bh / 2;
    const pulse = 1 + 0.025 * Math.sin(t * 3.4) + (hov ? 0.04 : 0);
    ctx.save();
    ctx.translate(bx, by); ctx.scale(pulse, pulse);
    rf(ctx, -bw / 2 + 5, -bh / 2 + 9, bw, bh, 30, 'rgba(0,0,0,0.4)', null, 0);
    const g = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
    g.addColorStop(0, hov ? '#ffe86a' : '#ffd84a'); g.addColorStop(1, hov ? '#f09a24' : '#e8841a');
    rf(ctx, -bw / 2, -bh / 2, bw, bh, 30, g, '#4a2408', 7);
    rf(ctx, -bw / 2 + 12, -bh / 2 + 10, bw - 24, 26, 14, 'rgba(255,255,255,0.36)', null, 0);
    strokeText(ctx, '点 击 进 入  ▶', 0, 4, '900 42px "Microsoft YaHei", "Arial Black", sans-serif', '#fffbe8', '#5a2a06', 10);
    ctx.restore();
    strokeText(ctx, '点击进入后，戴夫会现身讲解玩法，完成后进入六部曲大厅', 452, 626, 'bold 16px "Microsoft YaHei", Arial, sans-serif', '#fff6dc', 'rgba(30,16,6,0.85)', 5);
    // small footer
    strokeText(ctx, '原版英文素材 · 经典 4.0.0 / 太空 1.4.1 / 四季 4.1.0 / Rio 2.2.0 / Star Wars / Star Wars II', W / 2, H - 16, 'bold 13px "Microsoft YaHei", Arial, sans-serif', 'rgba(255,248,228,0.86)', 'rgba(20,12,4,0.7)', 4);
    this.buttons.push({ x: bx - bw / 2 - 10, y: by - bh / 2 - 10, w: bw + 20, h: bh + 20, cb: () => this._startFromEntry() });
    // whole-screen click also starts (but keep button on top as the last pushed)
    this.buttons.unshift({ x: 0, y: 0, w: W, h: H, cb: () => this._startFromEntry() });
  };

  /* =====================================================================================
     CRAZY DAVE tutorial (official PvZ1 reanim art + voice-less typewriter dialogue) */
  App.prototype._openDave = function (fromOrCb, opts) {
    if (this.screen && this.screen !== 'dave') this._daveFrom = this.screen;
    let onDone = null, from = this._daveFrom || 'lobby';
    if (typeof fromOrCb === 'function') onDone = fromOrCb;
    else if (typeof fromOrCb === 'string') from = fromOrCb;
    let seen = false;
    try { seen = localStorage.getItem(ENTRY_KEY) === '1'; } catch (e) {}
    const useShort = (opts && opts.short !== undefined) ? !!opts.short : (from === 'entry' && seen);
    const steps = useShort ? DAVE_SHORT : DAVE_FULL;
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic(); Sound.playMusic('title_theme');
    this.screen = 'dave'; this.game = null; this.menuPanel = null; this.quitConfirm = false; this.galleryMode = false;
    this.dave = { step: 0, t: 0, shown: 0, talk: false, from: from, onDone: onDone || null, steps: steps, short: useShort, animT: 0 };
    if (this._daveStepVoice) this._daveStepVoice();
    this._fadeIn();
  };
  App.prototype._daveAdvance = function () {
    const d = this.dave;
    if (!d) return;
    const st = d.steps[d.step];
    if (d.shown < st.text.length) { d.shown = st.text.length; d.talk = false; try { Sound.stopVoice(); } catch (e) {} Sound.sfx('menu_select', 0.2); return; }
    if (d.step + 1 < d.steps.length) { d.step++; d.shown = 0; d.t = 0; d.animT = 0; Sound.sfx('menu_select', 0.26); if (this._daveStepVoice) this._daveStepVoice(); }
    else this._daveFinish();
  };
  App.prototype._daveFinish = function () {
    const d = this.dave;
    try { Sound.stopVoice(); } catch (e) {}
    try { localStorage.setItem(ENTRY_KEY, '1'); } catch (e) {}
    const cb = d && d.onDone, from = d && d.from;
    this.dave = null;
    if (typeof cb === 'function') { cb(); return; }
    if (from === 'lab') { this._openLab(); return; }
    this._openLobby();
  };
  App.prototype._daveSkip = function () { this._daveFinish(); };
  App.prototype._updateDave = function (dt) {
    const d = this.dave;
    if (!d) return;
    d.t += dt; d.animT += dt;
    const st = d.steps[d.step];
    if (d.shown < st.text.length) {
      d.shown = Math.min(st.text.length, d.shown + dt * 36);
      d.talk = true;
    } else d.talk = false;
  };
  /* Fallback vector Dave (only used if the official reanim images failed to load). */
  App.prototype._drawDaveFigure = function (ctx, cx, feetY, s, opt) {
    if (window.DaveArt && window.DaveArt.ready) {
      opt = opt || {};
      window.DaveArt.draw(ctx, cx, feetY, s * 0.62, opt.talk ? 'mediumtalk' : 'idle', this.time, {});
      return;
    }
    ctx.save(); ctx.translate(cx, feetY); ctx.scale(s, s);
    ctx.fillStyle = '#f4f1e6'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 6;
    rf(ctx, -84, -290, 168, 150, 34, '#f4f1e6', '#3b2a18', 6);
    ctx.beginPath(); ctx.arc(0, -330, 62, 0, 6.2832); ctx.fillStyle = '#f0c193'; ctx.fill(); ctx.stroke();
    rf(ctx, -60, -392, 120, 48, 18, '#c96a3a', '#5a2c12', 5);
    ctx.restore();
  };
  /* Step illustration panels (x 64..700, y 112..H-214) */
  App.prototype._drawDaveArtPanel = function (ctx, art, t) {
    const px = 64, py = 108, pw = 636, ph = H - 214 - 108;
    rf(ctx, px + 5, py + 7, pw, ph, 26, 'rgba(0,0,0,0.32)', null, 0);
    rf(ctx, px, py, pw, ph, 26, 'rgba(255,251,238,0.9)', 'rgba(110,70,25,0.6)', 4);
    ctx.save();
    rr(ctx, px + 8, py + 8, pw - 16, ph - 16, 20); ctx.clip();
    const cx = px + pw / 2, cy = py + ph / 2;
    if (art === 'title') {
      const logo = HubArt.imgs.logo;
      if (logo) {
        const lw = 440, lh = lw * logo.height / logo.width;
        ctx.drawImage(logo, cx - lw / 2, py + 22, lw, lh);
      } else {
        strokeText(ctx, 'PLANTS vs. ZOMBIES', cx, py + 70, '900 46px "Arial Black", sans-serif', '#6ec83a', '#22330f', 10);
      }
      strokeText(ctx, '疯狂戴夫的「六部曲大厅」', cx, py + 140, '900 30px "Microsoft YaHei", sans-serif', '#7a3a10', null, 0);
      // nest with eggs + sneaky pig
      ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(cx - 70, py + ph - 118, 140 - i * 6, 34, 0, 0.12 + i * 0.2, 0.72 + i * 0.2); ctx.stroke(); }
      for (const e of [[cx - 140, py + ph - 138, -0.22], [cx - 86, py + ph - 152, 0.08], [cx - 30, py + ph - 136, 0.26]]) {
        ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(e[2]);
        ctx.beginPath(); ctx.ellipse(0, 0, 30, 38, 0, 0, 6.2832);
        ctx.fillStyle = '#fff6e0'; ctx.fill(); ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
      }
      this._hubDrawSpriteFit(ctx, 'classic', 'PIGLETTE_SMALL_01', cx + 170, py + ph - 142, 132);
      rf(ctx, cx + 96, py + 178, 178, 52, 16, '#fffdf2', '#7a4a1e', 4);
      strokeText(ctx, '坏蛋！偷蛋！', cx + 185, py + 205, '900 22px "Microsoft YaHei", sans-serif', '#7a3a10', null, 0);
      strokeText(ctx, '六部原版 · 一个大厅 · 全部英文原版素材', cx, py + ph - 34, 'bold 18px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
    } else if (art === 'sling') {
      const bx = px + 170, by = py + ph - 120;
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#5a3416'; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 100); ctx.lineTo(bx - 40, by - 160); ctx.moveTo(bx, by - 100); ctx.lineTo(bx + 40, by - 160); ctx.stroke();
      ctx.strokeStyle = '#8a5426'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 100); ctx.lineTo(bx - 40, by - 160); ctx.moveTo(bx, by - 100); ctx.lineTo(bx + 40, by - 160); ctx.stroke();
      ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx - 40, by - 160); ctx.lineTo(bx - 78, by - 74); ctx.moveTo(bx + 40, by - 160); ctx.lineTo(bx - 78, by - 74); ctx.stroke();
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', bx - 78, by - 74, 92);
      ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx, by - 112); ctx.lineTo(bx - 78, by - 44); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 78, by - 44); ctx.lineTo(bx - 66, by - 74); ctx.moveTo(bx - 78, by - 44); ctx.lineTo(bx - 48, by - 52); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.setLineDash([12, 13]); ctx.beginPath(); ctx.moveTo(bx + 42, by - 164); ctx.quadraticCurveTo(bx + 180, by - 236, px + pw - 150, by - 116); ctx.stroke(); ctx.setLineDash([]);
      this._hubDrawSpriteFit(ctx, 'classic', 'PIGLETTE_SMALL_01', px + pw - 140, by - 96, 92);
      strokeText(ctx, '按住小鸟往后拉 → 松手发射', px + pw / 2, py + ph - 30, '900 22px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
      ctx.restore();
    } else if (art === 'birds') {
      // 8 birds from different official games
      const list = [
        ['classic', 'BIRD_RED', '经典红鸟'], ['space', 'BIRD_SPACE_RED_FLY_1', '太空红鸟'],
        ['seasons', 'BIRD_RED', '四季红鸟'], ['rio', 'R2_RedBird', 'Rio 红鸟'],
        ['sw', 'RedBird_3', '星战卢克鸟'], ['sw2', 'BirdYoda', '星战II 尤达'],
        ['rio', 'R2_YellowBird', 'Rio 黄鸟'], ['sw2', 'PigDarthMaul', '星战II 摩尔猪']
      ];
      for (let i = 0; i < list.length; i++) {
        const col = i % 4, row = (i / 4) | 0;
        const x = px + 88 + col * 154, y = py + 112 + row * 150;
        rf(ctx, x - 64, y - 56, 128, 118, 16, 'rgba(60,36,14,0.72)', 'rgba(255,225,170,0.5)', 3);
        const [mode, nm] = list[i];
        if (mode === 'rio' || mode === 'sw' || mode === 'sw2') {
          const sp = this._verDefSprite ? this._verDefSprite(mode, nm) : null;
          this._hubDrawSpriteFit(ctx, mode, sp, x, y - 8, 82);
        } else {
          this._hubDrawSpriteFit(ctx, mode, nm, x, y - 8, 82);
        }
        strokeText(ctx, list[i][2], x, y + 46, 'bold 13px "Microsoft YaHei", sans-serif', '#fff3d8', 'rgba(30,16,6,0.85)', 4);
      }
      strokeText(ctx, '飞行中点击 / 空格 = 释放必杀技！', px + pw / 2, py + ph - 26, '900 20px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
    } else if (art === 'worlds') {
      const cards = [
        ['classic', 'CLASSIC', '经典 4.0.0', 'BIRD_RED'], ['space', 'SPACE', '太空 1.4.1', 'BIRD_SPACE_RED_FLY_1'],
        ['seasons', 'SEASONS', '四季 4.1.0', 'BIRD_RED'], ['rio', 'RIO', 'Rio 2.2.0', 'R2_RedBird'],
        ['sw', 'STAR WARS', '星球大战', 'RedBird_3'], ['sw2', 'STAR WARS II', '原力双面', 'BirdYoda']
      ];
      for (let i = 0; i < cards.length; i++) {
        const col = i % 3, row = (i / 3) | 0;
        const cw = 190, ch = 148, gx = 20, x = px + (pw - (3 * cw + 2 * gx)) / 2 + col * (cw + gx), y = py + 20 + row * 160;
        const mode = cards[i][0], theme = this._hubCardTheme(mode);
        this._miniDraw(ctx, mode, theme, x, y, cw, ch, 14);
        rf(ctx, x, y, cw, ch, 14, null, 'rgba(255,220,150,0.65)', 3);
        let sp = cards[i][3];
        if (mode === 'rio' || mode === 'sw' || mode === 'sw2') sp = this._verDefSprite ? this._verDefSprite(mode, sp) : sp;
        this._hubDrawSpriteFit(ctx, mode, sp, x + cw - 44, y + ch - 44, 78);
        strokeText(ctx, cards[i][1], x + cw / 2, y + ch - 34, '900 19px "Arial Black", Impact, sans-serif', '#fff6dc', 'rgba(20,10,4,0.92)', 6);
        strokeText(ctx, cards[i][2], x + cw / 2, y + ch - 14, 'bold 11px "Microsoft YaHei", sans-serif', '#ffe27a', 'rgba(20,10,4,0.9)', 4);
      }
    } else if (art === 'stars') {
      for (let i = 0; i < 3; i++) starShape(ctx, cx - 150 + i * 150, py + 100, 46, i === 2 ? '#ffd928' : '#ffe680', '#a86a00');
      this._hubDrawSpriteFit(ctx, 'classic', 'GOLDEN_EGG_1', cx, py + 212, 120);
      strokeText(ctx, '通关得星星 ★ + 鸟蛋 → 孵化实验室', cx, py + ph - 34, '900 22px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
    } else if (art === 'hybrid') {
      rf(ctx, cx - 270, py + 26, 178, 150, 18, 'rgba(60,36,14,0.7)', 'rgba(255,225,170,0.5)', 3);
      rf(ctx, cx - 270, py + 192, 178, 150, 18, 'rgba(60,36,14,0.7)', 'rgba(255,225,170,0.5)', 3);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_RED', cx - 181, py + 100, 104);
      this._hubDrawSpriteFit(ctx, 'classic', 'BIRD_YELLOW', cx - 181, py + 266, 104);
      strokeText(ctx, '+', cx - 70, py + 126, '900 42px "Arial Black", sans-serif', '#7a3a10', null, 0);
      strokeText(ctx, '→', cx - 8, py + 190, '900 46px "Arial Black", sans-serif', '#7a3a10', null, 0);
      try {
        const nm = this._ensureHybridSprite({ id: 'dave_preview_v7', pa: 'RedBird', pb: 'YellowBird', weapon: 'laser' });
        const spr = Bank.globalSprites[nm];
        if (spr) ctx.drawImage(spr.canvas, cx + 34, py + 86, 196, 196);
      } catch (e) {}
      const wps = ['hammer', 'bomb', 'laser', 'boomerang', 'shield'];
      for (let i = 0; i < wps.length; i++) {
        if (this._drawLabWeapon) this._drawLabWeapon(ctx, wps[i], cx + 86 + (i % 3) * 54, py + 270 + ((i / 3) | 0) * 54, 0.5);
      }
      strokeText(ctx, '拆零件 · 重组装 · 装配武器', cx, py + ph - 26, 'bold 19px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
    } else {
      // 'go' — worlds preview + invite
      strokeText(ctx, '六个世界 · 一个大厅', cx, py + 78, '900 34px "Microsoft YaHei", "Arial Black", sans-serif', '#7a3a10', null, 0);
      const names = [['CLASSIC', '#ffd84a'], ['SPACE', '#8fd0ff'], ['SEASONS', '#b8ffd8'], ['RIO', '#ffd27a'], ['STAR WARS', '#ffe066'], ['STAR WARS II', '#ffb0a0']];
      for (let i = 0; i < 6; i++) {
        const col = i % 3, row = (i / 3) | 0;
        const x = cx - 246 + col * 168, y = py + 146 + row * 86;
        rf(ctx, x, y, 156, 64, 14, names[i][1], 'rgba(40,20,8,0.85)', 4);
        strokeText(ctx, names[i][0], x + 78, y + 32, '900 18px "Arial Black", sans-serif', '#3a1c08', null, 0);
      }
      strokeText(ctx, '▶  进 入 大 厅', cx, py + ph - 62, '900 36px "Microsoft YaHei", sans-serif', '#c0401a', null, 0);
      strokeText(ctx, '联动剧情 · 图鉴 · 孵化实验室 · 原版画廊 都在里面', cx, py + ph - 20, 'bold 16px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
    }
    ctx.restore();
    rf(ctx, px, py, pw, ph, 26, null, 'rgba(90,52,16,0.75)', 5);
  };
  App.prototype._drawDave = function (ctx) {
    const d = this.dave;
    if (!d) return;
    const t = this.time;
    const st = d.steps[d.step];
    this._drawYardBG(ctx, t);
    // warm overlay
    const warm = ctx.createLinearGradient(0, 0, 0, H);
    warm.addColorStop(0, 'rgba(255,220,150,0.10)'); warm.addColorStop(1, 'rgba(20,40,10,0.22)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
    // top-left PvZ logo + title
    const logo = HubArt.imgs.logo;
    if (logo) { const lw = 170, lh = lw * logo.height / logo.width; ctx.drawImage(logo, 26, 22, lw, lh); }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '900 25px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(40,18,6,0.9)';
    ctx.strokeText('戴夫的教学时间', logo ? 210 : 34, 46);
    ctx.fillStyle = '#fff3c8'; ctx.fillText('戴夫的教学时间', logo ? 210 : 34, 46);
    ctx.restore();
    // art panel on the left
    this._drawDaveArtPanel(ctx, st.art, t);
    // Dave's van behind him on the right
    const car = HubArt.imgs.car;
    if (car) {
      const cw = 330, ch = cw * car.height / car.width;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(1088, 612, cw * 0.42, 18, 0, 0, 6.2832); ctx.fill();
      ctx.drawImage(car, 1090 - cw / 2, 608 - ch, cw, ch);
      ctx.restore();
    }
    // official Crazy Dave (reanim) on the right, in front of the van
    const dk = Math.min(1, d.t / 0.35), de = 1 - Math.pow(1 - dk, 3);
    const daveX = 900 + (1 - de) * 110, daveY = 640;
    const talkCycle = Math.floor(d.animT * 2.4) % 3;
    const animName = d.talk ? (talkCycle === 0 ? 'mediumtalk' : (talkCycle === 1 ? 'smalltalk' : 'blahblah')) : (st.anim || 'idle');
    ctx.save();
    ctx.globalAlpha = Math.min(1, dk + 0.1);
    if (window.DaveArt && window.DaveArt.ready) {
      window.DaveArt.shadow(ctx, daveX, daveY, 0.62, 0.28);
      window.DaveArt.draw(ctx, daveX, daveY, 0.62, animName, d.animT, {});
    } else {
      this._drawDaveFigure(ctx, daveX, daveY, 0.98, { talk: d.talk });
    }
    ctx.restore();
    // speech bubble tail near Dave
    // dialogue panel
    const px = 64, py = H - 196, pw = W - 128, ph = 166;
    const sk = Math.min(1, d.t / 0.28);
    ctx.save();
    ctx.globalAlpha = sk;
    ctx.translate(0, (1 - sk) * 26);
    rf(ctx, px + 5, py + 8, pw, ph, 24, 'rgba(0,0,0,0.4)', null, 0);
    rf(ctx, px, py, pw, ph, 24, 'rgba(44,26,10,0.94)', '#2a1404', 6);
    rf(ctx, px + 9, py + 9, pw - 18, ph - 18, 17, 'rgba(255,243,214,0.97)', 'rgba(110,70,25,0.55)', 3);
    rf(ctx, px + 30, py - 22, 232, 46, 16, '#6a3c14', '#2e1606', 4);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', px + 146, py + 2, '900 20px "Microsoft YaHei", "Arial Black", sans-serif', '#ffe27a', null, 0);
    const full = st.text;
    const shown = full.slice(0, Math.floor(d.shown));
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 21px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a2c0e';
    const lines = [];
    for (const para of shown.split('\n')) for (const ln of wrap(ctx, para || ' ', pw - 120)) lines.push(ln);
    lines.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, px + 46, py + 28 + i * 29));
    ctx.restore();
    const doneTyping = d.shown >= full.length;
    const blink2 = 0.55 + 0.45 * Math.sin(t * 6);
    ctx.save();
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.font = '900 17px "Microsoft YaHei", sans-serif';
    ctx.globalAlpha = sk * (doneTyping ? blink2 : 0.35);
    ctx.fillStyle = '#a0561a';
    const last = d.step === d.steps.length - 1;
    ctx.fillText(last ? '点击 / 空格：进入大厅 ▶' : '点击 / 空格：继续 ▶', px + pw - 34, py + ph - 26);
    ctx.globalAlpha = sk;
    for (let i = 0; i < d.steps.length; i++) {
      const dx = px + 46 + i * 20, dy = py + ph - 24;
      ctx.beginPath(); ctx.arc(dx, dy, 6, 0, 6.2832);
      ctx.fillStyle = i === d.step ? '#ffb020' : 'rgba(120,80,40,0.3)'; ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    // buttons: full-screen advance + skip pill
    this.buttons = [];
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => this._daveAdvance() });
    this._hubPill(ctx, W - 88, 36, 136, 40, '跳过教学 ▶', () => { Sound.sfx('menu_back', 0.3); this._daveSkip(); },
      { bg: 'rgba(44,26,10,0.84)', bgHover: 'rgba(90,55,22,0.96)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.68)', fontSize: 16 });
  };

  /* =====================================================================================
     LOBBY — the single clean hub page after Dave's introduction */
  App.prototype._openLobby = function () {
    this.galleryMode = false;
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    this.screen = 'lobby'; this.game = null; this.menuPanel = null; this.quitConfirm = false; this.storyFlow = false;
    this._lobbyEnterT = 0;
    if (window.DaveArt) window.DaveArt.load();
    HubArt.load();
    this._computeHubStats();
    try { Sound.playMusic('title_theme'); } catch (e) {}
    if (this._preloadVersions) this._preloadVersions();
    this._fadeIn();
  };
  App.prototype._hubPill = function (ctx, cx, cy, w, h, label, cb, opt) {
    opt = opt || {};
    const x = cx - w / 2, y = cy - h / 2;
    const hov = this._mx >= x && this._mx <= x + w && this._my >= y && this._my <= y + h;
    rf(ctx, x + 2, y + 3, w, h, 14, 'rgba(0,0,0,0.3)', null, 0);
    rf(ctx, x, y, w, h, 14, hov ? opt.bgHover : opt.bg, opt.border || 'rgba(255,225,160,0.7)', 3);
    strokeText(ctx, label, cx, cy + 1, '900 ' + (opt.fontSize || 18) + 'px "Microsoft YaHei", Arial, sans-serif', opt.fg || '#fff3d6', null, 0);
    if (cb) this.buttons.push({ x: x, y: y, w: w, h: h, cb: cb });
  };
  App.prototype._lobbyGameList = function () {
    return [
      { id: 'classic', big: 'CLASSIC', sub: '经典原版 4.0.0', tag: '01', logo: 'MENU_LOGO', bird: 'BIRD_RED', c1: '#ffe066', c2: '#e8841a', open: () => this._openClassicEpisodes() },
      { id: 'space', big: 'SPACE', sub: '太空版 1.4.1', tag: '02', logo: 'MAIN_MENU_LOGO', bird: 'BIRD_SPACE_RED_FLY_1', c1: '#8fd8ff', c2: '#2b6fe0', open: () => this._openEpisodes(null) },
      { id: 'seasons', big: 'SEASONS', sub: '四季原版 4.1.0', tag: '03', logo: 'MENU_LOGO_H', bird: 'BIRD_RED', c1: '#b8ffd8', c2: '#1f9a74', open: () => this._openSeasonsEpisodes() },
      { id: 'rio', big: 'RIO', sub: '里约大冒险 2.2.0', tag: '04', logo: 'MAIN_LOGO', bird: null, c1: '#ffd27a', c2: '#e05a2a', open: () => this._openVerEpisodes('rio') },
      { id: 'sw', big: 'STAR WARS', sub: '星球大战 · 原版', tag: '05', logo: 'MAIN_MENU_LOGO', bird: null, c1: '#ffe066', c2: '#2a8ad8', open: () => this._openVerEpisodes('sw') },
      { id: 'sw2', big: 'STAR WARS II', sub: '星球大战 II · 原力双面', tag: '06', logo: null, bird: null, c1: '#ffb0a0', c2: '#c0302a', open: () => this._openVerEpisodes('sw2') }
    ];
  };
  App.prototype._drawLobby = function (ctx) {
    const t = this.time;
    if (!this._hubStats) this._computeHubStats();
    this._drawYardBG(ctx, t, { dim: 0.34 });
    // top bar
    const tb = ctx.createLinearGradient(0, 0, 0, 72);
    tb.addColorStop(0, 'rgba(30,17,8,0.95)'); tb.addColorStop(1, 'rgba(22,12,6,0.86)');
    ctx.fillStyle = tb; ctx.fillRect(0, 0, W, 70);
    ctx.fillStyle = 'rgba(255,214,120,0.45)'; ctx.fillRect(0, 68, W, 2);
    // title (Angry Birds themed lobby — no PvZ logo here)
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '900 25px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(24,12,4,0.9)';
    ctx.strokeText('疯狂戴夫的游戏大厅', 28, 26);
    ctx.fillStyle = '#fff1c2'; ctx.fillText('疯狂戴夫的游戏大厅', 28, 26);
    ctx.font = 'bold 12px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd47a';
    ctx.fillText('ANGRY BIRDS 6-IN-1 LOBBY  ·  官方原版合集', 30, 51);
    const st = this._hubStats;
    // total stars chip
    starShape(ctx, 866, 35, 15, '#ffd928', '#7a4a00');
    ctx.font = '900 23px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff3cf';
    ctx.textAlign = 'left'; ctx.fillText(String(st.total), 888, 37);
    const nw = ctx.measureText(String(st.total)).width;
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9b490';
    ctx.fillText('累计星星', 888 + nw + 10, 38);
    ctx.restore();
    this._hubPill(ctx, W - 196, 35, 122, 38, '戴夫教学', () => { Sound.sfx('menu_select', 0.3); this._openDave(); },
      { bg: 'rgba(44,110,60,0.9)', bgHover: '#3f8b52', fg: '#eaffe9', border: 'rgba(190,255,200,0.7)', fontSize: 17 });
    // ---------------- 6 game cards (3 x 2)
    const games = this._lobbyGameList();
    const x0 = 34, y0 = 84, cw = 312, ch = 235, gx = 16, gy = 13;
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      const col = i % 3, row = (i / 3) | 0;
      const x = x0 + col * (cw + gx), y = y0 + row * (ch + gy) + Math.sin(t * 1.25 + i * 0.7) * 2;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + ch;
      const prog = (st.cards[g.id] || { stars: 0, max: 1, done: 0, total: 0 });
      const theme = this._hubCardTheme(g.id);
      ctx.save();
      ctx.translate(x + cw / 2, y + ch / 2);
      const k = hov ? 1.035 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -ch / 2);
      rf(ctx, 5, 7, cw, ch, 18, 'rgba(0,0,0,0.45)', null, 0);
      rf(ctx, 0, 0, cw, ch, 18, '#241a2c', hov ? '#ffe85a' : 'rgba(240,192,96,0.85)', hov ? 5 : 4);
      // art window with official theme miniature + logo + cast bird
      const ax = 10, ay = 10, aw = cw - 22, ah = 118;
      this._miniDraw(ctx, g.id, theme, ax, ay, aw, ah, 10);
      // tag
      rf(ctx, ax + 6, ay + 6, 40, 24, 8, 'rgba(20,12,8,0.82)', 'rgba(255,220,150,0.7)', 2);
      strokeText(ctx, g.tag, ax + 26, ay + 18, '900 14px "Arial Black", sans-serif', '#ffe27a', null, 0);
      // logo
      const big = 'ANGRY BIRDS ' + g.big;
      this._hubDrawLogoOrText(ctx, g.id, g.logo, big, ax + aw / 2 - 14, ay + ah / 2 + 2, 210, 86, g.c1, g.c2);
      // cast bird on the right side of the art
      let sp = g.bird;
      if (g.id === 'rio') sp = this._verDefSprite ? this._verDefSprite('rio', 'R2_RedBird') : null;
      else if (g.id === 'sw') sp = this._verDefSprite ? this._verDefSprite('sw', 'RedBird_3') : null;
      else if (g.id === 'sw2') sp = this._verDefSprite ? this._verDefSprite('sw2', 'BirdYoda') : null;
      if (sp) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(ax + aw - 44, ay + ah - 16, 34, 8, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
        this._hubDrawSpriteFit(ctx, g.id, sp, ax + aw - 44, ay + ah - 42 + Math.sin(t * 2.1 + i) * 3, 84);
      }
      // text block
      strokeText(ctx, 'ANGRY BIRDS', cw / 2, ay + ah + 20, '900 13px "Arial Black", sans-serif', '#ffd47a', 'rgba(20,10,4,0.85)', 4);
      const fs = fitFont(ctx, g.big, cw - 30, 27);
      strokeText(ctx, g.big, cw / 2, ay + ah + 48, '900 ' + fs + 'px "Arial Black", Impact, "Microsoft YaHei", sans-serif', hov ? '#ffe85a' : '#fff6dc', 'rgba(16,8,4,0.92)', 6);
      strokeText(ctx, g.sub, cw / 2, ay + ah + 74, 'bold 14px "Microsoft YaHei", sans-serif', '#d8c49c', 'rgba(16,8,4,0.75)', 3);
      // progress
      const pbx = 22, pby = ch - 44, pbw = cw - 44;
      rf(ctx, pbx, pby, pbw, 11, 5.5, 'rgba(255,255,255,0.16)', null, 0);
      if (prog.max > 0 && prog.stars > 0) rf(ctx, pbx, pby, Math.max(8, pbw * Math.min(1, prog.stars / prog.max)), 11, 5.5, '#ffc22e', null, 0);
      starShape(ctx, pbx + 12, pby + 28, 9, '#ffd928', '#7a4a00');
      ctx.save();
      ctx.font = '900 14px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(prog.stars + '/' + prog.max, pbx + 26, pby + 29);
      ctx.textAlign = 'right'; ctx.fillStyle = '#d8c49c'; ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(prog.done + '/' + prog.total + ' 关 · 进入 ▶', cw - 22, pby + 29);
      ctx.restore();
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: ch, cb: () => { Sound.sfx('menu_select', 0.35); g.open(); } });
    }
    // ---------------- right mascot panel (Dave + hint bubble)
    const mx = 1018, my = 84, mw = 246, mh = 483;
    rf(ctx, mx + 5, my + 7, mw, mh, 20, 'rgba(0,0,0,0.45)', null, 0);
    rf(ctx, mx, my, mw, mh, 20, 'rgba(34,22,14,0.9)', 'rgba(240,192,96,0.8)', 4);
    ctx.save();
    rr(ctx, mx + 10, my + 10, mw - 20, mh - 20, 14); ctx.clip();
    // mini lawn inside panel
    const lg = ctx.createLinearGradient(0, my + mh - 150, 0, my + mh);
    lg.addColorStop(0, '#7fd257'); lg.addColorStop(1, '#3a8f30');
    ctx.fillStyle = lg; ctx.fillRect(mx + 10, my + mh - 150, mw - 20, 150);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 5; i++) ctx.fillRect(mx + 10 + i * 48, my + 10, 24, mh - 170);
    // hint bubble (clicking Dave swaps it for a PvZ-style Crazy Dave line)
    const bark = this._daveBarkActive ? this._daveBarkActive() : null;
    const hint = bark ? bark.text : HINTS[Math.floor(t / 4.6) % HINTS.length];
    rf(ctx, mx + 20, my + 24, mw - 40, 92, 22, '#fffdf0', '#3a2410', 4);
    ctx.save(); ctx.fillStyle = '#fffdf0';
    ctx.beginPath(); ctx.moveTo(mx + mw / 2 - 16, my + 114); ctx.lineTo(mx + mw / 2 + 18, my + 114); ctx.lineTo(mx + mw / 2 + 4, my + 138); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(mx + mw / 2 - 16, my + 114); ctx.lineTo(mx + mw / 2 + 4, my + 138); ctx.lineTo(mx + mw / 2 + 18, my + 114); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#4a2c0e'; ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const hl = wrap(ctx, hint, mw - 68);
    hl.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, mx + mw / 2, my + 64 + i * 20 - (Math.min(4, hl.length) - 1) * 9));
    ctx.restore();
    // Dave (official reanim) looping idle / crazy / talk
    const dt = t % 12;
    const idleAnim = dt < 5 ? 'idle' : (dt < 5.7 ? 'smalltalk' : (dt < 7.2 ? 'crazy' : (dt < 7.8 ? 'blink' : (dt < 9.4 ? 'mediumtalk' : 'blahblah'))));
    const barkAnim = (Math.floor(t * 7) % 3 === 0) ? 'mediumtalk' : (Math.floor(t * 7) % 3 === 1 ? 'smalltalk' : 'blahblah');
    const anim = bark ? barkAnim : idleAnim;
    if (window.DaveArt && window.DaveArt.ready) {
      window.DaveArt.shadow(ctx, mx + mw / 2, my + mh - 44, 0.38, 0.3);
      window.DaveArt.draw(ctx, mx + mw / 2, my + mh - 44, 0.38, anim, t, {});
    }
    ctx.restore();
    rf(ctx, mx + 26, my + mh - 42, mw - 52, 28, 10, 'rgba(20,12,6,0.78)', 'rgba(255,220,150,0.55)', 2);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', mx + mw / 2, my + mh - 28, '900 13px "Microsoft YaHei", "Arial Black", sans-serif', '#ffe27a', null, 0);
    // clickable Dave → PvZ-style bark (replay tutorial via the top-right 「戴夫教学」 pill)
    this.buttons.push({ x: mx + 10, y: my + 140, w: mw - 20, h: mh - 160, cb: () => { if (this._daveBarkNow) this._daveBarkNow(); } });
    // ---------------- bottom utility cards
    const uy = 584, uh = 112, ugx = 12, uw = (968 - 3 * ugx) / 4;
    for (let i = 0; i < LOBBY_UTILS.length; i++) {
      const u = LOBBY_UTILS[i];
      const x = x0 + i * (uw + ugx), y = uy;
      const hov = this._mx >= x && this._mx <= x + uw && this._my >= y && this._my <= y + uh;
      ctx.save();
      ctx.translate(x + uw / 2, y + uh / 2);
      const k = hov ? 1.035 : 1; ctx.scale(k, k); ctx.translate(-uw / 2, -uh / 2);
      rf(ctx, 4, 6, uw, uh, 18, 'rgba(0,0,0,0.42)', null, 0);
      const bg = ctx.createLinearGradient(0, 0, 0, uh);
      bg.addColorStop(0, hov ? 'rgba(64,44,28,0.96)' : 'rgba(42,28,18,0.94)'); bg.addColorStop(1, 'rgba(24,15,10,0.94)');
      rf(ctx, 0, 0, uw, uh, 18, bg, hov ? u.c1 : 'rgba(240,192,96,0.72)', hov ? 4 : 3);
      // icon circle
      const icx = 50, icy = uh / 2;
      rf(ctx, icx - 30, icy - 30, 60, 60, 30, u.c2, u.c1, 3);
      ctx.save();
      ctx.translate(icx, icy); ctx.fillStyle = u.c1; ctx.strokeStyle = u.c1; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (u.sym === 'comic') {
        ctx.beginPath(); for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? 11 : 20; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
      } else if (u.sym === 'book') {
        rf(ctx, -18, -16, 36, 32, 5, null, u.c1, 4); ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 16); ctx.stroke();
      } else if (u.sym === 'egg') {
        ctx.beginPath(); ctx.ellipse(0, 2, 14, 18, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = u.c2; ctx.beginPath(); ctx.arc(-5, -2, 3, 0, 6.2832); ctx.arc(5, 4, 3, 0, 6.2832); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(-12, -15); ctx.lineTo(16, 0); ctx.lineTo(-12, 15); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.font = '900 24px "Microsoft YaHei", "Arial Black", sans-serif';
      const tw2 = ctx.measureText(u.title).width;
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(14,8,4,0.9)'; ctx.strokeText(u.title, 94, 38);
      ctx.fillStyle = hov ? '#ffe85a' : '#fff3cf'; ctx.fillText(u.title, 94, 38);
      ctx.font = 'bold 12px "Microsoft YaHei", Arial, sans-serif'; ctx.fillStyle = '#d8c49c';
      ctx.fillText(u.sub, 94, 70);
      ctx.font = 'bold 11px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = u.c1;
      ctx.fillText(u.en, 94, 90);
      ctx.textAlign = 'right'; ctx.font = '900 22px Arial, sans-serif'; ctx.fillStyle = u.c1;
      ctx.fillText('▶', uw - 18, uh / 2);
      ctx.restore();
      ctx.restore();
      const that = this;
      const cb = () => {
        Sound.sfx('menu_select', 0.32);
        if (u.id === 'story') that._openStory(that._lastStoryPage || 0);
        else if (u.id === 'codex') that._openCodex('birds');
        else if (u.id === 'lab') that._openLab();
        else if (u.id === 'gallery') that._openGallery();
      };
      this.buttons.push({ x: x, y: y, w: uw, h: uh, cb: cb });
    }
  };
})();
