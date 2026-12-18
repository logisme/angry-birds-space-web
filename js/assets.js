/* Sprite bank: loads PC textures and provides cropped sprites + composites. */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const IMG_ROOT = 'assets/images/';

  const Bank = {
    images: {}, loaded: false,
    spriteCache: new Map(), compCache: new Map(), missing: new Set(),

    load(onProgress) {
      const texs = new Set();
      for (const k in D.sprites) texs.add(D.sprites[k][0]);
      const list = Array.from(texs);
      let done = 0;
      return new Promise((resolve) => {
        if (!list.length) { this.loaded = true; resolve(); return; }
        list.forEach((tex) => {
          const img = new Image();
          img.onload = () => {
            this.images[tex] = img;
            done++;
            if (onProgress) onProgress(done / list.length);
            if (done === list.length) { this.loaded = true; resolve(); }
          };
          img.onerror = () => {
            done++;
            if (onProgress) onProgress(done / list.length);
            if (done === list.length) { this.loaded = true; resolve(); }
          };
          img.src = IMG_ROOT + tex;
        });
      });
    },

    has(name) { return !!(D.sprites[name] || D.comps[name]); },

    _cut(name) {
      const e = D.sprites[name];
      const img = this.images[e[0]];
      if (!img) { this.missing.add(name); return null; }
      const w = Math.max(1, e[3] | 0), h = Math.max(1, e[4] | 0);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, e[1], e[2], w, h, 0, 0, w, h);
      let ax = e[5], ay = e[6];
      // some PC atlas entries store 65535 (-1 sentinel) for the pivot -> use center
      if (ax > 65530 || ax > w + 50 || ax < -50) ax = w / 2;
      if (ay > 65530 || ay > h + 50 || ay < -50) ay = h / 2;
      return { canvas: c, ax: ax, ay: ay, w: w, h: h };
    },

    _compose(name) {
      const parts = D.comps[name];
      let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      const pieces = [];
      for (const p of parts) {
        const pn = p[0], dx = p[1], dy = p[2];
        const r = this.getSprite(pn);
        if (!r) continue;
        const px = dx - r.ax, py = dy - r.ay;
        pieces.push([r, px, py]);
        minx = Math.min(minx, px); miny = Math.min(miny, py);
        maxx = Math.max(maxx, px + r.w); maxy = Math.max(maxy, py + r.h);
      }
      if (!pieces.length) { this.missing.add(name); return null; }
      const w = Math.max(1, Math.round(maxx - minx));
      const h = Math.max(1, Math.round(maxy - miny));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      for (const [r, px, py] of pieces) {
        ctx.drawImage(r.canvas, Math.round(px - minx), Math.round(py - miny));
      }
      return { canvas: c, ax: -minx, ay: -miny, w: w, h: h };
    },

    getSprite(name) {
      if (!name) return null;
      if (this.spriteCache.has(name)) return this.spriteCache.get(name);
      let res = null;
      if (D.sprites[name]) res = this._cut(name);
      else if (D.comps[name]) {
        if (this.compCache.has(name)) return this.compCache.get(name);
        res = this._compose(name);
        this.compCache.set(name, res);
      } else {
        this.missing.add(name);
      }
      this.spriteCache.set(name, res);
      return res;
    },

    /* Draw a sprite so its anchor lands at (sx, sy); angle in radians (canvas clockwise). */
    draw(ctx, name, sx, sy, angle, scale, alpha) {
      const r = this.getSprite(name);
      if (!r) return false;
      scale = (scale === undefined) ? 1 : scale;
      const hasAlpha = (alpha !== undefined && alpha !== 1);
      const prevAlpha = hasAlpha ? ctx.globalAlpha : 1;
      if (hasAlpha) ctx.globalAlpha = alpha;
      if (!angle) {
        // fast path: axis-aligned drawImage without save/restore
        ctx.drawImage(r.canvas, sx - r.ax * scale, sy - r.ay * scale, r.w * scale, r.h * scale);
      } else {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(angle);
        if (scale !== 1) ctx.scale(scale, scale);
        ctx.drawImage(r.canvas, -r.ax, -r.ay);
        ctx.restore();
      }
      if (hasAlpha) ctx.globalAlpha = prevAlpha;
      return true;
    }
  };

  window.SpriteBank = Bank;
})();
