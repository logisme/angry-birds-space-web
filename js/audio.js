/* Lightweight music + sfx manager using HTMLAudioElement. */
(function () {
  'use strict';
  const D = window.GAME_DATA;
  const ALIASES = {
    'launch': ['bird 01 flying', 'bluelaunch', 'globe_bird_launch'],
    'hit': ['bird 01 collision a1', 'wood collision a1'],
    'pig_destroyed': ['bird destroyed', 'light destroyed a1'],
    'block_destroyed': ['wood destroyed a1', 'light destroyed a1', 'bird destroyed'],
    'tnt_explosion': ['tnt box explodes', 'planet_explosion_01', 'special egg explosion'],
    'laser': ['laser_sight', 'special boost'],
    'split': ['special boost', 'bird 02 select']
  };
  const Sound = {
    enabled: true, music: null, currentMusic: null, sfxPool: {},

    _path(name) {
      if (!name) return null;
      let n = String(name).toLowerCase();
      const idx = D.audio || {};
      if (idx[n]) return idx[n];
      const base = n.replace(/\.[a-z0-9]+$/, '');
      if (idx[base]) return idx[base];
      for (const a of (ALIASES[base] || [])) if (idx[a]) return idx[a];
      return null;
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
        if (!this.pool) this.pool = [];
        let a = this.pool.find(x => x.dataset && x.dataset.src === path && (x.paused || x.ended));
        if (!a && this.pool.length < 8) {
          a = new Audio(path);
          a.dataset.src = path;
          this.pool.push(a);
        }
        if (!a) {
          a = this.pool[this.pool.length - 1];
          try { a.pause(); } catch (e) {}
          a.src = path; a.dataset.src = path;
        }
        a.volume = (vol === undefined ? 0.55 : vol);
        try { a.currentTime = 0; } catch (e) {}
        a.play().catch(() => {});
      } catch (e) { /* ignore */ }
    },

    toggle() {
      this.enabled = !this.enabled;
      if (this.music) {
        if (this.enabled) this.music.play().catch(() => {});
        else this.music.pause();
      }
      return this.enabled;
    }
  };
  window.Sound = Sound;
})();
