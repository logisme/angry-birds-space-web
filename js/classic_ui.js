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
    ['se1', 'se2', 'se3', 'se4', 'se5', 'se6', 'se7', 'se8', 'se9', 'se10'],
    ['se11', 'se12', 'se13', 'se14', 'se15', 'se16', 'se17', 'se18', 'se19', 'b4']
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
      const n = (SD.chapters || []).indexOf(ch) + 1;
      const st = { id: 'se' + n, type: 'seasons', ch: ch, title: ch.cn, icon: SEASON_THUMB[ch.id] || 'GOLDEN_EGG_1' };
      list.push(st); byId[st.id] = st;
    }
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
    let hoverTip = null;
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
      // first-clear bird-card badge (PvZ-style seed packet) — only while this level has not been cleared yet
      const cardCleared = !!(rec && rec.stars > 0);
      if (this._drawLevelCardBadge) this._drawLevelCardBadge(ctx, cx + 44 * tileS, cy - 46 * tileS, 27 * tileS, lv.key, cardCleared);
      if (hov && !cardCleared && this._cardRewardLabel) {
        const tip = this._cardRewardLabel(lv.key);
        if (tip) hoverTip = { x: cx, y: cy - 80 * tileS, text: tip.text, isNew: tip.isNew };
      }
      this.buttons.push({ x: cx - 54 * tileS, y: cy - 66 * tileS, w: 108 * tileS, h: 132 * tileS, cb: () => { Sound.sfx('menu_select', 0.3); onPick(lv.key); } });
    }
    if (hoverTip) {
      ctx.save();
      ctx.font = '900 13px "Microsoft YaHei", sans-serif';
      const tw = Math.min(240, ctx.measureText(hoverTip.text).width + 24);
      rrectFill(ctx, hoverTip.x - tw / 2, hoverTip.y - 15, tw, 30, 12, 'rgba(24,14,8,0.92)', hoverTip.isNew ? '#ffd23a' : '#b8c8e8', 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = hoverTip.isNew ? '#ffe27a' : '#dfe8ff';
      ctx.fillText(hoverTip.text, hoverTip.x, hoverTip.y + 1);
      ctx.restore();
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
    s_trick: 'MENU_PUMPKIN', s_xmas: 'MENU_STAR_X2_COOKIE', s_valentine: 'MENU_HEART_3STAR', s_stpatrick: 'MENU_STAR_GOLDPOT',
    s_easter: 'MENU_STAR_EASTEREGG', s_summer: 'MENU_STAR_BASKET', s_mooncake: 'MENU_STAR_MOONCAKE', s_hamoween: 'MENU_STAR_BAT',
    s_xmas2012: 'LS_GIFT_CLOSED', s_dragon: 'MENU_STAR_YD_PAPER', s_cherry: 'MENU_STAR_CF_FLOWER', s_piglantis: 'MENU_STAR_MOVIE',
    s_school: 'MENU_STAR_SCH_NOTE', s_haunted: 'MENU_STAR_H2PUMPKIN', s_winter: 'LS_GIFT_OPEN', s_magic: 'MENU_STAR_SPR13_PIN',
    s_arctic: 'SNOW_BALL_4X4_1', s_south: 'GOLDSTAR_SOUTHERN_FULL', s_pigdays: 'CELEBRATION_STAR', s_golden: 'GOLDEN_EGG_1'
  };
  const SEASON_LOGO_BY_THEME = {
    theme16: 'MENU_LOGO_H', theme17: 'MENU_LOGO_X', theme18: 'MENU_LOGO_V', theme19: 'MENU_LOGO_P', theme20: 'MENU_LOGO_E',
    theme21: 'MENU_LOGO_S', theme22: 'MENU_LOGO_S', theme23: 'MENU_LOGO_M', theme24: 'MENU_LOGO_H2', theme25: 'MENU_LOGO_X2',
    theme26: 'MENU_LOGO_YD', theme27: 'MENU_LOGO_CF', theme28: 'MENU_LOGO_MOV', theme29: 'MENU_LOGO_SCH', theme30: 'MENU_LOGO_H3',
    theme31: 'MENU_LOGO_X3', theme32: 'MENU_LOGO_X2', theme33: 'MENU_LOGO_S3', theme34: 'MENU_LOGO_X4', theme35: 'MENU_LOGO_SOUTHERN', theme1: 'MENU_LOGO_H'
  };
  const SEASON_LOGO_BY_CH = {
    s_trick: 'MENU_LOGO_H', s_xmas: 'MENU_LOGO_X', s_valentine: 'MENU_LOGO_V', s_stpatrick: 'MENU_LOGO_P', s_easter: 'MENU_LOGO_E',
    s_summer: 'MENU_LOGO_S', s_mooncake: 'MENU_LOGO_M', s_hamoween: 'MENU_LOGO_H2', s_xmas2012: 'MENU_LOGO_X2', s_dragon: 'MENU_LOGO_YD',
    s_cherry: 'MENU_LOGO_CF', s_piglantis: 'MENU_LOGO_MOV', s_school: 'MENU_LOGO_SCH', s_haunted: 'MENU_LOGO_H3', s_winter: 'MENU_LOGO_X3',
    s_magic: 'MENU_LOGO_S3', s_arctic: 'MENU_LOGO_X4', s_south: 'MENU_LOGO_SOUTHERN', s_pigdays: 'MENU_LOGO_H3'
  };
  const SEASON_CARD_COLOR = {
    s_trick: '#3b1e6e', s_xmas: '#2b7fc4', s_valentine: '#d4507e', s_stpatrick: '#2f8f4a', s_easter: '#e08a2c',
    s_summer: '#2a9bb8', s_mooncake: '#8a2a54', s_hamoween: '#5a2f8a', s_golden: '#b9861e', s_pigdays: '#b3401a'
  };
  const STORY_ORDER = ['c1', 'c2', 'c3', 'b1', 's1', 's2', 's3', 's4', 's5', 's6', 'b2', 'c4', 'c5', 'c6', 'c7', 'c8', 'b3',
    'se1', 'se2', 'se3', 'se4', 'se5', 'se6', 'se7', 'se8', 'se9', 'se10', 'se11', 'se12', 'se13', 'se14', 'se15', 'se16', 'se17', 'se18', 'se19', 'b4'];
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

  /* =====================================================================================
     REV5 — official Angry Birds Seasons 4.1.0 (PC) menus + unified Space-style HUD/pause/result + lab/dave */
  App.prototype._welcomeMusic = function (phase) {
    if (phase === 'classic') Sound.playMusic('title_theme');
    else if (phase === 'seasons') Sound.playMusic('ab_seasons_4.1_title_game');
    else Sound.playMusic('AB_space_theme');
  };
  App.prototype._seasonMenuTheme = function (themeName) {
    const th = (SD.themes || {})[themeName] || {};
    const mt = th.menuTheme || (themeName + 'menu');
    return (SD.themes || {})[mt] ? mt : (themeName || 'theme16');
  };
  App.prototype._openSeasonsEpisodes = function () {
    this.storyFlow = false;
    this._setDataset('seasons');
    this.screen = 's_episodes'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    if (this.seasonsEpPage === undefined) this.seasonsEpPage = 0;
    this._fadeIn();
    Sound.playMusic('title_theme_halloween');
  };
  App.prototype._flipSeasonsEpisodes = function (dir) {
    const chs = SD.chapters || [];
    const pages = Math.max(1, Math.ceil(chs.length / 10));
    const np = clamp((this.seasonsEpPage || 0) + dir, 0, pages - 1);
    if (np !== this.seasonsEpPage) { this.seasonsEpPage = np; Sound.sfx('menu_select', 0.25); }
  };

  /* ---------------- Seasons 4.1.0 welcome: original official themed menu scene + logo + clean PLAY */
  App.prototype._drawWelcomeSeasons = function (ctx) {
    const t = this.time;
    this._drawClassicBackdropMenu(ctx, 'theme17menu', t, 1, 0.9);
    let g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, 'rgba(10,20,40,0.52)'); g.addColorStop(1, 'rgba(10,20,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 200);
    g = ctx.createLinearGradient(0, H - 140, 0, H);
    g.addColorStop(0, 'rgba(10,20,40,0)'); g.addColorStop(1, 'rgba(10,20,40,0.62)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 140, W, 140);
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
    const logo = Bank.getSprite('MENU_LOGO_X');
    if (logo) {
      const lw = 640, lh = lw * logo.h / logo.w;
      ctx.drawImage(logo.canvas, W / 2 - lw / 2, 22 + Math.sin(t * 1.1) * 4, lw, lh);
    }
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 21px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(15,30,60,0.85)';
    ctx.strokeText('SEASONS 4.1.0 · 官方原版', W / 2, 202);
    ctx.fillStyle = '#ffe85a'; ctx.fillText('SEASONS 4.1.0 · 官方原版', W / 2, 202);
    ctx.restore();
    this._drawCleanPlay(ctx, W / 2, H * 0.665, 280, 104, () => { Sound.sfx('menu_select', 0.35); this._openSeasonsEpisodes(); }, '#ffd84a', '#e8841a');
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.font = 'bold 15px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,30,60,0.6)';
    const foot = 'Angry Birds Seasons 4.1.0 (Original)  ★ ' + this.totalSeasonsStars();
    ctx.strokeText(foot, 22, H - 10); ctx.fillText(foot, 22, H - 10);
    ctx.restore();
  };

  /* ---------------- Seasons 4.1.0 episode select: official EPISODE_BTN cards, 10 per page */
  App.prototype._drawSeasonsEpisodes = function (ctx) {
    const t = this.time;
    const chs = SD.chapters || [];
    const pages = Math.max(1, Math.ceil(chs.length / 10));
    const page = clamp(this.seasonsEpPage || 0, 0, pages - 1); this.seasonsEpPage = page;
    const bgTheme = page === 0 ? 'theme16' : 'theme17';
    this._drawClassicBackdropMenu(ctx, bgTheme, t, 0.9, 0.9);
    ctx.fillStyle = 'rgba(12,18,38,0.42)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.55, 0.62);
    const logo = Bank.getSprite(page === 0 ? 'MENU_LOGO_H' : 'MENU_LOGO_X');
    if (logo) { const h = 58, w = Math.min(320, h * logo.w / logo.h); ctx.drawImage(logo.canvas, 26, 12, w, h); }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 24px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(12,20,45,0.9)';
    const hd = '选择季节 · SELECT SEASON  (' + (page + 1) + '/' + pages + ')';
    ctx.strokeText(hd, 314, 44); ctx.fillStyle = '#fff6d8'; ctx.fillText(hd, 314, 44);
    ctx.textAlign = 'right'; ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
    ctx.fillText('★ ' + this.totalSeasonsStars(), W - 28, 44);
    ctx.restore();
    const cw = 142, chh = 268, gx = 16, gy = 14, cols = 5;
    const x0 = (W - (cols * cw + (cols - 1) * gx)) / 2, y0 = 88;
    for (let i = 0; i < 10; i++) {
      const idx = page * 10 + i;
      const ch = chs[idx];
      if (!ch) break;
      const col = i % cols, row = (i / cols) | 0;
      const x = x0 + col * (cw + gx), y = y0 + row * (chh + gy) + Math.sin(t * 1.3 + i * 0.6) * 2.5;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      let rec = 0;
      const total = (ch.levels || []).length * 3;
      for (const lk of (ch.levels || [])) { const r = this.seasonsSave && this.seasonsSave[lk]; if (r) rec += r.stars || 0; }
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.045 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      rrectFill(ctx, 5, 7, cw, chh, 16, 'rgba(0,0,0,0.4)', null, 0);
      const spr = (ch.episodeSprite && ch.id !== 's_pigdays') ? Bank.getSprite(ch.episodeSprite) : null;
      if (spr) {
        const h = chh, w = h * spr.w / spr.h;
        ctx.drawImage(spr.canvas, (cw - w) / 2, 0, w, h);
        if (hov) { rrect(ctx, 2, 2, cw - 4, chh - 4, 14); ctx.strokeStyle = '#ffe85a'; ctx.lineWidth = 4; ctx.stroke(); }
      } else {
        rrectFill(ctx, 0, 0, cw, chh, 14, '#3a1a0e', '#2e1606', 5);
        const gg = ctx.createLinearGradient(0, 6, 0, chh - 6); gg.addColorStop(0, '#c94a3a'); gg.addColorStop(1, '#6e1f1a');
        rrectFill(ctx, 6, 6, cw - 12, chh - 12, 10, gg, hov ? '#ffe85a' : 'rgba(255,230,170,0.4)', hov ? 4 : 2.5);
        const star = Bank.getSprite('CELEBRATION_STAR_ACTIVE');
        if (star) drawCenter(ctx, star, cw / 2, 92, 2.6);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff6d8';
        ctx.fillText('PIG DAYS', cw / 2, 154);
        ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillText('猪猪日', cw / 2, 180);
      }
      // progress strip at the bottom of the card
      const bandY = chh - 56;
      rrectFill(ctx, 10, bandY, cw - 20, 48, 10, 'rgba(12,10,20,0.74)', 'rgba(255,230,170,0.35)', 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 15px "Microsoft YaHei", "Arial Black", sans-serif'; ctx.fillStyle = '#fff6d8';
      ctx.fillText(ch.cn, cw / 2, bandY + 16);
      const bw2 = cw - 52;
      rrectFill(ctx, 24, bandY + 27, bw2, 6, 3, 'rgba(255,255,255,0.22)', null, 0);
      if (rec > 0 && total > 0) rrectFill(ctx, 24, bandY + 27, Math.max(4, bw2 * Math.min(1, rec / total)), 6, 3, '#ffd23a', null, 0);
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
      ctx.textAlign = 'right'; ctx.fillText('★' + rec + '/' + total, cw - 14, bandY + 39);
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => { Sound.sfx('menu_select', 0.35); this._openSeasonsLevels(ch.id, 0); } });
    }
    if (pages > 1) {
      const ny = H - 38;
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 46, ny, 46, page > 0 ? () => { Sound.sfx('menu_select', 0.3); this.seasonsEpPage = page - 1; } : null, { alpha: page > 0 ? 1 : 0.28, glyph: '◀' });
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 46, ny, 46, page + 1 < pages ? () => { Sound.sfx('menu_select', 0.3); this.seasonsEpPage = page + 1; } : null, { alpha: page + 1 < pages ? 1 : 0.28, glyph: '▶', flipX: true });
      ctx.save();
      for (let i = 0; i < pages; i++) {
        ctx.beginPath(); ctx.arc(W / 2 + (i - (pages - 1) / 2) * 22, ny, 7, 0, 6.2832);
        ctx.fillStyle = i === page ? '#ffe14a' : 'rgba(255,255,255,0.42)'; ctx.fill();
        ctx.strokeStyle = 'rgba(40,20,5,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
      }
      ctx.restore();
    }
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
    this._codexStoryPills(ctx);
  };

  /* ---------------- Seasons 4.1.0 level select: official theme menu backdrop + logo + theme tiles */
  App.prototype._drawSeasonsLevels = function (ctx) {
    const t = this.time;
    const chs = SD.chapters || [];
    const ch = chs.find(c => c.id === this.seasonsChapter) || chs[0];
    const pageIdx = clamp(this.seasonsPage || 0, 0, ch.pages.length - 1);
    this.seasonsPage = pageIdx;
    const pg = ch.pages[pageIdx];
    const themeName = pg.theme || ch.themeKey || 'theme16';
    this._drawClassicBackdropMenu(ctx, themeName, t, 0.7, 0.9);
    ctx.fillStyle = 'rgba(10,14,26,0.16)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.46, 0.58);
    const logoName = SEASON_LOGO_BY_CH[ch.id] || SEASON_LOGO_BY_THEME[themeName];
    const logo = logoName ? Bank.getSprite(logoName) : null;
    let tx = 28;
    if (logo) {
      const lh = 54, lw = Math.min(280, lh * logo.w / logo.h);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 8;
      ctx.drawImage(logo.canvas, 22, 8, lw, lh);
      ctx.restore();
      tx = 22 + lw + 14;
    }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(12,18,38,0.9)';
    const head = ch.en + ' · ' + ch.cn + '  (' + (pageIdx + 1) + '/' + ch.pages.length + ')';
    ctx.strokeText(head, tx, 36);
    ctx.fillStyle = '#fff6d8'; ctx.fillText(head, tx, 36);
    ctx.restore();
    const levels = pg.levels;
    const cols = pg.cols || Math.min(7, levels.length), rows = pg.rows || Math.ceil(levels.length / cols);
    const region = { x: 196, y: 150, w: W - 392, h: 456 };
    this._drawLevelTiles(ctx, levels, cols, rows, region, this.seasonsSave, (key) => this.startClassicLevel(key), 8);
    const hasPrev = pageIdx > 0, hasNext = pageIdx + 1 < ch.pages.length;
    this._drawWorldNav(ctx, pageIdx, ch.pages.length,
      hasPrev ? () => { Sound.sfx('menu_select', 0.3); this._openSeasonsLevels(ch.id, pageIdx - 1); } : null,
      hasNext ? () => { Sound.sfx('menu_select', 0.3); this._openSeasonsLevels(ch.id, pageIdx + 1); } : null);
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._openSeasonsEpisodes(); });
    this._codexStoryPills(ctx);
  };

  /* ---------------- welcome overlay with story / codex / lab / Dave entries */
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
    // top-left row 1: story + codex
    this._classicPill(ctx, 102, 32, 152, 40, '▶ 联动篇章', () => { if (this._openStory) this._openStory(this._lastStoryPage || 0); }, { bg: 'rgba(122,61,26,0.92)', bgHover: '#9c5326', fg: '#ffe9b8', border: 'rgba(255,225,160,0.7)', fontSize: 18 });
    this._classicPill(ctx, 234, 32, 100, 40, '图鉴', () => { Sound.sfx('menu_select', 0.3); this._openCodex('birds'); }, { bg: 'rgba(36,96,124,0.92)', bgHover: '#3f8bb0', fg: '#eaf7ff', border: 'rgba(180,230,255,0.7)', fontSize: 19 });
    // row 2: hatch lab + Crazy Dave tutorial
    this._classicPill(ctx, 106, 80, 160, 38, '孵化实验室', () => { Sound.sfx('menu_select', 0.3); if (this._openLab) this._openLab(); }, { bg: 'rgba(96,44,110,0.92)', bgHover: '#7a3a8c', fg: '#ffe9ff', border: 'rgba(235,190,255,0.7)', fontSize: 18 });
    this._classicPill(ctx, 228, 80, 86, 38, '戴夫', () => { Sound.sfx('menu_select', 0.3); if (this._openDave) this._openDave(); }, { bg: 'rgba(44,110,60,0.92)', bgHover: '#3f8b52', fg: '#eaffe9', border: 'rgba(190,255,200,0.7)', fontSize: 18 });
    // auto rotation toggle
    const txt = w.auto ? '轮播：开' : '轮播：关';
    this._classicPill(ctx, W - 86, 32, 132, 38, txt, () => { w.auto = !w.auto; w.t = 0; Sound.sfx('menu_select', 0.25); }, { bg: 'rgba(20,16,10,0.62)', bgHover: 'rgba(70,50,25,0.9)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.5)', fontSize: 16 });
  };

  /* =====================================================================================
     REV5 part 2 — hatching lab / hybrid birds with weapons / Crazy Dave tutorial intro */
  const LAB_META = {
    RedBird: { color: '#ff4433', rgb: [255, 80, 60], radius: 0.85, density: 5, specialty: 'SOUND' },
    SmallBlueBird: { color: '#4aa7ff', rgb: [90, 165, 255], radius: 0.6, density: 4, specialty: 'CLUSTER_BOMB' },
    YellowBird: { color: '#ffd93a', rgb: [255, 225, 90], radius: 0.8, density: 5, specialty: 'BOOST' },
    BlackBird: { color: '#3a3a44', rgb: [255, 150, 60], radius: 1.0, density: 7, specialty: 'BOMB' },
    BasicBird2: { color: '#f2ead6', rgb: [255, 190, 110], radius: 1.25, density: 6, specialty: 'GRENADE' },
    BoomerangBird: { color: '#44c28a', rgb: [120, 225, 160], radius: 1.5, density: 6, specialty: 'BOOMERANG' },
    RedBigBird: { color: '#c62a22', rgb: [120, 225, 80], radius: 1.8, density: 9, specialty: 'SOUND' },
    GlobeBird: { color: '#ff9b32', rgb: [255, 170, 50], radius: 0.85, density: 5, specialty: 'PUFFER' },
    PinkBird: { color: '#f58bb8', rgb: [255, 140, 200], radius: 0.85, density: 5, specialty: 'BUBBLES' },
    LaserBird: { color: '#9be83a', rgb: [180, 255, 90], radius: 0.8, density: 5, specialty: 'LASER' },
    IceBird: { color: '#7fdfff', rgb: [150, 230, 255], radius: 0.8, density: 5, specialty: 'SOUND' },
    BirdAntennaEgg: { color: '#cfd6e6', rgb: [220, 225, 255], radius: 0.9, density: 6, specialty: 'BOMB' }
  };
  const LAB_WEAPONS = [
    { id: 'none', cn: '无武器', special: null, color: '#9aa0ab', desc: '纯血统杂交：继承父母的必杀技，原汁原味。' },
    { id: 'hammer', cn: '木槌', special: 'BOOST', color: '#b0763e', desc: '重锤冲刺：体型更大更重，点击猛冲砸碎木头。', densMul: 1.35, radMul: 1.12 },
    { id: 'bomb', cn: '炸弹', special: 'BOMB', color: '#3d3d46', desc: '绑上炸弹：点击立刻引爆，撞击后 1.5 秒自爆。' },
    { id: 'laser', cn: '激光枪', special: 'LASER', color: '#ff5a4a', desc: '激光枪：点击沿飞行方向射出穿透激光束。' },
    { id: 'boomerang', cn: '回旋镖', special: 'BOOMERANG', color: '#3fa86a', desc: '回旋镖：点击后掉头回旋，攻击身后的目标。' },
    { id: 'shield', cn: '能量盾', special: 'SOUND', color: '#4aa7ff', desc: '能量盾：更沉更稳，点击释放声波冲击环。', densMul: 1.2 }
  ];
  const SPEC_CN = {
    SOUND: '声波冲击', BOOST: '极速冲刺', BOMB: '爆炸', GRENADE: '投蛋', BOOMERANG: '回旋',
    CLUSTER_BOMB: '一分为三', BUBBLES: '泡泡', PUFFER: '充气爆破', LASER: '雷射冲刺'
  };
  const WSPEC_CN = {
    SOUND: '点击发出声波冲击环', BOOST: '点击向前猛冲', BOMB: '点击引爆 / 撞击后自爆', GRENADE: '点击向下投蛋',
    BOOMERANG: '点击回旋折返', CLUSTER_BOMB: '点击分裂成三只', BUBBLES: '点击释放泡泡', PUFFER: '点击充气再爆破',
    LASER: '点击后朝点击位置高速冲刺'
  };

  /* wrap startClassicLevel so normal levels clear the hybrid-trial override */
  const _origStartClassicLevel = App.prototype.startClassicLevel;
  App.prototype.startClassicLevel = function (key, opts) {
    if (!(opts && opts.hybrid)) this._hybridTrial = null;
    return _origStartClassicLevel.call(this, key, opts);
  };

  /* codex mirror pig: space build has no standalone PIG_MIRROR_DEFAULT sprite -> composite it from the normal pig + glass capsule */
  const _origCodexArt = App.prototype._codexArt;
  App.prototype._codexArt = function (ctx, kind, name, cx, cy, maxW, maxH, ang) {
    if (kind === 'space' && name === 'PIG_MIRROR_DEFAULT') {
      const prev = Bank.mode;
      if (prev !== 'space') Bank.setMode('space');
      const r = Bank.getSprite('PIG_NORMAL_DEFAULT');
      const k = Math.min(maxW / (r ? Math.max(r.w, r.h) : 64), maxH / (r ? Math.max(r.w, r.h) : 64)) * 1.05;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(120,210,255,0.26)'; ctx.strokeStyle = 'rgba(190,240,255,0.92)'; ctx.lineWidth = 4;
      rrect(ctx, -maxW * 0.34, -maxH * 0.47, maxW * 0.68, maxH * 0.94, maxW * 0.17); ctx.fill(); ctx.stroke();
      if (r) {
        ctx.save();
        rrect(ctx, -maxW * 0.30, -maxH * 0.43, maxW * 0.60, maxH * 0.86, maxW * 0.14); ctx.clip();
        ctx.drawImage(r.canvas, -r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k);
        ctx.restore();
      }
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(-maxW * 0.17, -maxH * 0.24, maxW * 0.06, maxH * 0.11, -0.5, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
      if (Bank.mode !== prev) Bank.setMode(prev);
      return;
    }
    return _origCodexArt.call(this, ctx, kind, name, cx, cy, maxW, maxH, ang);
  };
  const _origCodexBack = App.prototype._codexBack;
  App.prototype._codexBack = function () {
    if (!this.codexTutorial && this.codexFrom === 'lab') { this._openLab(); return; }
    return _origCodexBack.call(this);
  };

  /* ---------------- lab helpers */
  App.prototype._birdArtCanvas = function (item) {
    const prev = Bank.mode;
    const want = item.kind === 'space' ? 'space' : (item.kind === 'seasons' ? 'seasons' : 'classic');
    if (prev !== want) Bank.setMode(want);
    const r = Bank.getSprite(item.sprite);
    let out = null;
    if (r) {
      const c = document.createElement('canvas');
      c.width = r.canvas.width; c.height = r.canvas.height;
      c.getContext('2d').drawImage(r.canvas, 0, 0);
      out = c;
    }
    if (Bank.mode !== prev) Bank.setMode(prev);
    return out;
  };
  App.prototype._drawLabWeapon = function (ctx, id, x, y, s) {
    if (!id || id === 'none') return;
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (id === 'hammer') {
      ctx.rotate(-0.55);
      ctx.fillStyle = '#8a5a2b'; ctx.strokeStyle = '#3c2410'; ctx.lineWidth = 3;
      rrect(ctx, -5, -6, 10, 56, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b8c0cc'; ctx.strokeStyle = '#3d4654'; ctx.lineWidth = 3;
      rrect(ctx, -26, -30, 52, 26, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; rrect(ctx, -20, -26, 18, 7, 3); ctx.fill();
    } else if (id === 'bomb') {
      ctx.fillStyle = '#2c2e36'; ctx.strokeStyle = '#11131a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 8, 24, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(-8, 0, 6, 9, -0.5, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(6, -14); ctx.quadraticCurveTo(18, -28, 12, -38); ctx.stroke();
      ctx.fillStyle = '#ffcf3a'; ctx.beginPath(); ctx.arc(12, -40, 6 + Math.sin(this.time * 20) * 1.2, 0, 6.2832); ctx.fill();
    } else if (id === 'laser') {
      ctx.fillStyle = '#3a4760'; ctx.strokeStyle = '#171f30'; ctx.lineWidth = 3;
      rrect(ctx, -30, -10, 52, 22, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#56688a'; rrect(ctx, -22, 8, 16, 20, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff4a3a'; rrect(ctx, 20, -5, 16, 12, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,120,90,0.7)'; ctx.beginPath(); ctx.arc(36, 1, 8, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#9be83a'; rrect(ctx, -6, -16, 18, 6, 3); ctx.fill();
    } else if (id === 'boomerang') {
      ctx.strokeStyle = '#3c2410'; ctx.lineWidth = 15; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-24, -18); ctx.quadraticCurveTo(-26, 20, 22, 18); ctx.stroke();
      ctx.strokeStyle = '#c98a3e'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-24, -18); ctx.quadraticCurveTo(-26, 20, 22, 18); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-25, -12); ctx.quadraticCurveTo(-24, 14, 8, 17); ctx.stroke();
    } else if (id === 'shield') {
      ctx.fillStyle = 'rgba(80,190,255,0.75)'; ctx.strokeStyle = '#1c5f8f'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(26, -18); ctx.lineTo(22, 12); ctx.lineTo(0, 32); ctx.lineTo(-22, 12); ctx.lineTo(-26, -18); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(16, -14); ctx.lineTo(13, 8); ctx.lineTo(0, 21); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };
  App.prototype._hybridName = function (a, b, weaponId) {
    const A = ['烈焰', '旋风', '雷霆', '冰霜', '暗影', '泡泡', '闪电', '蛋壳', '铁羽', '星尘', '薄荷', '熔岩', '极光', '蒸汽', '水晶', '南瓜'];
    const B = ['飞弹', '疾风', '喷射', '弹跳', '咆哮', '冲撞', '闪光', '弹簧'];
    const WSUF = { laser: '射线', bomb: '爆裂', hammer: '重击', boomerang: '回旋', shield: '护盾' };
    const h = (String(a.key) + '|' + String(b.key)).split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    return A[h % A.length] + (WSUF[weaponId] || B[(h * 7 + 3) % B.length]) + '鸟';
  };
  App.prototype._hybridDerive = function (a, b, weaponId) {
    const ma = LAB_META[a.key] || { color: '#ff8844', rgb: [255, 150, 90], radius: 0.9, density: 5, specialty: 'SOUND' };
    const mb = LAB_META[b.key] || ma;
    const w = LAB_WEAPONS.find(x => x.id === weaponId) || LAB_WEAPONS[0];
    const spec = w.special || (ma.specialty !== 'SOUND' ? ma.specialty : (mb.specialty !== 'SOUND' ? mb.specialty : ma.specialty));
    const radius = Math.max(0.55, Math.min(2.0, ((ma.radius + mb.radius) / 2) * (w.radMul || 1)));
    const density = Math.max(3, ((ma.density + mb.density) / 2) * (w.densMul || 1));
    const trailRgb = [Math.round((ma.rgb[0] + mb.rgb[0]) / 2), Math.round((ma.rgb[1] + mb.rgb[1]) / 2), Math.round((ma.rgb[2] + mb.rgb[2]) / 2)];
    return {
      pa: a.key, pb: b.key, weapon: w.id, name: this._hybridName(a, b, w.id), specialty: spec,
      radius: Math.round(radius * 100) / 100, density: Math.round(density * 10) / 10, trailRgb: trailRgb
    };
  };
  App.prototype._buildHybridCanvas = function (hyb) {
    const ia = CODEX_BIRDS.find(b => b.key === hyb.pa) || CODEX_BIRDS[0];
    const ib = CODEX_BIRDS.find(b => b.key === hyb.pb) || CODEX_BIRDS[1] || CODEX_BIRDS[0];
    const ma = LAB_META[ia.key] || {}, mb = LAB_META[ib.key] || {};
    const ca = this._birdArtCanvas(ia), cb = this._birdArtCanvas(ib);
    const c = document.createElement('canvas'); c.width = 200; c.height = 200;
    const g = c.getContext('2d');
    const tmp = document.createElement('canvas'); tmp.width = 200; tmp.height = 200;
    const tg = tmp.getContext('2d');
    if (ca) {
      const s = Math.min(184 / ca.width, 184 / ca.height);
      const w = ca.width * s, h = ca.height * s;
      tg.drawImage(ca, 100 - w / 2, 102 - h / 2, w, h);
      tg.globalCompositeOperation = 'source-atop';
      tg.fillStyle = mb.color || '#ff8844'; tg.globalAlpha = 0.28; tg.fillRect(0, 0, 200, 200);
      tg.globalAlpha = 0.22; tg.fillRect(0, 124, 200, 26);
      tg.globalAlpha = 1; tg.globalCompositeOperation = 'source-over';
    } else {
      tg.fillStyle = ma.color || '#ff4433'; tg.beginPath(); tg.arc(100, 102, 68, 0, 6.2832); tg.fill();
    }
    if (cb) {
      // split parent B's head/crest band and recombine it on top of parent A
      tg.save();
      tg.beginPath(); tg.ellipse(100, 62, 64, 46, 0, 0, 6.2832); tg.clip();
      const cropH = cb.height * 0.46, cropW = cb.width;
      const sc2 = Math.min(148 / cropW, 98 / cropH);
      const dw = cropW * sc2, dh = cropH * sc2;
      tg.drawImage(cb, 0, 0, cropW, cropH, 100 - dw / 2, 22, dw, dh);
      tg.restore();
      tg.strokeStyle = 'rgba(30,20,15,0.35)'; tg.lineWidth = 4;
      tg.beginPath(); tg.ellipse(100, 62, 63, 45, 0, 0, 6.2832); tg.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.beginPath(); g.ellipse(100, 186, 60, 10, 0, 0, 6.2832); g.fill();
    g.drawImage(tmp, 0, 0);
    this._drawLabWeapon(g, hyb.weapon, 166, 128, 0.9);
    return c;
  };
  App.prototype._ensureHybridSprite = function (hyb) {
    if (!hyb) return null;
    const name = 'HYBRID_' + (hyb.id || 'x');
    this._hybridSprites = this._hybridSprites || {};
    const sig = hyb.pa + '|' + hyb.pb + '|' + hyb.weapon;
    const cached = this._hybridSprites[name];
    if (cached && cached.sig === sig) return name;
    const canvas = this._buildHybridCanvas(hyb);
    const spr = { canvas: canvas, ax: 100, ay: 100, w: 200, h: 200 };
    Bank.registerSprite(name, spr);
    this._hybridSprites[name] = { sig: sig, spr: spr };
    return name;
  };
  App.prototype._labLoad = function () {
    if (this.lab) return this.lab;
    let data = { hybrids: [] };
    try {
      const s = localStorage.getItem('ab_bird_lab_v1');
      if (s) data = Object.assign(data, JSON.parse(s));
    } catch (e) {}
    this.lab = {
      pa: null, pb: null, slot: 'A', weapon: 'none', hybrids: data.hybrids || [],
      hatching: null, reveal: null, t: 0, colPage: 0, msg: '', previewSig: ''
    };
    for (const h of this.lab.hybrids) { try { this._ensureHybridSprite(h); } catch (e) {} }
    return this.lab;
  };
  App.prototype._labSave = function () {
    try { localStorage.setItem('ab_bird_lab_v1', JSON.stringify({ hybrids: (this.lab && this.lab.hybrids ? this.lab.hybrids : []).slice(0, 24) })); } catch (e) {}
  };
  App.prototype._openLab = function () {
    if (this.screen && this.screen !== 'lab' && this.screen !== 'dave' && this.screen !== 'game') this._labFrom = this.screen;
    this._hybridTrial = null;
    this._labLoad();
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic(); Sound.playMusic('title_theme');
    this.screen = 'lab'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this._fadeIn();
  };
  App.prototype._labBack = function () {
    const lab = this.lab;
    if (lab && lab.reveal) { lab.reveal = null; Sound.sfx('menu_back', 0.25); return; }
    if (lab && lab.hatching) return;
    const from = this._labFrom || 'menu';
    if (from === 's_episodes' || from === 's_levels') this._openSeasonsEpisodes();
    else if (from === 'c_episodes' || from === 'c_levels') this._openClassicEpisodes();
    else if (from === 'story') this._openStory(this._storyPage || 0);
    else if (from === 'episodes' || from === 'levels') this._openEpisodes(null);
    else if (from === 'codex') this._openCodex('birds');
    else this.showMenu();
  };
  App.prototype._labStartHatch = function () {
    const lab = this._labLoad();
    if (lab.hatching) return;
    if (!lab.pa || !lab.pb) { lab.msg = '先在左侧选择两只父母小鸟！'; Sound.sfx('menu_back', 0.25); return; }
    if (lab.pa === lab.pb) { lab.msg = '换一只不同的父母小鸟，基因才丰富！'; Sound.sfx('menu_back', 0.25); return; }
    const a = CODEX_BIRDS.find(b => b.key === lab.pa), b = CODEX_BIRDS.find(b => b.key === lab.pb);
    if (!a || !b) return;
    const hyb = this._hybridDerive(a, b, lab.weapon);
    hyb.id = Date.now().toString(36) + Math.floor(Math.random() * 900 + 100).toString(36);
    lab.msg = '';
    lab.hatching = { t: 0, dur: 2.8, hyb: hyb, lastTick: -1 };
    Sound.sfx('menu_select', 0.4);
  };
  App.prototype._startHybridTrial = function (hyb) {
    if (!hyb) return;
    this._labSave();
    this._hybridTrial = hyb;
    this._ensureHybridSprite(hyb);
    this._setDataset('classic');
    this.startClassicLevel('pack1/Level15', { skipIntro: true, hybrid: true });
  };
  App.prototype._updateLab = function (dt) {
    const lab = this.lab;
    if (!lab) return;
    lab.t = (lab.t || 0) + dt;
    if (lab.hatching) {
      const h = lab.hatching;
      h.t += dt;
      const tick = Math.floor(h.t / 0.36);
      if (tick > h.lastTick && h.t < h.dur) { h.lastTick = tick; Sound.sfx('menu_select', 0.22); }
      if (h.t >= h.dur) {
        const hyb = h.hyb;
        lab.hatching = null;
        lab.hybrids.unshift(hyb);
        if (lab.hybrids.length > 24) lab.hybrids.length = 24;
        lab.colPage = 0;
        this._labSave();
        this._ensureHybridSprite(hyb);
        lab.reveal = { hyb: hyb, t: 0, confetti: [] };
        Sound.sfx('star_1', 0.55);
        const cols = ['#ffd23a', '#ff6b6b', '#6bd1ff', '#9bff6b', '#ff9bdd', '#ffffff'];
        for (let i = 0; i < 44; i++) {
          const a = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 340;
          lab.reveal.confetti.push({
            x: W / 2, y: H / 2 - 40, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150,
            rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12, col: cols[i % cols.length],
            life: 1.1 + Math.random() * 0.9, w: 5 + Math.random() * 7, h: 3 + Math.random() * 5
          });
        }
      }
    }
    if (lab.reveal) {
      const rv = lab.reveal;
      rv.t += dt;
      for (const p of rv.confetti) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 430 * dt; p.rot += p.vr * dt; p.life -= dt;
      }
      rv.confetti = rv.confetti.filter(p => p.life > 0);
    }
  };
  App.prototype._drawLab = function (ctx) {
    const t = this.time;
    const lab = this._labLoad();
    this._drawClassicBackdropMenu(ctx, 'theme1', t, 0.6, 0.88);
    ctx.fillStyle = 'rgba(18,12,6,0.48)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.5, 0.55);
    this._drawRibbon(ctx, '孵化实验室 · BIRD LAB', '孵蛋 · 杂交 · 武器');
    const ws = H / 768;
    const panel = (x, y, w, h) => {
      rrectFill(ctx, x + 4, y + 6, w, h, 22, 'rgba(0,0,0,0.32)', null, 0);
      rrectFill(ctx, x, y, w, h, 22, 'rgba(54,30,12,0.88)', 'rgba(255,225,170,0.55)', 3.5);
    };
    panel(26, 84, 474, 560);
    panel(512, 84, 742, 560);
    // --- left: parent selection
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 23px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,20,6,0.85)';
    ctx.strokeText('1. 选择父母', 44, 106); ctx.fillStyle = '#ffe9b8'; ctx.fillText('1. 选择父母', 44, 106);
    ctx.restore();
    const parentItem = (key) => CODEX_BIRDS.find(b => b.key === key) || null;
    const drawSlot = (x, slotName, key) => {
      const active = lab.slot === slotName;
      const hov = this._mx >= x && this._mx <= x + 200 && this._my >= 126 && this._my <= 212;
      rrectFill(ctx, x, 126, 200, 86, 14, active ? 'rgba(110,70,24,0.92)' : (hov ? 'rgba(80,50,20,0.9)' : 'rgba(40,22,8,0.82)'), active ? '#ffe14a' : 'rgba(255,225,170,0.45)', active ? 4 : 2.5);
      const it = parentItem(key);
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 13px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = slotName === 'A' ? '#ffd0a0' : '#ffd7ee';
      ctx.fillText(slotName === 'A' ? '父方' : '母方', x + 14, 141);
      if (it) {
        this._codexArt(ctx, it.kind, it.sprite, x + 46, 174, 58, 50);
        ctx.font = '900 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff6dc';
        ctx.fillText(it.cn, x + 88, 166);
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(255,235,200,0.65)';
        ctx.fillText(it.en, x + 88, 190);
      } else {
        ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(255,235,200,0.55)';
        ctx.fillText('点击下方小鸟选择', x + 18, 172);
      }
      ctx.restore();
      this.buttons.push({ x: x, y: 126, w: 200, h: 86, cb: () => { lab.slot = slotName; lab.msg = ''; Sound.sfx('menu_select', 0.2); } });
    };
    if (!lab.reveal) {
      drawSlot(40, 'A', lab.pa);
      drawSlot(282, 'B', lab.pb);
      // swap button
      const swHov = this._mx >= 244 && this._mx <= 278 && this._my >= 148 && this._my <= 190;
      rrectFill(ctx, 244, 152, 34, 34, 10, swHov ? '#8a5a26' : 'rgba(60,34,12,0.9)', 'rgba(255,225,170,0.5)', 2.5);
      ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⇄', 261, 169);
      this.buttons.push({ x: 242, y: 150, w: 38, h: 38, cb: () => { const tmp = lab.pa; lab.pa = lab.pb; lab.pb = tmp; lab.msg = ''; Sound.sfx('menu_select', 0.22); } });
    }
    // bird grid 4x3
    for (let i = 0; i < CODEX_BIRDS.length; i++) {
      const b = CODEX_BIRDS[i];
      const cx = 40 + (i % 4) * 112, cy = 228 + ((i / 4) | 0) * 102, cw = 102, chh = 94;
      const selA = lab.pa === b.key, selB = lab.pb === b.key;
      const hov = this._mx >= cx && this._mx <= cx + cw && this._my >= cy && this._my <= cy + chh;
      ctx.save();
      ctx.translate(cx + cw / 2, cy + chh / 2);
      const k = hov && !lab.reveal ? 1.05 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      rrectFill(ctx, 0, 0, cw, chh, 13, (selA || selB) ? 'rgba(96,62,22,0.95)' : (hov ? 'rgba(72,44,18,0.92)' : 'rgba(40,22,8,0.74)'), selA ? '#ffd45a' : (selB ? '#ff9bd0' : 'rgba(255,225,170,0.35)'), (selA || selB) ? 4 : 2);
      this._codexArt(ctx, b.kind, b.sprite, cw / 2, 38, 66, 54);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fff3d8';
      ctx.fillText(b.cn.length > 5 ? b.cn.slice(0, 5) : b.cn, cw / 2, 78);
      if (selA || selB) {
        ctx.font = '900 12px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = selA ? '#ffd45a' : '#ff9bd0';
        ctx.fillText(selA ? '父' : '母', 13, 13);
      }
      ctx.restore();
      this.buttons.push({ x: cx, y: cy, w: cw, h: chh, cb: () => {
        if (lab.hatching) return;
        if (lab.slot === 'A') { lab.pa = b.key; if (!lab.pb) lab.slot = 'B'; else if (lab.pb === lab.pa) lab.slot = 'B'; }
        else { lab.pb = b.key; if (!lab.pa) lab.slot = 'A'; else if (lab.pa === lab.pb) lab.slot = 'A'; }
        lab.msg = '';
        Sound.sfx('menu_select', 0.22);
      } });
    }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(255,235,200,0.75)';
    ctx.fillText('提示：两只不同的鸟能孵化出更特别的新品种；孵化后可点击底部卡片试玩。', 44, 552);
    ctx.fillText('点击上方「父方 / 母方」可切换要替换的父母位置。', 44, 574);
    ctx.restore();

    // --- right: weapons
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 23px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,20,6,0.85)';
    ctx.strokeText('2. 选择武器', 532, 106); ctx.fillStyle = '#ffe9b8'; ctx.fillText('2. 选择武器', 532, 106);
    ctx.restore();
    for (let i = 0; i < LAB_WEAPONS.length; i++) {
      const wp = LAB_WEAPONS[i];
      const wx = 532 + i * 117, wy = 126, ww = 108, wh = 72;
      const sel = lab.weapon === wp.id;
      const hov = this._mx >= wx && this._mx <= wx + ww && this._my >= wy && this._my <= wy + wh;
      rrectFill(ctx, wx, wy, ww, wh, 12, sel ? 'rgba(110,70,24,0.95)' : (hov ? 'rgba(78,48,20,0.92)' : 'rgba(40,22,8,0.76)'), sel ? '#ffe14a' : 'rgba(255,225,170,0.35)', sel ? 4 : 2);
      if (wp.id === 'none') {
        ctx.save(); ctx.translate(wx + 26, wy + 34); ctx.fillStyle = wp.color;
        ctx.beginPath(); ctx.arc(0, 0, 13, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-4, -4, 4, 0, 6.2832); ctx.fill();
        ctx.restore();
      } else {
        this._drawLabWeapon(ctx, wp.id, wx + 26, wy + 34, 0.72);
      }
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = sel ? '#ffe9b8' : '#fff3d8';
      ctx.fillText(wp.cn, wx + 48, wy + 30);
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(255,235,200,0.6)';
      ctx.fillText(wp.id === 'none' ? '继承技能' : (SPEC_CN[wp.special] || ''), wx + 48, wy + 50);
      ctx.restore();
      this.buttons.push({ x: wx, y: wy, w: ww, h: wh, cb: () => { if (lab.hatching) return; lab.weapon = wp.id; lab.msg = ''; Sound.sfx('menu_select', 0.22); } });
    }
    const wpSel = LAB_WEAPONS.find(x => x.id === lab.weapon) || LAB_WEAPONS[0];
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe6b0';
    ctx.fillText(wpSel.desc, 534, 210);
    ctx.restore();

    // --- right: incubator + preview
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 23px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,20,6,0.85)';
    ctx.strokeText('3. 孵化台', 532, 262); ctx.fillStyle = '#ffe9b8'; ctx.fillText('3. 孵化台', 532, 262);
    ctx.restore();
    const eggCx = 714, eggCy = 408;
    rrectFill(ctx, 532, 282, 364, 296, 16, 'rgba(22,12,6,0.66)', 'rgba(255,225,170,0.35)', 2.5);
    // straw nest
    ctx.save();
    ctx.strokeStyle = '#8a5a26'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a0 = Math.PI * (0.08 + i * 0.1), a1 = a0 + 0.24;
      ctx.beginPath(); ctx.ellipse(eggCx, eggCy + 88, 116 - (i % 3) * 6, 28, 0, a0, a1); ctx.stroke();
    }
    ctx.strokeStyle = '#c99752'; ctx.lineWidth = 4;
    for (let i = 0; i < 7; i++) {
      const a0 = Math.PI * (0.12 + i * 0.13), a1 = a0 + 0.2;
      ctx.beginPath(); ctx.ellipse(eggCx, eggCy + 90, 104, 23, 0, a0, a1); ctx.stroke();
    }
    ctx.restore();
    // parent mini portraits above egg
    const drawMini = (key, mx, my) => {
      const it = parentItem(key);
      ctx.save();
      ctx.fillStyle = 'rgba(255,235,200,0.16)'; ctx.strokeStyle = 'rgba(255,225,170,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx, my, 28, 0, 6.2832); ctx.fill(); ctx.stroke();
      if (it) this._codexArt(ctx, it.kind, it.sprite, mx, my, 46, 42);
      ctx.restore();
    };
    drawMini(lab.pa, eggCx - 118, 348);
    drawMini(lab.pb, eggCx + 118, 348);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,225,170,0.45)'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(eggCx - 86, 356); ctx.lineTo(eggCx - 46, 380); ctx.moveTo(eggCx + 86, 356); ctx.lineTo(eggCx + 46, 380); ctx.stroke();
    ctx.restore();
    // egg / hatching animation
    const h = lab.hatching;
    let wob = Math.sin(t * 2.2) * 0.025, prog = 0;
    if (h) { prog = Math.min(1, h.t / h.dur); wob = Math.sin(h.t * (16 + prog * 14)) * (0.05 + prog * 0.14); }
    ctx.save();
    ctx.translate(eggCx, eggCy);
    ctx.rotate(wob);
    if (h) { ctx.shadowColor = 'rgba(255,220,120,' + (0.5 + 0.4 * Math.sin(h.t * 12)) + ')'; ctx.shadowBlur = 30; }
    const eg = ctx.createRadialGradient(-22, -34, 6, 0, 0, 96);
    eg.addColorStop(0, '#fffdf2'); eg.addColorStop(0.75, '#f6e6bd'); eg.addColorStop(1, '#d8b877');
    ctx.fillStyle = eg; ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, 62, 80, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(200,160,90,0.55)';
    [[-24, 20, 9], [18, 34, 7], [6, -10, 8], [-12, 48, 6], [28, -4, 6], [-30, -16, 5]].forEach(s => { ctx.beginPath(); ctx.arc(s[0], s[1], s[2], 0, 6.2832); ctx.fill(); });
    if (h) {
      ctx.strokeStyle = '#5a3d1a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      const nCrack = Math.floor(prog * 5);
      for (let i = 0; i < nCrack; i++) {
        const yy = -34 + i * 18, dx = (i % 2 === 0 ? 1 : -1) * 10;
        ctx.beginPath(); ctx.moveTo(-14 + dx, yy); ctx.lineTo(2 - dx, yy + 8); ctx.lineTo(-8 + dx, yy + 17); ctx.lineTo(10 - dx, yy + 24); ctx.stroke();
      }
    }
    ctx.restore();
    // status text/progress
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (h) {
      ctx.font = '900 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
      ctx.fillText('孵化中... ' + Math.round(prog * 100) + '%', eggCx, 536);
      rrectFill(ctx, eggCx - 120, 554, 240, 12, 6, 'rgba(255,255,255,0.18)', 'rgba(255,225,170,0.4)', 2);
      rrectFill(ctx, eggCx - 118, 556, Math.max(6, 236 * prog), 8, 4, '#ffd23a', null, 0);
    } else {
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(255,235,200,0.78)';
      ctx.fillText(lab.msg || (lab.pa && lab.pb ? (lab.pa === lab.pb ? '需要两只不同的父母小鸟' : '准备就绪！点击右侧按钮开始孵化') : '选择父母与武器后开始孵化'), eggCx, 542);
    }
    ctx.restore();
    // preview card
    const ia = parentItem(lab.pa), ib = parentItem(lab.pb);
    const prevHyb = (ia && ib) ? this._hybridDerive(ia, ib, lab.weapon) : null;
    rrectFill(ctx, 912, 282, 322, 296, 16, 'rgba(255,243,214,0.92)', 'rgba(90,50,15,0.55)', 3);
    if (prevHyb) {
      let pspr = null;
      try {
        const pname = this._ensureHybridSprite(Object.assign({ id: 'preview' }, prevHyb));
        pspr = Bank.globalSprites[pname];
      } catch (e) {}
      const same = lab.pa === lab.pb;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(1073, 430, 58, 11, 0, 0, 6.2832); ctx.fill();
      if (pspr) ctx.drawImage(pspr.canvas, 1073 - 68, 292, 136, 136);
      else { ctx.fillStyle = LAB_META[ia.key].color; ctx.beginPath(); ctx.arc(1073, 360, 46, 0, 6.2832); ctx.fill(); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 23px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a2a0c';
      ctx.fillText(same ? '需要不同父母' : prevHyb.name, 1073, 460);
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7a5222';
      ctx.fillText(ia.cn + ' × ' + ib.cn, 1073, 484);
      ctx.fillStyle = '#8a3a12';
      ctx.fillText('技能：' + (SPEC_CN[prevHyb.specialty] || prevHyb.specialty) + ' · 武器：' + wpSel.cn, 1073, 506);
      ctx.fillStyle = '#7a5222';
      ctx.fillText('体型 ' + prevHyb.radius.toFixed(2) + ' · 重量 ' + prevHyb.density.toFixed(1), 1073, 528);
      ctx.restore();
    } else {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 19px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6a4418';
      ctx.fillText('杂交预览', 1073, 330);
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a6430';
      ctx.fillText('选择两只父母小鸟', 1073, 366);
      ctx.fillText('这里会实时预览', 1073, 392);
      ctx.fillText('孵出的杂交小鸟与武器', 1073, 418);
      ctx.restore();
    }
    // hatch button
    const canHatch = !h && lab.pa && lab.pb && lab.pa !== lab.pb;
    const bx = 912, by = 590, bw = 322, bh = 46;
    const bHov = this._mx >= bx && this._mx <= bx + bw && this._my >= by && this._my <= by + bh;
    rrectFill(ctx, bx, by + 4, bw, bh, 16, 'rgba(20,12,4,0.5)', null, 0);
    const bgGrad = ctx.createLinearGradient(0, by, 0, by + bh);
    if (canHatch) { bgGrad.addColorStop(0, bHov ? '#ffe066' : '#ffd23a'); bgGrad.addColorStop(1, bHov ? '#f0a020' : '#e8841a'); }
    else { bgGrad.addColorStop(0, '#8a8f99'); bgGrad.addColorStop(1, '#5f646d'); }
    rrectFill(ctx, bx, by, bw, bh, 16, bgGrad, canHatch ? '#7a4a0a' : '#3a3f48', 3.5);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(70,35,5,0.75)';
    const btnTxt = h ? '孵化中...' : '开始孵化';
    ctx.strokeText(btnTxt, bx + bw / 2, by + bh / 2 + 1); ctx.fillStyle = canHatch || h ? '#fffbe8' : '#d6dae2';
    ctx.fillText(btnTxt, bx + bw / 2, by + bh / 2 + 1);
    ctx.restore();
    if (!lab.reveal) this.buttons.push({ x: bx, y: by, w: bw, h: bh, cb: () => this._labStartHatch() });

    // --- bottom: hatchery collection
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe9b8';
    ctx.fillText('孵化仓 ' + lab.hybrids.length + ' 只', 28, 674);
    ctx.restore();
    const perPage = 6;
    const colPages = Math.max(1, Math.ceil(lab.hybrids.length / perPage));
    if (lab.colPage >= colPages) lab.colPage = colPages - 1;
    if (lab.colPage < 0) lab.colPage = 0;
    if (!lab.hybrids.length) {
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = 'rgba(255,235,200,0.65)';
      ctx.fillText('还没有孵出小鸟，快去孵化第一只吧！孵出后可在这里点击卡片试玩。', 162, 676);
      ctx.restore();
    } else {
      for (let i = 0; i < perPage; i++) {
        const idx = lab.colPage * perPage + i;
        const hy = lab.hybrids[idx];
        if (!hy) break;
        const hx = 162 + i * 164, hyy = 652, hw = 156, hh = 52;
        const hov = this._mx >= hx && this._mx <= hx + hw && this._my >= hyy && this._my <= hyy + hh;
        rrectFill(ctx, hx, hyy, hw, hh, 12, hov ? 'rgba(96,60,22,0.95)' : 'rgba(40,22,8,0.82)', hov ? '#ffe14a' : 'rgba(255,225,170,0.45)', hov ? 3.5 : 2);
        try {
          const nm = this._ensureHybridSprite(hy);
          const spr = Bank.globalSprites[nm];
          if (spr) ctx.drawImage(spr.canvas, hx + 6, hyy + 4, 44, 44);
        } catch (e) {}
        ctx.save();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = '900 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff3d8';
        ctx.fillText(hy.name, hx + 54, hyy + 18);
        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
        ctx.fillText((SPEC_CN[hy.specialty] || hy.specialty || '') + ' · 试玩 ▶', hx + 54, hyy + 37);
        ctx.restore();
        if (!lab.reveal) this.buttons.push({ x: hx, y: hyy, w: hw, h: hh, cb: () => { Sound.sfx('menu_select', 0.3); this._startHybridTrial(hy); } });
      }
      if (colPages > 1) {
        this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', 1210, 678, 34, lab.colPage > 0 ? () => { lab.colPage--; Sound.sfx('menu_select', 0.25); } : null, { alpha: lab.colPage > 0 ? 1 : 0.3, glyph: '◀' });
        this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', 1248, 678, 34, lab.colPage + 1 < colPages ? () => { lab.colPage++; Sound.sfx('menu_select', 0.25); } : null, { alpha: lab.colPage + 1 < colPages ? 1 : 0.3, glyph: '▶', flipX: true });
      }
    }
    // top-right back pill
    this._classicPill(ctx, W - 78, 34, 104, 38, '返回', () => { Sound.sfx('menu_back', 0.3); this._labBack(); }, { bg: 'rgba(20,16,10,0.68)', bgHover: 'rgba(70,50,25,0.92)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.55)', fontSize: 17 });

    // --- reveal popup
    if (lab.reveal) {
      const rv = lab.reveal;
      const k = Math.min(1, rv.t / 0.28), ease = 1 - Math.pow(1 - k, 3);
      ctx.save();
      ctx.fillStyle = 'rgba(8,6,4,' + (0.66 * k) + ')'; ctx.fillRect(0, 0, W, H);
      for (const p of rv.confetti) {
        ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      ctx.translate(W / 2, H / 2); ctx.scale(0.72 + 0.28 * ease, 0.72 + 0.28 * ease); ctx.translate(-W / 2, -H / 2);
      const pw = 700, ph = 420, px = (W - pw) / 2, py = (H - ph) / 2 - 6;
      rrectFill(ctx, px + 6, py + 8, pw, ph, 26, 'rgba(0,0,0,0.4)', null, 0);
      rrectFill(ctx, px, py, pw, ph, 26, '#7a4418', '#2e1606', 7);
      rrectFill(ctx, px + 16, py + 16, pw - 32, ph - 32, 18, '#fff3d6', 'rgba(90,50,15,0.5)', 3);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 34px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(60,30,8,0.9)';
      ctx.strokeText('孵出来啦！', W / 2, py + 54);
      ctx.fillStyle = '#ffcf3a'; ctx.fillText('孵出来啦！', W / 2, py + 54);
      try {
        const nm = this._ensureHybridSprite(rv.hyb);
        const spr = Bank.globalSprites[nm];
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(px + 178, py + 292, 86, 18, 0, 0, 6.2832); ctx.fill();
        if (spr) ctx.drawImage(spr.canvas, px + 78, py + 100, 200, 200);
      } catch (e) {}
      const ia2 = parentItem(rv.hyb.pa), ib2 = parentItem(rv.hyb.pb);
      const wName = (LAB_WEAPONS.find(x => x.id === rv.hyb.weapon) || LAB_WEAPONS[0]).cn;
      ctx.textAlign = 'left';
      ctx.font = '900 30px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a2a0c';
      ctx.fillText(rv.hyb.name, px + 300, py + 136);
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7a5222';
      ctx.fillText('父母：' + (ia2 ? ia2.cn : '?') + ' × ' + (ib2 ? ib2.cn : '?'), px + 300, py + 178);
      ctx.fillText('武器：' + wName, px + 300, py + 208);
      ctx.fillStyle = '#8a3a12';
      ctx.fillText('必杀技：' + (SPEC_CN[rv.hyb.specialty] || rv.hyb.specialty) + '（' + (WSPEC_CN[rv.hyb.specialty] || '') + '）', px + 300, py + 238);
      ctx.fillStyle = '#7a5222';
      ctx.fillText('体型 ' + Number(rv.hyb.radius).toFixed(2) + ' · 重量 ' + Number(rv.hyb.density).toFixed(1), px + 300, py + 268);
      // buttons
      this.buttons = [];
      const b1x = px + 128, b2x = px + 396, byy = py + ph - 82, bwid = 210, bhei = 52;
      const drawBig = (x, y, w, h, txt, c1, c2, hover) => {
        rrectFill(ctx, x, y + 4, w, h, 15, 'rgba(20,12,4,0.45)', null, 0);
        const gg = ctx.createLinearGradient(0, y, 0, y + h);
        gg.addColorStop(0, hover ? c1[0] : c1[1]); gg.addColorStop(1, hover ? c2[0] : c2[1]);
        rrectFill(ctx, x, y, w, h, 15, gg, '#2e1a08', 3.5);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 21px "Arial Black", "Microsoft YaHei", sans-serif';
        ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(70,35,5,0.7)';
        ctx.strokeText(txt, x + w / 2, y + h / 2 + 1); ctx.fillStyle = '#fffbe8'; ctx.fillText(txt, x + w / 2, y + h / 2 + 1);
      };
      const hov1 = this._mx >= b1x && this._mx <= b1x + bwid && this._my >= byy && this._my <= byy + bhei;
      const hov2 = this._mx >= b2x && this._mx <= b2x + bwid && this._my >= byy && this._my <= byy + bhei;
      drawBig(b1x, byy, bwid, bhei, '收入孵化仓', ['#b8dcff', '#7ab8ef'], ['#7aa8d8', '#3f7db5'], hov1);
      drawBig(b2x, byy, bwid, bhei, '立即试玩 ▶', ['#ffe066', '#ffd23a'], ['#f0a020', '#e8841a'], hov2);
      ctx.restore();
      this.buttons.push({ x: b1x + 0, y: byy, w: bwid, h: bhei, cb: () => { lab.reveal = null; Sound.sfx('menu_back', 0.25); } });
      this.buttons.push({ x: b2x, y: byy, w: bwid, h: bhei, cb: () => { const hy = rv.hyb; lab.reveal = null; Sound.sfx('menu_select', 0.35); this._startHybridTrial(hy); } });
    }
  };

  /* ---------------- Crazy Dave intro tutorial (PvZ-style neighbour guide) */
  const DAVE_STEPS = [
    { text: '嘿！新邻居！我是疯狂戴夫——就住在猪猪隔壁的那个！\n（他把头上的花盆扶正）……等等，我头上什么时候长草了？！\n听说绿猪偷走了鸟蛋，咱们得用弹弓把小鸟发射出去，好好教训它们！', art: 'eggs' },
    { text: '看这边！按住弹弓上的小鸟，往后拉得越远，松手飞得越快！\n屏幕上的虚线会显示飞行轨迹——对准绿猪，松手！', art: 'sling' },
    { text: '小鸟飞到半空时，再点一下屏幕（或者按空格）——它会用出独门必杀技！\n红鸟战吼、黄鸟冲刺、蓝鸟分身、黑鸟爆炸、白鸟下蛋、回旋鸟掉头、粉鸟吐泡泡！', art: 'birds' },
    { text: '打完关卡，没用上的小鸟会变成加分蛋，胜利还能拿到星星！\n攒下的星星和鸟蛋，可以拿到我的「孵化实验室」里孵蛋哦！', art: 'stars' },
    { text: '在「孵化实验室」里挑两只小鸟当父母，就能孵出杂交小鸟！\n还能给它装上武器：木槌、炸弹、激光枪、回旋镖、能量盾……\n拆零件、再拼起来，戴夫的手艺，全镇第一！', art: 'hybrid' },
    { text: '好啦！点「出发」去选个关卡试试手；想再听我唠叨，欢迎页点「戴夫」就行。\n对了，看见我的玉米饼了吗？……算了，先打猪！', art: 'go' }
  ];
  App.prototype._maybeDaveIntro = function () {
    if (this.noTutorials) return;
    if (/[?&]dave=0/.test(location.search)) return;
    try { if (localStorage.getItem('ab_dave_intro_seen_v1')) return; } catch (e) {}
    if (this.screen === 'menu' && !this.dave) this._openDave();
  };
  App.prototype._openDave = function (onDone) {
    if (this.screen && this.screen !== 'dave') this._daveFrom = this.screen;
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic(); Sound.playMusic('title_theme');
    this.screen = 'dave'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this.dave = { step: 0, t: 0, shown: 0, talk: false, from: this._daveFrom || 'menu', onDone: onDone || null };
    this._fadeIn();
  };
  App.prototype._daveAdvance = function () {
    const d = this.dave;
    if (!d) return;
    const st = DAVE_STEPS[d.step];
    if (d.shown < st.text.length) { d.shown = st.text.length; d.talk = false; Sound.sfx('menu_select', 0.2); return; }
    if (d.step + 1 < DAVE_STEPS.length) { d.step++; d.shown = 0; d.t = 0; Sound.sfx('menu_select', 0.26); }
    else this._daveFinish();
  };
  App.prototype._daveFinish = function () {
    const d = this.dave;
    try { localStorage.setItem('ab_dave_intro_seen_v1', '1'); } catch (e) {}
    const cb = d && d.onDone, from = d && d.from;
    this.dave = null;
    if (typeof cb === 'function') { cb(); return; }
    if (from === 'lab') this._openLab(); else this.showMenu();
  };
  App.prototype._daveSkip = function () { this._daveFinish(); };
  App.prototype._updateDave = function (dt) {
    const d = this.dave;
    if (!d) return;
    d.t += dt;
    const st = DAVE_STEPS[d.step];
    if (d.shown < st.text.length) {
      d.shown = Math.min(st.text.length, d.shown + dt * 36);
      d.talk = true;
    } else d.talk = false;
  };
  /* vector Crazy Dave: pot on head, wild beard, white shirt, frying pan. (cx, feetY, scale) */
  App.prototype._drawDaveFigure = function (ctx, cx, feetY, s, opt) {
    opt = opt || {};
    const t = this.time;
    const talk = !!opt.talk, wave = opt.wave !== false;
    ctx.save();
    ctx.translate(cx, feetY);
    ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 4, 132, 20, 0, 0, 6.2832); ctx.fill();
    // legs / shoes
    ctx.fillStyle = '#6b4a2b'; ctx.strokeStyle = '#35200f'; ctx.lineWidth = 5;
    rrect(ctx, -58, -162, 48, 140, 16); ctx.fill(); ctx.stroke();
    rrect(ctx, 10, -162, 48, 140, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a2a1c';
    rrect(ctx, -72, -36, 66, 34, 14); ctx.fill(); ctx.stroke();
    rrect(ctx, 8, -36, 66, 34, 14); ctx.fill(); ctx.stroke();
    // torso (white shirt + brown vest)
    ctx.fillStyle = '#f4f1e6'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 5;
    rrect(ctx, -88, -282, 176, 138, 34); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9a6a38';
    ctx.beginPath(); ctx.moveTo(-66, -280); ctx.lineTo(-40, -280); ctx.lineTo(-50, -152); ctx.lineTo(-78, -152); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(66, -280); ctx.lineTo(40, -280); ctx.lineTo(50, -152); ctx.lineTo(78, -152); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f1e6'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-26, -282); ctx.lineTo(0, -252); ctx.lineTo(26, -282); ctx.closePath(); ctx.fill(); ctx.stroke();
    // left arm holding frying pan
    ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = 38;
    ctx.beginPath(); ctx.moveTo(-74, -246); ctx.quadraticCurveTo(-122, -216, -148, -178); ctx.stroke();
    ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-88, -258); ctx.quadraticCurveTo(-134, -230, -160, -194); ctx.stroke();
    ctx.fillStyle = '#f0c193'; ctx.beginPath(); ctx.arc(-154, -172, 24, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4b4f58'; ctx.strokeStyle = '#22252b'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(-196, -150, 52, 16, -0.35, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#2a2d33'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(-158, -162); ctx.lineTo(-112, -176); ctx.stroke();
    // right arm waving
    const wav = wave ? Math.sin(t * 3.2) * 0.28 : 0;
    ctx.save();
    ctx.translate(78, -246);
    ctx.rotate(-0.55 + wav);
    ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 43;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(58, -44); ctx.stroke();
    ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = 34;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(58, -44); ctx.stroke();
    ctx.fillStyle = '#f0c193'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(78, -60, 26, 0, 6.2832); ctx.fill(); ctx.stroke();
    // fingers wave
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(84 + i * 13, -82 + Math.abs(i) * 5, 9, 0, 6.2832); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    // head
    ctx.fillStyle = '#f0c193'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(0, -322, 62, 66, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    // ears
    ctx.beginPath(); ctx.ellipse(-62, -316, 12, 18, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(62, -316, 12, 18, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    // beard
    ctx.fillStyle = '#7a5632';
    ctx.beginPath();
    ctx.moveTo(-58, -316);
    ctx.quadraticCurveTo(-76, -270, -46, -246);
    ctx.quadraticCurveTo(-24, -220, 0, -224);
    ctx.quadraticCurveTo(24, -220, 46, -246);
    ctx.quadraticCurveTo(76, -270, 58, -316);
    ctx.quadraticCurveTo(38, -286, 18, -292);
    ctx.quadraticCurveTo(0, -280, -18, -292);
    ctx.quadraticCurveTo(-38, -286, -58, -316);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // mouth (behind moustache) animated when talking
    const mo = talk ? 8 + Math.abs(Math.sin(t * 22)) * 10 : 4;
    ctx.fillStyle = '#4a1c18';
    ctx.beginPath(); ctx.ellipse(0, -270, 17, mo, 0, 0, 6.2832); ctx.fill();
    if (talk) { ctx.fillStyle = '#fff8ea'; rrect(ctx, -10, -276, 20, 6, 2); ctx.fill(); }
    // moustache
    ctx.fillStyle = '#6b4526'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(-17, -284, 22, 10, 0.25, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(17, -284, 22, 10, -0.25, 0, 6.2832); ctx.fill(); ctx.stroke();
    // nose
    ctx.fillStyle = '#e8a97e'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, -306, 22, 17, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    // eyes
    const blink = (Math.floor(t * 2.2) % 7 === 3 && (t * 2.2) % 1 < 0.16);
    for (const ex of [-24, 24]) {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(ex, -336, 15, blink ? 2 : 16, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
      if (!blink) {
        ctx.fillStyle = '#4a2f18';
        ctx.beginPath(); ctx.arc(ex - 4, -334, 6.5, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.arc(ex - 6, -337, 2.2, 0, 6.2832); ctx.fill();
      }
    }
    // bushy eyebrows
    ctx.fillStyle = '#6b4526'; ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 4;
    ctx.save(); ctx.translate(-27, -360); ctx.rotate(-0.22); rrect(ctx, -18, -7, 36, 13, 6); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.translate(27, -360); ctx.rotate(0.22); rrect(ctx, -18, -7, 36, 13, 6); ctx.fill(); ctx.stroke(); ctx.restore();
    // upside-down terracotta pot on head
    ctx.fillStyle = '#c96a3a'; ctx.strokeStyle = '#5a2c12'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-64, -378); ctx.lineTo(-48, -432); ctx.lineTo(48, -432); ctx.lineTo(64, -378); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e08a56'; rrect(ctx, -72, -388, 144, 20, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; rrect(ctx, -40, -424, 14, 34, 6); ctx.fill();
    // sprout from pot
    const sway = Math.sin(t * 2.1) * 6;
    ctx.strokeStyle = '#3f8f2f'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, -432); ctx.quadraticCurveTo(4 + sway * 0.5, -460, sway, -478); ctx.stroke();
    ctx.fillStyle = '#59b53c'; ctx.strokeStyle = '#2f6b22'; ctx.lineWidth = 4;
    ctx.save(); ctx.translate(sway, -478); ctx.rotate(-0.55 + sway * 0.01);
    ctx.beginPath(); ctx.ellipse(-22, 0, 24, 12, 0, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.translate(sway, -478); ctx.rotate(0.5 + sway * 0.01);
    ctx.beginPath(); ctx.ellipse(20, -6, 22, 11, 0, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.restore();
  };
  App.prototype._drawDave = function (ctx) {
    const d = this.dave;
    if (!d) return;
    const t = this.time;
    const st = DAVE_STEPS[d.step];
    // --- PvZ-style front yard scene
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.66);
    sky.addColorStop(0, '#7cc8ff'); sky.addColorStop(0.65, '#c9ecff'); sky.addColorStop(1, '#f3f7d8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // sun
    ctx.fillStyle = 'rgba(255,240,150,0.9)';
    ctx.beginPath(); ctx.arc(W - 170, 108, 52, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,150,0.25)'; ctx.beginPath(); ctx.arc(W - 170, 108, 84, 0, 6.2832); ctx.fill();
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of [[260, 92, 1], [640, 128, 0.75], [980, 78, 0.9]]) {
      ctx.beginPath(); ctx.ellipse(c[0] + Math.sin(t * 0.2 + c[0]) * 16, c[1], 74 * c[2], 26 * c[2], 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(c[0] + 44 * c[2] + Math.sin(t * 0.2 + c[0]) * 16, c[1] - 16 * c[2], 46 * c[2], 24 * c[2], 0, 0, 6.2832); ctx.fill();
    }
    // distant hills
    ctx.fillStyle = '#8fc97a';
    ctx.beginPath(); ctx.ellipse(220, H * 0.68, 420, 120, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(950, H * 0.68, 480, 130, 0, 0, 6.2832); ctx.fill();
    // house on the left
    ctx.fillStyle = '#f2e2c4'; ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 5;
    ctx.fillRect(40, 232, 290, 232);
    ctx.fillStyle = '#b4482f'; ctx.beginPath(); ctx.moveTo(10, 240); ctx.lineTo(185, 118); ctx.lineTo(360, 240); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(150, 336, 86, 128); ctx.strokeRect(150, 336, 86, 128);
    ctx.fillStyle = '#9fd8ff'; ctx.fillRect(72, 302, 62, 62); ctx.strokeRect(72, 302, 62, 62);
    ctx.beginPath(); ctx.moveTo(103, 302); ctx.lineTo(103, 364); ctx.moveTo(72, 333); ctx.lineTo(134, 333); ctx.stroke();
    // picket fence
    for (let x = 360; x < W + 20; x += 46) {
      ctx.fillStyle = '#fbf7ee'; ctx.strokeStyle = '#8b8475'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, 340); ctx.lineTo(x + 14, 320); ctx.lineTo(x + 28, 340); ctx.lineTo(x + 28, 470); ctx.lineTo(x, 470); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#fbf7ee'; ctx.strokeStyle = '#8b8475'; ctx.fillRect(350, 376, W - 350, 14); ctx.strokeRect(350, 376, W - 350, 14);
    ctx.fillRect(350, 432, W - 350, 14); ctx.strokeRect(350, 432, W - 350, 14);
    // lawn
    const lawn = ctx.createLinearGradient(0, 458, 0, H);
    lawn.addColorStop(0, '#86d957'); lawn.addColorStop(1, '#3f9a34');
    ctx.fillStyle = lawn; ctx.fillRect(0, 458, W, H - 458);
    ctx.strokeStyle = 'rgba(30,90,25,0.16)'; ctx.lineWidth = 3;
    for (let i = 0; i < 22; i++) { const gx = 20 + i * 60, gy = 492 + (i % 4) * 26; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 4, gy - 12); ctx.moveTo(gx + 8, gy); ctx.lineTo(gx + 12, gy - 10); ctx.stroke(); }

    // --- step illustration in the yard
    const ax = 350, ay = 210;
    if (st.art === 'eggs') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; rrectFill(ctx, 120, 190, 420, 250, 26, 'rgba(255,255,255,0.42)', 'rgba(120,80,40,0.35)', 4);
      // nest with stolen eggs + cheeky pig
      ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 8;
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(250, 352, 112 - i * 5, 28, 0, 0.15 + i * 0.2, 0.7 + i * 0.2); ctx.stroke(); }
      ctx.fillStyle = '#fff6e0'; ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4;
      for (const e of [[210, 322, -0.2], [252, 310, 0.1], [295, 324, 0.25]]) {
        ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(e[2]);
        ctx.beginPath(); ctx.ellipse(0, 0, 24, 30, 0, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      this._codexArt(ctx, 'classic', 'PIGLETTE_SMALL_01', 452, 292, 104, 96);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; rrectFill(ctx, 388, 196, 150, 44, 14, 'rgba(255,255,255,0.9)', 'rgba(120,80,40,0.4)', 3);
      ctx.fillStyle = '#7a3a10'; ctx.font = '900 20px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('坏蛋！偷蛋！', 463, 218);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else if (st.art === 'sling') {
      rrectFill(ctx, 104, 176, 520, 286, 26, 'rgba(255,255,255,0.38)', 'rgba(120,80,40,0.35)', 4);
      // slingshot + pulled bird + dashed trajectory + pig target
      ctx.save();
      ctx.strokeStyle = '#6b3f1a'; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(196, 420); ctx.lineTo(196, 320); ctx.lineTo(158, 262); ctx.moveTo(196, 320); ctx.lineTo(236, 262); ctx.stroke();
      ctx.strokeStyle = '#8a5426'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(196, 420); ctx.lineTo(196, 320); ctx.lineTo(158, 262); ctx.moveTo(196, 320); ctx.lineTo(236, 262); ctx.stroke();
      // bands to pulled bird
      ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(158, 262); ctx.lineTo(126, 344); ctx.moveTo(236, 262); ctx.lineTo(126, 344); ctx.stroke();
      this._codexArt(ctx, 'classic', 'BIRD_RED', 126, 344, 74, 68);
      // drag arrow
      ctx.strokeStyle = '#ffdf3a'; ctx.lineWidth = 8; ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(196, 306); ctx.lineTo(126, 374); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(126, 374); ctx.lineTo(136, 346); ctx.moveTo(126, 374); ctx.lineTo(156, 366); ctx.stroke();
      // dashed flight trajectory
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.setLineDash([10, 12]);
      ctx.beginPath(); ctx.moveTo(236, 258); ctx.quadraticCurveTo(360, 196, 512, 306); ctx.stroke();
      ctx.setLineDash([]);
      this._codexArt(ctx, 'classic', 'PIGLETTE_SMALL_01', 520, 330, 68, 64);
      ctx.fillStyle = '#ffdf3a'; ctx.font = '900 17px "Microsoft YaHei", sans-serif';
      ctx.fillText('往后拉 → 松手发射', 286, 438);
      ctx.restore();
    } else if (st.art === 'birds') {
      rrectFill(ctx, 90, 186, 550, 250, 24, 'rgba(255,255,255,0.4)', 'rgba(120,80,40,0.35)', 4);
      const show = [['RedBird', 'classic'], ['YellowBird', 'classic'], ['SmallBlueBird', 'classic'], ['BlackBird', 'classic'], ['BasicBird2', 'classic'], ['BoomerangBird', 'classic'], ['PinkBird', 'seasons'], ['RedBigBird', 'classic']];
      for (let i = 0; i < show.length; i++) {
        const it = CODEX_BIRDS.find(b => b.key === show[i][0]);
        if (!it) continue;
        const bx = 138 + (i % 4) * 122, by = 242 + ((i / 4) | 0) * 100;
        rrectFill(ctx, bx - 48, by - 42, 96, 84, 14, 'rgba(60,36,14,0.7)', 'rgba(255,225,170,0.45)', 2.5);
        this._codexArt(ctx, it.kind, it.sprite, bx, by - 4, 66, 58);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff3d8';
        ctx.fillText(it.tag || '', bx, by + 30);
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7a3a10';
      ctx.fillText('飞行中点击 / 空格 = 释放必杀技！', 130, 408);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else if (st.art === 'stars') {
      rrectFill(ctx, 104, 190, 520, 260, 24, 'rgba(255,255,255,0.4)', 'rgba(120,80,40,0.35)', 4);
      for (let i = 0; i < 3; i++) miniStar(ctx, 190 + i * 104, 286, 42, i === 1 ? '#ffd928' : '#ffe680', '#a86a00');
      this._codexArt(ctx, 'classic', 'GOLDEN_EGG_1', 274, 392, 72, 76);
      ctx.fillStyle = '#7a3a10'; ctx.font = '900 18px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('星星 + 鸟蛋 → 孵化实验室', 364, 392);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else if (st.art === 'hybrid') {
      rrectFill(ctx, 90, 182, 552, 270, 24, 'rgba(255,255,255,0.42)', 'rgba(120,80,40,0.35)', 4);
      // two parents -> combined hybrid + weapon icons
      const pa = CODEX_BIRDS.find(b => b.key === 'RedBird'), pb = CODEX_BIRDS.find(b => b.key === 'YellowBird');
      rrectFill(ctx, 118, 242, 104, 96, 16, 'rgba(60,36,14,0.7)', 'rgba(255,225,170,0.45)', 2.5);
      if (pa) this._codexArt(ctx, pa.kind, pa.sprite, 170, 283, 70, 60);
      rrectFill(ctx, 118, 352, 104, 96, 16, 'rgba(60,36,14,0.7)', 'rgba(255,225,170,0.45)', 2.5);
      if (pb) this._codexArt(ctx, pb.kind, pb.sprite, 170, 393, 70, 60);
      ctx.fillStyle = '#7a3a10'; ctx.font = '900 32px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('+', 252, 320); ctx.fillText('→', 318, 344);
      try {
        const nm = this._ensureHybridSprite({ id: 'dave_preview', pa: 'RedBird', pb: 'YellowBird', weapon: 'laser' });
        const spr = Bank.globalSprites[nm];
        if (spr) ctx.drawImage(spr.canvas, 344, 250, 170, 170);
      } catch (e) {}
      const wps = ['hammer', 'bomb', 'laser', 'boomerang', 'shield'];
      for (let i = 0; i < wps.length; i++) this._drawLabWeapon(ctx, wps[i], 534 + (i % 3) * 54, 300 + ((i / 3) | 0) * 62, 0.52);
      ctx.fillStyle = '#7a3a10'; ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
      ctx.fillText('拆零件 · 重组装 · 装配武器', 372, 436);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else {
      rrectFill(ctx, 130, 220, 460, 170, 26, 'rgba(255,255,255,0.42)', 'rgba(120,80,40,0.35)', 4);
      ctx.fillStyle = '#7a3a10'; ctx.font = '900 24px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('瞄准绿猪 · 发射小鸟 · 释放必杀技！', 360, 306);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }

    // --- Dave himself on the right
    const dk = Math.min(1, d.t / 0.35), de = 1 - Math.pow(1 - dk, 3);
    ctx.save();
    ctx.globalAlpha = Math.min(1, dk + 0.15);
    this._drawDaveFigure(ctx, 1040 + (1 - de) * 120, 560, 0.98, { talk: d.talk, wave: true });
    ctx.restore();

    // --- dialogue panel
    const px = 64, py = H - 196, pw = W - 128, ph = 166;
    const sk = Math.min(1, d.t / 0.28);
    ctx.save();
    ctx.globalAlpha = sk;
    ctx.translate(0, (1 - sk) * 26);
    rrectFill(ctx, px + 5, py + 8, pw, ph, 24, 'rgba(0,0,0,0.4)', null, 0);
    rrectFill(ctx, px, py, pw, ph, 24, 'rgba(44,26,10,0.94)', '#2a1404', 6);
    rrectFill(ctx, px + 9, py + 9, pw - 18, ph - 18, 17, 'rgba(255,243,214,0.96)', 'rgba(110,70,25,0.55)', 3);
    // name plate
    rrectFill(ctx, px + 30, py - 22, 176, 44, 16, '#6a3c14', '#2e1606', 4);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe27a';
    ctx.fillText('疯狂戴夫', px + 118, py + 2);
    // text with typewriter
    const full = st.text;
    const shown = full.slice(0, Math.floor(d.shown));
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 21px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a2c0e';
    const lines = [];
    for (const para of shown.split('\n')) {
      const ws2 = wrapLines(ctx, para || ' ', pw - 120);
      for (const ln of ws2) lines.push(ln);
    }
    lines.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, px + 46, py + 28 + i * 29));
    // continue prompt
    const doneTyping = d.shown >= full.length;
    const blink2 = 0.55 + 0.45 * Math.sin(t * 6);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.font = '900 17px "Microsoft YaHei", sans-serif';
    ctx.globalAlpha = sk * (doneTyping ? blink2 : 0.35);
    ctx.fillStyle = '#a0561a';
    const ptxt = d.step === DAVE_STEPS.length - 1 ? '点击 / 空格：出发 ▶' : '点击 / 空格：继续 ▶';
    ctx.fillText(ptxt, px + pw - 34, py + ph - 26);
    // page dots
    ctx.globalAlpha = sk;
    for (let i = 0; i < DAVE_STEPS.length; i++) {
      const dx = px + 46 + i * 20, dy = py + ph - 24;
      ctx.beginPath(); ctx.arc(dx, dy, 6, 0, 6.2832);
      ctx.fillStyle = i === d.step ? '#ffb020' : 'rgba(120,80,40,0.3)'; ctx.fill();
    }
    ctx.restore();
    // buttons: full screen = advance (lowest), skip pill = skip (highest)
    this.buttons = [];
    this.buttons.push({ x: 0, y: 0, w: W, h: H, cb: () => this._daveAdvance() });
    this._classicPill(ctx, W - 92, 36, 132, 40, '跳过教学 ▶', () => { Sound.sfx('menu_back', 0.3); this._daveSkip(); }, { bg: 'rgba(44,26,10,0.82)', bgHover: 'rgba(90,55,22,0.95)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.65)', fontSize: 16 });
  };

  /* =====================================================================================
     REV6 — official Angry Birds Rio 2.2.0 / Angry Birds Star Wars / Star Wars II integration
     (datasets: window.RIO_DATA / SW_DATA / SW2_DATA; welcome slides, episode & level select,
     story chapters and American comic-book bridges are wired below). */
  const VER_INFO = {
    rio: {
      name: 'Angry Birds Rio', short: 'RIO', tag: 'RIO 2.2.0', data: 'RIO_DATA', save: 'ab_rio_pc_web_save_v1',
      c1: '#ffd84a', c2: '#e8841a', accent: '#ff8a2a',
      cast: [['R2_RedBird', 0.13, 118], ['R2_YellowBird', 0.23, 98], ['R2_SmallBlueBird', 0.32, 80], ['R2_BlackBird', 0.41, 112],
             ['R2_WhiteBird', 0.5, 122], ['R2_BoomerangBird', 0.6, 104], ['R2_GlobeBird', 0.69, 94], ['R2_PinkBird', 0.78, 88]]
    },
    sw: {
      name: 'Angry Birds Star Wars', short: 'STAR WARS', tag: 'STAR WARS', data: 'SW_DATA', save: 'ab_sw_pc_web_save_v1',
      c1: '#ffe066', c2: '#2aa4d8', accent: '#ffd23a',
      cast: [['RedBird_3', 0.14, 124], ['LaserBird_2', 0.24, 106], ['SmallBlueBird_3', 0.33, 78], ['PinkBird_2', 0.42, 118],
             ['RedBigBird_2', 0.52, 138], ['BlackBird_3', 0.62, 116], ['Lando_1', 0.71, 108], ['BirdR2D2_1', 0.8, 96]]
    },
    sw2: {
      name: 'Angry Birds Star Wars II', short: 'STAR WARS II', tag: 'STAR WARS II', data: 'SW2_DATA', save: 'ab_sw2_pc_web_save_v1',
      c1: '#ffe066', c2: '#d83a2a', accent: '#ff5a3a',
      cast: [['BirdQuiGon', 0.13, 122], ['BirdObiWan', 0.23, 112], ['BirdYoda', 0.32, 90], ['BirdPadme', 0.41, 96],
             ['BirdAnakinEp1', 0.5, 108], ['BirdMaceWindu', 0.59, 116], ['BirdJarJar', 0.68, 114], ['PigDarthMaul', 0.79, 120]]
    }
  };
  window.VER_INFO = VER_INFO;
  App.prototype._isVerMode = function (mode) { return mode === 'rio' || mode === 'sw' || mode === 'sw2'; };
  App.prototype._verData = function (mode) {
    const info = VER_INFO[mode];
    return (info && window[info.data]) || {};
  };

  /* ---------------- dataset switching / meta / saves */
  const _vOrigSetDataset = App.prototype._setDataset;
  App.prototype._setDataset = function (mode) {
    if (!this._isVerMode(mode)) return _vOrigSetDataset.call(this, mode);
    const changed = (this.dataset !== mode);
    this.dataset = mode;
    const d = this._verData(mode) || {};
    window.ACTIVE_CD = d;
    Bank.setMode(mode);
    Sound.setIndex(d.audio || {});
    return changed;
  };
  App.prototype._kindOfLevel = function (key) {
    if (window.RIO_DATA && window.RIO_DATA.levels && window.RIO_DATA.levels[key]) return 'rio';
    if (window.SW_DATA && window.SW_DATA.levels && window.SW_DATA.levels[key]) return 'sw';
    if (window.SW2_DATA && window.SW2_DATA.levels && window.SW2_DATA.levels[key]) return 'sw2';
    if (window.SEASONS_DATA && window.SEASONS_DATA.levels && window.SEASONS_DATA.levels[key]) return 'seasons';
    return 'classic';
  };
  const _vOrigBuildMeta = App.prototype._buildMeta;
  App.prototype._buildMeta = function (kind) {
    if (!this._isVerMode(kind)) return _vOrigBuildMeta.call(this, kind);
    this._metaCache = this._metaCache || {};
    if (this._metaCache[kind]) return this._metaCache[kind];
    const data = this._verData(kind) || {};
    const tag = VER_INFO[kind].short.replace(/\s+/g, '');
    const map = {};
    for (const ch of (data.chapters || [])) {
      for (let pi = 0; pi < ch.pages.length; pi++) {
        const pg = ch.pages[pi];
        pg.levels.forEach((lv, idx) => {
          map[lv.key] = {
            kind: kind, chapter: ch, page: pg, pageIdx: pi, idx: idx, total: pg.levels.length,
            intro: '', clear: '', label: tag + '-' + (ch.ep || 0) + '-' + (pi + 1) + '-' + (idx + 1)
          };
        });
      }
    }
    this._metaCache[kind] = map;
    return map;
  };
  const _vOrigClassicLevelMeta = App.prototype.classicLevelMeta;
  App.prototype.classicLevelMeta = function (key) {
    const kind = this._kindOfLevel(key);
    if (!this._isVerMode(kind)) return _vOrigClassicLevelMeta.call(this, key);
    const map = this._buildMeta(kind);
    const m = map[key];
    if (!m) return { kind: kind, label: key };
    const ch = m.chapter;
    let nextKey = null;
    if (m.idx + 1 < m.page.levels.length) nextKey = m.page.levels[m.idx + 1].key;
    else if (m.pageIdx + 1 < ch.pages.length) nextKey = ch.pages[m.pageIdx + 1].levels[0].key;
    else {
      const list = this._verData(kind).chapters || [];
      const ci = list.indexOf(ch);
      if (ci >= 0 && ci + 1 < list.length) nextKey = list[ci + 1].pages[0].levels[0].key;
    }
    return { kind: kind, chapter: ch, page: m.page, pageIdx: m.pageIdx, idx: m.idx, total: m.page.levels.length, intro: '', clear: '', label: m.label, nextKey: nextKey };
  };
  const _vOrigVersionLevels = App.prototype._versionLevels;
  App.prototype._versionLevels = function (kind) {
    if (this._isVerMode(kind)) return (this._verData(kind) || {}).levels || {};
    return _vOrigVersionLevels ? _vOrigVersionLevels.call(this, kind) : {};
  };
  App.prototype._verSave = function (mode) {
    this.verSaves = this.verSaves || {};
    if (!this.verSaves[mode]) this.verSaves[mode] = this._loadSave(VER_INFO[mode].save);
    return this.verSaves[mode];
  };
  App.prototype._saveVer = function (mode) {
    try { localStorage.setItem(VER_INFO[mode].save, JSON.stringify(this._verSave(mode))); } catch (e) {}
  };
  const _vOrigRecordResult = App.prototype.recordClassicResult;
  App.prototype.recordClassicResult = function (key, score, stars) {
    const kind = this._kindOfLevel(key);
    if (this._isVerMode(kind)) {
      const save = this._verSave(kind);
      const rec = save[key] || { stars: 0, score: 0 };
      rec.stars = Math.max(rec.stars || 0, stars);
      rec.score = Math.max(rec.score || 0, score);
      save[key] = rec;
      this._saveVer(kind);
      return;
    }
    return _vOrigRecordResult.call(this, key, score, stars);
  };
  App.prototype._verStars = function (mode) {
    const data = this._verData(mode) || {}, save = this._verSave(mode) || {};
    let s = 0;
    for (const ch of (data.chapters || [])) for (const k of (ch.levels || [])) { const r = save[k]; if (r) s += r.stars || 0; }
    return s;
  };
  App.prototype._verChapterStars = function (mode, ch) {
    const save = this._verSave(mode) || {};
    let s = 0;
    for (const k of ((ch && ch.levels) || [])) { const r = save[k]; if (r) s += r.stars || 0; }
    return s;
  };

  /* ---------------- navigation */
  const _vOrigStartLevel = App.prototype.startClassicLevel;
  App.prototype.startClassicLevel = function (key, opts) {
    const kind = this._kindOfLevel(key);
    if (this._isVerMode(kind)) {
      if (!(opts && opts.hybrid)) this._hybridTrial = null;
      this._setDataset(kind);
      Sound.stopMusic();
      this._startClassicGame(key, kind);
      return;
    }
    return _vOrigStartLevel.call(this, key, opts);
  };
  App.prototype.backToClassicEpisodes = function (kind) {
    if (this._isVerMode(kind)) { this._openVerEpisodes(kind); return; }
    if (kind === 'seasons') this._openSeasonsEpisodes(); else this._openClassicEpisodes();
  };
  const _vOrigBackToLevels = App.prototype.backToClassicLevels;
  App.prototype.backToClassicLevels = function () {
    const meta = (this.game && this.game.key) ? this.classicLevelMeta(this.game.key) : null;
    if (meta && this._isVerMode(meta.kind)) {
      const kind = meta.kind, ch = meta.chapter, pi = meta.pageIdx;
      this.game = null; this.storyFlow = false;
      if (ch) this._openVerLevels(kind, ch.id, pi); else this._openVerEpisodes(kind);
      return;
    }
    return _vOrigBackToLevels.call(this);
  };

  /* ---------------- menu music / themes */
  App.prototype._verMenuTheme = function (mode) {
    const data = this._verData(mode) || {};
    const th = data.themes || {};
    if (mode === 'rio') {
      const c = (data.chapters || [])[0]; const pg = c && c.pages[0];
      return (pg && pg.theme && th[pg.theme]) ? pg.theme : (th.theme2 ? 'theme2' : Object.keys(th)[0]);
    }
    if (mode === 'sw') return th.theme_bespin_clouds_1 ? 'theme_bespin_clouds_1' : Object.keys(th)[0];
    return th.theme_menu_episode_selection ? 'theme_menu_episode_selection' : Object.keys(th)[0];
  };
  App.prototype._verMusic = function (mode, themeName) {
    const data = this._verData(mode) || {};
    const th = (data.themes || {})[themeName] || {};
    if (th.music) return th.music;
    if (mode === 'rio') return 'ab rio ambience warehouse';
    if (mode === 'sw') return 'ambience_tatooine';
    return 'ambience_coruscant_01';
  };
  App.prototype._verBackdrop = function (ctx, mode, themeName, t, speed, gp) {
    this._setDataset(mode);
    return this._drawClassicBackdropMenu(ctx, themeName, t, speed === undefined ? 0.9 : speed, gp === undefined ? 0.9 : gp);
  };
  App.prototype._preloadVersions = function () {
    if (this._verPreload) return this._verPreload;
    const list = ['rio', 'sw', 'sw2'].filter(m => window[VER_INFO[m].data] && !Bank.loadedModes[m]);
    const step = (i) => i >= list.length ? Promise.resolve() : Bank.loadMode(list[i]).then(() => step(i + 1));
    this._verPreload = step(0).catch(() => {});
    return this._verPreload;
  };
  App.prototype._openVerEpisodes = function (mode) {
    mode = this._isVerMode(mode) ? mode : 'rio';
    this._setDataset(mode);
    this.storyFlow = false;
    this.screen = 'v_episodes'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this.verMode = mode;
    const cnt = ((this._verData(mode).chapters || []).length);
    const pages = Math.max(1, Math.ceil(cnt / 10));
    if (this.verEpPage === undefined || this.verEpPageMode !== mode) { this.verEpPage = 0; this.verEpPageMode = mode; }
    this.verEpPage = clamp(this.verEpPage || 0, 0, pages - 1);
    this._fadeIn();
    this._preloadVersions();
    try { Sound.playMusic(this._verMusic(mode, this._verMenuTheme(mode))); } catch (e) {}
  };
  App.prototype._openVerLevels = function (mode, chId, pageIdx, fromStory) {
    mode = this._isVerMode(mode) ? mode : 'rio';
    this._setDataset(mode);
    this.game = null; this.screen = 'v_levels'; this.verMode = mode;
    if (typeof fromStory === 'boolean') this.storyFlow = fromStory;
    const chs = this._verData(mode).chapters || [];
    const ch = chs.find(c => c.id === chId) || chs[0];
    if (!ch) { this._openVerEpisodes(mode); return; }
    this.verChapter = ch.id;
    this.verPage = clamp(pageIdx || 0, 0, ch.pages.length - 1);
    this._fadeIn();
    this._preloadVersions();
    try { Sound.playMusic(this._verMusic(mode, ch.pages[this.verPage].theme || ch.themeKey)); } catch (e) {}
  };
  App.prototype._flipVerEpisodes = function (dir) {
    const mode = this.verMode || 'rio';
    const chs = this._verData(mode).chapters || [];
    const pages = Math.max(1, Math.ceil(chs.length / 10));
    const np = clamp((this.verEpPage || 0) + dir, 0, pages - 1);
    if (np !== this.verEpPage) { this.verEpPage = np; Sound.sfx('menu_select', 0.25); }
  };
  App.prototype._flipVerLevels = function (dir) {
    const mode = this.verMode || 'rio';
    const chs = this._verData(mode).chapters || [];
    const ch = chs.find(c => c.id === this.verChapter) || chs[0];
    if (!ch) return;
    const pi = clamp(this.verPage || 0, 0, ch.pages.length - 1), ni = pi + dir, ci = chs.indexOf(ch);
    Sound.sfx('menu_select', 0.22);
    if (ni < 0) { if (ci > 0) { const pv = chs[ci - 1]; this._openVerLevels(mode, pv.id, pv.pages.length - 1); } return; }
    if (ni >= ch.pages.length) { if (ci + 1 < chs.length) this._openVerLevels(mode, chs[ci + 1].id, 0); return; }
    this._openVerLevels(mode, ch.id, ni);
  };

  /* ---------------- character art helpers */
  App.prototype._verDefSprite = function (mode, defName) {
    const data = this._verData(mode) || {};
    const b = (data.blocks || {})[defName];
    if (!b) return null;
    for (const k of ['sprite', 'spriteFlying', 'spriteBlink']) if (b[k]) return b[k];
    return null;
  };
  App.prototype._verPigSprite = function (mode) {
    const data = this._verData(mode) || {};
    const blocks = data.blocks || {};
    const prefer = {
      rio: ['MONKEY', 'R2_BLOCK_CAGE_1', 'NIGEL_CAGE'],
      sw: ['PIG_SMALL', 'PIG_MEDIUM', 'PIG_LARGE'],
      sw2: ['LEVELGOAL_PIG_BATTLEDROID', 'LEVELGOAL_PIG_TUSKENRAIDER', 'LEVELGOAL_PIG_DROIDEKA']
    }[mode] || [];
    for (const p of prefer) {
      for (const k in blocks) {
        const b = blocks[k];
        if (b.group !== 'levelGoals' || !b.sprite) continue;
        if (k === p || (p === 'MONKEY' && /MONKEY/i.test(k + ' ' + b.sprite)) || k.indexOf(p) === 0) return b.sprite;
      }
    }
    for (const k in blocks) {
      const b = blocks[k];
      if (b.group === 'levelGoals' && b.sprite && /PIG|THEED|GUARD|CAGE/i.test(k + ' ' + b.sprite)) return b.sprite;
    }
    return null;
  };
  App.prototype._verChapterIcon = function (mode, ch, idx) {
    const info = VER_INFO[mode];
    // prefer the first controllable bird actually placed in the chapter, else rotate through the cast list
    const data = this._verData(mode) || {};
    const cache = this._verIconCache = this._verIconCache || {};
    const ck = mode + '|' + ch.id;
    if (cache[ck] !== undefined) return cache[ck];
    let out = null;
    // collect controllable birds used across the chapter (rotates by chapter index for visual variety)
    const seen = [], seenSet = {};
    for (const pg of (ch.pages || [])) {
      for (const lvl of (pg.levels || [])) {
        const lv2 = (data.levels || {})[lvl.key];
        if (!lv2) continue;
        for (const wn in (lv2.world || {})) {
          const d = (data.blocks || {})[lv2.world[wn].d];
          if (d && d.group === 'birds' && d.controllable && d.sprite && !seenSet[d.sprite]) {
            seenSet[d.sprite] = 1; seen.push(d.sprite);
          }
        }
        if (seen.length >= 4) break;
      }
      if (seen.length >= 4) break;
    }
    if (seen.length) out = seen[idx % seen.length];
    if (!out) {
      const cast = info.cast || [];
      for (let i = 0; i < cast.length; i++) {
        const nm = cast[(idx + i) % cast.length][0];
        const s = this._verDefSprite(mode, nm);
        if (s) { out = s; break; }
      }
    }
    cache[ck] = out;
    return out;
  };
  App.prototype._drawVerSpriteFit = function (ctx, name, cx, cy, maxH, bob, rot, alpha) {
    if (!name) return false;
    const r = Bank.getSprite(name);
    if (!r) return false;
    const k = Math.min(maxH / r.h, maxH / r.w * 1.35);
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha *= alpha;
    ctx.translate(cx, cy + (bob || 0));
    if (rot) ctx.rotate(rot);
    ctx.drawImage(r.canvas, -r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k);
    ctx.restore();
    return true;
  };

  /* ---------------- loading card for the extra versions */
  App.prototype._drawVerLoading = function (ctx, mode, asSlide) {
    const info = VER_INFO[mode];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#101828'); g.addColorStop(1, '#1b2c46');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 46px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(info.name.toUpperCase(), W / 2, H / 2 - 44);
    ctx.fillStyle = '#ffe9b8'; ctx.fillText(info.name.toUpperCase(), W / 2, H / 2 - 44);
    ctx.font = 'bold 22px "Microsoft YaHei", Arial, sans-serif'; ctx.fillStyle = '#bfe0ff';
    ctx.fillText('LOADING OFFICIAL ART… ' + info.tag, W / 2, H / 2 + 16);
    const bw = 440, bx = W / 2 - bw / 2, by = H / 2 + 62;
    rrectFill(ctx, bx, by, bw, 14, 7, 'rgba(255,255,255,0.16)', null, 0);
    const k = (Math.sin(this.time * 3) + 1) / 2;
    rrectFill(ctx, bx + (bw * 0.72) * k, by, bw * 0.28, 14, 7, '#ffd23a', null, 0);
    ctx.restore();
    if (!asSlide) this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
  };

  /* ---------------- welcome slides for Rio / Star Wars / Star Wars II */
  const _vOrigDrawWelcomeSlide = App.prototype._drawWelcomeSlide;
  App.prototype._drawWelcomeSlide = function (ctx, phase) {
    if (this._isVerMode(phase)) { this._drawWelcomeVer(ctx, phase); return; }
    return _vOrigDrawWelcomeSlide.call(this, ctx, phase);
  };
  App.prototype._drawVerTitle = function (ctx, mode, t) {
    const info = VER_INFO[mode];
    if (mode === 'rio') {
      const logo = Bank.getSprite('MAIN_LOGO');
      if (logo) {
        const lw = 600, lh = lw * logo.h / logo.w;
        ctx.drawImage(logo.canvas, W / 2 - lw / 2, 18 + Math.sin(t * 1.1) * 4, lw, lh);
        return lh + 20;
      }
    } else if (mode === 'sw') {
      const logo = Bank.getSprite('MAIN_MENU_LOGO');
      if (logo) {
        const lw = 620, lh = lw * logo.h / logo.w;
        ctx.drawImage(logo.canvas, W / 2 - lw / 2, 16 + Math.sin(t * 1.1) * 4, lw, lh);
        return lh + 20;
      }
    }
    // stylised title (Star Wars II + fallbacks)
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const bob = Math.sin(t * 1.1) * 3;
    const big = mode === 'sw2' ? 'STAR WARS II' : (mode === 'sw' ? 'STAR WARS' : 'RIO');
    ctx.font = '900 34px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(10,10,20,0.85)';
    ctx.strokeText('ANGRY BIRDS', W / 2, 46 + bob);
    ctx.fillStyle = '#ffe45a'; ctx.fillText('ANGRY BIRDS', W / 2, 46 + bob);
    ctx.font = '900 78px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(8,8,16,0.92)';
    ctx.strokeText(big, W / 2, 112 + bob);
    ctx.lineWidth = 8; ctx.strokeStyle = '#ffcf3a';
    ctx.strokeText(big, W / 2, 112 + bob);
    ctx.fillStyle = mode === 'sw2' ? '#e02b20' : '#2a9df4';
    ctx.fillText(big, W / 2, 112 + bob);
    ctx.restore();
    return 160;
  };
  App.prototype._drawWelcomeVer = function (ctx, mode) {
    const t = this.time, info = VER_INFO[mode];
    if (!Bank.loadedModes[mode]) { this._drawVerLoading(ctx, mode, true); return; }
    const theme = this._verMenuTheme(mode);
    const cam = this._drawClassicBackdropMenu(ctx, theme, t, 1, 0.86);
    const gy = cam.groundScreenY;
    let g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, 'rgba(8,10,22,0.58)'); g.addColorStop(1, 'rgba(8,10,22,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 200);
    g = ctx.createLinearGradient(0, H - 130, 0, H);
    g.addColorStop(0, 'rgba(8,10,22,0)'); g.addColorStop(1, 'rgba(8,10,22,0.62)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 130, W, 130);
    const th = this._drawVerTitle(ctx, mode, t);
    // subtitle
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '900 21px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,10,22,0.85)';
    const sub = info.name + ' ' + info.tag.replace(info.name.replace('Angry Birds ', '').toUpperCase(), '').trim() + ' · 官方原版';
    const subTxt = info.name.toUpperCase() + ' · 官方原版';
    ctx.strokeText(subTxt, W / 2, Math.max(172, th + 12));
    ctx.fillStyle = '#ffe85a'; ctx.fillText(subTxt, W / 2, Math.max(172, th + 12));
    ctx.restore();
    // cast standing on the ground line
    for (let i = 0; i < info.cast.length; i++) {
      const [defName, xf, hgt] = info.cast[i];
      const sp = this._verDefSprite(mode, defName);
      if (!sp) continue;
      const cx = W * xf, bob = Math.sin(t * 2.1 + i * 0.8) * 3;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(cx, gy + 4, hgt * 0.34, 9, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
      this._drawVerSpriteFit(ctx, sp, cx, gy - hgt * 0.42 + bob, hgt, 0, 0, 1);
    }
    // pig target on the right
    const pig = this._verPigSprite(mode);
    if (pig) {
      const px = W * 0.89, bobp = Math.sin(t * 2.4) * 3;
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(px, gy + 4, 34, 9, 0, 0, 6.2832); ctx.fill(); ctx.restore();
      this._drawVerSpriteFit(ctx, pig, px, gy - 52 + bobp, 112, 0, 0, 1);
    }
    // clean PLAY button
    this._drawCleanPlay(ctx, W / 2, H * 0.655, 280, 104, () => { Sound.sfx('menu_select', 0.35); this._openVerEpisodes(mode); }, info.c1, info.c2);
    // footer
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.font = 'bold 15px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,14,30,0.6)';
    const foot = info.name + ' (Original)  ★ ' + this._verStars(mode);
    ctx.strokeText(foot, 22, H - 10); ctx.fillText(foot, 22, H - 10);
    ctx.restore();
  };

  /* ---------------- welcome init / phase switching (extends the 3-slide carousel to 6 slides) */
  App.prototype._initWelcome = function () {
    this.dataset = 'space';
    this.classicSave = this._loadSave(CLASSIC_SAVE_KEY);
    this.seasonsSave = this._loadSave(SEASONS_SAVE_KEY);
    this.verSaves = {};
    this._bridgeComicsSeen = {};
    this.storyPage = 0; this._lastStoryPage = 0;
    const slides = ['classic', 'space', 'seasons'];
    for (const m of ['rio', 'sw', 'sw2']) if (window[VER_INFO[m].data]) slides.push(m);
    this.welcome = { slides: slides, idx: 0, phase: 'classic', prev: null, t: 0, fade: 1, interval: 6.5, auto: true };
    this._activeWelcomePhase('classic');
    setTimeout(() => { try { this._preloadVersions(); } catch (e) {} }, 900);
  };
  App.prototype._activeWelcomePhase = function (phase) {
    if (this._isVerMode(phase)) {
      this._setDataset(phase);
      try { Sound.playMusic(this._verMusic(phase, this._verMenuTheme(phase))); } catch (e) {}
      return;
    }
    this._setDataset(phase === 'classic' ? 'classic' : (phase === 'seasons' ? 'seasons' : 'space'));
    if (phase !== 'seasons') window.ACTIVE_CD = window.CLASSIC_DATA;
    try { this._welcomeMusic(phase); } catch (e) {}
  };
  App.prototype._drawWelcome = function (ctx) {
    const w = this.welcome || { phase: 'classic', fade: 1, idx: 0, slides: ['classic'] };
    const activate = (p) => {
      if (this._isVerMode(p)) { this._setDataset(p); return; }
      this._setDataset(p === 'seasons' ? 'seasons' : (p === 'classic' ? 'classic' : 'space'));
      window.ACTIVE_CD = (p === 'seasons') ? SD : window.CLASSIC_DATA;
    };
    if (w.fade < 1 && w.prev && w.prev !== w.phase) {
      const curDataset = this.dataset, curCD = window.ACTIVE_CD;
      activate(w.prev);
      const prevButtons = this.buttons; this.buttons = [];
      this._drawWelcomeSlide(ctx, w.prev);
      activate(w.phase);
      this.buttons = [];
      let buf = this._welcomeBuf;
      if (!buf) { buf = this._welcomeBuf = document.createElement('canvas'); buf.width = W; buf.height = H; }
      const bctx = buf.getContext('2d');
      bctx.clearRect(0, 0, W, H);
      bctx.save();
      this._drawWelcomeSlide(bctx, w.phase);
      bctx.restore();
      const curButtons = this.buttons;
      this.buttons = prevButtons;
      ctx.save();
      ctx.globalAlpha = clamp(w.fade, 0, 1);
      ctx.drawImage(buf, 0, 0);
      ctx.restore();
      for (const b of curButtons) this.buttons.push(b);
      if (this._isVerMode(curDataset)) { this._setDataset(curDataset); window.ACTIVE_CD = curCD; }
      else { this._setDataset(curDataset); window.ACTIVE_CD = curCD; }
    } else {
      this._drawWelcomeSlide(ctx, w.phase);
    }
    this._drawWelcomeOverlay(ctx);
  };

  /* ---------------- episode / level select for the extra versions */
  App.prototype._verBanner = function (ctx, text, sub) {
    ctx.save();
    ctx.font = '900 24px "Arial Black", "Microsoft YaHei", sans-serif';
    let tw = ctx.measureText(text).width;
    const w = Math.min(W - 400, Math.max(320, tw + 76));
    rrectFill(ctx, 24, 18, w, 58, 16, 'rgba(6,6,14,0.45)', null, 0);
    const bg = ctx.createLinearGradient(0, 14, 0, 72);
    bg.addColorStop(0, 'rgba(46,32,58,0.95)'); bg.addColorStop(1, 'rgba(20,12,28,0.95)');
    rrectFill(ctx, 20, 14, w, 58, 16, bg, '#f0c060', 3);
    // auto-shrink title so it fits the ribbon
    let fs = 24;
    while (tw > w - 52 && fs > 15) { fs -= 1; ctx.font = '900 ' + fs + 'px "Arial Black", "Microsoft YaHei", sans-serif'; tw = ctx.measureText(text).width; }
    ctx.fillStyle = '#fff3cf'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 42, 44);
    if (sub) {
      ctx.textAlign = 'right'; ctx.font = '900 20px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,8,18,0.85)';
      ctx.strokeText(sub, W - 28, 44);
      ctx.fillStyle = '#ffe27a'; ctx.fillText(sub, W - 28, 44);
    }
    ctx.restore();
  };
  const VER_CARD_TINT = ['#2b6f8e', '#8a3a2a', '#3f7a3a', '#6a3a8a', '#b06a1c', '#2a5a9a'];
  App.prototype._drawVerEpisodes = function (ctx) {
    const mode = this.verMode || 'rio', info = VER_INFO[mode], data = this._verData(mode);
    if (!Bank.loadedModes[mode]) { this._drawVerLoading(ctx, mode, false); return; }
    const t = this.time;
    const theme = this._verMenuTheme(mode);
    this._drawClassicBackdropMenu(ctx, theme, t, 0.9, 0.9);
    ctx.fillStyle = 'rgba(10,10,24,0.42)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.5, 0.62);
    const chs = data.chapters || [];
    const pages = Math.max(1, Math.ceil(chs.length / 10));
    const page = clamp(this.verEpPage || 0, 0, pages - 1); this.verEpPage = page;
    this._verBanner(ctx, info.name.toUpperCase() + ' · SELECT EPISODE', 'PAGE ' + (page + 1) + '/' + pages + ' · ★ ' + this._verStars(mode));
    const cw = 214, chh = 252, gx = 16, gyGap = 14, cols = 5;
    const x0 = (W - (cols * cw + (cols - 1) * gx)) / 2, y0 = 92;
    for (let i = 0; i < 10; i++) {
      const idx = page * 10 + i;
      const ch = chs[idx];
      if (!ch) break;
      const col = i % cols, row = (i / cols) | 0;
      const x = x0 + col * (cw + gx), y = y0 + row * (chh + gyGap) + Math.sin(t * 1.3 + i * 0.6) * 2.5;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      const rec = this._verChapterStars(mode, ch);
      const total = (ch.levels || []).length * 3;
      const chTheme = ch.pages[0] && ch.pages[0].theme ? ch.pages[0].theme : ch.themeKey;
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.045 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      rrectFill(ctx, 5, 7, cw, chh, 18, 'rgba(0,0,0,0.42)', null, 0);
      // dark lacquer frame
      rrectFill(ctx, 0, 0, cw, chh, 18, '#241a2c', hov ? '#ffe85a' : '#c9922a', hov ? 5 : 4);
      // art window: miniature official theme backdrop rendered inside the card
      const ax = 10, ay = 10, aw = cw - 20, ah = 128;
      ctx.save();
      rrect(ctx, ax, ay, aw, ah, 10); ctx.clip();
      ctx.fillStyle = '#0b1020'; ctx.fillRect(ax, ay, aw, ah);
      ctx.save();
      ctx.translate(ax, ay); ctx.scale(aw / W, ah / H);
      ClassicArt.drawBackdrop(ctx, chTheme, { camX: Math.sin(t * 0.26 + i) * 140, groundY: H * 0.84, zoom: H / 768, time: t });
      ctx.restore();
      // bottom shade inside art window
      const sg = ctx.createLinearGradient(0, ay + ah * 0.55, 0, ay + ah);
      sg.addColorStop(0, 'rgba(10,8,18,0)'); sg.addColorStop(1, 'rgba(10,8,18,0.55)');
      ctx.fillStyle = sg; ctx.fillRect(ax, ay, aw, ah);
      // chapter emblem (bird from the chapter)
      const ic = this._verChapterIcon(mode, ch, idx);
      if (ic) {
        const bob = Math.sin(t * 2 + i * 0.7) * 2;
        this._drawVerSpriteFit(ctx, ic, ax + aw - 50, ay + ah - 44 + bob, 104, 0, 0, 1);
      }
      ctx.restore();
      // titles
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      let en = ch.en || ch.id;
      let fs = 20;
      ctx.font = '900 ' + fs + 'px "Arial Black", Impact, "Microsoft YaHei", sans-serif';
      while (ctx.measureText(en).width > cw - 26 && fs > 12) { fs -= 1; ctx.font = '900 ' + fs + 'px "Arial Black", Impact, "Microsoft YaHei", sans-serif'; }
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,10,4,0.9)';
      ctx.strokeText(en, cw / 2, 160);
      ctx.fillStyle = hov ? '#ffe85a' : '#fff3cf'; ctx.fillText(en, cw / 2, 160);
      ctx.font = 'bold 12px "Microsoft YaHei", Arial, sans-serif';
      ctx.fillStyle = '#c9b490';
      let sub = ch.sub || '';
      if (ctx.measureText(sub).width > cw - 18) sub = sub.slice(0, 30) + '…';
      ctx.fillText(sub, cw / 2, 182);
      // progress bar
      const pbw = cw - 44;
      rrectFill(ctx, 22, 200, pbw, 10, 5, 'rgba(255,255,255,0.14)', null, 0);
      if (rec > 0 && total > 0) rrectFill(ctx, 22, 200, Math.max(6, pbw * Math.min(1, rec / total)), 10, 5, '#ffc22e', null, 0);
      ctx.font = '900 13px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#ffe27a';
      ctx.fillText('★ ' + rec + '/' + total + '  ·  ' + (ch.levels || []).length + ' LEVELS', cw / 2, 226);
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => { Sound.sfx('menu_select', 0.35); this._openVerLevels(mode, ch.id, 0); } });
    }
    if (pages > 1) {
      const ny = H - 36;
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 46, ny, 46, page > 0 ? () => { Sound.sfx('menu_select', 0.3); this.verEpPage = page - 1; } : null, { alpha: page > 0 ? 1 : 0.28, glyph: '◀' });
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 46, ny, 46, page + 1 < pages ? () => { Sound.sfx('menu_select', 0.3); this.verEpPage = page + 1; } : null, { alpha: page + 1 < pages ? 1 : 0.28, glyph: '▶', flipX: true });
      ctx.save();
      for (let i = 0; i < pages; i++) {
        ctx.beginPath(); ctx.arc(W / 2 + (i - (pages - 1) / 2) * 22, ny, 7, 0, 6.2832);
        ctx.fillStyle = i === page ? '#ffe14a' : 'rgba(255,255,255,0.42)'; ctx.fill();
        ctx.strokeStyle = 'rgba(20,12,6,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
      }
      ctx.restore();
    }
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
    this._codexStoryPills(ctx);
  };
  App.prototype._drawVerLevels = function (ctx) {
    const mode = this.verMode || 'rio', info = VER_INFO[mode], data = this._verData(mode);
    if (!Bank.loadedModes[mode]) { this._drawVerLoading(ctx, mode, false); return; }
    const t = this.time;
    const chs = data.chapters || [];
    const ch = chs.find(c => c.id === this.verChapter) || chs[0];
    if (!ch) { this._openVerEpisodes(mode); return; }
    const pageIdx = clamp(this.verPage || 0, 0, ch.pages.length - 1);
    this.verPage = pageIdx;
    const pg = ch.pages[pageIdx];
    const themeName = pg.theme || ch.themeKey || this._verMenuTheme(mode);
    this._drawClassicBackdropMenu(ctx, themeName, t, 0.7, 0.9);
    ctx.fillStyle = 'rgba(10,10,26,0.24)'; ctx.fillRect(0, 0, W, H);
    this._drawVignette(ctx, 0.46, 0.58);
    const title = (info.short + ' · ' + ch.en + '  (' + (pageIdx + 1) + '/' + ch.pages.length + ')');
    this._verBanner(ctx, title, '★ ' + this._verChapterStars(mode, ch) + '/' + ((ch.levels || []).length * 3));
    const levels = pg.levels || [];
    const cols = pg.cols || Math.min(7, levels.length), rows = pg.rows || Math.ceil(levels.length / cols);
    const region = { x: 196, y: 136, w: W - 392, h: 470 };
    this._drawLevelTiles(ctx, levels, cols, rows, region, this._verSave(mode), (key) => this.startClassicLevel(key), 8);
    const hasPrev = pageIdx > 0 || chs.indexOf(ch) > 0;
    const hasNext = pageIdx + 1 < ch.pages.length || chs.indexOf(ch) + 1 < chs.length;
    this._drawWorldNav(ctx, pageIdx, ch.pages.length,
      hasPrev ? () => this._flipVerLevels(-1) : null,
      hasNext ? () => this._flipVerLevels(1) : null);
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 54, H - 48, 64, () => { Sound.sfx('menu_back', 0.3); this._openVerEpisodes(mode); });
    this._codexStoryPills(ctx);
  };

  /* =====================================================================================
     REV6 part 2 — unified 7-page story map covering Classic, Space, Seasons, Rio, Star Wars, Star Wars II
     with American comic-book / space-comic bridge issues (#1..#8). */
  const STORY_PAGES2 = [
    ['c1', 'c2', 'c3', 'b1', 's1', 's2', 's3', 's4', 's5', 's6', 'b2'],
    ['c4', 'c5', 'c6', 'c7', 'c8', 'b3'],
    ['se1', 'se2', 'se3', 'se4', 'se5', 'se6', 'se7', 'se8', 'se9', 'se10'],
    ['se11', 'se12', 'se13', 'se14', 'se15', 'se16', 'se17', 'se18', 'se19', 'b4'],
    ['rio_1', 'rio_2', 'rio_3', 'rio_4', 'rio_5', 'rio_6', 'rio_7', 'rio_8', 'rio_9', 'rio_10', 'rio_11', 'rio_12', 'rio_13', 'b5'],
    ['sw_1', 'sw_2', 'sw_3', 'sw_4', 'sw_5', 'sw_6', 'sw_7', 'sw_8', 'sw_bonus', 'b6'],
    ['sw2_1', 'sw2_2', 'sw2_3', 'sw2_4', 'sw2_5', 'sw2_6', 'sw2_7', 'sw2_8', 'sw2_chapter_bonus_light', 'sw2_chapter_bonus_dark', 'b7']
  ];
  const STORY_ORDER2 = [].concat.apply([], STORY_PAGES2);
  const STORY_BRIDGES2 = [
    { id: 'b1', comic: 'bridge_intro_space', title: 'BLAST OFF!', color: '#e02b20' },
    { id: 'b2', comic: 'bridge_return', title: 'BACK HOME!', color: '#2b6fe0' },
    { id: 'b3', comic: 'bridge_seasons', title: 'SEASON PORTAL!', color: '#e07a1c' },
    { id: 'b4', comic: 'bridge_rio', title: 'RIO CALLING!', color: '#2fa86a' },
    { id: 'b5', comic: 'bridge_starwars', title: 'FORCE AWAKENS!', color: '#f0b21a' },
    { id: 'b6', comic: 'bridge_sw2', title: 'TWO SIDES!', color: '#c0302a' },
    { id: 'b7', comic: 'bridge_finale2', title: 'FOREVER!', color: '#3fae4a' }
  ];
  const SPACE_TITLES2 = { theme1: 'PIG BANG', theme2: 'COLD CUTS', theme3: 'DANGER ZONE', theme4: 'FRY ME TO THE MOON', theme5: 'RED PLANET', theme6: 'PIG DIPPER' };
  App.prototype._storyStages = function () {
    if (this._storyStageList2) return this._storyStageList2;
    const list = [], byId = {};
    for (const ch of (window.CLASSIC_DATA.chapters || [])) {
      const st = { id: 'c' + ch.ep, type: 'classic', ch: ch, title: ch.cn, icon: CLASSIC_ICON[ch.id] || 'BIRD_RED' };
      list.push(st); byId[st.id] = st;
    }
    for (const ch of (SD.chapters || [])) {
      const n = (SD.chapters || []).indexOf(ch) + 1;
      const st = { id: 'se' + n, type: 'seasons', ch: ch, title: ch.cn, icon: SEASON_THUMB[ch.id] || 'GOLDEN_EGG_1' };
      list.push(st); byId[st.id] = st;
    }
    for (let i = 1; i <= 6; i++) {
      const sid = 'theme' + i;
      const ch = (D.chapters || []).find(c => c.id === sid);
      if (!ch) continue;
      const st = { id: 's' + i, type: 'space', chId: sid, ch: ch, title: SPACE_TITLES2[sid] || ch.cn, colors: SPACE_COLORS[i - 1] };
      list.push(st); byId[st.id] = st;
    }
    for (const mode of ['rio', 'sw', 'sw2']) {
      const data = this._verData(mode) || {};
      const chs = data.chapters || [];
      for (let i = 0; i < chs.length; i++) {
        const ch = chs[i];
        const st = { id: ch.id, type: mode, ch: ch, title: ch.en, idx: i };
        list.push(st); byId[st.id] = st;
      }
    }
    for (const b of STORY_BRIDGES2) { b.type = 'bridge'; list.push(b); byId[b.id] = b; }
    this._storyStageById = byId;
    this._storyStageList2 = list;
    return list;
  };
  App.prototype._storyPageOf = function (id) {
    for (let i = 0; i < STORY_PAGES2.length; i++) if (STORY_PAGES2[i].indexOf(id) >= 0) return i;
    return 0;
  };
  App.prototype._stageIdOfChapter = function (kind, ch) {
    if (!ch) return null;
    if (this._isVerMode(kind)) return ch.id || null;
    if (kind === 'classic') return 'c' + ch.ep;
    if (kind === 'seasons') { const i = (SD.chapters || []).indexOf(ch); return i >= 0 ? 'se' + (i + 1) : null; }
    if (kind === 'space') return SPACE_STAGE_BY_CH[ch.id] || null;
    return null;
  };
  App.prototype._storyStageProgress = function (st) {
    if (!st) return { done: 0, total: 1, pct: 0, complete: false };
    if (st.type === 'bridge') {
      const seen = !!(this.save.__bridge && this.save.__bridge[st.comic]);
      return { done: seen ? 1 : 0, total: 1, pct: seen ? 1 : 0, complete: seen };
    }
    let save;
    if (this._isVerMode(st.type)) save = this._verSave(st.type);
    else if (st.type === 'seasons') save = this.seasonsSave || {};
    else if (st.type === 'space') save = this.save || {};
    else save = this.classicSave || {};
    const levels = (st.ch && st.ch.levels) || [];
    let done = 0;
    for (const k of levels) { const r = save && save[k]; if (r && r.stars > 0) done++; }
    const total = levels.length || 1;
    return { done: done, total: levels.length, pct: done / total, complete: done >= total && levels.length > 0 };
  };
  App.prototype._openStory = function (page) {
    this._setDataset('classic');
    window.ACTIVE_CD = window.CLASSIC_DATA;
    this.screen = 'story'; this.game = null; this.storyFlow = false;
    this.storyPage = clamp(page || 0, 0, STORY_PAGES2.length - 1);
    this._storyStages();
    this._fadeIn();
    Sound.playMusic('title_theme');
  };
  App.prototype._flipStory = function (dir) {
    const p = (this.storyPage || 0) + dir;
    if (p < 0 || p >= STORY_PAGES2.length) return;
    this.storyPage = p; Sound.sfx('menu_select', 0.25);
  };
  App.prototype._storyOpenStage = function (st) {
    if (!st) return;
    this._lastStoryPage = this.storyPage || 0;
    if (st.type === 'bridge') {
      this.storyFlow = false;
      this.playBridge(st.comic, () => this._openStory(this._storyPageOf(st.id)));
      return;
    }
    if (st.type === 'classic') { this._openClassicLevels(st.ch.id, 0, true); return; }
    if (st.type === 'seasons') { this._openSeasonsLevels(st.ch.id, 0, true); return; }
    if (st.type === 'space') { this._openLevels(st.chId, true); return; }
    if (this._isVerMode(st.type)) { this._openVerLevels(st.type, st.ch.id, 0, true); return; }
  };
  App.prototype._storyContinue = function () {
    this._storyStages();
    let target = null;
    for (const id of STORY_ORDER2) {
      const st = this._storyStageById[id];
      if (st && !this._storyStageProgress(st).complete) { target = st; break; }
    }
    if (!target) {
      const all = this._storyStages();
      for (const st of all) { if (!this._storyStageProgress(st).complete) { target = st; break; } }
    }
    if (!target) target = this._storyStageById[STORY_ORDER2[STORY_ORDER2.length - 1]];
    this.storyPage = this._storyPageOf(target.id);
    this._storyOpenStage(target);
  };
  App.prototype._storyChainNext = function (curId) {
    this._storyStages();
    const idx = STORY_ORDER2.indexOf(curId);
    const nextId = idx >= 0 ? STORY_ORDER2[idx + 1] : null;
    if (!nextId) { this.storyFlow = false; this._openStory(STORY_PAGES2.length - 1); return; }
    const st = this._storyStageById[nextId];
    if (st && st.type === 'bridge') {
      this.storyFlow = true;
      this._lastStoryPage = this._storyPageOf(nextId);
      this.playBridge(st.comic, () => {
        const after = STORY_ORDER2[STORY_ORDER2.indexOf(nextId) + 1];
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
    } else if (this._isVerMode(st.type)) {
      const lv = st.ch.pages[0] && st.ch.pages[0].levels[0];
      if (lv) { this._openVerLevels(st.type, st.ch.id, 0, true); this.startClassicLevel(lv.key); }
      else { this.storyFlow = false; this._openStory(this._storyPageOf(id)); }
    } else if (st.type === 'bridge') {
      this._storyChainNext(id);
    }
  };

  /* ---------------- story screen rendering (7 pages) */
  App.prototype._storyStageIdOf = function (st) { return st ? st.id : null; };
  App.prototype._drawStoryNodeVer = function (ctx, st, cx, cy, r, t, idx, pr) {
    const hov = Math.hypot(this._mx - cx, this._my - cy) <= r * 1.12;
    const pulse = hov ? 1.07 : 1 + 0.012 * Math.sin(t * 2 + idx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(0, r * 0.92, r * 0.95, r * 0.28, 0, 0, 6.2832); ctx.fill();
    const pal = { rio: ['#ffe0a8', '#5a2a10', '#1f3a54'], sw: ['#ffe27a', '#221a08', '#0c1230'], sw2: ['#ffd0a0', '#3a1408', '#2a0f14'] }[st.type] || ['#ffe9b8', '#7a3d1a', '#5a9fd0'];
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832);
    ctx.fillStyle = pal[2]; ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r - 7, 0, 6.2832); ctx.clip();
    // themed gradient disk
    const data = this._verData(st.type) || {};
    const th = (data.themes || {})[(st.ch.pages[0] && st.ch.pages[0].theme) || st.ch.themeKey] || {};
    const c = th.color || { r: 20, g: 30, b: 60 };
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, 'rgb(' + Math.min(255, (c.r | 0) + 60) + ',' + Math.min(255, (c.g | 0) + 60) + ',' + Math.min(255, (c.b | 0) + 80) + ')');
    g.addColorStop(1, 'rgb(' + Math.max(0, (c.r | 0) - 20) + ',' + Math.max(0, (c.g | 0) - 10) + ',' + Math.max(0, (c.b | 0) + 10) + ')');
    ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
    // official chapter icon (switch sprite bank mode for this dataset)
    const prevMode = Bank.mode;
    if (prevMode !== st.type) Bank.setMode(st.type);
    const icon = this._verChapterIcon(st.type, st.ch, st.idx || 0);
    const ic = icon ? Bank.getSprite(icon) : null;
    if (ic) {
      const k = (r * 1.52) / Math.max(ic.w, ic.h);
      ctx.drawImage(ic.canvas, -ic.w * k / 2, -ic.h * k / 2 + r * 0.06, ic.w * k, ic.h * k);
    }
    if (prevMode !== Bank.mode) Bank.setMode(prevMode);
    ctx.restore();
    ctx.lineWidth = 7; ctx.strokeStyle = pal[1]; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = pal[0]; ctx.beginPath(); ctx.arc(0, 0, r - 5, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r - 10, -2.4, -1.4); ctx.stroke();
    if (pr.pct > 0.001) {
      ctx.strokeStyle = pr.complete ? '#5ff07a' : '#ffe14a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pr.pct)); ctx.stroke();
      ctx.lineCap = 'butt';
    }
    if (pr.complete) {
      ctx.fillStyle = '#3fae4a'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(r * 0.72, -r * 0.72, 15, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(r * 0.72 - 7, -r * 0.72); ctx.lineTo(r * 0.72 - 2, -r * 0.72 + 6); ctx.lineTo(r * 0.72 + 8, -r * 0.72 - 6); ctx.stroke();
    }
    ctx.restore();
    // label
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 16px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(14,8,3,0.9)';
    ctx.strokeText(st.title, cx, cy + r + 24, r * 3.6);
    ctx.fillStyle = '#ffffff'; ctx.fillText(st.title, cx, cy + r + 24, r * 3.6);
    ctx.restore();
    this.buttons.push({ x: cx - r - 8, y: cy - r - 8, w: (r + 8) * 2, h: (r + 8) * 2 + 30, cb: () => { Sound.sfx('menu_select', 0.3); this._lastStoryPage = this.storyPage || 0; this._storyOpenStage(st); } });
  };
  const _vOrigDrawNode = App.prototype._drawStoryNode;
  App.prototype._drawStoryNode = function (ctx, st, cx, cy, r, t, idx, pr) {
    if (this._isVerMode(st.type)) return this._drawStoryNodeVer(ctx, st, cx, cy, r, t, idx, pr);
    return _vOrigDrawNode.call(this, ctx, st, cx, cy, r, t, idx, pr);
  };
  App.prototype._drawStory = function (ctx) {
    const t = this.time;
    const page = clamp(this.storyPage || 0, 0, STORY_PAGES2.length - 1);
    this.storyPage = page;
    this._storyStages();
    const origCD = window.ACTIVE_CD;
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    if (page === 0) {
      this._drawClassicBackdropMenu(ctx, 'theme1', t, 0.55, 0.9);
      ctx.save();
      const g = ctx.createLinearGradient(W * 0.42, 0, W * 0.6, 0);
      g.addColorStop(0, 'rgba(10,10,45,0)'); g.addColorStop(1, 'rgba(8,8,36,0.96)');
      ctx.fillStyle = g; ctx.fillRect(W * 0.42, 0, W * 0.58, H);
      ctx.beginPath(); ctx.rect(W * 0.48, 0, W * 0.52, H); ctx.clip();
      ctx.fillStyle = 'rgba(8,8,36,0.35)'; ctx.fillRect(W * 0.48, 0, W * 0.52, H);
      window.BridgeComics.stars(ctx, W, H, t, 90, 5);
      window.BridgeComics.planet(ctx, W * 0.93, 96, 46, '#c7a8ff', '#5a2fb0', '#ffd98a');
      window.BridgeComics.planet(ctx, W * 0.78, H - 84, 34, '#a8ffd0', '#1f8a6a', null);
      ctx.restore();
      ctx.fillStyle = 'rgba(12,8,4,0.12)'; ctx.fillRect(0, 0, W, H);
    } else if (page === 1) {
      this._drawClassicBackdropMenu(ctx, 'theme1', t, 0.5, 0.9);
      const warm = ctx.createLinearGradient(0, 0, 0, H);
      warm.addColorStop(0, 'rgba(255,150,70,0.26)'); warm.addColorStop(0.5, 'rgba(255,190,100,0.10)'); warm.addColorStop(1, 'rgba(120,50,140,0.26)');
      ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
      const sun = ctx.createRadialGradient(W * 0.8, H * 0.5, 10, W * 0.8, H * 0.5, 190);
      sun.addColorStop(0, 'rgba(255,240,170,0.85)'); sun.addColorStop(0.4, 'rgba(255,190,90,0.45)'); sun.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(W * 0.8, H * 0.5, 190, 0, 6.2832); ctx.fill();
      window.BridgeComics.cloud(ctx, W * 0.18 + Math.sin(t * 0.25) * 26, 150, 1.1, 0.85);
      window.BridgeComics.cloud(ctx, W * 0.56 + Math.sin(t * 0.2 + 2) * 30, 116, 0.85, 0.75);
      ctx.fillStyle = 'rgba(12,8,4,0.05)'; ctx.fillRect(0, 0, W, H);
    } else if (page === 2 || page === 3) {
      const off = page === 3 ? 37 : 0;
      const bands = [
        { spr: 'LS_BACKGROUND', dx: -480 + off, dy: -330, tint: 'rgba(120,170,255,0.10)' },
        { spr: 'HALLOWEEN2011_SKY', dx: -160 + off, dy: -92, tint: 'rgba(60,20,90,0.14)' },
        { spr: 'LS_SUMMER_BACKGROUND', dx: 160 - off, dy: -230, tint: 'rgba(255,210,90,0.10)' },
        { spr: 'MOONCAKE_SKY', dx: 480 - off, dy: -55, tint: 'rgba(110,30,140,0.16)' }
      ];
      const seg = W / 4;
      for (let i = 0; i < 4; i++) {
        const r = Bank.getSprite(bands[i].spr);
        ctx.save();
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
    } else if (page === 4) {
      // Rio: golden sunset over the warehouse scene + halftone dots
      this._setDataset('rio');
      this._drawClassicBackdropMenu(ctx, 'theme2', t, 0.6, 0.88);
      const warm = ctx.createLinearGradient(0, 0, 0, H);
      warm.addColorStop(0, 'rgba(255,160,60,0.28)'); warm.addColorStop(0.55, 'rgba(255,210,120,0.08)'); warm.addColorStop(1, 'rgba(30,60,140,0.3)');
      ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
      window.BridgeComics.halftone(ctx, W, H, '#ffb84a', 12, 0.05);
      const sun = ctx.createRadialGradient(W * 0.18, H * 0.32, 10, W * 0.18, H * 0.32, 220);
      sun.addColorStop(0, 'rgba(255,236,160,0.7)'); sun.addColorStop(0.4, 'rgba(255,180,80,0.35)'); sun.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(W * 0.18, H * 0.32, 220, 0, 6.2832); ctx.fill();
      this._setDataset('classic');
    } else if (page === 5) {
      // Star Wars: deep space starfield + planets
      this._setDataset('sw');
      this._drawClassicBackdropMenu(ctx, 'theme_menu_tatooine_space_1', t, 0.5, 0.92);
      window.BridgeComics.planet(ctx, W * 0.86, 132, 54, '#ffd58a', '#d97b26', '#ffe9b0');
      window.BridgeComics.planet(ctx, W * 0.1, H - 150, 40, '#a8ffd0', '#1f8a6a', null);
      ctx.fillStyle = 'rgba(4,6,26,0.18)'; ctx.fillRect(0, 0, W, H);
      this._setDataset('classic');
    } else {
      // Star Wars II: dual-sided space with blue/red split tint
      this._setDataset('sw2');
      this._drawClassicBackdropMenu(ctx, 'theme_menu_episode_selection', t, 0.5, 0.92);
      const lg = ctx.createLinearGradient(0, 0, W * 0.5, 0);
      lg.addColorStop(0, 'rgba(40,110,220,0.30)'); lg.addColorStop(1, 'rgba(40,110,220,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W * 0.55, H);
      const rg = ctx.createLinearGradient(W * 0.45, 0, W, 0);
      rg.addColorStop(0, 'rgba(200,40,30,0)'); rg.addColorStop(1, 'rgba(200,40,30,0.30)');
      ctx.fillStyle = rg; ctx.fillRect(W * 0.45, 0, W * 0.55, H);
      window.BridgeComics.planet(ctx, W * 0.1, 120, 44, '#a8d0ff', '#2a4aa0', null);
      window.BridgeComics.planet(ctx, W * 0.9, H - 140, 42, '#ffb0a0', '#8a2018', null);
      this._setDataset('classic');
    }
    window.ACTIVE_CD = window.CLASSIC_DATA;
    this._drawVignette(ctx, 0.2, 0.48);
    this._drawRibbon(ctx, '联动篇章 · STORY', (page + 1) + ' / ' + STORY_PAGES2.length);
    this._classicPill(ctx, W - 96, 46, 140, 42, '▶ 继续', () => this._storyContinue(), { bg: '#b3401a', bgHover: '#d0542a', fg: '#fff2cc', border: '#3b1e0a', fontSize: 19 });
    this._classicPill(ctx, W - 248, 46, 104, 42, '图鉴', () => { Sound.sfx('menu_select', 0.3); this._openCodex('birds'); }, { bg: 'rgba(36,96,124,0.92)', bgHover: '#3f8bb0', fg: '#eaf7ff', border: 'rgba(180,230,255,0.7)', fontSize: 19 });
    const ids = STORY_PAGES2[page];
    const stages = ids.map(id => this._storyStageById[id]).filter(Boolean);
    const pos = stages.length <= 8
      ? this._storyNodePositions(stages.length, 1, 190, W - 190, 396, 396)
      : this._storyNodePositions(stages.length, 2, 116, W - 116, 252, 452);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,238,180,0.85)'; ctx.lineWidth = 6; ctx.setLineDash([14, 12]); ctx.lineDashOffset = -t * 34; ctx.lineCap = 'round';
    for (let i = 0; i + 1 < pos.length; i++) {
      const a = pos[i], b = pos[i + 1];
      if (Math.abs(a[1] - b[1]) < 12 || Math.abs(a[0] - b[0]) < 24) {
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      } else {
        const right = a[2] % 2 === 0;
        const edge = right ? W - 40 : 40;
        ctx.beginPath(); ctx.moveTo(a[0], a[1] + (b[1] > a[1] ? 48 : -48));
        ctx.quadraticCurveTo(a[0], a[1] + (b[1] > a[1] ? 108 : -108), edge, (a[1] + b[1]) / 2);
        ctx.quadraticCurveTo(b[0], b[1] + (b[1] > a[1] ? -108 : 108), b[0], b[1] + (b[1] > a[1] ? -48 : 48));
        ctx.stroke();
      }
    }
    ctx.restore();
    const nr = stages.length > 12 ? 38 : (stages.length <= 8 ? 46 : 42);
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i], p = pos[i];
      const pr = this._storyStageProgress(st);
      this._drawStoryNode(ctx, st, p[0], p[1], nr, t, i, pr);
    }
    const navY = H - 40;
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 68, navY, 50, page > 0 ? () => { Sound.sfx('menu_select', 0.3); this.storyPage = page - 1; } : null, { alpha: page > 0 ? 1 : 0.28, glyph: '◀' });
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 68, navY, 50, page + 1 < STORY_PAGES2.length ? () => { Sound.sfx('menu_select', 0.3); this.storyPage = page + 1; } : null, { alpha: page + 1 < STORY_PAGES2.length ? 1 : 0.28, glyph: '▶', flipX: true });
    ctx.save();
    for (let i = 0; i < STORY_PAGES2.length; i++) {
      ctx.beginPath(); ctx.arc(W / 2 + (i - (STORY_PAGES2.length - 1) / 2) * 22, navY, 7, 0, 6.2832);
      ctx.fillStyle = i === page ? '#ffe14a' : 'rgba(255,255,255,0.42)'; ctx.fill();
      ctx.strokeStyle = 'rgba(30,15,5,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.restore();
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 52, H - 46, 62, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
  };
  /* keep nextClassicLevel aware of ver kinds through _stageIdOfChapter wrapper (now ch.id) */
  const _vOrigNextClassicLevel = App.prototype.nextClassicLevel;
  App.prototype.nextClassicLevel = function (key) {
    const meta = this.classicLevelMeta(key);
    if (meta && this._isVerMode(meta.kind)) {
      const atEnd = meta.chapter && meta.page && (meta.idx + 1 >= meta.page.levels.length) && (meta.pageIdx + 1 >= meta.chapter.pages.length);
      const go = () => {
        if (this.storyFlow && atEnd && meta.chapter) {
          const sid = this._stageIdOfChapter(meta.kind, meta.chapter);
          if (sid) { this._storyChainNext(sid); return; }
        }
        if (meta && meta.nextKey) this.startClassicLevel(meta.nextKey, { skipIntro: true });
        else this.backToClassicLevels();
      };
      go();
      return;
    }
    return _vOrigNextClassicLevel.call(this, key);
  };

})();
