/* Classic cutscene player (official cutscenes.lua actions) and
   hand-drawn bridge comics that connect Classic 4.0.0 with Space in Classic art style. */
(function () {
  'use strict';
  const CD = window.CLASSIC_DATA;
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
     Hand-drawn bridge episodes (Classic flat-cartoon vector art + official Classic sprites)
     that connect the Classic and Space level flows. */
  const BRIDGE = {
    bridge_intro_space: {
      title: '联动篇章 · 偷蛋贼的火箭', subtitle: '经典版  →  太空版',
      panels: [
        {
          caption: '猪猪岛终于恢复了平静……小鸟们在弹弓旁打起了盹，却没发现猪王正偷偷摸摸地靠近鸟巢。',
          scene: 'islandHeist'
        },
        {
          caption: '一夜之间，猪王用废铁造出了一枚超级火箭，把所有的鸟蛋都装进了货舱——目标：外太空！',
          scene: 'rocketLaunch'
        },
        {
          caption: '「别跑——！」红鸟带着伙伴们纵身追进虫洞。一阵天旋地转之后，它们来到了完全陌生的宇宙！',
          scene: 'wormhole', outro: '下一站：Angry Birds Space · 太空版'
        }
      ]
    },
    bridge_return: {
      title: '联动篇章 · 虫洞归途', subtitle: '太空版  →  经典版',
      panels: [
        {
          caption: '在星系的尽头，猪王启动了最后的虫洞装置，准备带着鸟蛋溜之大吉。',
          scene: 'spaceDevice'
        },
        {
          caption: '小鸟们穿过虫洞，扑通扑通跌回了猪猪岛的海滩——可猪王又卷走了剩下的鸟蛋！',
          scene: 'beachCrash'
        },
        {
          caption: '红鸟拍拍身上的沙子，眼神坚定：「不管逃到哪个次元，我们都会把蛋夺回来！」',
          scene: 'islandContinue', outro: '继续经典版：第 4 章 · 蛋互程'
        }
      ]
    },
    bridge_finale: {
      title: '联动篇章 · 尾声', subtitle: '两部曲 · 大结局',
      panels: [
        {
          caption: '从猪猪岛到宇宙尽头，小鸟们又一次守住了鸟蛋。篝火旁，大家欢庆着来之不易的胜利。',
          scene: 'celebrate'
        },
        {
          caption: '可是……远处的草丛里，又传来了熟悉的猪叫声。冒险，永远不会结束！',
          scene: 'toBeContinued', outro: '感谢游玩！更多关卡与金蛋挑战等待着你'
        }
      ]
    }
  };
  window.BRIDGE_COMICS = BRIDGE;

  const Bridge = {
    _helpers: null,
    // vector helpers in panel-local coordinates
    cloud(ctx, x, y, s, alpha) {
      ctx.save();
      ctx.globalAlpha *= (alpha === undefined ? 0.92 : alpha);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 26 * s, 0, 6.2832);
      ctx.arc(x + 30 * s, y - 10 * s, 32 * s, 0, 6.2832);
      ctx.arc(x + 66 * s, y, 25 * s, 0, 6.2832);
      ctx.arc(x + 32 * s, y + 12 * s, 28 * s, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    },
    egg(ctx, x, y, s, rot, rotV) {
      const r = Bank.getSprite('DROPPABLE_EGG');
      if (r) { drawCentered(ctx, 'DROPPABLE_EGG', x, y, s, rot || 0); return; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
      ctx.fillStyle = '#fff8e6'; ctx.strokeStyle = '#7a5a2a'; ctx.lineWidth = 2.5 * s;
      ctx.beginPath(); ctx.ellipse(0, 0, 16 * s, 21 * s, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.restore();
    },
    rocket(ctx, x, y, s, t) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      // flame (animated)
      const fl = 1 + 0.22 * Math.sin(t * 22) + 0.1 * Math.sin(t * 37);
      const fg = ctx.createLinearGradient(0, 90, 0, 90 + 150 * fl);
      fg.addColorStop(0, '#fff6b0'); fg.addColorStop(0.4, '#ffb02e'); fg.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-34, 88); ctx.quadraticCurveTo(-48, 150, 0, 90 + 158 * fl);
      ctx.quadraticCurveTo(48, 150, 34, 88); ctx.closePath(); ctx.fill();
      // fins
      ctx.fillStyle = '#c63b2c'; ctx.strokeStyle = '#5a1a12'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-60, 40); ctx.lineTo(-104, 104); ctx.lineTo(-56, 92); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, 40); ctx.lineTo(104, 104); ctx.lineTo(56, 92); ctx.closePath(); ctx.fill(); ctx.stroke();
      // body
      const bg = ctx.createLinearGradient(-60, 0, 60, 0);
      bg.addColorStop(0, '#c9ced6'); bg.addColorStop(0.3, '#ffffff'); bg.addColorStop(0.75, '#e6e9ee'); bg.addColorStop(1, '#9aa2ad');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(0, -150);
      ctx.bezierCurveTo(58, -110, 66, -20, 60, 92);
      ctx.lineTo(-60, 92);
      ctx.bezierCurveTo(-66, -20, -58, -110, 0, -150);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // red nose + band
      ctx.fillStyle = '#d93b2b';
      ctx.beginPath(); ctx.moveTo(0, -150); ctx.bezierCurveTo(24, -128, 34, -104, 36, -84); ctx.lineTo(-36, -84); ctx.bezierCurveTo(-34, -104, -24, -128, 0, -150); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d93b2b'; ctx.fillRect(-60, 54, 120, 22); ctx.strokeRect(-60, 54, 120, 22);
      // porthole with pig face
      ctx.fillStyle = '#3a6ea5'; ctx.beginPath(); ctx.arc(0, -26, 38, 0, 6.2832); ctx.fill(); ctx.stroke();
      drawCentered(ctx, 'PIGLETTE_MEDIUM_01', 0, -24, 0.62, 0);
      // bolts
      ctx.fillStyle = '#6c7580';
      for (const yy of [-70, 0, 40]) { ctx.beginPath(); ctx.arc(-46, yy, 5, 0, 6.2832); ctx.fill(); ctx.beginPath(); ctx.arc(46, yy, 5, 0, 6.2832); ctx.fill(); }
      ctx.restore();
    },
    wormhole(ctx, x, y, r, t) {
      ctx.save();
      ctx.translate(x, y);
      for (let i = 7; i >= 0; i--) {
        const k = i / 7;
        const rr = r * (0.25 + 0.75 * k) * (1 + 0.03 * Math.sin(t * 3 + i));
        const g = ctx.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.35, 'rgba(140,200,255,0.75)');
        g.addColorStop(0.7, 'rgba(120,90,230,0.55)');
        g.addColorStop(1, 'rgba(30,20,90,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.2832); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(200,235,255,0.6)'; ctx.lineWidth = 5;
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
        const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 2.4, ph = rnd() * 6.28;
        ctx.globalAlpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (1.5 + rnd() * 2.5) + ph));
        ctx.fillStyle = i % 5 === 0 ? '#ffe9a8' : '#ffffff';
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    hills(ctx, w, h, gy, colors, t, shift) {
      // Classic rolling hills silhouettes (flat cartoon layers)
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
      }
    },
    sky(ctx, w, h, top, bottom) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, top); g.addColorStop(1, bottom);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    },
    /* Draw a single scene inside (0,0,w,h) panel-local rect. */
    scene(ctx, scene, w, h, t) {
      const gy = h * 0.80;
      if (scene === 'islandHeist') {
        Bridge.sky(ctx, w, h, '#6ec6f0', '#cdeffa');
        // sun
        ctx.fillStyle = '#fff2a8'; ctx.beginPath(); ctx.arc(w * 0.82, h * 0.2, 46, 0, 6.2832); ctx.fill();
        Bridge.cloud(ctx, w * 0.12 + Math.sin(t * 0.3) * 16, h * 0.2, 1.0);
        Bridge.cloud(ctx, w * 0.56 + Math.sin(t * 0.25 + 2) * 20, h * 0.13, 0.8);
        Bridge.hills(ctx, w, h, gy, ['#7dc63a', '#5aa32a'], t, 0);
        // ground
        ctx.fillStyle = '#4d9a22'; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = '#63b32e'; ctx.fillRect(0, gy, w, 14);
        // slingshot + sleeping birds left
        const r = Bank.getSprite('SLING_SHOT_01_BACK');
        const rf = Bank.getSprite('SLING_SHOT_01_FRONT');
        const sx = w * 0.2, sy = gy - 46;
        if (r) ctx.drawImage(r.canvas, sx - r.ax * 0.62, sy - r.ay * 0.62 + 30, r.w * 0.62, r.h * 0.62);
        drawCentered(ctx, 'BIRD_RED', sx - 34, gy - 44, 0.72, 0);
        if (rf) ctx.drawImage(rf.canvas, sx - rf.ax * 0.62, sy - rf.ay * 0.62 + 29, rf.w * 0.62, rf.h * 0.62);
        drawCentered(ctx, 'BIRD_YELLOW', sx + 70, gy - 34, 0.7, 0);
        drawCentered(ctx, 'BIRD_BLUE', sx + 120, gy - 22, 1.15, 0);
        // nest with eggs center
        ctx.fillStyle = '#8a5a24';
        ctx.beginPath(); ctx.ellipse(w * 0.52, gy - 12, 92, 34, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#b9803a';
        ctx.beginPath(); ctx.ellipse(w * 0.52, gy - 20, 76, 24, 0, 0, 6.2832); ctx.fill();
        Bridge.egg(ctx, w * 0.47, gy - 40, 1.15, -0.15);
        Bridge.egg(ctx, w * 0.53, gy - 44, 1.15, 0.1);
        Bridge.egg(ctx, w * 0.59, gy - 38, 1.15, 0.3);
        // sneaking pig with a sack of eggs on the right
        drawCentered(ctx, 'PIGLETTE_BIG_01', w * 0.79, gy - 46 + Math.sin(t * 4) * 3, 1.28, Math.sin(t * 4) * 0.05);
        ctx.fillStyle = '#7a5a3a';
        ctx.beginPath(); ctx.ellipse(w * 0.885, gy - 44, 46, 52, 0.15, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = '#4d3620'; ctx.lineWidth = 5; ctx.stroke();
        Bridge.egg(ctx, w * 0.86, gy - 74, 0.95, -0.2);
        Bridge.egg(ctx, w * 0.905, gy - 66, 0.95, 0.15);
        // little sneaky footprints
        ctx.fillStyle = 'rgba(40,70,20,0.35)';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(w * (0.64 + i * 0.035), gy + 20 + (i % 2) * 5, 9, 5, 0.2, 0, 6.2832); ctx.fill(); }
      } else if (scene === 'rocketLaunch') {
        Bridge.sky(ctx, w, h, '#5aa7de', '#d9ecf8');
        Bridge.cloud(ctx, w * 0.18 + Math.sin(t * 0.4) * 12, h * 0.24, 1.0);
        Bridge.cloud(ctx, w * 0.68 + Math.sin(t * 0.3 + 1) * 14, h * 0.16, 1.2);
        Bridge.hills(ctx, w, h, gy + 30, ['#7dc63a', '#5aa32a'], t, 0);
        ctx.fillStyle = '#4d9a22'; ctx.fillRect(0, gy + 30, w, h - gy);
        // launch pad
        ctx.fillStyle = '#8d8f99'; ctx.strokeStyle = '#4a4c55'; ctx.lineWidth = 5;
        ctx.fillRect(w * 0.30, gy + 4, w * 0.4, 22); ctx.strokeRect(w * 0.30, gy + 4, w * 0.4, 22);
        // smoke clouds
        ctx.save();
        for (let i = 0; i < 7; i++) {
          const k = (t * 0.35 + i * 0.16) % 1;
          ctx.globalAlpha = (1 - k) * 0.75;
          ctx.fillStyle = i % 2 ? '#ffffff' : '#e8e2d8';
          ctx.beginPath(); ctx.arc(w * 0.5 + Math.cos(i * 2.1) * (60 + k * 170), gy + 10 - k * 40, 26 + k * 40, 0, 6.2832); ctx.fill();
        }
        ctx.restore();
        // rocket lifted off
        const ry = gy - 120 - Math.min(80, t * 7);
        Bridge.rocket(ctx, w * 0.5, ry, 1.02, t);
        // birds watching from left
        drawCentered(ctx, 'BIRD_RED', w * 0.12, gy - 34, 0.86, -0.12 + Math.sin(t * 3) * 0.03);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.19, gy - 22, 0.8, -0.15);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.24, gy - 14, 1.25, -0.1);
        drawCentered(ctx, 'BIRD_GREY', w * 0.07, gy - 26, 0.78, -0.08);
        // alert marks
        ctx.fillStyle = '#ffcf2e'; ctx.strokeStyle = '#7a4a0a'; ctx.lineWidth = 4;
        for (let i = 0; i < 3; i++) {
          const a = -0.95 + i * 0.32;
          ctx.save(); ctx.translate(w * 0.115 + Math.cos(a) * 58, gy - 90 + Math.sin(a) * 46); ctx.rotate(a + Math.PI / 2);
          ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(8, 6); ctx.lineTo(-8, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      } else if (scene === 'wormhole') {
        Bridge.sky(ctx, w, h, '#0d1138', '#273a86');
        Bridge.stars(ctx, w, h, t, 70, 11);
        // planet corner
        ctx.fillStyle = '#e88b3a'; ctx.beginPath(); ctx.arc(w * 0.1, h * 0.22, 62, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#c96e24'; ctx.beginPath(); ctx.arc(w * 0.1 + 14, h * 0.22 + 10, 16, 0, 6.2832); ctx.fill(); ctx.beginPath(); ctx.arc(w * 0.1 - 20, h * 0.19 - 8, 10, 0, 6.2832); ctx.fill();
        Bridge.wormhole(ctx, w * 0.62, h * 0.52, 190, t);
        // birds being pulled in along a spiral
        const birds = ['BIRD_RED', 'BIRD_YELLOW', 'BIRD_BLUE', 'BIRD_GREY', 'BIRD_GREEN'];
        for (let i = 0; i < birds.length; i++) {
          const k = ((t * 0.28 + i * 0.2) % 1);
          const rad = 400 * (1 - k * 0.78);
          const ang = -0.6 + i * 0.5 - t * 0.9;
          const bx = w * 0.62 + Math.cos(ang) * rad, by = h * 0.52 + Math.sin(ang) * rad * 0.62;
          const sc = (1.02 - k * 0.55) * (birds[i] === 'BIRD_BLUE' ? 1.5 : 1.0);
          drawCentered(ctx, birds[i], bx, by, sc, ang + Math.PI * 0.5);
        }
        // speed streaks
        ctx.strokeStyle = 'rgba(180,220,255,0.4)'; ctx.lineWidth = 3;
        for (let i = 0; i < 8; i++) {
          const a = i * 0.8 + t * 0.6;
          ctx.beginPath(); ctx.moveTo(w * 0.62 + Math.cos(a) * 200, h * 0.52 + Math.sin(a) * 150);
          ctx.lineTo(w * 0.62 + Math.cos(a) * 280, h * 0.52 + Math.sin(a) * 205); ctx.stroke();
        }
      } else if (scene === 'spaceDevice') {
        Bridge.sky(ctx, w, h, '#120b34', '#3a2a7a');
        Bridge.stars(ctx, w, h, t, 80, 23);
        // distant planet
        const pg = ctx.createRadialGradient(w * 0.14, h * 0.26, 8, w * 0.14, h * 0.26, 72);
        pg.addColorStop(0, '#ffd58a'); pg.addColorStop(1, '#c96e24');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(w * 0.14, h * 0.26, 68, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = 'rgba(255,230,170,0.7)'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.ellipse(w * 0.14, h * 0.26, 104, 24, -0.35, 0, 6.2832); ctx.stroke();
        // metal platform
        ctx.fillStyle = '#5c6470'; ctx.strokeStyle = '#2c313a'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(w * 0.30, h * 0.7); ctx.lineTo(w * 0.92, h * 0.7); ctx.lineTo(w * 0.86, h * 0.82); ctx.lineTo(w * 0.36, h * 0.82); ctx.closePath(); ctx.fill(); ctx.stroke();
        // wormhole device rings
        const dx = w * 0.68, dy = h * 0.44;
        ctx.save(); ctx.translate(dx, dy);
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = i === 1 ? '#8b93a3' : '#c3cad6'; ctx.lineWidth = 16;
          ctx.beginPath(); ctx.arc(0, 0, 86 - i * 22, t * (0.8 + i * 0.3), t * (0.8 + i * 0.3) + Math.PI * 1.4); ctx.stroke();
        }
        const gg = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
        gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.5, '#8fd0ff'); gg.addColorStop(1, 'rgba(120,90,230,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 54, 0, 6.2832); ctx.fill();
        ctx.restore();
        // pig king on platform with eggs
        drawCentered(ctx, 'PIGLETTE_BIG_01', w * 0.84, h * 0.58 + Math.sin(t * 3) * 2, 1.25, Math.sin(t * 2) * 0.04);
        Bridge.egg(ctx, w * 0.78, h * 0.64, 1.0, -0.2);
        Bridge.egg(ctx, w * 0.81, h * 0.65, 1.0, 0.15);
        // birds arriving from left
        drawCentered(ctx, 'BIRD_RED', w * 0.24, h * 0.4 + Math.sin(t * 4) * 5, 0.95, -0.25);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.18, h * 0.52 + Math.sin(t * 4 + 1) * 5, 0.86, -0.15);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.29, h * 0.55 + Math.sin(t * 4 + 2) * 5, 1.35, -0.1);
      } else if (scene === 'beachCrash') {
        Bridge.sky(ctx, w, h, '#f7b24c', '#ffe6a8');
        ctx.fillStyle = '#fff0b8'; ctx.beginPath(); ctx.arc(w * 0.85, h * 0.24, 52, 0, 6.2832); ctx.fill();
        // sea
        const sg = ctx.createLinearGradient(0, gy - 90, 0, gy);
        sg.addColorStop(0, '#2fa4d8'); sg.addColorStop(1, '#7fd7ea');
        ctx.fillStyle = sg; ctx.fillRect(0, gy - 90, w, 96);
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          for (let x = 0; x <= w; x += 16) {
            const y = gy - 78 + i * 26 + Math.sin(x * 0.03 + t * 2.2 + i) * 4;
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        // sand
        ctx.fillStyle = '#f2d48a'; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = '#e4c06e'; ctx.beginPath(); ctx.ellipse(w * 0.5, gy + 40, w * 0.6, 26, 0, 0, 6.2832); ctx.fill();
        // dizzy birds lying on the sand
        drawCentered(ctx, 'BIRD_RED', w * 0.3, gy + 40, 0.95, 1.25);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.42, gy + 58, 0.86, 1.45);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.22, gy + 64, 1.35, 1.1);
        drawCentered(ctx, 'BIRD_GREY', w * 0.5, gy + 36, 0.8, 1.6);
        // stars spinning above Red
        for (let i = 0; i < 3; i++) {
          const a = t * 3 + i * 2.1;
          Bridge.star(ctx, w * 0.3 + Math.cos(a) * 34, gy - 18 + Math.sin(a) * 9, 9, '#ffe14a');
        }
        // pig running right with eggs
        drawCentered(ctx, 'PIGLETTE_MEDIUM_01', w * 0.82, gy + 8 + Math.abs(Math.sin(t * 7)) * -8, 1.35, 0.12);
        Bridge.egg(ctx, w * 0.885, gy - 22, 1.0, 0.25);
        Bridge.egg(ctx, w * 0.92, gy - 10, 1.0, 0.5);
        ctx.fillStyle = 'rgba(190,150,80,0.55)';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(w * (0.64 - i * 0.04), gy + 40 + (i % 2) * 6, 10, 6, 0.2, 0, 6.2832); ctx.fill(); }
      } else if (scene === 'islandContinue') {
        Bridge.sky(ctx, w, h, '#6ec6f0', '#cdeffa');
        Bridge.cloud(ctx, w * 0.2 + Math.sin(t * 0.3) * 14, h * 0.2, 1.0);
        Bridge.cloud(ctx, w * 0.72 + Math.sin(t * 0.27 + 2) * 18, h * 0.15, 0.85);
        Bridge.hills(ctx, w, h, gy, ['#7dc63a', '#5aa32a'], t, 0);
        ctx.fillStyle = '#4d9a22'; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = '#63b32e'; ctx.fillRect(0, gy, w, 14);
        // Red flying forward heroically
        const bob = Math.sin(t * 4) * 8;
        drawCentered(ctx, 'BIRD_RED_FLYING', w * 0.44, gy - 150 + bob, 2.0, -0.18);
        drawCentered(ctx, 'BIRD_BLUE', w * 0.3, gy - 100 + bob * 0.7, 1.6, -0.15);
        drawCentered(ctx, 'BIRD_YELLOW', w * 0.56, gy - 96 + bob * 0.8, 1.5, -0.15);
        drawCentered(ctx, 'BIRD_GREY', w * 0.66, gy - 142 + bob * 0.9, 1.25, -0.12);
        drawCentered(ctx, 'BIRD_BIG_BROTHER', w * 0.2, gy - 56 + bob * 0.4, 1.15, -0.1);
        // eggs safe in nest
        ctx.fillStyle = '#8a5a24'; ctx.beginPath(); ctx.ellipse(w * 0.82, gy - 10, 72, 26, 0, 0, 6.2832); ctx.fill();
        Bridge.egg(ctx, w * 0.79, gy - 32, 1.0, -0.15);
        Bridge.egg(ctx, w * 0.84, gy - 34, 1.0, 0.12);
      } else if (scene === 'celebrate') {
        Bridge.sky(ctx, w, h, '#2a2a78', '#6a58c8');
        Bridge.stars(ctx, w, h, t, 60, 41);
        Bridge.hills(ctx, w, h, gy, ['#2f6b3a', '#3f8a46'], t, 0);
        ctx.fillStyle = '#2c5a2c'; ctx.fillRect(0, gy, w, h - gy);
        // campfire
        const fx = w * 0.5, fy = gy + 8;
        const fg = ctx.createRadialGradient(fx, fy - 20, 4, fx, fy - 20, 96);
        fg.addColorStop(0, 'rgba(255,240,170,0.9)'); fg.addColorStop(0.5, 'rgba(255,160,50,0.5)'); fg.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy - 20, 100, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#7a4a22';
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(0.3); ctx.fillRect(-34, -8, 68, 14); ctx.rotate(-0.6); ctx.fillRect(-34, -8, 68, 14); ctx.restore();
        const fl = 1 + 0.18 * Math.sin(t * 14);
        ctx.fillStyle = '#ffd23a'; ctx.beginPath();
        ctx.moveTo(fx - 24, fy - 6); ctx.quadraticCurveTo(fx - 8, fy - 60 * fl, fx, fy - 86 * fl);
        ctx.quadraticCurveTo(fx + 8, fy - 60 * fl, fx + 24, fy - 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff8a1e'; ctx.beginPath();
        ctx.moveTo(fx - 13, fy - 6); ctx.quadraticCurveTo(fx - 4, fy - 40 * fl, fx, fy - 58 * fl);
        ctx.quadraticCurveTo(fx + 4, fy - 40 * fl, fx + 13, fy - 6); ctx.closePath(); ctx.fill();
        // birds around fire
        drawCentered(ctx, 'BIRD_RED', fx - 150, gy - 26, 1.05, 0.1);
        drawCentered(ctx, 'BIRD_YELLOW', fx - 92, gy - 16, 0.95, 0.08);
        drawCentered(ctx, 'BIRD_BLUE', fx - 44, gy - 10, 1.3, 0);
        drawCentered(ctx, 'BIRD_BIG_BROTHER', fx + 138, gy - 40, 1.15, -0.12);
        drawCentered(ctx, 'BIRD_GREY', fx + 84, gy - 18, 0.95, -0.06);
        drawCentered(ctx, 'BIRD_GREEN', fx + 206, gy - 30, 1.0, -0.1);
        drawCentered(ctx, 'BIRD_BOOMERANG', fx - 214, gy - 26, 1.0, 0.1);
        drawCentered(ctx, 'BIRD_PINK', fx + 32, gy - 8, 1.3, -0.05);
        // eggs in a basket
        ctx.fillStyle = '#b9803a'; ctx.strokeStyle = '#6d4420'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(w * 0.14, gy - 8, 48, 16, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
        Bridge.egg(ctx, w * 0.12, gy - 26, 0.95, -0.2);
        Bridge.egg(ctx, w * 0.15, gy - 28, 0.95, 0.15);
        // fireflies
        for (let i = 0; i < 10; i++) {
          const a = t * 0.8 + i * 1.3;
          ctx.fillStyle = 'rgba(255,240,150,' + (0.4 + 0.4 * Math.sin(t * 3 + i)) + ')';
          ctx.beginPath(); ctx.arc(w * (0.12 + (i * 0.083) % 0.8), h * (0.42 + 0.2 * Math.sin(a)), 3.2, 0, 6.2832); ctx.fill();
        }
      } else if (scene === 'toBeContinued') {
        Bridge.sky(ctx, w, h, '#141a45', '#3a3f8a');
        Bridge.stars(ctx, w, h, t, 50, 19);
        Bridge.hills(ctx, w, h, gy, ['#234a2e', '#2f6136'], t, 0);
        ctx.fillStyle = '#1e3f26'; ctx.fillRect(0, gy, w, h - gy);
        // bush silhouette
        ctx.fillStyle = '#173420';
        ctx.beginPath(); ctx.arc(w * 0.70, gy + 6, 78, 0, 6.2832); ctx.arc(w * 0.78, gy + 22, 66, 0, 6.2832); ctx.arc(w * 0.62, gy + 24, 58, 0, 6.2832); ctx.fill();
        // glowing pig eyes in bush
        const glow = 0.65 + 0.35 * Math.sin(t * 4);
        ctx.save();
        ctx.globalAlpha = glow;
        ctx.fillStyle = '#ffe65a';
        ctx.beginPath(); ctx.ellipse(w * 0.68, gy - 14, 11, 8, -0.2, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.ellipse(w * 0.722, gy - 12, 11, 8, 0.2, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#2a1a00';
        ctx.beginPath(); ctx.arc(w * 0.684, gy - 13, 4, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(w * 0.718, gy - 11, 4, 0, 6.2832); ctx.fill();
        ctx.restore();
        const gr = ctx.createRadialGradient(w * 0.70, gy - 12, 6, w * 0.70, gy - 12, 110);
        gr.addColorStop(0, 'rgba(255,230,90,' + (0.25 * glow) + ')'); gr.addColorStop(1, 'rgba(255,230,90,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(w * 0.70, gy - 12, 110, 0, 6.2832); ctx.fill();
        // Red silhouette facing the bush
        drawCentered(ctx, 'BIRD_RED', w * 0.34, gy - 30, 1.15, 0.08);
        // question mark
        ctx.fillStyle = '#ffe65a'; ctx.font = '900 54px "Arial Black", sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('?', w * 0.42, gy - 104 + Math.sin(t * 3) * 5);
        ctx.textAlign = 'left';
      }
    },
    star(ctx, x, y, r, col) {
      ctx.save(); ctx.fillStyle = col || '#ffe14a';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r : r * 0.45;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.restore();
    },
    /* Draw the whole comic screen (parchment page + one big Classic-style panel + caption). */
    draw(ctx, state) {
      const data = BRIDGE[state.id];
      if (!data) return;
      const t = state.t;
      // page background: warm radial vignette like a storybook page
      const bg = ctx.createRadialGradient(W / 2, H * 0.42, 120, W / 2, H * 0.5, W * 0.75);
      bg.addColorStop(0, '#f6e7c3');
      bg.addColorStop(0.65, '#e4c88f');
      bg.addColorStop(1, '#b98e4f');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // header ribbon
      ctx.save();
      ctx.fillStyle = '#7a3d1a';
      ctx.beginPath();
      window.roundRectPath(ctx, 40, 22, W - 80, 66, 16); ctx.fill();
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#ffe9b8';
      ctx.font = '900 32px "Microsoft YaHei", "Arial Black", sans-serif';
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(data.title, 72, 56);
      ctx.textAlign = 'right';
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#ffd47a';
      ctx.fillText(data.subtitle + '   ·   ' + (state.panel + 1) + ' / ' + data.panels.length, W - 72, 57);
      ctx.restore();
      // panel frame
      const pw = W - 190, ph = 436, px = 95, py = 102;
      ctx.save();
      ctx.fillStyle = 'rgba(60,30,10,0.35)';
      ctx.beginPath(); window.roundRectPath(ctx, px + 8, py + 10, pw, ph, 18); ctx.fill();
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath(); window.roundRectPath(ctx, px, py, pw, ph, 18); ctx.fill();
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 8; ctx.stroke();
      ctx.restore();
      // clipped scene
      const pad = 14;
      const sx = px + pad, sy = py + pad, sw = pw - pad * 2, sh = ph - pad * 2;
      const P = data.panels[state.panel] || data.panels[0];
      ctx.save();
      ctx.beginPath(); window.roundRectPath(ctx, sx, sy, sw, sh, 10); ctx.clip();
      ctx.translate(sx, sy);
      Bridge.scene(ctx, P.scene, sw, sh, t);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 5;
      ctx.beginPath(); window.roundRectPath(ctx, sx, sy, sw, sh, 10); ctx.stroke();
      ctx.restore();
      // outro badge inside scene top-right
      if (P.outro) {
        ctx.save();
        ctx.font = '900 20px "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText('▶ ' + P.outro).width + 34;
        const bx = sx + sw - tw - 14, by = sy + 14;
        ctx.fillStyle = 'rgba(50,26,8,0.78)';
        ctx.beginPath(); window.roundRectPath(ctx, bx, by, tw, 40, 12); ctx.fill();
        ctx.strokeStyle = 'rgba(255,225,160,0.65)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('▶ ' + P.outro, bx + 17, by + 21);
        ctx.restore();
      }
      // caption box
      const cx = px, cy = py + ph + 18, cw = pw, chh = 92;
      ctx.save();
      ctx.fillStyle = 'rgba(60,30,10,0.28)';
      ctx.beginPath(); window.roundRectPath(ctx, cx + 6, cy + 8, cw, chh, 16); ctx.fill();
      ctx.fillStyle = '#fff5d6';
      ctx.beginPath(); window.roundRectPath(ctx, cx, cy, cw, chh, 16); ctx.fill();
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = '#3b1e0a';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 25px "Microsoft YaHei", "PingFang SC", sans-serif';
      // wrap caption into 2 lines
      const lines = wrapText(ctx, P.caption, cw - 60);
      const ly = cy + chh / 2 - (lines.length - 1) * 17;
      lines.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, cx + 30, ly + i * 34));
      // continue hint (bottom-right of the page, below the caption box)
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 19px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(80,42,16,0.88)';
      const isLast = state.panel >= data.panels.length - 1;
      ctx.fillText(isLast ? '点击继续 / 空格 ▶' : '点击翻页 / 空格 ▶', W - 50, H - 28);
      ctx.restore();
    }
  };
  function wrapText(ctx, text, maxW) {
    const out = []; let cur = '';
    for (const ch of String(text)) {
      const test = cur + ch;
      if (ctx.measureText(test).width > maxW && cur) { out.push(cur); cur = ch; } else cur = test;
    }
    if (cur) out.push(cur);
    return out;
  }
  window.BridgeComics = Bridge;
})();
