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

  function App() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.screen = 'menu';
    this.chapterId = null;
    this.game = null;
    this.buttons = [];
    this.scroll = 0;
    this.maxScroll = 0;
    this.epSel = 0; this.epPos = 0;   // episode carousel selection (target / animated)
    this.lvPage = 0;                  // level select page (10 levels per page)
    this.menuPanel = null;            // main menu overlay ('options' | 'help' | null)
    this.save = this._loadSave();
    this.bgCache = {};
    this.time = 0;
    this.comic = null;
    this._mx = -1; this._my = -1;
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
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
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
      if (this.screen === 'game' && this.game) {
        const [x, y] = this._pos(ev);
        this.game.wheel(ev.deltaY, x, y);
      } else { this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll + ev.deltaY * 0.7)); }
      ev.preventDefault();
    }, { passive: false });
    c.addEventListener('contextmenu', (ev) => ev.preventDefault());
    window.addEventListener('keydown', (ev) => {
      if (this.screen === 'comic') {
        if (ev.key === ' ' || ev.key === 'Enter') this._comicNext();
        else if (ev.key === 'Escape') this._comicFinish();
        ev.preventDefault();
        return;
      }
      if (this.screen === 'game' && this.game) { this.game.handleKey(ev.key); ev.preventDefault(); }
      else if (ev.key === 'Escape' || ev.key === 'Backspace') {
        if (this.menuPanel) this.menuPanel = null;
        else if (this.screen === 'levels') this._openEpisodes(this.chapterId);
        else if (this.screen === 'episodes') { this.screen = 'menu'; Sound.playMusic('AB_space_theme'); }
      } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        const dir = ev.key === 'ArrowLeft' ? -1 : 1;
        if (this.screen === 'episodes') this._epMove(dir);
        else if (this.screen === 'levels') this._lvMove(dir);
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
    if (this.screen === 'comic') { this._comicNext(); return; }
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
  App.prototype.playComic = function (entry, onDone) {
    const data = D.comics[entry.id];
    if (!data || !data.frames || !data.frames.length) { if (onDone) onDone(); return; }
    this.screen = 'comic';
    this.game = null;
    this.comic = { entry, data, idx: 0, t: 0, onDone };
    Sound.sfx(data.frames[0].sound || '', 0.5);
  };
  App.prototype._comicNext = function () {
    if (!this.comic) return;
    const c = this.comic;
    c.idx++;
    c.t = 0;
    if (c.idx >= c.data.frames.length) { this._comicFinish(); return; }
    Sound.sfx(c.data.frames[c.idx].sound || '', 0.5);
  };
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
    this.backToLevels();
  };

  App.prototype.startLevel = function (key) {
    this.screen = 'game';
    this.game = new window.Game(this, key);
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
    this.screen = 'menu'; this.game = null; this.menuPanel = null;
    Sound.playMusic('AB_space_theme');
  };
  App.prototype._openEpisodes = function (focusId) {
    this.screen = 'episodes';
    this.chapterId = focusId || null;
    this.scroll = 0;
    let idx = D.chapters.findIndex(c => c.id === focusId);
    if (idx < 0) idx = 0;
    this.epSel = idx; this.epPos = idx;
    Sound.playMusic('AB_space_theme');
  };
  App.prototype._openLevels = function (chapterId) {
    this.screen = 'levels';
    this.chapterId = chapterId;
    this.scroll = 0;
    this.lvPage = 0;
  };
  App.prototype._epMove = function (dir) {
    const n = D.chapters.length;
    this.epSel = (this.epSel + dir + n) % n;
  };
  App.prototype._lvMove = function (dir) {
    const ch = D.chapters.find(c => c.id === this.chapterId) || D.chapters[0];
    const pages = Math.max(1, Math.ceil((ch.levels || []).length / 10));
    this.lvPage = (this.lvPage + dir + pages) % pages;
  };
  App.prototype._chapterTheme = function (ch) {
    if (!ch) return 'theme1';
    if (ch.id === 'dangerZone') return 'theme3';
    if (ch.id === 'eggLevels' || ch.id === 'bonus') return 'theme1';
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
    if (this.screen === 'comic' && this.comic) {
      const c = this.comic;
      c.t += dt;
      const fr = c.data.frames[c.idx];
      if (fr && c.t >= fr.timer) this._comicNext();
      return;
    }
    if (this.screen === 'game' && this.game) this.game.update(dt);
    if (this.screen === 'episodes') {
      this.epPos += (this.epSel - this.epPos) * Math.min(1, dt * 10);
      if (Math.abs(this.epSel - this.epPos) < 0.002) this.epPos = this.epSel;
    }
  };

  /* ----------------------------------------------------------------- draw */
  App.prototype.draw = function () {
    const ctx = this.ctx;
    this.buttons = [];
    if (this.screen === 'game' && this.game) {
      this.game.draw(ctx);
      return;
    }
    if (this.screen === 'comic') { this._drawComic(ctx); return; }
    if (this.screen === 'menu') this._drawMenu(ctx);
    else if (this.screen === 'episodes') this._drawEpisodes(ctx);
    else this._drawLevels(ctx);
  };

  App.prototype._drawComic = function (ctx) {
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, W, H);
    if (!this.comic) return;
    const c = this.comic;
    const fr = c.data.frames[c.idx];
    if (fr) {
      const r = Bank.getSprite(fr.sprite);
      if (r) {
        const sc = Math.min(900 / r.w, 540 / r.h, 3.2);
        const dw = r.w * sc, dh = r.h * sc;
        const x = (W - dw) / 2, y = (H - dh) / 2 - 16;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - 10, y - 10, dw + 20, dh + 20);
        ctx.drawImage(r.canvas, x, y, dw, dh);
      }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText('点击 / 空格 继续    ESC 跳过', W / 2, H - 34);
    // progress dots
    const n = c.data.frames.length;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i === c.idx ? '#ffe680' : 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(W / 2 + (i - (n - 1) / 2) * 22, H - 62, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.textAlign = 'left';
  };

  App.prototype._iconButton = function (ctx, x, y, r, sprite, cb) {
    ctx.fillStyle = 'rgba(20,40,70,0.85)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (sprite && Bank.has(sprite)) Bank.draw(ctx, sprite, x, y, 0, (r * 1.2) / 46);
    this.buttons.push({ x: x - r, y: y - r, w: r * 2, h: r * 2, cb: cb });
  };

  /* Official main menu: logo top-center, asteroid PLAY button in the middle, round green corner buttons. */
  App.prototype._drawMenu = function (ctx) {
    const ws = H / 768;
    ctx.drawImage(this._bg('theme1'), 0, 0);
    if (Bank.has('MAIN_MENU_LOGO')) Bank.draw(ctx, 'MAIN_MENU_LOGO', W / 2, 74, 0, 0.78);
    else {
      ctx.fillStyle = '#ffe680'; ctx.font = 'bold 64px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('ANGRY BIRDS SPACE', W / 2, 90);
    }
    // big play button (asteroid + green triangle + hand cursor, official BUTTON_PLAY)
    const px = W / 2, py = H * 0.545;
    const pr = { x: px - 78, y: py - 78, w: 156, h: 156 };
    const hovP = this._hover(pr.x, pr.y, pr.w, pr.h);
    if (Bank.has('BUTTON_PLAY')) Bank.draw(ctx, 'BUTTON_PLAY', px, py, 0, 0.78 * (1 + 0.05 * hovP));
    else if (Bank.has('BUTTON_SPACE_PLAY')) Bank.draw(ctx, 'BUTTON_SPACE_PLAY', px, py, 0, 0.56 * (1 + 0.05 * hovP));
    else { ctx.fillStyle = '#4c9a2a'; ctx.beginPath(); ctx.ellipse(px, py, 110, 70, 0, 0, Math.PI * 2); ctx.fill(); }
    this.buttons.push({ x: pr.x, y: pr.y, w: pr.w, h: pr.h, cb: () => { Sound.sfx('launch', 0.3); this._openEpisodes(null); } });
    // round green buttons: sound (bottom-left), options + help (bottom-right)
    const bs = ws * 0.66, sp = 99 * bs * 1.05;
    const drawRound = (name, cx, cy, cb, sc) => {
      const s = sc || bs;
      const r = Bank.getSprite(name);
      const hw = (r ? r.w : 99) * s / 2, hh = (r ? r.h : 103) * s / 2;
      const hov = this._hover(cx - hw, cy - hh, hw * 2, hh * 2);
      if (r) Bank.draw(ctx, name, cx, cy, 0, s * (1 + 0.07 * hov));
      this.buttons.push({ x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2, cb });
    };
    drawRound(Sound.enabled ? 'BTN_SFX' : 'BTN_SFX_OFF', 44, H - 44, () => { Sound.toggle(); });
    drawRound('BTN_OPTIONS', W - 44 - sp, H - 44, () => { this.menuPanel = this.menuPanel === 'options' ? null : 'options'; });
    drawRound('BTN_HELP_SMALL', W - 44, H - 44, () => { this.menuPanel = this.menuPanel === 'help' ? null : 'help'; }, bs * 1.2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fillText('★ ' + this.totalStars() + ' / ' + (this._totalLevels() * 3), W / 2, H - 38);
    ctx.textAlign = 'left';
    if (this.menuPanel) this._drawMenuPanel(ctx);
  };

  App.prototype._drawMenuPanel = function (ctx) {
    const options = this.menuPanel === 'options';
    const pw = 560, ph = options ? 330 : 430;
    const x = (W - pw) / 2, y = (H - ph) / 2;
    ctx.fillStyle = 'rgba(10,22,44,0.94)';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    window.roundRect(ctx, x, y, pw, ph, 18); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe680'; ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillText(options ? '设置' : '操作说明', W / 2, y + 44);
    // click-outside catcher (pushed before the panel rows, hit-tested in reverse draw order)
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => { this.menuPanel = null; } });
    if (options) {
      const rows = [
        [Sound.enabled ? '音效：开' : '音效：关', () => { Sound.toggle(); }],
        ['返回章节选择', () => { this.menuPanel = null; this._openEpisodes(null); }]
      ];
      rows.forEach(([lab, cb], i) => {
        const bw = 320, bh = 56, bx = W / 2 - bw / 2, by = y + 96 + i * 78;
        const hov = this._hover(bx, by, bw, bh);
        ctx.fillStyle = hov ? '#3a6fb0' : '#27497c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        window.roundRect(ctx, bx, by, bw, bh, 14); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
        ctx.fillText(lab, W / 2, by + bh / 2);
        this.buttons.push({ x: bx, y: by, w: bw, h: bh, cb });
      });
    } else {
      const lines = [
        '左键拖拽弹弓上的小鸟发射',
        '飞行中点击 / 空格 释放小鸟技能',
        '右键或中键拖动画面 · WASD 移动视角',
        '滚轮以鼠标位置缩放 · C 复位视角',
        'R 重新开始 · ESC 暂停 / 继续'
      ];
      ctx.font = 'bold 21px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#ffffff';
      lines.forEach((s, i) => ctx.fillText(s, W / 2, y + 110 + i * 48));
      ctx.font = '16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText('点击任意位置关闭', W / 2, y + ph - 34);
    }
    ctx.textAlign = 'left';
  };

  App.prototype._totalLevels = function () {
    let n = 0; for (const c of D.chapters) n += c.levels.length; return n;
  };

  /* Official episode selection: horizontal planet carousel with wooden/ice/metal title signs and SCORE box. */
  App.prototype._drawEpisodes = function (ctx) {
    const ws = H / 768;
    ctx.drawImage(this._bg('theme1'), 0, 0);
    const cx = W / 2, py = H * 0.5;
    const spacing = 440;
    const n = D.chapters.length;
    const order = [];
    for (let i = 0; i < n; i++) order.push(i);
    order.sort((a, b) => Math.abs(b - this.epPos) - Math.abs(a - this.epPos));
    for (const i of order) {
      const ch = D.chapters[i];
      const dx = (i - this.epPos) * spacing;
      if (Math.abs(dx) > W * 0.74) continue;
      const k = Math.max(0.62, 1 - Math.abs(dx) / spacing * 0.22);
      const vis = EPISODE_VIS[ch.id] || { planet: 'PLANET_CIRCLE_ROCK_1', scale: 0.68, titles: [] };
      const px = cx + dx;
      // title sign(s) above the planet
      const signY = py - 150 * k - 34;
      if (vis.titles.length === 1) Bank.draw(ctx, vis.titles[0], px, signY, 0, 0.8 * k);
      else if (vis.titles.length >= 2) {
        Bank.draw(ctx, vis.titles[0], px, signY - 27 * k, 0, 0.74 * k);
        Bank.draw(ctx, vis.titles[1], px, signY + 29 * k, 0, 0.74 * k);
      }
      // planet
      if (Bank.has(vis.planet)) Bank.draw(ctx, vis.planet, px, py, 0, vis.scale * k * 1.02);
      else { ctx.fillStyle = '#5a6478'; ctx.beginPath(); ctx.arc(px, py, 160 * k, 0, Math.PI * 2); ctx.fill(); }
      const isCenter = Math.abs(dx) < 20;
      if (isCenter) {
        // official SCORE box: total score + collected stars of this chapter
        const by = py + 34;
        if (Bank.has('SCORE_BOX_NORMAL')) Bank.draw(ctx, 'SCORE_BOX_NORMAL', px, by, 0, 0.84);
        let sum = 0, stars = 0;
        for (const key of ch.levels) { const r = this.save[key] || {}; sum += (r.score || 0); stars += (r.stars || 0); }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = 'bold 12px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fillText('SCORE', px - 54, by - 13);
        ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(sum), px - 54, by + 13);
        if (Bank.has('SCORE_BOX_STAR')) Bank.draw(ctx, 'SCORE_BOX_STAR', px + 30, by - 13, 0, 1.1);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.fillText(stars + '/' + (ch.levels.length * 3), px + 56, by + 13);
        ctx.textAlign = 'left';
      }
      const rad = 176 * k;
      this.buttons.push({
        x: px - rad, y: py - rad, w: rad * 2, h: rad * 2,
        cb: () => { if (isCenter) { Sound.sfx('launch', 0.25); this._openLevels(ch.id); } else this.epSel = i; }
      });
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
    drawNav('BTN_BACK', 44, navY, () => { this.screen = 'menu'; this.menuPanel = null; Sound.playMusic('AB_space_theme'); });
    drawNav('BTN_ARROW_LEFT', W / 2 - 78, navY, () => this._epMove(-1));
    drawNav('BTN_ARROW_RIGHT', W / 2 + 78, navY, () => this._epMove(1));
    for (let i = 0; i < n; i++) {
      const dot = Math.abs(i - this.epSel) < 0.5 ? 'ICON_DOT_1' : 'ICON_DOT_2';
      if (Bank.has(dot)) Bank.draw(ctx, dot, W / 2 + (i - (n - 1) / 2) * 22, navY, 0, 1.3);
    }
  };

  /* Official level select: asteroid/planet level nodes (BUTTON_LEVEL_THEME_N) with star bars, 10 per page. */
  App.prototype._drawLevels = function (ctx) {
    const ws = H / 768;
    const ch = D.chapters.find(c => c.id === this.chapterId) || D.chapters[0];
    ctx.drawImage(this._bg(this._chapterTheme(ch)), 0, 0);
    const levels = ch.levels || [];
    const pages = Math.max(1, Math.ceil(levels.length / 10));
    this.lvPage = Math.max(0, Math.min(pages - 1, this.lvPage || 0));
    const nodeSpr = LEVEL_NODE_SPRITES[ch.id] || 'BUTTON_LEVEL_THEME_1';
    const isDanger = nodeSpr === 'BUTTON_LEVEL_DANGER_1';
    const nodeScale = isDanger ? 0.48 : 0.86;
    const start = this.lvPage * 10;
    for (let k = 0; k < 10; k++) {
      const idx = start + k;
      if (idx >= levels.length) break;
      const key = levels[idx];
      const [x, y] = LEVEL_SLOTS[k];
      const rec = this.save[key] || { stars: 0, score: 0 };
      const hov = this._hover(x - 46, y - 46, 92, 92);
      if (Bank.has(nodeSpr)) Bank.draw(ctx, nodeSpr, x, y, 0, nodeScale * (1 + 0.08 * hov));
      else { ctx.fillStyle = '#c97a2b'; ctx.beginPath(); ctx.arc(x, y, 42, 0, Math.PI * 2); ctx.fill(); }
      // level number
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 ${isDanger ? 22 : 24}px "Arial Black", "Microsoft YaHei", sans-serif`;
      ctx.lineJoin = 'round'; ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(40,20,10,0.9)';
      ctx.strokeText(String(idx + 1), x, y - 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(idx + 1), x, y - 2);
      // official star bar below the planet (BUTTON_LEVEL_STAR_0..3)
      const bar = 'BUTTON_LEVEL_STAR_' + Math.max(0, Math.min(3, rec.stars || 0));
      if (Bank.has(bar)) Bank.draw(ctx, bar, x, y + 54, 0, 0.82);
      ctx.textAlign = 'left';
      this.buttons.push({ x: x - 46, y: y - 46, w: 92, h: 104, cb: () => this.startLevel(key) });
    }
    // story comic TV button (official BUTTON_LEVEL_COMICS) at the left
    const comicEntry = (ch.entries || []).find(e => e.type === 'comic');
    if (comicEntry && Bank.has('BUTTON_LEVEL_COMICS')) {
      const tx = 206, ty = 252;
      const hov = this._hover(tx - 60, ty - 66, 120, 132);
      Bank.draw(ctx, 'BUTTON_LEVEL_COMICS', tx, ty, 0, 0.92 * (1 + 0.06 * hov));
      this.buttons.push({ x: tx - 60, y: ty - 66, w: 120, h: 132, cb: () => this.playComic(comicEntry, () => this._openLevels(ch.id)) });
    }
    // eggsteroid shortcut (bottom right, like the official level select decoration)
    if (Bank.has('BLOCK_MENU_STAR_LEVEL_BUTTON') && ch.id !== 'eggLevels') {
      const ex = 1050, ey = 548;
      const hov = this._hover(ex - 42, ey - 62, 84, 110);
      Bank.draw(ctx, 'BLOCK_MENU_STAR_LEVEL_BUTTON', ex, ey, 0, 1.12 * (1 + 0.06 * hov));
      this.buttons.push({ x: ex - 42, y: ey - 62, w: 84, h: 110, cb: () => this._openLevels('eggLevels') });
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

  /* ----------------------------------------------------------------- boot */
  function boot() {
    const pct = document.getElementById('loadpct');
    Bank.load((p) => { if (pct) pct.textContent = Math.round(p * 100) + '%'; }).then(() => {
      const loading = document.getElementById('loading');
      if (loading) loading.style.display = 'none';
      const app = new App();
      app._trackMouse();
      window.app = app;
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
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
