/* Sprite bank: loads PC textures and provides cropped sprites + composites.
   Supports two datasets: Angry Birds Space (GAME_DATA, assets/images) and
   Angry Birds Classic 4.0.0 (CLASSIC_DATA, assets/classic/images). */
(function () {
  'use strict';
  const ROOTS = { space: 'assets/images/', classic: 'assets/classic/images/' };

  const Bank = {
    mode: 'space',
    images: {},
    loaded: true,
    loadedModes: { space: false, classic: false },
    spriteCache: new Map(), compCache: new Map(), missing: new Set(),
    _ds: {},

    _dsFor(mode) {
      if (!this._ds[mode]) {
        this._ds[mode] = {
          images: {}, spriteCache: new Map(), compCache: new Map(), missing: new Set()
        };
      }
      return this._ds[mode];
    },
    _data() {
      return this.mode === 'classic' ? (window.CLASSIC_DATA || {}) : (window.GAME_DATA || {});
    },
    _sync() {
      const ds = this._dsFor(this.mode);
      this.images = ds.images;
      this.spriteCache = ds.spriteCache;
      this.compCache = ds.compCache;
      this.missing = ds.missing;
      this.loaded = !!this.loadedModes[this.mode];
    },
    /* Switch the active dataset (each dataset keeps its own image + sprite caches). */
    setMode(mode) {
      this.mode = (mode === 'classic') ? 'classic' : 'space';
      this._sync();
      return this.mode;
    },

    _loadTextures(textures, root, ds, onProgress) {
      const list = Array.from(new Set(textures));
      let done = 0;
      return new Promise((resolve) => {
        if (!list.length) { resolve(); return; }
        list.forEach((tex) => {
          const img = new Image();
          img.onload = () => {
            ds.images[tex] = img;
            done++;
            if (onProgress) onProgress(done / list.length);
            if (done === list.length) resolve();
          };
          img.onerror = () => {
            done++;
            if (onProgress) onProgress(done / list.length);
            if (done === list.length) resolve();
          };
          img.src = root + tex;
        });
      });
    },

    load(onProgress) {
      const D = window.GAME_DATA || {};
      const ds = this._dsFor('space');
      const texs = [];
      for (const k in (D.sprites || {})) texs.push(D.sprites[k][0]);
      return this._loadTextures(texs, ROOTS.space, ds, onProgress).then(() => {
        this.loadedModes.space = true;
        if (this.mode === 'space') this._sync();
      });
    },

    /* Preload all Classic 4.0.0 textures (sprites + tileable theme textures). */
    loadClassic(onProgress) {
      const C = window.CLASSIC_DATA || {};
      const ds = this._dsFor('classic');
      const texs = [];
      for (const k in (C.sprites || {})) texs.push(C.sprites[k][0]);
      for (const k in (C.textures || {})) texs.push(C.textures[k]);
      return this._loadTextures(texs, ROOTS.classic, ds, onProgress).then(() => {
        this.loadedModes.classic = true;
        if (this.mode === 'classic') this._sync();
      });
    },

    has(name) {
      const D = this._data();
      return !!(name && ((D.sprites && D.sprites[name]) || (D.comps && D.comps[name])));
    },

    /* Tileable / theme texture lookup by official texture name (Classic themes, static blocks). */
    texture(name) {
      const D = this._data();
      if (!name) return null;
      const tmap = D.textures || {};
      const file = tmap[name] || (/\.(png|jpg)$/i.test(name) ? name : (name + '.png'));
      return this.images[file] || null;
    },

    _cut(name) {
      const D = this._data();
      const e = D.sprites[name];
      const img = this.images[e[0]];
      if (!img) { this.missing.add(name); return null; }
      const w = Math.max(1, e[3] | 0), h = Math.max(1, e[4] | 0);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, e[1], e[2], w, h, 0, 0, w, h);
      let ax = e[5], ay = e[6];
      if (this.mode === 'space') {
        // some PC atlas entries store 65535 (-1 sentinel) for the pivot -> use center
        if (ax > 65530 || ax > w + 50 || ax < -50) ax = w / 2;
        if (ay > 65530 || ay > h + 50 || ay < -50) ay = h / 2;
      } else {
        // Classic KA3D sprites use raw signed pivots (negative pivots anchor overlays/composites);
        // only the 16-bit -1 sentinel falls back to center.
        if (ax > 65530) ax = w / 2;
        if (ay > 65530) ay = h / 2;
      }
      return { canvas: c, ax: ax, ay: ay, w: w, h: h };
    },

    _compose(name) {
      const D = this._data();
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
      const D = this._data();
      let res = null;
      if (D.sprites && D.sprites[name]) res = this._cut(name);
      else if (D.comps && D.comps[name]) {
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
