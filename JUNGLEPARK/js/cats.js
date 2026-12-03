/* ==========================================================================
   Jungle Park: CATS. A couple of park cats (random coats) wander about:
   walking, running (zoomies!), sitting, jumping and meowing. Press Z near
   one to pet it: it sits, purrs and meows (the 'pet' activity in
   js/activities.js). Settings in js/config.js -> cats.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M } = JP;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  /** One cat's 3D parts (body+head, tail, 4 legs), facing +z, feet on y = 0. */
  function buildCat(r, coat) {
    const body = new JP.Builder();
    const c = coat.body, mk = coat.marks || JP.shade(c, -0.25);
    body.push().translate(0, 0.2, 0).scale(0.11, 0.1, 0.22).sphere({ r: 1, seg: 14, rings: 10, color: c }).pop();
    if (coat.style === 'stripes') for (let i = -2; i <= 2; i++) body.push().translate(0, 0.205, i * 0.07).scale(0.112, 0.1, 0.018).sphere({ r: 1, seg: 12, rings: 6, color: mk }).pop();
    if (coat.style === 'calico') {
      body.push().translate(0.04, 0.24, 0.06).scale(0.08, 0.06, 0.09).sphere({ r: 1, seg: 10, rings: 6, color: mk }).pop();
      body.push().translate(-0.05, 0.23, -0.09).scale(0.07, 0.06, 0.08).sphere({ r: 1, seg: 10, rings: 6, color: coat.marks2 || '#3a3a3a' }).pop();
    }
    if (coat.style === 'tuxedo') body.push().translate(0, 0.17, 0.12).scale(0.07, 0.07, 0.08).sphere({ r: 1, seg: 10, rings: 6, color: mk }).pop();
    // head, ears, face
    body.push().translate(0, 0.3, 0.22).sphere({ r: 0.085, seg: 14, rings: 10, color: c }).pop();
    if (coat.style === 'tuxedo') body.push().translate(0, 0.275, 0.27).scale(0.055, 0.04, 0.04).sphere({ r: 1, seg: 10, rings: 6, color: mk }).pop();
    if (coat.style === 'calico') body.push().translate(0.035, 0.33, 0.25).scale(0.05, 0.05, 0.05).sphere({ r: 1, seg: 8, rings: 6, color: mk }).pop();
    [-1, 1].forEach(s => {
      body.push().translate(s * 0.05, 0.365, 0.215).rotateZ(-s * 0.25).cylinder({ r: 0.034, r2: 0.004, h: 0.075, seg: 6, color: c }).pop();
      body.push().translate(s * 0.05, 0.37, 0.228).rotateZ(-s * 0.25).cylinder({ r: 0.018, r2: 0.003, h: 0.05, seg: 5, color: '#f2a7b5' }).pop();
      body.push().translate(s * 0.033, 0.318, 0.296).scale(1, 1.2, 0.6).sphere({ r: 0.016, seg: 8, rings: 6, color: coat.eyes || '#7cc242' }).pop();
      body.push().translate(s * 0.033, 0.318, 0.304).scale(0.4, 1.1, 0.5).sphere({ r: 0.012, seg: 6, rings: 4, color: '#111111' }).pop();
      [-1, 1].forEach(k => body.rod([s * 0.03, 0.29, 0.3], [s * 0.11, 0.29 + k * 0.015, 0.31], 0.002, '#ffffff', 3)); // whiskers
    });
    body.push().translate(0, 0.292, 0.305).sphere({ r: 0.011, seg: 6, rings: 4, color: '#f28a9c' }).pop();
    const tail = new JP.Builder();
    tail.tube([[0, 0, 0], [0, 0.04, -0.09], [0, 0.13, -0.16], [0, 0.24, -0.17], [0, 0.29, -0.13]], t => 0.024 - t * 0.008, coat.tail || c, 6);
    const leg = (col) => {
      const l = new JP.Builder();
      l.push().rotateX(Math.PI).cylinder({ r: 0.022, r2: 0.019, h: 0.16, seg: 6, color: col }).pop();
      l.push().translate(0, -0.165, 0.01).scale(1, 0.6, 1.3).sphere({ r: 0.025, seg: 6, rings: 4, color: coat.paws || col }).pop();
      return l;
    };
    const shadow = new JP.Builder();
    shadow.push().scale(0.65, 1, 1).disc(0.24, '#000000', { seg: 16, y: 0 }).pop();
    return {
      body: r.mesh(body), tail: r.mesh(tail),
      legs: [0, 1, 2, 3].map(() => r.mesh(leg(coat.style === 'tuxedo' ? mk : c))),
      shadow: r.mesh(shadow, { transparent: true, alpha: 0.25, unlit: true, depthWrite: false }),
    };
  }

  class Cats {
    /** env: { renderer, cfg, collide, groundY, meenu, area: { minX, maxX, minZ, maxZ }, onMeow(cat) } */
    constructor(env) {
      this.env = env;
      this.cfg = env.cfg.cats;
      const coats = this.cfg.coats.slice().sort(() => Math.random() - 0.5);
      this.list = [];
      for (let i = 0; i < this.cfg.count; i++) {
        const coat = coats[i % coats.length];
        const p = this.spot();
        this.list.push({
          coat, name: coat.name, parts: buildCat(env.renderer, coat),
          pos: [p[0], 0, p[1]], heading: rand(-Math.PI, Math.PI), state: 'idle', timer: rand(1, 3),
          target: null, speed: 0, phase: Math.random() * 6, jumpT: -1, jumpFrom: null, jumpTo: null,
          meowTimer: rand(this.cfg.meowEvery[0], this.cfg.meowEvery[1]), petting: false, tail: 0, t: Math.random() * 9,
        });
      }
    }

    spot() {
      const A = this.env.area;
      for (let i = 0; i < 12; i++) {
        const x = rand(A.minX, A.maxX), z = rand(A.minZ, A.maxZ);
        const q = this.env.collide(x, z, 0.25);
        if (Math.hypot(q[0] - x, q[1] - z) < 0.01) return [x, z];
      }
      return [rand(A.minX, A.maxX), rand(A.minZ, A.maxZ)];
    }

    /** The nearest cat to a point, and how far it is. */
    nearest(x, z) {
      let best = null, bd = Infinity;
      this.list.forEach(c => { const d = Math.hypot(c.pos[0] - x, c.pos[2] - z); if (d < bd) { bd = d; best = c; } });
      return { cat: best, d: bd };
    }

    meow(c, force) {
      const m = this.env.meenu.pos;
      if (!force && Math.hypot(c.pos[0] - m[0], c.pos[2] - m[2]) > this.cfg.hearDistance) return;
      if (!BG.muted) BG.animalSound('cat');
      if (this.env.onMeow) this.env.onMeow(c);
    }

    decide(c) {
      const r = Math.random();
      if (r < 0.36) { c.state = 'walk'; c.target = this.spot(); c.timer = rand(6, 14); }
      else if (r < 0.5) { c.state = 'run'; c.target = this.spot(); c.timer = rand(3, 6); }
      else if (r < 0.75) { c.state = 'sit'; c.timer = rand(3, 8); }
      else if (r < 0.88) { c.state = 'idle'; c.timer = rand(1.5, 4); }
      else { // a little jump forward
        c.state = 'jump';
        c.jumpT = 0;
        c.jumpFrom = c.pos.slice();
        const q = this.env.collide(c.pos[0] + Math.sin(c.heading) * 0.9, c.pos[2] + Math.cos(c.heading) * 0.9, 0.25);
        c.jumpTo = [q[0], this.env.groundY(q[0], q[1]), q[1]];
      }
    }

    update(dt) {
      const env = this.env;
      const m = env.meenu.pos;
      this.list.forEach(c => {
        c.t += dt;
        c.timer -= dt;
        // now and then: meow
        c.meowTimer -= dt;
        if (c.meowTimer <= 0) { c.meowTimer = rand(this.cfg.meowEvery[0], this.cfg.meowEvery[1]); this.meow(c); }
        if (c.petting) { // sits still and enjoys it, looking at her
          c.state = 'sit';
          const want = Math.atan2(m[0] - c.pos[0], m[2] - c.pos[2]);
          c.heading += JP.wrapAngle(want - c.heading) * Math.min(1, dt * 6);
        } else if (c.state === 'walk' || c.state === 'run') {
          const sp = c.state === 'run' ? this.cfg.runSpeed : this.cfg.walkSpeed;
          const dx = c.target[0] - c.pos[0], dz = c.target[1] - c.pos[2], d = Math.hypot(dx, dz);
          if (d < 0.2 || c.timer <= 0) this.decide(c);
          else {
            const st = Math.min(d, sp * dt);
            const prev = [c.pos[0], c.pos[2]];
            const q = env.collide(c.pos[0] + (dx / d) * st, c.pos[2] + (dz / d) * st, 0.22);
            c.pos = [q[0], env.groundY(q[0], q[1]), q[1]];
            c.heading += JP.wrapAngle(Math.atan2(dx, dz) - c.heading) * Math.min(1, dt * 8);
            c.speed = sp;
            if (Math.hypot(q[0] - prev[0], q[1] - prev[1]) < st * 0.3) c.target = this.spot(); // bumped into something: go elsewhere
          }
        } else if (c.state === 'jump') {
          c.jumpT += dt / 0.55;
          const u = Math.min(1, c.jumpT);
          c.pos = [c.jumpFrom[0] + (c.jumpTo[0] - c.jumpFrom[0]) * u, c.jumpFrom[1] + (c.jumpTo[1] - c.jumpFrom[1]) * u + 4 * 0.45 * u * (1 - u), c.jumpFrom[2] + (c.jumpTo[2] - c.jumpFrom[2]) * u];
          if (u >= 1) { c.state = 'idle'; c.timer = rand(0.8, 2); }
        } else if (c.timer <= 0) this.decide(c);
        // a cat steps out of the way when someone runs right up to it (but not while being petted)
        if (!c.petting && c.state !== 'jump') {
          const d = Math.hypot(m[0] - c.pos[0], m[2] - c.pos[2]);
          if (d < 0.45) {
            const q = env.collide(c.pos[0] + ((c.pos[0] - m[0]) / (d || 1)) * dt * 2, c.pos[2] + ((c.pos[2] - m[2]) / (d || 1)) * dt * 2, 0.22);
            c.pos = [q[0], env.groundY(q[0], q[1]), q[1]];
          }
        }
        this.pose(c, dt);
      });
    }

    pose(c, dt) {
      const P = c.parts;
      const moving = c.state === 'walk' || c.state === 'run';
      c.phase += dt * (moving ? (c.state === 'run' ? 16 : 7) : 0);
      const sw = moving ? Math.sin(c.phase) * (c.state === 'run' ? 0.9 : 0.5) : 0;
      const sitting = c.state === 'sit';
      const root = M.mul(M.translate(c.pos[0], c.pos[1], c.pos[2]), M.rotY(c.heading));
      // sitting: the body tips up around the back legs
      const bodyM = sitting ? M.mul(root, M.mul(M.translate(0, 0.07, -0.13), M.mul(M.rotX(-0.55), M.translate(0, -0.07, 0.13)))) : M.mul(root, M.translate(0, c.state === 'run' ? Math.abs(Math.sin(c.phase)) * 0.03 : 0, 0));
      JP.setModel(P.body, bodyM);
      const legsAt = [[0.06, 0.13, 1], [-0.06, 0.13, -1], [0.06, -0.13, -1], [-0.06, -0.13, 1]];
      P.legs.forEach((L, i) => {
        const [x, z, s] = legsAt[i];
        const back = z < 0;
        let rot = sw * s;
        if (sitting && back) rot = -1.45; // folded under
        if (c.state === 'jump') rot = back ? 0.6 : -0.6;
        const base = sitting && !back ? M.mul(bodyM, M.translate(x, 0.17, z)) : M.mul(root, M.translate(x, 0.17, z));
        JP.setModel(L, M.mul(base, M.rotX(sitting && !back ? 0.55 : rot)));
      });
      c.tail += dt;
      const sway = Math.sin(c.tail * (c.petting ? 1.5 : sitting ? 1.2 : 3)) * (moving ? 0.35 : 0.5);
      JP.setModel(P.tail, M.mul(sitting ? M.mul(root, M.translate(0, 0.06, -0.18)) : M.mul(bodyM, M.translate(0, 0.22, -0.2)), M.mul(M.rotZ(sway), M.rotX(sitting ? 1.2 : moving ? 0.5 : 0))));
      JP.setModel(P.shadow, M.mul(M.translate(c.pos[0], this.env.groundY(c.pos[0], c.pos[2]) + 0.02, c.pos[2]), M.rotY(c.heading)));
    }

    meshes() {
      const out = [];
      this.list.forEach(c => { const P = c.parts; out.push(P.body, P.tail, P.shadow, ...P.legs); });
      return out;
    }
  }

  JP.Cats = Cats;
})(window.JP);
