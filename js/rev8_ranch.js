/* REV8 Ranch — bird collection & gender, official-part hybrid breeding, loadout (3 slots, buy more from Dave's shop),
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

  /* ---------------------------------------------------------------- hybrid / original / pig art tables — all AI-generated (assets/hybrids, assets/pigs) */
  const F1_ARTS = {
    h_red_yellow: { cn: '红冠黄鸟', en: 'FLARE CHICK', fam: ['red', 'yellow'], path: 'assets/hybrids/h_red_yellow.png', desc: '红鸟的圆滚身形配上一簇金黄羽冠与尾羽，脾气火爆，冲刺时像一团火球。' },
    h_red_blue: { cn: '蓝羽红鸟', en: 'SKYBLAZE', fam: ['red', 'blue'], path: 'assets/hybrids/h_red_blue.png', desc: '红鸟的底子长出冰蓝色羽冠与尾羽，兼具力量与灵动。' },
    h_yellow_blue: { cn: '飞镖蓝鸟', en: 'ZIPDART', fam: ['yellow', 'blue'], path: 'assets/hybrids/h_yellow_blue.png', desc: '黄鸟的流线身形披上蓝色羽冠与尾羽，速度感十足。' },
    h_black_white: { cn: '白腹炸弹鸟', en: 'SNOWBOMB', fam: ['black', 'white'], path: 'assets/hybrids/h_black_white.png', desc: '炸弹黑的圆身配上雪白肚皮与白色羽冠，爆炸前会先闪一下白光。' },
    h_red_black: { cn: '烈焰黑鸟', en: 'CINDERBOMB', fam: ['red', 'black'], path: 'assets/hybrids/h_red_black.png', desc: '红鸟染上黑曜石般的羽冠与尾羽，撞击时带着焦糊味。' },
    h_yellow_white: { cn: '奶油蛋鸟', en: 'CUSTARD', fam: ['yellow', 'white'], path: 'assets/hybrids/h_yellow_white.png', desc: '黄鸟配奶油白肚皮和白色羽冠，看起来软乎乎，冲起来一点不含糊。' },
    h_green_red: { cn: '绿腹红鸟', en: 'BERRYBACK', fam: ['green', 'red'], path: 'assets/hybrids/h_green_red.png', desc: '回旋鸟的翠绿身形配上红色肚皮与羽冠，掉头时甩出一道红色残影。' },
    h_pink_blue: { cn: '粉蓝淑女鸟', en: 'BUBBLEBELLE', fam: ['pink', 'blue'], path: 'assets/hybrids/h_pink_blue.png', desc: '粉鸟的圆脸配上冰蓝羽冠与尾羽，优雅又带一点小脾气。' },
    h_orange_green: { cn: '橙叶鸟', en: 'LEAFPUFF', fam: ['orange', 'green'], path: 'assets/hybrids/h_orange_green.png', desc: '橙鸟鼓起气来像一颗小橘子，头顶和尾巴却是嫩绿的叶片。' },
    h_purple_star: { cn: '星辉紫鸟', en: 'STARLING', fam: ['purple'], path: 'assets/hybrids/h_purple_star.png', desc: '极其稀有的星辉变异体，紫色身躯顶着青蓝色星芒羽冠，浑身散发微光。' }
  };
  /* 杂交二代（F2）觉醒形态：每种 F1 杂交鸟都有专属二代立绘 */
  const F2_ARTS = {
    f2_red_yellow: { cn: '炎阳金翅鸟', en: 'SOLAR CREST', base: 'h_red_yellow', fam: ['red', 'yellow'], path: 'assets/hybrids/f2_red_yellow.png', desc: '红冠黄鸟觉醒后的二代形态：金红双翼完全展开，胸口浮现太阳纹章，撞击时像一轮小太阳。' },
    f2_red_blue: { cn: '苍穹赤翼鸟', en: 'SKY TITAN', base: 'h_red_blue', fam: ['red', 'blue'], path: 'assets/hybrids/f2_red_blue.png', desc: '蓝羽红鸟觉醒后的二代形态：一对苍穹蓝翼与闪电状羽冠，兼具红鸟的蛮力与蓝鸟的灵动。' },
    f2_yellow_blue: { cn: '雷霆飞梭鸟', en: 'THUNDER DART', base: 'h_yellow_blue', fam: ['yellow', 'blue'], path: 'assets/hybrids/f2_yellow_blue.png', desc: '飞镖蓝鸟觉醒后的二代形态：蓝色闪电羽冠噼啪作响，俯冲速度像一道雷光。' },
    f2_black_white: { cn: '极地爆裂鸟', en: 'FROST BOMBER', base: 'h_black_white', fam: ['black', 'white'], path: 'assets/hybrids/f2_black_white.png', desc: '白腹炸弹鸟觉醒后的二代形态：白色冰晶羽冠与冰甲肚皮，引爆时带出极地寒气。' },
    f2_red_black: { cn: '熔岩狱火鸟', en: 'MAGMA CINDER', base: 'h_red_black', fam: ['red', 'black'], path: 'assets/hybrids/f2_red_black.png', desc: '烈焰黑鸟觉醒后的二代形态：黑色曜石羽冠下，肚皮上的熔岩裂纹隐隐发亮。' },
    f2_yellow_white: { cn: '圣光布丁鸟', en: 'HALO CUSTARD', base: 'h_yellow_white', fam: ['yellow', 'white'], path: 'assets/hybrids/f2_yellow_white.png', desc: '奶油蛋鸟觉醒后的二代形态：头顶金色光环、背生白色小翼，冲起来却依旧毫不含糊。' },
    f2_green_red: { cn: '绯刃回旋鸟', en: 'CRIMSON HAL', base: 'h_green_red', fam: ['green', 'red'], path: 'assets/hybrids/f2_green_red.png', desc: '绿腹红鸟觉醒后的二代形态：红色刃状羽冠与双尾羽，掉头时甩出两道绯红刃光。' },
    f2_pink_blue: { cn: '星梦泡泡鸟', en: 'DREAM BELLE', base: 'h_pink_blue', fam: ['pink', 'blue'], path: 'assets/hybrids/f2_pink_blue.png', desc: '粉蓝淑女鸟觉醒后的二代形态：冰蓝色泡泡大翼与星心点缀，优雅地托起整片战场。' },
    f2_orange_green: { cn: '森罗橙焰鸟', en: 'BLOOM PUFFER', base: 'h_orange_green', fam: ['orange', 'green'], path: 'assets/hybrids/f2_orange_green.png', desc: '橙叶鸟觉醒后的二代形态：头顶叶冠开出小花，鼓起气来像一座会开花的小火山。' },
    f2_purple_star: { cn: '银河星王鸟', en: 'GALAXY STARLING', base: 'h_purple_star', fam: ['purple'], path: 'assets/hybrids/f2_purple_star.png', desc: '星辉紫鸟觉醒后的二代形态：星冠、星翼与星座纹路，是极其稀有的星辉变异二代。' }
  };
  /* 原创原始鸟（AI 立绘 + 全新必杀技），与原版鸟一起可抽卡、可杂交 */
  const NEW_BIRD_ARTS = {
    nb_cyan: { cn: '青鸟·青岚', en: 'GALE', spKey: 'CyanBird', color: '#2ec4b6', fam: 'cyan', specialty: 'GALE', stats: [3, 2, 4, 4], path: 'assets/hybrids/nb_cyan.png', desc: '风之谷来的青鸟：点击释放横向风刃，推切一整条直线上的方块与猪。' },
    nb_violet: { cn: '紫鸟·紫电', en: 'VIOLET', spKey: 'VioletBird', color: '#8e5cf0', fam: 'violet', specialty: 'CHAIN', stats: [2, 2, 4, 4], path: 'assets/hybrids/nb_violet.png', desc: '带电的紫鸟：点击放出连锁闪电，自动跳劈附近最多 4 个目标。' },
    nb_gold: { cn: '金鸟·金羽', en: 'AURUM', spKey: 'GoldBird', color: '#f5c542', fam: 'gold', specialty: 'QUAKE', stats: [5, 5, 5, 2], path: 'assets/hybrids/nb_gold.png', desc: '披着金甲的重量级选手：点击砸出黄金震击，把范围内目标掀飞并震裂。' },
    nb_silver: { cn: '银鸟·银铃', en: 'CHIME', spKey: 'SilverBird', color: '#c8d4e0', fam: 'silver', specialty: 'HOMING', stats: [2, 2, 4, 4], path: 'assets/hybrids/nb_silver.png', desc: '银羽如铃的追踪者：点击射出 3 支追踪羽箭，自动锁定最近的 3 个目标。' }
  };
  /* 捣蛋猪强化形态（AI 立绘 + 关卡内强化特性） */
  const PIG_ARTS = {
    pig_armor: { cn: '铁盔将军猪', en: 'IRONCLAD PIG', trait: 'armor', traitCn: '铁壁', path: 'assets/pigs/pig_armor.png', desc: '披着铆钉铁盔的重装猪将军：减伤 25%，生命再 +25%。' },
    pig_shield: { cn: '盾卫猪', en: 'SHIELD PIG', trait: 'shield', traitCn: '盾卫', path: 'assets/pigs/pig_shield.png', desc: '举着铁边木盾的盾卫：防御大幅提升，普通撞击很难打动它。' },
    pig_berserk: { cn: '狂战猪', en: 'BERSERK PIG', trait: 'berserk', traitCn: '狂战', path: 'assets/pigs/pig_berserk.png', desc: '绑着红头巾的狂战猪：生命 +50%，体重更大、更难被撞飞。' },
    pig_king: { cn: '泰坦猪王', en: 'TITAN KING', trait: 'king', traitCn: '猪王', path: 'assets/pigs/pig_king.png', desc: '披着王袍的泰坦猪王：生命 +80%、防御 +10，是强化后最硬的首领。' }
  };
  const ART_TABLE = Object.assign({}, F1_ARTS, F2_ARTS, NEW_BIRD_ARTS, PIG_ARTS);
  const HYBRID_ARTS = F1_ARTS;
  const HYBRID_KEYS = Object.keys(F1_ARTS);
  const F2_KEYS = Object.keys(F2_ARTS);
  const F1_TO_F2 = {};
  for (const k of F2_KEYS) F1_TO_F2[F2_ARTS[k].base] = k;
  const FAMILY_CN = { red: '红鸟系', yellow: '黄鸟系', blue: '蓝鸟系', black: '黑鸟系', white: '白鸟系', green: '回旋鸟系', pink: '粉鸟系', orange: '橙鸟系', purple: '星辉变异', cyan: '青鸟系', violet: '紫鸟系', gold: '金鸟系', silver: '银鸟系' };
  /* AI art loader for every custom sprite (F1/F2 hybrids, new original birds, enhanced pigs). Falls back to part-splicing until loaded. */
  const HybridArt = {
    imgs: {}, ready: false, loading: null,
    load() {
      if (this.loading) return this.loading;
      const keys = Object.keys(ART_TABLE);
      this.loading = Promise.all(keys.map(k => new Promise(res => {
        const im = new Image();
        im.onload = () => { this.imgs[k] = im; res(); };
        im.onerror = () => { res(); };
        im.src = ART_TABLE[k].path;
      }))).then(() => { this.ready = true; });
      return this.loading;
    }
  };
  HybridArt.load();
  window.HybridArt = HybridArt;
  window.HYB_ART_TABLE = ART_TABLE;
  window.HYB_HYBRID_ARTS = F1_ARTS;
  window.HYB_HYBRID_KEYS = HYBRID_KEYS;
  window.HYB_F1_ARTS = F1_ARTS;
  window.HYB_F2_ARTS = F2_ARTS;
  window.HYB_F2_KEYS = F2_KEYS;
  window.HYB_NEW_BIRD_ARTS = NEW_BIRD_ARTS;
  window.HYB_PIG_ARTS = PIG_ARTS;
  window.HYB_FAMILY_CN = FAMILY_CN;

  /* ---------------------------------------------------------------- official-part hybrid art
     Every species' official sprite is pre-split into clean layers (body / eyes / brows / beak / tail)
     stored in assets/bird_parts/ (manifest: window.HYB_PARTS in assets/bird_parts/parts.js).
     A hybrid uses the mother's clean body as the base, recolours it toward the parents' colour mix,
     then fits the father's brows, eyes, beak and tail onto the mother's matching feature boxes. */
  const HybridParts = {
    imgs: {}, ready: false, loading: null,
    load() {
      if (this.loading) return this.loading;
      const P = window.HYB_PARTS || {};
      const jobs = [];
      for (const sp in P) {
        const e = P[sp]; this.imgs[sp] = {};
        for (const part of ['body', 'full', 'eyes', 'brows', 'beak', 'tail']) {
          const info = part === 'body' ? { png: e.bodyPng } : (part === 'full' ? { png: e.fullPng } : e[part]);
          if (!info || !info.png) continue;
          const file = 'assets/bird_parts/' + sp + '/' + info.png;
          jobs.push(new Promise((resolve) => {
            const im = new Image();
            im.onload = () => { this.imgs[sp][part] = im; resolve(); };
            im.onerror = () => { resolve(); };
            im.src = file;
          }));
        }
      }
      this.loading = Promise.all(jobs).then(() => { this.ready = true; });
      return this.loading;
    }
  };
  HybridParts.load();
  window.HybridParts = HybridParts;
  /* Blend the mother's body colour toward the father's (near-grey birds contribute mostly brightness). */
  function hybTintColor(maKey, faKey, mutate) {
    if (mutate) return [140, 86, 235];
    const P = window.HYB_PARTS || {};
    const mc = hexRgb((P[maKey] && P[maKey].color) || '#e8402a');
    const fc = hexRgb((P[faKey] && P[faKey].color) || '#f4c21a');
    const sat = c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
    let wf = 0.46;
    if (sat(fc) < 46) wf = 0.22;
    if (sat(mc) < 46) wf = 0.72;
    const out = [0, 1, 2].map(i => Math.round(mc[i] * (1 - wf) + fc[i] * wf));
    if (sat(mc) >= 46 && sat(fc) >= 46) {
      const mx = Math.max(out[0], out[1], out[2]), mn = Math.min(out[0], out[1], out[2]);
      if (mx - mn < 95) { const k = 95 / Math.max(1, mx - mn); for (let i = 0; i < 3; i++) out[i] = Math.round(clamp(mx - (mx - out[i]) * k, 0, 255)); }
    }
    return out;
  }
  function hybSilhouette(img, tint) {
    const c = document.createElement('canvas'); c.width = 240; c.height = 240; const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgb(' + tint.join(',') + ')';
    g.fillRect(0, 0, 240, 240);
    return c;
  }
  function hybDrawPart(g, spKey, partName, destBox, opts) {
    opts = opts || {};
    const P = window.HYB_PARTS || {};
    const fe = P[spKey] && P[spKey][partName];
    const im = HybridParts.imgs[spKey] && HybridParts.imgs[spKey][partName];
    if (!fe || !im || !fe.bbox) return false;
    const fx = fe.bbox[0], fy = fe.bbox[1], fw = fe.bbox[2], fh = fe.bbox[3];
    let k = Math.min(destBox[2] / fw, destBox[3] / fh);
    if (opts.scale) k *= opts.scale;
    const dw = fw * k, dh = fh * k;
    let x = destBox[0] + (destBox[2] - dw) / 2;
    let y = destBox[1] + (destBox[3] - dh) / 2;
    if (opts.alignH === 'left') x = destBox[0];
    if (opts.alignH === 'right') x = destBox[0] + destBox[2] - dw;
    if (opts.alignV === 'top') y = destBox[1];
    if (opts.alignV === 'bottom') y = destBox[1] + destBox[3] - dh;
    // 部件 PNG 统一保存在 240×240 画布中，必须按 bbox 作为源矩形取样；
    // 旧实现把整张画布缩放进 bbox，导致五官被缩成小点并错位。
    const sx = clamp(fx, 0, im.width), sy = clamp(fy, 0, im.height);
    const sw = Math.min(fw, im.width - sx), sh = Math.min(fh, im.height - sy);
    if (sw <= 0 || sh <= 0) return false;
    g.drawImage(im, sx, sy, sw, sh, x, y, dw, dh);
    return true;
  }
  const FAMILY = {
    RedBird: 'red', RedBigBird: 'red', YellowBird: 'yellow', LaserBird: 'yellow', BirdQuiGon: 'yellow',
    SmallBlueBird: 'blue', BirdR2D2: 'blue', BlackBird: 'black', IceBird: 'black', BasicBird2: 'white', Bird3CPO: 'white',
    BoomerangBird: 'green', BirdYoda: 'green', PinkBird: 'pink', GlobeBird: 'orange',
    CyanBird: 'cyan', VioletBird: 'violet', GoldBird: 'gold', SilverBird: 'silver'
  };
  const FAMILY_ALIAS = { cyan: 'blue', violet: 'pink', gold: 'yellow', silver: 'white' };
  function normFam(f) { return FAMILY_ALIAS[f] || f; }
  const AI_PAIR = {
    'red|yellow': 'h_red_yellow', 'red|blue': 'h_red_blue', 'yellow|blue': 'h_yellow_blue', 'black|white': 'h_black_white',
    'red|black': 'h_red_black', 'yellow|white': 'h_yellow_white', 'green|red': 'h_green_red', 'red|green': 'h_green_red',
    'pink|blue': 'h_pink_blue', 'pink|red': 'h_pink_blue', 'blue|pink': 'h_pink_blue', 'orange|green': 'h_orange_green',
    'green|orange': 'h_orange_green', 'orange|yellow': 'h_orange_green', 'white|black': 'h_black_white'
  };
  function pickAIArt(fa, fb, mutate) {
    if (mutate) return 'h_purple_star';
    fa = normFam(fa); fb = normFam(fb);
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
    if (sp && sp.fam) return sp.fam;
    return 'red';
  }
  function specialCodeFromAbility(txt, fallback) {
    const s = String(txt || '');
    if (/无必杀/.test(s)) return '';
    if (/风刃/.test(s)) return 'GALE';
    if (/连锁闪电|闪电链/.test(s)) return 'CHAIN';
    if (/黄金震击|震击/.test(s)) return 'QUAKE';
    if (/追踪羽箭|追踪/.test(s)) return 'HOMING';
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
  const SPECIAL_LABEL = { BOMB: '爆炸', BOOST: '冲刺', CLUSTER_BOMB: '分身', GRENADE: '蛋雷', BOOMERANG: '回旋', BUBBLES: '泡泡', PUFFER: '充气爆破', GLOBE: '充气爆破', SOUND: '战吼冲击', LASER: '雷射冲刺', GALE: '风刃', CHAIN: '连锁闪电', QUAKE: '黄金震击', HOMING: '追踪羽箭', '': '无必杀' };
  const WEAPONS = [['none', '无武器'], ['hammer', '木槌'], ['bomb', '炸弹'], ['laser', '激光枪'], ['boomerang', '回旋镖'], ['shield', '护盾']];
  /* 喂食系统（孵化基地 ③ 喂食）：无厘头食物，直观改变小鸟属性 / 技能 / 弹道 */
  const FOODS = [
    { id: 'skill', cn: '换技糖', sym: '换', sub: '随机改必杀技', cost: 15, color: '#c89bff', desc: '随机换成另一个不同的必杀技' },
    { id: 'slim', cn: '减肥药', sym: '瘦', sub: '体型↓ 重量↓', cost: 10, color: '#8fd0ff', desc: '体型 -10%、重量 -15%（最多 3 次）' },
    { id: 'fat', cn: '大力汉堡', sym: '壮', sub: '体型↑ 重量↑', cost: 10, color: '#ffb45a', desc: '体型 +12%、重量 +15%（最多 3 次）' },
    { id: 'drunk', cn: '二锅头', sym: '酒', sub: '醉酒乱飞', cost: 8, color: '#ff7a6a', desc: '飞行时左右摇摆，弹道变成乱晃波浪（可叠加）' },
    { id: 'bounce', cn: '跳跳糖', sym: '弹', sub: '弹性↑', cost: 10, color: '#9bff9b', desc: '弹力 +0.16，最多叠 3 次' }
  ];
  const SKILL_SWAP_POOL = ['BOOST', 'BOMB', 'CLUSTER_BOMB', 'SOUND', 'LASER', 'GLOBE', 'GALE', 'CHAIN', 'QUAKE', 'HOMING'];
  window.HYB_SPECIAL_LABEL = SPECIAL_LABEL;
  window.HYB_WEAPON_LABEL = {}; WEAPONS.forEach(w => { window.HYB_WEAPON_LABEL[w[0]] = w[1]; });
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
  /* draw a BIRD_SPECIES form: new original birds use AI art (form.ai), classic forms use the official sprite */
  App.prototype._drawFormArt = function (ctx, form, cx, cy, w, h, ang) {
    if (!form) return false;
    const artKey = form.ai;
    const im = artKey && window.HybridArt && window.HybridArt.imgs && window.HybridArt.imgs[artKey];
    if (im) {
      ctx.save();
      ctx.translate(cx, cy); if (ang) ctx.rotate(ang);
      const k = Math.min(w / im.width, h / im.height);
      ctx.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k);
      ctx.restore();
      return true;
    }
    if (this._codexArt && form.sprite) { this._codexArt(ctx, form.kind, form.sprite, cx, cy, w, h, ang || 0); return true; }
    return false;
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
      v: 4, birds: [], loadout: [], slots: 3, coins: 40, useTeam: false, collection: {}, nextId: 1,
      stats: { unlocked: 0, hatched: 0, released: 0 }, cards: {}, discovered: {}, hybridLog: [], bestStars: {}
    }, data || {});
    if (!Array.isArray(r.birds)) r.birds = [];
    if (!Array.isArray(r.loadout)) r.loadout = [];
    r.loadout = r.loadout.slice(0, 6);
    while (r.loadout.length < 6) r.loadout.push(null);
    r.slots = clamp(r.slots || 3, 3, 6);
    if (!r.cards || typeof r.cards !== 'object') r.cards = {};
    if (!r.discovered || typeof r.discovered !== 'object') r.discovered = {};
    if (!Array.isArray(r.hybridLog)) r.hybridLog = [];
    if (!r.bestStars || typeof r.bestStars !== 'object') r.bestStars = {};
    r.stats = Object.assign({ unlocked: 0, hatched: 0, released: 0 }, r.stats || {});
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
    // migrate existing birds into the card album / hybrid discovery log / star records (old saves keep working)
    let dirty = false;
    for (const b of r.birds) {
      const hyb = isHybridBird(b);
      if (b.stars === undefined) { b.stars = hyb ? Math.min(2, Math.max(1, b.gen || 1)) : 1; dirty = true; }
      if (b.tier === undefined) { b.tier = hyb ? Math.min(2, Math.max(1, b.gen || 1)) : 0; dirty = true; }
      if (!Array.isArray(b.anc)) { b.anc = b.specialty ? [b.specialty] : []; dirty = true; }
      if (hyb) {
        if (!r.discovered[b.ai]) { r.discovered[b.ai] = { count: 1, first: b.born || Date.now() }; dirty = true; }
        if (!r.hybridLog.some(e => e.id === b.id)) {
          r.hybridLog.push({ id: b.id, ai: b.ai, cn: b.cn, en: b.en, gender: b.gender, gen: b.gen || 1, stars: b.stars || 1, mutate: !!b.mutate, breedMode: b.breedMode || 'O×O', parents: b.parents || null, born: b.born || Date.now(), released: false, weapon: b.weapon || 'none', specialty: b.specialty || '' });
          dirty = true;
        }
      } else if (b.sp) {
        const bs = r.bestStars[b.sp] || 0;
        if ((b.stars || 1) > bs) { r.bestStars[b.sp] = b.stars || 1; dirty = true; }
        if (!b.starter && !b.ai && !r.cards[b.sp]) {
          // starter pair are free companions, not cards — the first clear of a matching level still unlocks their card
          r.cards[b.sp] = { unlocked: true, count: 1, firstLevel: b.fromLevel || '既有伙伴' };
          dirty = true;
        }
      }
    }
    if (dirty) this._ranchSave();
    // make sure sprites exist for all owned birds
    for (const b of r.birds) { try { this._ranchEnsureSprite(b); } catch (e) {} }
    return r;
  };
  App.prototype._ranchSave = function () {
    if (!this.ranch) return;
    try {
      const r = this.ranch;
      localStorage.setItem(RANCH_KEY, JSON.stringify({
        v: 4, birds: r.birds, loadout: r.loadout, slots: r.slots, coins: r.coins, useTeam: r.useTeam,
        collection: r.collection, nextId: r.nextId, starterGiven: true, stats: r.stats,
        cards: r.cards || {}, discovered: r.discovered || {}, hybridLog: r.hybridLog || [], bestStars: r.bestStars || {}
      }));
    } catch (e) {}
  };
  /* release a bird back to the wild: frees the aviary slot / team slot and pays egg coins; codex records stay */
  App.prototype._ranchReleaseCoins = function (b) { return 10 + Math.max(0, (b && b.gen) || 0) * 5 + Math.max(0, ((b && b.stars) || 1) - 1) * 3; };
  App.prototype._ranchReleaseBird = function (id) {
    const r = this._ranchLoad(), lab = this.lab;
    const idx = r.birds.findIndex(b => b.id === id);
    if (idx < 0) return null;
    if (r.birds.length <= 1) { if (lab) lab.msg = '鸟舍里至少要留下一只小鸟哦！'; return null; }
    const b = r.birds[idx];
    const gain = this._ranchReleaseCoins(b);
    r.birds.splice(idx, 1);
    for (let i = 0; i < r.loadout.length; i++) if (r.loadout[i] === id) r.loadout[i] = null;
    if (lab) { if (lab.pa === id) lab.pa = null; if (lab.pb === id) lab.pb = null; if (lab.sel === id) lab.sel = null; if (lab.releaseAsk === id) lab.releaseAsk = null; }
    r.coins = (r.coins || 0) + gain;
    r.stats = r.stats || { unlocked: 0, hatched: 0, released: 0 };
    r.stats.released = (r.stats.released || 0) + 1;
    const le = (r.hybridLog || []).find(e => e.id === id);
    if (le) { le.released = true; le.releasedAt = Date.now(); }
    this._ranchSave();
    return { bird: b, gain: gain };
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
    const spec = info.specialty !== undefined && info.specialty !== '' ? info.specialty : specialCodeFromAbility(form.ability);
    const artKey = form.ai || null;
    const b = Object.assign({
      id: this._ranchNewId(), sp: spKey, speciesKey: spKey, cn: sp.cn, en: sp.en, gender: gender === 'F' ? 'F' : 'M',
      gen: 0, tier: 0, stars: 1, ai: artKey, weapon: 'none', fam: fam, kind: form.kind, sprite: info.sprite || form.sprite,
      specialty: spec, anc: spec ? [spec] : [],
      formVer: form.v, desc: form.desc,
      radius: Math.round((0.56 + (stats[0] || 3) * 0.2) * 100) / 100,
      density: Math.round((3.5 + (stats[1] || 3) * 1.5) * 10) / 10,
      trailRgb: hexRgb(sp.color), parents: null, _sig: ''
    }, extra || {});
    b._sig = (b.ai ? 'h:' + b.ai : 's:' + b.kind + ':' + b.sprite) + ':' + b.weapon;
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
    // AI-generated art (F1/F2 hybrids, new original birds) — preferred for every custom bird
    let artKey = hyb && hyb.ai && ART_TABLE[hyb.ai] ? hyb.ai : null;
    if (!artKey && hyb) {
      const fa0 = hyb.fa || hyb.pa || 'YellowBird', ma0 = hyb.ma || hyb.pb || hyb.sp || 'RedBird';
      artKey = pickAIArt(FAMILY[fa0] || hyb.fam || 'yellow', FAMILY[ma0] || 'red', !!hyb.mutate);
    }
    const aiImg = artKey ? HybridArt.imgs[artKey] : null;
    if (aiImg) {
      g.save();
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.beginPath(); g.ellipse(120, 216, 58, 10, 0, 0, 6.2832); g.fill();
      if (artKey === 'h_purple_star' || artKey === 'f2_purple_star') {
        const rg = g.createRadialGradient(120, 120, 30, 120, 120, 116);
        rg.addColorStop(0, 'rgba(178,120,255,0.34)'); rg.addColorStop(0.65, 'rgba(140,90,235,0.18)'); rg.addColorStop(1, 'rgba(120,70,220,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(120, 120, 116, 0, 6.2832); g.fill();
      } else if (F2_ARTS[artKey]) {
        const rg = g.createRadialGradient(120, 120, 26, 120, 120, 116);
        rg.addColorStop(0, 'rgba(255,225,140,0.30)'); rg.addColorStop(0.7, 'rgba(255,180,80,0.12)'); rg.addColorStop(1, 'rgba(255,160,60,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(120, 120, 116, 0, 6.2832); g.fill();
      }
      const k = Math.min(226 / aiImg.width, 226 / aiImg.height);
      const dw = aiImg.width * k, dh = aiImg.height * k;
      g.drawImage(aiImg, 120 - dw / 2, 118 - dh / 2, dw, dh);
      g.restore();
      if (hyb.weapon && hyb.weapon !== 'none' && this._drawLabWeapon) {
        try { this._drawLabWeapon(g, hyb.weapon, 204, 198, 0.78); } catch (e) {}
      }
      return c;
    }
    const P = window.HYB_PARTS || {};
    let ma = hyb.ma || hyb.pb || hyb.sp || 'RedBird';
    let fa = hyb.fa || hyb.pa || 'YellowBird';
    if (!P[ma]) ma = 'RedBird';
    if (!P[fa]) fa = 'YellowBird';
    const mutate = !!hyb.mutate || hyb.ai === 'h_purple_star';
    const tint = hybTintColor(ma, fa, mutate);
    if (mutate) {
      const rg = g.createRadialGradient(120, 120, 30, 120, 120, 114);
      rg.addColorStop(0, 'rgba(178,120,255,0.58)'); rg.addColorStop(0.6, 'rgba(140,90,235,0.34)'); rg.addColorStop(1, 'rgba(120,70,220,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(120, 120, 114, 0, 6.2832); g.fill();
    } else {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.beginPath(); g.ellipse(120, 216, 56, 10, 0, 0, 6.2832); g.fill();
    }
    const mP = P[ma] || {}, fP = P[fa] || {};
    const mImgs = HybridParts.imgs[ma] || {}, fImgs = HybridParts.imgs[fa] || {};
    if (ma === fa) {
      // same-species pairing: keep the official full sprite (tinted if mutated)
      const full = mImgs.full || mImgs.body;
      if (full) {
        g.drawImage(full, 0, 0);
        if (mutate) {
          const tc = hybSilhouette(full, tint);
          g.save(); g.globalCompositeOperation = 'color'; g.globalAlpha = 0.9; g.drawImage(tc, 0, 0); g.restore();
        }
      }
    } else {
      // 1) father's tail / crest sits behind the mother's body, fitted to her tail area
      if (fP.tail && mP.tail) {
        const tb = mP.tail.bbox;
        const dx = tb[0] + tb[2] / 2 - 120, dy = tb[1] + tb[3] / 2 - 120, dl = Math.hypot(dx, dy) || 1;
        const box = [tb[0] + dx / dl * 8, tb[1] + dy / dl * 8, tb[2], tb[3]];
        hybDrawPart(g, fa, 'tail', box, { scale: 1.04 });
      }
      // 2) mother's clean body as the base, hue-shifted toward the parental colour mix
      const body = mImgs.body || mImgs.full;
      if (body) {
        g.drawImage(body, 0, 0);
        const tc = hybSilhouette(body, tint);
        g.save(); g.globalCompositeOperation = 'color'; g.globalAlpha = 0.9; g.drawImage(tc, 0, 0); g.restore();
      }
      // 3) father's eyes (with pupils) fitted into the mother's eye area
      const mE = (mP.eyes && mP.eyes.bbox) || [110, 100, 90, 45];
      hybDrawPart(g, fa, 'eyes', mE);
      // 4) father's eyebrows fitted above the eyes (fall back to the mother's own brows)
      let browBox;
      if (mP.brows && mP.brows.bbox && !mutate) browBox = mP.brows.bbox;
      else browBox = [mE[0] - 4, mE[1] - Math.max(12, mE[3] * 0.5), mE[2] + 8, Math.max(12, mE[3] * 0.42)];
      let browsDrawn = false;
      if (mP.brows && mP.brows.bbox) browsDrawn = hybDrawPart(g, fa, 'brows', browBox, { alignV: 'bottom', scale: 1.02 });
      else browsDrawn = hybDrawPart(g, fa, 'brows', browBox, { alignV: 'bottom', scale: 1.02 });
      if (!browsDrawn && mP.brows && mImgs.brows) hybDrawPart(g, ma, 'brows', browBox, { alignV: 'bottom', scale: 1.02 });
      // 5) father's beak aligned by both beaks' attachment points, scaled to the mother's beak size
      if (fP.beak && mP.beak && fImgs.beak) {
        const fk = fP.beak.bbox, mk = mP.beak.bbox;
        const fAtt = fP.beak.attach || [fk[0] + 8, fk[1] + 6];
        const mAtt = mP.beak.attach || [mk[0] + 8, mk[1] + 6];
        let k = (mk[3] / fk[3]) * 0.98;
        const maxW = 236 - mAtt[0];
        if (fk[2] * k > maxW) k = maxW / fk[2];
        k = clamp(k, 0.35, 2.2);
        const dx = mAtt[0] - (fAtt[0] - fk[0]) * k;
        const dy = mAtt[1] - (fAtt[1] - fk[1]) * k;
        g.drawImage(fImgs.beak, dx, dy, fk[2] * k, fk[3] * k);
      }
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
      try { this._drawLabWeapon(g, hyb.weapon, 204, 198, 0.78); } catch (e) {}
    }
    return c;
  };
  App.prototype._ensureHybridSprite = function (hyb) {
    if (!hyb) return null;
    const name = 'HYBRID_' + (hyb.id || 'x');
    this._hybridSprites = this._hybridSprites || {};
    const sig = [hyb.ai || '', hyb.ma || hyb.pb || hyb.sp || '', hyb.fa || hyb.pa || '', hyb.mutate ? '1' : '0', hyb.weapon || 'none', hyb.weaponSeed || '', HybridArt.ready ? 'A' : 'P'].join('|');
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
    const wantSig = (b.ai ? 'h:' + [b.ai || '', b.ma || b.pb || '', b.fa || b.pa || '', b.mutate ? '1' : '0'].join(',') : 's:' + (b.kind || '') + ':' + (b.sprite || '')) + ':' + (b.weapon || 'none') + ':' + (b._sigArt || '') + ':' + (HybridArt.ready ? 'A' : 'P');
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
      sprite: sprName, radius: numOr(b.radius, 1.0), density: numOr(b.density, 6), friction: 0.3, restitution: clamp(numOr(b.restitution, 0.25), 0, 0.95),
      specialty: b.specialty || '', specialtyOrig: b.ai ? 'HYBRID' : 'SPECIES', materialName: 'ranch', group: 'birds', controllable: true,
      trailRgb: b.trailRgb || hexRgb(sp.color || '#ffb85a'), scale: 1, launchSound: '', collisionSound: '', specialSound: ''
    };
  };
  function numOr(v, d) { const n = Number(v); return isFinite(n) && n > 0 ? n : d; }

  /* ---------------------------------------------------------------- breeding logic
     Rules:
       · 同种原版 × 同种原版  → 原版鸟（抽卡 1~5★，属性按星级随机提升）
       · 原始 × 不同原始      → F1 杂交（技能 45% / 45% / 10% 变异，12% 星辉变异）
       · 杂交 × 原始 / 不同杂交互配 → F2 杂交二代（原版祖先技能各 25%，10% 星辉二代变异）
       · 同种杂交 × 同种杂交  → 同种杂交鸟（属性固定同父母，星级取平均，不变异） */
  function isF1Bird(b) { return !!(b && b.ai && F1_ARTS[b.ai]); }
  function isF2Bird(b) { return !!(b && b.ai && F2_ARTS[b.ai]); }
  function isHybridBird(b) { return isF1Bird(b) || isF2Bird(b); }
  function speciesKeyOf(b) { return b ? (b.sp || b.speciesKey || '') : ''; }
  function pairHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function breedModeOf(pa, pb) { const a = isHybridBird(pa), b = isHybridBird(pb); return a && b ? 'H×H' : ((a || b) ? 'H×O' : 'O×O'); }
  const BREED_MODE_LABEL = { 'O×O': '原始 × 原始', 'H×O': '杂交 × 原始', 'H×H': '杂交 × 杂交' };
  function rollGachaStars() {
    const r = Math.random();
    if (r < 0.42) return 1;
    if (r < 0.70) return 2;
    if (r < 0.88) return 3;
    if (r < 0.97) return 4;
    return 5;
  }
  function starScale(stars) { const s = clamp(stars || 1, 1, 5); return { r: 1 + (s - 1) * 0.06, d: 1 + (s - 1) * 0.08 }; }
  function ancOf(b) {
    if (!b) return [];
    if (Array.isArray(b.anc)) return b.anc.slice();
    if (!isHybridBird(b)) return b.specialty ? [b.specialty] : [];
    const out = [];
    if (b.parents) for (const k of ['pa', 'pb']) { const s = b.parents[k]; if (s) { if (Array.isArray(s.anc)) for (const x of s.anc) out.push(x); else if (s.specialty) out.push(s.specialty); } }
    return out;
  }
  function uniqAnc(pa, pb) {
    const out = [];
    for (const s of ancOf(pa).concat(ancOf(pb))) if (s && out.indexOf(s) < 0) out.push(s);
    return out;
  }
  function mutateSkill(s) { return ({ SOUND: 'BUBBLES', BUBBLES: 'SOUND', BOOST: 'BOOMERANG', BOOMERANG: 'BOOST', LASER: 'CLUSTER_BOMB', CLUSTER_BOMB: 'LASER', BOMB: 'GRENADE', GRENADE: 'BOMB', PUFFER: 'SOUND', GALE: 'BOOST', CHAIN: 'LASER', QUAKE: 'SOUND', HOMING: 'CLUSTER_BOMB' })[s] || s; }
  function f2KeyOfLine(lineKey) { return F2_ARTS[lineKey] ? lineKey : (F1_TO_F2[lineKey] || lineKey); }
  function predictBreed(pa, pb) {
    if (!pa || !pb) return null;
    const paH = isHybridBird(pa), pbH = isHybridBird(pb);
    const spa = speciesKeyOf(pa), spb = speciesKeyOf(pb);
    if (!paH && !pbH && spa && spa === spb) {
      const sp = (window.BIRD_SPECIES || []).find(s => s.key === spa) || {};
      const form = (sp.forms || [])[0] || null;
      return { kind: 'same_original', tier: 0, gen: 0, artKey: (form && form.ai) || null, spKey: spa, label: '同种原版 → 原版鸟（抽卡 1~5★）', hint: '技能固定 · 属性随机，有概率提升并标星' };
    }
    if (paH && pbH && pa.ai === pb.ai) {
      const art = ART_TABLE[pa.ai] || {};
      const tier = isF2Bird(pa) ? 2 : 1;
      return { kind: 'same_hybrid', tier: tier, gen: tier, artKey: pa.ai, label: '同种杂交 → 固定为「' + art.cn + '」', hint: '属性固定同父母 · 星级取父母平均 · 不变异' };
    }
    if (!paH && !pbH) {
      const fa = pa.fam || famOfSpecies(spa), fb = pb.fam || famOfSpecies(spb);
      return { kind: 'f1', tier: 1, gen: 1, artKey: pickAIArt(fa, fb, false), label: '原始 × 原始 → F1 杂交', hint: '技能 45% / 45% / 10% · 12% 变异' };
    }
    let lineKey;
    if (paH && pbH) {
      if (isF2Bird(pa) && !isF2Bird(pb)) lineKey = pa.ai;
      else if (isF2Bird(pb) && !isF2Bird(pa)) lineKey = pb.ai;
      else lineKey = (pairHash([pa.id || spa, pb.id || spb].sort().join('|')) % 2 === 0) ? pa.ai : pb.ai;
    } else lineKey = paH ? pa.ai : pb.ai;
    return { kind: 'f2', tier: 2, gen: 2, artKey: f2KeyOfLine(lineKey), label: '杂交 × 原始 / 不同杂交互配 → F2 二代', hint: '原版祖先技能各 25% · 10% 星辉二代变异' };
  }
  function parentSnap(p) {
    return { id: p.id, cn: p.cn, sp: p.sp, gen: p.gen || 0, stars: p.stars || 1, gender: p.gender || '', ai: p.ai || null, fam: p.fam || null, kind: p.kind || 'classic', sprite: p.sprite || null, formVer: p.formVer || null, specialty: p.specialty || '', anc: ancOf(p), isHybrid: isHybridBird(p) };
  }
  App.prototype._breedBirds = function (pa, pb, weapon) {
    const mode = breedModeOf(pa, pb);
    const pred = predictBreed(pa, pb);
    const gender = Math.random() < 0.5 ? 'M' : 'F';
    const id = this._ranchNewId();
    const w = weapon || 'none';
    let child;
    if (pred.kind === 'same_original') {
      const spKey = pred.spKey;
      const sp = this._speciesInfo(spKey) || {};
      const form = (sp.forms || []).find(f => f.v === (pa.kind || 'classic')) || this._speciesDefaultForm(spKey) || (sp.forms || [])[0];
      child = this._ranchCreateSpeciesBird(spKey, gender, { id: id, weapon: w, parents: { pa: parentSnap(pa), pb: parentSnap(pb), mode: 'SAME' }, breedMode: 'SAME', breedCase: 'same_original' });
      const stars = rollGachaStars();
      const stats = (form && form.stats) || [3, 3, 3, 3];
      const sc = starScale(stars);
      child.stars = stars;
      child.radius = Math.round((0.56 + (stats[0] || 3) * 0.2) * sc.r * 100) / 100;
      child.density = Math.round((3.5 + (stats[1] || 3) * 1.5) * sc.d * 10) / 10;
      child.specialty = pa.specialty || pb.specialty || child.specialty || '';
      child.anc = child.specialty ? [child.specialty] : [];
      child.desc = '同种原版孵化：由「' + pa.cn + '」×「' + pb.cn + '」抽卡获得 ★' + stars + '「' + child.cn + '」' + (stars > 1 ? '，属性提升（体型 +' + Math.round((sc.r - 1) * 100) + '% / 重量 +' + Math.round((sc.d - 1) * 100) + '%）！' : '，属性与基础持平。');
      child._sig = (child.ai ? 'h:' + child.ai : 's:' + child.kind + ':' + child.sprite) + ':' + child.weapon;
    } else if (pred.kind === 'same_hybrid') {
      const art = ART_TABLE[pred.artKey] || {};
      const stars = clamp(Math.round(((pa.stars || 1) + (pb.stars || 1)) / 2), 1, 5);
      const radius = Math.round(((numOr(pa.radius, 1) + numOr(pb.radius, 1)) / 2) * 100) / 100;
      const density = Math.round(((numOr(pa.density, 6) + numOr(pb.density, 6)) / 2) * 10) / 10;
      const ca = hexRgb((this._speciesInfo(pa.sp) || {}).color || '#e8402a'), cb = hexRgb((this._speciesInfo(pb.sp) || {}).color || '#f4c21a');
      child = {
        id: id, sp: pa.sp || pb.sp, speciesKey: 'HYBRID', cn: art.cn, en: art.en + ' · GEN ' + pred.gen, gender: gender, gen: pred.gen, tier: pred.tier, stars: stars,
        ai: pred.artKey, weapon: w, fam: art.fam[0], kind: pa.kind || pb.kind || 'classic', sprite: null,
        specialty: pa.specialty || pb.specialty || '', formVer: 'hybrid',
        desc: '同种杂交：由「' + pa.cn + '」×「' + pb.cn + '」孵化的第 ' + pred.gen + ' 代「' + art.cn + '」，属性固定与父母一致（★' + stars + '）。',
        radius: radius, density: density, trailRgb: [Math.round((ca[0] + cb[0]) / 2), Math.round((ca[1] + cb[1]) / 2), Math.round((ca[2] + cb[2]) / 2)],
        parents: { pa: parentSnap(pa), pb: parentSnap(pb), mode: 'SAME' }, mutate: false, breedMode: mode, breedCase: 'same_hybrid', anc: [], _sig: '', born: Date.now()
      };
      child.pa = pa.sp; child.pb = pb.sp; child.ma = pb.sp; child.fa = pa.sp; child.maAi = pb.ai || null; child.faAi = pa.ai || null;
      child._sig = 'h:' + child.ai + ':' + child.weapon;
    } else {
      const isF2case = pred.kind === 'f2';
      const mutate = Math.random() < (isF2case ? 0.10 : 0.12);
      const aiKey = mutate ? (isF2case ? 'f2_purple_star' : 'h_purple_star') : pred.artKey;
      const art = ART_TABLE[aiKey];
      const anc = uniqAnc(pa, pb);
      let specialty = '';
      if (isF2case) {
        // 杂交二代：每位原版祖先的技能各有 1/4 概率遗传，其余概率无必杀
        const roll = Math.random();
        const idx = Math.floor(roll / 0.25);
        if (idx < anc.length) specialty = anc[idx];
      } else {
        const sa = pa.specialty || '', sb = pb.specialty || '';
        if (sa || sb) {
          const roll = Math.random();
          if (roll < 0.45) specialty = sa || sb;
          else if (roll < 0.9) specialty = sb || sa;
          else specialty = mutateSkill(sa || sb);
        }
        if (mutate && !specialty) specialty = 'LASER';
      }
      const gen = isF2case ? 2 : 1;
      const gk = isF2case ? 1.08 : 1.04;
      const radius = Math.round(clamp(((numOr(pa.radius, 1) + numOr(pb.radius, 1)) / 2 + (Math.random() - 0.5) * 0.06) * gk, 0.55, 1.95) * 100) / 100;
      const density = Math.round(clamp((numOr(pa.density, 6) + numOr(pb.density, 6)) / 2 * gk, 3, 18) * 10) / 10;
      const ca = hexRgb((this._speciesInfo(pa.sp) || {}).color || '#e8402a'), cb = hexRgb((this._speciesInfo(pb.sp) || {}).color || '#f4c21a');
      const trailRgb = [Math.round((ca[0] + cb[0]) / 2), Math.round((ca[1] + cb[1]) / 2), Math.round((ca[2] + cb[2]) / 2)];
      child = {
        id: id, sp: pa.sp || pb.sp, speciesKey: 'HYBRID', cn: art.cn, en: art.en + ' · GEN ' + gen, gender: gender, gen: gen, tier: gen, stars: gen,
        ai: aiKey, weapon: w, fam: art.fam[0], kind: pa.kind || pb.kind || 'classic', sprite: null,
        specialty: specialty, formVer: 'hybrid',
        desc: '由「' + pa.cn + '」×「' + pb.cn + '」孵化的' + (isF2case ? '杂交二代' : '杂交一代') + '「' + art.cn + '」' + (mutate ? '（星辉变异！）' : '') + (isF2case ? '，技能按原版祖先各 25% 概率遗传。' : '，继承了父母的特征。'),
        radius: radius, density: density, trailRgb: trailRgb,
        parents: { pa: parentSnap(pa), pb: parentSnap(pb), mode: mode },
        mutate: !!mutate, breedMode: mode, breedCase: pred.kind, anc: anc, _sig: '', born: Date.now()
      };
      child.pa = pa.sp; child.pb = pb.sp; child.ma = pb.sp; child.fa = pa.sp; child.maAi = pb.ai || null; child.faAi = pa.ai || null;
      child._sig = 'h:' + child.ai + ':' + child.weapon;
    }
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
  /* ---------------------------------------------------------------- PvZ-style bird cards: every level's first clear wins a card */
  const CARD_CACHE = {};
  App.prototype._cardKindOfLevel = function (key) {
    try {
      if (window.RIO_DATA && window.RIO_DATA.levels && window.RIO_DATA.levels[key]) return 'rio';
      if (window.SW_DATA && window.SW_DATA.levels && window.SW_DATA.levels[key]) return 'sw';
      if (window.SW2_DATA && window.SW2_DATA.levels && window.SW2_DATA.levels[key]) return 'sw2';
      if (window.SEASONS_DATA && window.SEASONS_DATA.levels && window.SEASONS_DATA.levels[key]) return 'seasons';
      if (window.GAME_DATA && window.GAME_DATA.levels && window.GAME_DATA.levels[key]) return 'space';
    } catch (e) {}
    return 'classic';
  };
  App.prototype._cardLevelKeys = function (kind) {
    const ck = 'L_' + kind;
    if (CARD_CACHE[ck]) return CARD_CACHE[ck];
    const out = [];
    try {
      if (kind === 'space') {
        for (const ch of (window.GAME_DATA.chapters || [])) for (const k of (ch.levels || [])) if (out.indexOf(k) < 0) out.push(k);
      } else {
        const data = kind === 'rio' ? window.RIO_DATA : kind === 'sw' ? window.SW_DATA : kind === 'sw2' ? window.SW2_DATA : (kind === 'seasons' ? window.SEASONS_DATA : window.CLASSIC_DATA);
        for (const ch of ((data && data.chapters) || [])) {
          if (Array.isArray(ch.levels)) for (const k of ch.levels) if (out.indexOf(k) < 0) out.push(k);
          for (const pg of (ch.pages || [])) for (const lv of (pg.levels || [])) if (lv && lv.key && out.indexOf(lv.key) < 0) out.push(lv.key);
        }
        if (!out.length && data && data.levels) for (const k of Object.keys(data.levels)) out.push(k);
      }
    } catch (e) {}
    CARD_CACHE[ck] = out;
    return out;
  };
  App.prototype._cardPool = function (kind) {
    const ck = 'P_' + kind;
    if (CARD_CACHE[ck]) return CARD_CACHE[ck];
    const list = [];
    for (const sp of (window.BIRD_SPECIES || [])) if (sp.forms && sp.forms.some(f => f.v === kind)) list.push(sp.key);
    if (!list.length) for (const sp of (window.BIRD_SPECIES || [])) list.push(sp.key);
    CARD_CACHE[ck] = list;
    return list;
  };
  App.prototype._cardSpeciesForLevel = function (key, kind) {
    kind = kind || this._cardKindOfLevel(key);
    const pool = this._cardPool(kind);
    if (!pool.length) return 'RedBird';
    const keys = this._cardLevelKeys(kind);
    let i = keys.indexOf(key);
    if (i < 0) { let h = 0; for (let j = 0; j < String(key).length; j++) h = (h * 31 + String(key).charCodeAt(j)) >>> 0; i = h; }
    return pool[i % pool.length];
  };
  App.prototype._cardRewardLabel = function (key) {
    try {
      const kind = this._cardKindOfLevel(key);
      const spKey = this._cardSpeciesForLevel(key, kind);
      const sp = this._speciesInfo(spKey);
      if (!sp) return null;
      const r = this._ranchLoad();
      const owned = !!(r.cards && r.cards[spKey] && r.cards[spKey].unlocked);
      return { text: (owned ? '重复卡 · ' : '首通赢牌 · ') + sp.cn + '卡', isNew: !owned, spKey: spKey };
    } catch (e) { return null; }
  };
  /* tiny seed-packet badge for level tiles: only shown while the level has not been cleared yet */
  App.prototype._drawLevelCardBadge = function (ctx, x, y, s, key, cleared) {
    try {
      if (cleared) return;
      const kind = this._cardKindOfLevel(key);
      const spKey = this._cardSpeciesForLevel(key, kind);
      const sp = this._speciesInfo(spKey);
      if (!sp) return;
      const r = this._ranchLoad();
      const owned = !!(r.cards && r.cards[spKey] && r.cards[spKey].unlocked);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.14);
      rf(ctx, -s / 2 + 2, -s * 0.62 + 3, s, s * 1.24, s * 0.18, 'rgba(0,0,0,0.35)', null, 0);
      rf(ctx, -s / 2, -s * 0.62, s, s * 1.24, s * 0.18, owned ? '#d8cfc0' : '#ffe9a8', owned ? '#7a6a55' : '#4a2a0a', Math.max(2, s * 0.08));
      rf(ctx, -s / 2 + s * 0.1, -s * 0.62 + s * 0.1, s * 0.8, s * 0.78, s * 0.1, owned ? 'rgba(120,110,95,0.5)' : '#bfe9ff', null, 0);
      const form = (sp.forms || []).find(f => f.v === kind) || this._speciesDefaultForm(spKey);
      if (form) {
        ctx.save();
        if (owned) ctx.globalAlpha = 0.5;
        this._drawFormArt(ctx, form, 0, -s * 0.12, s * 0.72, s * 0.66, 0);
        ctx.restore();
      }
      rf(ctx, -s / 2 + s * 0.08, s * 0.26, s * 0.84, s * 0.3, s * 0.08, owned ? '#8a7a66' : '#6a3c14', null, 0);
      ctx.fillStyle = owned ? '#f0e8dc' : '#ffe9b0';
      ctx.font = '900 ' + Math.max(8, Math.round(s * 0.2)) + 'px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('卡', 0, s * 0.42);
      if (!owned) {
        ctx.fillStyle = '#ffe14a';
        ctx.beginPath();
        for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, rr = j % 2 ? s * 0.06 : s * 0.15; const px = s * 0.5 + Math.cos(a) * rr, py = -s * 0.55 + Math.sin(a) * rr; ctx[j ? 'lineTo' : 'moveTo'](px, py); }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } catch (e) {}
  };
  App.prototype._ranchOnLevelResult = function (key, stars, prevStars) {
    try {
      const r = this._ranchLoad();
      const kind = this._cardKindOfLevel(key);
      const first = !(prevStars > 0) && stars > 0;
      r.coins = (r.coins || 0) + (first ? 20 + (stars | 0) * 10 : 5);
      let award = null, cardInfo = null;
      if (first) {
        const spKey = this._cardSpeciesForLevel(key, kind);
        const sp = this._speciesInfo(spKey);
        if (sp) {
          const cnt = this._ranchGenderCount(spKey);
          let gender;
          if (cnt.f === 0 && cnt.m > 0) gender = 'F';
          else if (cnt.m === 0 && cnt.f > 0) gender = 'M';
          else gender = Math.random() < 0.5 ? 'M' : 'F';
          const form = (sp.forms || []).find(f => f.v === kind) || this._speciesDefaultForm(spKey);
          const info = (form && this._ranchDefData(form.kind, form.def)) || {};
          const defSpec = info.specialty !== undefined && info.specialty !== '' ? info.specialty : specialCodeFromAbility(form ? form.ability : '');
          const stats = (form && form.stats) || [3, 3, 3, 3];
          const gachaStars = rollGachaStars();
          const sc = starScale(gachaStars);
          const artKey = (form && form.ai) || null;
          award = {
            id: this._ranchNewId(), sp: spKey, speciesKey: spKey, cn: sp.cn, en: sp.en, gender: gender,
            gen: 0, tier: 0, stars: gachaStars, ai: artKey, weapon: 'none', fam: famOfSpecies(spKey), kind: kind,
            sprite: (info && info.sprite) || (form && form.sprite) || '', specialty: defSpec, anc: defSpec ? [defSpec] : [],
            formVer: form ? form.v : kind, desc: (form && form.desc) || '',
            radius: Math.round((0.56 + (stats[0] || 3) * 0.2) * sc.r * 100) / 100,
            density: Math.round((3.5 + (stats[1] || 3) * 1.5) * sc.d * 10) / 10,
            trailRgb: hexRgb(sp.color), parents: null, fromLevel: key, _sig: '', aig: ''
          };
          award._sig = (artKey ? 'h:' + artKey : 's:' + kind + ':' + award.sprite) + ':' + award.weapon;
          r.birds.push(award);
          r.stats = r.stats || { unlocked: 0, hatched: 0, released: 0 };
          r.stats.unlocked = (r.stats.unlocked || 0) + 1;
          // best star record per species (gacha album)
          r.bestStars = r.bestStars || {};
          if (gachaStars > (r.bestStars[spKey] || 0)) r.bestStars[spKey] = gachaStars;
          // bird card album record
          const prevCard = r.cards[spKey];
          const isNew = !prevCard || !prevCard.unlocked;
          if (!prevCard) r.cards[spKey] = { unlocked: true, count: 1, firstLevel: key };
          else { prevCard.unlocked = true; prevCard.count = (prevCard.count || 0) + 1; if (!prevCard.firstLevel) prevCard.firstLevel = key; }
          // auto-fill an empty loadout slot
          let slot = -1;
          for (let i = 0; i < r.slots; i++) if (!r.loadout[i]) { r.loadout[i] = award.id; slot = i; break; }
          // winning a new card turns on the team right away, so the new bird can be used in the next level
          if (isNew) r.useTeam = true;
          cardInfo = { spKey: spKey, cn: sp.cn, en: sp.en, gender: award.gender, stars: gachaStars, isNew: isNew, count: r.cards[spKey].count, slot: slot, kind: kind, levelKey: key, form: form };
        }
      }
      this._ranchSave();
      if (cardInfo) {
        this._cardReward = { info: cardInfo, t0: performance.now(), fast: false, dismissed: false };
        this._ranchToast = null;
        try { Sound.sfx('star_2', 0.45); } catch (e) {}
      } else if (award) {
        this._ranchToast = { cn: award.cn, en: award.en, gender: award.gender, sprite: this._ranchEnsureSprite(award), t: 0 };
        try { Sound.sfx('star_2', 0.45); } catch (e) {}
      }
    } catch (e) {}
  };
  /* card reward modal (PvZ seed-packet style) — drawn over the level result screen */
  App.prototype._cardRewardClick = function () {
    const cr = this._cardReward;
    if (!cr || cr.dismissed) return false;
    const now = performance.now();
    const t = cr.fast ? 9 : (now - cr.t0) / 1000;
    if (t < 1.5) { cr.fast = true; cr.t0 = now - 2500; return true; }
    this._cardReward = null;
    try { Sound.sfx('menu_select', 0.3); } catch (e) {}
    return true;
  };
  App.prototype._drawCardReward = function (ctx) {
    const cr = this._cardReward;
    if (!cr || cr.dismissed) return;
    const now = performance.now();
    const t = (now - cr.t0) / 1000;
    const WAIT = 1.15;
    if (!cr.fast && t < WAIT) return;
    const k = cr.fast ? 1 : clamp((t - WAIT) / 0.32, 0, 1);
    const ease = 1 - Math.pow(1 - k, 3);
    const info = cr.info;
    const sp = this._speciesInfo(info.spKey) || {};
    const form = info.form || this._speciesDefaultForm(info.spKey) || (sp.forms && sp.forms[0]);
    ctx.save();
    ctx.fillStyle = 'rgba(8,6,14,' + (0.66 * ease) + ')';
    ctx.fillRect(0, 0, W, H);
    // golden sunburst behind the seed packet
    ctx.save();
    ctx.translate(W / 2, H / 2 - 34);
    ctx.rotate(this.time * 0.25);
    ctx.globalAlpha = 0.26 * ease;
    ctx.fillStyle = info.isNew ? '#ffe27a' : '#bfd8ff';
    for (let i = 0; i < 14; i++) { ctx.rotate(Math.PI * 2 / 14); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(430, -46); ctx.lineTo(430, 46); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    const cw = 336, ch = 452;
    const cx = W / 2, cy = H / 2 - 44 + (1 - ease) * 70;
    const sc = 0.86 + 0.14 * ease;
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cw / 2, -ch / 2);
    rf(ctx, 10, 14, cw, ch, 26, 'rgba(0,0,0,0.45)', null, 0);
    rf(ctx, 0, 0, cw, ch, 26, info.isNew ? '#f6e3a6' : '#e4e0d4', '#3a2410', 8);
    rf(ctx, 10, 10, cw - 20, ch - 20, 18, null, 'rgba(120,84,36,0.5)', 3);
    // art window
    const ax = 20, ay = 20, aw = cw - 40, ah = 240;
    ctx.save();
    rr(ctx, ax, ay, aw, ah, 14); ctx.clip();
    const g = ctx.createLinearGradient(0, ay, 0, ay + ah);
    if (info.isNew) { g.addColorStop(0, '#8fd4ff'); g.addColorStop(0.72, '#e6f7ff'); g.addColorStop(1, '#9fe06a'); }
    else { g.addColorStop(0, '#a8b4c8'); g.addColorStop(0.72, '#dfe6f0'); g.addColorStop(1, '#9aa88a'); }
    ctx.fillStyle = g; ctx.fillRect(ax, ay, aw, ah);
    ctx.fillStyle = 'rgba(255,244,170,0.95)'; ctx.beginPath(); ctx.arc(ax + aw - 48, ay + 44, 26, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const c of [[ax + 46, ay + 44, 26], [ax + 78, ay + 52, 20], [ax + 230, ay + 76, 22]]) { ctx.beginPath(); ctx.ellipse(c[0], c[1], c[2], c[2] * 0.42, 0, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = info.isNew ? '#7fd455' : '#8fa67a'; ctx.beginPath(); ctx.ellipse(ax + aw / 2, ay + ah + 26, aw * 0.62, 54, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(ax + aw / 2, ay + ah - 26, 84, 13, 0, 0, 6.2832); ctx.fill();
    if (form) this._drawFormArt(ctx, form, ax + aw / 2, ay + ah * 0.5 + Math.sin(this.time * 3) * 4, 200, 190, 0);
    ctx.restore();
    rf(ctx, ax, ay, aw, ah, 14, null, 'rgba(60,36,14,0.75)', 4);
    // ribbon badge
    ctx.save();
    ctx.translate(24, 26); ctx.rotate(-0.16);
    rf(ctx, -12, -19, 128, 38, 10, info.isNew ? '#ffd23a' : '#8fb8e8', '#3a1c06', 4);
    strokeText(ctx, info.isNew ? '★ NEW 新卡' : '重复卡', 52, 1, '900 18px "Microsoft YaHei", "Arial Black", sans-serif', '#3a1c06', null, 0);
    ctx.restore();
    // gacha star rating pill
    const gs = clamp(info.stars || 1, 1, 5);
    rf(ctx, cw / 2 - 80, ay + ah - 12, 160, 36, 16, '#2e1606', '#ffd23a', 2);
    for (let i = 0; i < 5; i++) {
      const on = i < gs;
      strokeText(ctx, '★', cw / 2 - 56 + i * 28, ay + ah + 6, '900 21px Arial, sans-serif', on ? '#ffd23a' : 'rgba(255,220,150,0.22)', on ? '#5a2a06' : null, on ? 3 : 0);
    }
    // name plate
    const py = ay + ah + 30, ph = 84;
    rf(ctx, 20, py, cw - 40, ph, 16, '#5a3418', '#2e1606', 4);
    rf(ctx, 26, py + 6, cw - 52, 10, 5, 'rgba(255,220,150,0.22)', null, 0);
    strokeText(ctx, info.cn + ' 卡', cw / 2, py + 36, '900 30px "Microsoft YaHei", "Arial Black", sans-serif', '#fff6dc', '#2a1204', 6);
    strokeText(ctx, (sp.en || '') + ' · BIRD CARD', cw / 2, py + 66, '900 13px "Arial Black", sans-serif', '#ffd47a', null, 0);
    rf(ctx, cw - 76, py + 12, 46, 30, 10, info.gender === 'F' ? '#ff5a9a' : '#2a7dff', '#ffffff', 2);
    strokeText(ctx, info.gender === 'F' ? '♀' : '♂', cw - 53, py + 28, '900 20px Arial, sans-serif', '#ffffff', null, 0);
    strokeText(ctx, info.isNew ? '首次解锁 · 已加入鸟舍' : '已收集 ' + (info.count || 2) + ' 张 · 新伙伴加入鸟舍', cw / 2, ch - 28, 'bold 13px "Microsoft YaHei", sans-serif', '#7a5220', null, 0);
    ctx.restore();
    // text + collect button under the packet
    const infoY = cy + ch * sc / 2 + 24;
    ctx.globalAlpha = ease;
    strokeText(ctx, info.isNew ? '赢牌成功！获得新小鸟卡 ★' + gs + ' —— 关卡出战已开启' : '重复小鸟卡 ★' + gs + ' · 获得一只新伙伴（' + (info.gender === 'F' ? '♀ 母鸟' : '♂ 公鸟') + '）', W / 2, infoY, '900 20px "Microsoft YaHei", sans-serif', '#ffe27a', 'rgba(24,12,4,0.92)', 6);
    strokeText(ctx, info.slot >= 0 ? ('已编入鸟队第 ' + (info.slot + 1) + ' 格 · 也可在孵化实验室与任意 ♂♀ 小鸟杂交') : '鸟队格子已满，去孵化实验室或鸟舍调整鸟队', W / 2, infoY + 28, 'bold 14px "Microsoft YaHei", sans-serif', '#fff6dc', 'rgba(24,12,4,0.86)', 4);
    const bx = W / 2 - 128, by = infoY + 48, bw = 256, bh = 48;
    const hov = this._mx >= bx && this._mx <= bx + bw && this._my >= by && this._my <= by + bh;
    rf(ctx, bx + 3, by + 4, bw, bh, 20, 'rgba(0,0,0,0.35)', null, 0);
    const bg = ctx.createLinearGradient(0, by, 0, by + bh);
    bg.addColorStop(0, hov ? '#ffe86a' : '#ffd84a'); bg.addColorStop(1, hov ? '#f09a24' : '#e8841a');
    rf(ctx, bx, by, bw, bh, 20, bg, '#4a2408', 4);
    strokeText(ctx, '收下小鸟卡 ✔', W / 2, by + bh / 2 + 1, '900 20px "Microsoft YaHei", "Arial Black", sans-serif', '#fffbe8', '#5a2a06', 6);
    ctx.globalAlpha = 1;
    ctx.restore();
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
      ent.drunk = !!(b.food && b.food.drunk);
      ent._drunkSeed = ((b.id || '').length * 1.7 + (b.stars || 1) * 0.9) % 6.28;
      newBirds.push(ent);
    }
    if (!newBirds.length) return;
    game.birds = newBirds.slice(0, Math.max(1, Math.min(6, newBirds.length)));
    game.birdIndex = 0; game.splitBirds = [];
    game._startBird(0);
    game.ranchTeam = team.map(b => b.cn);
    // 捣蛋猪强化：鸟队越强，关卡里的猪越硬、还会觉醒特性
    try { this._applyPigEnhance(game, team); } catch (e) {}
  };
  /* 太空版（Game 类 / planck 物理）的鸟队注入：把鸟队替换进太空关卡的 bird 实体队列 */
  App.prototype._applyRanchTeamToSpaceGame = function (game) {
    if (!game || game.hybridTrial) return;
    if (!this._ranchUseTeam()) return;
    const team = this._ranchTeamBirds();
    if (!team.length || !game.birds || !game.birds.length) return;
    const spots = game.birds.map(b => ({ ox: (b.extra && b.extra.ox !== undefined) ? b.extra.ox : 0, oy: (b.extra && b.extra.oy !== undefined) ? b.extra.oy : 0 }));
    const template = game.birds[0] || {};
    const tdef = template.defn || {};
    const newBirds = [];
    for (let i = 0; i < team.length; i++) {
      const rb = team[i];
      const sprName = rb.ai ? this._ensureHybridSprite(rb) : this._ranchEnsureSprite(rb);
      const def = this._ranchBirdToDef(rb);
      const rPx = Math.max(8, def.radius * 20);
      const defn = Object.assign({}, tdef, {
        name: 'RanchBird', sprite: sprName, radius: def.radius, density: def.density,
        friction: def.friction, restitution: def.restitution, specialty: def.specialty || '',
        material: tdef.material || 'bird', materialName: tdef.materialName || '',
        damageFactors: tdef.damageFactors || 'DefaultDamageFactors', birdLeftScore: 10000,
        sprites: null, sounds: {}, scale: 1
      });
      const sp = spots[Math.min(i, spots.length - 1)] || { ox: (game.sling ? game.sling.x - 120 : 0), oy: (game.sling ? game.sling.y - 40 : 0) };
      const anim = { normal: sprName, blink: sprName, scream: sprName, fly1: sprName, fly2: sprName, collided: sprName, lookL: sprName, lookR: sprName, fuse: null, cheer1: sprName, cheer2: sprName };
      const ent = {
        kind: 'bird', name: 'RanchBird_' + i, defn: defn, defName: 'RanchBird', sprite: sprName, specialty: def.specialty || '',
        radius: rPx, density: def.density, friction: def.friction, restitution: def.restitution,
        material: defn.material || '', hp: 1e9, maxHp: 1e9, score: 10000, alive: true, used: false, hit: false, body: null,
        anim: anim, visScale: (rPx * 2.2) / 240, inflated: false,
        extra: { sn: i + 1, dm: (template.extra && template.extra.dm) || [{}, {}], ox: sp.ox, oy: sp.oy, sounds: {} }
      };
      ent.ranchBird = rb; ent._ranch = true;
      ent.drunk = !!(rb.food && rb.food.drunk);
      ent._drunkSeed = ((rb.id || '').length * 1.7 + (rb.stars || 1) * 0.9) % 6.28;
      newBirds.push(ent);
    }
    if (!newBirds.length) return;
    game.birds = newBirds.slice(0, Math.max(1, Math.min(6, newBirds.length)));
    game.birdIndex = 0; game.splitBirds = [];
    game.activeBird = game.birds[0];
    game.pigsLeft = game.pigs ? game.pigs.length : game.pigsLeft;
    game.pigsTotal = game.pigs ? game.pigs.length : game.pigsTotal;
    if (game._computeSling) game._computeSling(game.birds[0]);
    game.ranchTeam = team.map(b => b.cn);
    try { this._applyPigEnhance(game, team); } catch (e) {}
  };
  /* enhanced pig art sprite (AI-generated, assets/pigs) */
  App.prototype._ensurePigArt = function (trait) {
    const key = 'pig_' + trait;
    const im = window.HybridArt && window.HybridArt.imgs && window.HybridArt.imgs[key];
    if (!im) return null;
    const name = 'PIG_ENH_' + trait;
    this._pigSprCache = this._pigSprCache || {};
    const sig = (im.width || 0) + 'x' + (im.height || 0);
    if (this._pigSprCache[name] === sig && Bank.has && Bank.has(name)) return name;
    const c = document.createElement('canvas'); c.width = 200; c.height = 200;
    const g = c.getContext('2d');
    const k = Math.min(186 / im.width, 186 / im.height);
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.ellipse(100, 186, 52, 9, 0, 0, 6.2832); g.fill();
    g.drawImage(im, 100 - im.width * k / 2, 96 - im.height * k / 2, im.width * k, im.height * k);
    g.restore();
    Bank.registerSprite(name, { canvas: c, ax: 100, ay: 100, w: 200, h: 200 });
    this._pigSprCache[name] = sig;
    return name;
  };
  /* 捣蛋猪强化：按鸟队战力提升猪猪生命，并给部分猪分配特性（铁壁 / 盾卫 / 狂战 / 猪王） */
  App.prototype._applyPigEnhance = function (game, team) {
    if (!game || !game.pigs || !game.pigs.length) return;
    let power = 0;
    for (const b of team) power += 1 + Math.max(0, b.gen || 0) * 0.5 + Math.max(0, (b.stars || 1) - 1) * 0.25;
    const hpMult = clamp(1 + 0.10 * power, 1, 2.5);
    let seed = 0;
    const sk = String(game.levelKey || game.key || 'lvl');
    for (let i = 0; i < sk.length; i++) seed = (seed * 31 + sk.charCodeAt(i)) >>> 0;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const traits = ['armor', 'shield', 'berserk'];
    let traited = 0;
    let kingPig = null;
    for (const pg of game.pigs) if (pg.alive && (!kingPig || pg.maxHp > kingPig.maxHp)) kingPig = pg;
    for (const pg of game.pigs) {
      if (!pg.alive) continue;
      pg.maxHp = Math.max(1, Math.round(pg.maxHp * hpMult));
      pg.hp = pg.maxHp;
      let trait = null;
      if (pg === kingPig && (game.pigs.length >= 3 || pg.maxHp >= 30)) trait = 'king';
      else if (rand() < 0.55) trait = traits[Math.floor(rand() * traits.length)];
      if (!trait) continue;
      traited++;
      pg.pigTrait = trait;
      pg.pigTraitCn = (PIG_ARTS['pig_' + trait] && PIG_ARTS['pig_' + trait].traitCn) || trait;
      const sn = this._ensurePigArt(trait);
      // ClassicGame draws pg.sprite directly; space Game uses state animations, so keep its original anim there (trait badge still shows)
      if (sn && !game._pigAnimSprites) pg.sprite = sn;
      pg.damageSprites = {};
      if (trait === 'armor') { pg.defence = (pg.defence || 1) + 8; pg.maxHp = Math.round(pg.maxHp * 1.25); pg.hp = pg.maxHp; }
      else if (trait === 'shield') { pg.defence = (pg.defence || 1) + 14; }
      else if (trait === 'berserk') { pg.maxHp = Math.round(pg.maxHp * 1.5); pg.hp = pg.maxHp; if (pg.body) { try { Body.setDensity(pg.body, (pg.body.density || 0.001) * 1.4); } catch (e) {} } }
      else if (trait === 'king') { pg.defence = (pg.defence || 1) + 10; pg.maxHp = Math.round(pg.maxHp * 1.8); pg.hp = pg.maxHp; }
    }
    game.pigBuffInfo = { hpMult: Math.round(hpMult * 100) / 100, traited: traited, total: game.pigs.length, t: 0 };
  };
  const _rev8CG_build = window.ClassicGame && window.ClassicGame.prototype._build;
  if (_rev8CG_build) {
    window.ClassicGame.prototype._build = function () {
      try { if (this.app) { this.app._cardReward = null; this.app._ranchToast = null; } } catch (e) {}
      _rev8CG_build.call(this);
      try {
        if (!this.hybridTrial && this.app && this.app._applyRanchTeamToGame) {
          this._teamSpots = this.birds.map(b => ({ ox: b.extra.ox, oy: b.extra.oy }));
          this.app._applyRanchTeamToGame(this);
        }
      } catch (e) { try { this.app._teamErr = String(e && e.stack || e); } catch (e2) {} }
    };
  }
  // toast / card-reward overlay on classic game result / gameplay
  /* 捣蛋猪强化表现：特性猪头顶标记 + 开局强化提示条 */
  App.prototype._drawPigOverlay = function (game, ctx) {
    if (!game || !game.pigs) return;
    const zoom = (game.cam && game.cam.zoom) || 1;
    ctx.save();
    for (const pg of game.pigs) {
      if (!pg.alive || !pg.pigTrait || !pg.body) continue;
      const sp = game.w2s(pg.body.position.x, pg.body.position.y);
      if (sp[0] < -40 || sp[0] > W + 40) continue;
      const r = Math.max(10, pg.radius * zoom * 1.05);
      const by = sp[1] - r - 16;
      const col = pg.pigTrait === 'king' ? '#ffd23a' : (pg.pigTrait === 'armor' ? '#c8d4e0' : (pg.pigTrait === 'shield' ? '#7ad4ff' : '#ff8a5a'));
      const ch = pg.pigTrait === 'king' ? '王' : (pg.pigTrait === 'armor' ? '铁' : (pg.pigTrait === 'shield' ? '盾' : '狂'));
      rf(ctx, sp[0] - 15, by - 12, 30, 24, 10, 'rgba(20,12,8,0.88)', col, 2);
      strokeText(ctx, ch, sp[0], by + 1, '900 13px "Microsoft YaHei", sans-serif', col, null, 0);
    }
    const info = game.pigBuffInfo;
    if (info && (info.traited > 0 || info.hpMult > 1.05)) {
      info.t = (info.t || 0) + 1 / 60;
      if (info.t < 4.2) {
        const k = Math.min(1, info.t / 0.3), out = info.t > 3.6 ? Math.max(0, (4.2 - info.t) / 0.6) : 1;
        ctx.globalAlpha = k * out;
        const txt = '捣蛋猪强化 · 猪猪生命 ×' + info.hpMult.toFixed(2) + (info.traited ? ' · 特性猪 ' + info.traited + '/' + info.total : '');
        ctx.font = '900 15px "Microsoft YaHei", sans-serif';
        const tw = Math.min(620, ctx.measureText(txt).width + 48);
        rf(ctx, W / 2 - tw / 2, 18, tw, 36, 18, 'rgba(36,16,12,0.93)', '#ff8a5a', 3);
        strokeText(ctx, txt, W / 2, 37, '900 15px "Microsoft YaHei", sans-serif', '#ffd8b8', null, 0);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  };
  /* 新技能特效：风刃 / 连锁闪电 / 追踪羽箭（震击由 rings 表现） */
  App.prototype._drawNewSkillFx = function (game, ctx) {
    const fx = game && game._skillFx;
    if (!fx || !fx.length) return;
    const now = performance.now();
    const zoom = (game.cam && game.cam.zoom) || 1;
    ctx.save();
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      const k = (now - f.born) / 1000 / (f.life || 0.4);
      if (k >= 1) { fx.splice(i, 1); continue; }
      const a = game.w2s(f.x1, f.y1), b = game.w2s(f.x2, f.y2);
      const al = 1 - k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      if (f.kind === 'gale') {
        ctx.strokeStyle = 'rgba(110,235,255,' + (0.72 * al) + ')'; ctx.lineWidth = Math.max(3, (f.w || 60) * 0.85 * zoom * (1 - k * 0.35));
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * al) + ')'; ctx.lineWidth = Math.max(1.5, 5 * zoom);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      } else if (f.kind === 'bolt') {
        ctx.strokeStyle = 'rgba(200,150,255,' + (0.95 * al) + ')'; ctx.lineWidth = Math.max(2, 8 * zoom * (1 - k * 0.45));
        ctx.beginPath(); ctx.moveTo(a[0], a[1]);
        const seg = 5;
        for (let s = 1; s < seg; s++) { const tt = s / seg; ctx.lineTo(a[0] + (b[0] - a[0]) * tt + (s % 2 ? 1 : -1) * 16, a[1] + (b[1] - a[1]) * tt + (s % 2 ? -1 : 1) * 14); }
        ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * al) + ')'; ctx.lineWidth = Math.max(1, 3 * zoom);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      } else if (f.kind === 'feather') {
        const tt = Math.min(1, k * 1.6);
        const hx = a[0] + (b[0] - a[0]) * tt, hy = a[1] + (b[1] - a[1]) * tt;
        ctx.strokeStyle = 'rgba(230,240,255,' + (0.8 * al) + ')'; ctx.lineWidth = Math.max(1.5, 4 * zoom);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * al) + ')';
        ctx.beginPath(); ctx.arc(hx, hy, Math.max(3, 8 * zoom), 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  };
  const _rev8CG_draw = window.ClassicGame && window.ClassicGame.prototype.draw;
  if (_rev8CG_draw) {
    window.ClassicGame.prototype.draw = function (ctx) {
      _rev8CG_draw.call(this, ctx);
      try {
        const app = this.app;
        if (app && app.screen === 'game') {
          try { app._drawNewSkillFx(this, ctx); app._drawPigOverlay(this, ctx); } catch (e) {}
          if (app._cardReward && this.result && this.result.won) { app._drawCardReward(ctx); return; }
          const tt = app._ranchToast;
          if (tt) {
            tt.t += 1 / 60;
            if (tt.t > 4.5) { app._ranchToast = null; return; }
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
        }
      } catch (e) {}
    };
  }
  // space game (Game): clear the card popup at level start, draw it on the result screen
  const _rev8Game_build = window.Game && window.Game.prototype._build;
  if (_rev8Game_build) {
    window.Game.prototype._build = function () {
      try { if (this.app) { this.app._cardReward = null; this.app._ranchToast = null; } } catch (e) {}
      const r = _rev8Game_build.call(this);
      try { if (this.app && this.app._applyRanchTeamToSpaceGame) this.app._applyRanchTeamToSpaceGame(this); } catch (e) { try { this.app._teamErr = String(e && e.stack || e); } catch (e2) {} }
      return r;
    };
  }
  const _rev8Game_draw = window.Game && window.Game.prototype.draw;
  if (_rev8Game_draw) {
    window.Game.prototype.draw = function (ctx) {
      _rev8Game_draw.call(this, ctx);
      try {
        const app = this.app;
        if (app && app.screen === 'game') {
          try { app._drawNewSkillFx(this, ctx); app._drawPigOverlay(this, ctx); } catch (e) {}
          if (app._cardReward && this.result && this.result.won) app._drawCardReward(ctx);
        }
      } catch (e) {}
    };
  }
  // clicking while a card reward is showing: first click skips the wait, second click collects the card
  function wrapCardPointerDown(proto) {
    if (!proto || !proto.pointerDown) return;
    const orig = proto.pointerDown;
    proto.pointerDown = function (sx, sy, btn) {
      try {
        if (this.app && this.app._cardReward && this.result && this.result.won) { this.app._cardRewardClick(sx, sy); return; }
      } catch (e) {}
      return orig.call(this, sx, sy, btn);
    };
  }
  if (window.ClassicGame) wrapCardPointerDown(window.ClassicGame.prototype);
  if (window.Game) wrapCardPointerDown(window.Game.prototype);

  /* ---------------------------------------------------------------- LAB (ranch + breeding + shop + team) */
  App.prototype._labLoad = function () {
    if (this.lab) return this.lab;
    this.lab = { mode: 'breed', pa: null, pb: null, weapon: 'none', page: 0, hatching: null, reveal: null, t: 0, msg: '', lastTick: -1, sel: null, releaseAsk: null };
    return this.lab;
  };
  App.prototype._labSave = function () { this._ranchSave(); };
  App.prototype._openLab = function () {
    if (this.screen === 'codex') this._labCodexFrom = (this.codexFrom && this.codexFrom !== 'lab') ? this.codexFrom : 'lobby';
    if (this.screen && this.screen !== 'lab' && this.screen !== 'game') this._labFrom = (this.screen === 'dave') ? 'lobby' : this.screen;
    this._hybridTrial = null;
    const lab = this._labLoad(); const r = this._ranchLoad();
    lab.releaseAsk = null;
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
    if (from === 'entry') { this._openEntry(); return; }
    if (from === 's_episodes' || from === 's_levels') { this._openSeasonsEpisodes(); return; }
    if (from === 'c_episodes' || from === 'c_levels') { this._openClassicEpisodes(); return; }
    if (from === 'story') { this._openStory(this._storyPage || 0); return; }
    if (from === 'episodes' || from === 'levels') { this._openEpisodes(null); return; }
    if (from === 'codex') {
      // 从图鉴进来的：回到图鉴，但把图鉴的返回目标恢复为进入图鉴前的页面（默认大厅），避免图鉴↔孵化基地死循环
      const cf = (this._labCodexFrom && this._labCodexFrom !== 'lab') ? this._labCodexFrom : 'lobby';
      this._openCodex('birds', cf);
      return;
    }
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
    if (hyb.ai) this._ensureHybridSprite(hyb); else this._ranchEnsureSprite(hyb);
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
        r.stats = r.stats || { unlocked: 0, hatched: 0, released: 0 };
        r.stats.hatched = (r.stats.hatched || 0) + 1;
        // codex discovery + breeding log (kept even after the bird is released)
        const hybChild = isHybridBird(child);
        if (hybChild) {
          r.hybridLog = Array.isArray(r.hybridLog) ? r.hybridLog : [];
          r.hybridLog.push({ id: child.id, ai: child.ai, cn: child.cn, en: child.en, gender: child.gender, gen: child.gen || 1, stars: child.stars || 1, mutate: !!child.mutate, breedMode: child.breedMode || 'O×O', parents: child.parents || null, born: child.born || Date.now(), released: false, weapon: child.weapon || 'none', specialty: child.specialty || '' });
          if (r.hybridLog.length > 160) r.hybridLog = r.hybridLog.slice(-160);
          const prevDisc = r.discovered[child.ai];
          r.discovered[child.ai] = { count: ((prevDisc && prevDisc.count) || 0) + 1, first: (prevDisc && prevDisc.first) || Date.now() };
        } else if (child.sp) {
          r.bestStars = r.bestStars || {};
          if ((child.stars || 1) > (r.bestStars[child.sp] || 0)) r.bestStars[child.sp] = child.stars || 1;
        }
        // register sprite now that id exists
        if (hybChild) child._sig = 'h:' + child.ai + ':' + child.weapon + ':new';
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
  /* 喂食：消耗蛋币，永久改变小鸟属性 / 必杀 / 弹道 */
  App.prototype._labFeedBird = function (b, foodId) {
    const lab = this._labLoad(), r = this._ranchLoad();
    const food = FOODS.find(f => f.id === foodId);
    if (!b || !food) return;
    if (!b.food || typeof b.food !== 'object') b.food = {};
    const fc = b.food;
    if ((r.coins || 0) < food.cost) { lab.msg = '蛋币不够啦（' + food.cn + ' 需要 ' + food.cost + '）！'; Sound.sfx('menu_back', 0.25); return; }
    if (foodId === 'slim' && (fc.slim || 0) >= 3) { lab.msg = b.cn + ' 已经够苗条啦！'; Sound.sfx('menu_back', 0.25); return; }
    if (foodId === 'fat' && (fc.fat || 0) >= 3) { lab.msg = b.cn + ' 已经够壮实啦！'; Sound.sfx('menu_back', 0.25); return; }
    if (foodId === 'bounce' && (fc.bounce || 0) >= 3) { lab.msg = b.cn + ' 已经弹到极限啦！'; Sound.sfx('menu_back', 0.25); return; }
    if (foodId === 'skill') {
      const cur = b.specialty || '';
      const pool = SKILL_SWAP_POOL.filter(s => s !== cur);
      if (!pool.length) return;
      const next = pool[Math.floor(Math.random() * pool.length)];
      b.specialty = next;
      fc.skill = (fc.skill || 0) + 1;
      lab.msg = b.cn + ' 吃下换技糖，必杀技变成「' + (SPECIAL_LABEL[next] || next) + '」！';
    } else if (foodId === 'slim') {
      b.radius = Math.max(0.62, Math.round(numOr(b.radius, 1) * 0.9 * 100) / 100);
      b.density = Math.max(3, Math.round(numOr(b.density, 6) * 0.85 * 10) / 10);
      fc.slim = (fc.slim || 0) + 1;
      lab.msg = b.cn + ' 瘦身成功！体型 ' + b.radius + ' · 重量 ' + b.density;
    } else if (foodId === 'fat') {
      b.radius = Math.min(2.2, Math.round(numOr(b.radius, 1) * 1.12 * 100) / 100);
      b.density = Math.min(22, Math.round(numOr(b.density, 6) * 1.15 * 10) / 10);
      fc.fat = (fc.fat || 0) + 1;
      lab.msg = b.cn + ' 吃成大力士！体型 ' + b.radius + ' · 重量 ' + b.density;
    } else if (foodId === 'drunk') {
      fc.drunk = (fc.drunk || 0) + 1;
      b.drunk = 1;
      lab.msg = b.cn + ' 喝醉了！下次出战飞行轨迹会左摇右晃～';
    } else if (foodId === 'bounce') {
      b.restitution = clamp(Math.round((numOr(b.restitution, 0.25) + 0.16) * 100) / 100, 0, 0.95);
      fc.bounce = (fc.bounce || 0) + 1;
      lab.msg = b.cn + ' 弹力 +0.16（当前 ' + b.restitution + '）！';
    }
    r.coins -= food.cost;
    this._ranchSave();
    Sound.sfx(foodId === 'drunk' ? 'boss_pig_yuck_01' : 'menu_select', 0.42);
  };
  App.prototype._drawLabFeed = function (ctx, mx, top, mw, ph, lab, r, t) {
    const b = r.birds.find(x => x.id === lab.sel) || r.birds[0];
    if (!b) {
      strokeText(ctx, '鸟舍里还没有小鸟，先去孵化一只吧！', mx + mw / 2, top + ph / 2, '900 18px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0);
      return;
    }
    if (!lab.sel) lab.sel = b.id;
    const fc = b.food || {};
    // ---- 选中鸟预览卡
    const cardX = mx + 18, cardY = top + 52, cardW = mw - 36, cardH = 168;
    rf(ctx, cardX + 3, cardY + 4, cardW, cardH, 16, 'rgba(120,80,40,0.16)', null, 0);
    rf(ctx, cardX, cardY, cardW, cardH, 16, 'rgba(255,251,240,0.96)', 'rgba(160,110,50,0.55)', 3);
    const sn = b.ai ? this._ensureHybridSprite(b) : this._ranchEnsureSprite(b);
    const spr = Bank.getSprite(sn);
    const pcx = cardX + 78, pcy = cardY + 84;
    ctx.save();
    ctx.translate(pcx + Math.sin(t * 3.2) * (fc.drunk ? 5 : 1.5), pcy);
    ctx.rotate(Math.sin(t * 6.4) * (fc.drunk ? 0.09 : 0.015));
    const baseSc = spr ? Math.min(104 / spr.h, 104 / spr.w) : 1;
    const sizeK = clamp(0.72 + 0.28 * numOr(b.radius, 1), 0.6, 1.28);
    if (spr) ctx.drawImage(spr.canvas, -spr.w * baseSc * sizeK / 2, -spr.h * baseSc * sizeK / 2, spr.w * baseSc * sizeK, spr.h * baseSc * sizeK);
    ctx.restore();
    if (fc.drunk) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,120,90,0.78)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const wx = pcx - 46, wy = pcy - 46;
      ctx.beginPath(); ctx.moveTo(wx - 10, wy); ctx.quadraticCurveTo(wx - 4, wy - 8, wx + 2, wy); ctx.quadraticCurveTo(wx + 8, wy + 8, wx + 14, wy); ctx.stroke();
      ctx.restore();
    }
    const tx = cardX + 146;
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Microsoft YaHei", "Arial Black", sans-serif'; ctx.fillStyle = '#4a2a0c';
    ctx.fillText(b.cn, tx, cardY + 28, 196);
    ctx.font = '900 13px Arial, sans-serif'; ctx.fillStyle = '#ffb020';
    ctx.fillText('★'.repeat(clamp(b.stars || 1, 1, 5)) + '  ' + (b.gender === 'F' ? '♀ 母' : '♂ 公') + (b.gen ? ' · F' + b.gen : ''), tx, cardY + 52);
    ctx.font = '900 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7a3a9a';
    ctx.fillText('必杀：' + (SPECIAL_LABEL[b.specialty] || '无必杀'), tx, cardY + 76, 196);
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#5a3a1a';
    ctx.fillText('体型 ' + numOr(b.radius, 1).toFixed(2) + '  重量 ' + numOr(b.density, 6).toFixed(1) + '  弹力 ' + clamp(numOr(b.restitution, 0.25), 0, 0.95).toFixed(2), tx, cardY + 100, 196);
    const tags = [];
    if (fc.skill) tags.push('换技×' + fc.skill);
    if (fc.slim) tags.push('瘦×' + fc.slim);
    if (fc.fat) tags.push('壮×' + fc.fat);
    if (fc.drunk) tags.push('醉×' + fc.drunk);
    if (fc.bounce) tags.push('弹×' + fc.bounce);
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = tags.length ? '#c0401a' : '#8a6a42';
    ctx.fillText(tags.length ? '已喂：' + tags.join(' ') : '还没喂过东西～', tx, cardY + 126, 204);
    ctx.fillStyle = '#8a6a42'; ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
    ctx.fillText('喂食永久生效，也会影响它孵化出的后代属性', tx, cardY + 148, 204);
    ctx.restore();
    // ---- 食物卡片（3 + 2）
    const fcw = 116, fch = 132, fgx = 8, fgy = 8;
    const x0 = mx + (mw - (3 * fcw + 2 * fgx)) / 2;
    const y0 = top + 236;
    for (let i = 0; i < FOODS.length; i++) {
      const f = FOODS[i];
      const row = i < 3 ? 0 : 1, col = i < 3 ? i : i - 3;
      const colsInRow = row === 0 ? 3 : 2;
      const rx2 = row === 0 ? x0 + col * (fcw + fgx) : mx + (mw - (colsInRow * fcw + (colsInRow - 1) * fgx)) / 2 + col * (fcw + fgx);
      const ry2 = y0 + row * (fch + fgy);
      const hov = this._mx >= rx2 && this._mx <= rx2 + fcw && this._my >= ry2 && this._my <= ry2 + fch;
      const cap = (f.id === 'slim' || f.id === 'fat' || f.id === 'bounce') ? 3 : 0;
      const cnt = fc[f.id] || 0;
      const maxed = cap > 0 && cnt >= cap;
      const afford = (r.coins || 0) >= f.cost;
      ctx.save();
      ctx.translate(rx2 + fcw / 2, ry2 + fch / 2);
      const k = hov ? 1.04 : 1; ctx.scale(k, k); ctx.translate(-fcw / 2, -fch / 2);
      rf(ctx, 3, 4, fcw, fch, 14, 'rgba(60,30,10,0.2)', null, 0);
      rf(ctx, 0, 0, fcw, fch, 14, maxed ? 'rgba(210,200,185,0.92)' : (hov ? '#fffdf4' : 'rgba(255,248,232,0.96)'), maxed ? 'rgba(150,130,100,0.5)' : (hov ? f.color : 'rgba(140,90,40,0.55)'), hov ? 4 : 3);
      const ig = ctx.createLinearGradient(0, 12, 0, 54);
      ig.addColorStop(0, f.color); ig.addColorStop(1, 'rgba(90,50,20,0.85)');
      ctx.fillStyle = maxed ? '#b0a690' : ig;
      ctx.beginPath(); ctx.arc(fcw / 2, 34, 21, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(60,30,10,0.7)'; ctx.lineWidth = 2.5; ctx.stroke();
      strokeText(ctx, f.sym, fcw / 2, 35, '900 20px "Microsoft YaHei", sans-serif', '#fffbe8', 'rgba(40,20,8,0.75)', 3);
      strokeText(ctx, f.cn, fcw / 2, 68, '900 15px "Microsoft YaHei", sans-serif', maxed ? '#7a6a52' : '#4a2a0c', null, 0);
      strokeText(ctx, f.sub, fcw / 2, 86, 'bold 10px "Microsoft YaHei", sans-serif', maxed ? '#8a7a62' : '#8a5a2a', null, 0);
      const costTxt = maxed ? '已喂满' : (f.cost + ' 蛋币');
      rf(ctx, fcw / 2 - 38, 98, 76, 22, 11, maxed ? 'rgba(160,150,130,0.4)' : (afford ? 'rgba(255,210,60,0.3)' : 'rgba(220,90,70,0.25)'), maxed ? null : (afford ? 'rgba(190,130,20,0.6)' : 'rgba(200,80,60,0.6)'), 1.5);
      strokeText(ctx, costTxt, fcw / 2, 110, '900 11px "Microsoft YaHei", sans-serif', maxed ? '#7a6a52' : (afford ? '#7a3a10' : '#b03a2a'), null, 0);
      if (cap > 0 && !maxed) strokeText(ctx, cnt + '/' + cap, fcw - 12, 16, 'bold 10px "Microsoft YaHei", sans-serif', '#8a6a42', null, 0, 'right');
      ctx.restore();
      if (!maxed) this.buttons.push({ x: rx2, y: ry2, w: fcw, h: fch, cb: () => this._labFeedBird(b, f.id) });
    }
    const msgTxt = lab.msg || '点击食物喂给「' + b.cn + '」：换技糖改必杀 · 减肥药瘦身 · 大力汉堡增重 · 二锅头醉酒乱飞 · 跳跳糖加弹性';
    strokeText(ctx, msgTxt, mx + mw / 2, top + ph - 24, 'bold 11px "Microsoft YaHei", sans-serif', '#8a4a1a', null, 0);
  };
  App.prototype._drawLab = function (ctx) {
    const t = this.time, lab = this._labLoad(), r = this._ranchLoad();
    // 温室背景（PvZ 原版素材）— 孵化基地
    const lbg = window.HubArt && HubArt.imgs && HubArt.imgs.labBg;
    if (lbg) {
      const lk = Math.max(W / lbg.width, H / lbg.height);
      ctx.drawImage(lbg, (W - lbg.width * lk) / 2, (H - lbg.height * lk) / 2, lbg.width * lk, lbg.height * lk);
      ctx.fillStyle = 'rgba(8,12,18,0.58)'; ctx.fillRect(0, 0, W, H);
    } else {
      this._drawYardBG(ctx, t, { dim: 0.52 });
    }
    this._drawVignette(ctx, 0.4, 0.5);
    // ---------------- header
    const tb = ctx.createLinearGradient(0, 0, 0, 64);
    tb.addColorStop(0, 'rgba(30,17,8,0.95)'); tb.addColorStop(1, 'rgba(22,12,6,0.82)');
    ctx.fillStyle = tb; ctx.fillRect(0, 0, W, 64);
    ctx.fillStyle = 'rgba(255,214,120,0.4)'; ctx.fillRect(0, 62, W, 2);
    strokeText(ctx, '孵化基地', 28, 32, '900 28px "Microsoft YaHei", "Arial Black", sans-serif', '#fff1c2', 'rgba(20,10,4,0.9)', 7, 'left');
    strokeText(ctx, 'HATCH BASE · 鸟舍 / AI 杂交 / 鸟队 / 放飞 / 商店', 166, 36, '900 13px "Arial Black", "Microsoft YaHei", sans-serif', '#ffd47a', null, 0, 'left');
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
    // car exit button（点车离开孵化基地，回到进入前的页面）
    const carImg = window.HubArt && HubArt.imgs && HubArt.imgs.car;
    const bw = 188, bh = 40, bx = W - bw - 20, by = 12;
    const hovB = this._mx >= bx && this._mx <= bx + bw && this._my >= by && this._my <= by + bh;
    rf(ctx, bx + 2, by + 3, bw, bh, 20, 'rgba(0,0,0,0.3)', null, 0);
    rf(ctx, bx, by, bw, bh, 20, hovB ? '#8a5a2a' : 'rgba(20,16,10,0.78)', hovB ? '#ffe27a' : 'rgba(255,225,160,0.65)', hovB ? 3 : 2.5);
    if (carImg) {
      const ch3 = 30, cw3 = ch3 * carImg.width / carImg.height;
      ctx.save();
      ctx.beginPath(); rr(ctx, bx + 6, by + 4, 52, bh - 8, 12); ctx.clip();
      ctx.drawImage(carImg, bx + 8, by + (bh - ch3) / 2, Math.min(cw3, 48), ch3);
      ctx.restore();
    }
    strokeText(ctx, '离开孵化基地', bx + 60, by + bh / 2 + 1, '900 15px "Microsoft YaHei", sans-serif', '#ffe9b8', null, 0, 'left');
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
      strokeText(ctx, label, x + w / 2, top + 31, '900 13px "Microsoft YaHei", sans-serif', active ? '#3a1c06' : '#ffe9c8', null, 0);
      this.buttons.push({ x: x, y: top + 12, w: w, h: 36, cb: cb });
    };
    tab(lx + 15, 93, '① 选父母', lab.mode === 'breed', () => setMode('breed'));
    tab(lx + 112, 93, '② 编入鸟队', lab.mode === 'team', () => setMode('team'));
    tab(lx + 209, 93, '③ 喂食', lab.mode === 'feed', () => setMode('feed'));
    tab(lx + 306, 93, '④ 放飞', lab.mode === 'release', () => setMode('release'));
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
      const isPa = lab.mode === 'breed' && lab.pa === b.id, isPb = lab.mode === 'breed' && lab.pb === b.id;
      const isRel = lab.mode === 'release' && (lab.sel === b.id || lab.releaseAsk === b.id);
      const isFeedSel = lab.mode === 'feed' && lab.sel === b.id;
      const slotIdx = r.loadout.indexOf(b.id);
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      const k = hov ? 1.03 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -chh / 2);
      const hyb = isHybridBird(b), aiArt = !!b.ai;
      rf(ctx, 3, 4, cw, chh, 14, 'rgba(0,0,0,0.35)', null, 0);
      rf(ctx, 0, 0, cw, chh, 14, hyb ? '#3a2452' : (aiArt ? '#1f4e56' : '#5a3418'), isRel ? '#ff7a6a' : (isPa ? '#8fd0ff' : (isPb ? '#ff9bd0' : (isFeedSel ? '#ffd23a' : (hov ? '#ffe85a' : 'rgba(240,192,150,0.5)')))), (isPa || isPb || isRel || isFeedSel) ? 4 : 3);
      rf(ctx, 6, 6, cw - 12, chh - 12, 10, hyb ? 'rgba(70,42,100,0.86)' : (aiArt ? 'rgba(28,70,78,0.9)' : 'rgba(250,240,220,0.94)'), null, 0);
      // sprite
      const sprName = b.ai ? this._ensureHybridSprite(b) : this._ranchEnsureSprite(b);
      const spr = Bank.getSprite(sprName);
      if (spr) { const sc = Math.min(74 / spr.h, 72 / spr.w); ctx.drawImage(spr.canvas, 10, 14, spr.w * sc, spr.h * sc); }
      // name & info
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '900 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = aiArt ? '#fff6dc' : '#4a2a0c';
      ctx.fillText(b.cn, 86, 26, 92);
      // gacha star rating (top-right)
      ctx.textAlign = 'right'; ctx.font = '900 12px Arial, sans-serif'; ctx.fillStyle = '#ffb020';
      ctx.fillText('★'.repeat(clamp(b.stars || 1, 1, 5)), cw - 10, 13);
      ctx.textAlign = 'left';
      ctx.font = '900 12px "Arial Black", sans-serif';
      ctx.fillStyle = b.gender === 'F' ? '#ff5a9a' : '#2a7dff';
      ctx.fillText((b.gender === 'F' ? '♀ 母' : '♂ 公') + (b.gen ? ' · F' + b.gen : ''), 86, 46);
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = aiArt ? '#ffd47a' : '#8a5a2a';
      ctx.fillText('技能：' + (SPECIAL_LABEL[b.specialty] || '无必杀'), 86, 66, 92);
      ctx.fillStyle = hyb ? '#e2b8ff' : (aiArt ? '#a8ecf0' : '#a8732a');
      ctx.fillText(lab.mode === 'release' ? '点击放飞 · +' + this._ranchReleaseCoins(b) + ' 蛋币' : (lab.mode === 'feed' ? ('体' + numOr(b.radius, 1).toFixed(2) + ' 重' + numOr(b.density, 6).toFixed(1) + ((b.food && b.food.drunk) ? ' 醉' : '')) : (b.weapon && b.weapon !== 'none' ? (WEAPONS.find(w => w[0] === b.weapon) || ['', ''])[1] + ' · ' : '') + (slotIdx >= 0 ? '出战 #' + (slotIdx + 1) : '待命')), 86, 86, 92);
      ctx.restore();
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: chh, cb: () => {
        if (lab.mode === 'feed') {
          lab.sel = b.id; lab.msg = ''; Sound.sfx('menu_select', 0.26);
        } else if (lab.mode === 'release') {
          lab.sel = b.id; lab.releaseAsk = b.id; lab.msg = ''; Sound.sfx('menu_select', 0.26);
        } else if (lab.mode === 'team') {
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
      strokeText(ctx, '共 ' + r.birds.length + ' 只伙伴 · ' + (lab.mode === 'release' ? '点击小鸟即可放飞 · 图鉴记录保留' : (lab.mode === 'feed' ? '点击小鸟选中 · 中间喂食改属性/必杀/弹道' : '每关首通赢小鸟卡 · 重复卡送新伙伴')), lx + lw / 2, bot - 24, 'bold 13px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0);
    }
    // ---------------- CENTER: breeding stage
    const mx = 452, mw = 400;
    rf(ctx, mx + 5, top + 7, mw, ph, 20, 'rgba(0,0,0,0.42)', null, 0);
    rf(ctx, mx, top, mw, ph, 20, 'rgba(255,247,230,0.95)', '#6a3c14', 5);
    strokeText(ctx, lab.mode === 'feed' ? '喂食实验台' : '杂交孵化', mx + mw / 2, top + 32, '900 24px "Microsoft YaHei", "Arial Black", sans-serif', '#5a2f0e', null, 0);
    if (lab.mode === 'feed') {
      this._drawLabFeed(ctx, mx, top, mw, ph, lab, r, t);
    } else {
    const pa = r.birds.find(b => b.id === lab.pa), pb = r.birds.find(b => b.id === lab.pb);
    const drawParent = (cx, cy, bird, label, ring) => {
      rf(ctx, cx - 52, cy - 52, 104, 104, 16, 'rgba(60,36,14,0.10)', ring, 4);
      strokeText(ctx, label, cx, cy - 68, '900 15px "Microsoft YaHei", sans-serif', ring, null, 0);
      if (bird) {
        const sn = bird.ai ? this._ensureHybridSprite(bird) : this._ranchEnsureSprite(bird);
        const spr = Bank.getSprite(sn);
        if (spr) { const sc = Math.min(82 / spr.h, 86 / spr.w); ctx.drawImage(spr.canvas, cx - spr.w * sc / 2, cy - spr.h * sc / 2, spr.w * sc, spr.h * sc); }
      } else strokeText(ctx, '点左侧选择', cx, cy + 2, 'bold 14px "Microsoft YaHei", sans-serif', 'rgba(90,60,30,0.6)', null, 0);
    };
    const py1 = top + 122, py2 = top + 282;
    drawParent(mx + 98, py1, pa, '父方 ♂' + (pa && pa.gen ? ' · F' + pa.gen : ''), '#2a7dff');
    drawParent(mx + 98, py2, pb, '母方 ♀' + (pb && pb.gen ? ' · F' + pb.gen : ''), '#ff5a9a');
    strokeText(ctx, '＋', mx + 20, (py1 + py2) / 2, '900 26px Arial, sans-serif', '#8a5a2a', null, 0);
    strokeText(ctx, pa ? pa.cn : '—', mx + 98, py1 + 66, '900 15px "Microsoft YaHei", sans-serif', '#4a2a0c', null, 0);
    strokeText(ctx, pb ? pb.cn : '—', mx + 98, py2 + 66, '900 15px "Microsoft YaHei", sans-serif', '#4a2a0c', null, 0);
    strokeText(ctx, '→', mx + 184, (py1 + py2) / 2 + 22, '900 44px "Arial Black", sans-serif', '#c0401a', null, 0);
    // child preview circle
    const ccx = mx + 294, ccy = (py1 + py2) / 2;
    ctx.save();
    ctx.beginPath(); ctx.arc(ccx, ccy, 78, 0, 6.2832);
    const cg = ctx.createRadialGradient(ccx - 20, ccy - 24, 10, ccx, ccy, 84);
    cg.addColorStop(0, '#fff3c8'); cg.addColorStop(1, '#e8b860');
    ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 5; ctx.setLineDash([8, 7]); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    if (pa && pb && pa.id !== pb.id) {
      // child preview: same rule as _breedBirds (without the random gacha / mutation roll)
      const pred = predictBreed(pa, pb);
      const sig = [pa.id, pb.id, lab.weapon || 'none', pred.kind, pred.artKey || '', pred.spKey || ''].join('|');
      if (lab._prevSig !== sig || !lab._prevCan) {
        lab._prevSig = sig;
        if (pred.kind === 'same_original') {
          const form = this._speciesDefaultForm(pred.spKey) || {};
          const tmp = { id: 'prev_' + pred.spKey + '_' + (lab.weapon || 'none'), sp: pred.spKey, kind: pa.kind || 'classic', sprite: form.sprite || '', ai: pred.artKey, weapon: lab.weapon || 'none' };
          const sn = this._ranchEnsureSprite(tmp);
          const spr = Bank.getSprite(sn);
          if (spr) { const c2 = document.createElement('canvas'); c2.width = 240; c2.height = 240; c2.getContext('2d').drawImage(spr.canvas, 0, 0, 240, 240); lab._prevCan = c2; } else lab._prevCan = null;
        } else {
          lab._prevCan = this._buildHybridAICanvas({ ai: pred.artKey, ma: pb.sp, fa: pa.sp, weapon: lab.weapon, mutate: pred.artKey === 'h_purple_star' || pred.artKey === 'f2_purple_star' });
        }
      }
      const pc = lab._prevCan;
      if (pc) ctx.drawImage(pc, ccx - 66, ccy - 66, 132, 132);
      strokeText(ctx, pred.label, ccx, ccy + 92, '900 12px "Microsoft YaHei", sans-serif', pred.kind === 'f2' || pred.kind === 'same_hybrid' ? '#7a3a9a' : '#8a5a2a', null, 0, 'center');
      strokeText(ctx, pred.hint, ccx, ccy + 109, 'bold 11px "Microsoft YaHei", sans-serif', '#8a5a2a', null, 0, 'center');
    } else strokeText(ctx, '？', ccx, ccy + 2, '900 46px "Arial Black", sans-serif', 'rgba(120,80,40,0.45)', null, 0);
    // weapon selector
    const wy = top + 368;
    strokeText(ctx, '装配武器（可选）：', mx + mw / 2, wy, '900 15px "Microsoft YaHei", sans-serif', '#5a2f0e', null, 0);
    for (let i = 0; i < WEAPONS.length; i++) {
      const wk = WEAPONS[i][0], wl = WEAPONS[i][1];
      const bx2 = mx + 20 + i * 61, bw2 = 56, bh2 = 46;
      const sel = lab.weapon === wk;
      const hov = this._mx >= bx2 && this._mx <= bx2 + bw2 && this._my >= wy + 12 && this._my <= wy + 12 + bh2;
      rf(ctx, bx2, wy + 12, bw2, bh2, 12, sel ? '#ffd23a' : (hov ? '#f0c890' : 'rgba(120,80,40,0.14)'), sel ? '#3b1e0a' : 'rgba(90,52,16,0.5)', sel ? 4 : 2);
      if (wk !== 'none') { try { if (this._drawLabWeapon) this._drawLabWeapon(ctx, wk, bx2 + bw2 / 2, wy + 12 + bh2 / 2 - 4, 0.38); } catch (e) {} }
      else strokeText(ctx, '∅', bx2 + bw2 / 2, wy + 12 + bh2 / 2 - 2, '900 20px Arial, sans-serif', '#7a4a1e', null, 0);
      strokeText(ctx, wl, bx2 + bw2 / 2, wy + 12 + bh2 + 9, 'bold 11px "Microsoft YaHei", sans-serif', sel ? '#7a3a10' : '#8a6a42', null, 0);
      this.buttons.push({ x: bx2, y: wy + 12, w: bw2, h: bh2 + 12, cb: () => { lab.weapon = wk; lab.msg = ''; Sound.sfx('menu_select', 0.24); } });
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
        strokeText(ctx, '★'.repeat(clamp(b.stars || 1, 1, 5)), x + scw - 8, y + 14, '900 10px Arial, sans-serif', '#ffb020', 'rgba(60,30,4,0.85)', 3, 'right');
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
        '· 每关首通赢「小鸟卡」，抽卡 1~5★ 属性随机',
        '· 同种原版×原版 → 原版鸟，有概率升星提属性',
        '· 原始×不同原始 → F1；杂交×原始/不同杂交互配 → F2',
        '· 同种杂交互配 → 同种杂交鸟，属性固定同父母',
        '· F2 技能按原版祖先各 25% 概率 · 10% 变异',
        '· ③ 喂食：换技糖改必杀 / 减肥药 / 大力汉堡 / 二锅头 / 跳跳糖',
        '· 原创青 / 紫 / 金 / 银鸟加入卡池，带全新必杀'
      ];
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      let ly2 = ty2 + 22;
      for (const ln of tips) { if (ly2 > ty2 + th2 - 8) break; ctx.fillText(ln, rx + 90, ly2, rw - 106); ly2 += 25; }
      ctx.restore();
    } else {
      strokeText(ctx, '每关首通赢小鸟卡 · 三种配对都能孵化 · ③ 可放飞小鸟', rx + rw / 2, ty2 + 34, 'bold 13px "Microsoft YaHei", sans-serif', '#5a2f0e', null, 0, 'center');
    }
    // ---------------- release confirm modal (放飞小鸟)
    if (lab.releaseAsk && !lab.reveal) {
      const rb = r.birds.find(x => x.id === lab.releaseAsk);
      if (!rb) lab.releaseAsk = null;
      else {
        const prevButtons = this.buttons; this.buttons = [];
        ctx.save();
        ctx.fillStyle = 'rgba(8,6,12,0.62)'; ctx.fillRect(0, 0, W, H);
        const pw3 = 520, ph3 = 330, px3 = W / 2 - pw3 / 2, py3 = H / 2 - ph3 / 2 - 10;
        rf(ctx, px3 + 8, py3 + 10, pw3, ph3, 24, 'rgba(0,0,0,0.4)', null, 0);
        rf(ctx, px3, py3, pw3, ph3, 24, '#3a2414', '#ffd23a', 5);
        rf(ctx, px3 + 14, py3 + 14, pw3 - 28, ph3 - 28, 16, '#fff7e6', 'rgba(110,70,25,0.55)', 3);
        const sn3 = rb.ai ? this._ensureHybridSprite(rb) : this._ranchEnsureSprite(rb);
        const spr3 = Bank.getSprite(sn3);
        if (spr3) { const sc3 = Math.min(140 / spr3.h, 140 / spr3.w); ctx.drawImage(spr3.canvas, px3 + 36, py3 + 56, spr3.w * sc3, spr3.h * sc3); }
        const gain3 = this._ranchReleaseCoins(rb);
        ctx.save();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = '900 26px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#5a2f0e';
        ctx.fillText('放飞「' + rb.cn + '」？', px3 + 200, py3 + 62);
        ctx.font = '900 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = rb.gender === 'F' ? '#e0408a' : '#1f5fc0';
        ctx.fillText((rb.gender === 'F' ? '♀ 母鸟' : '♂ 公鸟') + ' · ' + (rb.gen ? 'F' + rb.gen + ' 杂交种' : '原始鸟'), px3 + 200, py3 + 92);
        ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#4a3318';
        ctx.fillText('它会离开鸟舍，你将获得 ' + gain3 + ' 蛋币。', px3 + 200, py3 + 126);
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7a5a34';
        ctx.fillText('图鉴里的发现与培育记录会保留，', px3 + 200, py3 + 154);
        ctx.fillText('已编入鸟队的格子会自动空出。', px3 + 200, py3 + 176);
        ctx.restore();
        const yb = py3 + ph3 - 74, wb = 190, hb = 46;
        const bx1 = px3 + 44, bx2 = px3 + pw3 - 44 - wb;
        const hov1 = this._mx >= bx1 && this._mx <= bx1 + wb && this._my >= yb && this._my <= yb + hb;
        rf(ctx, bx1, yb, wb, hb, 14, hov1 ? '#e8604a' : '#c8402a', '#4a1408', 3);
        strokeText(ctx, '确认放飞 ✈', bx1 + wb / 2, yb + hb / 2 + 1, '900 17px "Microsoft YaHei", sans-serif', '#fff6ec', null, 0);
        this.buttons.push({ x: bx1, y: yb, w: wb, h: hb, cb: () => {
          const res = this._ranchReleaseBird(rb.id);
          lab.releaseAsk = null;
          if (res) { lab.msg = '已放飞 ' + res.bird.cn + '，获得 ' + res.gain + ' 蛋币'; Sound.sfx('star_1', 0.45); }
          else Sound.sfx('menu_back', 0.25);
        } });
        const hov2 = this._mx >= bx2 && this._mx <= bx2 + wb && this._my >= yb && this._my <= yb + hb;
        rf(ctx, bx2, yb, wb, hb, 14, hov2 ? '#ffe86a' : '#ffd84a', '#4a2408', 3);
        strokeText(ctx, '再想想', bx2 + wb / 2, yb + hb / 2 + 1, '900 17px "Microsoft YaHei", sans-serif', '#3a1c06', null, 0);
        this.buttons.push({ x: bx2, y: yb, w: wb, h: hb, cb: () => { lab.releaseAsk = null; Sound.sfx('menu_back', 0.25); } });
        ctx.restore();
      }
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
      const sn = ch.ai ? this._ensureHybridSprite(ch) : this._ranchEnsureSprite(ch);
      const spr = Bank.getSprite(sn);
      if (spr) { const sc = Math.min(220 / spr.h, 220 / spr.w); ctx.drawImage(spr.canvas, px2 + 48, py2 + 70, spr.w * sc, spr.h * sc); }
      ctx.save();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.font = '900 15px "Arial Black", "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#b06a24';
      ctx.fillText('孵 化 成 功 · NEW HATCHLING', px2 + 292, py2 + 52);
      ctx.font = '900 34px "Microsoft YaHei", "Arial Black", sans-serif'; ctx.fillStyle = '#4a2a0c';
      ctx.fillText(ch.cn, px2 + 292, py2 + 90, 300);
      ctx.font = '900 16px "Arial Black", sans-serif'; ctx.fillStyle = '#a36a2a';
      ctx.fillText(ch.en, px2 + 292, py2 + 118, 300);
      // gacha stars
      const rvStars = clamp(ch.stars || 1, 1, 5);
      ctx.font = '900 22px Arial, sans-serif'; ctx.fillStyle = '#ffb020';
      ctx.fillText('★'.repeat(rvStars) + '☆'.repeat(5 - rvStars), px2 + 292, py2 + 144, 300);
      const modeTxt = ch.breedCase === 'same_original' ? '同种原版 · 抽卡' : (ch.breedCase === 'same_hybrid' ? '同种杂交 · 属性固定' : (BREED_MODE_LABEL[ch.breedMode] || ''));
      const tierTxt = ch.tier === 2 ? '杂交二代' : (ch.tier === 1 ? '杂交一代' : '原版鸟');
      ctx.font = '900 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = ch.gender === 'F' ? '#e0408a' : '#1f5fc0';
      ctx.fillText((ch.gender === 'F' ? '♀ 母鸟' : '♂ 公鸟') + '  ·  ' + tierTxt + '  ·  ' + modeTxt + (ch.mutate ? '  ·  变异' : ''), px2 + 292, py2 + 172, 300);
      ctx.font = '900 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#5a2f0e';
      ctx.fillText('必杀技：' + (SPECIAL_LABEL[ch.specialty] || '无必杀'), px2 + 292, py2 + 202);
      ctx.fillText('武器：' + (WEAPONS.find(w => w[0] === ch.weapon) || ['', '无武器'])[1], px2 + 292, py2 + 230);
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6a4a22';
      ctx.fillText('体型 ' + ch.radius + ' · 重量 ' + ch.density + ' · 父母：' + ch.parents.pa.cn + ' × ' + ch.parents.pb.cn, px2 + 292, py2 + 258, 300);
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a5a2a';
      const dl = wrap(ctx, ch.desc, 300);
      dl.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, px2 + 292, py2 + 286 + i * 20));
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

  /* ---------------------------------------------------------------- lobby: redesigned hub with PvZ almanac + Dave's car */
  const LOBBY_HINTS2 = [
    '点一张游戏卡片，马上开打！',
    '点我的车，就能进出孵化基地！',
    '点左边的图鉴书，翻翻小鸟图鉴！',
    '想再听我唠叨？点右上角「戴夫教学」！',
    '攒蛋币去孵化基地孵新鸟吧！'
  ];
  function lobbyStar(ctx, cx, cy, r, fill, stroke) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r;
      ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2, r * 0.16); ctx.lineJoin = 'round'; ctx.stroke(); }
    ctx.restore();
  }
  App.prototype._drawLobby = function (ctx) {
    const t = this.time;
    if (!this._hubStats) this._computeHubStats();
    const r = this._ranchLoad();
    const st = this._hubStats;
    // ---------------- backdrop: 官方经典版欢迎画面 + 柔和压暗
    const bd = this._entryBackdropCanvas ? this._entryBackdropCanvas('classic', this._hubCardTheme('classic')) : null;
    if (bd) ctx.drawImage(bd, 0, 0, W, H); else this._drawYardBG(ctx, t, { dim: 0.34 });
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, 'rgba(8,10,20,0.68)'); veil.addColorStop(0.42, 'rgba(8,10,20,0.48)'); veil.addColorStop(1, 'rgba(6,8,16,0.8)');
    ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);

    // ---------------- top bar
    const tb = ctx.createLinearGradient(0, 0, 0, 68);
    tb.addColorStop(0, 'rgba(26,15,8,0.96)'); tb.addColorStop(1, 'rgba(18,10,6,0.88)');
    ctx.fillStyle = tb; ctx.fillRect(0, 0, W, 66);
    ctx.fillStyle = 'rgba(255,214,120,0.5)'; ctx.fillRect(0, 65, W, 2);
    strokeText(ctx, '疯狂戴夫的游戏大厅', 28, 26, '900 25px "Microsoft YaHei", "Arial Black", sans-serif', '#fff1c2', 'rgba(24,12,4,0.9)', 6, 'left');
    strokeText(ctx, 'ANGRY BIRDS 6-IN-1 LOBBY · 六部曲官方原版合集', 30, 50, 'bold 11px "Arial Black", "Microsoft YaHei", sans-serif', '#ffd47a', null, 0, 'left');
    // stars chip
    const chipY = 17, chipH = 34;
    rf(ctx, 626, chipY, 138, chipH, 17, 'rgba(255,210,60,0.14)', 'rgba(255,220,120,0.55)', 2);
    lobbyStar(ctx, 648, 34, 11, '#ffd928', '#7a4a00');
    strokeText(ctx, String(st.total), 666, 35, '900 18px "Arial Black", "Microsoft YaHei", sans-serif', '#fff3cf', null, 0, 'left');
    strokeText(ctx, '累计星星', 708, 35, 'bold 12px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0, 'left');
    // coins chip
    rf(ctx, 774, chipY, 128, chipH, 17, 'rgba(255,210,60,0.14)', 'rgba(255,220,120,0.55)', 2);
    ctx.save();
    ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(796, 34, 10, 12, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a00'; ctx.font = '900 10px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('蛋', 796, 35);
    ctx.restore();
    strokeText(ctx, '蛋币 ' + (r.coins || 0), 812, 35, '900 15px "Microsoft YaHei", Arial, sans-serif', '#ffe27a', null, 0, 'left');
    // team toggle pill
    const teamOn = !!r.useTeam;
    const tgx = 912, tgy = 14, tgw = 206, tgh = 38;
    const hovT = this._mx >= tgx && this._mx <= tgx + tgw && this._my >= tgy && this._my <= tgy + tgh;
    rf(ctx, tgx, tgy, tgw, tgh, 19, teamOn ? '#3f9a4a' : (hovT ? '#8a5a2a' : 'rgba(60,38,20,0.9)'), teamOn ? '#c8ffd0' : 'rgba(255,220,150,0.55)', 3);
    strokeText(ctx, '关卡鸟队：' + (teamOn ? '开启' : '原版'), tgx + tgw / 2, tgy + tgh / 2 + 1, '900 15px "Microsoft YaHei", Arial, sans-serif', '#fff8e6', null, 0);
    this.buttons.push({ x: tgx, y: tgy, w: tgw, h: tgh, cb: () => { r.useTeam = !r.useTeam; this._ranchSave(); Sound.sfx('menu_select', 0.3); } });
    // Dave tutorial pill
    this._hubPill(ctx, 1194, 34, 128, 38, '戴夫教学', () => { Sound.sfx('menu_select', 0.3); this._openDave(); },
      { bg: 'rgba(44,110,60,0.92)', bgHover: '#3f8b52', fg: '#eaffe9', border: 'rgba(190,255,200,0.7)', fontSize: 16 });

    // ---------------- six version cards (2 columns x 3 rows)
    const games = this._lobbyGameList();
    const x0 = 28, y0 = 84, cw = 442, ch = 166, gx = 14, gy = 12;
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      const col = i % 2, row = (i / 2) | 0;
      const x = x0 + col * (cw + gx), y = y0 + row * (ch + gy) + Math.sin(t * 1.2 + i * 0.7) * 1.5;
      const hov = this._mx >= x && this._mx <= x + cw && this._my >= y && this._my <= y + ch;
      const prog = (st.cards[g.id] || { stars: 0, max: 1, done: 0, total: 0 });
      const theme = this._hubCardTheme(g.id);
      ctx.save();
      ctx.translate(x + cw / 2, y + ch / 2);
      const k = hov ? 1.022 : 1; ctx.scale(k, k); ctx.translate(-cw / 2, -ch / 2);
      rf(ctx, 5, 7, cw, ch, 20, 'rgba(0,0,0,0.42)', null, 0);
      const cbg = ctx.createLinearGradient(0, 0, 0, ch);
      cbg.addColorStop(0, hov ? '#33263a' : '#2a2030'); cbg.addColorStop(1, '#1c1422');
      rf(ctx, 0, 0, cw, ch, 20, cbg, hov ? '#ffe85a' : 'rgba(240,192,96,0.82)', hov ? 4.5 : 3.5);
      // art window (left)
      const ax = 10, ay = 10, aw = 196, ah = ch - 20;
      ctx.save();
      rr(ctx, ax, ay, aw, ah, 14); ctx.clip();
      this._miniDraw(ctx, g.id, theme, ax, ay, aw, ah, 0);
      const ag = ctx.createLinearGradient(0, ay + ah - 66, 0, ay + ah);
      ag.addColorStop(0, 'rgba(10,8,16,0)'); ag.addColorStop(1, 'rgba(10,8,16,0.78)');
      ctx.fillStyle = ag; ctx.fillRect(ax, ay + ah - 66, aw, 66);
      ctx.restore();
      rf(ctx, ax, ay, aw, ah, 14, null, 'rgba(255,220,150,0.5)', 2.5);
      // tag
      rf(ctx, ax + 8, ay + 8, 34, 22, 8, 'rgba(20,12,8,0.82)', 'rgba(255,220,150,0.7)', 2);
      strokeText(ctx, g.tag, ax + 25, ay + 19, '900 13px "Arial Black", sans-serif', '#ffe27a', null, 0);
      // logo bottom-center of art
      const big = 'ANGRY BIRDS ' + g.big;
      this._hubDrawLogoOrText(ctx, g.id, g.logo, big, ax + aw / 2 - 18, ay + ah - 42, 150, 44, g.c1, g.c2);
      // cast bird bottom-right
      let sp = g.bird;
      if (g.id === 'rio') sp = this._verDefSprite ? this._verDefSprite('rio', 'R2_RedBird') : null;
      else if (g.id === 'sw') sp = this._verDefSprite ? this._verDefSprite('sw', 'RedBird_3') : null;
      else if (g.id === 'sw2') sp = this._verDefSprite ? this._verDefSprite('sw2', 'BirdYoda') : null;
      if (sp) {
        ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(ax + aw - 24, ay + ah - 11, 20, 5, 0, 0, 6.2832); ctx.fill(); ctx.restore();
        this._hubDrawSpriteFit(ctx, g.id, sp, ax + aw - 24, ay + ah - 24 + Math.sin(t * 2.1 + i) * 2.5, 48);
      }
      // text block (right)
      const tx = 222, tw = cw - tx - 18;
      strokeText(ctx, g.big, tx, 38, '900 28px "Arial Black", Impact, "Microsoft YaHei", sans-serif', hov ? '#ffe85a' : '#fff6dc', 'rgba(16,8,4,0.92)', 5, 'left');
      strokeText(ctx, g.sub, tx, 66, 'bold 14px "Microsoft YaHei", sans-serif', '#d8c49c', 'rgba(16,8,4,0.75)', 3, 'left');
      // progress bar
      const pbx = tx, pby = 96, pbw = tw;
      rf(ctx, pbx, pby, pbw, 11, 5.5, 'rgba(255,255,255,0.14)', null, 0);
      if (prog.max > 0 && prog.stars > 0) rf(ctx, pbx, pby, Math.max(8, pbw * Math.min(1, prog.stars / prog.max)), 11, 5.5, '#ffc22e', null, 0);
      lobbyStar(ctx, pbx + 10, pby + 30, 8, '#ffd928', '#7a4a00');
      strokeText(ctx, prog.stars + '/' + prog.max, pbx + 24, pby + 31, '900 14px "Arial Black", "Microsoft YaHei", sans-serif', '#ffe27a', null, 0, 'left');
      strokeText(ctx, prog.done + '/' + prog.total + ' 关', tx + tw, pby + 31, 'bold 13px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0, 'right');
      // enter pill bottom-right
      const epw = 92, eph = 26, epx = tx + tw - epw, epy = ch - 34;
      rf(ctx, epx, epy, epw, eph, 13, hov ? '#ffd84a' : 'rgba(255,210,60,0.18)', hov ? '#4a2408' : 'rgba(255,220,120,0.6)', 2);
      strokeText(ctx, '进入 ▶', epx + epw / 2, epy + eph / 2 + 1, '900 13px "Microsoft YaHei", sans-serif', hov ? '#3a1c06' : '#ffe27a', null, 0);
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: cw, h: ch, cb: () => { Sound.sfx('menu_select', 0.35); g.open(); } });
    }

    // ---------------- bottom utility buttons: story + gallery
    const uy = 620, uh = 80, ugx = 14, uw = (cw * 2 + gx - ugx) / 2;
    const utils = [
      { id: 'story', title: '联动篇章', en: 'STORY', sub: '7 页剧情 · 8 期漫画桥段', c1: '#ffb45a', c2: '#7a3a12', sym: 'comic' },
      { id: 'gallery', title: '原版画廊', en: 'GALLERY', sub: '六部曲官方画面 · 幻灯片', c1: '#ffe27a', c2: '#4a3a12', sym: 'play' }
    ];
    for (let i = 0; i < utils.length; i++) {
      const u = utils[i];
      const x = x0 + i * (uw + ugx), y = uy;
      const hov = this._mx >= x && this._mx <= x + uw && this._my >= y && this._my <= y + uh;
      ctx.save();
      ctx.translate(x + uw / 2, y + uh / 2);
      const k = hov ? 1.025 : 1; ctx.scale(k, k); ctx.translate(-uw / 2, -uh / 2);
      rf(ctx, 4, 6, uw, uh, 18, 'rgba(0,0,0,0.4)', null, 0);
      const bg = ctx.createLinearGradient(0, 0, 0, uh);
      bg.addColorStop(0, hov ? 'rgba(66,46,30,0.97)' : 'rgba(42,28,18,0.95)'); bg.addColorStop(1, 'rgba(22,14,10,0.95)');
      rf(ctx, 0, 0, uw, uh, 18, bg, hov ? u.c1 : 'rgba(240,192,96,0.72)', hov ? 4 : 3);
      const icx = 48, icy = uh / 2;
      rf(ctx, icx - 27, icy - 27, 54, 54, 27, u.c2, u.c1, 3);
      ctx.save();
      ctx.translate(icx, icy); ctx.fillStyle = u.c1; ctx.strokeStyle = u.c1; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (u.sym === 'comic') {
        ctx.beginPath(); for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, rr2 = j % 2 ? 10 : 18; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * rr2, Math.sin(a) * rr2); } ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(15, 0); ctx.lineTo(-10, 14); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      strokeText(ctx, u.title, 90, 28, '900 22px "Microsoft YaHei", "Arial Black", sans-serif', hov ? '#ffe85a' : '#fff3cf', 'rgba(14,8,4,0.9)', 5, 'left');
      strokeText(ctx, u.sub, 91, 54, 'bold 12px "Microsoft YaHei", sans-serif', '#d8c49c', null, 0, 'left');
      strokeText(ctx, u.en, uw - 26, uh / 2 + 1, '900 13px "Arial Black", sans-serif', u.c1, null, 0, 'right');
      ctx.restore();
      this.buttons.push({ x: x, y: y, w: uw, h: uh, cb: () => {
        Sound.sfx('menu_select', 0.32);
        if (u.id === 'story') this._openStory(this._lastStoryPage || 0);
        else this._openGallery();
      } });
    }

    // ---------------- right scene panel: Dave + car (lab) + PvZ almanac (codex)
    const mx = 952, my = 84, mw = 302, mh = 616;
    rf(ctx, mx + 6, my + 8, mw, mh, 24, 'rgba(0,0,0,0.45)', null, 0);
    ctx.save();
    rr(ctx, mx, my, mw, mh, 24); ctx.clip();
    const sky = ctx.createLinearGradient(0, my, 0, my + mh);
    sky.addColorStop(0, '#7cc8f4'); sky.addColorStop(0.52, '#cdeeff'); sky.addColorStop(0.62, '#e8f8d8'); sky.addColorStop(0.72, '#7fd257'); sky.addColorStop(1, '#3f8f36');
    ctx.fillStyle = sky; ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = 'rgba(255,246,170,0.45)'; ctx.beginPath(); ctx.arc(mx + 252, my + 56, 46, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(mx + 252, my + 56, 26, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const c of [[mx + 52, my + 172, 38], [mx + 220, my + 208, 30]]) {
      const dx = Math.sin(t * 0.5 + c[0]) * 6;
      ctx.beginPath(); ctx.ellipse(c[0] + dx, c[1], c[2], c[2] * 0.34, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(c[0] + c[2] * 0.55 + dx, c[1] - c[2] * 0.2, c[2] * 0.62, c[2] * 0.3, 0, 0, 6.2832); ctx.fill();
    }
    ctx.fillStyle = '#8fd46a'; ctx.beginPath(); ctx.ellipse(mx + 40, my + 470, 180, 80, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(mx + 280, my + 480, 200, 90, 0, 0, 6.2832); ctx.fill();
    const lawn = ctx.createLinearGradient(0, my + 470, 0, my + mh);
    lawn.addColorStop(0, '#86d95a'); lawn.addColorStop(1, '#3b8c32');
    ctx.fillStyle = lawn; ctx.fillRect(mx, my + 470, mw, mh - 470);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 5; i++) ctx.fillRect(mx + 8 + i * 62, my + 470, 30, mh - 470);
    const pvg = ctx.createRadialGradient(mx + mw / 2, my + mh / 2, 120, mx + mw / 2, my + mh / 2, 420);
    pvg.addColorStop(0, 'rgba(0,0,0,0)'); pvg.addColorStop(1, 'rgba(10,14,26,0.36)');
    ctx.fillStyle = pvg; ctx.fillRect(mx, my, mw, mh);
    ctx.restore();
    rf(ctx, mx, my, mw, mh, 24, null, '#ffd27a', 4.5);

    // speech bubble at top
    const bark = this._daveBarkActive ? this._daveBarkActive() : null;
    const hint = bark ? bark.text : LOBBY_HINTS2[Math.floor(t / 4.6) % LOBBY_HINTS2.length];
    rf(ctx, mx + 20, my + 18, mw - 36, 88, 22, 'rgba(0,0,0,0.22)', null, 0);
    rf(ctx, mx + 16, my + 12, mw - 36, 88, 22, '#fffdf2', '#3a2410', 4);
    ctx.save(); ctx.fillStyle = '#fffdf2';
    ctx.beginPath(); ctx.moveTo(mx + mw / 2 - 16, my + 99); ctx.lineTo(mx + mw / 2 + 18, my + 99); ctx.lineTo(mx + mw / 2 + 4, my + 124); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(mx + mw / 2 - 16, my + 99); ctx.lineTo(mx + mw / 2 + 4, my + 124); ctx.lineTo(mx + mw / 2 + 18, my + 99); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#4a2c0e'; ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const hl = wrap(ctx, hint, mw - 72);
    hl.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, mx + mw / 2, my + 54 + i * 20 - (Math.min(4, hl.length) - 1) * 9));
    ctx.restore();

    // PvZ almanac book (codex entrance)
    const alCx = mx + 62, alCy = my + 214, alSize = 92;
    const alHov = this._mx >= alCx - 56 && this._mx <= alCx + 56 && this._my >= alCy - 54 && this._my <= alCy + 86;
    ctx.save();
    ctx.translate(alCx, alCy + Math.sin(t * 2.2) * 3);
    const ak = alHov ? 1.1 : 1; ctx.scale(ak, ak);
    const al = window.HubArt && HubArt.imgs && (alHov ? (HubArt.imgs.almanacHl || HubArt.imgs.almanac) : HubArt.imgs.almanac);
    if (al) {
      if (HubArt.imgs.almanacShadow) ctx.drawImage(HubArt.imgs.almanacShadow, -alSize * 0.5, -alSize * 0.5, alSize, alSize);
      else { ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(0, alSize * 0.42, alSize * 0.34, alSize * 0.12, 0, 0, 6.2832); ctx.fill(); }
      if (alHov) { ctx.shadowColor = 'rgba(255,230,120,0.95)'; ctx.shadowBlur = 20; }
      ctx.drawImage(al, -alSize / 2, -alSize / 2, alSize, alSize);
    } else {
      rf(ctx, -alSize * 0.36, -alSize * 0.42, alSize * 0.72, alSize * 0.84, 10, '#c9a05a', '#3a2410', 4);
      strokeText(ctx, '图鉴', 0, 0, '900 20px "Microsoft YaHei", sans-serif', '#4a2c0e', null, 0);
    }
    ctx.restore();
    rf(ctx, alCx - 58, alCy + 52, 116, 28, 14, alHov ? '#ffd84a' : 'rgba(28,16,8,0.84)', alHov ? '#4a2408' : 'rgba(255,220,150,0.6)', 2.5);
    strokeText(ctx, '图鉴 · ALMANAC', alCx, alCy + 67, '900 12px "Microsoft YaHei", "Arial Black", sans-serif', alHov ? '#3a1c06' : '#ffe9b8', null, 0);

    // Dave + his van (click car → hatch lab)
    const car = window.HubArt && HubArt.imgs && HubArt.imgs.car;
    const carCx = mx + 168, carBottom = my + 520, carW = 292;
    const daveX = mx + 188, daveFoot = my + 512, daveS = 0.40;
    const daveHov = this._mx >= daveX - 60 && this._mx <= daveX + 60 && this._my >= my + 190 && this._my <= my + 536;
    const carHov = !daveHov && !alHov && this._mx >= mx + 26 && this._mx <= mx + mw - 6 && this._my >= my + 320 && this._my <= my + 552;
    if (car) {
      const cw2 = carW, ch2 = cw2 * car.height / car.width;
      ctx.save();
      ctx.beginPath(); rr(ctx, mx + 6, my + 8, mw - 12, mh - 16, 20); ctx.clip();
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath(); ctx.ellipse(carCx, carBottom - 6, cw2 * 0.42, 14, 0, 0, 6.2832); ctx.fill();
      if (carHov) { ctx.shadowColor = 'rgba(255,214,110,0.95)'; ctx.shadowBlur = 22; }
      else { ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5; }
      ctx.drawImage(car, carCx - cw2 / 2, carBottom - ch2, cw2, ch2);
      ctx.restore();
    }
    const dt = t % 12;
    const idleAnim = dt < 5 ? 'idle' : (dt < 5.7 ? 'smalltalk' : (dt < 7.2 ? 'crazy' : (dt < 7.8 ? 'blink' : (dt < 9.4 ? 'mediumtalk' : 'blahblah'))));
    const barkAnim = (Math.floor(t * 7) % 3 === 0) ? 'mediumtalk' : (Math.floor(t * 7) % 3 === 1 ? 'smalltalk' : 'blahblah');
    const anim = bark ? barkAnim : idleAnim;
    if (window.DaveArt && window.DaveArt.ready) {
      window.DaveArt.shadow(ctx, daveX, daveFoot, daveS, 0.28);
      window.DaveArt.draw(ctx, daveX, daveFoot, daveS, anim, t, {});
    }
    if (carHov) {
      rf(ctx, carCx - 92, my + 300, 184, 30, 15, 'rgba(20,12,6,0.9)', '#ffd47a', 2.5);
      strokeText(ctx, '点击车 → 孵化基地', carCx, my + 316, '900 14px "Microsoft YaHei", sans-serif', '#ffe9b8', null, 0);
    }
    rf(ctx, mx + 26, my + mh - 58, mw - 52, 26, 13, 'rgba(20,12,6,0.8)', 'rgba(255,220,150,0.55)', 2);
    strokeText(ctx, '疯狂戴夫 · CRAZY DAVE', mx + mw / 2, my + mh - 45, '900 12px "Microsoft YaHei", "Arial Black", sans-serif', '#ffe27a', null, 0);
    strokeText(ctx, '点车进出孵化基地 · 点书开图鉴', mx + mw / 2, my + mh - 18, 'bold 11px "Microsoft YaHei", sans-serif', '#fff3d6', 'rgba(16,10,4,0.8)', 3);

    // right panel buttons: car → lab, almanac → codex, Dave → bark (last wins)
    this.buttons.push({ x: mx + 26, y: my + 320, w: mw - 32, h: 232, cb: () => { Sound.sfx('menu_select', 0.3); this._openLab(); } });
    this.buttons.push({ x: alCx - 58, y: alCy - 54, w: 116, h: 140, cb: () => { Sound.sfx('menu_select', 0.3); this._openCodex('birds'); } });
    this.buttons.push({ x: daveX - 60, y: my + 190, w: 120, h: 346, cb: () => { if (this._daveBarkNow) this._daveBarkNow(); } });
  };

})();
