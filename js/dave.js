/* DaveArt — official Plants vs. Zombies Crazy Dave reanim renderer.
   Data: assets/dave_data.js (window.DAVE_REANIM: 24fps keyframe tracks + 48 part PNGs in assets/dave/).
   Usage: DaveArt.load(); DaveArt.draw(ctx, cx, footY, scale, 'idle'|'crazy'|'smalltalk'|'mediumtalk'|'blahblah'|'blink'|..., time, opts) */
(function () {
  'use strict';
  const DaveArt = {
    ready: false,
    loading: null,
    imgs: [],
    load() {
      if (this.loading) return this.loading;
      const R = window.DAVE_REANIM;
      if (!R || !R.img) { this.loading = Promise.resolve(); return this.loading; }
      this.imgs = new Array(R.img.length);
      this.loading = new Promise((resolve) => {
        let left = R.img.length;
        if (!left) { this.ready = true; resolve(); return; }
        const done = () => { if (--left <= 0) { this.ready = true; resolve(); } };
        R.img.forEach((src, i) => {
          const im = new Image();
          im.onload = () => { this.imgs[i] = { w: im.naturalWidth, h: im.naturalHeight, img: im }; done(); };
          im.onerror = () => { this.imgs[i] = null; done(); };
          im.src = src;
        });
      });
      return this.loading;
    },
    animRange(name) {
      const R = window.DAVE_REANIM;
      if (!R) return [64, 85];
      const a = (R.anims || {})[name] || R.anims.idle || [0, 1];
      return a;
    },
    /* Draw the reanimated Crazy Dave. (cx, footY) is where his shoes touch the ground.
       Official PopCap reanim transform: track x/y is the sprite's top-left corner and the
       matrix (sx, sy, kx, ky) is applied at that corner; every part image is drawn at (0,0).
       (Drawing images centred at x/y displaces the head/beard/eyes and both hands.)
       Default anchor = centre of the shoe soles in the reanim's own coordinate space. */
    draw(ctx, cx, footY, scale, animName, time, opts) {
      const R = window.DAVE_REANIM;
      if (!R || !this.imgs || !this.imgs.length) return false;
      opts = opts || {};
      const a = this.animRange(animName);
      const len = Math.max(1, a[1] - a[0]);
      let tf = (time || 0) * (opts.speed || 1) * (R.fps || 24);
      if (opts.frame !== undefined) tf = opts.frame;
      const f = Math.floor(((tf % len) + len) % len);
      const fi = a[0] + f;
      const ax = opts.anchorX !== undefined ? opts.anchorX : 118;
      const ay = opts.anchorY !== undefined ? opts.anchorY : 956;
      ctx.save();
      ctx.translate(cx, footY);
      if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
      if (opts.flip) ctx.scale(-1, 1);
      ctx.scale(scale, scale);
      ctx.translate(-ax, -ay);
      const parts = R.parts || [];
      for (let p = 0; p < parts.length; p++) {
        const pt = parts[p];
        const imIdx = pt[7][fi];
        if (imIdx < 0) continue;
        const im = this.imgs[imIdx];
        if (!im || !im.img) continue;
        const x = pt[1][fi], y = pt[2][fi], sx = pt[3][fi], sy = pt[4][fi];
        const kx = pt[5][fi] * Math.PI / 180, ky = pt[6][fi] * Math.PI / 180;
        const m00 = sx * Math.cos(kx), m01 = -sy * Math.sin(ky);
        const m10 = sx * Math.sin(kx), m11 = sy * Math.cos(ky);
        ctx.save();
        ctx.transform(m00, m10, m01, m11, x, y);
        ctx.drawImage(im.img, 0, 0, im.w, im.h);
        ctx.restore();
      }
      ctx.restore();
      return true;
    },
    /* Foot shadow helper. */
    shadow(ctx, cx, footY, scale, alpha) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,' + (alpha === undefined ? 0.25 : alpha) + ')';
      ctx.beginPath();
      ctx.ellipse(cx, footY + 2 * scale, 150 * scale, 26 * scale, 0, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    }
  };
  window.DaveArt = DaveArt;
})();
