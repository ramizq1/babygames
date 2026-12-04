/* ==========================================================================
   Jungle Park: OTHER CHILDREN. They come in through the gate, walk around,
   play on the rides (taking turns: they wait if a ride is busy, and Meenu
   waits for them), step around Meenu instead of walking through her, make
   little baby sounds, and go home after a while. New ones arrive later.

   For now they don't play WITH Meenu. Ready for later (SIMS-like play):
   every child has an id, a name, a mood, favourite rides and a `friends`
   map, and `KidsPark.onMeet(entry, meenu)` is called when Meenu is close.
   Settings (how many, looks, sounds) are in js/config.js -> kids.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const NAMES = ['Aisha', 'Omar', 'Lina', 'Zayd', 'Maryam', 'Yusuf', 'Sara', 'Adam', 'Noor', 'Ali', 'Huda', 'Isa', 'Layla', 'Sami', 'Hana', 'Rayan', 'Mia', 'Leo', 'Zara', 'Kai'];

  class KidsPark {
    /**
     * env: { renderer, cfg, world, groundY, collide, meenu, meenuGoal(): the activity Meenu is busy with,
     *        fx(entry) -> { beep, sfx, animal } (sounds that fade with distance) }
     */
    constructor(env) {
      this.env = env;
      this.cfg = env.cfg.kids;
      this.list = [];
      this.nextId = 1;
      this.crowd = 1;           // night time: fewer children
      this.arriveTimer = rand(this.cfg.arriveEvery[0], this.cfg.arriveEvery[1]);
      this.sounds = this.cfg.sounds.map(src => {
        const s = { src, ok: false, bad: false };
        const a = new Audio();
        a.preload = 'auto';
        a.addEventListener('canplaythrough', () => { s.ok = true; }, { once: true });
        a.addEventListener('error', () => { s.bad = true; }, { once: true });
        a.src = src;
        return s;
      });
    }

    /** How many children we'd like in the park right now. */
    get wanted() { return Math.round(this.target * this.crowd); }

    /** Start of the game: some children are already playing. */
    populate(n) {
      this.target = n;
      for (let i = 0; i < this.wanted; i++) this.spawn(true);
    }

    setTarget(n) { this.target = n; }

    /* ---------- a new child with random looks ---------- */
    randomLook() {
      const L = this.cfg.looks;
      const outfit = pick(L.outfits);
      let shirt = pick(L.clothes);
      const pants = outfit === 'dress' ? shirt : pick(L.pants);
      if (outfit === 'dress') shirt = pick(L.clothes);
      return {
        skinColor: pick(L.skin), hairColor: pick(L.hair), hairStyle: pick(L.hairStyles), hairTieColor: pick(L.clothes),
        capColor: pick(L.clothes), outfit, shirtColor: shirt, jeansColor: outfit === 'dress' ? shirt : pants,
        shoeColor: pick(L.shoes), shoeTrim: pick(L.clothes), shirtStar: Math.random() < 0.2,
        scale: rand(this.cfg.scale[0], this.cfg.scale[1]), turnSpeed: 8,
      };
    }

    spawn(inside) {
      const env = this.env;
      const look = this.randomLook();
      const kid = new JP.Kid(env.renderer, look);
      const e = {
        id: this.nextId++, name: pick(NAMES), look, kid,
        mood: 'happy', likes: [], friends: {},          // for later: playing with Meenu
        speed: rand(this.cfg.walkSpeed[0], this.cfg.walkSpeed[1]),
        stay: rand(this.cfg.stay[0], this.cfg.stay[1]), age: 0,
        state: 'idle', timer: rand(0.5, 2), route: [], stuck: 0, best: Infinity,
        soundTimer: rand(this.cfg.soundEvery[0], this.cfg.soundEvery[1]),
        last: null,
      };
      // favourite rides: a couple of kinds this child picks more often
      e.likes = [pick(['slide', 'swing', 'bounce', 'merry']), pick(['rider', 'ride', 'spin', 'slide'])];
      e.g = this.makeGame(e);
      e.runner = new JP.ActivityRunner(e.g);
      if (inside) {
        const p = this.randomSpot();
        kid.pos = [p[0], env.groundY(p[0], p[1]), p[1]];
        kid.heading = rand(-Math.PI, Math.PI);
      } else {
        const g = JP.LAYOUT.gate;
        kid.pos = [g.street[0] + rand(-1, 1), 0, g.street[1]];
        kid.heading = Math.PI;
        e.state = 'walk';
        e.route = [g.outside, g.inside, this.randomSpot()];
      }
      this.list.push(e);
      return e;
    }

    /** A free spot somewhere on the playground floor. */
    randomSpot() {
      const A = JP.LAYOUT.playArea;
      for (let i = 0; i < 12; i++) {
        const x = rand(A.minX, A.maxX), z = rand(A.minZ, A.maxZ);
        const q = this.env.collide(x, z, 0.3);
        if (Math.hypot(q[0] - x, q[1] - z) < 0.01) return [x, z];
      }
      return [rand(A.minX, A.maxX), rand(A.minZ, A.maxZ)];
    }

    /* ---------- the child's "game" for the shared activity code ---------- */
    makeGame(e) {
      const env = this.env;
      const self = this;
      return {
        cfg: env.cfg, kid: e.kid, meenu: e.kid, npc: true,
        groundY: env.groundY,
        walkToward: (xz, dt, run) => self.walk(e, xz, dt, run),
        speedScale: () => e.speed / env.cfg.meenu.walkSpeed,
        say: () => {},
        chat: () => {},
        finish: () => { if (Math.random() < 0.6) self.babble(e); },
        input: new JP.AutoInput(env.cfg),
        randomSpot: () => self.randomSpot(),
        fx: env.fx(e),
        shopBuy: env.shopBuy ? (def, it) => env.shopBuy(def, it, e.kid) : null, // a treat from the shop (js/shop.js)
        onWait: () => {},
      };
    }

    /* ---------- walking: around Meenu and each other, never through ---------- */
    others(e) {
      const out = [];
      const m = this.env.meenu;
      if (m.pos[1] - this.env.groundY(m.pos[0], m.pos[2]) < 0.3) out.push(m.pos);
      this.list.forEach(o => { if (o !== e && !o.onRide) out.push(o.kid.pos); });
      return out;
    }

    walk(e, xz, dt, run) {
      const env = this.env;
      const kid = e.kid;
      const p = kid.pos;
      const dx = xz[0] - p[0], dz = xz[1] - p[2], d = Math.hypot(dx, dz);
      if (d < 1e-3) return 0;
      let fx = dx / d, fz = dz / d;
      const left = [-fz, fx];
      let ax = 0, az = 0;
      const R = this.cfg.personalSpace;
      this.others(e).forEach(o => {
        const vx = p[0] - o[0], vz = p[2] - o[2], dist = Math.hypot(vx, vz);
        if (dist > R || dist < 1e-4) return;
        const w = (R - dist) / R;
        ax += (vx / dist) * w * 0.9; az += (vz / dist) * w * 0.9;
        const ahead = -(vx * fx + vz * fz) / dist; // > 0: the other one is in front of us
        if (ahead > 0.2 && dist < d + 0.5) {
          const side = vx * left[0] + vz * left[1] >= 0 ? 1 : -1;
          ax += left[0] * side * w * 1.6; az += left[1] * side * w * 1.6;
        }
      });
      fx += ax; fz += az;
      const l = Math.hypot(fx, fz) || 1;
      fx /= l; fz /= l;
      const sp = e.speed * (run ? 1.7 : 1);
      const stepLen = Math.min(d, sp * dt);
      let [nx, nz] = env.collide(p[0] + fx * stepLen, p[2] + fz * stepLen, env.cfg.meenu.radius * e.kid.scale);
      [nx, nz] = this.separate(e, nx, nz);
      if (env.obstacles) env.obstacles(e).forEach(o => { // the car, the big blocks...
        const vx = nx - o.pos[0], vz = nz - o.pos[2], dist = Math.hypot(vx, vz), rr = o.r + env.cfg.meenu.radius;
        if (dist < rr && dist > 1e-4) { nx = o.pos[0] + (vx / dist) * rr; nz = o.pos[2] + (vz / dist) * rr; }
      });
      kid.pos = [nx, env.groundY(nx, nz), nz];
      kid.turnTo(Math.atan2(fx, fz), dt, 8);
      kid.state = run ? 'run' : 'walk';
      kid.speed = run ? sp / 1.1 : sp / 1.6;
      return Math.hypot(xz[0] - nx, xz[1] - nz);
    }

    /** Push a point out of the other children (and Meenu). */
    separate(e, x, z) {
      const r = this.env.cfg.meenu.radius * 2;
      this.others(e).forEach(o => {
        const vx = x - o[0], vz = z - o[2], dist = Math.hypot(vx, vz);
        if (dist < r && dist > 1e-4) { x = o[0] + (vx / dist) * r; z = o[2] + (vz / dist) * r; }
      });
      return [x, z];
    }

    /** Meenu can't walk through children: push her point out of them. */
    pushOut(x, z, r) {
      const rr = r + this.env.cfg.meenu.radius;
      this.list.forEach(e => {
        if (e.onRide) return;
        const o = e.kid.pos;
        const vx = x - o[0], vz = z - o[2], dist = Math.hypot(vx, vz);
        if (dist < rr && dist > 1e-4) { x = o[0] + (vx / dist) * rr; z = o[2] + (vz / dist) * rr; }
      });
      return [x, z];
    }

    /* ---------- deciding what to do ---------- */
    choose(e) {
      const acts = this.env.world.activities;
      const meenuGoal = this.env.meenuGoal();
      let total = 0;
      const options = acts.map(def => {
        let w = def.kind === 'run' ? 0.15 : def.kind === 'sit' ? 0.35 : def.kind === 'shop' ? 0.4 : 1;
        if (def.kind === 'race' || def.kind === 'globe' || def.kind === 'flags' || def.kind === 'board') w = 0; // only Meenu starts races, the globe, the flag game and the whiteboard
        if (def.kind === 'drive') w *= 0.7;
        if (e.likes.includes(def.kind)) w *= 2.2;
        if (def === meenuGoal) w = 0;
        if (def === e.last) w *= 0.25;
        if (JP.turns.busyFor(def, e.kid)) w *= 0.25; // they'd have to queue
        total += w;
        return [def, w];
      });
      let r = Math.random() * total;
      for (const [def, w] of options) { r -= w; if (r <= 0) return def; }
      return null;
    }

    decide(e) {
      if (e.age > e.stay || this.list.length > this.wanted + 0) {
        if (e.age > e.stay || Math.random() < 0.5) {
          const g = JP.LAYOUT.gate;
          e.state = 'leave';
          e.route = [g.inside, g.outside, g.street];
          return;
        }
      }
      const r = Math.random();
      if (r < 0.68) {
        const def = this.choose(e);
        if (def) { e.last = def; e.state = 'idle'; e.timer = rand(1, 3); e.runner.start(def); return; }
      }
      if (r < 0.88) { e.state = 'walk'; e.route = [this.randomSpot()]; return; }
      e.state = 'idle';
      e.timer = rand(1.5, 4);
    }

    /* ---------- sounds ---------- */
    babble(e, force) {
      const env = this.env;
      if (BG.muted) return;
      const m = env.meenu.pos, p = e.kid.pos;
      const d = Math.hypot(p[0] - m[0], p[2] - m[2]);
      const maxD = this.cfg.soundDistance;
      if (d > maxD && !force) return;
      const vol = Math.max(0, 1 - d / maxD) * this.cfg.soundVolume * BG.volume;
      if (vol < 0.02) return;
      const ok = this.sounds.filter(s => s.ok);
      if (ok.length) {
        const a = new Audio(pick(ok).src);
        a.volume = Math.min(1, vol);
        a.playbackRate = rand(0.92, 1.12) * (1.06 - (e.kid.scale - 1));
        a.play().catch(() => {});
        return;
      }
      // no sound files yet: a little made-up giggle ("hee-hee-hee")
      const base = rand(620, 900) / e.kid.scale;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        setTimeout(() => BG.beep(base * (1 - i * 0.06), 0.09, { type: 'sine', slideTo: base * (1.18 - i * 0.06), volume: 0.06 * vol / this.cfg.soundVolume }), i * 130);
      }
    }

    /* ---------- every frame ---------- */
    update(dt) {
      const env = this.env;
      // arrivals
      if (this.list.length < this.wanted) {
        this.arriveTimer -= dt;
        if (this.arriveTimer <= 0) { this.arriveTimer = rand(this.cfg.arriveEvery[0], this.cfg.arriveEvery[1]); this.spawn(false); }
      }
      for (let i = this.list.length - 1; i >= 0; i--) {
        const e = this.list[i];
        const kid = e.kid;
        e.age += dt;
        if (e.external) { kid.update(dt, env.groundY(kid.pos[0], kid.pos[2])); continue; } // racing with Meenu: js/race.js moves it
        e.onRide = e.runner.busy && kid.pos[1] - env.groundY(kid.pos[0], kid.pos[2]) > 0.25;
        if (e.runner.busy) {
          e.runner.update(dt);
        } else if (e.state === 'walk' || e.state === 'leave') {
          const target = e.route[0];
          if (!target) { if (e.state === 'leave') { this.remove(i); continue; } e.state = 'idle'; e.timer = rand(0.5, 2.5); }
          else {
            const d = this.walk(e, target, dt, false);
            if (d < e.best - 0.03) { e.best = d; e.stuck = 0; } else e.stuck += dt;
            if (d < 0.35 || e.stuck > 2.2) {
              if (e.stuck > 2.2) kid.pos = [target[0], env.groundY(target[0], target[1]), target[1]];
              e.route.shift(); e.best = Infinity; e.stuck = 0;
            }
          }
        } else {
          kid.state = 'idle';
          kid.speed = 0;
          e.timer -= dt;
          if (e.timer <= 0) this.decide(e);
        }
        if (!e.runner.busy && kid.state !== 'walk' && kid.state !== 'run') kid.pos[1] = env.groundY(kid.pos[0], kid.pos[2]);
        kid.update(dt, env.groundY(kid.pos[0], kid.pos[2]));
        // little sounds now and then
        e.soundTimer -= dt;
        if (e.soundTimer <= 0) {
          e.soundTimer = rand(this.cfg.soundEvery[0], this.cfg.soundEvery[1]);
          if (e.runner.busy || Math.random() < 0.4) this.babble(e);
        }
        // later: playing with Meenu
        const m = env.meenu.pos;
        if (Math.hypot(m[0] - kid.pos[0], m[2] - kid.pos[2]) < this.cfg.meetDistance) this.onMeet(e, env.meenu);
      }
    }

    /** Hook for SIMS-like play with Meenu (not used yet). */
    onMeet(e) { e.metMeenu = true; }

    remove(i) {
      const e = this.list[i];
      if (e.runner.busy) e.runner.cancel();
      e.kid.list.forEach(m => this.env.renderer.free(m));
      this.list.splice(i, 1);
    }

    meshes() {
      const out = [];
      this.list.forEach(e => out.push(...e.kid.list));
      return out;
    }

    /** Which children are using this activity (for the busy bubble). */
    usersOf(def) { return JP.turns.users(def); }
  }

  JP.KidsPark = KidsPark;
})(window.JP);
