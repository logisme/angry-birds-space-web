/* Angry Birds 三部曲 web UI (Classic 4.0.0 / Space 1.4.1 / Seasons 2.1.0):
   - slideshow welcome page (official title scenes cross-fading)
   - original-style episode & level select for Classic and Seasons
   - scene-map story mode connecting all three games with American comic-book bridges */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const CD = new Proxy({}, { get: function (t, p) { const d = window.ACTIVE_CD || window.CLASSIC_DATA || {}; return d[p]; } });
  const SD = window.SEASONS_DATA || {};
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  const W = 1280, H = 720;
  const App = window.App;
  if (!App || !window.CLASSIC_DATA) return;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const CLASSIC_SAVE_KEY = 'ab_classic_pc_web_save_v1';
  const SEASONS_SAVE_KEY = 'ab_seasons_pc_web_save_v1';

  const EP_TITLE_SPRITE = {
    c1: 'BTN_EP1_TEXT_CN', c2: 'BTN_EP2_TEXT_CN', c3: 'BTN_EP3_TEXT_CN', c4: 'BTN_EP4_TEXT_CN',
    c5: 'BTN_EP5_TEXT_CN', c6: 'BTN_EP6_TEXT_CN', c7: 'BTN_EP7_TEXT_CN', c8: 'BTN_BADPIGGIES_TEXT_CN'
  };
  const EP_BANNER_SPRITE = {
    c1: 'BTN_EP1_BACKGROUND', c2: 'BTN_EP2_BACKGROUND', c3: 'BTN_EP3_BACKGROUND', c4: 'BTN_EP4_BACKGROUND',
    c5: 'BTN_EP5_BACKGROUND', c6: 'BTN_EP6_BACKGROUND', c7: 'BTN_EP7_BACKGROUND', c8: 'BTN_BADPIGGIES_BACKGROUND'
  };
  const CLASSIC_ICON = { c1: 'BIRD_RED', c2: 'BIRD_BLUE', c3: 'BIRD_YELLOW', c4: 'BIRD_BIG_BROTHER', c5: 'BIRD_BOOMERANG', c6: 'BIRD_GREY', c7: 'BIRD_PINK', c8: 'BIRD_PUFFER_1' };
  const CLASSIC_NUM = { c1: 1, c2: 2, c3: 3, c4: 4, c5: 5, c6: 6, c7: 7, c8: 8 };

  function wrapLines(ctx, text, maxW) {
    const lines = []; let cur = '';
    for (const ch of String(text)) {
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      const t = cur + ch;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = ch; } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); window.roundRectPath(ctx, x, y, w, h, r); }
  function rrectFill(ctx, x, y, w, h, r, fill, stroke, lw) {
    rrect(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.stroke(); }
  }
  function miniStar(ctx, cx, cy, r, fill, stroke) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45, a = -Math.PI / 2 + i * Math.PI / 5;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill || '#ffd23a'; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1.5, r * 0.22); ctx.stroke(); }
  }
  function drawCenter(ctx, r, cx, cy, k) {
    ctx.drawImage(r.canvas, cx - r.w * k / 2, cy - r.h * k / 2, r.w * k, r.h * k);
  }
  function coverImage(ctx, img, W_, H_, cx, cy, zoom, alpha) {
    if (!img) return;
    const sc = Math.max(W_ / img.width, img.height ? H_ / img.height : 1) * (zoom || 1);
    const dw = img.width * sc, dh = img.height * sc;
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha *= alpha;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
  }

  /* ------------------------------------------------------------ dataset switching */
  App.prototype._setDataset = function (mode) {
    mode = (mode === 'classic' || mode === 'seasons') ? mode : 'space';
    const changed = (this.dataset !== mode);
    this.dataset = mode;
    window.ACTIVE_CD = (mode === 'seasons') ? (window.SEASONS_DATA || window.CLASSIC_DATA) : (window.CLASSIC_DATA || {});
    Bank.setMode(mode);
    if (mode === 'seasons') Sound.setIndex((window.SEASONS_DATA || {}).audio || {});
    else if (mode === 'classic') Sound.setIndex((window.CLASSIC_DATA || {}).audio || {});
    else Sound.setIndex(null);
    return changed;
  };

  /* ------------------------------------------------------------ saves */
  App.prototype._loadSave = function (key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; }
    catch (e) { return {}; }
  };
  App.prototype._saveTo = function (kind) {
    try { localStorage.setItem(kind === 'seasons' ? SEASONS_SAVE_KEY : CLASSIC_SAVE_KEY, JSON.stringify(kind === 'seasons' ? this.seasonsSave : this.classicSave)); } catch (e) {}
  };
  App.prototype.recordClassicResult = function (key, score, stars) {
    const kind = (window.SEASONS_DATA && window.SEASONS_DATA.levels && window.SEASONS_DATA.levels[key]) ? 'seasons' : 'classic';
    const save = kind === 'seasons' ? (this.seasonsSave || (this.seasonsSave = {})) : (this.classicSave || (this.classicSave = {}));
    const rec = save[key] || { stars: 0, score: 0 };
    rec.stars = Math.max(rec.stars || 0, stars);
    rec.score = Math.max(rec.score || 0, score);
    save[key] = rec;
    this._saveTo(kind);
  };
  App.prototype.totalClassicStars = function () {
    let s = 0;
    for (const k in (this.classicSave || {})) if (this.classicSave[k] && this.classicSave[k].stars) s += this.classicSave[k].stars;
    return s;
  };
  App.prototype.totalSeasonsStars = function () {
    let s = 0;
    for (const k in (this.seasonsSave || {})) if (this.seasonsSave[k] && this.seasonsSave[k].stars) s += this.seasonsSave[k].stars;
    return s;
  };

  /* ------------------------------------------------------------ level meta */
  App.prototype._buildMeta = function (kind) {
    this._metaCache = this._metaCache || {};
    if (this._metaCache[kind]) return this._metaCache[kind];
    const data = kind === 'seasons' ? SD : window.CLASSIC_DATA;
    const map = {};
    for (const ch of (data.chapters || [])) {
      for (let pi = 0; pi < ch.pages.length; pi++) {
        const pg = ch.pages[pi];
        pg.levels.forEach((lv, idx) => {
          map[lv.key] = {
            kind: kind, chapter: ch, page: pg, pageIdx: pi, idx: idx, total: pg.levels.length,
            intro: lv.intro || '', clear: lv.clear || '',
            label: (kind === 'seasons' ? 'S' : '') + ch.ep + '-' + pg.display + '-' + (idx + 1)
          };
        });
      }
    }
    this._metaCache[kind] = map;
    return map;
  };
  App.prototype.classicLevelMeta = function (key) {
    const kind = (window.SEASONS_DATA && window.SEASONS_DATA.levels && window.SEASONS_DATA.levels[key]) ? 'seasons' : 'classic';
    const map = this._buildMeta(kind);
    const m = map[key];
    if (!m) return { kind: kind, label: key };
    let nextKey = null;
    const ch = m.chapter;
    if (m.idx + 1 < m.page.levels.length) nextKey = m.page.levels[m.idx + 1].key;
    else if (m.pageIdx + 1 < ch.pages.length) nextKey = ch.pages[m.pageIdx + 1].levels[0].key;
    else {
      const list = kind === 'seasons' ? (SD.chapters || []) : (window.CLASSIC_DATA.chapters || []);
      const ci = list.indexOf(ch);
      if (ci >= 0 && ci + 1 < list.length) nextKey = list[ci + 1].pages[0].levels[0].key;
    }
    return { kind: kind, chapter: ch, page: m.page, pageIdx: m.pageIdx, idx: m.idx, total: m.page.levels.length, intro: m.intro, clear: m.clear, label: m.label, nextKey: nextKey };
  };
  App.prototype._versionLevels = function (kind) {
    const data = kind === 'seasons' ? SD : window.CLASSIC_DATA;
    return (data && data.levels) || {};
  };

  /* ------------------------------------------------------------ navigation */
  App.prototype._openClassicEpisodes = function () {
    this._setDataset('classic');
    this.screen = 'c_episodes'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this._fadeIn();
    Sound.playMusic('title_theme');
  };
  App.prototype._openSeasonsEpisodes = function () {
    this._setDataset('seasons');
    this.screen = 's_episodes'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this._fadeIn();
    Sound.playMusic('xmas_theme');
  };
  App.prototype._openClassicLevels = function (chId, pageIdx) {
    this._setDataset('classic');
    this.game = null;
    this.screen = 'c_levels';
    this.classicChapter = chId;
    const ch = (window.CLASSIC_DATA.chapters || []).find(c => c.id === chId) || window.CLASSIC_DATA.chapters[0];
    this.classicChapter = ch.id;
    this.classicPage = clamp(pageIdx || 0, 0, ch.pages.length - 1);
    this._fadeIn();
    const th = (window.CLASSIC_DATA.themes || {})[ch.pages[this.classicPage].theme] || {};
    if (th.music) Sound.playMusic(th.music);
  };
  App.prototype._openSeasonsLevels = function (chId, pageIdx) {
    this._setDataset('seasons');
    this.game = null;
    this.screen = 's_levels';
    const ch = (SD.chapters || []).find(c => c.id === chId) || SD.chapters[0];
    this.seasonsChapter = ch.id;
    this.seasonsPage = clamp(pageIdx || 0, 0, ch.pages.length - 1);
    this._fadeIn();
    const th = (SD.themes || {})[ch.pages[this.seasonsPage].theme] || {};
    Sound.playMusic(th.music || 'xmas_theme');
  };
  App.prototype.startClassicLevel = function (key, opts) {
    opts = opts || {};
    if (this.dataset === 'seasons') Sound.stopMusic();
    const kind = (window.SEASONS_DATA && window.SEASONS_DATA.levels && window.SEASONS_DATA.levels[key]) ? 'seasons' : 'classic';
    this._setDataset(kind);
    const meta = this.classicLevelMeta(key);
    if (kind === 'classic' && meta && meta.intro && !opts.skipIntro && !(this._bridgeComicsSeen && this._bridgeComicsSeen[meta.intro])) {
      this._bridgeComicsSeen = this._bridgeComicsSeen || {};
      this._bridgeComicsSeen[meta.intro] = 1;
      this.playClassicCutscene(meta.intro, () => this._startClassicGame(key, kind));
      return;
    }
    this._startClassicGame(key, kind);
  };
  App.prototype._startClassicGame = function (key, kind) {
    this._setDataset(kind || 'classic');
    this.screen = 'game';
    this.currentKind = kind || 'classic';
    this.game = new window.ClassicGame(this, key);
    this._fadeIn();
  };
  App.prototype.nextClassicLevel = function (key) {
    const meta = this.classicLevelMeta(key);
    if (meta && meta.kind === 'classic' && meta.clear) {
      const leave = () => { if (meta.nextKey) this.startClassicLevel(meta.nextKey); else this.backToClassicLevels(); };
      this.playClassicCutscene(meta.clear, leave);
      return;
    }
    if (meta && meta.nextKey) this.startClassicLevel(meta.nextKey, { skipIntro: true });
    else this.backToClassicLevels();
  };
  App.prototype.backToClassicLevels = function () {
    const meta = (this.game && this.game.key) ? this.classicLevelMeta(this.game.key) : null;
    const kind = meta ? meta.kind : (this.currentKind || 'classic');
    this.game = null;
    if (meta && meta.chapter) { if (kind === 'seasons') this._openSeasonsLevels(meta.chapter.id, meta.pageIdx); else this._openClassicLevels(meta.chapter.id, meta.pageIdx); }
    else { if (kind === 'seasons') this._openSeasonsEpisodes(); else this._openClassicEpisodes(); }
  };
  App.prototype.backToClassicEpisodes = function (kind) {
    this.game = null;
    if (kind === 'seasons') this._openSeasonsEpisodes(); else this._openClassicEpisodes();
  };

  /* ------------------------------------------------------------ cutscene / comic screens */
  App.prototype.playClassicCutscene = function (name, onDone) {
    if (!name || !((window.CLASSIC_DATA.cutscenes || {})[name])) { if (onDone) onDone(); return; }
    this._setDataset('classic');
    window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic();
    this.screen = 'cutscene'; this.game = null;
    this.cutscene = new window.ClassicCutscene(this, name, onDone);
    this._fadeIn();
  };
  App.prototype._drawCutsceneScreen = function (ctx) { if (this.cutscene) this.cutscene.draw(ctx); };
  App.prototype.playBridge = function (id, onDone) {
    this._setDataset('classic');
    Sound.stopMusic();
    this.screen = 'bridge'; this.game = null;
    this.bridge = { id: id, page: 0, t: 0, onDone: onDone || null, guard: 0.25 };
    this._fadeIn();
  };
  App.prototype._updateBridge = function (dt) {
    const b = this.bridge;
    if (!b) return;
    b.t += dt;
    if (b.guard > 0) b.guard -= dt;
  };
  App.prototype._drawBridgeScreen = function (ctx) { if (this.bridge) window.BridgeComics.draw(ctx, this.bridge); };
  App.prototype._advanceStoryOverlay = function () {
    if (this.screen === 'cutscene' && this.cutscene) { this.cutscene.advance(); return; }
    if (this.screen === 'bridge' && this.bridge) {
      const b = this.bridge;
      if (b.guard > 0) return;
      const data = (window.BRIDGE_COMICS || {})[b.id];
      if (!data) { this._finishBridge(); return; }
      if (b.page + 1 < data.pages.length) { b.page++; b.t = 0; Sound.sfx('menu_select', 0.35); }
      else this._finishBridge();
    }
  };
  App.prototype._finishBridge = function () {
    const b = this.bridge;
    if (!b) return;
    this.bridge = null;
    try { this.save.__bridge = this.save.__bridge || {}; this.save.__bridge[b.id] = 1; this._save(); } catch (e) {}
    const page = this.storyPage || 0;
    if (b.onDone) b.onDone(); else this._openStory(page);
  };

  /* ------------------------------------------------------------ unified story stages */
  const STORY_PAGES = [
    ['c1', 'c2', 'c3', 'b1', 's1', 's2', 's3', 's4', 's5', 's6', 'b2'],
    ['c4', 'c5', 'c6', 'c7', 'c8', 'b3'],
    ['se1', 'se2', 'se3', 'se4', 'se5', 'se6', 'se7', 'se8', 'se9', 'b4']
  ];
  const SPACE_COLORS = [
    ['#8fd0ff', '#2b4fd0'], ['#ffd7a0', '#d06a2b'], ['#a8ffd0', '#1f9a74'],
    ['#ffc0d8', '#b83a78'], ['#ffb3a0', '#c0301c'], ['#d8b8ff', '#5a2fb0']
  ];
  App.prototype._storyStages = function () {
    if (this._storyStageList) return this._storyStageList;
    const list = []; const byId = {};
    for (const ch of (window.CLASSIC_DATA.chapters || [])) {
      const st = { id: 'c' + ch.ep, type: 'classic', ch: ch, title: ch.cn, icon: CLASSIC_ICON[ch.id] || 'BIRD_RED' };
      list.push(st); byId[st.id] = st;
    }
    for (const ch of (SD.chapters || [])) {
      if (ch.id === 's_golden') continue;
      const n = (SD.chapters || []).indexOf(ch) + 1;
      const st = { id: 'se' + n, type: 'seasons', ch: ch, title: ch.cn, icon: SEASON_THUMB[ch.id] || 'GOLDEN_EGG_1' };
      list.push(st); byId[st.id] = st;
    }
    const goldCh = (SD.chapters || []).find(c => c.id === 's_golden');
    if (goldCh) { const st = { id: 'se9', type: 'seasons', ch: goldCh, title: goldCh.cn, icon: 'GOLDEN_EGG_1' }; list.push(st); byId[st.id] = st; }
    const spTitles = { theme1: 'PIG BANG', theme2: 'COLD CUTS', theme3: 'DANGER ZONE', theme4: 'FRY ME TO THE MOON', theme5: 'RED PLANET', theme6: 'PIG DIPPER' };
    for (let i = 1; i <= 6; i++) {
      const sid = 'theme' + i;
      const ch = (D.chapters || []).find(c => c.id === sid);
      if (!ch) continue;
      const st = { id: 's' + i, type: 'space', chId: sid, ch: ch, title: spTitles[sid] || ch.cn, colors: SPACE_COLORS[i - 1] };
      list.push(st); byId[st.id] = st;
    }
    const bridges = [
      { id: 'b1', comic: 'bridge_intro_space', title: 'BLAST OFF!', color: '#e02b20' },
      { id: 'b2', comic: 'bridge_return', title: 'BACK HOME!', color: '#2b6fe0' },
      { id: 'b3', comic: 'bridge_seasons', title: 'SEASON PORTAL!', color: '#e07a1c' },
      { id: 'b4', comic: 'bridge_finale', title: 'FOREVER!', color: '#3fae4a' }
    ];
    for (const b of bridges) { b.type = 'bridge'; list.push(b); byId[b.id] = b; }
    this._storyStageById = byId;
    this._storyStageList = list;
    return list;
  };
  App.prototype._storyStageProgress = function (st) {
    if (!st) return { done: 0, total: 1, pct: 0, complete: false };
    if (st.type === 'bridge') {
      const seen = !!(this.save.__bridge && this.save.__bridge[st.comic]);
      return { done: seen ? 1 : 0, total: 1, pct: seen ? 1 : 0, complete: seen };
    }
    const save = st.type === 'seasons' ? this.seasonsSave : (st.type === 'space' ? this.save : this.classicSave);
    const levels = (st.ch && st.ch.levels) || [];
    let done = 0;
    for (const k of levels) { const r = save && save[k]; if (r && r.stars > 0) done++; }
    const total = levels.length || 1;
    return { done: done, total: levels.length, pct: done / total, complete: done >= total && levels.length > 0 };
  };
  App.prototype._openStory = function (page) {
    this._setDataset('classic');
    window.ACTIVE_CD = window.CLASSIC_DATA;
    this.screen = 'story'; this.game = null;
    this.storyPage = clamp(page || 0, 0, STORY_PAGES.length - 1);
    this._storyStages();
    this._fadeIn();
    Sound.playMusic('title_theme');
  };
  App.prototype._storyOpenStage = function (st) {
    if (!st) return;
    this._lastStoryPage = this.storyPage || 0;
    if (st.type === 'bridge') { const pg = this.storyPage || 0; this.playBridge(st.comic, () => this._openStory(pg)); return; }
    if (st.type === 'classic') { this._openClassicLevels(st.ch.id, 0); return; }
    if (st.type === 'seasons') { this._openSeasonsLevels(st.ch.id, 0); return; }
    if (st.type === 'space') { this._openLevels(st.chId); return; }
  };
  App.prototype._storyContinue = function () {
    const list = this._storyStages();
    let target = null;
    for (const id of STORY_PAGES[this.storyPage || 0]) {
      const st = this._storyStageById[id];
      if (st && !this._storyStageProgress(st).complete) { target = st; break; }
    }
    if (!target) {
      for (const st of list) { if (!this._storyStageProgress(st).complete) { target = st; break; } }
    }
    if (!target) target = list[list.length - 1];
    for (let pi = 0; pi < STORY_PAGES.length; pi++) if (STORY_PAGES[pi].indexOf(target.id) >= 0) { this.storyPage = pi; break; }
    this._storyOpenStage(target);
  };

  /* ------------------------------------------------------------ drawing helpers */
  App.prototype._classicRoundButton = function (ctx, name, cx, cy, size, cb, opts) {
    opts = opts || {};
    const r = Bank.getSprite(name);
    const hov = (this._mx >= cx - size / 2 && this._mx <= cx + size / 2 && this._my >= cy - size / 2 && this._my <= cy + size / 2);
    if (r) {
      const k = (size / Math.max(r.w, r.h)) * (hov ? 1.08 : 1) * (opts.scale || 1);
      ctx.save();
      if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
      if (opts.flipX) { ctx.translate(cx, cy); ctx.scale(-1, 1); ctx.drawImage(r.canvas, -r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k); }
      else ctx.drawImage(r.canvas, cx - r.w * k / 2, cy - r.h * k / 2, r.w * k, r.h * k);
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = hov ? '#ffd24a' : '#f6b21b'; ctx.strokeStyle = '#7a4a0a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, size / 2, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5a2e05'; ctx.font = '900 ' + Math.round(size * 0.42) + 'px "Arial Black", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(opts.glyph || '▶', cx, cy + 1);
      ctx.restore();
    }
    if (cb && !opts.disabled) this.buttons.push({ x: cx - size / 2, y: cy - size / 2, w: size, h: size, cb: cb });
  };
  App.prototype._classicPill = function (ctx, cx, cy, w, h, text, cb, opts) {
    opts = opts || {};
    const hov = (this._mx >= cx - w / 2 && this._mx <= cx + w / 2 && this._my >= cy - h / 2 && this._my <= cy + h / 2);
    ctx.save();
    const bg = opts.bg || '#7a3d1a', fg = opts.fg || '#ffe9b8';
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    rrectFill(ctx, cx - w / 2 + 2, cy - h / 2 + 4, w, h, h / 2, 'rgba(0,0,0,0.3)', null, 0);
    rrectFill(ctx, cx - w / 2, cy - h / 2, w, h, h / 2, hov ? (opts.bgHover || '#9c5326') : bg, opts.border || '#3b1e0a', 4);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + (opts.fontSize || Math.round(h * 0.44)) + 'px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
    if (cb) this.buttons.push({ x: cx - w / 2, y: cy - h / 2, w: w, h: h, cb: cb });
  };
  App.prototype._drawClassicBackdropMenu = function (ctx, themeName, t, speed, groundPct) {
    const zoom = H / 768;
    const gp = (groundPct || 0.85) * H;
    const camX = Math.sin(t * 0.22) * 200 * (speed || 1);
    const camY = (H / 2 - gp) / zoom;
    window.ClassicArt.drawBackdrop(ctx, themeName || 'theme1', { camX: camX, groundY: gp, zoom: zoom, time: t });
    window.ClassicArt.drawGround(ctx, themeName || 'theme1', { x: camX, y: camY, zoom: zoom });
    return { camX: camX, camY: camY, zoom: zoom, groundScreenY: gp };
  };
  App.prototype._drawVignette = function (ctx, topA, botA) {
    let g = ctx.createLinearGradient(0, 0, 0, 150);
    g.addColorStop(0, 'rgba(15,10,5,' + (topA === undefined ? 0.55 : topA) + ')'); g.addColorStop(1, 'rgba(15,10,5,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 150);
    g = ctx.createLinearGradient(0, H - 130, 0, H);
    g.addColorStop(0, 'rgba(15,10,5,0)'); g.addColorStop(1, 'rgba(15,10,5,' + (botA === undefined ? 0.62 : botA) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, H - 130, W, 130);
  };
  App.prototype._drawRibbon = function (ctx, text, sub) {
    ctx.save();
    const w = Math.min(W - 80, Math.max(430, text.length * 26 + 130));
    const x = 40;
    ctx.fillStyle = 'rgba(20,12,5,0.35)';
    rrectFill(ctx, x + 4, 24, w, 54, 16, 'rgba(20,12,5,0.35)', null, 0);
    rrectFill(ctx, x, 20, w, 54, 16, '#7a3d1a', '#3b1e0a', 4);
    ctx.fillStyle = 'rgba(255,235,190,0.14)';
    rrectFill(ctx, x + 8, 25, w - 16, 18, 9, 'rgba(255,235,190,0.16)', null, 0);
    ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 27px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.fillText(text, x + 26, 48);
    if (sub) {
      ctx.textAlign = 'right'; ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd47a';
      ctx.fillText(sub, x + w - 22, 49);
    }
    ctx.restore();
  };

  /* ------------------------------------------------------------ slideshow welcome */
  App.prototype._initWelcome = function () {
    this.dataset = 'space';
    this.classicSave = this._loadSave(CLASSIC_SAVE_KEY);
    this.seasonsSave = this._loadSave(SEASONS_SAVE_KEY);
    this._bridgeComicsSeen = {};
    this.storyPage = 0; this._lastStoryPage = 0;
    this.welcome = { slides: window.SEASONS_DATA ? ['classic', 'space', 'seasons'] : ['classic', 'space'], idx: 0, phase: 'classic', prev: null, t: 0, fade: 1, interval: 6.5, auto: true };
    this._activeWelcomePhase('classic');
  };
  App.prototype._welcomeMusic = function (phase) {
    if (phase === 'classic') Sound.playMusic('title_theme');
    else if (phase === 'seasons') Sound.playMusic('xmas_theme');
    else Sound.playMusic('AB_space_theme');
  };
  App.prototype._activeWelcomePhase = function (phase) {
    this._setDataset(phase === 'classic' ? 'classic' : (phase === 'seasons' ? 'seasons' : 'space'));
    if (phase !== 'seasons') window.ACTIVE_CD = window.CLASSIC_DATA;
    try { this._welcomeMusic(phase); } catch (e) {}
  };
  App.prototype._applyWelcomeSlide = function () {
    const w = this.welcome;
    if (!w) { this._initWelcome(); return; }
    w.idx = clamp(w.idx || 0, 0, w.slides.length - 1);
    w.phase = w.slides[w.idx]; w.prev = null; w.t = 0; w.fade = 1;
    this._activeWelcomePhase(w.phase);
  };
  App.prototype._switchWelcome = function (nextIdx, manual) {
    const w = this.welcome;
    if (!w) return;
    const n = w.slides.length;
    nextIdx = ((nextIdx % n) + n) % n;
    if (nextIdx === w.idx && !manual) return;
    w.prev = w.phase;
    w.idx = nextIdx; w.phase = w.slides[nextIdx];
    w.t = 0; w.fade = 0;
    this.menuPanel = null; this.quitConfirm = false;
    this._activeWelcomePhase(w.phase);
    if (manual) Sound.sfx('menu_select', 0.3);
  };
  App.prototype._toggleWelcome = function (manual) {
    const w = this.welcome;
    if (!w) return;
    this._switchWelcome(w.idx + 1, manual);
  };
  App.prototype._updateWelcome = function (dt) {
    const w = this.welcome;
    if (!w) return;
    if (w.fade < 1) w.fade = Math.min(1, w.fade + dt / 0.6);
    if (this.menuPanel || this.quitConfirm) return;
    if (!w.auto) return;
    w.t += dt;
    if (w.t >= w.interval) this._switchWelcome(w.idx + 1, false);
  };
  App.prototype._drawWelcome = function (ctx) {
    const w = this.welcome || { phase: 'classic', fade: 1, idx: 0, slides: ['classic'] };
    if (w.fade < 1 && w.prev && w.prev !== w.phase) {
      const curDataset = this.dataset, curCD = window.ACTIVE_CD;
      // draw the outgoing slide with its own dataset/sprites
      this._setDataset(w.prev === 'space' ? 'space' : (w.prev === 'seasons' ? 'seasons' : 'classic'));
      window.ACTIVE_CD = (w.prev === 'seasons') ? SD : window.CLASSIC_DATA;
      const prevButtons = this.buttons; this.buttons = [];
      this._drawWelcomeSlide(ctx, w.prev);
      // render the incoming slide into an offscreen buffer with its dataset
      this._setDataset(curDataset);
      window.ACTIVE_CD = curCD;
      this.buttons = [];
      let buf = this._welcomeBuf;
      if (!buf) { buf = this._welcomeBuf = document.createElement('canvas'); buf.width = W; buf.height = H; }
      const bctx = buf.getContext('2d');
      bctx.clearRect(0, 0, W, H);
      this._drawWelcomeSlide(bctx, w.phase);
      const curButtons = this.buttons;
      this.buttons = prevButtons;
      ctx.save();
      ctx.globalAlpha = clamp(w.fade, 0, 1);
      ctx.drawImage(buf, 0, 0);
      ctx.restore();
      for (const b of curButtons) this.buttons.push(b);
      this._setDataset(curDataset);
      window.ACTIVE_CD = curCD;
    } else {
      this._drawWelcomeSlide(ctx, w.phase);
    }
    this._drawWelcomeOverlay(ctx);
  };
  App.prototype._drawWelcomeSlide = function (ctx, phase) {
    if (phase === 'classic') this._drawWelcomeClassic(ctx);
    else if (phase === 'seasons') this._drawWelcomeSeasons(ctx);
    else if (this._drawSpaceWelcome) this._drawSpaceWelcome(ctx);
  };
  App.prototype._drawWelcomeOverlay = function (ctx) {
    const w = this.welcome;
    if (!w) return;
    const n = w.slides.length;
    const hovPill = (cx, cy, ww, hh) => (this._mx >= cx - ww / 2 && this._mx <= cx + ww / 2 && this._my >= cy - hh / 2 && this._my <= cy + hh / 2);
    // bottom-center slide dots
    const dotY = H - 28;
    for (let i = 0; i < n; i++) {
      const cx = W / 2 + (i - (n - 1) / 2) * 34;
      const active = i === w.idx;
      const hov = Math.hypot(this._mx - cx, this._my - dotY) < 18;
      ctx.save();
      rrectFill(ctx, cx - (active ? 16 : 8) - 1, dotY - 8 - 1, (active ? 32 : 16) + 2, 16 + 2, 9, 'rgba(20,12,5,0.65)', 'rgba(255,235,190,0.6)', 2);
      rrectFill(ctx, cx - (active ? 16 : 8), dotY - 8, active ? 32 : 16, 16, 8, hov ? '#ffffff' : (active ? '#ffe14a' : 'rgba(255,255,255,0.55)'), null, 0);
      ctx.restore();
      this.buttons.push({ x: cx - 20, y: dotY - 18, w: 40, h: 36, cb: () => this._switchWelcome(i, true) });
    }
    // edge arrows
    const ay = H / 2;
    const leftHov = hovPill(56, ay, 84, 84), rightHov = hovPill(W - 56, ay, 84, 84);
    const arrow = (cx, hov, dir) => {
      ctx.save();
      ctx.fillStyle = hov ? 'rgba(20,12,5,0.72)' : 'rgba(20,12,5,0.35)';
      ctx.beginPath(); ctx.arc(cx, ay, 32, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,235,190,0.65)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - dir * 6, ay - 12); ctx.lineTo(cx + dir * 6, ay); ctx.lineTo(cx - dir * 6, ay + 12);
      ctx.stroke();
      ctx.restore();
      this.buttons.push({ x: cx - 42, y: ay - 42, w: 84, h: 84, cb: () => this._switchWelcome(w.idx + dir, true) });
    };
    arrow(52, leftHov, -1);
    arrow(W - 52, rightHov, 1);
    // story entry top-left (keeps each game's own bottom corners untouched)
    this._classicPill(ctx, 112, 32, 174, 42, '▶ 联动篇章', () => { if (this._openStory) this._openStory(this._lastStoryPage || 0); }, { bg: 'rgba(122,61,26,0.92)', bgHover: '#9c5326', fg: '#ffe9b8', border: 'rgba(255,225,160,0.7)', fontSize: 19 });
    // auto rotation toggle top-right small
    const txt = w.auto ? '轮播 ❚❚' : '轮播 ▶';
    this._classicPill(ctx, W - 86, 32, 132, 38, txt, () => { w.auto = !w.auto; w.t = 0; Sound.sfx('menu_select', 0.25); }, { bg: 'rgba(20,16,10,0.62)', bgHover: 'rgba(70,50,25,0.9)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.5)', fontSize: 16 });
  };
  App.prototype._drawWelcomeClassic = function (ctx) {
    const t = this.time;
    const cam = this._drawClassicBackdropMenu(ctx, 'theme1', t, 1, 0.85);
    const gy = cam.groundScreenY;
    const zoom = cam.zoom;
    const anchorX = W * 0.225, anchorY = gy - 168 * zoom * 1.12;
    const bs = Bank.getSprite('SLING_SHOT_01_BACK');
    const fs = Bank.getSprite('SLING_SHOT_01_FRONT');
    const sc = zoom * 1.12;
    if (bs) ctx.drawImage(bs.canvas, anchorX - bs.ax * sc, anchorY - bs.ay * sc, bs.w * sc, bs.h * sc);
    const bx = anchorX - 2, by = anchorY - 2;
    const red = Bank.getSprite('BIRD_RED');
    if (red) { const k = 2.05; ctx.drawImage(red.canvas, bx - red.w * k / 2, by - red.h * k / 2 + Math.sin(t * 2.1) * 3, red.w * k, red.h * k); }
    if (fs) ctx.drawImage(fs.canvas, anchorX - fs.ax * sc, anchorY - fs.ay * sc, fs.w * sc, fs.h * sc);
    // waiting flock drifting in while the slide is on screen
    const crew = [['BIRD_BLUE', 1.55, 124], ['BIRD_YELLOW', 1.12, 190], ['BIRD_GREY', 0.92, 258], ['BIRD_BIG_BROTHER', 0.92, 326], ['BIRD_GREEN', 0.82, 398]];
    for (let i = 0; i < crew.length; i++) {
      const [nm, k, dx] = crew[i];
      const r = Bank.getSprite(nm);
      if (!r) continue;
      const cx = anchorX + dx, cy = gy - (r.h * k) / 2 + Math.sin(t * 1.3 + i) * 2.5;
      drawCenter(ctx, r, cx, cy, k);
    }
    const pig = Bank.getSprite('PIGLETTE_SMALL_01');
    if (pig) {
      const px = W * 0.87 + Math.sin(t * 0.9) * 10, py = gy - 8 + Math.sin(t * 2.2) * 3;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, gy + 4); ctx.clip();
      drawCenter(ctx, pig, px, py, 1.5);
      ctx.restore();
    }
    const logo = Bank.getSprite('MENU_LOGO');
    if (logo) {
      const lw = 690, lh = lw * logo.h / logo.w;
      ctx.drawImage(logo.canvas, W / 2 - lw / 2, 104 - lh / 2 + Math.sin(t * 1.1) * 4, lw, lh);
    }
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(60,30,5,0.8)';
    ctx.strokeText('CLASSIC 4.0.0 · 经典版', W / 2, 194);
    ctx.fillStyle = '#ffe85a'; ctx.fillText('CLASSIC 4.0.0 · 经典版', W / 2, 194);
    ctx.restore();
    const play = Bank.getSprite('MENU_PLAY_EN');
    const pcx = W / 2, pcy = 336;
    const pw = 290, ph = play ? pw * play.h / play.w : 140;
    const hov = (this._mx >= pcx - pw / 2 && this._mx <= pcx + pw / 2 && this._my >= pcy - ph / 2 && this._my <= pcy + ph / 2);
    const pk = 1 + 0.03 * Math.sin(t * 2.4) + (hov ? 0.07 : 0);
    if (play) ctx.drawImage(play.canvas, pcx - pw * pk / 2, pcy - ph * pk / 2, pw * pk, ph * pk);
    this.buttons.push({ x: pcx - pw / 2, y: pcy - ph / 2, w: pw, h: ph, cb: () => { Sound.sfx('menu_select', 0.35); this._openClassicEpisodes(); } });
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.font = 'bold 15px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,20,10,0.55)';
    const foot = 'Angry Birds Classic 4.0.0 · 经典版  ★ ' + this.totalClassicStars();
    ctx.strokeText(foot, 22, H - 10); ctx.fillText(foot, 22, H - 10);
    ctx.restore();
  };
  App.prototype._snowFlakes = null;
  App.prototype._drawWelcomeSeasons = function (ctx) {
    const t = this.time;
    // official Seasons title scene (Christmas main backdrop) with gentle Ken Burns breathing
    const bg = Bank.getSprite('LS_BACKGROUND');
    if (bg) {
      const zoom = 1.0 + 0.012 * Math.sin(t * 0.35);
      coverImage(ctx, bg.canvas, W, H, W / 2 + Math.sin(t * 0.2) * 10, H / 2, zoom);
    } else {
      this._drawClassicBackdropMenu(ctx, 'theme17', t, 1, 0.86);
    }
    // soft top/bottom vignette for logo & controls
    let g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, 'rgba(10,20,40,0.55)'); g.addColorStop(1, 'rgba(10,20,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 200);
    g = ctx.createLinearGradient(0, H - 150, 0, H);
    g.addColorStop(0, 'rgba(10,20,40,0)'); g.addColorStop(1, 'rgba(10,20,40,0.65)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 150, W, 150);
    // falling snow
    if (!this._snowFlakes) {
      this._snowFlakes = [];
      for (let i = 0; i < 70; i++) this._snowFlakes.push({ x: (i * 197.3) % W, y: (i * 131.7) % H, r: 1.5 + (i % 5) * 0.7, sp: 22 + (i % 7) * 9, ph: i * 0.7 });
    }
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (const f of this._snowFlakes) {
      const y = (f.y + t * f.sp) % (H + 20) - 10;
      const x = f.x + Math.sin(t * 1.1 + f.ph) * 22;
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 2 + f.ph);
      ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
    // official themed logo (Christmas edition)
    const logo = Bank.getSprite('MENU_PC_LOGO_X');
    if (logo) {
      const lw = 620, lh = lw * logo.h / logo.w;
      ctx.drawImage(logo.canvas, W / 2 - lw / 2, 98 - lh / 2 + Math.sin(t * 1.1) * 4, lw, lh);
    }
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 21px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(15,30,60,0.85)';
    ctx.strokeText('SEASONS 2.1.0 · 季节版', W / 2, 182);
    ctx.fillStyle = '#ffe85a'; ctx.fillText('SEASONS 2.1.0 · 季节版', W / 2, 182);
    ctx.restore();
    // official PLAY button
    const play = Bank.getSprite('MENU_PLAY_H') || Bank.getSprite('MENU_PLAY_EN');
    const pcx = W / 2, pcy = H * 0.69;
    const pw = 300, ph = play ? pw * play.h / play.w : 146;
    const hov = (this._mx >= pcx - pw / 2 && this._mx <= pcx + pw / 2 && this._my >= pcy - ph / 2 && this._my <= pcy + ph / 2);
    const pk = 1 + 0.03 * Math.sin(t * 2.4) + (hov ? 0.07 : 0);
    if (play) ctx.drawImage(play.canvas, pcx - pw * pk / 2, pcy - ph * pk / 2, pw * pk, ph * pk);
    this.buttons.push({ x: pcx - pw / 2, y: pcy - ph / 2, w: pw, h: ph, cb: () => { Sound.sfx('menu_select', 0.35); this._openSeasonsEpisodes(); } });
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.font = 'bold 15px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,30,60,0.6)';
    const foot = 'Angry Birds Seasons 2.1.0 · 季节版  ★ ' + this.totalSeasonsStars();
    ctx.strokeText(foot, 22, H - 10); ctx.fillText(foot, 22, H - 10);
    ctx.restore();
  };

  /* ------------------------------------------------------------ Classic episode / level select (original style) */
  App.prototype._drawClassicEpisodes = function (ctx) {
    const t = this.time;
    this._drawClassicBackdropMenu(ctx, 'theme1', t, 1, 0.86);
    ctx.fillStyle = 'rgba(18,12,6,0.16)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.38, 0.5);
    this._drawRibbon(ctx, '选择章节 · SELECT EPISODE', '★ ' + this.totalClassicStars());
    const chs = (window.CLASSIC_DATA.chapters || []).filter(c => EP_BANNER_SPRITE[c.id]);
    const n = chs.length || 1;
    const bh = 388, bgap = 12;
    const bw = bh * 161 / 464;
    const x0 = (W - (n * bw + (n - 1) * bgap)) / 2, y0 = 104;
    for (let i = 0; i < chs.length; i++) {
      const ch = chs[i];
      const x = x0 + i * (bw + bgap), y = y0 + Math.sin(t * 1.3 + i * 0.7) * 2.5;
      const hov = this._mx >= x && this._mx <= x + bw && this._my >= y && this._my <= y + bh;
      ctx.save();
      ctx.translate(x + bw / 2, y + bh / 2);
      const k = hov ? 1.05 : 1; ctx.scale(k, k); ctx.translate(-bw / 2, -bh / 2);
      // official Classic vertical chapter banner art
      const bn = Bank.getSprite(EP_BANNER_SPRITE[ch.id]);
      if (bn) {
        ctx.drawImage(bn.canvas, 0, 0, bw, bh);
        if (hov) { rrect(ctx, 1, 1, bw - 2, bh - 2, 12); ctx.strokeStyle = '#ffe85a'; ctx.lineWidth = 5; ctx.stroke(); }
      } else {
        rrectFill(ctx, 0, 0, bw, bh, 12, '#6d3a16', '#2e1606', 5);
      }
      // wooden title plaque with official CN title art
      const tr = Bank.getSprite(EP_TITLE_SPRITE[ch.id]);
      const py = 74;
      rrectFill(ctx, bw * 0.07, py, bw * 0.86, 50, 12, 'rgba(46,24,8,0.78)', 'rgba(255,230,170,0.6)', 2.5);
      if (tr) {
        const th = 34, tw = Math.min(bw * 0.8, th * tr.w / tr.h);
        ctx.drawImage(tr.canvas, (bw - tw) / 2, py + (50 - th) / 2, tw, th);
      }
      // per-chapter progress + stars under the banner
      let stars = 0, cleared = 0;
      for (const lk of ch.levels) { const rec = this.classicSave && this.classicSave[lk]; if (rec) { stars += rec.stars || 0; if (rec.stars > 0) cleared++; } }
      ctx.restore();
      const pct = ch.levels.length ? cleared / ch.levels.length : 0;
      const barW = bw - 18, barX = x + 9, barY = y + bh + 8;
      rrectFill(ctx, barX, barY, barW, 11, 5.5, 'rgba(30,16,6,0.55)', 'rgba(255,235,190,0.35)', 2);
      if (pct > 0) rrectFill(ctx, barX + 2, barY + 2, Math.max(6, (barW - 4) * pct), 7, 3.5, '#ffd23a', null, 0);
      ctx.fillStyle = '#fff6d8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 15px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(25,15,5,0.85)';
      const cap = '★ ' + stars + '/' + (ch.levels.length * 3) + ' · ' + ch.levels.length + '关';
      ctx.strokeText(cap, x + bw / 2, barY + 28); ctx.fillText(cap, x + bw / 2, barY + 28);
      this.buttons.push({ x: x, y: y, w: bw, h: bh, cb: () => { Sound.sfx('menu_select', 0.35); this._openClassicLevels(ch.id, 0); } });
    }
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
    this._codexStoryPills(ctx);
  };
  App.prototype._drawLevelTiles = function (ctx, levels, cols, rows, region, saveObj, onPick, openVariantCount) {
    const t = this.time;
    const cellW = region.w / cols, cellH = region.h / Math.max(1, rows);
    const tileH = Math.min(cellH - 8, 152), tileS = tileH / 128;
    const openCount = Math.max(1, openVariantCount || 8);
    for (let i = 0; i < levels.length; i++) {
      const lv = levels[i];
      const col = i % cols, row = (i / cols) | 0;
      const cx = region.x + (col + 0.5) * cellW, cy = region.y + (row + 0.5) * cellH + Math.sin(t * 1.8 + i * 0.7) * 2.2;
      const hov = Math.hypot((this._mx - cx) / (52 * tileS), (this._my - cy) / (64 * tileS)) <= 1.08;
      const tile = Bank.getSprite('LS_LEVEL_BG_NORMAL_OPEN_' + ((i % openCount) + 1));
      const rec = (saveObj && saveObj[lv.key]) || { stars: 0 };
      const sc = tileS * (1 + (hov ? 0.09 : 0) + 0.012 * Math.sin(t * 2 + i));
      ctx.save();
      ctx.translate(cx, cy - (hov ? 4 : 0));
      if (tile) ctx.drawImage(tile.canvas, -tile.w * sc / 2, -tile.h * sc / 2, tile.w * sc, tile.h * sc);
      else rrectFill(ctx, -54 * sc, -64 * sc, 108 * sc, 128 * sc, 18 * sc, '#e9c46a', '#7a4a0a', 4);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const fs = Math.round(40 * tileS * (hov ? 1.07 : 1));
      ctx.font = '900 ' + fs + 'px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, fs * 0.17); ctx.strokeStyle = 'rgba(30,20,10,0.9)';
      ctx.strokeText(String(i + 1), 0, -9 * tileS);
      ctx.fillStyle = '#ffffff'; ctx.fillText(String(i + 1), 0, -9 * tileS);
      const stars = Math.max(0, Math.min(3, rec.stars || 0));
      if (stars > 0) {
        const sb = Bank.getSprite('LS_STARS_' + stars);
        if (sb) {
          const k = 2.35 * tileS;
          ctx.drawImage(sb.canvas, -sb.w * k / 2, 25 * tileS, sb.w * k, sb.h * k);
        }
      } else {
        ctx.fillStyle = 'rgba(30,20,10,0.38)';
        for (let s = 0; s < 3; s++) miniStar(ctx, (s - 1) * 17 * tileS, 38 * tileS, 8 * tileS, 'rgba(30,20,10,0.38)', null);
      }
      ctx.restore();
      this.buttons.push({ x: cx - 54 * tileS, y: cy - 66 * tileS, w: 108 * tileS, h: 132 * tileS, cb: () => { Sound.sfx('menu_select', 0.3); onPick(lv.key); } });
    }
  };
  App.prototype._drawWorldNav = function (ctx, pageIdx, pageCount, onPrev, onNext) {
    const navY = H - 46;
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 96, navY, 58, onPrev, { alpha: onPrev ? 1 : 0.3, glyph: '◀' });
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 96, navY, 58, onNext, { alpha: onNext ? 1 : 0.3, glyph: '▶', flipX: true });
    ctx.save();
    for (let i = 0; i < pageCount; i++) {
      ctx.beginPath(); ctx.arc(W / 2 + (i - (pageCount - 1) / 2) * 22, navY, 7, 0, 6.2832);
      ctx.fillStyle = i === pageIdx ? '#ffe14a' : 'rgba(255,255,255,0.42)'; ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,5,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.restore();
  };
  App.prototype._drawClassicLevels = function (ctx) {
    const t = this.time;
    const chs = window.CLASSIC_DATA.chapters;
    const ch = chs.find(c => c.id === this.classicChapter) || chs[0];
    const pageIdx = clamp(this.classicPage || 0, 0, ch.pages.length - 1);
    this.classicPage = pageIdx;
    const pg = ch.pages[pageIdx];
    const cam = this._drawClassicBackdropMenu(ctx, pg.theme || 'theme1', t, 0.8, 0.87);
    this._drawVignette(ctx, 0.5, 0.55);
    const tr = Bank.getSprite(EP_TITLE_SPRITE[ch.id]);
    if (tr) { const h = 56, w = h * tr.w / tr.h; ctx.drawImage(tr.canvas, 28, 18, w, h); }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 24px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(25,15,5,0.85)';
    const head = '第 ' + pg.world + ' 世界 · ' + ch.en + '  (' + (pageIdx + 1) + '/' + ch.pages.length + ')';
    ctx.strokeText(head, 30, 96); ctx.fillStyle = '#fff6d8'; ctx.fillText(head, 30, 96);
    ctx.restore();
    // official vertical chapter banner as left-side decoration (original Classic level select look)
    const bn = Bank.getSprite(EP_BANNER_SPRITE[ch.id]);
    if (bn) {
      const bh = 360, bw = bh * bn.w / bn.h;
      ctx.save();
      const bob = Math.sin(t * 1.1) * 3;
      ctx.translate(26 + bw / 2, 142 + bh / 2 + bob);
      ctx.rotate(-0.015);
      rrectFill(ctx, 5, 6, bw, bh, 12, 'rgba(0,0,0,0.35)', null, 0);
      ctx.drawImage(bn.canvas, -bw / 2, -bh / 2, bw, bh);
      ctx.restore();
    }
    const levels = pg.levels;
    const cols = pg.cols || Math.min(7, levels.length), rows = pg.rows || Math.ceil(levels.length / cols);
    this._drawLevelTiles(ctx, levels, cols, rows, { x: 196, y: 136, w: W - 392, h: 448 }, this.classicSave, (key) => this.startClassicLevel(key), 7);
    const chIdx = chs.indexOf(ch);
    const hasPrev = pageIdx > 0 || chIdx > 0;
    const hasNext = pageIdx + 1 < ch.pages.length || chIdx + 1 < chs.length;
    const go = (dir) => {
      Sound.sfx('menu_select', 0.3);
      const ni = pageIdx + dir;
      if (ni < 0) { if (chIdx > 0) { const pv = chs[chIdx - 1]; this._openClassicLevels(pv.id, pv.pages.length - 1); } return; }
      if (ni >= ch.pages.length) { if (chIdx + 1 < chs.length) this._openClassicLevels(chs[chIdx + 1].id, 0); return; }
      this._openClassicLevels(ch.id, ni);
    };
    this._drawWorldNav(ctx, pageIdx, ch.pages.length, hasPrev ? () => go(-1) : null, hasNext ? () => go(1) : null);
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._openClassicEpisodes(); });
    this._codexStoryPills(ctx);
  };

  /* ------------------------------------------------------------ Seasons episode / level select (original style) */
  App.prototype._drawSeasonsEpisodes = function (ctx) {
    const t = this.time;
    const bg = Bank.getSprite('LS_BACKGROUND');
    if (bg) coverImage(ctx, bg.canvas, W, H, W / 2, H / 2, 1.02 + 0.01 * Math.sin(t * 0.3));
    else this._drawClassicBackdropMenu(ctx, 'theme17', t, 0.9, 0.86);
    ctx.fillStyle = 'rgba(12,20,40,0.42)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.55, 0.62);
    // official seasons logo small top-left
    const logo = Bank.getSprite('MENU_PC_LOGO_X');
    if (logo) { const w = 330, h = w * logo.h / logo.w; ctx.drawImage(logo.canvas, 30, 5, w, h); }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 25px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(15,25,55,0.9)';
    ctx.strokeText('选择季节 · SELECT EPISODE', 372, 44);
    ctx.fillStyle = '#fff6d8'; ctx.fillText('选择季节 · SELECT EPISODE', 372, 44);
    ctx.textAlign = 'right'; ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
    ctx.fillText('★ ' + this.totalSeasonsStars(), W - 30, 44);
    ctx.restore();
    const chs = SD.chapters || [];
    const n = chs.length;
    const sp = Math.min(142, (W - 190) / n);
    const cy = 372;
    for (let i = 0; i < n; i++) {
      const ch = chs[i];
      const cx = W / 2 + (i - (n - 1) / 2) * sp;
      const y = cy + Math.sin(t * 1.2 + i * 0.55) * 5;
      const hov = Math.abs(this._mx - cx) < sp * 0.46 && this._my > y - 190 && this._my < y + 190;
      let rec = 0;
      for (const lk of ch.levels) { const r = this.seasonsSave && this.seasonsSave[lk]; if (r) rec += r.stars || 0; }
      const isGold = ch.id === 's_golden';
      const spr = isGold ? Bank.getSprite('GOLDEN_EGG_1') : Bank.getSprite(ch.episodeSprite);
      ctx.save();
      // shadow under banner
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 194, sp * 0.38, 12, 0, 0, 6.2832); ctx.fill();
      if (isGold) {
        // glowing golden egg pedestal
        const glow = ctx.createRadialGradient(cx, y - 20, 8, cx, y - 20, 120);
        glow.addColorStop(0, 'rgba(255,235,130,0.55)'); glow.addColorStop(1, 'rgba(255,235,130,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, y - 20, 120, 0, 6.2832); ctx.fill();
        rrectFill(ctx, cx - 54, y - 170, 108, 340, 18, 'rgba(50,32,8,0.74)', hov ? '#ffe85a' : '#c9922a', hov ? 6 : 4);
        if (spr) { const k = (hov ? 1.9 : 1.72); drawCenter(ctx, spr, cx, y - 28, k); }
        ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 26px "Microsoft YaHei", sans-serif';
        ctx.fillText('金蛋', cx, y + 96);
        ctx.fillStyle = '#ffd47a'; ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
        ctx.fillText('隐藏关卡', cx, y + 130);
      } else if (spr) {
        const baseK = 0.76, k = baseK * (hov ? 1.07 : 1);
        const dw = spr.w * k, dh = spr.h * k;
        if (hov) { ctx.shadowColor = 'rgba(255,225,120,0.9)'; ctx.shadowBlur = 26; }
        ctx.drawImage(spr.canvas, cx - dw / 2, y - dh / 2 - (hov ? 8 : 0), dw, dh);
        ctx.shadowBlur = 0;
      }
      // progress stars under banner
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 17px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,20,45,0.9)';
      const st = '★ ' + rec + '/' + (ch.levels.length * 3);
      ctx.strokeText(st, cx, cy + 224); ctx.fillStyle = hov ? '#ffe85a' : '#ffffff'; ctx.fillText(st, cx, cy + 224);
      ctx.restore();
      this.buttons.push({ x: cx - sp * 0.47, y: cy - 178, w: sp * 0.94, h: 356, cb: () => { Sound.sfx('menu_select', 0.35); this._openSeasonsLevels(ch.id, 0); } });
    }
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
    this._classicPill(ctx, W - 122, H - 38, 172, 40, '▶ 联动篇章', () => { this._lastStoryPage = this._lastStoryPage || 0; this._openStory(this._lastStoryPage); }, { bg: '#7a3d1a', fg: '#ffe9b8', border: '#3b1e0a', fontSize: 18 });
  };
  const SEASON_DECOR = {
    theme16: ['LS_THEME_1_LEFT', 'LS_THEME_12_RIGHT'],
    theme18: ['LS_THEME_V_LEFT', 'LS_THEME_V_RIGHT'],
    theme19: ['LS_THEME_P_LEFT', 'LS_THEME_P_RIGHT'],
    theme20: ['LS_THEME_E_LEFT', 'LS_THEME_E_RIGHT'],
    theme23: ['LS_THEME_M_LEFT', 'LS_THEME_M_RIGHT'],
    theme24: ['LS_THEME_H2_LEFT', 'LS_THEME_H2_RIGHT']
  };
  const SEASON_BG_IMG = {
    theme17: 'LS_BACKGROUND', theme21: 'LS_SUMMER_BACKGROUND', theme22: 'LS_SUMMER_BACKGROUND', theme25: 'LS_XMAS_2012_BACKGROUND'
  };
  App.prototype._drawSeasonsLevels = function (ctx) {
    const t = this.time;
    const chs = SD.chapters || [];
    const ch = chs.find(c => c.id === this.seasonsChapter) || chs[0];
    const pageIdx = clamp(this.seasonsPage || 0, 0, ch.pages.length - 1);
    this.seasonsPage = pageIdx;
    const pg = ch.pages[pageIdx];
    const themeName = pg.theme || 'theme17';
    const bgSpr = SEASON_BG_IMG[themeName] ? Bank.getSprite(SEASON_BG_IMG[themeName]) : null;
    if (bgSpr) {
      coverImage(ctx, bgSpr.canvas, W, H, W / 2, H / 2, 1.02 + 0.01 * Math.sin(t * 0.3));
    } else {
      this._drawClassicBackdropMenu(ctx, themeName, t, 0.7, 0.9);
    }
    // official seasonal side decorations
    const dec = SEASON_DECOR[themeName];
    if (dec) {
      const dl = Bank.getSprite(dec[0]), dr = Bank.getSprite(dec[1]);
      if (dl) { const k = 0.98, bob = Math.sin(t * 1.1) * 4; ctx.drawImage(dl.canvas, 10 - dl.w * 0.28, H * 0.55 - dl.h * k / 2 + bob, dl.w * k, dl.h * k); }
      if (dr) { const k = 0.98, bob = Math.sin(t * 1.1 + 1.6) * 4; ctx.drawImage(dr.canvas, W - 10 - dr.w * 0.72, H * 0.53 - dr.h * k / 2 + bob, dr.w * k, dr.h * k); }
    }
    this._drawVignette(ctx, 0.45, 0.6);
    // header: episode banner emblem + title
    const em = Bank.getSprite(ch.episodeSprite);
    if (em) { const k = 0.26; ctx.drawImage(em.canvas, 26, 10, em.w * k, em.h * k); }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 27px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(15,20,40,0.9)';
    const head = ch.cn + ' · ' + ch.en + (ch.pages.length > 1 ? '  (' + (pageIdx + 1) + '/' + ch.pages.length + ')' : '');
    ctx.strokeText(head, 92, 42);
    ctx.fillStyle = '#fff6d8'; ctx.fillText(head, 92, 42);
    ctx.restore();
    const levels = pg.levels;
    const cols = pg.cols || Math.min(7, levels.length), rows = pg.rows || Math.ceil(levels.length / cols);
    const region = { x: 196, y: 150, w: W - 392, h: 456 };
    this._drawLevelTiles(ctx, levels, cols, rows, region, this.seasonsSave, (key) => this.startClassicLevel(key));
    const hasPrev = pageIdx > 0, hasNext = pageIdx + 1 < ch.pages.length;
    this._drawWorldNav(ctx, pageIdx, ch.pages.length,
      hasPrev ? () => { Sound.sfx('menu_select', 0.3); this._openSeasonsLevels(ch.id, pageIdx - 1); } : null,
      hasNext ? () => { Sound.sfx('menu_select', 0.3); this._openSeasonsLevels(ch.id, pageIdx + 1); } : null);
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._openSeasonsEpisodes(); });
    this._classicPill(ctx, W - 122, H - 38, 172, 40, '▶ 联动篇章', () => { this._lastStoryPage = this._lastStoryPage || 0; this._openStory(this._lastStoryPage); }, { bg: '#7a3d1a', fg: '#ffe9b8', border: '#3b1e0a', fontSize: 18 });
  };

  /* ------------------------------------------------------------ scene-map story screen */
  App.prototype._storyNodePositions = function (n, rows, x0, x1, y0, y1) {
    // serpentine rows: row 0 left->right, row 1 right->left, row 2 left->right ...
    const pos = [];
    const per = Math.ceil(n / rows);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / per), k = i % per;
      const cnt = (r === rows - 1) ? (n - r * per) : per;
      const dir = (r % 2 === 0) ? 1 : -1;
      const t = cnt > 1 ? (dir === 1 ? k / (cnt - 1) : 1 - k / (cnt - 1)) : 0.5;
      // align serpentine columns so row turns line up nicely
      const tx = dir === 1 ? (x0 + (x1 - x0) * (k / Math.max(1, per - 1))) : (x1 - (x1 - x0) * (k / Math.max(1, per - 1)));
      const ty = rows > 1 ? (y0 + (y1 - y0) * (r / (rows - 1))) : (y0 + y1) / 2;
      pos.push([tx, ty, r, dir]);
    }
    return pos;
  };
  App.prototype._drawStoryNode = function (ctx, st, cx, cy, r, t, idx, pr) {
    const hov = Math.hypot(this._mx - cx, this._my - cy) <= r * 1.12;
    const pulse = hov ? 1.07 : 1 + 0.012 * Math.sin(t * 2 + idx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    // drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(0, r * 0.92, r * 0.95, r * 0.28, 0, 0, 6.2832); ctx.fill();
    // outer ring colors by type
    let ringCol = '#ffe9b8', ringDark = '#7a3d1a', innerBg = '#5a9fd0';
    if (st.type === 'space') { ringCol = '#bfe6ff'; ringDark = '#1b2f8a'; innerBg = '#1a2470'; }
    else if (st.type === 'bridge') { ringCol = '#ffe24a'; ringDark = '#a3221a'; innerBg = '#e02b20'; }
    else if (st.type === 'seasons') { ringCol = '#ffd98a'; ringDark = '#7a4a12'; innerBg = '#f7e7c0'; }
    // main medallion
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832);
    ctx.fillStyle = innerBg; ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r - 7, 0, 6.2832); ctx.clip();
    if (st.type === 'classic') {
      const ic = Bank.getSprite(st.icon);
      if (ic) { ctx.fillStyle = '#fff3d4'; ctx.fillRect(-r, -r, r * 2, r * 2); drawCenter(ctx, ic, 0, r * 0.06, (r * 1.58) / Math.max(ic.w, ic.h)); }
    } else if (st.type === 'seasons') {
      const ic = Bank.getSprite(st.icon);
      if (ic) {
        ctx.fillStyle = '#fff3d4'; ctx.fillRect(-r, -r, r * 2, r * 2);
        drawCenter(ctx, ic, 0, r * 0.05, (r * 1.72) / Math.max(ic.w, ic.h));
      }
    } else if (st.type === 'space') {
      const c = st.colors || ['#8fd0ff', '#2b4fd0'];
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.1);
      g.addColorStop(0, c[0]); g.addColorStop(1, c[1]);
      ctx.fillStyle = '#141a4c'; ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,235,150,0.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.05, r * 0.3, -0.35, 0, 6.2832); ctx.stroke();
      const ic = Bank.getSprite('BIRD_RED');
      if (ic) drawCenter(ctx, ic, r * 0.02, r * 0.05, (r * 0.7) / Math.max(ic.w, ic.h));
    } else if (st.type === 'bridge') {
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#ffe24a'); g.addColorStop(1, '#e02b20');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      // comic burst spikes
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 + t * 0.3;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - 0.12) * r * 1.6, Math.sin(a - 0.12) * r * 1.6); ctx.lineTo(Math.cos(a + 0.12) * r * 1.6, Math.sin(a + 0.12) * r * 1.6); ctx.closePath(); ctx.fill();
      }
      if (st.comic === 'bridge_intro_space' || st.comic === 'bridge_finale') {
        // mini rocket/egg vector
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, -r * 0.62); ctx.bezierCurveTo(r * 0.42, -r * 0.2, r * 0.34, r * 0.35, r * 0.24, r * 0.5); ctx.lineTo(-r * 0.24, r * 0.5); ctx.bezierCurveTo(-r * 0.34, r * 0.35, -r * 0.42, -r * 0.2, 0, -r * 0.62); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3a6ea5'; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.2, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.moveTo(-r * 0.16, r * 0.5); ctx.lineTo(0, r * 0.95 + Math.sin(t * 20) * 5); ctx.lineTo(r * 0.16, r * 0.5); ctx.closePath(); ctx.fill();
      } else if (st.comic === 'bridge_seasons') {
        // seasonal wreath: colored dots in a ring
        const cols = ['#ff5a4a', '#ffd23a', '#5ad26a', '#ff9a3a'];
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          ctx.fillStyle = cols[i % 4]; ctx.strokeStyle = '#141414'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, r * 0.17, 0, 6.2832); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, 6.2832); ctx.fill(); ctx.stroke();
      } else {
        // wormhole swirl
        ctx.strokeStyle = '#8fd0ff'; ctx.lineWidth = 5;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          for (let k = 0; k <= 16; k++) { const kk = k / 16, rr = r * (0.72 - kk * 0.55), aa = t * 1.5 + i * 2.1 + kk * 4; const x = Math.cos(aa) * rr, y = Math.sin(aa) * rr; if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, 6.2832); ctx.fill();
      }
    }
    ctx.restore();
    // ink ring + highlight
    ctx.lineWidth = 7; ctx.strokeStyle = ringDark; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = ringCol; ctx.beginPath(); ctx.arc(0, 0, r - 5, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r - 10, -2.4, -1.4); ctx.stroke();
    // progress ring arc
    if (st.type !== 'bridge' && pr.pct > 0.001) {
      ctx.strokeStyle = pr.complete ? '#5ff07a' : '#ffe14a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pr.pct)); ctx.stroke();
      ctx.lineCap = 'butt';
    }
    // complete check / comic badge
    if (pr.complete) {
      ctx.fillStyle = '#3fae4a'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(r * 0.72, -r * 0.72, 15, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(r * 0.72 - 7, -r * 0.72); ctx.lineTo(r * 0.72 - 2, -r * 0.72 + 6); ctx.lineTo(r * 0.72 + 8, -r * 0.72 - 6); ctx.stroke();
    } else if (st.type === 'bridge') {
      ctx.fillStyle = '#ffe24a'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 3;
      rrectFill(ctx, -26, -r - 18, 52, 22, 6, '#ffe24a', '#141414', 3);
      ctx.fillStyle = '#141414'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 13px "Arial Black", sans-serif'; ctx.fillText('COMIC', 0, -r - 6);
    }
    ctx.restore();
    // label
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 18px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(18,10,4,0.88)';
    ctx.strokeText(st.title, cx, cy + r + 26);
    ctx.fillStyle = st.type === 'bridge' ? '#ffe24a' : '#ffffff';
    ctx.fillText(st.title, cx, cy + r + 26);
    ctx.restore();
    this.buttons.push({ x: cx - r - 8, y: cy - r - 8, w: (r + 8) * 2, h: (r + 8) * 2 + 30, cb: () => { Sound.sfx('menu_select', 0.3); this._lastStoryPage = this.storyPage || 0; this._storyOpenStage(st); } });
  };
  App.prototype._drawStory = function (ctx) {
    const t = this.time;
    const page = clamp(this.storyPage || 0, 0, STORY_PAGES.length - 1);
    this.storyPage = page;
    this._storyStages();
    // page backgrounds
    if (page === 0) {
      // piggy island fading into deep space on the right
      this._drawClassicBackdropMenu(ctx, 'theme1', t, 0.55, 0.9);
      ctx.save();
      const g = ctx.createLinearGradient(W * 0.42, 0, W * 0.6, 0);
      g.addColorStop(0, 'rgba(10,10,45,0)'); g.addColorStop(1, 'rgba(8,8,36,0.96)');
      ctx.fillStyle = g; ctx.fillRect(W * 0.42, 0, W * 0.58, H);
      ctx.restore();
      // space stars + decorative planets
      ctx.save();
      ctx.beginPath(); ctx.rect(W * 0.48, 0, W * 0.52, H); ctx.clip();
      ctx.fillStyle = 'rgba(8,8,36,0.35)'; ctx.fillRect(W * 0.48, 0, W * 0.52, H);
      window.BridgeComics.stars(ctx, W, H, t, 90, 5);
      window.BridgeComics.planet(ctx, W * 0.93, 96, 46, '#c7a8ff', '#5a2fb0', '#ffd98a');
      window.BridgeComics.planet(ctx, W * 0.78, H - 84, 34, '#a8ffd0', '#1f8a6a', null);
      ctx.restore();
      ctx.fillStyle = 'rgba(12,8,4,0.12)'; ctx.fillRect(0, 0, W, H);
    } else if (page === 1) {
      this._drawClassicBackdropMenu(ctx, 'theme1', t, 0.5, 0.9);
      // warm sunset tint over the island for a different mood from page 1
      const warm = ctx.createLinearGradient(0, 0, 0, H);
      warm.addColorStop(0, 'rgba(255,150,70,0.26)'); warm.addColorStop(0.5, 'rgba(255,190,100,0.10)'); warm.addColorStop(1, 'rgba(120,50,140,0.26)');
      ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
      // glowing sunset sun on the horizon
      const sun = ctx.createRadialGradient(W * 0.8, H * 0.5, 10, W * 0.8, H * 0.5, 190);
      sun.addColorStop(0, 'rgba(255,240,170,0.85)'); sun.addColorStop(0.4, 'rgba(255,190,90,0.45)'); sun.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(W * 0.8, H * 0.5, 190, 0, 6.2832); ctx.fill();
      // drifting clouds
      window.BridgeComics.cloud(ctx, W * 0.18 + Math.sin(t * 0.25) * 26, 150, 1.1, 0.85);
      window.BridgeComics.cloud(ctx, W * 0.56 + Math.sin(t * 0.2 + 2) * 30, 116, 0.85, 0.75);
      ctx.fillStyle = 'rgba(12,8,4,0.05)'; ctx.fillRect(0, 0, W, H);
    } else {
      // four-season collage using official Seasons backgrounds (each band shows a different focal point)
      const bands = [
        { spr: 'LS_BACKGROUND', dx: -480, dy: -330, tint: 'rgba(120,170,255,0.10)' },
        { spr: 'HALLOWEEN2011_SKY', dx: -160, dy: -92, tint: 'rgba(60,20,90,0.14)' },
        { spr: 'LS_SUMMER_BACKGROUND', dx: 160, dy: -230, tint: 'rgba(255,210,90,0.10)' },
        { spr: 'MOONCAKE_SKY', dx: 480, dy: -55, tint: 'rgba(110,30,140,0.16)' }
      ];
      const seg = W / 4;
      for (let i = 0; i < 4; i++) {
        const r = Bank.getSprite(bands[i].spr);
        ctx.save();
        // slanted comic-style band edges
        ctx.beginPath();
        const x0 = i * seg - 1 + (i > 0 ? -14 : 0), x1 = (i + 1) * seg + 1 + (i < 3 ? -14 : 0);
        ctx.moveTo(x0 + 14, 0); ctx.lineTo(x1 + 14, 0); ctx.lineTo(x1 - 2, H); ctx.lineTo(x0 - 2, H); ctx.closePath(); ctx.clip();
        if (r) {
          const sc = Math.max(W / r.w, H / r.h) * 1.0;
          const dw = r.w * sc, dh = r.h * sc;
          ctx.drawImage(r.canvas, W / 2 - dw / 2 + bands[i].dx + Math.sin(t * 0.3 + i) * 6, H / 2 - dh / 2 + bands[i].dy, dw, dh);
        } else { ctx.fillStyle = ['#dff1ff', '#2a1250', '#ffe08a', '#5a1f72'][i]; ctx.fillRect(x0 - 20, 0, seg + 40, H); }
        ctx.fillStyle = bands[i].tint; ctx.fillRect(x0 - 20, 0, seg + 40, H);
        ctx.restore();
        // ink divider line
        if (i > 0) {
          ctx.save(); ctx.strokeStyle = 'rgba(20,10,5,0.85)'; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.moveTo(i * seg + 14, 0); ctx.lineTo(i * seg - 2, H); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,240,200,0.55)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(i * seg + 20, 0); ctx.lineTo(i * seg + 4, H); ctx.stroke();
          ctx.restore();
        }
      }
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(10,10,25,0.42)'); g.addColorStop(0.3, 'rgba(10,10,25,0.1)'); g.addColorStop(0.72, 'rgba(10,10,25,0.08)'); g.addColorStop(1, 'rgba(10,10,25,0.5)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    this._drawVignette(ctx, 0.2, 0.48);
    // header
    this._drawRibbon(ctx, '联动篇章 · STORY', (page + 1) + ' / ' + STORY_PAGES.length);
    this._classicPill(ctx, W - 96, 46, 140, 42, '▶ 继续', () => this._storyContinue(), { bg: '#b3401a', bgHover: '#d0542a', fg: '#fff2cc', border: '#3b1e0a', fontSize: 19 });
    const ids = STORY_PAGES[page];
    const stages = ids.map(id => this._storyStageById[id]).filter(Boolean);
    let pos;
    if (page === 0) pos = this._storyNodePositions(stages.length, 2, 118, W - 118, 236, 474);
    else if (page === 1) pos = this._storyNodePositions(stages.length, 1, 150, W - 150, 386, 386);
    else pos = this._storyNodePositions(stages.length, 2, 150, W - 150, 240, 470);
    // path
    ctx.save();
    ctx.strokeStyle = 'rgba(255,238,180,0.85)'; ctx.lineWidth = 6; ctx.setLineDash([14, 12]); ctx.lineDashOffset = -t * 34; ctx.lineCap = 'round';
    for (let i = 0; i + 1 < pos.length; i++) {
      const a = pos[i], b = pos[i + 1];
      if (Math.abs(a[1] - b[1]) < 12 || Math.abs(a[0] - b[0]) < 24) {
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      } else {
        // row turn: curve out to the nearest side
        const right = a[2] % 2 === 0;
        const edge = right ? W - 44 : 44;
        ctx.beginPath(); ctx.moveTo(a[0], a[1] + (b[1] > a[1] ? 52 : -52));
        ctx.quadraticCurveTo(a[0], a[1] + (b[1] > a[1] ? 118 : -118), edge, (a[1] + b[1]) / 2);
        ctx.quadraticCurveTo(b[0], b[1] + (b[1] > a[1] ? -118 : 118), b[0], b[1] + (b[1] > a[1] ? -52 : 52));
        ctx.stroke();
      }
    }
    ctx.restore();
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i], p = pos[i];
      const pr = this._storyStageProgress(st);
      this._drawStoryNode(ctx, st, p[0], p[1], page === 0 ? 42 : 46, t, i, pr);
    }
    // pager + back
    const navY = H - 40;
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 68, navY, 50, page > 0 ? () => { Sound.sfx('menu_select', 0.3); this.storyPage = page - 1; } : null, { alpha: page > 0 ? 1 : 0.28, glyph: '◀' });
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 68, navY, 50, page + 1 < STORY_PAGES.length ? () => { Sound.sfx('menu_select', 0.3); this.storyPage = page + 1; } : null, { alpha: page + 1 < STORY_PAGES.length ? 1 : 0.28, glyph: '▶', flipX: true });
    ctx.save();
    for (let i = 0; i < STORY_PAGES.length; i++) {
      ctx.beginPath(); ctx.arc(W / 2 + (i - (STORY_PAGES.length - 1) / 2) * 22, navY, 7, 0, 6.2832);
      ctx.fillStyle = i === page ? '#ffe14a' : 'rgba(255,255,255,0.42)'; ctx.fill();
      ctx.strokeStyle = 'rgba(30,15,5,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.restore();
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 52, H - 46, 62, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
  };

  /* =====================================================================================
     REV4 — original English Seasons art, slideshow/codex, story chain, wheel paging, tutorial */
  const SEASON_THUMB = {
    s_trick: 'LS_PACK_THUMB_H', s_xmas: 'LS_PACK_THUMB_X', s_valentine: 'LS_PACK_THUMB_V', s_stpatrick: 'LS_PACK_THUMB_P',
    s_easter: 'LS_PACK_THUMB_E', s_summer: 'LS_PACK_THUMB_S', s_mooncake: 'LS_PACK_THUMB_M', s_hamoween: 'LS_PACK_THUMB_H2',
    s_golden: 'GOLDEN_EGG_1'
  };
  const SEASON_LOGO_BY_THEME = {
    theme16: 'MENU_LOGO_H', theme17: 'MENU_LOGO_X', theme18: 'MENU_LOGO_V', theme19: 'MENU_LOGO_P', theme20: 'MENU_LOGO_E',
    theme21: 'MENU_LOGO_S', theme22: 'MENU_LOGO_S', theme23: 'MENU_LOGO_M', theme24: 'MENU_LOGO_H2', theme25: 'MENU_LOGO_X2'
  };
  const SEASON_LOGO_BY_CH = {
    s_trick: 'MENU_LOGO_H', s_xmas: 'MENU_LOGO_X', s_valentine: 'MENU_LOGO_V', s_stpatrick: 'MENU_LOGO_P', s_easter: 'MENU_LOGO_E',
    s_summer: 'MENU_LOGO_S', s_mooncake: 'MENU_LOGO_M', s_hamoween: 'MENU_LOGO_H2', s_golden: 'MENU_LOGO_X'
  };
  const SEASON_CARD_COLOR = {
    s_trick: '#3b1e6e', s_xmas: '#2b7fc4', s_valentine: '#d4507e', s_stpatrick: '#2f8f4a', s_easter: '#e08a2c',
    s_summer: '#2a9bb8', s_mooncake: '#8a2a54', s_hamoween: '#5a2f8a', s_golden: '#b9861e'
  };
  const STORY_ORDER = ['c1', 'c2', 'c3', 'b1', 's1', 's2', 's3', 's4', 's5', 's6', 'b2', 'c4', 'c5', 'c6', 'c7', 'c8', 'b3', 'se1', 'se2', 'se3', 'se4', 'se5', 'se6', 'se7', 'se8', 'se9', 'b4'];
  const SPACE_STAGE_BY_CH = { theme1: 's1', theme2: 's2', theme3: 's3', theme4: 's4', theme5: 's5', theme6: 's6' };

  /* ---------------- bird first-show tutorial tracking (persisted) */
  App.prototype._tutLoad = function () {
    if (!this._tutSeen) {
      try { this._tutSeen = JSON.parse(localStorage.getItem('ab_bird_tutorial_seen_v1') || '{}') || {}; }
      catch (e) { this._tutSeen = {}; }
    }
    return this._tutSeen;
  };
  App.prototype._needsBirdTutorial = function (kind, defName) {
    const t = this._tutLoad();
    return !(t[kind] && t[kind][defName]);
  };
  App.prototype._markBirdTutorial = function (kind, defName) {
    const t = this._tutLoad();
    (t[kind] = t[kind] || {})[defName] = 1;
    try { localStorage.setItem('ab_bird_tutorial_seen_v1', JSON.stringify(t)); } catch (e) {}
  };

  /* ---------------- shared clean PLAY button (original-style, no CHS bitmap fonts) */
  App.prototype._drawCleanPlay = function (ctx, cx, cy, w, h, cb, c1, c2) {
    const hov = (this._mx >= cx - w / 2 && this._mx <= cx + w / 2 && this._my >= cy - h / 2 && this._my <= cy + h / 2);
    const t = this.time;
    const k = 1 + 0.028 * Math.sin(t * 2.4) + (hov ? 0.06 : 0);
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(k, k);
    rrectFill(ctx, -w / 2 + 3, -h / 2 + 8, w, h, h * 0.34, 'rgba(0,0,0,0.38)', null, 0);
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, c1 || '#ffd84a'); g.addColorStop(1, c2 || '#e8841a');
    rrectFill(ctx, -w / 2, -h / 2, w, h, h * 0.34, g, '#4a2508', 7);
    rrectFill(ctx, -w / 2 + 12, -h / 2 + 8, w - 24, h * 0.32, h * 0.16, 'rgba(255,255,255,0.30)', null, 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + Math.round(h * 0.5) + 'px "Arial Black", Impact, sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.round(h * 0.14); ctx.strokeStyle = '#4a2405';
    ctx.strokeText('PLAY', 0, 4);
    ctx.fillStyle = '#fffdf2'; ctx.fillText('PLAY', 0, 4);
    ctx.restore();
    if (cb) this.buttons.push({ x: cx - w * k / 2, y: cy - h * k / 2, w: w * k, h: h * k, cb: cb });
  };

  /* ---------------- welcome overlay override: story + codex entries top-left */
  App.prototype._drawWelcomeOverlay = function (ctx) {
    const w = this.welcome;
    if (!w) return;
    const n = w.slides.length;
    const hovPill = (cx, cy, ww, hh) => (this._mx >= cx - ww / 2 && this._mx <= cx + ww / 2 && this._my >= cy - hh / 2 && this._my <= cy + hh / 2);
    const dotY = H - 28;
    for (let i = 0; i < n; i++) {
      const cx = W / 2 + (i - (n - 1) / 2) * 34;
      const active = i === w.idx;
      const hov = Math.hypot(this._mx - cx, this._my - dotY) < 18;
      ctx.save();
      rrectFill(ctx, cx - (active ? 16 : 8) - 1, dotY - 9, (active ? 32 : 16) + 2, 18, 9, 'rgba(20,12,5,0.65)', 'rgba(255,235,190,0.6)', 2);
      rrectFill(ctx, cx - (active ? 16 : 8), dotY - 8, active ? 32 : 16, 16, 8, hov ? '#ffffff' : (active ? '#ffe14a' : 'rgba(255,255,255,0.55)'), null, 0);
      ctx.restore();
      this.buttons.push({ x: cx - 20, y: dotY - 18, w: 40, h: 36, cb: () => this._switchWelcome(i, true) });
    }
    const ay = H / 2;
    const arrow = (cx, hov, dir) => {
      ctx.save();
      ctx.fillStyle = hov ? 'rgba(20,12,5,0.72)' : 'rgba(20,12,5,0.35)';
      ctx.beginPath(); ctx.arc(cx, ay, 32, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,235,190,0.65)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - dir * 6, ay - 12); ctx.lineTo(cx + dir * 6, ay); ctx.lineTo(cx - dir * 6, ay + 12);
      ctx.stroke();
      ctx.restore();
      this.buttons.push({ x: cx - 42, y: ay - 42, w: 84, h: 84, cb: () => this._switchWelcome(w.idx + dir, true) });
    };
    arrow(52, hovPill(52, ay, 84, 84), -1);
    arrow(W - 52, hovPill(W - 52, ay, 84, 84), 1);
    // top-left: story + codex
    this._classicPill(ctx, 102, 34, 152, 42, '▶ 联动篇章', () => { if (this._openStory) this._openStory(this._lastStoryPage || 0); }, { bg: 'rgba(122,61,26,0.92)', bgHover: '#9c5326', fg: '#ffe9b8', border: 'rgba(255,225,160,0.7)', fontSize: 18 });
    this._classicPill(ctx, 234, 34, 100, 42, '图鉴', () => { Sound.sfx('menu_select', 0.3); this._openCodex('birds'); }, { bg: 'rgba(36,96,124,0.92)', bgHover: '#3f8bb0', fg: '#eaf7ff', border: 'rgba(180,230,255,0.7)', fontSize: 19 });
    // auto rotation toggle
    const txt = w.auto ? '轮播：开' : '轮播：关';
    this._classicPill(ctx, W - 86, 32, 132, 38, txt, () => { w.auto = !w.auto; w.t = 0; Sound.sfx('menu_select', 0.25); }, { bg: 'rgba(20,16,10,0.62)', bgHover: 'rgba(70,50,25,0.9)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.5)', fontSize: 16 });
  };

  /* ---------------- Seasons welcome: official original English logo + clean PLAY */
  App.prototype._drawWelcomeSeasons = function (ctx) {
    const t = this.time;
    const bg = Bank.getSprite('LS_BACKGROUND');
    if (bg) {
      const zoom = 1.0 + 0.012 * Math.sin(t * 0.35);
      coverImage(ctx, bg.canvas, W, H, W / 2 + Math.sin(t * 0.2) * 10, H / 2, zoom);
    } else {
      this._drawClassicBackdropMenu(ctx, 'theme17', t, 1, 0.86);
    }
    let g = ctx.createLinearGradient(0, 0, 0, 190);
    g.addColorStop(0, 'rgba(10,20,40,0.5)'); g.addColorStop(1, 'rgba(10,20,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 190);
    g = ctx.createLinearGradient(0, H - 130, 0, H);
    g.addColorStop(0, 'rgba(10,20,40,0)'); g.addColorStop(1, 'rgba(10,20,40,0.62)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 130, W, 130);
    if (!this._snowFlakes) {
      this._snowFlakes = [];
      for (let i = 0; i < 70; i++) this._snowFlakes.push({ x: (i * 197.3) % W, y: (i * 131.7) % H, r: 1.5 + (i % 5) * 0.7, sp: 22 + (i % 7) * 9, ph: i * 0.7 });
    }
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (const f of this._snowFlakes) {
      const y = (f.y + t * f.sp) % (H + 20) - 10;
      const x = f.x + Math.sin(t * 1.1 + f.ph) * 22;
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 2 + f.ph);
      ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
    // official original English themed logo (MENU_LOGO_X: ANGRY BIRDS SEASONS)
    const logo = Bank.getSprite('MENU_LOGO_X');
    if (logo) {
      // raw pivot of this logo is anchored near top-center; draw from its canvas bounds directly
      const lw = 620, lh = lw * logo.h / logo.w;
      ctx.drawImage(logo.canvas, W / 2 - lw / 2, 22 + Math.sin(t * 1.1) * 4, lw, lh);
    }
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 21px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(15,30,60,0.85)';
    ctx.strokeText('SEASONS 2.1.0 · 季节版', W / 2, 182);
    ctx.fillStyle = '#ffe85a'; ctx.fillText('SEASONS 2.1.0 · 季节版', W / 2, 182);
    ctx.restore();
    this._drawCleanPlay(ctx, W / 2, H * 0.667, 280, 104, () => { Sound.sfx('menu_select', 0.35); this._openSeasonsEpisodes(); }, '#ffd84a', '#e8841a');
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.font = 'bold 15px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,30,60,0.6)';
    const foot = 'Angry Birds Seasons 2.1.0 (Original)  ★ ' + this.totalSeasonsStars();
    ctx.strokeText(foot, 22, H - 10); ctx.fillText(foot, 22, H - 10);
    ctx.restore();
  };

  /* ---------------- Seasons episode select: original LS_PACK_THUMB art cards */
  App.prototype._drawSeasonsEpisodes = function (ctx) {
    const t = this.time;
    const bg = Bank.getSprite('LS_BACKGROUND');
    if (bg) coverImage(ctx, bg.canvas, W, H, W / 2, H / 2, 1.04 + 0.01 * Math.sin(t * 0.3));
    else this._drawClassicBackdropMenu(ctx, 'theme17', t, 0.9, 0.86);
    ctx.fillStyle = 'rgba(10,18,38,0.5)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.55, 0.62);
    // original English logo small header
    const logo = Bank.getSprite('MENU_LOGO_X');
    if (logo) { const w = 290, h = w * logo.h / logo.w; ctx.drawImage(logo.canvas, 28, 8, w, h); }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 24px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(12,20,45,0.9)';
    ctx.strokeText('SELECT EPISODE · 选择季节', 338, 44);
    ctx.fillStyle = '#fff6d8'; ctx.fillText('SELECT EPISODE · 选择季节', 338, 44);
    ctx.textAlign = 'right'; ctx.font = 'bold 19px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
    ctx.fillText('★ ' + this.totalSeasonsStars(), W - 28, 44);
    ctx.restore();
    const chs = SD.chapters || [];
    const cols = 5, rows = 2, cw = 228, chh = 238, gx = 14, gy = 16;
    const x0 = (W - (cols * cw + (cols - 1) * gx)) / 2, y0 = 104;
    for (let i = 0; i < chs.length && i < cols * rows; i++) {
      const ch = chs[i];
      const col = i % cols, row = (i / cols) | 0;
      const x = x0 + col * (cw + gx), y = y0 + row * (chh + gy) + Math.sin(t * 1.2 + i * 0.6) * 2.5;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      const base = SEASON_CARD_COLOR[ch.id] || '#2b6f8e';
      let rec = 0;
      for (const lk of ch.levels) { const r = this.seasonsSave && this.seasonsSave[lk]; if (r) rec += r.stars || 0; }
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.045 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      rrectFill(ctx, 6, 8, cw, chh, 20, 'rgba(0,0,0,0.38)', null, 0);
      rrectFill(ctx, 0, 0, cw, chh, 20, '#6d3a16', '#2e1606', 6);
      const g = ctx.createLinearGradient(0, 8, 0, chh - 8);
      g.addColorStop(0, '#fff7e4'); g.addColorStop(1, '#f3dfb8');
      rrectFill(ctx, 8, 8, cw - 16, chh - 16, 14, g, hov ? '#ffe85a' : 'rgba(255,230,170,0.4)', hov ? 5 : 3);
      // colored art backdrop with sun rays
      ctx.save();
      rrect(ctx, 18, 18, cw - 36, 132, 12); ctx.clip();
      const bgG = ctx.createLinearGradient(0, 18, 0, 150);
      bgG.addColorStop(0, base); bgG.addColorStop(1, 'rgba(255,255,255,0.35)');
      ctx.fillStyle = bgG; ctx.fillRect(18, 18, cw - 36, 132);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      for (let s = 0; s < 12; s++) {
        ctx.save(); ctx.translate(cw / 2, 86); ctx.rotate(s * Math.PI / 6 + t * 0.12);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(190, -18); ctx.lineTo(190, 18); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      const isGold = ch.id === 's_golden';
      const sprName = SEASON_THUMB[ch.id] || (isGold ? 'GOLDEN_EGG_1' : 'LS_PACK_THUMB_X');
      const spr = Bank.getSprite(sprName);
      if (spr) {
        if (isGold) {
          const gl = ctx.createRadialGradient(cw / 2, 84, 6, cw / 2, 84, 74);
          gl.addColorStop(0, 'rgba(255,240,140,0.9)'); gl.addColorStop(1, 'rgba(255,240,140,0)');
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cw / 2, 84, 74, 0, 6.2832); ctx.fill();
        }
        const sc = Math.min(186 / spr.w, 122 / spr.h) * (hov ? 1.06 : 1);
        ctx.drawImage(spr.canvas, cw / 2 - spr.w * sc / 2, 84 - spr.h * sc / 2, spr.w * sc, spr.h * sc);
      }
      ctx.restore();
      // titles (clean typography, original English name + small CN)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 20px "Arial Black", Impact, "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(45,25,8,0.9)';
      let en = ch.en || ch.id;
      if (en.length > 19) { ctx.font = '900 16px "Arial Black", Impact, sans-serif'; }
      ctx.strokeText(en, cw / 2, 170); ctx.fillStyle = '#4a2a0c'; ctx.fillText(en, cw / 2, 170);
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#8a5a2a'; ctx.fillText(ch.cn + ' · ' + ch.sub, cw / 2, 192);
      // progress stars
      const total = ch.levels.length * 3;
      rrectFill(ctx, 30, 208, cw - 60, 10, 5, 'rgba(90,50,20,0.25)', null, 0);
      if (rec > 0 && total > 0) rrectFill(ctx, 30, 208, Math.max(8, (cw - 60) * rec / total), 10, 5, '#ffc22e', null, 0);
      ctx.font = '900 14px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#7a4a12'; ctx.fillText('★ ' + rec + '/' + total + '  ·  ' + ch.levels.length + ' LEVELS', cw / 2, 226);
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => { Sound.sfx('menu_select', 0.35); this._openSeasonsLevels(ch.id, 0); } });
    }
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
    this._codexStoryPills(ctx);
  };

  /* ---------------- Seasons level select: original English logo header, official themes */
  App.prototype._drawSeasonsLevels = function (ctx) {
    const t = this.time;
    const chs = SD.chapters || [];
    const ch = chs.find(c => c.id === this.seasonsChapter) || chs[0];
    const pageIdx = clamp(this.seasonsPage || 0, 0, ch.pages.length - 1);
    this.seasonsPage = pageIdx;
    const pg = ch.pages[pageIdx];
    const themeName = pg.theme || 'theme17';
    const bgSpr = SEASON_BG_IMG[themeName] ? Bank.getSprite(SEASON_BG_IMG[themeName]) : null;
    if (bgSpr) coverImage(ctx, bgSpr.canvas, W, H, W / 2, H / 2, 1.02 + 0.01 * Math.sin(t * 0.3));
    else this._drawClassicBackdropMenu(ctx, themeName, t, 0.7, 0.9);
    const dec = SEASON_DECOR[themeName];
    if (dec) {
      const dl = Bank.getSprite(dec[0]), dr = Bank.getSprite(dec[1]);
      if (dl) { const k = 0.98, bob = Math.sin(t * 1.1) * 4; ctx.drawImage(dl.canvas, 10 - dl.w * 0.28, H * 0.55 - dl.h * k / 2 + bob, dl.w * k, dl.h * k); }
      if (dr) { const k = 0.98, bob = Math.sin(t * 1.1 + 1.6) * 4; ctx.drawImage(dr.canvas, W - 10 - dr.w * 0.72, H * 0.53 - dr.h * k / 2 + bob, dr.w * k, dr.h * k); }
    }
    this._drawVignette(ctx, 0.42, 0.6);
    // header: official English themed logo small + clean line (no CHS bitmap emblem)
    const logoName = SEASON_LOGO_BY_THEME[themeName] || SEASON_LOGO_BY_CH[ch.id];
    const logo = logoName ? Bank.getSprite(logoName) : null;
    let tx = 28;
    if (logo) {
      const lh = 54, lw = Math.min(260, lh * logo.w / logo.h);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 8;
      ctx.drawImage(logo.canvas, 24, 6, lw, lh);
      ctx.restore();
      tx = 24 + lw + 14;
    }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(15,20,40,0.9)';
    const head = ch.en + ' · ' + ch.cn + (ch.pages.length > 1 ? '  (' + (pageIdx + 1) + '/' + ch.pages.length + ')' : '');
    ctx.strokeText(head, tx, 34);
    ctx.fillStyle = '#fff6d8'; ctx.fillText(head, tx, 34);
    ctx.restore();
    const levels = pg.levels;
    const cols = pg.cols || Math.min(7, levels.length), rows = pg.rows || Math.ceil(levels.length / cols);
    const region = { x: 196, y: 150, w: W - 392, h: 456 };
    this._drawLevelTiles(ctx, levels, cols, rows, region, this.seasonsSave, (key) => this.startClassicLevel(key));
    const hasPrev = pageIdx > 0, hasNext = pageIdx + 1 < ch.pages.length;
    this._drawWorldNav(ctx, pageIdx, ch.pages.length,
      hasPrev ? () => { Sound.sfx('menu_select', 0.3); this._openSeasonsLevels(ch.id, pageIdx - 1); } : null,
      hasNext ? () => { Sound.sfx('menu_select', 0.3); this._openSeasonsLevels(ch.id, pageIdx + 1); } : null);
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._openSeasonsEpisodes(); });
    this._codexStoryPills(ctx);
  };

  /* ---------------- codex + story small buttons used by sub screens */
  App.prototype._codexStoryPills = function (ctx, atTop) {
    const y = atTop ? 34 : H - 38;
    this._classicPill(ctx, W - 206, y, 104, 40, '图鉴', () => { Sound.sfx('menu_select', 0.3); this._openCodex('birds'); }, { bg: '#245f7c', bgHover: '#3f8bb0', fg: '#eaf7ff', border: '#123746', fontSize: 18 });
    this._classicPill(ctx, W - 94, y, 124, 40, '▶ 联动', () => { this._lastStoryPage = this._lastStoryPage || 0; this._openStory(this._lastStoryPage); }, { bg: '#7a3d1a', fg: '#ffe9b8', border: '#3b1e0a', fontSize: 18 });
  };

  /* ---------------- story chain wiring */
  App.prototype._storyPageOf = function (id) {
    for (let i = 0; i < STORY_PAGES.length; i++) if (STORY_PAGES[i].indexOf(id) >= 0) return i;
    return 0;
  };
  App.prototype._stageIdOfChapter = function (kind, ch) {
    if (!ch) return null;
    if (kind === 'classic') return 'c' + ch.ep;
    if (kind === 'seasons') { const i = (SD.chapters || []).indexOf(ch); return i >= 0 ? 'se' + (i + 1) : null; }
    if (kind === 'space') return SPACE_STAGE_BY_CH[ch.id] || null;
    return null;
  };
  App.prototype._storyChainNext = function (curId) {
    this._storyStages();
    const idx = STORY_ORDER.indexOf(curId);
    const nextId = idx >= 0 ? STORY_ORDER[idx + 1] : null;
    if (!nextId) { this.storyFlow = false; this._openStory(2); return; }
    const st = this._storyStageById[nextId];
    if (st && st.type === 'bridge') {
      this.storyFlow = true;
      this._lastStoryPage = this._storyPageOf(nextId);
      this.playBridge(st.comic, () => {
        const after = STORY_ORDER[STORY_ORDER.indexOf(nextId) + 1];
        if (after) this._storyEnterStage(after);
        else { this.storyFlow = false; this._openStory(this._storyPageOf(nextId)); }
      });
      return;
    }
    this._storyEnterStage(nextId);
  };
  App.prototype._storyEnterStage = function (id) {
    this._storyStages();
    const st = this._storyStageById[id];
    if (!st) { this.storyFlow = false; this._openStory(0); return; }
    this.storyFlow = true;
    if (st.type === 'classic' || st.type === 'seasons') {
      const kind = st.type;
      this._setDataset(kind);
      const lv = st.ch.pages[0] && st.ch.pages[0].levels[0];
      if (lv) this.startClassicLevel(lv.key); else { this.storyFlow = false; this._openStory(this._storyPageOf(id)); }
    } else if (st.type === 'space') {
      this._setDataset('space');
      const ch = (D.chapters || []).find(c => c.id === st.chId);
      if (ch) { this.chapterId = ch.id; this.storyFlow = true; this._continueAfter(ch, -1); }
      else { this.storyFlow = false; this._openStory(this._storyPageOf(id)); }
    } else if (st.type === 'bridge') {
      this._storyChainNext(id);
    }
  };

  const _origOpenClassicLevels = App.prototype._openClassicLevels;
  App.prototype._openClassicLevels = function (chId, pageIdx, fromStory) {
    _origOpenClassicLevels.call(this, chId, pageIdx);
    if (typeof fromStory === 'boolean') this.storyFlow = fromStory;
  };
  const _origOpenSeasonsLevels = App.prototype._openSeasonsLevels;
  App.prototype._openSeasonsLevels = function (chId, pageIdx, fromStory) {
    _origOpenSeasonsLevels.call(this, chId, pageIdx);
    if (typeof fromStory === 'boolean') this.storyFlow = fromStory;
  };
  const _origOpenClassicEpisodes = App.prototype._openClassicEpisodes;
  App.prototype._openClassicEpisodes = function () { _origOpenClassicEpisodes.call(this); this.storyFlow = false; };
  const _origOpenSeasonsEpisodes = App.prototype._openSeasonsEpisodes;
  App.prototype._openSeasonsEpisodes = function () { _origOpenSeasonsEpisodes.call(this); this.storyFlow = false; };
  const _origOpenStory = App.prototype._openStory;
  App.prototype._openStory = function (page) { this.storyFlow = false; _origOpenStory.call(this, page); };
  const _origBackToClassicLevels = App.prototype.backToClassicLevels;
  App.prototype.backToClassicLevels = function () { this.storyFlow = false; _origBackToClassicLevels.call(this); };
  App.prototype._storyOpenStage = function (st) {
    if (!st) return;
    this._lastStoryPage = this.storyPage || 0;
    if (st.type === 'bridge') {
      this.storyFlow = false;
      const pg = this.storyPage || 0;
      this.playBridge(st.comic, () => this._openStory(this._storyPageOf(st.id)));
      return;
    }
    if (st.type === 'classic') { this._openClassicLevels(st.ch.id, 0, true); return; }
    if (st.type === 'seasons') { this._openSeasonsLevels(st.ch.id, 0, true); return; }
    if (st.type === 'space') { this._openLevels(st.chId, true); return; }
  };
  App.prototype._storyContinue = function () {
    this._storyStages();
    let target = null;
    for (const id of STORY_ORDER) {
      const st = this._storyStageById[id];
      if (st && !this._storyStageProgress(st).complete) { target = st; break; }
    }
    if (!target) {
      const list = STORY_ORDER.map(id => this._storyStageById[id]).filter(Boolean);
      target = list[list.length - 1];
    }
    this.storyPage = this._storyPageOf(target.id);
    this._storyOpenStage(target);
  };
  App.prototype.nextClassicLevel = function (key) {
    const meta = this.classicLevelMeta(key);
    const atEnd = meta && meta.chapter && meta.page && (meta.idx + 1 >= meta.page.levels.length) && (meta.pageIdx + 1 >= meta.chapter.pages.length);
    const go = () => {
      if (this.storyFlow && atEnd && meta.chapter && this._storyChainNext) {
        const sid = this._stageIdOfChapter(meta.kind, meta.chapter);
        if (sid) { this._storyChainNext(sid); return; }
      }
      if (meta && meta.nextKey) this.startClassicLevel(meta.nextKey, { skipIntro: true });
      else this.backToClassicLevels();
    };
    if (meta && meta.kind === 'classic' && meta.clear) { this.playClassicCutscene(meta.clear, go); return; }
    go();
  };

  /* ---------------- mouse wheel paging helpers */
  App.prototype._flipStory = function (dir) {
    const p = (this.storyPage || 0) + dir;
    if (p < 0 || p >= STORY_PAGES.length) return;
    this.storyPage = p; Sound.sfx('menu_select', 0.25);
  };
  App.prototype._flipClassicLevels = function (dir) {
    const chs = window.CLASSIC_DATA.chapters;
    const ch = chs.find(c => c.id === this.classicChapter) || chs[0];
    const pi = clamp(this.classicPage || 0, 0, ch.pages.length - 1), ni = pi + dir, ci = chs.indexOf(ch);
    Sound.sfx('menu_select', 0.22);
    if (ni < 0) { if (ci > 0) { const pv = chs[ci - 1]; this._openClassicLevels(pv.id, pv.pages.length - 1); } return; }
    if (ni >= ch.pages.length) { if (ci + 1 < chs.length) this._openClassicLevels(chs[ci + 1].id, 0); return; }
    this._openClassicLevels(ch.id, ni);
  };
  App.prototype._flipSeasonsLevels = function (dir) {
    const chs = SD.chapters || [];
    const ch = chs.find(c => c.id === this.seasonsChapter) || chs[0];
    const pi = clamp(this.seasonsPage || 0, 0, ch.pages.length - 1), ni = pi + dir, ci = chs.indexOf(ch);
    Sound.sfx('menu_select', 0.22);
    if (ni < 0) { if (ci > 0) { const pv = chs[ci - 1]; this._openSeasonsLevels(pv.id, pv.pages.length - 1); } return; }
    if (ni >= ch.pages.length) { if (ci + 1 < chs.length) this._openSeasonsLevels(chs[ci + 1].id, 0); return; }
    this._openSeasonsLevels(ch.id, ni);
  };
  App.prototype._bridgeWheel = function (dir) {
    const b = this.bridge;
    if (!b) return;
    if (dir > 0) { this._advanceStoryOverlay(); return; }
    if (b.guard > 0 || b.page <= 0) return;
    b.page--; b.t = 0; Sound.sfx('menu_back', 0.25);
  };

  /* ---------------- codex (birds & pigs encyclopedia) */
  const CODEX_BIRDS = [
    { key: 'RedBird', kind: 'classic', sprite: 'BIRD_RED', cn: '红鸟', en: 'RED', tag: '冲击波', tut: 'TUTORIAL_RED', desc: '最可靠的主力。经典版直线飞行；季节版点击可发出战吼。' },
    { key: 'SmallBlueBird', kind: 'classic', sprite: 'BIRD_BLUE', cn: '蓝弟弟', en: 'THE BLUES', tag: '一分为三', tut: 'TUTORIAL_BLUE', desc: '飞行中点击分裂成三只，对冰块和玻璃特别有效。' },
    { key: 'YellowBird', kind: 'classic', sprite: 'BIRD_YELLOW', cn: '飞镖黄', en: 'CHUCK', tag: '极速冲刺', tut: 'TUTORIAL_YELLOW', desc: '点击瞬间沿飞行方向冲刺加速，撞碎木头。' },
    { key: 'BlackBird', kind: 'classic', sprite: 'BIRD_GREY', cn: '炸弹黑', en: 'BOMB', tag: '爆炸', tut: 'TUTORIAL_BLACK', desc: '点击立即引爆；撞击后引信 1.5 秒自动爆炸，炸飞一片。' },
    { key: 'BasicBird2', kind: 'classic', sprite: 'BIRD_GREEN', cn: '白鸟玛蒂尔达', en: 'MATILDA', tag: '投蛋', tut: 'TUTORIAL_WHITE', desc: '点击投下一枚会爆炸的蛋，自己轻微前冲抬起。' },
    { key: 'BoomerangBird', kind: 'classic', sprite: 'BIRD_BOOMERANG', cn: '回旋镖哈尔', en: 'HAL', tag: '回旋', tut: 'TUTORIAL_BOOMERANG', desc: '点击后掉头回旋飞回，在空中旋转，可攻击身后的目标。' },
    { key: 'RedBigBird', kind: 'classic', sprite: 'BIRD_BIG_BROTHER', cn: '大红泰伦斯', en: 'TERENCE', tag: '蛮力', tut: 'TUTORIAL_BIG_BROTHER', desc: '体型巨大、重量惊人，撞击威力极高，点击发出冲击波。' },
    { key: 'GlobeBird', kind: 'classic', sprite: 'BIRD_PUFFER_1', cn: '橙鸟泡泡', en: 'BUBBLES', tag: '充气爆破', tut: 'TUTORIAL_PUFFER', desc: '点击充气膨胀，再点一次爆裂，把周围的猪和方块震开。' },
    { key: 'PinkBird', kind: 'seasons', sprite: 'BIRD_PINK', cn: '粉鸟史黛拉', en: 'STELLA', tag: '泡泡', tut: null, desc: '季节版伙伴。点击释放泡泡，让附近的猪和方块漂浮起来。' },
    { key: 'LaserBird', kind: 'space', sprite: 'BIRD_SPACE_LAZER_NORMAL', cn: '激光绿', en: 'LAZER', tag: '激光冲刺', tut: null, desc: '太空版伙伴。点击后朝点击方向高速冲刺。' },
    { key: 'IceBird', kind: 'space', sprite: 'BIRD_SPACE_ICE_NORMAL', cn: '寒冰蓝', en: 'ICE', tag: '寒冰爆破', tut: null, desc: '太空版伙伴。点击引爆寒气，冻结并粉碎周围的物体。' },
    { key: 'BirdAntennaEgg', kind: 'space', sprite: 'ANTENNA_EGG_SPACE', cn: '机械蛋', en: 'SPACE EGG', tag: '爆破', tut: null, desc: '太空版特殊机械蛋，点击触发强力爆炸。' }
  ];
  const CODEX_PIGS = [
    { key: 'SmallPiglette', kind: 'classic', sprite: 'PIGLETTE_SMALL_01', cn: '小猪', en: 'SMALL PIG', hp: 4, score: 5000, desc: '最常见的小猪，轻轻一碰就会爆开。' },
    { key: 'MediumPiglette', kind: 'classic', sprite: 'PIGLETTE_MEDIUM_01', cn: '中猪', en: 'MEDIUM PIG', hp: 10, score: 5000, desc: '需要更重的撞击才能消灭。' },
    { key: 'LargePiglette', kind: 'classic', sprite: 'PIGLETTE_BIG_01', cn: '大猪', en: 'LARGE PIG', hp: 20, score: 5000, desc: '皮糙肉厚，适合用爆炸或重物解决。' },
    { key: 'HelmetPiglette', kind: 'classic', sprite: 'PIGLETTE_HELMET_01', cn: '头盔猪', en: 'HELMET PIG', hp: 15, score: 5000, desc: '戴着金属头盔，能抵挡轻击，怕爆炸和重压。' },
    { key: 'GrandpaPiglette', kind: 'classic', sprite: 'PIGLETTE_GRANDPA_01', cn: '猪爷爷', en: 'GRANDPA PIG', hp: 30, score: 5000, desc: '年纪大胡子长，血量很厚，需要连续重击。' },
    { key: 'KingPiglette', kind: 'classic', sprite: 'PIGLETTE_KING_01', cn: '猪国王', en: 'KING PIG', hp: 100, score: 5000, desc: '猪猪们的首领，血量极高，用爆炸集中招呼它。' },
    { key: 'PIG_MOUSTACHE', kind: 'space', sprite: 'PIG_MOUSTACHE_DEFAULT', cn: '胡子猪', en: 'MOUSTACHE PIG', hp: 30, score: 5000, desc: '太空版胡子猪，皮实耐打。' },
    { key: 'PIG_FATTY', kind: 'space', sprite: 'PIG_FATTY_DEFAULT', cn: '巨型猪', en: 'FATTY PIG', hp: 100, score: 5000, desc: '太空版的大块头 Boss 猪，血量高达 100。' },
    { key: 'PIG_MIRROR', kind: 'space', sprite: 'PIG_MIRROR_DEFAULT', cn: '镜面猪', en: 'MIRROR PIG', hp: 25, score: 5000, desc: '太空版特殊猪猪，藏在镜面方块里。' },
    { key: 'PIG_KING', kind: 'space', sprite: 'PIG_KING_DEFAULT', cn: '太空猪王', en: 'SPACE KING', hp: 100, score: 5000, desc: '太空版猪王，坐镇要塞的最终目标。' }
  ];
  App.prototype._codexList = function () { return this.codexTab === 'pigs' ? CODEX_PIGS : CODEX_BIRDS; };
  App.prototype._openCodex = function (tab) {
    this.codexFrom = this.screen;
    this._setDataset('classic');
    window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic(); Sound.playMusic('title_theme');
    this.screen = 'codex';
    this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this.codexTab = (tab === 'pigs') ? 'pigs' : 'birds';
    this.codexPage = 0; this.codexTutorial = null;
    this._fadeIn();
  };
  App.prototype._codexBack = function () {
    if (this.codexTutorial) { this.codexTutorial = null; Sound.sfx('menu_back', 0.25); return; }
    const from = this.codexFrom || 'menu';
    if (from === 'c_episodes' || from === 'c_levels') this._openClassicEpisodes();
    else if (from === 's_episodes' || from === 's_levels') this._openSeasonsEpisodes();
    else if (from === 'story') this._openStory(this._storyPage || 0);
    else if (from === 'episodes' || from === 'levels') this._openEpisodes(null);
    else this.showMenu();
  };
  App.prototype._codexFlip = function (dir) {
    if (this.codexTutorial) return;
    const list = this._codexList();
    const pages = Math.max(1, Math.ceil(list.length / 8));
    const np = (this.codexPage + dir + pages) % pages;
    if (np !== this.codexPage) { this.codexPage = np; Sound.sfx('menu_select', 0.22); }
  };
  App.prototype._codexArt = function (ctx, kind, name, cx, cy, maxW, maxH, ang) {
    const prev = Bank.mode;
    if (kind && kind !== prev) Bank.setMode(kind);
    const r = Bank.getSprite(name);
    if (r) {
      const k = Math.min(maxW / r.w, maxH / r.h);
      ctx.save(); ctx.translate(cx, cy); if (ang) ctx.rotate(ang);
      ctx.drawImage(r.canvas, -r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k);
      ctx.restore();
    }
    if (Bank.mode !== prev) Bank.setMode(prev);
  };
  App.prototype._drawTutorialPanel = function (ctx, comp, t, scaleBoost) {
    const r = Bank.getSprite(comp);
    if (!r) return;
    const k = clamp((t || 0) / 0.22, 0, 1), ease = 1 - Math.pow(1 - k, 3);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,' + (0.55 * k) + ')'; ctx.fillRect(0, 0, W, H);
    const maxW = 860, maxH = 470;
    const sc = Math.min(maxW / r.w, maxH / r.h) * (scaleBoost || 1);
    const dw = r.w * sc, dh = r.h * sc;
    const pw = dw + 76, ph = dh + 136;
    const px = (W - pw) / 2, py = (H - ph) / 2 - 8;
    ctx.translate(W / 2, H / 2); const pk = 0.84 + 0.16 * ease; ctx.scale(pk, pk); ctx.translate(-W / 2, -H / 2);
    ctx.beginPath(); rrect(ctx, px + 8, py + 10, pw, ph, 26); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    ctx.beginPath(); rrect(ctx, px, py, pw, ph, 26); ctx.fillStyle = '#8b4f1c'; ctx.fill(); ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 7; ctx.stroke();
    ctx.beginPath(); rrect(ctx, px + 16, py + 16, pw - 32, ph - 32, 16); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = 'rgba(90,50,15,0.55)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.drawImage(r.canvas, W / 2 - dw / 2, py + 34, dw, dh);
    const ok = Bank.getSprite('TUTORIAL_OK');
    const bob = Math.sin(this.time * 5) * 3;
    if (ok) { const oks = 0.72; ctx.drawImage(ok.canvas, px + pw - ok.w * oks - 22, py + ph - ok.h * oks - 18 + bob, ok.w * oks, ok.h * oks); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 17px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(90,50,15,0.72)';
    ctx.fillText('CLICK / SPACE', W / 2, py + ph - 40);
    ctx.restore();
  };
  App.prototype._drawCodex = function (ctx) {
    const t = this.time;
    this._drawClassicBackdropMenu(ctx, 'theme1', t, 0.6, 0.88);
    ctx.fillStyle = 'rgba(18,12,6,0.42)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.5, 0.55);
    this._drawRibbon(ctx, '图鉴 · CODEX', this.codexTab === 'pigs' ? '猪猪百科' : '小鸟百科');
    // tabs top-right
    const tabY = 47;
    const tabBtn = (cx, label, key) => {
      const active = this.codexTab === key;
      const hov = Math.abs(this._mx - cx) < 62 && Math.abs(this._my - tabY) < 24;
      rrectFill(ctx, cx - 58 + 2, tabY - 20 + 4, 116, 40, 20, 'rgba(0,0,0,0.3)', null, 0);
      rrectFill(ctx, cx - 58, tabY - 20, 116, 40, 20, active ? '#ffd23a' : (hov ? '#8a5a2a' : '#6d3a16'), '#3b1e0a', 4);
      ctx.fillStyle = active ? '#4a2405' : '#ffe9b8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 20px "Microsoft YaHei", "Arial Black", sans-serif';
      ctx.fillText(label, cx, tabY + 1);
      if (!this.codexTutorial) this.buttons.push({ x: cx - 62, y: tabY - 24, w: 124, h: 48, cb: () => { this.codexTab = key; this.codexPage = 0; Sound.sfx('menu_select', 0.3); } });
    };
    tabBtn(W - 320, '小鸟', 'birds');
    tabBtn(W - 190, '猪猪', 'pigs');
    const list = this._codexList();
    const pages = Math.max(1, Math.ceil(list.length / 8));
    const page = clamp(this.codexPage, 0, pages - 1); this.codexPage = page;
    const cols = 4, cw = 272, chh = 264, gx = 18, gy = 12;
    const x0 = (W - (cols * cw + (cols - 1) * gx)) / 2, y0 = 88;
    for (let i = 0; i < 8; i++) {
      const item = list[page * 8 + i];
      if (!item) break;
      const col = i % cols, row = (i / cols) | 0;
      const x = x0 + col * (cw + gx), y = y0 + row * (chh + gy) + Math.sin(t * 1.3 + i * 0.7) * 2;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.035 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      rrectFill(ctx, 6, 8, cw, chh, 20, 'rgba(0,0,0,0.36)', null, 0);
      rrectFill(ctx, 0, 0, cw, chh, 20, '#6d3a16', '#2e1606', 6);
      const g = ctx.createLinearGradient(0, 8, 0, chh - 8); g.addColorStop(0, '#fff8e8'); g.addColorStop(1, '#f3e0bb');
      rrectFill(ctx, 8, 8, cw - 16, chh - 16, 14, g, hov ? '#ffe85a' : 'rgba(255,230,170,0.4)', hov ? 5 : 3);
      // art stage
      ctx.save();
      rrect(ctx, 18, 16, cw - 36, 116, 12); ctx.clip();
      const stageCol = item.kind === 'space' ? '#1a2470' : (item.kind === 'seasons' ? '#2c7fa8' : '#4b9fd0');
      const ag = ctx.createLinearGradient(0, 16, 0, 132); ag.addColorStop(0, stageCol); ag.addColorStop(1, 'rgba(255,255,255,0.4)');
      ctx.fillStyle = ag; ctx.fillRect(18, 16, cw - 36, 116);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      for (let s = 0; s < 10; s++) { ctx.save(); ctx.translate(cw / 2, 74); ctx.rotate(s * Math.PI / 5 + t * 0.1); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(200, -16); ctx.lineTo(200, 16); ctx.closePath(); ctx.fill(); ctx.restore(); }
      // soft platform
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(cw / 2, 124, 62, 10, 0, 0, 6.2832); ctx.fill();
      if (item.kind === 'space') { ctx.fillStyle = '#fff'; for (let s = 0; s < 14; s++) { const sx = (s * 73 + 17) % (cw - 40) + 20, sy = (s * 41 + 9) % 104 + 22; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t * 2 + s); ctx.beginPath(); ctx.arc(sx, sy, 1.5, 0, 6.2832); ctx.fill(); } ctx.globalAlpha = 1; }
      this._codexArt(ctx, item.kind, item.sprite, cw / 2, 74, 150, 98, item.kind === 'classic' && item.key === 'BoomerangBird' ? 0 : 0);
      ctx.restore();
      // name row
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 25px "Microsoft YaHei", "Arial Black", sans-serif';
      ctx.fillStyle = '#4a2a0c'; ctx.fillText(item.cn, 22, 158);
      ctx.font = '900 14px "Arial Black", sans-serif'; ctx.fillStyle = '#a36a2a';
      ctx.fillText(item.en, 22, 182);
      // tag / stats pill
      const info = item.tag || ('耐久 ' + item.hp);
      ctx.font = '900 15px "Microsoft YaHei", sans-serif';
      const iw = Math.max(64, ctx.measureText(info).width + 22);
      rrectFill(ctx, cw - iw - 18, 145, iw, 28, 14, item.tag ? '#e07a1c' : '#3f8f3a', 'rgba(40,20,5,0.75)', 2.5);
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(info, cw - iw / 2 - 18, 160);
      // description (2 lines)
      ctx.textAlign = 'left'; ctx.font = '16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#5a4220';
      const lines = wrapLines(ctx, item.desc, cw - 44);
      lines.slice(0, 2).forEach((ln, li) => ctx.fillText(ln, 22, 202 + li * 21));
      if (item.score) {
        ctx.textAlign = 'right'; ctx.font = '900 13px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a36a2a';
        ctx.fillText('★ ' + item.score, cw - 20, 182);
      }
      if (item.tut) {
        ctx.textAlign = 'right'; ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(163,106,42,0.9)';
        ctx.fillText('点击查看首次展示图 ▶', cw - 16, chh - 18);
      }
      ctx.restore();
      if (!this.codexTutorial) {
        this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => {
          if (item.tut && Bank.has(item.tut)) { this.codexTutorial = { comp: item.tut, t: 0 }; Sound.sfx('menu_select', 0.3); }
          else Sound.sfx('menu_select', 0.25);
        } });
      }
    }
    if (!this.codexTutorial) {
      // pager
      if (pages > 1) {
        const navY = H - 34;
        this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 52, navY, 40, () => this._codexFlip(-1), { glyph: '◀' });
        this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 52, navY, 40, () => this._codexFlip(1), { glyph: '▶', flipX: true });
        ctx.save();
        for (let i = 0; i < pages; i++) {
          ctx.beginPath(); ctx.arc(W / 2 + (i - (pages - 1) / 2) * 18, navY, 6, 0, 6.2832);
          ctx.fillStyle = i === page ? '#ffe14a' : 'rgba(255,255,255,0.45)'; ctx.fill();
          ctx.strokeStyle = 'rgba(40,20,5,0.85)'; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.restore();
      }
      this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._codexBack(); });
    } else {
      this._drawTutorialPanel(ctx, this.codexTutorial.comp, this.codexTutorial.t, 1);
      this.buttons = [{ x: 0, y: 0, w: W, h: H, cb: () => { if (this.codexTutorial && this.codexTutorial.t > 0.22) { this.codexTutorial = null; Sound.sfx('menu_select', 0.3); } } }];
    }
  };

  // story screen: add codex entry pill next to continue
  const _origDrawStory = App.prototype._drawStory;
  App.prototype._drawStory = function (ctx) {
    _origDrawStory.call(this, ctx);
    this._classicPill(ctx, W - 248, 46, 104, 42, '图鉴', () => { Sound.sfx('menu_select', 0.3); this._openCodex('birds'); }, { bg: 'rgba(36,96,124,0.92)', bgHover: '#3f8bb0', fg: '#eaf7ff', border: 'rgba(180,230,255,0.7)', fontSize: 19 });
  };

})();
