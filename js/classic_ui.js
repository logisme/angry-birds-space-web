/* Angry Birds Classic 4.0.0 web UI: rotating welcome page, Classic episode / world / level
   select, unified two-game story flow (Classic <-> Space) and bridge comics. Patches App.prototype. */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const CD = window.CLASSIC_DATA;
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  const W = 1280, H = 720;
  const App = window.App;
  if (!App || !CD) return;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const CLASSIC_SAVE_KEY = 'ab_classic_pc_web_save_v1';

  // official Chinese chapter titles extracted from LEVELSELECTION_LOCALIZATION (BTN_EPn_TEXT_CN)
  const CLASSIC_CN = { c1: '水煮蛋', c2: '大骗局', c3: '飞天猪', c4: '蛋互程', c5: '西部猪仔', c6: '地道战', c7: '生日会', c8: '捣蛋猪' };
  const EP_TITLE_SPRITE = { c1: 'BTN_EP1_TEXT_CN', c2: 'BTN_EP2_TEXT_CN', c3: 'BTN_EP3_TEXT_CN', c4: 'BTN_EP4_TEXT_CN', c5: 'BTN_EP5_TEXT_CN', c6: 'BTN_EP6_TEXT_CN', c7: 'BTN_EP7_TEXT_CN', c8: 'BTN_BADPIGGIES_TEXT_CN' };

  /* ------------------------------------------------------------ dataset switching */
  App.prototype._setDataset = function (mode) {
    mode = (mode === 'classic') ? 'classic' : 'space';
    const changed = (this.dataset !== mode);
    this.dataset = mode;
    Bank.setMode(mode);
    Sound.setIndex(mode === 'classic' ? (CD.audio || {}) : null);
    return changed;
  };

  /* ------------------------------------------------------------ classic saves */
  App.prototype._loadClassicSave = function () {
    try { return JSON.parse(localStorage.getItem(CLASSIC_SAVE_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  };
  App.prototype._saveClassic = function () {
    try { localStorage.setItem(CLASSIC_SAVE_KEY, JSON.stringify(this.classicSave)); } catch (e) {}
  };
  App.prototype.recordClassicResult = function (key, score, stars) {
    const save = this.classicSave || (this.classicSave = {});
    const rec = save[key] || { stars: 0, score: 0 };
    rec.stars = Math.max(rec.stars || 0, stars);
    rec.score = Math.max(rec.score || 0, score);
    save[key] = rec;
    this._saveClassic();
  };
  App.prototype.totalClassicStars = function () {
    let s = 0;
    for (const k in (this.classicSave || {})) if (this.classicSave[k] && this.classicSave[k].stars) s += this.classicSave[k].stars;
    return s;
  };

  /* ------------------------------------------------------------ classic level lookup */
  App.prototype._classicMetaCache = null;
  App.prototype._buildClassicMeta = function () {
    if (this._classicMetaCache) return this._classicMetaCache;
    const map = {};
    for (const ch of CD.chapters) {
      for (let pi = 0; pi < ch.pages.length; pi++) {
        const pg = ch.pages[pi];
        pg.levels.forEach((lv, idx) => {
          map[lv.key] = {
            chapter: ch, page: pg, pageIdx: pi, idx: idx, total: pg.levels.length,
            intro: lv.intro || '', clear: lv.clear || '',
            label: ch.cn + ' · ' + pg.display + '-' + (idx + 1)
          };
        });
      }
    }
    this._classicMetaCache = map;
    return map;
  };
  App.prototype.classicLevelMeta = function (key) {
    const map = this._buildClassicMeta();
    const m = map[key];
    if (!m) return { label: key };
    // next level: same page then next page then next chapter
    let nextKey = null;
    const ch = m.chapter;
    if (m.idx + 1 < m.page.levels.length) nextKey = m.page.levels[m.idx + 1].key;
    else if (m.pageIdx + 1 < ch.pages.length) nextKey = ch.pages[m.pageIdx + 1].levels[0].key;
    else {
      const ci = CD.chapters.indexOf(ch);
      if (ci >= 0 && ci + 1 < CD.chapters.length) nextKey = CD.chapters[ci + 1].pages[0].levels[0].key;
    }
    return { chapter: ch, page: m.page, pageIdx: m.pageIdx, idx: m.idx, total: m.page.levels.length, intro: m.intro, clear: m.clear, label: m.label, nextKey: nextKey };
  };

  /* ------------------------------------------------------------ classic navigation */
  App.prototype._openClassicEpisodes = function () {
    this._setDataset('classic');
    this.screen = 'c_episodes';
    this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this._fadeIn();
    Sound.playMusic('title_theme');
  };
  App.prototype._openClassicLevels = function (chId, pageIdx) {
    this._setDataset('classic');
    this.game = null;
    this.screen = 'c_levels';
    const ch = CD.chapters.find(c => c.id === chId) || CD.chapters[0];
    this.classicChapter = ch.id;
    this.classicPage = clamp(pageIdx || 0, 0, ch.pages.length - 1);
    this._fadeIn();
    const pg = ch.pages[this.classicPage];
    const th = CD.themes[pg.theme] || {};
    if (th.music) Sound.playMusic(th.music);
  };
  App.prototype.startClassicLevel = function (key, opts) {
    opts = opts || {};
    this._setDataset('classic');
    const meta = this.classicLevelMeta(key);
    if (meta && meta.intro && !opts.skipIntro && !(this._bridgeComicsSeen && this._bridgeComicsSeen[meta.intro])) {
      this._bridgeComicsSeen = this._bridgeComicsSeen || {};
      this._bridgeComicsSeen[meta.intro] = 1;
      this.playClassicCutscene(meta.intro, () => this._startClassicGame(key, true));
      return;
    }
    this._startClassicGame(key, false);
  };
  App.prototype._startClassicGame = function (key) {
    this._setDataset('classic');
    this.screen = 'game';
    this.game = new window.ClassicGame(this, key);
    this._fadeIn();
  };
  App.prototype.nextClassicLevel = function (key) {
    const meta = this.classicLevelMeta(key);
    if (meta && meta.clear) {
      const leave = () => {
        if (meta.nextKey) this.startClassicLevel(meta.nextKey);
        else this.backToClassicLevels();
      };
      this.playClassicCutscene(meta.clear, leave);
      return;
    }
    if (meta && meta.nextKey) this.startClassicLevel(meta.nextKey);
    else this.backToClassicLevels();
  };
  App.prototype.backToClassicLevels = function () {
    const meta = (this.game && this.game.key) ? this.classicLevelMeta(this.game.key) : null;
    this.game = null;
    if (meta && meta.chapter) this._openClassicLevels(meta.chapter.id, meta.pageIdx);
    else this._openClassicEpisodes();
  };
  App.prototype.backToClassicEpisodes = function () {
    this.game = null;
    this._openClassicEpisodes();
  };

  /* ------------------------------------------------------------ cutscene / bridge screens */
  App.prototype.playClassicCutscene = function (name, onDone) {
    if (!name || !(CD.cutscenes || {})[name]) { if (onDone) onDone(); return; }
    this._setDataset('classic');
    Sound.stopMusic();
    this.screen = 'cutscene';
    this.game = null;
    this.cutscene = new window.ClassicCutscene(this, name, onDone);
    this._fadeIn();
  };
  App.prototype._drawCutsceneScreen = function (ctx) {
    if (this.cutscene) this.cutscene.draw(ctx);
  };
  App.prototype.playBridge = function (id, onDone) {
    this._setDataset('classic');
    Sound.stopMusic();
    this.screen = 'bridge';
    this.game = null;
    this.bridge = { id: id, panel: 0, t: 0, onDone: onDone || null, guard: 0.25 };
    this._fadeIn();
  };
  App.prototype._updateBridge = function (dt) {
    const b = this.bridge;
    if (!b) return;
    b.t += dt;
    if (b.guard > 0) b.guard -= dt;
  };
  App.prototype._drawBridgeScreen = function (ctx) {
    if (this.bridge) window.BridgeComics.draw(ctx, this.bridge);
  };
  /* Mouse / keyboard advance for cutscene & bridge overlays. */
  App.prototype._advanceStoryOverlay = function () {
    if (this.screen === 'cutscene' && this.cutscene) { this.cutscene.advance(); return; }
    if (this.screen === 'bridge' && this.bridge) {
      const b = this.bridge;
      if (b.guard > 0) return;
      const data = window.BRIDGE_COMICS[b.id];
      if (!data) { this._finishBridge(); return; }
      if (b.panel + 1 < data.panels.length) {
        b.panel++; b.t = 0; Sound.sfx('menu_select', 0.35);
      } else {
        this._finishBridge();
      }
    }
  };
  App.prototype._finishBridge = function () {
    const b = this.bridge;
    if (!b) return;
    this.bridge = null;
    try {
      this.save.__bridge = this.save.__bridge || {};
      this.save.__bridge[b.id] = 1;
      this._save();
    } catch (e) {}
    if (b.onDone) b.onDone(); else this._openStory(this.storyPage || 0);
  };
  App.prototype._updateClassicScreen = function (dt) {
    // gentle time-based animations use this.time already; nothing else required
  };

  /* ------------------------------------------------------------ unified story (Classic -> Space -> Classic) */
  const STORY_PAGES = [
    ['c1', 'c2', 'c3', 'b1', 's1', 's2'],
    ['s3', 's4', 's5', 's6', 'b2', 'c4'],
    ['c5', 'c6', 'c7', 'c8', 'b3']
  ];
  const SPACE_STAGE_INFO = {
    theme1: { title: 'PIG BANG', desc: '零重力的小行星带，猪猪们躲进了太空基地' },
    theme2: { title: 'COLD CUTS', desc: '冰与火的行星间，小鸟们继续追击' },
    theme3: { title: 'DANGER ZONE', desc: '危险的太空雷区，步步惊心' },
    theme4: { title: 'FRY ME TO THE MOON', desc: '油炸月球上的猪猪要塞' },
    theme5: { title: 'RED PLANET', desc: '红色星球的引力陷阱' },
    theme6: { title: 'PIG DIPPER', desc: '猪猪星海，最后的太空决战' }
  };
  const CLASSIC_STAGE_INFO = {
    c1: { desc: '猪猪偷走了鸟蛋，红鸟踏上夺蛋之旅', icon: 'BIRD_RED' },
    c2: { desc: '猪王设下骗局，小鸟们将计就计', icon: 'BIRD_BLUE' },
    c3: { desc: '猪猪逃到高高的云端，小鸟们追了上去', icon: 'BIRD_YELLOW' },
    c4: { desc: '回到猪猪岛后，新的反击开始了', icon: 'BIRD_BIG_BROTHER' },
    c5: { desc: '西部荒野的通缉令：通缉捣蛋猪！', icon: 'BIRD_BOOMERANG' },
    c6: { desc: '深入地底矿洞，找回被藏起的鸟蛋', icon: 'BIRD_GREY' },
    c7: { desc: '生日派对上的意外惊喜', icon: 'BIRD_PINK' },
    c8: { desc: '捣蛋猪的机械军团登场', icon: 'BIRD_PUFFER_1' }
  };
  App.prototype._storyStages = function () {
    if (this._storyStageList) return this._storyStageList;
    const out = [];
    const byId = {};
    for (const ch of CD.chapters) {
      const info = CLASSIC_STAGE_INFO[ch.id] || { desc: '', icon: 'BIRD_RED' };
      const st = { id: ch.id, type: 'classic', ch: ch, title: ch.cn, sub: '经典版 · 第 ' + ch.ep + ' 章', en: ch.en, desc: info.desc, icon: info.icon };
      out.push(st); byId[st.id] = st;
    }
    const b1 = { id: 'b1', type: 'bridge', comic: 'bridge_intro_space', title: '偷蛋贼的火箭', sub: '联动过场 · 新绘剧情', desc: '猪王造出火箭把鸟蛋带上了太空，小鸟们追进虫洞！' };
    const b2 = { id: 'b2', type: 'bridge', comic: 'bridge_return', title: '虫洞归途', sub: '联动过场 · 新绘剧情', desc: '穿过虫洞，红鸟一行跌回猪猪岛海滩——猪王又跑掉了！' };
    const b3 = { id: 'b3', type: 'bridge', comic: 'bridge_finale', title: '尾声 · 永不结束的冒险', sub: '联动过场 · 大结局', desc: '守住了鸟蛋，可远处的草丛里又传来了猪叫声……' };
    for (const sid of ['theme1', 'theme2', 'theme3', 'theme4', 'theme5', 'theme6']) {
      const ch = (D.chapters || []).find(c => c.id === sid);
      if (!ch) continue;
      const info = SPACE_STAGE_INFO[sid] || { title: ch.en, desc: '' };
      const st = { id: 's' + sid.slice(-1), type: 'space', chId: sid, ch: ch, title: ch.cn || info.title, sub: '太空版 · ' + ch.en, en: ch.en, desc: info.desc };
      out.push(st); byId[st.id] = st;
    }
    for (const b of [b1, b2, b3]) { out.push(b); byId[b.id] = b; }
    // order: c1 c2 c3 b1 s1..s6 b2 c4..c8 b3
    const order = ['c1', 'c2', 'c3', 'b1', 's1', 's2', 's3', 's4', 's5', 's6', 'b2', 'c4', 'c5', 'c6', 'c7', 'c8', 'b3'];
    this._storyStageById = byId;
    this._storyStageList = order.map(id => byId[id]).filter(Boolean);
    return this._storyStageList;
  };
  App.prototype._storyStageProgress = function (st) {
    if (!st) return { done: 0, total: 1, pct: 0, complete: false };
    if (st.type === 'classic') {
      const total = st.ch.levels.length;
      let done = 0;
      for (const k of st.ch.levels) { const r = this.classicSave && this.classicSave[k]; if (r && r.stars > 0) done++; }
      return { done: done, total: total, pct: total ? done / total : 0, complete: done >= total && total > 0 };
    }
    if (st.type === 'space') {
      const total = st.ch.levels.length;
      let done = 0;
      for (const k of st.ch.levels) { const r = this.save && this.save[k]; if (r && r.stars > 0) done++; }
      return { done: done, total: total, pct: total ? done / total : 0, complete: done >= total && total > 0 };
    }
    const seen = !!(this.save.__bridge && this.save.__bridge[st.comic]);
    return { done: seen ? 1 : 0, total: 1, pct: seen ? 1 : 0, complete: seen };
  };
  App.prototype._openStory = function (page) {
    this._setDataset('classic');
    this.screen = 'story';
    this.game = null;
    this.storyPage = clamp(page || 0, 0, STORY_PAGES.length - 1);
    this._storyStages();
    this._fadeIn();
    Sound.playMusic('title_theme');
  };
  App.prototype._storyOpenStage = function (st) {
    if (!st) return;
    if (st.type === 'bridge') {
      const page = this.storyPage || 0;
      this.playBridge(st.comic, () => this._openStory(page));
      return;
    }
    if (st.type === 'classic') { this._openClassicLevels(st.ch.id, 0); return; }
    if (st.type === 'space') { this._openLevels(st.chId); return; }
  };
  App.prototype._storyContinue = function () {
    const list = this._storyStages();
    let target = null;
    for (const st of list) {
      const pr = this._storyStageProgress(st);
      if (!pr.complete) { target = st; break; }
    }
    if (!target) target = list[list.length - 1];
    // jump to the page containing the target
    for (let pi = 0; pi < STORY_PAGES.length; pi++) if (STORY_PAGES[pi].indexOf(target.id) >= 0) { this.storyPage = pi; break; }
    this._storyOpenStage(target);
  };

  /* ------------------------------------------------------------ drawing helpers */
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
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); window.roundRectPath(ctx, cx - w / 2 + 2, cy - h / 2 + 4, w, h, h / 2); ctx.fill();
    ctx.fillStyle = hov ? (opts.bgHover || '#9c5326') : bg;
    ctx.beginPath(); window.roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = opts.border || '#3b1e0a'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + (opts.fontSize || Math.round(h * 0.44)) + 'px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
    if (cb) this.buttons.push({ x: cx - w / 2, y: cy - h / 2, w: w, h: h, cb: cb });
  };
  App.prototype._drawClassicBackdropMenu = function (ctx, themeName, t, speed) {
    const zoom = H / 768;
    const camX = Math.sin(t * 0.22) * 200 * (speed || 1);
    const camY = (H / 2 - H * 0.85) / zoom;
    window.ClassicArt.drawBackdrop(ctx, themeName || 'theme1', { camX: camX, groundY: H * 0.85, zoom: zoom, time: t });
    window.ClassicArt.drawGround(ctx, themeName || 'theme1', { x: camX, y: camY, zoom: zoom });
    return { camX: camX, camY: camY, zoom: zoom, groundScreenY: H * 0.85 };
  };

  /* ------------------------------------------------------------ rotating welcome page */
  App.prototype._initWelcome = function () {
    this.dataset = 'space';
    this.welcome = { phase: 'classic', t: 0, fade: 1, interval: 8.0 };
    this.classicSave = this._loadClassicSave();
    this._bridgeComicsSeen = {};
    this.storyPage = 0;
    this._setDataset('classic');
    Sound.playMusic('title_theme');
  };
  App.prototype._toggleWelcome = function (manual) {
    const w = this.welcome;
    w.phase = (w.phase === 'classic') ? 'space' : 'classic';
    w.t = 0; w.fade = 1;
    this.menuPanel = null;
    this.quitConfirm = false;
    if (w.phase === 'classic') { this._setDataset('classic'); Sound.playMusic('title_theme'); }
    else { this._setDataset('space'); Sound.playMusic('AB_space_theme'); }
    if (manual) Sound.sfx('menu_select', 0.3);
  };
  App.prototype._updateWelcome = function (dt) {
    const w = this.welcome;
    if (!w) return;
    if (w.fade > 0) w.fade = Math.max(0, w.fade - dt * 2.6);
    if (this.menuPanel || this.quitConfirm) return;
    w.t += dt;
    if (w.t >= w.interval) this._toggleWelcome(false);
  };
  App.prototype._drawWelcome = function (ctx) {
    const w = this.welcome || { phase: 'classic', fade: 0 };
    if (w.phase === 'classic') this._drawWelcomeClassic(ctx);
    else if (this._drawSpaceWelcome) this._drawSpaceWelcome(ctx);
    this._drawWelcomeOverlay(ctx);
    if (w.fade > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(20,14,8,' + (0.85 * Math.min(1, w.fade)) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  };
  App.prototype._drawWelcomeOverlay = function (ctx) {
    const w = this.welcome;
    const label = w.phase === 'classic' ? '⟳ 欢迎页轮换：经典版 ▸ 太空版' : '⟳ 欢迎页轮换：太空版 ▸ 经典版';
    if (w.phase === 'classic') {
      // Classic page: toggle sits bottom-right (keeps the big logo & PLAY button clear)
      this._classicPill(ctx, W - 215, H - 36, 400, 42, label, () => this._toggleWelcome(true), { bg: 'rgba(20,16,10,0.72)', bgHover: 'rgba(70,50,25,0.9)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.55)', fontSize: 19 });
    } else {
      this._classicPill(ctx, W - 218, 36, 400, 44, label, () => this._toggleWelcome(true), { bg: 'rgba(20,16,10,0.72)', bgHover: 'rgba(70,50,25,0.9)', fg: '#ffe9b8', border: 'rgba(255,225,160,0.55)', fontSize: 19 });
      this._classicPill(ctx, W / 2, H - 44, 330, 50, '▶ 联动剧情  STORY · 经典版 ⇄ 太空版', () => this._openStory(this._lastStoryPage || 0), { bg: '#7a3d1a', fg: '#ffe9b8', border: '#3b1e0a', fontSize: 20 });
    }
  };

  App.prototype._drawWelcomeClassic = function (ctx) {
    const t = this.time;
    const cam = this._drawClassicBackdropMenu(ctx, 'theme1', t, 1);
    const gy = cam.groundScreenY;
    const zoom = cam.zoom;
    // slingshot & bird crew on the hill (Classic main menu staging)
    const anchorX = W * 0.225, anchorY = gy - 168 * zoom * 1.12;
    const bs = Bank.getSprite('SLING_SHOT_01_BACK');
    const fs = Bank.getSprite('SLING_SHOT_01_FRONT');
    const sc = zoom * 1.12;
    if (bs) ctx.drawImage(bs.canvas, anchorX - bs.ax * sc, anchorY - bs.ay * sc, bs.w * sc, bs.h * sc);
    // Red sitting on the fork
    const bx = anchorX - 2, by = anchorY - 2;
    const red = Bank.getSprite('BIRD_RED');
    if (red) {
      const k = 2.05;
      ctx.drawImage(red.canvas, bx - red.w * k / 2, by - red.h * k / 2 + Math.sin(t * 2.1) * 3, red.w * k, red.h * k);
    }
    if (fs) ctx.drawImage(fs.canvas, anchorX - fs.ax * sc, anchorY - fs.ay * sc, fs.w * sc, fs.h * sc);
    // waiting flock on the ground (to the right of the slingshot, classic lineup)
    const crew = [['BIRD_BLUE', 1.55, 124], ['BIRD_YELLOW', 1.12, 190], ['BIRD_GREY', 0.92, 258], ['BIRD_BIG_BROTHER', 0.92, 326], ['BIRD_GREEN', 0.82, 398]];
    for (let i = 0; i < crew.length; i++) {
      const [nm, k, dx] = crew[i];
      const r = Bank.getSprite(nm);
      if (!r) continue;
      const cx = anchorX + dx, cy = gy - (r.h * k) / 2 + Math.sin(t * 1.3 + i) * 2.5;
      drawCenter(ctx, r, cx, cy, k);
    }
    // a pig peeking from the right hill
    const pig = Bank.getSprite('PIGLETTE_SMALL_01');
    if (pig) {
      const px = W * 0.87 + Math.sin(t * 0.9) * 10, py = gy - 8 + Math.sin(t * 2.2) * 3;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, gy + 4); ctx.clip();
      drawCenter(ctx, pig, px, py, 1.5);
      ctx.restore();
    }
    // big classic logo
    const logo = Bank.getSprite('MENU_LOGO');
    if (logo) {
      const lw = 700, lh = lw * logo.h / logo.w;
      ctx.drawImage(logo.canvas, W / 2 - lw / 2, 106 - lh / 2 + Math.sin(t * 1.1) * 4, lw, lh);
    } else {
      ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#7a1f10'; ctx.lineWidth = 12;
      ctx.font = '900 92px "Arial Black", sans-serif';
      ctx.strokeText('ANGRY BIRDS', W / 2, 140); ctx.fillText('ANGRY BIRDS', W / 2, 140); ctx.restore();
    }
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Arial Black", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(60,30,5,0.8)';
    ctx.strokeText('CLASSIC 4.0.0 · 经典版', W / 2, 198);
    ctx.fillStyle = '#ffe85a'; ctx.fillText('CLASSIC 4.0.0 · 经典版', W / 2, 198);
    ctx.restore();
    // PLAY button (official MENU_PLAY_EN art)
    const play = Bank.getSprite('MENU_PLAY_EN');
    const pcx = W / 2, pcy = 332;
    const pw = 300, ph = play ? pw * play.h / play.w : 146;
    const hov = (this._mx >= pcx - pw / 2 && this._mx <= pcx + pw / 2 && this._my >= pcy - ph / 2 && this._my <= pcy + ph / 2);
    const pk = 1 + 0.03 * Math.sin(t * 2.4) + (hov ? 0.07 : 0);
    if (play) ctx.drawImage(play.canvas, pcx - pw * pk / 2, pcy - ph * pk / 2, pw * pk, ph * pk);
    else {
      ctx.save(); ctx.fillStyle = '#5fb23a'; ctx.strokeStyle = '#2f5c1a'; ctx.lineWidth = 6;
      ctx.beginPath(); window.roundRectPath(ctx, pcx - pw / 2, pcy - ph / 2, pw, ph, 28); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 60px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PLAY', pcx, pcy + 2); ctx.restore();
    }
    this.buttons.push({ x: pcx - pw / 2, y: pcy - ph / 2, w: pw, h: ph, cb: () => { Sound.sfx('menu_select', 0.35); this._openClassicEpisodes(); } });
    // STORY button below PLAY
    this._classicPill(ctx, W / 2, 452, 420, 52, '▶ 联动剧情  STORY · 经典版 ⇄ 太空版', () => this._openStory(this._lastStoryPage || 0), { bg: '#7a3d1a', bgHover: '#9c5326', fg: '#ffe9b8', border: '#3b1e0a', fontSize: 21 });
    // footer
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.font = 'bold 16px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,20,10,0.55)';
    const foot = 'Angry Birds Classic 4.0.0 · 经典版（广告/内购/推送已移除）  ★ ' + this.totalClassicStars();
    ctx.strokeText(foot, 22, H - 12); ctx.fillText(foot, 22, H - 12);
    ctx.restore();
  };
  function drawCenter(ctx, r, cx, cy, k) {
    ctx.drawImage(r.canvas, cx - r.w * k / 2, cy - r.h * k / 2, r.w * k, r.h * k);
  }

  /* ------------------------------------------------------------ Classic episode select */
  App.prototype._drawClassicEpisodes = function (ctx) {
    const t = this.time;
    this._drawClassicBackdropMenu(ctx, 'theme1', t, 1);
    // dark veil for readability
    ctx.fillStyle = 'rgba(20,14,8,0.34)'; ctx.fillRect(0, 0, W, H);
    // header ribbon
    ctx.save();
    ctx.fillStyle = '#7a3d1a'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 5;
    ctx.beginPath(); window.roundRectPath(ctx, 40, 20, W - 80, 62, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 30px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.fillText('选择章节 · SELECT EPISODE', 70, 52);
    ctx.textAlign = 'right'; ctx.font = 'bold 21px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#ffd47a';
    ctx.fillText('经典版 4.0.0  ·  已获得 ★ ' + this.totalClassicStars(), W - 70, 53);
    ctx.restore();
    const chs = CD.chapters;
    const cols = 4, rows = 2, cw = 282, chh = 232, gx = 18, gy = 14;
    const x0 = (W - (cols * cw + (cols - 1) * gx)) / 2;
    const y0 = 100;
    for (let i = 0; i < chs.length && i < cols * rows; i++) {
      const ch = chs[i];
      const col = i % cols, row = (i / cols) | 0;
      const x = x0 + col * (cw + gx), y = y0 + row * (chh + gy) + Math.sin(t * 1.4 + i * 0.8) * 3;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      const pg0 = ch.pages[0] || {};
      const colr = pg0.color || [41, 118, 142];
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.045 : 1;
      ctx.scale(k, k);
      ctx.translate(-cw / 2, -chh / 2);
      // shadow + card
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath(); window.roundRectPath(ctx, 6, 8, cw, chh, 22); ctx.fill();
      ctx.fillStyle = 'rgb(' + Math.round(colr[0] * 0.85) + ',' + Math.round(colr[1] * 0.85) + ',' + Math.round(colr[2] * 0.85) + ')';
      ctx.beginPath(); window.roundRectPath(ctx, 0, 0, cw, chh, 22); ctx.fill();
      const gr = ctx.createLinearGradient(0, 0, 0, chh);
      gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.03)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = gr; ctx.beginPath(); window.roundRectPath(ctx, 0, 0, cw, chh, 22); ctx.fill();
      ctx.strokeStyle = hov ? '#ffe85a' : '#3b1e0a'; ctx.lineWidth = hov ? 6 : 5;
      ctx.beginPath(); window.roundRectPath(ctx, 0, 0, cw, chh, 22); ctx.stroke();
      // CN title banner sprite (fit by height so two-line titles like 西部猪仔 also fit)
      const tSpr = EP_TITLE_SPRITE[ch.id];
      const tr = tSpr ? Bank.getSprite(tSpr) : null;
      if (tr) {
        const h = Math.min(62, 230 * tr.h / tr.w > 62 ? 62 : 230 * tr.h / tr.w);
        const w = h * tr.w / tr.h;
        ctx.drawImage(tr.canvas, (cw - Math.min(w, 246)) / 2, 16 + (62 - h) / 2, Math.min(w, 246), Math.min(w, 246) * tr.h / tr.w);
      } else {
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 30px "Microsoft YaHei", sans-serif';
        ctx.fillText(ch.cn, cw / 2, 60);
      }
      // EN title + worlds
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 19px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,12,5,0.8)';
      ctx.strokeText(ch.en, cw / 2, 112); ctx.fillStyle = '#ffffff'; ctx.fillText(ch.en, cw / 2, 112);
      const worlds = ch.pages.map(p => p.display).join(' · ');
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.strokeText('世界 ' + worlds + '  ·  共 ' + ch.levels.length + ' 关', cw / 2, 142);
      ctx.fillStyle = '#ffe9b8'; ctx.fillText('世界 ' + worlds + '  ·  共 ' + ch.levels.length + ' 关', cw / 2, 142);
      // stars count + progress bar
      let stars = 0, cleared = 0;
      for (const lk of ch.levels) { const rec = this.classicSave && this.classicSave[lk]; if (rec) { stars += rec.stars || 0; if (rec.stars > 0) cleared++; } }
      const pct = ch.levels.length ? cleared / ch.levels.length : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); window.roundRectPath(ctx, 36, 178, cw - 72, 16, 8); ctx.fill();
      ctx.fillStyle = '#ffd23a';
      ctx.beginPath(); window.roundRectPath(ctx, 36, 178, Math.max(8, (cw - 72) * pct), 16, 8); ctx.fill();
      ctx.font = '900 17px "Microsoft YaHei", sans-serif';
      ctx.strokeText('★ ' + stars + ' / ' + (ch.levels.length * 3) + '   (' + cleared + '/' + ch.levels.length + ')', cw / 2, 208);
      ctx.fillStyle = '#fff6cc'; ctx.fillText('★ ' + stars + ' / ' + (ch.levels.length * 3) + '   (' + cleared + '/' + ch.levels.length + ')', cw / 2, 208);
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => { Sound.sfx('menu_select', 0.35); this._openClassicLevels(ch.id, 0); } });
    }
    // bottom nav
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 58, H - 52, 70, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
    this._classicPill(ctx, W - 150, H - 52, 220, 46, '▶ 联动剧情', () => { this._lastStoryPage = this._lastStoryPage || 0; this._openStory(this._lastStoryPage); }, { bg: '#7a3d1a', fg: '#ffe9b8', border: '#3b1e0a', fontSize: 21 });
  };

  /* ------------------------------------------------------------ Classic world / level select */
  App.prototype._drawClassicLevels = function (ctx) {
    const t = this.time;
    const ch = CD.chapters.find(c => c.id === this.classicChapter) || CD.chapters[0];
    const pageIdx = clamp(this.classicPage || 0, 0, ch.pages.length - 1);
    this.classicPage = pageIdx;
    const pg = ch.pages[pageIdx];
    const themeName = pg.theme || 'theme1';
    const cam = this._drawClassicBackdropMenu(ctx, themeName, t, 0.8);
    // soft top/bottom gradient for readability
    const g = ctx.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, 'rgba(20,14,8,0.55)'); g.addColorStop(1, 'rgba(20,14,8,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 160);
    const g2 = ctx.createLinearGradient(0, H - 110, 0, H);
    g2.addColorStop(0, 'rgba(20,14,8,0)'); g2.addColorStop(1, 'rgba(20,14,8,0.6)');
    ctx.fillStyle = g2; ctx.fillRect(0, H - 110, W, 110);
    // header: title sprite + world info
    const tSpr = EP_TITLE_SPRITE[ch.id];
    const tr = tSpr ? Bank.getSprite(tSpr) : null;
    if (tr) {
      const h = 54, w = h * tr.w / tr.h;
      ctx.drawImage(tr.canvas, 34, 20, w, h);
    }
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 26px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(25,15,5,0.85)';
    const head = '第 ' + pg.world + ' 世界 · ' + ch.en + '   (' + (pageIdx + 1) + '/' + ch.pages.length + ')';
    ctx.strokeText(head, 34, 98); ctx.fillStyle = '#fff6d8'; ctx.fillText(head, 34, 98);
    ctx.restore();
    const levels = pg.levels;
    const cols = pg.cols || Math.min(7, levels.length), rows = pg.rows || Math.ceil(levels.length / cols);
    const region = { x: 120, y: 142, w: W - 240, h: 430 };
    const cellW = region.w / cols, cellH = region.h / Math.max(1, rows);
    const tileH = Math.min(cellH - 14, 150), tileS = tileH / 130;
    for (let i = 0; i < levels.length; i++) {
      const lv = levels[i];
      const col = i % cols, row = (i / cols) | 0;
      const cx = region.x + (col + 0.5) * cellW, cy = region.y + (row + 0.5) * cellH + Math.sin(t * 1.8 + i * 0.7) * 3;
      const hov = Math.hypot((this._mx - cx) / (52 * tileS), (this._my - cy) / (64 * tileS)) <= 1.08;
      const tileName = 'LS_LEVEL_BG_NORMAL_OPEN_' + ((i % 7) + 1);
      const tile = Bank.getSprite(tileName);
      const rec = (this.classicSave && this.classicSave[lv.key]) || { stars: 0, score: 0 };
      const sc = tileS * (1 + (hov ? 0.09 : 0) + 0.012 * Math.sin(t * 2 + i));
      ctx.save();
      ctx.translate(cx, cy - (hov ? 4 : 0));
      if (tile) {
        ctx.drawImage(tile.canvas, -tile.w * sc / 2, -tile.h * sc / 2, tile.w * sc, tile.h * sc);
      } else {
        ctx.fillStyle = '#e9c46a'; ctx.strokeStyle = '#7a4a0a'; ctx.lineWidth = 4;
        ctx.beginPath(); window.roundRectPath(ctx, -54 * sc, -64 * sc, 108 * sc, 128 * sc, 18 * sc); ctx.fill(); ctx.stroke();
      }
      // level number
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const fs = Math.round(40 * tileS * (hov ? 1.07 : 1));
      ctx.font = '900 ' + fs + 'px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, fs * 0.17); ctx.strokeStyle = 'rgba(30,20,10,0.9)';
      ctx.strokeText(String(i + 1), 0, -8 * tileS);
      ctx.fillStyle = '#ffffff'; ctx.fillText(String(i + 1), 0, -8 * tileS);
      // star bar
      const stars = Math.max(0, Math.min(3, rec.stars || 0));
      if (stars > 0) {
        const sb = Bank.getSprite('LS_STARS_' + stars);
        if (sb) {
          const k = 2.4 * tileS;
          ctx.drawImage(sb.canvas, -sb.w * k / 2, 26 * tileS, sb.w * k, sb.h * k);
        }
      } else {
        // empty star row silhouette (three small dark stars)
        ctx.fillStyle = 'rgba(30,20,10,0.35)';
        for (let s = 0; s < 3; s++) drawMiniStar(ctx, (s - 1) * 17 * tileS, 38 * tileS, 8 * tileS);
      }
      ctx.restore();
      this.buttons.push({ x: cx - 54 * tileS, y: cy - 66 * tileS, w: 108 * tileS, h: 132 * tileS, cb: () => { Sound.sfx('menu_select', 0.3); this.startClassicLevel(lv.key); } });
    }
    // world page switching: left / right arrows + dots
    const navY = H - 48;
    const hasPrev = pageIdx > 0 || CD.chapters.indexOf(ch) > 0;
    const chIdx = CD.chapters.indexOf(ch);
    const hasNext = pageIdx + 1 < ch.pages.length || chIdx + 1 < CD.chapters.length;
    const go = (dir) => {
      Sound.sfx('menu_select', 0.3);
      let ni = pageIdx + dir;
      if (ni < 0) {
        if (chIdx > 0) { const prev = CD.chapters[chIdx - 1]; this._openClassicLevels(prev.id, prev.pages.length - 1); }
        return;
      }
      if (ni >= ch.pages.length) {
        if (chIdx + 1 < CD.chapters.length) { const nx = CD.chapters[chIdx + 1]; this._openClassicLevels(nx.id, 0); }
        return;
      }
      this._openClassicLevels(ch.id, ni);
    };
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 96, navY, 62, hasPrev ? () => go(-1) : null, { alpha: hasPrev ? 1 : 0.35, glyph: '◀' });
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 96, navY, 62, hasNext ? () => go(1) : null, { alpha: hasNext ? 1 : 0.35, glyph: '▶', flipX: true });
    // page dots
    ctx.save();
    for (let i = 0; i < ch.pages.length; i++) {
      ctx.beginPath(); ctx.arc(W / 2 + (i - (ch.pages.length - 1) / 2) * 22, navY, 7, 0, 6.2832);
      ctx.fillStyle = i === pageIdx ? '#ffe14a' : 'rgba(255,255,255,0.4)'; ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,5,0.8)'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.restore();
    // back & story buttons
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 58, H - 52, 70, () => { Sound.sfx('menu_back', 0.3); this._openClassicEpisodes(); });
    this._classicPill(ctx, W - 150, H - 52, 220, 46, '▶ 联动剧情', () => { this._lastStoryPage = this._lastStoryPage || 0; this._openStory(this._lastStoryPage); }, { bg: '#7a3d1a', fg: '#ffe9b8', border: '#3b1e0a', fontSize: 21 });
  };
  function drawMiniStar(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45, a = -Math.PI / 2 + i * Math.PI / 5;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  }

  /* ------------------------------------------------------------ unified story screen */
  App.prototype._drawStory = function (ctx) {
    const t = this.time;
    this._drawClassicBackdropMenu(ctx, 'theme1', t, 0.6);
    ctx.fillStyle = 'rgba(18,12,6,0.5)'; ctx.fillRect(0, 0, W, H);
    // header
    ctx.save();
    ctx.fillStyle = '#7a3d1a'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 5;
    ctx.beginPath(); window.roundRectPath(ctx, 40, 18, W - 80, 62, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 30px "Microsoft YaHei", "Arial Black", sans-serif';
    ctx.fillText('联动剧情 · 从猪猪岛到太空', 68, 50);
    ctx.textAlign = 'right'; ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#ffd47a';
    ctx.fillText('按顺序闯关 · 也可自由跳转任意篇章', W - 196, 50);
    ctx.restore();
    this._classicPill(ctx, W - 110, 49, 140, 42, '▶ 继续冒险', () => this._storyContinue(), { bg: '#b3401a', bgHover: '#d0542a', fg: '#fff2cc', border: '#3b1e0a', fontSize: 19 });
    const page = clamp(this.storyPage || 0, 0, STORY_PAGES.length - 1);
    this.storyPage = page;
    const ids = STORY_PAGES[page];
    this._storyStages();
    const cols = 3, cw = 372, chh = 236, gx = 22, gy = 18;
    const x0 = (W - (cols * cw + (cols - 1) * gx)) / 2;
    const y0 = 104;
    const pos = [];
    ids.forEach((id, i) => {
      const st = this._storyStageById[id];
      if (!st) return;
      const row = (i / cols) | 0;
      // serpentine reading order: row 0 left->right, row 1 right->left
      const col = (row % 2 === 0) ? (i % cols) : (cols - 1 - (i % cols));
      const x = x0 + col * (cw + gx), y = y0 + row * (chh + gy) + Math.sin(t * 1.3 + i * 0.7) * 2.5;
      pos.push([x + cw / 2, y + chh / 2]);
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      const pr = this._storyStageProgress(st);
      // card style by type
      let bg1 = '#fff1cf', bg2 = '#f3dcae', bd = '#7a3d1a', titleCol = '#5a2a0c', subCol = '#a3521e', txtCol = '#4a3218', badge = '经典版', badgeBg = '#c86a2a';
      if (st.type === 'space') { bg1 = '#2a3180', bg2 = '#141a4c', bd = '#9fd0ff', titleCol = '#ffffff', subCol = '#9fd0ff', txtCol = '#d6e4ff', badge = '太空版'; badgeBg = '#3c6fe0'; }
      else if (st.type === 'bridge') { bg1 = '#ffe9a8', bg2 = '#f5c85c', bd = '#b3401a', titleCol = '#7a1f0a', subCol = '#b3401a', txtCol = '#5a3210', badge = '联动过场'; badgeBg = '#b3401a'; }
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.04 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath(); window.roundRectPath(ctx, 6, 9, cw, chh, 22); ctx.fill();
      const gr = ctx.createLinearGradient(0, 0, 0, chh);
      gr.addColorStop(0, bg1); gr.addColorStop(1, bg2);
      ctx.fillStyle = gr; ctx.beginPath(); window.roundRectPath(ctx, 0, 0, cw, chh, 22); ctx.fill();
      ctx.strokeStyle = hov ? '#ffe85a' : bd; ctx.lineWidth = hov ? 6 : 5;
      ctx.beginPath(); window.roundRectPath(ctx, 0, 0, cw, chh, 22); ctx.stroke();
      // badge
      ctx.fillStyle = badgeBg;
      ctx.beginPath(); window.roundRectPath(ctx, 16, 16, 96, 30, 15); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 17px "Microsoft YaHei", sans-serif';
      ctx.fillText(badge, 64, 32);
      // complete check
      if (pr.complete) {
        ctx.fillStyle = '#3fae4a'; ctx.strokeStyle = '#1f6b28'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cw - 34, 34, 18, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cw - 43, 34); ctx.lineTo(cw - 36, 42); ctx.lineTo(cw - 24, 27); ctx.stroke();
      }
      // icon (left) + title
      const ix = 54, iy = 96;
      ctx.beginPath(); ctx.arc(ix, iy, 34, 0, 6.2832);
      if (st.type === 'space') {
        const pg2 = ctx.createRadialGradient(ix - 8, iy - 10, 4, ix, iy, 36);
        pg2.addColorStop(0, '#9fd0ff'); pg2.addColorStop(0.6, '#3c6fe0'); pg2.addColorStop(1, '#1a2470');
        ctx.fillStyle = pg2; ctx.fill();
        ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(ix, iy, 42, 12, -0.35, 0, 6.2832); ctx.stroke();
      } else if (st.type === 'bridge') {
        ctx.fillStyle = '#fff6dd'; ctx.fill(); ctx.strokeStyle = '#7a3d1a'; ctx.lineWidth = 4; ctx.stroke();
        drawCenter(ctx, Bank.getSprite('DROPPABLE_EGG') || Bank.getSprite('BIRD_RED'), ix, iy, 0.86);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
        ctx.strokeStyle = '#7a3d1a'; ctx.lineWidth = 4; ctx.stroke();
        const ic = Bank.getSprite((CLASSIC_STAGE_INFO[st.id] || {}).icon || 'BIRD_RED');
        if (ic) drawCenter(ctx, ic, ix, iy, 1.35);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = titleCol;
      ctx.font = '900 30px "Microsoft YaHei", "Arial Black", sans-serif';
      ctx.fillText(st.title, 100, 84);
      ctx.fillStyle = subCol;
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
      ctx.fillText(st.sub, 100, 116);
      // description
      ctx.fillStyle = txtCol;
      ctx.font = '17px "Microsoft YaHei", sans-serif';
      const lines = wrapLines(ctx, st.desc || '', cw - 40);
      lines.slice(0, 2).forEach((ln, li) => ctx.fillText(ln, 22, 156 + li * 23));
      // progress bar
      const barY = chh - 34, barX = 22, barW = cw - 44;
      if (st.type === 'bridge') {
        ctx.fillStyle = pr.complete ? '#2f9a3c' : subCol;
        ctx.font = '900 18px "Microsoft YaHei", sans-serif';
        ctx.fillText(pr.complete ? '✓ 已观看过场  点击重温' : '▶ 点击播放联动过场', barX, barY + 2);
      } else {
        ctx.fillStyle = st.type === 'space' ? 'rgba(0,0,0,0.45)' : 'rgba(90,50,20,0.28)';
        ctx.beginPath(); window.roundRectPath(ctx, barX, barY - 8, barW, 16, 8); ctx.fill();
        ctx.fillStyle = st.type === 'space' ? '#6fe0ff' : '#ffb52e';
        ctx.beginPath(); window.roundRectPath(ctx, barX, barY - 8, Math.max(10, barW * pr.pct), 16, 8); ctx.fill();
        ctx.fillStyle = txtCol; ctx.font = '900 15px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(pr.done + ' / ' + pr.total + ' 关', cw - 22, barY - 22);
      }
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => { Sound.sfx('menu_select', 0.3); this._lastStoryPage = page; this._storyOpenStage(st); } });
    });
    // connector path arrows between cards (serpentine: horizontal within a row, vertical at the row turn)
    ctx.save();
    ctx.strokeStyle = 'rgba(255,225,150,0.85)'; ctx.lineWidth = 5; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -t * 30;
    ctx.lineCap = 'round';
    for (let i = 0; i + 1 < pos.length; i++) {
      const a = pos[i], b = pos[i + 1];
      const sameRow = Math.abs(a[1] - b[1]) < 10;
      if (sameRow) {
        const dir = b[0] > a[0] ? 1 : -1;
        ctx.beginPath(); ctx.moveTo(a[0] + dir * (cw / 2 + 2), a[1] - 12); ctx.lineTo(b[0] - dir * (cw / 2 + 2), b[1] - 12); ctx.stroke();
      } else {
        // row turn: from bottom edge of the last card in the row down to the top of the first card of the next row
        ctx.beginPath(); ctx.moveTo(a[0], a[1] + chh / 2 + 2); ctx.lineTo(b[0], b[1] - chh / 2 - 2); ctx.stroke();
      }
    }
    ctx.restore();
    // pager
    const navY = H - 40;
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 - 74, navY, 54, page > 0 ? () => { Sound.sfx('menu_select', 0.3); this.storyPage = page - 1; } : null, { alpha: page > 0 ? 1 : 0.3, glyph: '◀' });
    this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', W / 2 + 74, navY, 54, page + 1 < STORY_PAGES.length ? () => { Sound.sfx('menu_select', 0.3); this.storyPage = page + 1; } : null, { alpha: page + 1 < STORY_PAGES.length ? 1 : 0.3, glyph: '▶', flipX: true });
    ctx.save();
    for (let i = 0; i < STORY_PAGES.length; i++) {
      ctx.beginPath(); ctx.arc(W / 2 + (i - 1) * 24, navY, 7, 0, 6.2832);
      ctx.fillStyle = i === page ? '#ffe14a' : 'rgba(255,255,255,0.4)'; ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,5,0.8)'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.restore();
    this._classicRoundButton(ctx, 'LS_BACK_BUTTON', 56, H - 48, 66, () => { Sound.sfx('menu_back', 0.3); this.showMenu(); });
  };
})();
