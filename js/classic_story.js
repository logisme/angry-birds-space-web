/* Classic cutscene player (official cutscenes.lua actions) and
   hand-drawn bridge comics that connect Classic 4.0.0 with Space in Classic art style. */
(function () {
  'use strict';
  const CD = new Proxy({}, { get: function (t, p) { const d = window.ACTIVE_CD || window.CLASSIC_DATA || {}; return d[p]; } });
  const Bank = window.SpriteBank;
  const Sound = window.Sound;
  const W = 1280, H = 720;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function drawCentered(ctx, name, cx, cy, scale, ang, alpha) {
    const r = Bank.getSprite(name);
    if (!r) return null;
    const a = (alpha === undefined) ? 1 : alpha;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(cx, cy);
    if (ang) ctx.rotate(ang);
    const k = scale === undefined ? 1 : scale;
    ctx.drawImage(r.canvas, -r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k);
    ctx.restore();
    return r;
  }

  /* ================================================================ ClassicCutscene
     Official cutscenes.lua actions: fitheight, fitwidth, setreferencesize, createsprite,
     deletesprite, playsound, scroll (cubic_in_out), set_bg_colour, end. */
  class ClassicCutscene {
    constructor(app, name, onDone) {
      this.app = app;
      this.name = name;
      this.onDone = onDone;
      this.actions = ((CD.cutscenes || {})[name] || []).slice();
      this.actions = this.actions.map((a, i) => [a, i])
        .sort((x, y) => (num(x[0].time) - num(y[0].time)) || (x[1] - y[1]))
        .map(x => x[0]);
      this.t = 0; this.idx = 0;
      this.sprites = {}; this.z = 0;
      this.refW = 1024; this.refH = 768; this.fit = 'height';
      this.scrollFrac = 0; this.scrollAnim = null;
      this.bg = '#000000';
      this.endTime = 0;
      for (const a of this.actions) if (a.action === 'end') this.endTime = Math.max(this.endTime, num(a.time));
      if (!this.endTime) this.endTime = 10;
      this.timeout = this.endTime + 0.35;
      this.guard = 0.5;
      this.audios = [];
      this.finished = false;
    }
    _playSound(sound, vol) {
      if (!sound || !Sound.enabled) return;
      try {
        const path = Sound._path(sound);
        if (!path) return;
        const a = new Audio(path);
        a.volume = clamp(num(vol, 1) * 0.62, 0, 1);
        this.audios.push(a);
        a.play().catch(() => {});
      } catch (e) { /* ignore */ }
    }
    _run(act) {
      const type = act.action;
      if (type === 'fitheight') this.fit = 'height';
      else if (type === 'fitwidth') this.fit = 'width';
      else if (type === 'setreferencesize') { this.refW = num(act.width, this.refW); this.refH = num(act.height, this.refH); }
      else if (type === 'set_bg_colour') this.bg = 'rgb(' + (num(act.r) | 0) + ',' + (num(act.g) | 0) + ',' + (num(act.b) | 0) + ')';
      else if (type === 'createsprite') {
        this.sprites[act.name] = { image: act.image, x: num(act.x), y: num(act.y), z: num(act.z, this.z++) };
        this.z = Math.max(this.z, num(act.z, 0) + 1);
      } else if (type === 'deletesprite') {
        delete this.sprites[act.name];
      } else if (type === 'playsound') {
        this._playSound(act.sound, act.volume);
      } else if (type === 'scroll') {
        let to = this.scrollFrac;
        if (act.scroll_target && act.scroll_target.x !== undefined) to = num(act.scroll_target.x);
        else if (act.scroll_cursor && act.scroll_cursor.x !== undefined) to = num(act.scroll_cursor.x);
        this.scrollAnim = { t0: num(act.time), dur: Math.max(0.01, num(act.duration, 2)), from: this.scrollFrac, to: to };
      } else if (type === 'set_scroll_position') {
        let to = 0;
        if (act.scroll_target && act.scroll_target.x !== undefined) to = num(act.scroll_target.x);
        else if (act.scroll_cursor && act.scroll_cursor.x !== undefined) to = num(act.scroll_cursor.x);
        this.scrollFrac = to; this.scrollAnim = null;
      }
    }
    advance() {
      if (this.finished) return;
      if (this.guard > 0) return;
      this._finish();
    }
    _finish() {
      if (this.finished) return;
      this.finished = true;
      for (const a of this.audios) { try { a.pause(); } catch (e) {} }
      const cb = this.onDone;
      this.onDone = null;
      if (cb) cb();
    }
    update(dt) {
      if (this.guard > 0) this.guard -= dt;
      this.t += dt;
      while (this.idx < this.actions.length && num(this.actions[this.idx].time) <= this.t) {
        this._run(this.actions[this.idx]);
        this.idx++;
      }
      if (this.scrollAnim) {
        const s = this.scrollAnim;
        const k = clamp((this.t - s.t0) / s.dur, 0, 1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        this.scrollFrac = lerp(s.from, s.to, e);
        if (k >= 1) this.scrollAnim = null;
      }
      if (this.t >= this.timeout) this._finish();
    }
    draw(ctx) {
      ctx.save();
      ctx.fillStyle = this.bg;
      ctx.fillRect(0, 0, W, H);
      const s = (this.fit === 'width') ? (W / Math.max(1, this.refW)) : (H / Math.max(1, this.refH));
      const viewW = W / s, viewH = H / s;
      const maxScroll = Math.max(0, this.refW - viewW);
      const viewX = this.scrollFrac * maxScroll;
      const offY = (viewH < this.refH) ? (this.refH - viewH) * 0.5 : 0;
      const list = Object.keys(this.sprites).map(k => this.sprites[k]).sort((a, b) => (a.z || 0) - (b.z || 0));
      for (const sp of list) {
        const r = Bank.getSprite(sp.image);
        if (!r) continue;
        // raw pivot placement in reference coordinates (background comps have pivot 0,0 = top-left)
        const refX = sp.x - r.ax, refY = sp.y - r.ay;
        const sx = (refX - viewX) * s;
        const sy = (refY - offY * 0) * s;
        if (sx > W + 4 || sx + r.w * s < -4) continue;
        ctx.drawImage(r.canvas, sx, sy, r.w * s, r.h * s);
      }
      // subtle film grain / vignette edges
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.32)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      // progress line + skip button
      const pct = clamp(this.t / this.timeout, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(40, H - 22, W - 80, 5);
      ctx.fillStyle = 'rgba(255,235,150,0.85)';
      ctx.fillRect(40, H - 22, (W - 80) * pct, 5);
      const skip = Bank.getSprite('BUTTON_SKIP_CUTSCENE');
      if (skip) {
        const k = 0.62;
        ctx.globalAlpha = 0.92;
        ctx.drawImage(skip.canvas, W - skip.w * k - 18, H - skip.h * k - 30, skip.w * k, skip.h * k);
        ctx.globalAlpha = 1;
      }
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.font = 'bold 16px "Microsoft YaHei", Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.fillText('点击任意处 / 空格 跳过', W - 140, H - 36);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
  }
  function num(v, d) { return (v === undefined || v === null || isNaN(+v)) ? (d || 0) : +v; }
  window.ClassicCutscene = ClassicCutscene;

  /* ================================================================ BridgeComics
     Wordless / minimal-text American comic-book pages that connect the three games.
     Thick ink borders, halftone print dots, speech bubbles and sound-effect bursts. */
  const BRIDGE = {
    bridge_intro_space: {
      issue: '#1', price: '20¢', title: 'BLAST OFF!', subtitle: '经典版 → 太空版',
      pages: [
        [
          { scene: 'islandHeist', bubble: { text: 'SHHH…', x: 0.84, y: 0.16, tail: 'down' } },
          { scene: 'rocketLaunch', sfx: 'WHOOSH!', bubble: { text: 'HA HA HA!', x: 0.84, y: 0.16, tail: 'down' } }
        ],
        [
          { scene: 'rocketAway', bubble: { text: 'HEY!!', x: 0.16, y: 0.16, tail: 'down' } },
          { scene: 'wormhole', sfx: 'ZOOOM!' }
        ]
      ]
    },
    bridge_return: {
      issue: '#2', price: '20¢', title: 'BACK HOME!', subtitle: '太空版 → 经典版',
      pages: [
        [
          { scene: 'spaceDevice', bubble: { text: 'HA HA!', x: 0.86, y: 0.16, tail: 'down' } },
          { scene: 'wormhole', sfx: 'WARP!' }
        ],
        [
          { scene: 'beachCrash', sfx: 'SPLASH!' },
          { scene: 'islandContinue', bubble: { text: 'GRRR!!', x: 0.82, y: 0.16, tail: 'down' } }
        ]
      ]
    },
    bridge_seasons: {
      issue: '#3', price: '20¢', title: 'SEASON PORTAL!', subtitle: '经典版 → 季节版',
      pages: [
        [
          { scene: 'seasonsPortalOpen', sfx: 'FWOOSH!', bubble: { text: '?!', x: 0.14, y: 0.15, tail: 'down' } },
          { scene: 'seasonsMix', bubble: { text: 'WHEEE!', x: 0.84, y: 0.15, tail: 'down' } }
        ]
      ]
    },
    bridge_finale: {
      issue: '#4', price: '20¢', title: 'FOREVER!', subtitle: '三部曲 · 大结局',
      pages: [
        [
          { scene: 'celebrate', bubble: { text: 'YAY!', x: 0.15, y: 0.16, tail: 'down' } },
          { scene: 'toBeContinued', bubble: { text: 'GRUNT…', x: 0.82, y: 0.16, tail: 'down' } }
        ]
      ]
    }
  };
  window.BRIDGE_COMICS = BRIDGE;

  const Bridge = {
    cloud(ctx, x, y, s, alpha) {
      ctx.save();
      ctx.globalAlpha *= (alpha === undefined ? 0.95 : alpha);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(x, y, 26 * s, 0, 6.2832);
      ctx.arc(x + 30 * s, y - 10 * s, 32 * s, 0, 6.2832);
      ctx.arc(x + 66 * s, y, 25 * s, 0, 6.2832);
      ctx.arc(x + 32 * s, y + 12 * s, 28 * s, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    },
    egg(ctx, x, y, s, rot) {
      const r = Bank.getSprite('DROPPABLE_EGG');
      if (r) { drawCentered(ctx, 'DROPPABLE_EGG', x, y, s, rot || 0); return; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
      ctx.fillStyle = '#fff8e6'; ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.ellipse(0, 0, 16 * s, 21 * s, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.restore();
    },
    rocket(ctx, x, y, s, t) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      const fl = 1 + 0.22 * Math.sin(t * 22) + 0.1 * Math.sin(t * 37);
      const fg = ctx.createLinearGradient(0, 90, 0, 90 + 170 * fl);
      fg.addColorStop(0, '#fff6b0'); fg.addColorStop(0.4, '#ffb02e'); fg.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-34, 88); ctx.quadraticCurveTo(-48, 160, 0, 90 + 178 * fl);
      ctx.quadraticCurveTo(48, 160, 34, 88); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d63b2c'; ctx.strokeStyle = '#151515'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(-60, 40); ctx.lineTo(-106, 108); ctx.lineTo(-56, 92); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, 40); ctx.lineTo(106, 108); ctx.lineTo(56, 92); ctx.closePath(); ctx.fill(); ctx.stroke();
      const bg = ctx.createLinearGradient(-60, 0, 60, 0);
      bg.addColorStop(0, '#c9ced6'); bg.addColorStop(0.3, '#ffffff'); bg.addColorStop(0.75, '#eceff4'); bg.addColorStop(1, '#9aa2ad');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(0, -152);
      ctx.bezierCurveTo(60, -112, 68, -20, 62, 94);
      ctx.lineTo(-62, 94);
      ctx.bezierCurveTo(-68, -20, -60, -112, 0, -152);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0432f';
      ctx.beginPath(); ctx.moveTo(0, -152); ctx.bezierCurveTo(24, -130, 34, -106, 36, -84); ctx.lineTo(-36, -84); ctx.bezierCurveTo(-34, -106, -24, -130, 0, -152); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0432f'; ctx.fillRect(-62, 54, 124, 24); ctx.strokeRect(-62, 54, 124, 24);
      ctx.fillStyle = '#3a6ea5'; ctx.beginPath(); ctx.arc(0, -26, 40, 0, 6.2832); ctx.fill(); ctx.stroke();
      drawCentered(ctx, 'PIGLETTE_MEDIUM_01', 0, -24, 0.66, 0);
      ctx.fillStyle = '#6c7580';
      for (const yy of [-70, 0, 40]) { ctx.beginPath(); ctx.arc(-48, yy, 5, 0, 6.2832); ctx.fill(); ctx.beginPath(); ctx.arc(48, yy, 5, 0, 6.2832); ctx.fill(); }
      ctx.restore();
    },
    wormhole(ctx, x, y, r, t) {
      ctx.save();
      ctx.translate(x, y);
      for (let i = 7; i >= 0; i--) {
        const k = i / 7;
        const rr = r * (0.25 + 0.75 * k) * (1 + 0.03 * Math.sin(t * 3 + i));
        const g = ctx.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr);
        g.addColorStop(0, 'rgba(255,255,255,0.97)');
        g.addColorStop(0.35, 'rgba(140,200,255,0.8)');
        g.addColorStop(0.7, 'rgba(120,90,230,0.62)');
        g.addColorStop(1, 'rgba(30,20,90,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.2832); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(230,245,255,0.85)'; ctx.lineWidth = 5;
      for (let a = 0; a < 4; a++) {
        const ang = t * 1.7 + a * Math.PI / 2;
        ctx.beginPath();
        for (let i = 0; i <= 26; i++) {
          const k = i / 26;
          const rr = r * (1.05 - 0.85 * k);
          const aa = ang + k * 3.3;
          const px = Math.cos(aa) * rr, py = Math.sin(aa) * rr * 0.86;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    },
    stars(ctx, w, h, t, n, seed) {
      let s = (seed || 7) | 0;
      const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
      for (let i = 0; i < n; i++) {
        const x = rnd() * w, y = rnd() * h, r = 1.2 + rnd() * 2.6, ph = rnd() * 6.28;
        ctx.globalAlpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (1.5 + rnd() * 2.5) + ph));
        ctx.fillStyle = i % 5 === 0 ? '#ffe9a8' : '#ffffff';
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    hills(ctx, w, h, gy, colors, t, shift) {
      const layers = [
        { col: colors[1], amp: 34, base: 0.22, off: 0.55 },
        { col: colors[0], amp: 26, base: 0.1, off: 0.2 }
      ];
      for (const l of layers) {
        ctx.fillStyle = l.col;
        ctx.beginPath();
        ctx.moveTo(-20, h);
        for (let x = -20; x <= w + 20; x += 20) {
          const y = gy - h * l.base - Math.sin((x + shift * l.off) * 0.0065 + l.off * 9) * h * 0.07 * (l.amp / 26) - Math.sin((x + shift * l.off) * 0.017 + l.off) * h * 0.025;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w + 20, h); ctx.closePath(); ctx.fill();
        // comic ink outline on hill crest
        ctx.strokeStyle = 'rgba(20,20,20,0.55)'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const y = gy - h * l.base - Math.sin((x + shift * l.off) * 0.0065 + l.off * 9) * h * 0.07 * (l.amp / 26) - Math.sin((x + shift * l.off) * 0.017 + l.off) * h * 0.025;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    sky(ctx, w, h, top, bottom) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, top); g.addColorStop(1, bottom);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    },
    planet(ctx, x, y, r, c1, c2, ringCol) {
      ctx.save();
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.stroke();
      if (ringCol) {
        ctx.strokeStyle = ringCol; ctx.lineWidth = Math.max(5, r * 0.16);
        ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.48, -0.35, 0, 6.2832); ctx.stroke();
        ctx.strokeStyle = '#141414'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y, r * 1.6 + 4, r * 0.48 + 4, -0.35, 0, 6.2832); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x, y, r * 1.6 - 4, r * 0.48 - 4, -0.35, 0, 6.2832); ctx.stroke();
      }
      ctx.restore();
    },
    /* Draw a single comic scene inside the local rect (0,0,w,h). */
    scene(ctx, scene, w, h, t) {
      const gy = h * 0.82;
      if (scene === 'islandHeist') {
        Bridge.sky(ctx, w, h, '#59c3f5', '#cdeffa');
        ctx.fillStyle = '#fff2a8'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(w * 0.82, h * 0.2, 42, 0, 6.2832); ctx.fill(); ctx.stroke();
        Bridge.cloud(ctx, w * 0.12 + Math.sin(t * 0.3) * 16, h * 0.2, 0.9);
        Bridge.cloud(ctx, w * 0.5 + Math.sin(t * 0.25 + 2) * 20, h * 0.13, 0.72);
        Bridge.hills(ctx, w, h, gy, ['#7dc63a', '#54a124'], t, 0);
        ctx.fillStyle = '#3f8f1f'; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = '#5ab52c'; ctx.fillRect(0, gy, w, 10);
        const r = Bank.getSprite('SLING_SHOT_01_BACK');
        const sx = w * 0.18, sy = gy - 40;
        if (r) ctx.drawImage(r.canvas, sx - r.ax * 0.55, sy - r.ay * 0.55 + 28, r.w * 0.55, r.h * 0.55);
        drawCentered(ctx, 'BIRD_RED', sx - 24, gy - 42, 0.72, 0);
        drawCentered(ctx, 'BIRD_YELLOW', sx + 64, gy - 30, 0.7, 0);
        drawCentered(ctx, 'BIRD_BLUE', sx + 112, gy - 18, 1.15, 0);
        ctx.fillStyle = '#8a5a24'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(w * 0.5, gy - 10, 86, 30, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b9803a'; ctx.beginPath(); ctx.ellipse(w * 0.5, gy - 18, 70, 21, 0, 0, 6.2832); ctx.fill();
        Bridge.egg(ctx, w * 0.455, gy - 38, 1.1, -0.15);
        Bridge.egg(ctx, w * 0.51, gy - 42, 1.1, 0.1);
        Bridge.egg(ctx, w * 0.565, gy - 36, 1.1, 0.3);
        drawCentered(ctx, 'PIGLETTE_BIG_01', w * 0.79, gy - 42 + Math.sin(t * 4) * 3, 1.22, Math.sin(t * 4) * 0.05);
        ctx.fillStyle = '#7a5a3a'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(w * 0.885, gy - 42, 42, 48, 0.15, 0, 6.2832); ctx.fill(); ctx.stroke();
        Bridge.egg(ctx, w * 0.862, gy - 70, 0.9, -0.2);
        Bridge.egg(ctx, w * 0.905, gy - 62, 0.9, 0.15);
      } else if (scene === 'rocketLaunch') {
        Bridge.sky(ctx, w, h, '#4e9fe0', '#d9ecf8');
        Bridge.cloud(ctx, w * 0.18 + Math.sin(t * 0.4) * 12, h * 0.24, 0.9);
        Bridge.cloud(ctx, w * 0.68 + Math.sin(t * 0.3 + 1) * 14, h * 0.16, 1.0);
        Bridge.hills(ctx, w, h, gy + 26, ['#7dc63a', '#54a124'], t, 0);
        ctx.fillStyle = '#3f8f1f'; ctx.fillRect(0, gy + 26, w, h - gy);
        ctx.fillStyle = '#8d8f99'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.fillRect(w * 0.32, gy + 6, w * 0.36, 18); ctx.strokeRect(w * 0.32, gy + 6, w * 0.36, 18);
        ctx.save();
        for (let i = 0; i < 7; i++) {
          const k = (t * 0.35 + i * 0.16) % 1;
          ctx.globalAlpha = (1 - k) * 0.8;
          ctx.fillStyle = i % 2 ? '#ffffff' : '#e8e2d8';
          ctx.beginPath(); ctx.arc(w * 0.5 + Math.cos(i * 2.1) * (50 + k * 150), gy + 12 - k * 34, 22 + k * 34, 0, 6.2832); ctx.fill();
        }
        ctx.restore();
        Bridge.rocket(ctx, w * 0.5, gy - 100 - Math.min(70, t * 7), 0.86, t);
        drawCentered(ctx, 'BIRD_RED', w * 0.13, gy - 30, 0.8, -0.12 + Math.sin(t * 3) * 0.03);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.2, gy - 18, 0.74, -0.15);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.25, gy - 10, 1.15, -0.1);
        drawCentered(ctx, 'BIRD_GREY', w * 0.07, gy - 22, 0.72, -0.08);
      } else if (scene === 'rocketAway') {
        Bridge.sky(ctx, w, h, '#3f8fd8', '#cdeaf8');
        Bridge.cloud(ctx, w * 0.2 + Math.sin(t * 0.3) * 12, h * 0.3, 0.8);
        Bridge.cloud(ctx, w * 0.78 + Math.sin(t * 0.25 + 1) * 14, h * 0.4, 0.9);
        Bridge.hills(ctx, w, h, gy, ['#7dc63a', '#54a124'], t, 0);
        ctx.fillStyle = '#3f8f1f'; ctx.fillRect(0, gy, w, h - gy);
        // tiny rocket far away with smoke trail
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 12; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(w * 0.52, h * 0.22); ctx.quadraticCurveTo(w * 0.6, h * 0.5, w * 0.72, h * 0.62); ctx.stroke();
        Bridge.rocket(ctx, w * 0.5, h * 0.14, 0.3, t);
        // shocked birds looking up
        drawCentered(ctx, 'BIRD_RED', w * 0.3, gy - 34, 1.0, -0.3);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.4, gy - 24, 0.9, -0.35);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.47, gy - 16, 1.45, -0.3);
        drawCentered(ctx, 'BIRD_GREY', w * 0.22, gy - 26, 0.86, -0.3);
        drawCentered(ctx, 'BIRD_BIG_BROTHER', w * 0.6, gy - 30, 1.0, -0.25);
        // comic anger marks
        ctx.fillStyle = '#ff3b30'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        for (let i = 0; i < 3; i++) {
          const ax = w * 0.34 + i * 46, ay = gy - 96 - i * 6;
          ctx.beginPath(); ctx.moveTo(ax - 8, ay - 14); ctx.lineTo(ax + 2, ay); ctx.lineTo(ax - 10, ay + 2); ctx.stroke();
        }
      } else if (scene === 'wormhole') {
        Bridge.sky(ctx, w, h, '#0d1138', '#273a86');
        Bridge.stars(ctx, w, h, t, 70, 11);
        Bridge.planet(ctx, w * 0.1, h * 0.24, 54, '#ffd58a', '#d97b26', '#ffe9b0');
        Bridge.wormhole(ctx, w * 0.62, h * 0.52, h * 0.46, t);
        const birds = ['BIRD_RED', 'BIRD_YELLOW', 'BIRD_BLUE', 'BIRD_GREY', 'BIRD_GREEN'];
        for (let i = 0; i < birds.length; i++) {
          const k = ((t * 0.28 + i * 0.2) % 1);
          const rad = h * 0.56 * (1 - k * 0.78);
          const ang = -0.6 + i * 0.5 - t * 0.9;
          const bx = w * 0.62 + Math.cos(ang) * rad * 1.5, by = h * 0.52 + Math.sin(ang) * rad * 0.62;
          const sc = (0.95 - k * 0.5) * (birds[i] === 'BIRD_BLUE' ? 1.4 : 1.0);
          drawCentered(ctx, birds[i], bx, by, sc, ang + Math.PI * 0.5);
        }
        ctx.strokeStyle = 'rgba(180,220,255,0.45)'; ctx.lineWidth = 3;
        for (let i = 0; i < 9; i++) {
          const a = i * 0.75 + t * 0.6;
          ctx.beginPath(); ctx.moveTo(w * 0.62 + Math.cos(a) * h * 0.45, h * 0.52 + Math.sin(a) * h * 0.33);
          ctx.lineTo(w * 0.62 + Math.cos(a) * h * 0.66, h * 0.52 + Math.sin(a) * h * 0.46); ctx.stroke();
        }
      } else if (scene === 'spaceDevice') {
        Bridge.sky(ctx, w, h, '#120b34', '#3a2a7a');
        Bridge.stars(ctx, w, h, t, 80, 23);
        Bridge.planet(ctx, w * 0.13, h * 0.26, 56, '#ffd58a', '#c96e24', '#ffe9b0');
        ctx.fillStyle = '#5c6470'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(w * 0.3, h * 0.68); ctx.lineTo(w * 0.92, h * 0.68); ctx.lineTo(w * 0.86, h * 0.82); ctx.lineTo(w * 0.36, h * 0.82); ctx.closePath(); ctx.fill(); ctx.stroke();
        const dx = w * 0.66, dy = h * 0.42;
        ctx.save(); ctx.translate(dx, dy);
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = i === 1 ? '#8b93a3' : '#d6dce6'; ctx.lineWidth = 13;
          ctx.beginPath(); ctx.arc(0, 0, 78 - i * 20, t * (0.8 + i * 0.3), t * (0.8 + i * 0.3) + Math.PI * 1.4); ctx.stroke();
        }
        const gg = ctx.createRadialGradient(0, 0, 4, 0, 0, 48);
        gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.5, '#8fd0ff'); gg.addColorStop(1, 'rgba(120,90,230,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 50, 0, 6.2832); ctx.fill();
        ctx.restore();
        drawCentered(ctx, 'PIGLETTE_BIG_01', w * 0.85, h * 0.56 + Math.sin(t * 3) * 2, 1.18, Math.sin(t * 2) * 0.04);
        Bridge.egg(ctx, w * 0.8, h * 0.63, 0.92, -0.2);
        drawCentered(ctx, 'BIRD_RED', w * 0.24, h * 0.38 + Math.sin(t * 4) * 5, 0.9, -0.25);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.18, h * 0.5 + Math.sin(t * 4 + 1) * 5, 0.82, -0.15);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.29, h * 0.54 + Math.sin(t * 4 + 2) * 5, 1.3, -0.1);
      } else if (scene === 'beachCrash') {
        Bridge.sky(ctx, w, h, '#f7b24c', '#ffe6a8');
        ctx.fillStyle = '#fff0b8'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(w * 0.85, h * 0.24, 46, 0, 6.2832); ctx.fill(); ctx.stroke();
        const sg = ctx.createLinearGradient(0, gy - 80, 0, gy);
        sg.addColorStop(0, '#2fa4d8'); sg.addColorStop(1, '#7fd7ea');
        ctx.fillStyle = sg; ctx.fillRect(0, gy - 80, w, 86);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          for (let x = 0; x <= w; x += 16) {
            const y = gy - 68 + i * 24 + Math.sin(x * 0.03 + t * 2.2 + i) * 4;
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.fillStyle = '#f2d48a'; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = '#e4c06e'; ctx.beginPath(); ctx.ellipse(w * 0.5, gy + 34, w * 0.6, 22, 0, 0, 6.2832); ctx.fill();
        drawCentered(ctx, 'BIRD_RED', w * 0.3, gy + 32, 0.95, 1.25);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.42, gy + 46, 0.86, 1.45);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.22, gy + 50, 1.3, 1.1);
        drawCentered(ctx, 'BIRD_GREY', w * 0.5, gy + 28, 0.8, 1.6);
        for (let i = 0; i < 3; i++) {
          const a = t * 3 + i * 2.1;
          Bridge.star(ctx, w * 0.3 + Math.cos(a) * 34, gy - 24 + Math.sin(a) * 9, 9, '#ffe14a');
        }
        drawCentered(ctx, 'PIGLETTE_MEDIUM_01', w * 0.82, gy + 6 + Math.abs(Math.sin(t * 7)) * -8, 1.28, 0.12);
        Bridge.egg(ctx, w * 0.885, gy - 20, 0.95, 0.25);
        Bridge.egg(ctx, w * 0.92, gy - 8, 0.95, 0.5);
      } else if (scene === 'islandContinue') {
        Bridge.sky(ctx, w, h, '#59c3f5', '#cdeffa');
        Bridge.cloud(ctx, w * 0.2 + Math.sin(t * 0.3) * 14, h * 0.2, 0.9);
        Bridge.cloud(ctx, w * 0.72 + Math.sin(t * 0.27 + 2) * 18, h * 0.15, 0.75);
        Bridge.hills(ctx, w, h, gy, ['#7dc63a', '#54a124'], t, 0);
        ctx.fillStyle = '#3f8f1f'; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = '#5ab52c'; ctx.fillRect(0, gy, w, 10);
        const bob = Math.sin(t * 4) * 8;
        drawCentered(ctx, 'BIRD_RED_FLYING', w * 0.44, gy - 140 + bob, 1.85, -0.18);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.3, gy - 94 + bob * 0.7, 1.5, -0.15);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.56, gy - 88 + bob * 0.8, 1.4, -0.15);
        drawCentered(ctx, 'BIRD_GREY', w * 0.66, gy - 132 + bob * 0.9, 1.18, -0.12);
        drawCentered(ctx, 'BIRD_BIG_BROTHER', w * 0.2, gy - 52 + bob * 0.4, 1.08, -0.1);
        ctx.fillStyle = '#8a5a24'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(w * 0.82, gy - 8, 66, 24, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
        Bridge.egg(ctx, w * 0.79, gy - 30, 0.95, -0.15);
        Bridge.egg(ctx, w * 0.84, gy - 32, 0.95, 0.12);
        // speed lines behind birds
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(w * 0.05 + i * 22, gy - 120 - i * 18 + bob); ctx.lineTo(w * 0.17 + i * 22, gy - 120 - i * 18 + bob); ctx.stroke(); }
      } else if (scene === 'seasonsPortalOpen') {
        Bridge.sky(ctx, w, h, '#59c3f5', '#e8f6ff');
        Bridge.cloud(ctx, w * 0.16 + Math.sin(t * 0.3) * 12, h * 0.22, 0.8);
        Bridge.hills(ctx, w, h, gy, ['#7dc63a', '#54a124'], t, 0);
        ctx.fillStyle = '#3f8f1f'; ctx.fillRect(0, gy, w, h - gy);
        // giant seasonal wreath portal
        const px = w * 0.56, py = gy - 120;
        ctx.save(); ctx.translate(px, py);
        const glow = ctx.createRadialGradient(0, 0, 20, 0, 0, 190);
        glow.addColorStop(0, 'rgba(255,255,255,0.95)'); glow.addColorStop(0.45, 'rgba(180,235,255,0.75)');
        glow.addColorStop(0.75, 'rgba(160,120,255,0.55)'); glow.addColorStop(1, 'rgba(160,120,255,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 190, 0, 6.2832); ctx.fill();
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6 + t * 0.5;
          const sx = Math.cos(a) * 132, sy = Math.sin(a) * 112;
          ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 3;
          const cols = ['#ff5a4a', '#ffd23a', '#5ad26a', '#ff9a3a'];
          ctx.fillStyle = cols[i % 4];
          ctx.beginPath(); ctx.arc(sx, sy, 22, 0, 6.2832); ctx.fill(); ctx.stroke();
          // leaf / snow accent
          ctx.fillStyle = i % 2 ? '#ffffff' : '#3fae4a';
          ctx.beginPath(); ctx.ellipse(sx + Math.cos(a) * 14, sy + Math.sin(a) * 14, 12, 6, a, 0, 6.2832); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, 0, 80, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(140,200,255,0.9)'; ctx.lineWidth = 7;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          for (let i = 0; i <= 24; i++) {
            const kk = i / 24, rr = 76 * (1 - kk * 0.8), aa = t * 2 + k * 2.1 + kk * 4;
            const x = Math.cos(aa) * rr, y = Math.sin(aa) * rr;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.restore();
        drawCentered(ctx, 'BIRD_RED', w * 0.16, gy - 32, 0.95, -0.1);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.24, gy - 20, 0.85, -0.06);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.1, gy - 16, 1.3, 0);
        drawCentered(ctx, 'PIGLETTE_MEDIUM_01', w * 0.82, gy - 22, 1.1, 0.1);
        // sparkles
        for (let i = 0; i < 8; i++) {
          const a = t * 1.2 + i * 0.8;
          Bridge.star(ctx, px + Math.cos(a) * 170, py + Math.sin(a) * 140, 7 + (i % 3) * 2, i % 2 ? '#fff6a8' : '#ffffff');
        }
      } else if (scene === 'seasonsMix') {
        Bridge.sky(ctx, w, h, '#79c8ff', '#eaf7ff');
        // four seasonal quadrants blended as a crazy ride
        ctx.save();
        // winter (left)
        ctx.fillStyle = '#e9f4ff'; ctx.fillRect(0, 0, w * 0.4, h);
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 20; i++) {
          const x = ((i * 97 + t * 40) % (w * 0.4)), y = ((i * 53 + t * 60) % h);
          ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 6.2832); ctx.fill();
        }
        // halloween (top right)
        ctx.fillStyle = '#2a1250'; ctx.fillRect(w * 0.4, 0, w * 0.6, h * 0.5);
        ctx.fillStyle = '#ffb02e';
        ctx.save(); ctx.translate(w * 0.8, h * 0.22); ctx.scale(1, 0.85);
        ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.2832); ctx.fill(); ctx.restore();
        // summer (bottom right)
        ctx.fillStyle = '#ffd34a'; ctx.fillRect(w * 0.4, h * 0.5, w * 0.6, h * 0.5);
        ctx.fillStyle = '#54a124'; ctx.fillRect(w * 0.4, h * 0.78, w * 0.6, h * 0.22);
        // mooncake night strip (bottom left)
        ctx.fillStyle = '#5a1f72'; ctx.fillRect(0, h * 0.62, w * 0.4, h * 0.38);
        ctx.restore();
        // swirling ride stream
        ctx.strokeStyle = '#141414'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.setLineDash([22, 16]); ctx.lineDashOffset = -t * 86;
        ctx.beginPath(); ctx.moveTo(w * 0.04, h * 0.3); ctx.bezierCurveTo(w * 0.3, h * 0.08, w * 0.55, h * 0.86, w * 0.96, h * 0.42); ctx.stroke();
        ctx.setLineDash([]);
        const birds = ['BIRD_RED', 'BIRD_YELLOW', 'BIRD_BLUE', 'BIRD_GREY', 'BIRD_GREEN', 'BIRD_PINK', 'BIRD_BOOMERANG'];
        for (let i = 0; i < birds.length; i++) {
          const k = ((t * 0.22 + i * 0.14) % 1);
          const bx = w * (0.06 + k * 0.86), by = h * (0.3 + Math.sin(k * Math.PI * 2) * 0.28 + 0.14);
          drawCentered(ctx, birds[i], bx, by, (0.95 + (i % 2) * 0.25), -0.2 + Math.sin(t * 5 + i) * 0.15);
        }
        drawCentered(ctx, 'PIGLETTE_BIG_01', w * 0.7, h * 0.72 + Math.sin(t * 5) * 6, 1.15, 0.2);
        drawCentered(ctx, 'PIGLETTE_SMALL_01', w * 0.85, h * 0.22 + Math.sin(t * 4 + 1) * 6, 1.3, -0.15);
      } else if (scene === 'celebrate') {
        Bridge.sky(ctx, w, h, '#2a2a78', '#6a58c8');
        Bridge.stars(ctx, w, h, t, 60, 41);
        Bridge.hills(ctx, w, h, gy, ['#2f6b3a', '#3f8a46'], t, 0);
        ctx.fillStyle = '#2c5a2c'; ctx.fillRect(0, gy, w, h - gy);
        const fx = w * 0.5, fy = gy + 8;
        const fg = ctx.createRadialGradient(fx, fy - 20, 4, fx, fy - 20, 96);
        fg.addColorStop(0, 'rgba(255,240,170,0.9)'); fg.addColorStop(0.5, 'rgba(255,160,50,0.5)'); fg.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy - 20, 100, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#7a4a22'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(0.3); ctx.fillRect(-34, -8, 68, 14); ctx.strokeRect(-34, -8, 68, 14); ctx.rotate(-0.6); ctx.fillRect(-34, -8, 68, 14); ctx.strokeRect(-34, -8, 68, 14); ctx.restore();
        const fl = 1 + 0.18 * Math.sin(t * 14);
        ctx.fillStyle = '#ffd23a'; ctx.beginPath();
        ctx.moveTo(fx - 24, fy - 6); ctx.quadraticCurveTo(fx - 8, fy - 60 * fl, fx, fy - 86 * fl);
        ctx.quadraticCurveTo(fx + 8, fy - 60 * fl, fx + 24, fy - 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff8a1e'; ctx.beginPath();
        ctx.moveTo(fx - 13, fy - 6); ctx.quadraticCurveTo(fx - 4, fy - 40 * fl, fx, fy - 58 * fl);
        ctx.quadraticCurveTo(fx + 4, fy - 40 * fl, fx + 13, fy - 6); ctx.closePath(); ctx.fill();
        drawCentered(ctx, 'BIRD_RED', fx - 150, gy - 26, 1.0, 0.1);
        drawCentered(ctx, 'BIRD_YELLOW', fx - 92, gy - 16, 0.9, 0.08);
        drawCentered(ctx, 'BIRD_BLUE', fx - 44, gy - 10, 1.25, 0);
        drawCentered(ctx, 'BIRD_BIG_BROTHER', fx + 138, gy - 40, 1.1, -0.12);
        drawCentered(ctx, 'BIRD_GREY', fx + 84, gy - 18, 0.9, -0.06);
        drawCentered(ctx, 'BIRD_GREEN', fx + 206, gy - 30, 0.95, -0.1);
        drawCentered(ctx, 'BIRD_BOOMERANG', fx - 214, gy - 26, 0.95, 0.1);
        drawCentered(ctx, 'BIRD_PINK', fx + 32, gy - 8, 1.25, -0.05);
        ctx.fillStyle = '#b9803a'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(w * 0.14, gy - 8, 46, 15, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
        Bridge.egg(ctx, w * 0.12, gy - 26, 0.9, -0.2);
        Bridge.egg(ctx, w * 0.15, gy - 28, 0.9, 0.15);
        for (let i = 0; i < 10; i++) {
          const a = t * 0.8 + i * 1.3;
          ctx.fillStyle = 'rgba(255,240,150,' + (0.4 + 0.4 * Math.sin(t * 3 + i)) + ')';
          ctx.beginPath(); ctx.arc(w * (0.12 + (i * 0.083) % 0.8), h * (0.4 + 0.2 * Math.sin(a)), 3.4, 0, 6.2832); ctx.fill();
        }
      } else if (scene === 'toBeContinued') {
        Bridge.sky(ctx, w, h, '#141a45', '#3a3f8a');
        Bridge.stars(ctx, w, h, t, 50, 19);
        Bridge.hills(ctx, w, h, gy, ['#234a2e', '#2f6136'], t, 0);
        ctx.fillStyle = '#1e3f26'; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = '#173420';
        ctx.beginPath(); ctx.arc(w * 0.70, gy + 6, 74, 0, 6.2832); ctx.arc(w * 0.78, gy + 22, 62, 0, 6.2832); ctx.arc(w * 0.62, gy + 24, 54, 0, 6.2832); ctx.fill();
        const glow = 0.65 + 0.35 * Math.sin(t * 4);
        ctx.save();
        ctx.globalAlpha = glow;
        ctx.fillStyle = '#ffe65a'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(w * 0.68, gy - 14, 12, 9, -0.2, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(w * 0.722, gy - 12, 12, 9, 0.2, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2a1a00';
        ctx.beginPath(); ctx.arc(w * 0.684, gy - 13, 4, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(w * 0.718, gy - 11, 4, 0, 6.2832); ctx.fill();
        ctx.restore();
        drawCentered(ctx, 'BIRD_RED', w * 0.34, gy - 30, 1.1, 0.08);
        ctx.fillStyle = '#ffe65a'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
        ctx.font = '900 54px "Arial Black", sans-serif'; ctx.textAlign = 'center';
        ctx.strokeText('?', w * 0.42, gy - 100 + Math.sin(t * 3) * 5);
        ctx.fillText('?', w * 0.42, gy - 100 + Math.sin(t * 3) * 5);
        ctx.textAlign = 'left';
      }
    },
    star(ctx, x, y, r, col) {
      ctx.save(); ctx.fillStyle = col || '#ffe14a'; ctx.strokeStyle = '#141414'; ctx.lineWidth = Math.max(2, r * 0.18);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r : r * 0.45;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    },
    /* Halftone dot pattern overlay (comic print texture) */
    halftone(ctx, w, h, color, step, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha === undefined ? 0.12 : alpha;
      ctx.fillStyle = color || '#000000';
      const st = step || 10;
      for (let y = 0; y < h; y += st) {
        for (let x = ((y / st) % 2) * st / 2; x < w; x += st) {
          ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 6.2832); ctx.fill();
        }
      }
      ctx.restore();
    },
    speech(ctx, text, cx, cy, w, h, tail) {
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
      const rx = cx - w / 2, ry = cy - h / 2, r = Math.min(h * 0.45, 26);
      // tail
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.16, cy + h / 2 - 4);
      if (tail === 'up') { ctx.lineTo(cx - w * 0.1, cy + h / 2 + 34); ctx.lineTo(cx + w * 0.06, cy + h / 2 - 4); }
      else { ctx.lineTo(cx - w * 0.02, cy + h / 2 + 36); ctx.lineTo(cx + w * 0.1, cy + h / 2 - 4); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); window.roundRectPath(ctx, rx, ry, w, h, r); ctx.fill(); ctx.stroke();
      // cover seam of tail
      ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - w * 0.15, cy + h / 2 - 8, w * 0.22, 10);
      ctx.fillStyle = '#141414'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(h * 0.42) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillText(text, cx, cy + 2);
      ctx.restore();
    },
    sfx(ctx, text, cx, cy, size, rot, col) {
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(rot || -0.12);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 ' + size + 'px "Arial Black", Impact, sans-serif';
      ctx.lineJoin = 'round';
      // starburst behind
      ctx.fillStyle = 'rgba(255,225,60,0.92)'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const rr = i % 2 === 0 ? size * 2.35 : size * 1.55;
        const a = i * Math.PI / 12;
        const px = Math.cos(a) * rr * 1.5, py = Math.sin(a) * rr * 0.62;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = size * 0.16; ctx.strokeStyle = '#141414';
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = col || '#ff3b30';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    },
    /* Render one comic page (state: {id, page, t}). */
    draw(ctx, state) {
      const data = BRIDGE[state.id];
      if (!data) return;
      const t = state.t;
      const W = 1280, H = 720;
      const page = Math.min(data.pages.length - 1, state.page || 0);
      const panels = data.pages[page] || data.pages[0];
      // comic book page background (aged paper + radiating burst)
      ctx.save();
      ctx.fillStyle = '#f2e2bb'; ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.56);
      for (let i = 0; i < 18; i++) {
        ctx.rotate(Math.PI * 2 / 18);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,196,60,0.5)' : 'rgba(255,120,60,0.26)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(980, -90); ctx.lineTo(980, 90); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      Bridge.halftone(ctx, W, H, '#c08a3a', 12, 0.16);
      // masthead
      ctx.fillStyle = '#e02b20'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 6;
      ctx.beginPath(); window.roundRectPath(ctx, 36, 16, 396, 44, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 25px "Arial Black", Impact, sans-serif';
      ctx.fillText('ANGRY BIRDS COMICS', 52, 39);
      // title burst (auto-fit between masthead and issue box)
      ctx.save();
      const freeL = 446, freeR = W - 254, freeW = freeR - freeL;
      ctx.font = '900 58px "Arial Black", Impact, sans-serif';
      const tw58 = ctx.measureText(data.title).width;
      const titleSize = Math.min(58, Math.floor(58 * (freeW - 30) / Math.max(1, tw58)));
      ctx.translate((freeL + freeR) / 2, 42);
      ctx.font = '900 ' + titleSize + 'px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.lineWidth = 14; ctx.strokeStyle = '#141414';
      ctx.strokeText(data.title, 0, 0);
      ctx.lineWidth = 6; ctx.strokeStyle = '#ffe24a';
      ctx.strokeText(data.title, 0, 0);
      ctx.fillStyle = '#ff3b30'; ctx.fillText(data.title, 0, 0);
      ctx.restore();
      // issue box
      ctx.fillStyle = '#ffe24a'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 5;
      ctx.beginPath(); window.roundRectPath(ctx, W - 240, 14, 204, 48, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#141414'; ctx.textAlign = 'center';
      ctx.font = '900 21px "Arial Black", sans-serif';
      ctx.fillText('ISSUE ' + data.issue + ' · ' + data.price, W - 138, 39);
      ctx.restore();
      // subtitle tag
      ctx.save();
      ctx.fillStyle = '#141414'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#5a2a10';
      ctx.fillText(data.subtitle, 40, 76);
      ctx.restore();

      // panel layout
      const n = panels.length;
      let rects;
      if (n === 2) rects = [[64, 92, 744, 568], [832, 92, 384, 568]];
      else rects = [[64, 92, 540, 270], [628, 92, 588, 270], [64, 388, 1152, 272]];
      for (let i = 0; i < n; i++) {
        const P = panels[i];
        const [px, py, pw, ph] = rects[i];
        // shadow + black ink frame
        ctx.save();
        ctx.fillStyle = 'rgba(30,15,5,0.35)';
        ctx.beginPath(); window.roundRectPath(ctx, px + 7, py + 8, pw, ph, 6); ctx.fill();
        ctx.fillStyle = '#fffdf6';
        ctx.beginPath(); window.roundRectPath(ctx, px, py, pw, ph, 6); ctx.fill();
        ctx.strokeStyle = '#141414'; ctx.lineWidth = 8; ctx.stroke();
        // scene
        const pad = 9;
        const sx = px + pad, sy = py + pad, sw = pw - pad * 2, sh = ph - pad * 2;
        ctx.save();
        ctx.beginPath(); window.roundRectPath(ctx, sx, sy, sw, sh, 3); ctx.clip();
        ctx.translate(sx, sy);
        Bridge.scene(ctx, P.scene, sw, sh, t + i * 0.7);
        // halftone print dots on shadows (subtle)
        Bridge.halftone(ctx, sw, sh, '#000000', 9, 0.07);
        // faint vignette
        const vg = ctx.createRadialGradient(sw / 2, sh / 2, sh * 0.35, sw / 2, sh / 2, sh * 0.95);
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.22)');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, sw, sh);
        ctx.restore();
        // speech bubble
        if (P.bubble) {
          const b = P.bubble;
          const bh = Math.min(84, Math.max(54, sh * 0.19));
          const bw = Math.min(sw * 0.74, Math.max(120, 34 + b.text.length * (bh * 0.42) * 0.72));
          const bcx = Math.min(sx + sw - bw / 2 - 12, Math.max(sx + bw / 2 + 12, sx + sw * b.x));
          const bcy = Math.min(sy + sh - bh / 2 - 12, sy + sh * (b.y + 0.06));
          Bridge.speech(ctx, b.text, bcx, bcy, bw, bh, 'down');
        }
        // sfx burst
        if (P.sfx) {
          const size = Math.min(68, Math.max(40, sw * 0.09));
          Bridge.sfx(ctx, P.sfx, sx + sw * 0.72, sy + sh * 0.68, size, -0.12, '#ffdd22');
        }
        ctx.restore();
      }
      // bottom bar: page dots + hint (minimal text)
      ctx.save();
      ctx.fillStyle = '#141414';
      for (let i = 0; i < data.pages.length; i++) {
        ctx.beginPath(); ctx.arc(W / 2 + (i - (data.pages.length - 1) / 2) * 26, H - 24, 9, 0, 6.2832);
        ctx.fillStyle = i === page ? '#e02b20' : '#141414'; ctx.fill();
        ctx.strokeStyle = '#141414'; ctx.lineWidth = 3; ctx.stroke();
      }
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = '900 20px "Arial Black", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#141414';
      ctx.fillText(page >= data.pages.length - 1 ? 'CLICK / SPACE ▶▶' : 'CLICK / SPACE ▶', W - 44, H - 24);
      ctx.textAlign = 'left';
      ctx.fillText('PAGE ' + (page + 1) + '/' + data.pages.length, 44, H - 24);
      ctx.restore();
    }
  };
  window.BridgeComics = Bridge;
})();
