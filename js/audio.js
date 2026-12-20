/* Lightweight music + sfx manager using HTMLAudioElement.
   Resolves the official sound ids (e.g. wood_collision, red_launch, popcorn_pop)
   against the original audio pack, including the a1/a2... variation pools. */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const ALIASES = {
    // birds
    red_launch: ['redlaunch'],
    blue_launch: ['bluelaunch'],
    bird_launch_green: ['launchbulk'],
    lazer_launch: ['lazerlaunch'],
    bird_launch_black: ['bomblaunch', 'launchbomb'],
    orange_launch: ['globe_bird_launch'],
    ice_launch: ['icelaunch'],
    red_special: ['red_supervision', 'redbird_yell01'],
    green_special: ['greenspecial'],
    blue_special: ['bluespecial'],
    lazer_special: ['lazerspecial'],
    bird_special_black: ['launchbomb', 'tnt box explodes'],
    orange_special: ['globe_bird_special'],
    orange_deflate: ['globe_bird_deflate', 'globe_bird_special_03'],
    ice_special: ['icespecial'],
    antenna_egg_special: ['antenna_egg_special', 'special egg explosion'],
    bird_orange_collision: ['globe_bird_hit'],
    bird_blue_collision: ['bluecollision'],
    bird_lazer_collision: ['lazercollision'],
    bird_ice_collision: ['icecollision'],
    bird_bomb_collision: ['bird 04 collision'],
    bird_01_collision: ['bird 01 collision'],
    big_brother_collision: ['bird 05 collision'],
    generic_collision: ['bounce material', 'ball_bounce'],
    ground_collision: ['ball_bounce', 'bounce material'],
    rubber_collision: ['rubber_bounce', 'bounce material'],
    pipe_collision: ['rock collision'], pipe_damage: ['rock damage'], pipe_destroyed: ['rock destroyed'],
    generic_destroyed: ['break'], plant_destroyed: ['plant breaks'],
    bird_01_unselect: ['bird 01 select'], bird_02_unselect: ['bird 02 select'],
    bird_03_unselect: ['bird 03 select'], bird_04_unselect: ['bird 04 select'],
    big_brother_select: ['bigbrother_select'], sardine_launch: ['sardine'],
    // materials / blocks
    wood_collision: ['wood collision'], wood_damage: ['wood damage'], wood_destroyed: ['wood destroyed'], wood_rolling: ['wood rolling'],
    rock_collision: ['rock collision'], rock_damage: ['rock damage'], rock_destroyed: ['rock destroyed'], rock_rolling: ['rock rolling'],
    light_collision: ['ice light collision'], light_damage: ['light damage'], light_destroyed: ['light destroyed'], light_rolling: ['light rolling'],
    snow_collision: ['ice light collision'], snow_damage: ['light damage'], snow_destroyed: ['ice light collision'],
    snowplant_collision: ['ice light collision'], snowplant_damage: ['light damage'], snowplant_destroyed: ['ice light collision'],
    candyplant_collision: ['bounce material'], candyplant_damage: ['bounce material'], candyplant_destroyed: ['popcorn_crunch'],
    bumper_collision: ['bounce material', 'rubber_bounce'], bumper_damage: ['bounce material'], bumper_destroyed: ['bounce material'],
    rubberbounce_01: ['rubber_bounce'],
    space_blast_1: ['spaceblast01'], space_blast_2: ['spaceblast02'],
    space_blast_3: ['spaceblast03'], space_blast_4: ['spaceblast04'],
    tnt_box_explodes: ['tnt box explodes'],
    piglette_collision: ['piglette collision'], piglette_damage: ['piglette damage'],
    piglette_destroyed: ['bird destroyed'],
    pig_collision: ['piglette collision'], pig_destroyed: ['bird destroyed'],
    bubble_bounce: ['bubblebounce'], bubble_break: ['bubblebreak'],
    iceasteroid_collision: ['iceasteroidcollision'],
    iceasteroid_damage: ['iceasteroidcollision'],
    iceasteroid_destroyedlight: ['iceasteroiddestroyedlight'],
    iceasteroid_destroyedm: ['iceasteroiddestroyedm'],
    iceasteroid_destroyed: ['iceasteroiddestroyed'],
    rockasteroid_collision: ['rockasteroidcollision'],
    rockasteroid_destroyed: ['rockasteroiddestroyed', 'rockasteroiddestroyed02'],
    burning_asteroid_big_explosion: ['burning_asteroid_big_explosion'],
    burning_asteroid_small_explosion: ['burning_asteroid_small_explosion'],
    popcorn_pop: ['popcorn_pop'], popcorn_destroyed: ['popcorn_crunch'], popcorn_collision: ['popcorn_crunch'],
    popcorn_seed_collision: ['popcorn_crunch'], popcorn_seed_damage: ['popcorn_crunch'], popcorn_seed_destroyed: ['popcorn_pop'],
    eggsteroid_collision: ['eggsteroid_break'], eggsteroid_damage: ['eggsteroid_break'], eggsteroid_destroyed: ['eggsteroid_break'],
    score_item_collision: ['bounce material'], score_item_damage: ['bounce material'], score_item_destroyed: ['star_1', 'star_2', 'star_3'],
    shell_open: ['shell_open_var1'], shell_open_pearl: ['shell_open_var1'],
    ufodamage: ['ufodamage'], ufodestroy: ['ufodestroy'], ufoflying: ['ufoflying'],
    bossbuggy_damage: ['bossbuggydamage01'], bossbuggy_destroy: ['bossbuggydestroy'],
    pigfreeze: ['pigfreeze'], pigfreeze01: ['pigfreeze01'], pigfreeze02: ['pigfreeze02'], pigfreeze03: ['pigfreeze03'],
    rubber_duck_collision: ['rubber_duck_collision_var1'], rubber_duck_destroyed: ['rubber_duck_destroyed_var1'],
    // ui / result
    level_clear: ['level clear military'], level_failed: ['level failed piglets'],
    star: ['star_1', 'star_2', 'star_3'], menu_star: ['menustar02', 'menustar05'],
    bird_select: ['bird 01 select'], bird_unselect: ['bird 01 unselect'],
    // official pig emotion state animations (blocks_levelgoals.json sound ids) + atmosphere entry
    piglette: ['piglette oink', 'pigidle'],
    piglette_laugh: ['piglaugh'], piglette_tongue: ['pigtongue'],
    piglette_squeal: ['pigsqueal'], piglette_relieved: ['pigrelieved'],
    piglette_sleepy: ['pigyawn'], piglette_snore: ['pig_snore'],
    pig_eat: ['pig_eat'], enter_atmosphere: ['enteratmosphere'], exit_atmosphere: ['exitatmosphere']
  };

  const Sound = {
    enabled: true, music: null, currentMusic: null, pool: [], _keys: null, _varCache: {}, index: null, _voice: null,

    /* Use a different audio index (e.g. Classic 4.0.0 sound pack); null restores the Space index. */
    setIndex(map) {
      this.index = map || null;
      this._keys = null;
      this._varCache = {};
    },
    _idx() { return this.index || D.audio || {}; },

    _keysIndex() {
      if (!this._keys) this._keys = Object.keys(this._idx());
      return this._keys;
    },

    _variants(prefix, allowSingle) {
      const idx = this._idx();
      const p = String(prefix).toLowerCase();
      if (this._varCache[p]) return this._varCache[p];
      const out = [];
      for (const k of this._keysIndex()) {
        if (k === p) { out.push(k); continue; }
        if (!k.startsWith(p)) continue;
        const rem = k.slice(p.length);
        if (/^[ _]?(a?\d+)$/.test(rem) || /^[ _]var/i.test(rem)) out.push(k);
      }
      if (allowSingle && !out.length && idx[p]) out.push(p);
      this._varCache[p] = out;
      return out;
    },

    _expand(name) {
      const idx = this._idx();
      if (!name) return [];
      const n = String(name).toLowerCase().replace(/\.(mp3|ogg|wav)$/i, '').trim();
      const sp = n.replace(/_/g, ' ');
      const out = [];
      const pushKeys = (keys) => { for (const k of keys) if (idx[k] && out.indexOf(idx[k]) < 0) out.push(idx[k]); };
      if (idx[n]) return [idx[n]];
      if (idx[sp]) return [idx[sp]];
      for (const a of (ALIASES[n] || ALIASES[sp] || [])) {
        const an = a.toLowerCase(), asp = an.replace(/_/g, ' ');
        if (idx[an]) { if (out.indexOf(idx[an]) < 0) out.push(idx[an]); continue; }
        if (idx[asp]) { if (out.indexOf(idx[asp]) < 0) out.push(idx[asp]); continue; }
        for (const pref of [an, asp]) {
          const v = this._variants(pref, false);
          for (const k of v) if (out.indexOf(idx[k]) < 0) out.push(idx[k]);
        }
      }
      if (!out.length) {
        const v = this._variants(sp, true);
        for (const k of v) if (out.indexOf(idx[k]) < 0) out.push(idx[k]);
      }
      return out;
    },

    _path(name) {
      const list = this._expand(name);
      if (!list.length) return null;
      return list[Math.floor(Math.random() * list.length)];
    },

    playMusic(name) {
      const path = this._path(name);
      if (!path) return;
      if (this.currentMusic === path) return;
      this.stopMusic();
      try {
        const a = new Audio(path);
        a.loop = true; a.volume = 0.45;
        this.music = a; this.currentMusic = path;
        if (this.enabled) a.play().catch(() => {});
      } catch (e) { /* ignore */ }
    },

    stopMusic() {
      if (this.music) { try { this.music.pause(); } catch (e) {} }
      this.music = null; this.currentMusic = null;
    },

    sfx(name, vol) {
      if (!this.enabled) return;
      const path = this._path(name);
      if (!path) return;
      try {
        let a = this.pool.find(x => x.dataset.src === path && (x.paused || x.ended));
        if (!a && this.pool.length < 16) {
          a = new Audio(path);
          a.dataset.src = path;
          this.pool.push(a);
        }
        if (!a) {
          a = this.pool[Math.floor(Math.random() * this.pool.length)];
          try { a.pause(); } catch (e) {}
          a.src = path; a.dataset.src = path;
        }
        a.volume = (vol === undefined ? 0.55 : vol);
        try { a.currentTime = 0; } catch (e) {}
        a.play().catch(() => {});
      } catch (e) { /* ignore */ }
    },

    /* 播放一条独立的语音（如 PvZ 原版戴夫台词），不走各版本音效索引；
       同一时间只保留一条语音，连续点击会打断上一条。 */
    voice(path, vol) {
      if (!this.enabled || !path) return;
      try {
        if (this._voice && !this._voice.paused) { try { this._voice.pause(); } catch (e) {} }
        if (!this._voice) this._voice = new Audio();
        const a = this._voice;
        a.src = path;
        a.volume = (vol === undefined ? 0.8 : vol);
        try { a.currentTime = 0; } catch (e) {}
        a.play().catch(() => {});
      } catch (e) { /* ignore */ }
    },

    stopVoice() {
      if (this._voice) { try { this._voice.pause(); } catch (e) {} }
    },

    toggle() {
      this.enabled = !this.enabled;
      if (this.music) {
        if (this.enabled) this.music.play().catch(() => {});
        else this.music.pause();
      }
      if (!this.enabled) this.stopVoice();
      return this.enabled;
    }
  };
  window.Sound = Sound;
})();
