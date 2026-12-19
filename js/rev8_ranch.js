/* REV8 Ranch — bird collection & gender, AI-art hybrid breeding, loadout (3 slots, buy more from Dave's shop),
   and using your team / hybrids in real levels. Unlocks follow the original bird order on first clears. */
(function () {
  'use strict';
  const App = window.App, Bank = window.SpriteBank, Sound = window.Sound;
  const W = 1280, H = 720;
  const RANCH_KEY = 'ab_bird_ranch_v2';
  if (!App) return;

  /* ---------------------------------------------------------------- helpers */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); window.roundRectPath(ctx, x, y, w, h, r); }
  function rf(ctx, x, y, w, h, r, fill, stroke, lw) {
    rr(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let cur = '';
      for (const ch of para) {
        if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch;
      }
      out.push(cur);
    }
    return out;
  }
  function strokeText(ctx, txt, x, y, font, fill, stroke, lw, align) {
    ctx.save();
    ctx.font = font; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (stroke) { ctx.lineWidth = lw || 6; ctx.strokeStyle = stroke; ctx.strokeText(txt, x, y); }
    ctx.fillStyle = fill; ctx.fillText(txt, x, y);
    ctx.restore();
  }
  function fitFont(ctx, txt, maxW, size, weight, family) {
    let s = size;
    const fam = family || '"Arial Black", Impact, "Microsoft YaHei", sans-serif';
    ctx.font = (weight || '900') + ' ' + s + 'px ' + fam;
    while (ctx.measureText(txt).width > maxW && s > 10) { s -= 1; ctx.font = (weight || '900') + ' ' + s + 'px ' + fam; }
    return s;
  }

  /* ---------------------------------------------------------------- hybrid naming table (art is spliced from official sprites below) */
  const HYBRID_ARTS = {
    h_red_yellow: { cn: '红冠黄鸟', en: 'FLARE CHICK', fam: ['red', 'yellow'] },
    h_red_blue: { cn: '蓝羽红鸟', en: 'SKYBLAZE', fam: ['red', 'blue'] },
    h_yellow_blue: { cn: '飞镖蓝鸟', en: 'ZIPDART', fam: ['yellow', 'blue'] },
    h_black_white: { cn: '白腹炸弹鸟', en: 'SNOWBOMB', fam: ['black', 'white'] },
    h_red_black: { cn: '烈焰黑鸟', en: 'CINDERBOMB', fam: ['red', 'black'] },
    h_yellow_white: { cn: '奶油蛋鸟', en: 'CUSTARD', fam: ['yellow', 'white'] },
    h_green_red: { cn: '绿腹红鸟', en: 'BERRYBACK', fam: ['green', 'red'] },
    h_pink_blue: { cn: '粉蓝淑女鸟', en: 'BUBBLEBELLE', fam: ['pink', 'blue'] },
    h_orange_green: { cn: '橙叶鸟', en: 'LEAFPUFF', fam: ['orange', 'green'] },
    h_purple_star: { cn: '星辉紫鸟', en: 'STARLING', fam: ['purple'] }
  };

  /* ---------------------------------------------------------------- official-part hybrid art
     Every hybrid is built from official bird sprites: the mother's sprite is the base body,
     recoloured toward the parents' mix, then the father's eyebrows/eyes, beak and tail are
     transplanted onto the mother's matching features. No AI-generated art is used. */
  const HYB_BIRDS = {
    RedBird:       { mode: 'classic', sprite: 'BIRD_RED',            color: '#e8402a', body: [220, 0, 51],    keep: 80, eyes: [158, 119, 46, 31], beak: [160, 158, 40, 26], tail: [57, 75, 45, 45] },
    YellowBird:    { mode: 'classic', sprite: 'BIRD_YELLOW',         color: '#f4c21a', body: [238, 221, 34],  keep: 55, eyes: [155, 143, 57, 25], beak: [169, 169, 39, 21], tail: [92, 45, 42, 37] },
    SmallBlueBird: { mode: 'classic', sprite: 'BIRD_BLUE',           color: '#4a9df4', body: [102, 170, 203], keep: 90, eyes: [145, 105, 50, 40], beak: [166, 149, 41, 31], tail: [100, 49, 42, 37] },
    BlackBird:     { mode: 'classic', sprite: 'BIRD_GREY',           color: '#3a3a3a', body: [8, 8, 8],       keep: 70, eyes: [165, 101, 47, 31], beak: [179, 139, 37, 27], tail: [120, 47, 35, 42] },
    BasicBird2:    { mode: 'classic', sprite: 'BIRD_GREEN',          color: '#f2ead8', body: [254, 254, 254], keep: 70, eyes: [109, 103, 47, 31], beak: [130, 153, 52, 41], tail: [142, 44, 42, 40] },
    BoomerangBird: { mode: 'classic', sprite: 'BIRD_BOOMERANG',      color: '#3fae4a', body: [46, 158, 76],   keep: 65, eyes: [65, 99, 50, 39],  beak: [153, 136, 75, 41], tail: [47, 45, 42, 41] },
    RedBigBird:    { mode: 'classic', sprite: 'BIRD_BIG_BROTHER',    color: '#b23a2a', body: [187, 34, 68],   keep: 55, eyes: [132, 146, 47, 31], beak: [152, 178, 34, 26], tail: [100, 42, 45, 37] },
    PinkBird:      { mode: 'classic', sprite: 'BIRD_PINK',           color: '#ff8fc0', body: [238, 186, 203], keep: 80, eyes: [110, 116, 42, 34], beak: [122, 148, 30, 26], tail: [180, 67, 45, 42] },
    GlobeBird:     { mode: 'classic', sprite: 'BIRD_PUFFER_1',       color: '#ff9a2a', body: [255, 170, 0],   keep: 55, eyes: [139, 101, 47, 39], beak: [177, 129, 52, 34], tail: [83, 52, 45, 47] },
    LaserBird:     { mode: 'space',   sprite: 'BIRD_SPACE_LAZER_NORMAL', color: '#b8e84a', body: [179, 142, 204], keep: 70, eyes: [138, 126, 70, 31], beak: [189, 167, 34, 27], tail: [107, 42, 47, 37] },
    IceBird:       { mode: 'space',   sprite: 'BIRD_SPACE_ICE_NORMAL',   color: '#8fd8ff', body: [127, 203, 228], keep: 60, eyes: [136, 114, 54, 39], beak: [183, 162, 45, 31], tail: [70, 52, 50, 44] },
    BirdR2D2:      { mode: 'sw',      sprite: 'BIRD_SW_R2D2_NORMAL',     color: '#8fb8e8', body: [252, 252, 252], keep: 70, eyes: [130, 96, 52, 34],  beak: [139, 139, 31, 27], tail: [90, 198, 45, 38] },
    Bird3CPO:      { mode: 'sw',      sprite: 'BIRD_SW_3CPO_NORMAL',     color: '#f0c84a', body: [253, 193, 6],   keep: 55, eyes: [129, 92, 47, 34],  beak: [132, 129, 34, 27], tail: [127, 39, 47, 37] },
    BirdQuiGon:    { mode: 'sw2',     sprite: 'BIRD_SW_QUI_GON_NORMAL',  color: '#d8b06a', body: [120, 82, 48],   keep: 70, eyes: [138, 105, 50, 37], beak: [184, 146, 42, 34], tail: [78, 64, 48, 50] },
    BirdYoda:      { mode: 'sw2',     sprite: 'BIRD_SW_YODA_NORMAL',     color: '#7fd45a', body: [137, 129, 41],  keep: 48, eyes: [132, 101, 62, 31], beak: [139, 129, 36, 24], tail: [74, 116, 62, 44] }
  };
  const _hybNormCache = {};
  /* Normalised 240x240 canvas of a species' official sprite (fit inside 216px, centred). */
  function hybNormSprite(spKey) {
    const spec = HYB_BIRDS[spKey] || HYB_BIRDS.RedBird;
    if (_hybNormCache[spKey]) return _hybNormCache[spKey];
    let spr = null; const prev = Bank.mode;
    try { if (Bank.mode !== spec.mode) Bank.setMode(spec.mode); spr = Bank.getSprite(spec.sprite); } catch (e) {}
    if (Bank.mode !== prev) Bank.setMode(prev);
    const c = document.createElement('canvas'); c.width = 240; c.height = 240; const g = c.getContext('2d');
    if (spr) {
      const k = Math.min(216 / spr.w, 216 / spr.h);
      g.drawImage(spr.canvas, 120 - spr.w * k / 2, 120 - spr.h * k / 2, spr.w * k, spr.h * k);
    } else {
      g.fillStyle = spec.color || '#e8402a'; g.beginPath(); g.arc(120, 122, 88, 0, 6.2832); g.fill();
      g.strokeStyle = '#2a1206'; g.lineWidth = 7; g.stroke();
    }
    _hybNormCache[spKey] = c;
    return c;
  }
  /* Extract an elliptical feature (eyes/brows, beak, or tail/crest) from a species sprite.
     mode 'feature': keep only pixels that clearly differ from the body colour (eyes, pupils, brows, beak);
     mode 'solid':   keep the whole ellipse (tail/crest), recolouring body-coloured pixels toward the hybrid tint. */
  function hybPartCanvas(spKey, ell, mode, tint) {
    const norm = hybNormSprite(spKey);
    const spec = HYB_BIRDS[spKey] || HYB_BIRDS.RedBird;
    const dom = spec.body || [200, 80, 60], keep = spec.keep || 70;
    const cx = ell[0], cy = ell[1], rx = Math.max(2, ell[2]), ry = Math.max(2, ell[3]);
    const bx = Math.round(cx - rx), by = Math.round(cy - ry), w = Math.round(rx * 2), h = Math.round(ry * 2);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(norm, bx, by, w, h, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h); const d = img.data;
    const domLum = Math.max(1, 0.3 * dom[0] + 0.59 * dom[1] + 0.11 * dom[2]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let a = d[i + 3];
        if (a < 6) continue;
        // elliptical mask with soft edge
        const nx = (x + 0.5 - rx) / rx, ny = (y + 0.5 - ry) / ry;
        const rr = nx * nx + ny * ny;
        let ea = rr >= 1 ? 0 : (rr > 0.84 ? (1 - rr) / 0.16 : 1);
        if (ea <= 0) { d[i + 3] = 0; continue; }
        const dr = d[i] - dom[0], dg = d[i + 1] - dom[1], db = d[i + 2] - dom[2];
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (mode === 'feature') {
          // fade body-coloured pixels out so only the real feature (eyes/brows/beak) is transplanted
          const fa = clamp((dist - keep * 0.55) / Math.max(1, keep * 0.45), 0, 1);
          d[i + 3] = Math.round(a * ea * fa);
        } else {
          // tail/crest: keep silhouette, recolour leftover body-coloured pixels toward the hybrid tint
          const lum = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
          if (tint && dist < keep * 1.9 && lum > 58) {
            const l = clamp(lum / domLum, 0.5, 1.55);
            d[i] = Math.round(clamp(tint[0] * l, 0, 255));
            d[i + 1] = Math.round(clamp(tint[1] * l, 0, 255));
            d[i + 2] = Math.round(clamp(tint[2] * l, 0, 255));
          }
          d[i + 3] = Math.round(a * ea);
        }
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  /* Blend the mother's body colour toward the father's (near-grey birds contribute mostly brightness). */
  function hybTintColor(maKey, faKey, mutate) {
    if (mutate) return [140, 86, 235];
    const mc = hexRgb((HYB_BIRDS[maKey] || HYB_BIRDS.RedBird).color || '#e8402a');
    const fc = hexRgb((HYB_BIRDS[faKey] || HYB_BIRDS.YellowBird).color || '#f4c21a');
    const sat = c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
    let wf = 0.46;
    if (sat(fc) < 46) wf = 0.22;            // black / white / robot greys: keep mother's hue, borrow lightness
    if (sat(mc) < 46) wf = 0.72;            // mother is grey/white: let the father's colour dominate
    const out = [0, 1, 2].map(i => Math.round(mc[i] * (1 - wf) + fc[i] * wf));
    if (sat(mc) >= 46 && sat(fc) >= 46) {
      // keep the colour vivid rather than muddy when mixing complementary hues
      const mx = Math.max(out[0], out[1], out[2]), mn = Math.min(out[0], out[1], out[2]);
      if (mx - mn < 95) { const k = 95 / Math.max(1, mx - mn); for (let i = 0; i < 3; i++) out[i] = Math.round(clamp(mx - (mx - out[i]) * k, 0, 255)); }
    }
    return out;
  }
  const FAMILY = {
    RedBird: 'red', RedBigBird: 'red', YellowBird: 'yellow', LaserBird: 'yellow', BirdQuiGon: 'yellow',
    SmallBlueBird: 'blue', BirdR2D2: 'blue', BlackBird: 'black', IceBird: 'black', BasicBird2: 'white', Bird3CPO: 'white',
    BoomerangBird: 'green', BirdYoda: 'green', PinkBird: 'pink', GlobeBird: 'orange'
  };
  const AI_PAIR = {
    'red|yellow': 'h_red_yellow', 'red|blue': 'h_red_blue', 'yellow|blue': 'h_yellow_blue', 'black|white': 'h_black_white',
    'red|black': 'h_red_black', 'yellow|white': 'h_yellow_white', 'green|red': 'h_green_red', 'red|green': 'h_green_red',
    'pink|blue': 'h_pink_blue', 'pink|red': 'h_pink_blue', 'blue|pink': 'h_pink_blue', 'orange|green': 'h_orange_green',
    'green|orange': 'h_orange_green', 'orange|yellow': 'h_orange_green', 'white|black': 'h_black_white'
  };
  function pickAIArt(fa, fb, mutate) {
    if (mutate) return 'h_purple_star';
    const k1 = fa + '|' + fb, k2 = fb + '|' + fa;
    if (AI_PAIR[k1]) return AI_PAIR[k1];
    if (AI_PAIR[k2]) return AI_PAIR[k2];
    // fallback stable pair hash
    const keys = Object.keys(HYBRID_ARTS);
    let h = 0; const s = k1;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return keys[h % (keys.length - 1)];
  }
  function famOfSpecies(spKey) {
    if (FAMILY[spKey]) return FAMILY[spKey];
    const sp = (window.BIRD_SPECIES || []).find(s => s.key === spKey);
    if (sp) { const k = Object.keys(FAMILY).find(x => x === sp.key); if (k) return FAMILY[k]; }
    return 'red';
  }
  function specialCodeFromAbility(txt, fallback) {
    const s = String(txt || '');
    if (/无必杀/.test(s)) return '';
    if (/泡泡/.test(s)) return 'BUBBLES';
    if (/回旋/.test(s)) return 'BOOMERANG';
    if (/下蛋/.test(s)) return 'GRENADE';
    if (/充气/.test(s)) return 'PUFFER';
    if (/分身|三连|三重/.test(s)) return 'CLUSTER_BOMB';
    if (/爆炸|爆震/.test(s)) return 'BOMB';
    if (/冲刺/.test(s)) return 'BOOST';
    if (/战吼|引力|声波/.test(s)) return 'SOUND';
    if (/激光|光剑|爆能|电击/.test(s)) return 'LASER';
    return fallback || '';
  }
  const SPECIAL_LABEL = { BOMB: '爆炸', BOOST: '冲刺', CLUSTER_BOMB: '分身', GRENADE: '蛋雷', BOOMERANG: '回旋', BUBBLES: '泡泡', PUFFER: '充气爆破', GLOBE: '充气爆破', SOUND: '战吼冲击', LASER: '激光穿透', '': '无必杀' };
  const WEAPONS = [['none', '无武器'], ['hammer', '木槌'], ['bomb', '炸弹'], ['laser', '激光枪'], ['boomerang', '回旋镖'], ['shield', '护盾']];
  const SLOT_COST = [0, 0, 0, 120, 260, 460]; // cost to unlock slot index (3 -> 120, 4 -> 260, 5 -> 460)
  const HATCH_FEE = 12;

  /* ---------------------------------------------------------------- species info */
  App.prototype._speciesInfo = function (key) {
    return (window.BIRD_SPECIES || []).find(s => s.key === key) || null;
  };
  App.prototype._speciesDefaultForm = function (key) {
    const sp = this._speciesInfo(key);
    if (!sp) return null;
    const order = window.BIRD_VER_ORDER || [];
    for (const v of order) { const f = sp.forms.find(x => x.v === v); if (f) return f; }
    return sp.forms[0] || null;
  };
  App.prototype._ranchDefData = function (kind, defName) {
    try {
      if (kind === 'space') { const d = (window.GAME_DATA.defs || {})[defName]; return d ? { sprite: d.sprite, specialty: d.specialty || '', radius: d.radius, label: defName } : null; }
      const data = kind === 'rio' ? window.RIO_DATA : kind === 'sw' ? window.SW_DATA : kind === 'sw2' ? window.SW2_DATA : (kind === 'seasons' ? window.SEASONS_DATA : window.CLASSIC_DATA);
      const d = data && data.blocks && data.blocks[defName];
      if (d && d.sprite) return { sprite: d.sprite, specialty: d.specialty || '', radius: d.radius, label: d.definition || defName, orig: d.specialtyOrig || '' };
    } catch (e) {}
    return null;
  };
  App.prototype._speciesFromDef = function (kind, defName) {
    const n = String(defName || '');
    if (kind === 'space') {
      if (/RedBird/.test(n)) return 'RedBird';
      if (/SmallBlueBird/.test(n)) return 'SmallBlueBird';
      if (/RedBigBird/.test(n)) return 'RedBigBird';
      if (/BlackBird/.test(n)) return 'BlackBird';
      if (/LaserBird/.test(n)) return 'LaserBird';
      if (/GlobeBird/.test(n)) return 'GlobeBird';
      if (/IceBird/.test(n)) return 'IceBird';
      return 'RedBird';
    }
    if (kind === 'classic' || kind === 'seasons') {
      const map = { RedBird: 'RedBird', YellowBird: 'YellowBird', SmallBlueBird: 'SmallBlueBird', BlackBird: 'BlackBird', BasicBird2: 'BasicBird2', BoomerangBird: 'BoomerangBird', RedBigBird: 'RedBigBird', PinkBird: 'PinkBird', GlobeBird: 'GlobeBird' };
      return map[n] || 'RedBird';
    }
    if (kind === 'rio') {
      if (/RedBigBird/.test(n)) return 'RedBigBird';
      if (/SmallBlueBird/.test(n)) return 'SmallBlueBird';
      if (/YellowBird|RocketBird/.test(n)) return 'YellowBird';
      if (/BlackBird/.test(n)) return 'BlackBird';
      if (/WhiteBird/.test(n)) return 'BasicBird2';
      if (/BoomerangBird/.test(n)) return 'BoomerangBird';
      if (/PinkBird/.test(n)) return 'PinkBird';
      if (/GlobeBird/.test(n)) return 'GlobeBird';
      if (/RioBirds|BLUE_ALONE/.test(n)) return 'SmallBlueBird';
      return 'RedBird';
    }
    if (kind === 'sw') {
      if (/RedBigBird/.test(n)) return 'RedBigBird';
      if (/SmallBlueBird/.test(n)) return 'SmallBlueBird';
      if (/LaserBird|Lando/.test(n)) return 'LaserBird';
      if (/BlackBird/.test(n)) return 'BlackBird';
      if (/PinkBird/.test(n)) return 'PinkBird';
      if (/R2D2/.test(n)) return 'BirdR2D2';
      if (/3CPO/.test(n)) return 'Bird3CPO';
      return 'RedBird';
    }
    // sw2
    if (/QuiGon/.test(n)) return 'BirdQuiGon';
    if (/Yoda/.test(n)) return 'BirdYoda';
    if (/Padawans/.test(n)) return 'SmallBlueBird';
    if (/Anakin|Luke/.test(n)) return 'RedBird';
    if (/HanSolo|Panaka/.test(n)) return 'YellowBird';
    if (/Padme|Leia/.test(n)) return 'PinkBird';
    if (/Mace|KitFisto|JarJar|Dooku|Zam|Droideka/.test(n)) return 'BoomerangBird';
    if (/R2D2/.test(n)) return 'BirdR2D2';
    if (/3CPO/.test(n)) return 'Bird3CPO';
    if (/Chewbacca|Big/.test(n)) return 'RedBigBird';
    if (/ObiWan|Maul|Vader|Sidious|Grievous|Jango/.test(n)) return 'BlackBird';
    if (/Battledroid|BattleDroid|ShockTrooper|Wicket/.test(n)) return 'SmallBlueBird';
    return 'RedBird';
  };

  /* ---------------------------------------------------------------- ranch state */
  App.prototype._ranchLoad = function () {
    if (this.ranch) { return this.ranch; }
    let data = null;
    try { const s = localStorage.getItem(RANCH_KEY); if (s) data = JSON.parse(s); } catch (e) {}
    const r = Object.assign({
      v: 2, birds: [], loadout: [], slots: 3, coins: 40, useTeam: false, collection: {}, nextId: 1, stats: { unlocked: 0, hatched: 0 }
    }, data || {});
    if (!Array.isArray(r.birds)) r.birds = [];
    if (!Array.isArray(r.loadout)) r.loadout = [];
    r.loadout = r.loadout.slice(0, 6);
    while (r.loadout.length < 6) r.loadout.push(null);
    r.slots = clamp(r.slots || 3, 3, 6);
    this.ranch = r;
    // first-time starter pair so breeding works right away
    if (!r.starterGiven) {
      r.starterGiven = true;
      if (!r.birds.length) {
        const a = this._ranchCreateSpeciesBird('RedBird', 'M', { starter: true });
        const b = this._ranchCreateSpeciesBird('YellowBird', 'F', { starter: true });
        if (a) r.birds.push(a);
        if (b) r.birds.push(b);
        r.loadout[0] = a && a.id; r.loadout[1] = b && b.id;
      }
      this._ranchSave();
    }
    // make sure sprites exist for all owned birds
    for (const b of r.birds) { try { this._ranchEnsureSprite(b); } catch (e) {} }
    return r;
  };
  App.prototype._ranchSave = function () {
    if (!this.ranch) return;
    try {
      const r = this.ranch;
      localStorage.setItem(RANCH_KEY, JSON.stringify({
        v: 2, birds: r.birds, loadout: r.loadout, slots: r.slots, coins: r.coins, useTeam: r.useTeam,
        collection: r.collection, nextId: r.nextId, starterGiven: true, stats: r.stats
      }));
    } catch (e) {}
  };
  App.prototype._ranchNewId = function () {
    const r = this._ranchLoad();
    r.nextId = (r.nextId || 1) + 1;
    return 'b' + (r.nextId.toString(36)) + Math.floor(Math.random() * 46656).toString(36);
  };
  App.prototype._ranchCreateSpeciesBird = function (spKey, gender, extra) {
    const sp = this._speciesInfo(spKey);
    const form = this._speciesDefaultForm(spKey);
    if (!sp || !form) return null;
    const info = this._ranchDefData(form.kind, form.def) || {};
    const fam = famOfSpecies(spKey);
    const stats = form.stats || [3, 3, 3, 3];
    const b = Object.assign({
      id: this._ranchNewId(), sp: spKey, speciesKey: spKey, cn: sp.cn, en: sp.en, gender: gender === 'F' ? 'F' : 'M',
      gen: 0, ai: null, weapon: 'none', fam: fam, kind: form.kind, sprite: info.sprite || form.sprite,
      specialty: info.specialty !== undefined && info.specialty !== '' ? info.specialty : specialCodeFromAbility(form.ability),
      formVer: form.v, desc: form.desc,
      radius: Math.round((0.56 + (stats[0] || 3) * 0.2) * 100) / 100,
      density: Math.round((3.5 + (stats[1] || 3) * 1.5) * 10) / 10,
      trailRgb: hexRgb(sp.color), parents: null, _sig: ''
    }, extra || {});
    b._sig = 's:' + b.kind + ':' + b.sprite + ':' + b.weapon;
    return b;
  };
  function hexRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return [255, 190, 90];
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  App.prototype._ranchGenderCount = function (spKey) {
    const r = this._ranchLoad();
    let m = 0, f = 0;
    for (const b of r.birds) if (b.sp === spKey && !b.ai) { if (b.gender === 'F') f++; else m++; }
    return { m: m, f: f };
  };

  /* ---------------------------------------------------------------- sprites (official-part hybrids / normalized for collected) */
  App.prototype._buildHybridAICanvas = function (hyb) {
    const c = document.createElement('canvas');
    c.width = 240; c.height = 240;
    const g = c.getContext('2d');
    let ma = hyb.ma || hyb.pb || hyb.sp || 'RedBird';
    let fa = hyb.fa || hyb.pa || 'YellowBird';
    if (!HYB_BIRDS[ma]) ma = 'RedBird';
    if (!HYB_BIRDS[fa]) fa = 'YellowBird';
    const mutate = !!hyb.mutate || hyb.ai === 'h_purple_star';
    const mother = hybNormSprite(ma), mb = HYB_BIRDS[ma];
    const father = hybNormSprite(fa), fb = HYB_BIRDS[fa];
    if (mutate) {
      const rg = g.createRadialGradient(120, 120, 30, 120, 120, 114);
      rg.addColorStop(0, 'rgba(178,120,255,0.58)'); rg.addColorStop(0.6, 'rgba(140,90,235,0.34)'); rg.addColorStop(1, 'rgba(120,70,220,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(120, 120, 114, 0, 6.2832); g.fill();
    } else {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.beginPath(); g.ellipse(120, 216, 56, 10, 0, 0, 6.2832); g.fill();
    }
    const diff = fa !== ma;
    const tint = hybTintColor(ma, fa, mutate);
    if (diff) {
      // 1) father's tail / crest placed behind the mother's body, pushed slightly outward
      const tailCan = hybPartCanvas(fa, fb.tail, 'solid', tint);
      const tb = mb.tail;
      const dx = tb[0] - 120, dy = tb[1] - 120, dl = Math.hypot(dx, dy) || 1;
      const sx = dx / dl * 10, sy = dy / dl * 10;
      g.save();
      g.globalAlpha = 0.97;
      g.drawImage(tailCan, tb[0] - tb[2] + sx, tb[1] - tb[3] + sy, tb[2] * 2, tb[3] * 2);
      g.restore();
    }
    if (diff || mutate) {
      // 2) mother's official sprite as the base body, hue-shifted toward the parental mix
      //    (shading and the original ink outlines survive because only hue/saturation are blended)
      const tc = document.createElement('canvas'); tc.width = 240; tc.height = 240; const tg = tc.getContext('2d');
      tg.drawImage(mother, 0, 0);
      tg.globalCompositeOperation = 'source-in';
      tg.fillStyle = 'rgb(' + tint.join(',') + ')';
      tg.fillRect(0, 0, 240, 240);
      g.drawImage(mother, 0, 0);
      g.save();
      g.globalCompositeOperation = 'color'; g.globalAlpha = 0.9;
      g.drawImage(tc, 0, 0);
      g.restore();
    } else {
      g.drawImage(mother, 0, 0);
    }
    if (diff) {
      // 3) father's eyebrows/eyes and beak, fitted onto the mother's matching features
      const eyesCan = hybPartCanvas(fa, fb.eyes, 'feature', null);
      const eb = mb.eyes;
      g.drawImage(eyesCan, eb[0] - eb[2], eb[1] - eb[3], eb[2] * 2, eb[3] * 2);
      const beakCan = hybPartCanvas(fa, fb.beak, 'feature', null);
      const bb = mb.beak;
      g.drawImage(beakCan, bb[0] - bb[2], bb[1] - bb[3], bb[2] * 2, bb[3] * 2);
    }
    if (mutate) {
      g.save();
      g.globalAlpha = 0.6; g.strokeStyle = '#c8a8ff'; g.lineWidth = 4;
      g.beginPath(); g.arc(120, 120, 104, 0, 6.2832); g.stroke();
      g.fillStyle = '#fff2a8';
      for (const sp of [[40, 56, 8], [200, 64, 7], [188, 182, 6], [50, 180, 6]]) {
        g.beginPath();
        for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, rr = j % 2 ? sp[2] * 0.38 : sp[2]; const px = sp[0] + Math.cos(a) * rr, py = sp[1] + Math.sin(a) * rr; g[j ? 'lineTo' : 'moveTo'](px, py); }
        g.closePath(); g.fill();
      }
      g.restore();
    }
    if (hyb.weapon && hyb.weapon !== 'none' && this._drawLabWeapon) {
      try { this._drawLabWeapon(g, hyb.weapon, 192, 152, 0.9); } catch (e) {}
    }
    return c;
  };
  App.prototype._ensureHybridSprite = function (hyb) {
    if (!hyb) return null;
    const name = 'HYBRID_' + (hyb.id || 'x');
    this._hybridSprites = this._hybridSprites || {};
    const sig = [hyb.ai || '', hyb.ma || hyb.pb || hyb.sp || '', hyb.fa || hyb.pa || '', hyb.mutate ? '1' : '0', hyb.weapon || 'none', hyb.weaponSeed || ''].join('|');
    const cached = this._hybridSprites[name];
    if (cached && cached.sig === sig) return name;
    // lazily resolve AI naming key from species keys for previews created with {pa:'RedBird', pb:'YellowBird'}
    if (!hyb.ai) {
      let fa2 = FAMILY[hyb.pa] || 'red', fb2 = FAMILY[hyb.pb] || 'yellow';
      if (!FAMILY[hyb.pa] && hyb.fam) fa2 = hyb.fam;
      hyb.ai = pickAIArt(fa2, fb2, !!hyb.mutate);
    }
    const canvas = this._buildHybridAICanvas(hyb);
    const spr = { canvas: canvas, ax: 120, ay: 120, w: 240, h: 240 };
    Bank.registerSprite(name, spr);
    this._hybridSprites[name] = { sig: sig, spr: spr };
    return name;
  };
  App.prototype._ranchEnsureSprite = function (b) {
    if (!b) return null;
    const wantSig = (b.ai ? 'h:' + [b.ai || '', b.ma || b.pb || '', b.fa || b.pa || '', b.mutate ? '1' : '0'].join(',') : 's:' + (b.kind || '') + ':' + (b.sprite || '')) + ':' + (b.weapon || 'none') + ':' + (b._sigArt || '');
    const name = 'RANCH_' + b.id;
    this._ranchSprCache = this._ranchSprCache || {};
    if (this._ranchSprCache[name] === wantSig) return name;
    let canvas = null;
    if (b.ai) {
      canvas = this._buildHybridAICanvas(b);
    } else {
      canvas = document.createElement('canvas'); canvas.width = 200; canvas.height = 200;
      const g = canvas.getContext('2d');
      const prev = Bank.mode;
      if (b.kind && Bank.mode !== b.kind) Bank.setMode(b.kind);
      let r = null;
      try { r = b.sprite ? Bank.getSprite(b.sprite) : null; } catch (e) {}
      if (Bank.mode !== prev) Bank.setMode(prev);
      if (r) {
        const k = Math.min(184 / r.w, 184 / r.h);
        g.save();
        g.fillStyle = 'rgba(0,0,0,0.14)';
        g.beginPath(); g.ellipse(100, 186, 52, 9, 0, 0, 6.2832); g.fill();
        g.drawImage(r.canvas, 100 - r.w * k / 2, 98 - r.h * k / 2, r.w * k, r.h * k);
        g.restore();
      } else {
        const col = hexRgb((this._speciesInfo(b.sp) || {}).color || '#e8402a');
        g.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
        g.beginPath(); g.arc(100, 100, 58, 0, 6.2832); g.fill();
        g.strokeStyle = '#2a1206'; g.lineWidth = 8; g.stroke();
      }
    }
    const spr = { canvas: canvas, ax: 100, ay: 100, w: 200, h: 200 };
    Bank.registerSprite(name, spr);
    this._ranchSprCache[name] = wantSig;
    return name;
  };
  App.prototype._ranchBirdToDef = function (b) {
    const sprName = b.ai ? this._ensureHybridSprite(b) : this._ranchEnsureSprite(b);
    const sp = this._speciesInfo(b.sp) || {};
    return {
      sprite: sprName, radius: numOr(b.radius, 1.0), density: numOr(b.density, 6), friction: 0.3, restitution: 0.25,
      specialty: b.specialty || '', specialtyOrig: b.ai ? 'HYBRID' : 'SPECIES', materialName: 'ranch', group: 'birds', controllable: true,
      trailRgb: b.trailRgb || hexRgb(sp.color || '#ffb85a'), scale: 1, launchSound: '', collisionSound: '', specialSound: ''
    };
  };
  function numOr(v, d) { const n = Number(v); return isFinite(n) && n > 0 ? n : d; }

  /* ---------------------------------------------------------------- breeding logic */
  App.prototype._breedBirds = function (pa, pb, weapon) {
    const fa = pa.fam || famOfSpecies(pa.sp), fb = pb.fam || famOfSpecies(pb.sp);
    const mutate = Math.random() < 0.12;
    const aiKey = pickAIArt(fa, fb, mutate);
    const ai = HYBRID_ARTS[aiKey];
    // inherited specialty: 45/45/10 mutation
    let specialty = '';
    const sa = pa.specialty || '', sb = pb.specialty || '';
    if (sa || sb) {
      const roll = Math.random();
      if (roll < 0.45) specialty = sa || sb;
      else if (roll < 0.9) specialty = sb || sa;
      else specialty = ({ SOUND: 'BUBBLES', BUBBLES: 'SOUND', BOOST: 'BOOMERANG', BOOMERANG: 'BOOST', LASER: 'CLUSTER_BOMB', CLUSTER_BOMB: 'LASER', BOMB: 'GRENADE', GRENADE: 'BOMB', PUFFER: 'SOUND' })[sa || sb] || sa || sb;
    }
    if (mutate && !specialty) specialty = 'LASER';
    const gen = Math.max(pa.gen || 0, pb.gen || 0) + 1;
    const gk = 1 + Math.min(0.36, gen * 0.04);
    const radius = Math.round(clamp(((numOr(pa.radius, 1) + numOr(pb.radius, 1)) / 2 + (Math.random() - 0.5) * 0.08) * gk, 0.55, 1.85) * 100) / 100;
    const density = Math.round(clamp((numOr(pa.density, 6) + numOr(pb.density, 6)) / 2 * gk, 3, 16) * 10) / 10;
    const ca = hexRgb((this._speciesInfo(pa.sp) || {}).color || '#e8402a'), cb = hexRgb((this._speciesInfo(pb.sp) || {}).color || '#f4c21a');
    const trailRgb = [Math.round((ca[0] + cb[0]) / 2), Math.round((ca[1] + cb[1]) / 2), Math.round((ca[2] + cb[2]) / 2)];
    const gender = Math.random() < 0.5 ? 'M' : 'F';
    const id = this._ranchNewId();
    const child = {
      id: id, sp: pa.sp, speciesKey: 'HYBRID', cn: (mutate ? '星辉·' : '') + ai.cn, en: ai.en + ' · GEN ' + gen, gender: gender, gen: gen,
      ai: aiKey, weapon: weapon || 'none', fam: ai.fam[0] === 'purple' ? 'purple' : ai.fam[0], kind: pa.kind || 'classic', sprite: null,
      specialty: specialty, formVer: 'hybrid', desc: '由「' + pa.cn + '」与「' + pb.cn + '」孵化的第 ' + gen + ' 代子代，继承了父母的特征。',
      radius: radius, density: density, trailRgb: trailRgb, parents: { pa: { id: pa.id, cn: pa.cn, sp: pa.sp }, pb: { id: pb.id, cn: pb.cn, sp: pb.sp } },
      mutate: !!mutate, _sig: '', born: Date.now()
    };
    child._sig = 'h:' + child.ai + ':' + child.weapon;
    // legacy fields for classic_game hybridTrial + _ensureHybridSprite
    child.pa = pa.sp; child.pb = pb.sp;
    // official-part art: mother (pb) is the base body, father (pa) contributes features
    child.ma = pb.sp; child.fa = pa.sp; child.mutate = !!mutate;
    return child;
  };
  /* old signature compatibility (codex entries -> hybrid preview) */
  App.prototype._hybridDerive = function (a, b, weapon) {
    const pa = { id: 'pa', sp: a.key || a.sp, cn: a.cn, fam: FAMILY[a.key] || 'red', specialty: specialCodeFromAbility(a.ability || ''), radius: 1, density: 6, gen: 0, kind: 'classic' };
    const pb = { id: 'pb', sp: b.key || b.sp, cn: b.cn, fam: FAMILY[b.key] || 'yellow', specialty: specialCodeFromAbility(b.ability || ''), radius: 1, density: 6, gen: 0, kind: 'classic' };
    const c = this._breedBirds(pa, pb, weapon);
    c.id = c.id || ('h' + Date.now().toString(36));
    return c;
  };

  /* ---------------------------------------------------------------- unlock birds + coins from level clears */
  App.prototype._ranchFindLevelBirds = function (key, kind) {
    try {
      if (kind === 'space') {
        const lv = (window.GAME_DATA.levels || {})[key]; if (!lv || !lv.world) return [];
        const defs = window.GAME_DATA.defs || {};
        const arr = [];
        for (const wn in lv.world) {
          const o = lv.world[wn]; const d = defs[o.d];
          if (!d) continue;
          const nm = String(o.d);
          if (/^(Bait|Mighty|ME_BAIT|Wingman|BirdDummy)/.test(nm)) continue;
          if (!/Bird/.test(nm)) continue;
          if (/Menu|Dummy|tiny/.test(nm)) continue;
          arr.push({ def: nm, sn: o.sn !== undefined ? o.sn : (o.startNumber !== undefined ? o.startNumber : 999) });
        }
        arr.sort((a, b) => a.sn - b.sn);
        return arr;
      }
      const data = kind === 'rio' ? window.RIO_DATA : kind === 'sw' ? window.SW_DATA : kind === 'sw2' ? window.SW2_DATA : (kind === 'seasons' ? window.SEASONS_DATA : window.CLASSIC_DATA);
      const lv = data && data.levels && data.levels[key]; if (!lv || !lv.world) return [];
      const arr = [];
      for (const wn in lv.world) {
        const o = lv.world[wn]; const d = data.blocks[o.d];
        if (!d || d.group !== 'birds' || d.controllable === false) continue;
        const nm = String(o.d);
        if (/^(Bait|Mighty|ME_BAIT|Wingman|SUPERPOWERUP_BIRD_FLOCK|SUPERPOWERUP_BIRD|R2_EggGranade|GlobeBirdBig)/.test(nm)) continue;
        arr.push({ def: nm, sn: o.sn !== undefined && o.sn !== null ? o.sn : 999 });
      }
      arr.sort((a, b) => a.sn - b.sn);
      return arr;
    } catch (e) { return []; }
  };
  App.prototype._ranchOnLevelResult = function (key, stars, prevStars) {
    try {
      const r = this._ranchLoad();
      const kind = this._kindOfLevel ? this._kindOfLevel(key) : 'classic';
      const first = !(prevStars > 0) && stars > 0;
      r.coins = (r.coins || 0) + (first ? 20 + (stars | 0) * 10 : 5);
      let award = null;
      if (first) {
        const birds = this._ranchFindLevelBirds(key, kind);
        let defName = birds.length ? birds[0].def : null;
        if (!defName) {
          if (kind === 'space') defName = 'RedBird'; else if (kind === 'sw') defName = 'RedBird_1'; else if (kind === 'sw2') defName = 'BirdQuiGon'; else defName = 'RedBird';
        }
        // only award an actual playable (not hint) bird - guard by data lookup
        const info = this._ranchDefData(kind, defName);
        let spKey = this._speciesFromDef(kind, defName);
        const sp = this._speciesInfo(spKey);
        if (sp) {
          const cnt = this._ranchGenderCount(spKey);
          let gender;
          if (cnt.f === 0 && cnt.m > 0) gender = 'F';
          else if (cnt.m === 0 && cnt.f > 0) gender = 'M';
          else gender = Math.random() < 0.5 ? 'M' : 'F';
          const form = (sp.forms || []).find(f => f.v === (kind === 'space' ? 'space' : kind === 'rio' ? 'rio' : kind === 'sw' ? 'sw' : kind === 'sw2' ? 'sw2' : (kind === 'seasons' ? 'seasons' : 'classic'))) || this._speciesDefaultForm(spKey);
          const defSpec = info && info.specialty !== undefined && info.specialty !== '' ? info.specialty : specialCodeFromAbility(form ? form.ability : '');
          const stats = (form && form.stats) || [3, 3, 3, 3];
          award = {
            id: this._ranchNewId(), sp: spKey, speciesKey: spKey, cn: sp.cn, en: sp.en, gender: gender,
            gen: 0, ai: null, weapon: 'none', fam: famOfSpecies(spKey), kind: kind,
            sprite: (info && info.sprite) || (form && form.sprite) || '', specialty: defSpec,
            formVer: form ? form.v : 'classic', desc: (form && form.desc) || '',
            radius: Math.round((0.56 + (stats[0] || 3) * 0.2) * 100) / 100,
            density: Math.round((3.5 + (stats[1] || 3) * 1.5) * 10) / 10,
            trailRgb: hexRgb(sp.color), parents: null, fromLevel: key, _sig: '', aig: ''
          };
          award._sig = 's:' + kind + ':' + award.sprite;
          r.birds.push(award);
          r.stats = r.stats || { unlocked: 0, hatched: 0 };
          r.stats.unlocked = (r.stats.unlocked || 0) + 1;
          // auto-fill an empty loadout slot
          for (let i = 0; i < r.slots; i++) if (!r.loadout[i]) { r.loadout[i] = award.id; break; }
        }
      }
      this._ranchSave();
      if (award) {
        this._ranchToast = { cn: award.cn, en: award.en, gender: award.gender, sprite: this._ranchEnsureSprite(award), t: 0 };
        try { Sound.sfx('star_2', 0.45); } catch (e) {}
      }
    } catch (e) {}
  };
  // wrap final recordClassicResult (covers classic/seasons/rio/sw/sw2)
  const _rev8RecordClassic = App.prototype.recordClassicResult;
  App.prototype.recordClassicResult = function (key, score, stars) {
    let prev = 0;
    try {
      const kind = this._kindOfLevel ? this._kindOfLevel(key) : 'classic';
      let save = null;
      if (kind === 'classic') save = this.classicSave;
      else if (kind === 'seasons') save = this.seasonsSave;
      else if (this._isVerMode && this._isVerMode(kind)) save = this._verSave(kind);
      prev = (save && save[key] && save[key].stars) || 0;
    } catch (e) {}
    _rev8RecordClassic.call(this, key, score, stars);
    if (stars > 0) this._ranchOnLevelResult(key, stars, prev);
  };
  // wrap space recordResult
  const _rev8RecordSpace = App.prototype.recordResult;
  App.prototype.recordResult = function (key, score, stars) {
    const prev = (this.save && this.save[key] && this.save[key].stars) || 0;
    _rev8RecordSpace.call(this, key, score, stars);
    if (stars > 0) this._ranchOnLevelResult(key, stars, prev);
  };

  /* ---------------------------------------------------------------- loadout injection into ClassicGame */
  App.prototype._ranchUseTeam = function () {
    const r = this._ranchLoad();
    if (!r.useTeam) return false;
    return (r.loadout || []).slice(0, r.slots).some(id => id && r.birds.some(b => b.id === id));
  };
  App.prototype._ranchTeamBirds = function () {
    const r = this._ranchLoad();
    const out = [];
    for (let i = 0; i < r.slots; i++) { const id = r.loadout[i]; if (id) { const b = r.birds.find(x => x.id === id); if (b) out.push(b); } }
    return out;
  };
  App.prototype._applyRanchTeamToGame = function (game) {
    if (!game || game.hybridTrial) return;
    if (!this._ranchUseTeam()) return;
    const team = this._ranchTeamBirds();
    if (!team.length || !game.birds || !game.birds.length) return;
    const spots = game.birds.map(b => ({ ox: b.extra.ox, oy: b.extra.oy, sn: b.extra.sn }));
    const newBirds = [];
    for (let i = 0; i < team.length; i++) {
      const b = team[i];
      const def = this._ranchBirdToDef(b);
      const sp = spots[Math.min(i, spots.length - 1)] || { ox: game.sling ? game.sling.x - 120 : -240, oy: 300 };
      game._addBird('RanchBird_' + i, { d: 'RanchBird', sn: i + 1 }, def, sp.ox, sp.oy);
      const ent = game.birds[game.birds.length - 1];
      ent.ranchBird = b;
      ent.defName = 'RanchBird';
      ent._ranch = true;
      newBirds.push(ent);
    }
    if (!newBirds.length) return;
    game.birds = newBirds.slice(0, Math.max(1, Math.min(6, newBirds.length)));
    game.birdIndex = 0; game.splitBirds = [];
    game._startBird(0);
    game.ranchTeam = team.map(b => b.cn);
  };
  const _rev8CG_build = window.ClassicGame && window.ClassicGame.prototype._build;
  if (_rev8CG_build) {
    window.ClassicGame.prototype._build = function () {
      _rev8CG_build.call(this);
      try {
        if (!this.hybridTrial && this.app && this.app._applyRanchTeamToGame) {
          this._teamSpots = this.birds.map(b => ({ ox: b.extra.ox, oy: b.extra.oy }));
          this.app._applyRanchTeamToGame(this);
        }
      } catch (e) { try { this.app._teamErr = String(e && e.stack || e); } catch (e2) {} }
    };
  }
  // toast overlay on classic game result / gameplay
  const _rev8CG_draw = window.ClassicGame && window.ClassicGame.prototype.draw;
  if (_rev8CG_draw) {
    window.ClassicGame.prototype.draw = function (ctx) {
      _rev8CG_draw.call(this, ctx);
      try {
        const tt = this.app && this.app._ranchToast;
        if (tt && this.app.screen === 'game') {
          tt.t += 1 / 60;
          if (tt.t > 4.5) { this.app._ranchToast = null; return; }
          const k = Math.min(1, tt.t / 0.3), out = tt.t > 3.9 ? Math.max(0, (4.5 - tt.t) / 0.6) : 1;
          ctx.save();
          ctx.globalAlpha = k * out;
          const x = W - 322 + (1 - k) * 60, y = 24;
          rf(ctx, x + 4, y + 5, 298, 74, 18, 'rgba(0,0,0,0.35)', null, 0);
          rf(ctx, x, y, 298, 74, 18, 'rgba(34,22,12,0.94)', '#ffd23a', 4);
          const g = tt.sprite;
          if (g && Bank.has(g)) {
            const r = Bank.getSprite(g);
            const sc = Math.min(58 / r.h, 64 / r.w);
            ctx.drawImage(r.canvas, x + 12, y + 8, r.w * sc, r.h * sc);
          }
          strokeText(ctx, '新伙伴加入鸟舍！', x + 186, y + 24, '900 15px "Microsoft YaHei", sans-serif', '#ffd47a', null, 0);
          strokeText(ctx, tt.cn + ' ' + (tt.gender === 'F' ? '♀' : '♂'), x + 186, y + 50, '900 20px "Microsoft YaHei", sans-serif', '#fff6dc', null, 0);
          ctx.restore();
        }
      } catch (e) {}
    };
  }

  /* ---------------------------------------------------------------- LAB (ranch + breeding + shop + team) */
  App.prototype._labLoad = function () {
    if (this.lab) return this.lab;
    this.lab = { mode: 'breed', pa: null, pb: null, weapon: 'none', page: 0, hatching: null, reveal: null, t: 0, msg: '', lastTick: -1, sel: null };
    return this.lab;
  };
  App.prototype._labSave = function () { this._ranchSave(); };
  App.prototype._openLab = function () {
    if (this.screen && this.screen !== 'lab' && this.screen !== 'dave' && this.screen !== 'game') this._labFrom = this.screen;
    this._hybridTrial = null;
    const lab = this._labLoad(); const r = this._ranchLoad();
    if (lab.pa && !r.birds.some(b => b.id === lab.pa)) lab.pa = null;
    if (lab.pb && !r.birds.some(b => b.id === lab.pb)) lab.pb = null;
    this._setDataset('classic'); window.ACTIVE_CD = window.CLASSIC_DATA;
    Sound.stopMusic(); Sound.playMusic('title_theme');
    this.screen = 'lab'; this.game = null; this.menuPanel = null; this.quitConfirm = false;
    this._fadeIn();
  };
  App.prototype._labBack = function () {
    const lab = this.lab;
    if (lab && lab.reveal) { lab.reveal = null; Sound.sfx('menu_back', 0.25); return; }
    if (lab && lab.hatching) return;
    const from = this._labFrom || 'lobby';
    if (from === 's_episodes' || from === 's_levels') { this._openSeasonsEpisodes(); return; }
    if (from === 'c_episodes' || from === 'c_levels') { this._openClassicEpisodes(); return; }
    if (from === 'story') { this._openStory(this._storyPage || 0); return; }
    if (from === 'episodes' || from === 'levels') { this._openEpisodes(null); return; }
    if (from === 'codex') { this._openCodex('birds'); return; }
    this.showMenu();
  };
  App.prototype._labStartHatch = function () {
    const lab = this._labLoad(), r = this._ranchLoad();
    if (lab.hatching) return;
    const pa = r.birds.find(b => b.id === lab.pa), pb = r.birds.find(b => b.id === lab.pb);
    if (!pa || !pb) { lab.msg = '先在左侧鸟舍选一只♂公鸟和一只♀母鸟！'; Sound.sfx('menu_back', 0.25); return; }
    if (pa.id === pb.id) { lab.msg = '不能和同一只鸟配对哦！'; Sound.sfx('menu_back', 0.25); return; }
    if (pa.gender !== 'M') { lab.msg = '左边的位置需要一只 ♂ 公鸟！'; Sound.sfx('menu_back', 0.25); return; }
    if (pb.gender !== 'F') { lab.msg = '右边的位置需要一只 ♀ 母鸟！'; Sound.sfx('menu_back', 0.25); return; }
    if ((r.coins || 0) < HATCH_FEE) { lab.msg = '蛋币不够啦（需要 ' + HATCH_FEE + '）！去通关赚蛋币吧。'; Sound.sfx('menu_back', 0.25); return; }
    r.coins -= HATCH_FEE;
    lab.msg = '';
    const child = this._breedBirds(pa, pb, lab.weapon);
    lab.hatching = { t: 0, dur: 2.5, child: child, lastTick: -1 };
    this._ranchSave();
    Sound.sfx('menu_select', 0.42);
  };
  App.prototype._startHybridTrial = function (hyb) {
    if (!hyb) return;
    // accept either a ranch bird or a legacy preview object
    if (!hyb.radius) hyb.radius = 1.0;
    if (!hyb.density) hyb.density = 6;
    this._ensureHybridSprite(hyb);
    this._labSave();
    this._hybridTrial = hyb;
    this._setDataset('classic');
    this.startClassicLevel('pack1/Level15', { skipIntro: true, hybrid: true });
  };
  App.prototype._updateLab = function (dt) {
    const lab = this.lab, r = this._ranchLoad();
    if (!lab) return;
    lab.t = (lab.t || 0) + dt;
    if (this._ranchToast) { this._ranchToast.t += dt; if (this._ranchToast.t > 4.5) this._ranchToast = null; }
    if (lab.hatching) {
      const h = lab.hatching; h.t += dt;
      const tick = Math.floor(h.t / 0.34);
      if (tick > h.lastTick && h.t < h.dur) { h.lastTick = tick; Sound.sfx('menu_select', 0.22); }
      if (h.t >= h.dur) {
        const child = h.child;
        lab.hatching = null;
        r.birds.push(child);
        r.stats = r.stats || { unlocked: 0, hatched: 0 };
        r.stats.hatched = (r.stats.hatched || 0) + 1;
        // register sprite now that id exists
        child._sig = 'h:' + child.ai + ':' + child.weapon + ':new';
        try { this._ranchEnsureSprite(child); } catch (e) {}
        // auto place into empty loadout slot
        for (let i = 0; i < r.slots; i++) if (!r.loadout[i]) { r.loadout[i] = child.id; break; }
        this._ranchSave();
        lab.reveal = { child: child, t: 0, confetti: [] };
        Sound.sfx('star_1', 0.55);
        const cols = ['#ffd23a', '#ff6b6b', '#6bd1ff', '#9bff6b', '#ff9bdd', '#ffffff', '#c89bff'];
        for (let i = 0; i < 48; i++) {
          const a = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 360;
          lab.reveal.confetti.push({ x: W / 2, y: H / 2 - 50, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 170, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12, col: cols[i % cols.length], life: 1.1 + Math.random() * 0.9, w: 5 + Math.random() * 7, h: 3 + Math.random() * 5 });
        }
      }
    }
    if (lab.reveal) {
      const rv = lab.reveal; rv.t += dt;
      for (const c of rv.confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 520 * dt; c.rot += c.vr * dt; c.life -= dt; }
      rv.confetti = rv.confetti.filter(c => c.life > 0);
    }
  };
  App.prototype._drawLab = function (ctx) {
    const t = this.time, lab = this._labLoad(), r = this._ranchLoad();
    this._drawYardBG(ctx, t, { dim: 0.52 });
    this._drawVignette(ctx, 0.4, 0.5);
    // ---------------- header
    const tb = ctx.createLinearGradient(0, 0, 0, 64);
    tb.addColorStop(0, 'rgba(30,17,8,0.95)'); tb.addColorStop(1, 'rgba(22,12,6,0.82)');
    ctx.fillStyle = tb; ctx.fillRect(0, 0, W, 64);
    ctx.fillStyle = 'rgba(255,214,120,0.4)'; ctx.fillRect(0, 62, W, 2);
    strokeText(ctx, '孵化实验室', 28, 32, '900 28px "Microsoft YaHei", "Arial Black", sans-serif', '#fff1c2', 'rgba(20,10,4,0.9)', 7, 'left');
    strokeText(ctx, 'HATCH LAB · 鸟舍 / 杂交 / 鸟队 / 戴夫商店', 196, 36, '900 13px "Arial Black", "Microsoft YaHei", sans-serif', '#ffd47a', null, 0, 'left');
    // coins chip
    rf(ctx, 520, 14, 168, 36, 18, 'rgba(255,210,60,0.18)', 'rgba(255,220,120,0.65)', 2);
    ctx.save();
    ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(544, 32, 12, 14, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a00'; ctx.font = '900 12px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('蛋', 544, 33);
    ctx.restore();
    strokeText(ctx, '蛋币 ' + (r.coins || 0), 566, 33, '900 18px "Microsoft YaHei", Arial, sans-serif', '#ffe27a', null, 0, 'left');
    // team toggle pill
    const tgx = 712, tgy = 14, tgw = 236, tgh = 36;
    const teamOn = !!r.useTeam;
    const hovT = this._mx >= tgx && this._mx <= tgx + tgw && this._my >= tgy && this._my <= tgy + tgh;
    rf(ctx, tgx, tgy, tgw, tgh, 18, teamOn ? '#3f9a4a' : (hovT ? '#8a5a2a' : '#5a3418'), teamOn ? '#c8ffd0' : 'rgba(255,220,150,0.55)', 3);
    strokeText(ctx, '关卡出战：' + (teamOn ? '我的鸟队 ON' : '原版阵容 OFF'), tgx + tgw / 2, tgy + tgh / 2 + 1, '900 15px "Microsoft YaHei", Arial, sans-serif', '#fff8e6', null, 0);
    this.buttons.push({ x: tgx, y: tgy, w: tgw, h: tgh, cb: () => { r.useTeam = !r.useTeam; this._ranchSave(); Sound.sfx('menu_select', 0.3); } });
    // back pill
    const bw = 132, bh = 36, bx = W - bw - 24, by = 14;
    const hovB = this._mx >= bx && this._mx <= bx + bw && this._my >= by && this._my <= by + bh;
    rf(ctx, bx, by, bw, bh, 18, hovB ? '#8a5a2a' : 'rgba(20,16,10,0.72)', 'rgba(255,225,160,0.6)', 3);
    strokeText(ctx, '返回大厅', bx + bw / 2, by + bh / 2 + 1, '900 16px "Microsoft YaHei", sans-serif', '#ffe9b8', null, 0);
    this.buttons.push({ x: bx, y: by, w: bw, h: bh, cb: () => { Sound.sfx('menu_back', 0.3); this._labBack(); } });
    // ---------------- panels
    const top = 76, bot = 652, ph = bot - top;
    // LEFT: roster
    const lx = 24, lw = 414;
    rf(ctx, lx + 5, top + 7, lw, ph, 20, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, lx, top, lw, ph, 20, 'rgba(34,22,14,0.93)', 'rgba(240,192,96,0.78)', 4);
    // mode tabs
    const setMode = (m) => { lab.mode = m; Sound.sfx('menu_select', 0.26); };
    const tab = (x, w, label, active, cb) => {
      const hov = this._mx >= x && this._mx <= x + w && this._my >= top + 12 && this._my <= top + 48;
      rf(ctx, x, top + 12, w, 36, 12, active ? '#ffd23a' : (hov ? '#8a5a2a' : 'rgba(255,255,255,0.08)'), active ? '#3b1e0a' : 'rgba(255,220,150,0.45)', active ? 3 : 2);
      strokeText(ctx, label, x + w / 2, top + 31, '900 16px "Microsoft YaHei", sans-serif', active ? '#3a1c06' : '#ffe9c8', null, 0);
      this.buttons.push({ x: x, y: top + 12, w: w, h: 36, cb: cb });
    };
    tab(lx + 14, 182, '① 选父母 ♂♀', lab.mode === 'breed', () => setMode('breed'));
    tab(lx + 204, 196, '② 编入鸟队', lab.mode === 'team', () => setMode('team'));
    // roster grid 2 x 4
    const perPage = 8, pages = Math.max(1, Math.ceil(r.birds.length / perPage));
    const page = clamp(lab.page || 0, 0, pages - 1); lab.page = page;
    const cw = 186, chh = 112, gx = 10, gy = 9, gx0 = lx + 14, gy0 = top + 60;
    for (let i = 0; i < perPage; i++) {
      const b = r.birds[page * perPage + i];
      if (!b) break;
      const col = i % 2, row = (i / 2) | 0;
      const x = gx0 + col * (cw + gx), y = gy0 + row * (chh + gy);
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + chh;
      const isPa = lab.pa === b.id, isPb = lab.pb === b.id;
      const slotIdx = r.loadout.indexOf(b.id);
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.03 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      rf(ctx, 3, 4, cw, chh, 14, 'rgba(0,0,0,0.35)', null, 0);
      rf(ctx, 0, 0, cw, chh, 14, b.ai ? '#3a2452' : '#5a3418', isPa ? '#8fd0ff' : (isPb ? '#ff9bd0' : (hov ? '#ffe85a' : 'rgba(240,192,150,0.5)')), (isPa || isPb) ? 4 : 3);
      rf(ctx, 6, 6, cw - 12, chh - 12, 10, b.ai ? 'rgba(70,42,100,0.86)' : 'rgba(250,240,220,0.94)', null, 0);
      // sprite
      const sprName = b.ai ? this._ensureHybridSprite(b) : this._ranchEnsureSprite(b);
      const spr = Bank.getSprite(sprName);
      if (spr) { const sc = Math.min(74 / spr.h, 72 / spr.w); ctx.drawImage(spr.canvas, 10, 14, spr.w * sc, spr.h * sc); }
      // name & info
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = b.ai ? '#fff6dc' : '#4a2a0c';
      ctx.fillText(b.cn, 86, 26, 92);
      ctx.font = '900 12px "Arial Black", sans-serif';
      ctx.fillStyle = b.gender === 'F' ? '#ff5a9a' : '#2a7dff';
      ctx.fillText((b.gender === 'F' ? '♀ 母' : '♂ 公') + (b.gen ? ' · F' + b.gen : ''), 86, 46);
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = b.ai ? '#ffd47a' : '#8a5a2a';
      ctx.fillText('技能：' + (SPECIAL_LABEL[b.specialty] || '无必杀'), 86, 66, 92);
      ctx.fillStyle = b.ai ? '#e2b8ff' : '#a8732a';
      ctx.fillText((b.weapon && b.weapon !== 'none' ? (WEAPONS.find(w => w[0] === b.weapon) || ['', ''])[1] + ' · ' : '') + (slotIdx >= 0 ? '出战 #' + (slotIdx + 1) : '待命'), 86, 86, 92);
      ctx.restore();
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => {
        if (lab.mode === 'team') {
          if (slotIdx >= 0) { r.loadout[slotIdx] = null; lab.msg = b.cn + ' 已移出鸟队'; }
          else {
            let placed = false;
            for (let s = 0; s < r.slots; s++) if (!r.loadout[s]) { r.loadout[s] = b.id; placed = true; break; }
            if (!placed) lab.msg = '鸟队格子已满！去右侧戴夫商店买新格子吧。';
            else { r.useTeam = true; lab.msg = b.cn + ' 已编入鸟队，关卡出战已开启！'; }
          }
          this._ranchSave(); Sound.sfx('menu_select', 0.26);
        } else {
          if (b.gender === 'M') { lab.pa = (lab.pa === b.id ? null : b.id); lab.msg = ''; Sound.sfx('menu_select', 0.26); }
          else { lab.pb = (lab.pb === b.id ? null : b.id); lab.msg = ''; Sound.sfx('menu_select', 0.26); }
        }
      } });
    }
    // list pager + count
    if (pages > 1) {
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', lx + 46, bot - 24, 34, () => { lab.page = (page + pages - 1) % pages; Sound.sfx('menu_select', 0.2); }, { glyph: '◀' });
      this._classicRoundButton(ctx, 'BUTTON_ARROW_LEFT', lx + lw - 46, bot - 24, 34, () => { lab.page = (page + 1) % pages; Sound.sfx('menu_select', 0.2); }, { glyph: '▶', flipX: true });
      strokeText(ctx, (page + 1) + ' / ' + pages + ' · 共 ' + r.birds.length + ' 只伙伴', lx + lw / 2, bot - 24, 'bold 14px "Microsoft YaHei", sans-serif', '#ffe9c8', null, 0);
    } else {
      strokeText(ctx, '共 ' + r.birds.length + ' 只伙伴 · 每关首次通关获得一只新伙伴', lx + lw / 2, bot - 24, 'bold 13px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0);
    }
    // ---------------- CENTER: breeding stage
    const mx = 452, mw = 400;
    rf(ctx, mx + 5, top + 7, mw, ph, 20, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, mx, top, mw, ph, 20, 'rgba(255,247,230,0.95)', '#6a3c14', 5);
    strokeText(ctx, '杂交孵化', mx + mw / 2, top + 32, '900 24px "Microsoft YaHei", "Arial Black", sans-serif', '#5a2f0e', null, 0);
    const pa = r.birds.find(b => b.id === lab.pa), pb = r.birds.find(b => b.id === lab.pb);
    const drawParent = (cx, cy, bird, label, ring) => {
      rf(ctx, cx - 62, cy - 62, 124, 124, 16, 'rgba(60,36,14,0.10)', ring, 4);
      strokeText(ctx, label, cx, cy - 78, '900 15px "Microsoft YaHei", sans-serif', ring, null, 0);
      if (bird) {
        const sn = bird.ai ? this._ensureHybridSprite(bird) : this._ranchEnsureSprite(bird);
        const spr = Bank.getSprite(sn);
        if (spr) { const sc = Math.min(96 / spr.h, 100 / spr.w); ctx.drawImage(spr.canvas, cx - spr.w * sc / 2, cy - spr.h * sc / 2, spr.w * sc, spr.h * sc); }
      } else strokeText(ctx, '点左侧选择', cx, cy + 2, 'bold 14px "Microsoft YaHei", sans-serif', 'rgba(90,60,30,0.6)', null, 0);
    };
    const py1 = top + 128, py2 = top + 288;
    drawParent(mx + 98, py1 + 6, pa, '父方 ♂', '#2a7dff');
    drawParent(mx + 98, py2 + 6, pb, '母方 ♀', '#ff5a9a');
    strokeText(ctx, '＋', mx + 98, (py1 + py2) / 2 + 6, '900 34px Arial, sans-serif', '#8a5a2a', null, 0);
    strokeText(ctx, pa ? pa.cn : '—', mx + 98, py1 + 78, '900 15px "Microsoft YaHei", sans-serif', '#4a2a0c', null, 0);
    strokeText(ctx, pb ? pb.cn : '—', mx + 98, py2 + 78, '900 15px "Microsoft YaHei", sans-serif', '#4a2a0c', null, 0);
    strokeText(ctx, '→', mx + 184, (py1 + py2) / 2 + 22, '900 44px "Arial Black", sans-serif', '#c0401a', null, 0);
    // child preview circle
    const ccx = mx + 294, ccy = (py1 + py2) / 2 + 26;
    ctx.save();
    ctx.beginPath(); ctx.arc(ccx, ccy, 78, 0, 6.2832);
    const cg = ctx.createRadialGradient(ccx - 20, ccy - 24, 10, ccx, ccy, 84);
    cg.addColorStop(0, '#fff3c8'); cg.addColorStop(1, '#e8b860');
    ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 5; ctx.setLineDash([8, 7]); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    if (pa && pb) {
      // official-part child preview: mother (pb) base + father (pa) eyes/beak/tail + chosen weapon
      const sig = [pa.sp, pb.sp, lab.weapon || 'none'].join('|');
      if (lab._prevSig !== sig || !lab._prevCan) {
        lab._prevSig = sig;
        lab._prevCan = this._buildHybridAICanvas({ ma: pb.sp, fa: pa.sp, weapon: lab.weapon, mutate: false });
      }
      const pc = lab._prevCan;
      if (pc) ctx.drawImage(pc, ccx - 66, ccy - 66, 132, 132);
      strokeText(ctx, '子代预览（母方为底 · 原版素材拼接）', ccx, ccy + 92, 'bold 12px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
    } else strokeText(ctx, '？', ccx, ccy + 2, '900 46px "Arial Black", sans-serif', 'rgba(120,80,40,0.45)', null, 0);
    // weapon selector
    const wy = top + 370;
    strokeText(ctx, '装配武器（可选）：', mx + mw / 2, wy, '900 15px "Microsoft YaHei", sans-serif', '#5a2f0e', null, 0);
    for (let i = 0; i < WEAPONS.length; i++) {
      const wk = WEAPONS[i][0], wl = WEAPONS[i][1];
      const bx2 = mx + 20 + i * 61, bw2 = 56, bh2 = 52;
      const sel = lab.weapon === wk;
      const hov = this._mx >= bx2 && this._mx <= bx2 + bw2 && this._my >= wy + 14 && this._my <= wy + 14 + bh2;
      rf(ctx, bx2, wy + 14, bw2, bh2, 12, sel ? '#ffd23a' : (hov ? '#f0c890' : 'rgba(120,80,40,0.14)'), sel ? '#3b1e0a' : 'rgba(90,52,16,0.5)', sel ? 4 : 2);
      if (wk !== 'none') { try { if (this._drawLabWeapon) this._drawLabWeapon(ctx, wk, bx2 + bw2 / 2, wy + 14 + bh2 / 2 - 4, 0.4); } catch (e) {} }
      else strokeText(ctx, '∅', bx2 + bw2 / 2, wy + 14 + bh2 / 2 - 2, '900 20px Arial, sans-serif', '#7a4a1e', null, 0);
      strokeText(ctx, wl, bx2 + bw2 / 2, wy + 14 + bh2 + 9, 'bold 11px "Microsoft YaHei", sans-serif', sel ? '#7a3a10' : '#8a6a42', null, 0);
      this.buttons.push({ x: bx2, y: wy + 14, w: bw2, h: bh2 + 12, cb: () => { lab.weapon = wk; lab.msg = ''; Sound.sfx('menu_select', 0.24); } });
    }
    // hatch button / message
    const hy = top + ph - 78, hx = mx + 24, hw = mw - 48, hh = 52;
    const canHatch = pa && pb && pa.id !== pb.id && pa.gender === 'M' && pb.gender === 'F' && !lab.hatching && (r.coins || 0) >= HATCH_FEE;
    const hovH = canHatch && this._mx >= hx && this._mx <= hx + hw && this._my >= hy && this._my <= hy + hh;
    const hg = ctx.createLinearGradient(0, hy, 0, hy + hh);
    if (canHatch) { hg.addColorStop(0, hovH ? '#ffe86a' : '#ffd84a'); hg.addColorStop(1, hovH ? '#f09a24' : '#e8841a'); }
    else { hg.addColorStop(0, '#b8a890'); hg.addColorStop(1, '#8a7a64'); }
    rf(ctx, hx + 3, hy + 4, hw, hh, 18, 'rgba(0,0,0,0.25)', null, 0);
    rf(ctx, hx, hy, hw, hh, 18, hg, '#4a2408', 4);
    strokeText(ctx, lab.hatching ? '孵化中…' : '开 始 孵 化  (' + HATCH_FEE + ' 蛋币)', hx + hw / 2, hy + hh / 2 + 1, '900 21px "Microsoft YaHei", "Arial Black", sans-serif', canHatch ? '#fffbe8' : '#f0e8dc', '#5a2a06', 7);
    if (canHatch) this.buttons.push({ x: hx, y: hy, w: hw, h: hh, cb: () => this._labStartHatch() });
    const msg = lab.msg || (!pa ? '提示：点击左侧 ♂ 公鸟放到「父方」' : (!pb ? '提示：再点击一只 ♀ 母鸟放到「母方」' : (!canHatch && !lab.hatching ? '需要 ' + HATCH_FEE + ' 蛋币（当前 ' + (r.coins || 0) + '）' : '父母各选一只不同的小鸟，点击开始孵化！')));
    strokeText(ctx, msg, mx + mw / 2, hy - 16, 'bold 14px "Microsoft YaHei", sans-serif', '#8a4a1a', null, 0);
    // hatching egg animation overlay in center panel
    if (lab.hatching) {
      const h = lab.hatching, k = clamp(h.t / h.dur, 0, 1);
      const ex = ccx, ey = ccy;
      ctx.save();
      ctx.translate(ex, ey);
      const wob = Math.sin(h.t * 22) * (0.08 + k * 0.16) * (1 - k * 0.3);
      ctx.rotate(wob);
      ctx.beginPath(); ctx.ellipse(0, 0, 56, 70, 0, 0, 6.2832);
      const eg = ctx.createRadialGradient(-18, -22, 6, 0, 0, 76);
      eg.addColorStop(0, '#fffdf2'); eg.addColorStop(1, '#e8d4a8');
      ctx.fillStyle = eg; ctx.fill(); ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 6; ctx.stroke();
      if (k > 0.55) {
        ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 4;
        const ck2 = (k - 0.55) / 0.45;
        ctx.beginPath(); ctx.moveTo(-28, -30); ctx.lineTo(-10, -12); ctx.lineTo(-22, 2); ctx.lineTo(0, 14); ctx.lineTo(14, -6); ctx.lineTo(30, -18); ctx.stroke();
        if (ck2 > 0.45) { ctx.beginPath(); ctx.moveTo(-4, 18); ctx.lineTo(14, 30); ctx.lineTo(24, 16); ctx.stroke(); }
      }
      ctx.restore();
      strokeText(ctx, '孵化中… ' + Math.round(k * 100) + '%', ex, ey + 96, '900 16px "Microsoft YaHei", sans-serif', '#a0561a', null, 0);
    }
    // ---------------- RIGHT: team slots + Dave shop + Dave tips
    const rx = 866, rw = 390;
    rf(ctx, rx + 5, top + 7, rw, ph, 20, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, rx, top, rw, ph, 20, 'rgba(34,22,14,0.93)', 'rgba(240,192,96,0.78)', 4);
    strokeText(ctx, '出战鸟队（' + r.slots + ' / 6 格）', rx + rw / 2, top + 28, '900 20px "Microsoft YaHei", "Arial Black", sans-serif', '#fff1c2', null, 0);
    // 6 slots 3 cols x 2 rows
    const scw = 114, sch = 96, sgx = 10, sgy = 8, sx0 = rx + 16, sy0 = top + 48;
    for (let i = 0; i < 6; i++) {
      const col = i % 3, row = (i / 3) | 0;
      const x = sx0 + col * (scw + sgx), y = sy0 + row * (sch + sgy);
      const locked = i >= r.slots;
      const b = !locked ? r.birds.find(bb => bb.id === r.loadout[i]) : null;
      rf(ctx, x, y, scw, sch, 12, locked ? 'rgba(70,56,40,0.72)' : 'rgba(255,247,230,0.94)', locked ? 'rgba(160,140,110,0.5)' : 'rgba(240,192,96,0.7)', 3);
      if (locked) {
        strokeText(ctx, '🔒', x + scw / 2, y + 34, '22px Arial, sans-serif', '#d8c49c', null, 0);
        strokeText(ctx, '未解锁', x + scw / 2, y + 60, 'bold 13px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0);
        strokeText(ctx, SLOT_COST[i] + ' 蛋币', x + scw / 2, y + 80, 'bold 12px "Microsoft YaHei", sans-serif', '#ffd47a', null, 0);
      } else if (b) {
        const sn = b.ai ? this._ensureHybridSprite(b) : this._ranchEnsureSprite(b);
        const spr = Bank.getSprite(sn);
        if (spr) { const k2 = Math.min(56 / spr.h, 60 / spr.w); ctx.drawImage(spr.canvas, x + scw / 2 - spr.w * k2 / 2, y + 6, spr.w * k2, spr.h * k2); }
        strokeText(ctx, b.cn, x + scw / 2, y + 68, '900 13px "Microsoft YaHei", sans-serif', '#4a2a0c', null, 0, 'center');
        strokeText(ctx, (b.gender === 'F' ? '♀' : '♂') + ' · ' + (SPECIAL_LABEL[b.specialty] || '无技能'), x + scw / 2, y + 85, 'bold 11px "Microsoft YaHei", sans-serif', b.gender === 'F' ? '#c0407a' : '#1f5fc0', null, 0);
        this.buttons.push({ x: x, y: y, w: scw, h: sch, cb: () => { r.loadout[i] = null; this._ranchSave(); Sound.sfx('menu_back', 0.22); } });
      } else {
        strokeText(ctx, '# ' + (i + 1), x + scw / 2, y + 40, '900 22px "Arial Black", sans-serif', 'rgba(120,80,40,0.45)', null, 0);
        strokeText(ctx, '空位', x + scw / 2, y + 66, 'bold 13px "Microsoft YaHei", sans-serif', 'rgba(120,80,40,0.65)', null, 0);
        strokeText(ctx, '到左侧编队', x + scw / 2, y + 84, 'bold 11px "Microsoft YaHei", sans-serif', 'rgba(120,80,40,0.6)', null, 0);
      }
    }
    // Dave shop row
    const shy = sy0 + 2 * (sch + sgy) + 10;
    rf(ctx, rx + 14, shy, rw - 28, 112, 16, 'rgba(60,36,14,0.72)', 'rgba(255,220,150,0.5)', 3);
    strokeText(ctx, '戴夫商店 · CRAZY DAVE\'S SHOP', rx + rw / 2, shy + 24, '900 17px "Microsoft YaHei", "Arial Black", sans-serif', '#ffd47a', null, 0);
    if (r.slots < 6) {
      const cost = SLOT_COST[r.slots] || 120;
      const can = (r.coins || 0) >= cost;
      const bx2 = rx + 34, by2 = shy + 44, bw2 = rw - 68, bh2 = 48;
      const hov = this._mx >= bx2 && this._mx <= bx2 + bw2 && this._my >= by2 && this._my <= by2 + bh2;
      const bg = can ? (hov ? '#5fce6a' : '#3f9a4a') : '#6a5a48';
      rf(ctx, bx2, by2, bw2, bh2, 14, bg, can ? '#d8ffd8' : 'rgba(255,255,255,0.25)', 3);
      strokeText(ctx, '解锁第 ' + (r.slots + 1) + ' 个鸟队格子  ·  ' + cost + ' 蛋币', bx2 + bw2 / 2, by2 + bh2 / 2 + 1, '900 17px "Microsoft YaHei", sans-serif', can ? '#fffbe8' : '#e0d4c0', can ? null : null, 0);
      if (can) this.buttons.push({ x: bx2, y: by2, w: bw2, h: bh2, cb: () => {
        if ((r.coins || 0) < cost) return;
        r.coins -= cost; r.slots += 1; this._ranchSave(); Sound.sfx('star_1', 0.5);
      } });
      strokeText(ctx, '需 ' + cost + ' 蛋币 · 当前 ' + (r.coins || 0) + ' · 通关 +20~50、孵化 -' + HATCH_FEE, rx + rw / 2, shy + 106, 'bold 11px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0);
    } else {
      strokeText(ctx, '六个鸟队格子已全部解锁！', rx + rw / 2, shy + 62, '900 18px "Microsoft YaHei", sans-serif', '#9bff9b', null, 0);
      strokeText(ctx, '通关赚蛋币 · 孵化花 ' + HATCH_FEE + ' 蛋币', rx + rw / 2, shy + 90, 'bold 13px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0);
    }
    // Dave tips box at bottom of right panel
    const ty2 = shy + 124, th2 = bot - 12 - ty2;
    rf(ctx, rx + 14, ty2, rw - 28, th2, 16, 'rgba(255,247,230,0.94)', 'rgba(120,70,24,0.6)', 3);
    // draw a small official Dave at left bottom of the tip box
    if (window.DaveArt && window.DaveArt.ready && th2 > 80) {
      // keep Dave fully inside the tips box (never overlapping the shop button above)
      const dx2 = rx + 46, dy2 = ty2 + th2 - 6;
      try { window.DaveArt.shadow(ctx, dx2, dy2, 0.18, 0.22); window.DaveArt.draw(ctx, dx2, dy2, 0.18, 'smalltalk', t, {}); } catch (e) {}
      ctx.save();
      ctx.fillStyle = '#4a2c0e'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const tips = [
        '· 每关首次通关按原版顺序送新伙伴（有公母）',
        '· 一公一母不同个体可孵化，子代继承技能/属性/武器',
        '· 小概率变异出「星辉紫鸟」！',
        '· 把鸟编入鸟队并打开「关卡出战」，关卡里即可使用',
        '· 孵化 -' + HATCH_FEE + ' 蛋币，通关 +20~50，去商店买格子'
      ];
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      let ly2 = ty2 + 22;
      for (const ln of tips) { if (ly2 > ty2 + th2 - 8) break; ctx.fillText(ln, rx + 90, ly2, rw - 106); ly2 += 25; }
      ctx.restore();
    } else {
      strokeText(ctx, '通关首次送新伙伴（公/母）· 一公一母可孵化 · 子代继承技能与武器', rx + rw / 2, ty2 + 34, 'bold 13px "Microsoft YaHei", sans-serif', '#5a2f0e', null, 0, 'center');
    }
    // ---------------- reveal overlay (hatched child)
    if (lab.reveal) {
      const rv = lab.reveal, ch = rv.child, k = clamp(rv.t / 0.35, 0, 1), ease = 1 - Math.pow(1 - k, 3);
      ctx.save();
      ctx.fillStyle = 'rgba(8,6,18,' + (0.62 * k) + ')'; ctx.fillRect(0, 0, W, H);
      for (const c of rv.confetti) {
        ctx.save(); ctx.globalAlpha = Math.min(1, c.life * 2); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.col; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore();
      }
      ctx.translate(W / 2, H / 2); const pk = 0.84 + 0.16 * ease; ctx.scale(pk, pk); ctx.translate(-W / 2, -H / 2);
      const pw2 = 620, ph2 = 430, px2 = W / 2 - pw2 / 2, py2 = H / 2 - ph2 / 2 - 8;
      rf(ctx, px2 + 8, py2 + 10, pw2, ph2, 26, 'rgba(0,0,0,0.4)', null, 0);
      rf(ctx, px2, py2, pw2, ph2, 26, '#3a2452', ch.mutate ? '#ffd23a' : '#c890e8', 6);
      rf(ctx, px2 + 16, py2 + 16, pw2 - 32, ph2 - 32, 18, 'rgba(255,247,230,0.97)', 'rgba(110,70,25,0.55)', 3);
      // sprite
      const sn = this._ensureHybridSprite(ch);
      const spr = Bank.getSprite(sn);
      if (spr) { const sc = Math.min(220 / spr.h, 220 / spr.w); ctx.drawImage(spr.canvas, px2 + 48, py2 + 70, spr.w * sc, spr.h * sc); }
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.font = '900 15px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#b06a24';
      ctx.fillText('孵 化 成 功 · NEW HATCHLING', px2 + 292, py2 + 56);
      ctx.font = '900 34px "Microsoft YaHei", "Arial Black", sans-serif'; ctx.fillStyle = '#4a2a0c';
      ctx.fillText(ch.cn, px2 + 292, py2 + 96, 300);
      ctx.font = '900 16px "Arial Black", sans-serif'; ctx.fillStyle = '#a36a2a';
      ctx.fillText(ch.en, px2 + 292, py2 + 126, 300);
      ctx.font = '900 22px "Microsoft YaHei", sans-serif'; ctx.fillStyle = ch.gender === 'F' ? '#e0408a' : '#1f5fc0';
      ctx.fillText((ch.gender === 'F' ? '♀ 母鸟' : '♂ 公鸟') + '  ·  第 ' + ch.gen + ' 代' + (ch.mutate ? '  ·  ★ 变异' : ''), px2 + 292, py2 + 164);
      ctx.font = '900 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#5a2f0e';
      ctx.fillText('必杀技：' + (SPECIAL_LABEL[ch.specialty] || '无必杀'), px2 + 292, py2 + 200);
      ctx.fillText('武器：' + (WEAPONS.find(w => w[0] === ch.weapon) || ['', '无武器'])[1], px2 + 292, py2 + 230);
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6a4a22';
      ctx.fillText('体型 ' + ch.radius + ' · 重量 ' + ch.density + ' · 父母：' + ch.parents.pa.cn + ' × ' + ch.parents.pb.cn, px2 + 292, py2 + 262, 300);
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a5a2a';
      const dl = wrap(ctx, ch.desc, 300);
      dl.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, px2 + 292, py2 + 292 + i * 20));
      ctx.restore();
      // buttons: 去试玩 / 收下
      const b1x = px2 + 60, b1y = py2 + ph2 - 78, b1w = 220, b1h = 46;
      rf(ctx, b1x, b1y, b1w, b1h, 14, '#e07a1c', '#4a2408', 3);
      strokeText(ctx, '立刻去关卡试玩 ▶', b1x + b1w / 2, b1y + b1h / 2 + 1, '900 17px "Microsoft YaHei", sans-serif', '#fffbe8', null, 0);
      this.buttons.push({ x: b1x, y: b1y, w: b1w, h: b1h, cb: () => { const hy = rv.child; lab.reveal = null; Sound.sfx('menu_select', 0.35); this._startHybridTrial(hy); } });
      const b2x = px2 + 340, b2y = b1y, b2w = 220, b2h = 46;
      rf(ctx, b2x, b2y, b2w, b2h, 14, '#3f9a4a', '#1e4a24', 3);
      strokeText(ctx, '收入鸟舍 ✔', b2x + b2w / 2, b2y + b2h / 2 + 1, '900 17px "Microsoft YaHei", sans-serif', '#fffbe8', null, 0);
      this.buttons.push({ x: b2x, y: b2y, w: b2w, h: b2h, cb: () => { lab.reveal = null; Sound.sfx('menu_select', 0.35); } });
      ctx.restore();
      this.buttons = [this.buttons[this.buttons.length - 2], this.buttons[this.buttons.length - 1]];
    }
  };

  /* ---------------------------------------------------------------- lobby: team toggle pill on top bar */
  const _rev8HubLobby = App.prototype._drawLobby;
  App.prototype._drawLobby = function (ctx) {
    _rev8HubLobby.call(this, ctx);
    try {
      const r = this._ranchLoad();
      const on = !!r.useTeam;
      const x = 640, y = 16, w = 184, h = 38;
      const hov = this._mx >= x && this._mx <= x + w && this._my >= y && this._my <= y + h;
      rf(ctx, x, y, w, h, 19, on ? '#3f9a4a' : (hov ? '#8a5a2a' : 'rgba(60,38,20,0.9)'), on ? '#c8ffd0' : 'rgba(255,220,150,0.55)', 3);
      strokeText(ctx, '关卡鸟队：' + (on ? '开启' : '原版') + ' · 蛋币 ' + (r.coins || 0), x + w / 2, y + h / 2 + 1, '900 14px "Microsoft YaHei", Arial, sans-serif', '#fff8e6', null, 0);
      this.buttons.push({ x: x, y: y, w: w, h: h, cb: () => { r.useTeam = !r.useTeam; this._ranchSave(); Sound.sfx('menu_select', 0.3); } });
    } catch (e) {}
  };

})();
