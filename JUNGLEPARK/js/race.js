/* ==========================================================================
   Jungle Park: THE RACE on the running track.
   Meenu goes to the checkered start line (the 🏁 bubble). A child is brought
   next to her in the other lane, "3, 2, 1, GO!", and both run all the way
   round and back to the flag. The other child runs its lane; Meenu runs with
   the normal controls, so she may leave the track and take shortcuts (the dirt
   paths across the corners): faster than the grass, slower than the track.
   To win, at least half of her run must be on the track (config race.minTrackShare).
   Numbers are in js/config.js -> race.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  class Race {
    /**
     * env: { cfg, world, meenu, kids(): KidsPark, groundY, onTrack(x, z), say(text, prio), fx: { beep, sfx },
     *        reward(result, rival), playFx(src) }
     */
    constructor(env) {
      this.env = env;
      this.cfg = env.cfg.race;
      this.state = 'off';
      this.hud = document.createElement('div');
      this.hud.className = 'race-hud';
      this.hud.innerHTML = '<div class="rh-title">🏁 Race! All the way round and back to the flag</div>' +
        '<div class="rh-row"><span class="rh-name rh-me">Meenu</span><div class="rh-bar"><div class="rh-fill rh-fill-me"></div></div></div>' +
        '<div class="rh-row"><span class="rh-name rh-them">Friend</span><div class="rh-bar"><div class="rh-fill rh-fill-them"></div></div></div>' +
        '<div class="rh-track">On the track: <b>100%</b></div>';
      this.count = document.createElement('div');
      this.count.className = 'race-count';
      document.body.appendChild(this.hud);
      document.body.appendChild(this.count);
    }

    get active() { return this.state !== 'off'; }
    get frozen() { return this.state === 'countdown'; }

    /** Track angle (0..2π) of a point, like the lap counter. */
    angle(x, z) {
      const t = this.env.world.track;
      return Math.atan2((z - t.cz) / t.hd, (x - t.cx) / t.hw);
    }

    start(def) {
      if (this.active) return;
      const env = this.env;
      const t = env.world.track;
      const kids = env.kids();
      // a friend to race: the nearest child who isn't up on something, or a new one
      let rival = null, best = Infinity;
      kids.list.forEach(e => {
        if (e.onRide || e.state === 'leave') return;
        const d = Math.hypot(e.kid.pos[0] - def.start[0], e.kid.pos[2] - def.start[1]);
        if (d < best) { best = d; rival = e; }
      });
      if (!rival) rival = kids.spawn(true);
      if (rival.runner.busy) rival.runner.cancel();
      rival.external = true;
      this.rival = rival;
      this.def = def;
      // lanes: Meenu outside, the friend inside
      const [laneMe, laneThem] = def.lanes;
      const sx = def.start[0], sz = def.start[1];
      const m = env.meenu;
      m.pos = [sx, env.groundY(sx, sz + laneMe), sz + laneMe];
      m.heading = -Math.PI / 2; // facing west, the way the friend runs
      rival.kid.pos = [sx, env.groundY(sx, sz + laneThem), sz + laneThem];
      rival.kid.heading = -Math.PI / 2;
      // the friend's way round: its lane, from the start, all the way back
      const off = laneThem;
      const loop = JP.trackLoop({ cx: t.cx, cz: t.cz, hw: t.hw + off, hd: t.hd + off, r: Math.max(0.5, t.r + off), w: t.w }, 220);
      let i0 = 0, bd = Infinity;
      loop.forEach((p, i) => { const d = Math.hypot(p[0] - sx, p[2] - (sz + laneThem)); if (d < bd) { bd = d; i0 = i; } });
      // run the way that starts westward
      const fwd = loop[(i0 + 1) % loop.length], dirW = fwd[0] < loop[i0][0];
      this.route = [];
      for (let k = 0; k <= loop.length; k++) this.route.push(loop[(i0 + (dirW ? k : -k) + loop.length * 2) % loop.length]);
      this.route[0] = [sx, 0, sz + laneThem];
      this.route[this.route.length - 1] = [sx - 0.01, 0, sz + laneThem];
      this.routeLen = 0;
      this.segLen = [];
      for (let k = 0; k < this.route.length - 1; k++) { const l = Math.hypot(this.route[k + 1][0] - this.route[k][0], this.route[k + 1][2] - this.route[k][2]); this.segLen.push(l); this.routeLen += l; }
      this.s = 0;
      this.seg = 0;
      this.segS = 0;
      // Meenu's progress round the track
      this.prevA = this.angle(m.pos[0], m.pos[2]);
      this.total = 0;
      this.onTrackPart = 0;
      this.time = 0;
      this.clock = 0;
      this.said = -1;
      this.state = 'countdown';
      this.hud.querySelector('.rh-them').textContent = rival.name;
      this.hud.querySelector('.rh-fill-them').style.background = rival.look.shirtColor;
      this.hud.querySelector('.rh-me').textContent = BG.name() || 'Meenu';
      this.hud.classList.add('show');
      env.say(`A race with ${rival.name}! Run all the way round, and back to the flag!`, 3);
    }

    end(result) {
      const env = this.env;
      this.state = 'done';
      this.doneT = 0;
      this.result = result;
      this.count.classList.remove('show');
      const name = BG.name() || 'Meenu';
      if (result === 'win') { env.say(`You won the race, ${name}! Hooray!`, 3); }
      else if (result === 'shortcut') env.say(`Lots of shortcuts! Half the race has to be on the track. ${this.rival.name} wins this time. Let's race again!`, 3);
      else if (result === 'lose') env.say(`${this.rival.name} won this time! Great running! Let's race again!`, 3);
      else env.say("Race over. Let's race again later!", 2);
      env.reward(result, this.rival);
    }

    cleanup() {
      if (this.rival) { this.rival.external = false; this.rival.state = 'idle'; this.rival.timer = rand(1, 3); this.rival.kid.state = 'idle'; }
      this.rival = null;
      this.state = 'off';
      this.hud.classList.remove('show');
      this.count.classList.remove('show');
    }

    /** Move the friend along its lane. */
    runRival(dt, meenuFrac) {
      const k = this.rival.kid;
      let sp = this.cfg.rivalSpeed * (0.94 + 0.06 * Math.sin(this.time * 1.7));
      const frac = this.s / this.routeLen;
      if (this.cfg.rubberBand) { // a fair race for a little one: the friend eases off when far ahead
        if (frac - meenuFrac > 0.12) sp *= 0.72;
        else if (meenuFrac - frac > 0.18) sp *= 1.08;
      }
      let move = sp * dt;
      while (move > 0 && this.seg < this.segLen.length) {
        const left = this.segLen[this.seg] - this.segS;
        if (move < left) { this.segS += move; move = 0; } else { move -= left; this.seg++; this.segS = 0; }
      }
      this.s = Math.min(this.routeLen, this.s + sp * dt);
      const a = this.route[Math.min(this.seg, this.route.length - 1)], b = this.route[Math.min(this.seg + 1, this.route.length - 1)];
      const u = this.segLen[this.seg] ? this.segS / this.segLen[this.seg] : 0;
      const x = a[0] + (b[0] - a[0]) * u, z = a[2] + (b[2] - a[2]) * u;
      k.pos = [x, this.env.groundY(x, z), z];
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 1e-3) k.turnTo(Math.atan2(b[0] - a[0], b[2] - a[2]), dt, 10);
      k.state = 'run';
      k.speed = sp / 1.1;
      return this.seg >= this.segLen.length;
    }

    update(dt) {
      if (!this.active) return;
      const env = this.env;
      const m = env.meenu;
      this.clock += dt;
      if (this.state === 'countdown') {
        const words = ['3', '2', '1', 'GO!'];
        const i = Math.floor(this.clock / this.cfg.countdown);
        if (i !== this.said && i < words.length) {
          this.said = i;
          this.count.textContent = words[i];
          this.count.classList.remove('show'); void this.count.offsetWidth; this.count.classList.add('show');
          env.fx.beep(i < 3 ? 660 : 990, i < 3 ? 0.15 : 0.4, { type: 'square', volume: 0.08 });
          env.say(i < 3 ? ['Three', 'Two', 'One'][i] : 'Go!', 3);
        }
        this.rival.kid.state = 'idle';
        if (i >= 3) { this.state = 'running'; this.time = 0; }
        return;
      }
      if (this.state === 'done') {
        this.doneT += dt;
        if (this.rival) { this.rival.kid.state = this.result === 'win' ? 'idle' : 'cheer'; }
        if (this.doneT > 3.5) this.cleanup();
        return;
      }
      // running
      this.time += dt;
      if (this.time > 0.6) this.count.classList.remove('show');
      const a = this.angle(m.pos[0], m.pos[2]);
      const d = JP.wrapAngle(a - this.prevA);
      this.prevA = a;
      this.total += d;
      if (env.onTrack(m.pos[0], m.pos[2])) this.onTrackPart += Math.abs(d);
      const meenuFrac = Math.min(1, Math.abs(this.total) / (Math.PI * 2));
      const rivalDone = this.runRival(dt, meenuFrac);
      // the little bars
      const share = Math.abs(this.total) > 0.05 ? this.onTrackPart / Math.abs(this.total) : 1;
      this.hud.querySelector('.rh-fill-me').style.width = (meenuFrac * 100).toFixed(1) + '%';
      this.hud.querySelector('.rh-fill-them').style.width = ((this.s / this.routeLen) * 100).toFixed(1) + '%';
      const tb = this.hud.querySelector('.rh-track b');
      tb.textContent = Math.round(Math.min(1, share) * 100) + '%';
      tb.style.color = share >= this.cfg.minTrackShare ? '#2e7d32' : '#e53935';
      // halfway cheer
      if (meenuFrac > 0.5 && !this.halfSaid) { this.halfSaid = true; env.say('Halfway! Keep going!', 1); }
      // back at the flag?
      const st = this.def.start;
      const home = Math.hypot(m.pos[0] - st[0], m.pos[2] - st[1]) < this.cfg.finishRadius;
      if (meenuFrac >= 0.96 && home) { this.halfSaid = false; this.end(share >= this.cfg.minTrackShare ? 'win' : 'shortcut'); return; }
      if (rivalDone) { this.halfSaid = false; this.end('lose'); return; }
      if (this.time > this.cfg.maxTime) { this.halfSaid = false; this.end('timeout'); }
    }
  }

  JP.Race = Race;
})(window.JP);
