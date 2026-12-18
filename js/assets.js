/* Sprite bank: loads PC textures and provides cropped sprites + composites.
   Supports three datasets:
     - Angry Birds Space 1.4.1     (GAME_DATA,     assets/images)
     - Angry Birds Classic 4.0.0   (CLASSIC_DATA,  assets/classic/images)
     - Angry Birds Seasons 2.1.0   (SEASONS_DATA,  assets/seasons/images, falls back to Classic art) */
(function () {
  'use strict';
  const ROOTS = {
    space: 'assets/images/', classic: 'assets/classic/images/', seasons: 'assets/seasons/images/',
    rio: 'assets/rio/images/', sw: 'assets/sw/images/', sw2: 'assets/sw2/images/'
  };
  const MODES = ['space', 'classic', 'seasons', 'rio', 'sw', 'sw2'];
  const DATA_GLOBALS = { space: 'GAME_DATA', classic: 'CLASSIC_DATA', seasons: 'SEASONS_DATA', rio: 'RIO_DATA', sw: 'SW_DATA', sw2: 'SW2_DATA' };

  const Bank = {
    mode: 'space',
    images: {},
    loaded: true,
    loadedModes: { space: false, classic: false, seasons: false, rio: false, sw: false, sw2: false },
    spriteCache: new Map(), compCache: new Map(), missing: new Set(),
    globalSprites: {},
    /* Runtime-generated sprites (e.g. hybrid birds) available in every dataset mode. */
    registerSprite(name, spr) {
      if (!name) return;
      if (spr) this.globalSprites[name] = spr; else delete this.globalSprites[name];
      for (const m of MODES) {
        const ds = this._ds[m];
        if (ds) { ds.spriteCache.delete(name); }
      }
    },
    _ds: {},

    _dsFor(mode) {
      if (!this._ds[mode]) {
        this._ds[mode] = {
          images: {}, spriteCache: new Map(), compCache: new Map(), missing: new Set()
        };
      }
      return this._ds[mode];
    },
    _dataFor(mode) {
      const g = DATA_GLOBALS[mode] || DATA_GLOBALS.space;
      return window[g] || {};
    },
    _data() { return this._dataFor(this.mode); },
    _modeOf(D) {
      if (!D) return this.mode;
      for (const m of MODES) { if (D === window[DATA_GLOBALS[m]]) return m; }
      return this.mode;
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
      this.mode = MODES.indexOf(mode) >= 0 ? mode : 'space';
      this._sync();
      return this.mode;
    },

    _loadTextures(textures, root, ds, onProgress) {
      const list = Array.from(new Set(textures));
      let done = 0;
      return new Promise((resolve) => {
        if (!list.length) { resolve(); return; }
        list.forEach((tex) => {
          let tries = 0;
          const finish = () => {
            done++;
            if (onProgress) onProgress(done / list.length);
            if (done === list.length) resolve();
          };
          const loadOne = () => {
            const img = new Image();
            img.onload = () => { ds.images[tex] = img; finish(); };
            img.onerror = () => {
              // transient connection refusals (e.g. single-threaded dev servers under burst load): retry a few times
              if (++tries <= 3) setTimeout(loadOne, 220 * tries);
              else finish();
            };
            img.src = root + tex;
          };
          loadOne();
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

    /* Preload Seasons 2.1.0 textures (missing ones fall back to Classic images). */
    loadSeasons(onProgress) {
      const C = window.SEASONS_DATA || {};
      const ds = this._dsFor('seasons');
      const texs = new Set();
      for (const k in (C.sprites || {})) texs.add(C.sprites[k][0]);
      // theme / static-block textures referenced only through the textures map:
      // load only those that physically exist under assets/seasons/images (others use Classic fallback)
      const fileSet = C.imageFiles || null;
      if (Array.isArray(fileSet)) for (const f of fileSet) texs.add(f);
      for (const k in (C.textures || {})) {
        const f = C.textures[k];
        if (!fileSet || fileSet.indexOf(f) >= 0) texs.add(f);
      }
      return this._loadTextures(Array.from(texs), ROOTS.seasons, ds, onProgress).then(() => {
        this.loadedModes.seasons = true;
        if (this.mode === 'seasons') this._sync();
      });
    },

    /* Preload textures/images for Rio / Star Wars / Star Wars II datasets. */
    loadMode(mode, onProgress) {
      if (MODES.indexOf(mode) < 0) return Promise.resolve();
      const D = this._dataFor(mode);
      const ds = this._dsFor(mode);
      const texs = new Set();
      for (const k in (D.sprites || {})) texs.add(D.sprites[k][0]);
      if (Array.isArray(D.imageFiles)) for (const f of D.imageFiles) texs.add(f);
      for (const k in (D.textures || {})) texs.add(D.textures[k]);
      return this._loadTextures(Array.from(texs), ROOTS[mode], ds, onProgress).then(() => {
        this.loadedModes[mode] = true;
        if (this.mode === mode) this._sync();
      });
    },

    /* Image lookup in the dataset that OWNS the sprite definition (never mix same-named sheets across games). */
    _imgFor(D, tex) {
      if (!tex) return null;
      const mode = this._modeOf(D);
      return this._dsFor(mode).images[tex] || null;
    },

    _fallbackOrder() {
      if (this.mode === 'space') return ['space'];
      if (this.mode === 'classic') return ['classic', 'seasons'];
      if (this.mode === 'seasons') return ['seasons', 'classic'];
      return [this.mode, 'seasons', 'classic']; // rio / sw / sw2: share the official KA3D UI sprites
    },

    _resolve(name) {
      if (!name) return null;
      for (const m of this._fallbackOrder()) {
        const D = this._dataFor(m);
        if (D.sprites && D.sprites[name]) return { D: D, kind: 's' };
        if (D.comps && D.comps[name]) return { D: D, kind: 'c' };
      }
      return null;
    },

    has(name) { return !!this.globalSprites[name] || !!this._resolve(name); },

    /* Tileable / theme texture lookup by official texture name (dataset-aware, no cross-game mixing). */
    texture(name) {
      if (!name) return null;
      if (Array.isArray(name)) name = name[0];
      const D = this._data();
      const tmap = D.textures || {};
      const newMode = (this.mode === 'rio' || this.mode === 'sw' || this.mode === 'sw2');
      if (newMode) {
        if (tmap[name]) return this._dsFor(this.mode).images[tmap[name]] || null;
        const f = tmap[name + '.png'] || (/\.(png|jpg)$/i.test(name) ? name : (name + '.png'));
        const own = this._dsFor(this.mode).images;
        return own[tmap[name]] || own[f] || null;
      }
      if (this.mode === 'space') {
        const file = tmap[name] || (/\.(png|jpg)$/i.test(name) ? name : (name + '.png'));
        return this._dsFor('space').images[file] || null;
      }
      if (this.mode === 'classic') {
        if (!tmap[name]) return null; // legacy names like INGAME_SKIES_1 belong to an older atlas layout
        return this._dsFor('classic').images[tmap[name]] || null;
      }
      // seasons: seasonal themes carry real texture files under assets/seasons/images;
      // legacy Classic themes (golden eggs) must use Classic images, never Seasons' same-named textures.
      const own = this._dsFor('seasons').images;
      const C = window.CLASSIC_DATA || {};
      const cmap = C.textures || {};
      if (tmap[name] && own[tmap[name]]) return own[tmap[name]];
      if (cmap[name]) return this._dsFor('classic').images[cmap[name]] || null;
      if (/^INGAME_(SKIES|PARALLAX|GROUNDS|PARALLAX_CRANES)/.test(name)) return null;
      // ground tile fallback for legacy golden-egg themes (map missing indices onto shipped ground tiles)
      if (/^INGAME_THEME_GROUND_\d+$/.test(name)) {
        const idx = parseInt(name.replace('INGAME_THEME_GROUND_', ''), 10) || 1;
        const cands = Object.keys(own).filter(f => /^INGAME_THEME_GROUND_\d+\.png$/.test(f)).sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));
        if (cands.length) return own[cands[(idx - 1) % cands.length]];
      }
      const f = tmap[name] || (/\.(png|jpg)$/i.test(name) ? name : (name + '.png'));
      return own[f] || null;
    },

    _cut(name, D) {
      D = D || this._data();
      const e = D.sprites[name];
      const img = this._imgFor(D, e[0]);
      if (!img) { this.missing.add(name); return null; }
      const w = Math.max(1, e[3] | 0), h = Math.max(1, e[4] | 0);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, e[1], e[2], w, h, 0, 0, w, h);
      let ax = e[5], ay = e[6];
      if (this._modeOf(D) === 'space') {
        // some PC atlas entries store 65535 (-1 sentinel) for the pivot -> use center
        if (ax > 65530 || ax > w + 50 || ax < -50) ax = w / 2;
        if (ay > 65530 || ay > h + 50 || ay < -50) ay = h / 2;
      } else {
        // KA3D sprites use raw signed pivots (negative pivots anchor overlays/composites);
        // only the 16-bit -1 sentinel falls back to center.
        if (ax > 65530) ax = w / 2;
        if (ay > 65530) ay = h / 2;
      }
      return { canvas: c, ax: ax, ay: ay, w: w, h: h };
    },

    _compose(name, D) {
      D = D || this._data();
      const parts = D.comps[name];
      let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      const pieces = [];
      for (const p of parts) {
        const pn = p[0], dx = p[1], dy = p[2];
        const sx = (p.length > 3) ? p[3] : 1, sy = (p.length > 4) ? p[4] : 1;
        // resolve parts inside the comp's own dataset first so cross-dataset fallback never mixes art
        const r = (D.sprites && D.sprites[pn]) ? this._cut(pn, D) : this.getSprite(pn);
        if (!r) continue;
        // pivot (r.ax, r.ay) lands at (dx, dy); optional per-part scale/mirror around the pivot
        const x0 = dx - r.ax * sx, x1 = dx + (r.w - r.ax) * sx;
        const y0 = dy - r.ay * sy, y1 = dy + (r.h - r.ay) * sy;
        pieces.push([r, dx, dy, sx, sy]);
        minx = Math.min(minx, Math.min(x0, x1)); maxx = Math.max(maxx, Math.max(x0, x1));
        miny = Math.min(miny, Math.min(y0, y1)); maxy = Math.max(maxy, Math.max(y0, y1));
      }
      if (!pieces.length) { this.missing.add(name); return null; }
      const w = Math.max(1, Math.round(maxx - minx));
      const h = Math.max(1, Math.round(maxy - miny));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      for (const [r, dx, dy, sx, sy] of pieces) {
        ctx.save();
        ctx.translate(dx - minx, dy - miny);
        if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
        ctx.drawImage(r.canvas, -r.ax, -r.ay);
        ctx.restore();
      }
      return { canvas: c, ax: -minx, ay: -miny, w: w, h: h };
    },

    getSprite(name) {
      if (!name) return null;
      if (this.globalSprites[name]) return this.globalSprites[name];
      if (this.spriteCache.has(name)) return this.spriteCache.get(name);
      const res = this._resolve(name);
      let out = null;
      if (!res) {
        this.missing.add(name);
      } else if (res.kind === 's') {
        out = this._cut(name, res.D);
      } else {
        if (this.compCache.has(name)) return this.compCache.get(name);
        out = this._compose(name, res.D);
        this.compCache.set(name, out);
      }
      this.spriteCache.set(name, out);
      return out;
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
