/* ==========================================================================
   Jungle Park: TIMES OF DAY. Blends smoothly between the looks in
   js/config.js -> daytime.times (morning, day, sunset, night).
   Modes:
     'morning' | 'day' | 'sunset' | 'night'  stay at that time
     'cycle'   goes round by itself (daytime.cycleMinutes for a whole day)
     'clock'   follows the real time on the computer (daytime.clock hours)
   update(dt) returns the current look: numbers, and colours as [r, g, b].
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const smooth = t => t * t * (3 - 2 * t);
  const clamp01 = t => Math.max(0, Math.min(1, t));

  class DayTime {
    constructor(cfg) {
      this.cfg = cfg;
      this.order = cfg.order;
      // colours as numbers, so they can be blended
      this.looks = {};
      Object.entries(cfg.times).forEach(([name, t]) => {
        const o = {};
        Object.entries(t).forEach(([k, v]) => { o[k] = typeof v === 'string' && v[0] === '#' ? JP.rgb(v) : v; });
        this.looks[name] = o;
      });
      this.name = 'day';
      this.from = this.looks.day;
      this.to = this.looks.day;
      this.t = 1;
      this.cur = this.blend(this.from, this.to, 1);
      this.mode = 'day';
      this.cyclePos = this.order.indexOf('day');
    }

    blend(a, b, f) {
      const o = {};
      Object.keys(b).forEach(k => {
        const x = a[k], y = b[k];
        if (typeof y === 'number') o[k] = x + (y - x) * f;
        else if (Array.isArray(y)) o[k] = [x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f];
        else o[k] = f < 0.5 ? x : y;
      });
      return o;
    }

    /** Change the mode. instant = no fade (at the start). */
    setMode(mode, instant) {
      this.mode = mode;
      if (this.looks[mode]) this.goTo(mode, instant);
      else if (mode === 'cycle') this.cyclePos = Math.max(0, this.order.indexOf(this.name));
      if (instant) this.update(0, true);
    }

    goTo(name, instant) {
      this.from = this.cur;
      this.to = this.looks[name];
      this.name = name;
      this.t = instant ? 1 : 0;
    }

    /** The next time of day (the sun/moon button). Returns its name. */
    next() {
      const i = this.order.indexOf(this.name);
      const name = this.order[(i + 1) % this.order.length];
      this.mode = name;
      this.goTo(name, false);
      return name;
    }

    /** Where we are between two times: [name a, name b, 0..1]. */
    between(pos) {
      const n = this.order.length;
      const i = Math.floor(pos) % n;
      const f = pos - Math.floor(pos);
      return [this.order[i], this.order[(i + 1) % n], smooth(clamp01((f - 0.6) / 0.4))]; // stay a while, then change
    }

    clockPos() {
      const d = new Date();
      const h = d.getHours() + d.getMinutes() / 60;
      const c = this.cfg.clock;
      const starts = this.order.map(n => c[n]);
      // find the time we're in, and how far through it we are
      for (let i = 0; i < starts.length; i++) {
        const s0 = starts[i], s1 = starts[(i + 1) % starts.length];
        const len = (s1 - s0 + 24) % 24 || 24;
        const into = (h - s0 + 24) % 24;
        if (into < len) return i + into / len;
      }
      return this.order.indexOf('day');
    }

    update(dt, force) {
      if (this.mode === 'cycle' || this.mode === 'clock') {
        if (this.mode === 'cycle') this.cyclePos = (this.cyclePos + (dt * this.order.length) / (this.cfg.cycleMinutes * 60)) % this.order.length;
        else this.cyclePos = this.clockPos();
        const [a, b, f] = this.between(this.cyclePos);
        this.name = f < 0.5 ? a : b;
        this.cur = this.blend(this.looks[a], this.looks[b], f);
        return this.cur;
      }
      if (this.t < 1 || force) {
        this.t = Math.min(1, this.t + dt / Math.max(0.05, this.cfg.changeTime));
        this.cur = this.blend(this.from, this.to, smooth(this.t));
      }
      return this.cur;
    }

    get changing() { return this.t < 1 || this.mode === 'cycle' || this.mode === 'clock'; }
  }

  JP.DayTime = DayTime;
})(window.JP);
