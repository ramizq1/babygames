/* ==========================================================================
   Jungle Park: THE TOY CAR. A little ride-on car whose body keeps changing
   colour, with party lights along the sides. Space next to it gets in (the
   'drive' activity in js/activities.js); arrows drive (up = go, down = back,
   left/right = steer); Space gets out. Other children drive it around too.
   Settings in js/config.js -> car.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M } = JP;

  class ToyCar {
    /** env: { renderer, cfg, collide, groundY, start: { x, z, rot }, blockers(car): [{ pos, r }], onBump(car), onHonk(car) } */
    constructor(env) {
      this.env = env;
      const C = this.cfg = env.cfg.car;
      this.pos = [env.start.x, 0, env.start.z];
      this.pos[1] = env.groundY(this.pos[0], this.pos[2]);
      this.heading = ((env.start.rot || 0) * Math.PI) / 180;
      this.speed = 0;
      this.steer = 0;
      this.driver = null;
      this.t = 0;
      this.wheelSpin = 0;
      this.lastBump = -9;
      this.lastHonk = -9;
      const r = env.renderer;
      // the body (white, tinted to the colour of the moment)
      const body = new JP.Builder();
      body.block(0, 0.1, 0, 0.7, 0.2, 1.25, '#ffffff');
      body.push().translate(0, 0.3, 0.42).scale(0.35, 0.12, 0.22).sphere({ r: 1, seg: 14, rings: 8, hemi: true, color: '#ffffff' }).pop(); // hood
      body.push().translate(0, 0.3, -0.48).scale(0.34, 0.1, 0.16).sphere({ r: 1, seg: 14, rings: 8, hemi: true, color: '#ffffff' }).pop(); // boot
      [-1, 1].forEach(s => {
        body.block(s * 0.33, 0.3, -0.05, 0.05, 0.14, 0.6, '#ffffff');                       // low sides by the seat
        [0.42, -0.42].forEach(z => body.push().translate(s * 0.37, 0.2, z).scale(0.09, 0.12, 0.2).sphere({ r: 1, seg: 10, rings: 6, hemi: true, color: '#ffffff' }).pop()); // fenders
      });
      this.body = r.mesh(body);
      // seat, wheel, windscreen, bumpers, antenna flag (their own colours)
      const parts = new JP.Builder();
      parts.block(0, 0.3, -0.18, 0.5, 0.06, 0.36, '#263238');                 // seat
      parts.block(0, 0.3, -0.36, 0.5, 0.34, 0.06, '#263238');                 // seat back
      const ring = [];
      for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; ring.push([Math.cos(a) * 0.1, 0.55 + Math.sin(a) * 0.1 * 0.8, 0.13 + Math.sin(a) * 0.1 * 0.6]); }
      parts.tube(ring, 0.018, '#212121', 6);
      parts.rod([0, 0.36, 0.25], [0, 0.55, 0.14], 0.02, '#424242', 5);
      parts.push().translate(0, 0.42, 0.3).rotateX(-0.45).block(0, 0, 0, 0.56, 0.28, 0.02, '#b3e5fc').pop(); // windscreen
      parts.rod([-0.36, 0.14, 0.65], [0.36, 0.14, 0.65], 0.035, '#eceff1', 6);   // bumpers
      parts.rod([-0.36, 0.14, -0.65], [0.36, 0.14, -0.65], 0.035, '#eceff1', 6);
      parts.rod([0.28, 0.38, -0.55], [0.28, 1.15, -0.55], 0.008, '#9e9e9e', 4);  // antenna with a flag
      parts.tri([0.28, 1.15, -0.55], [0.28, 0.99, -0.55], [0.28, 1.07, -0.8], '#ff7043');
      [-1, 1].forEach(s => { parts.push().translate(s * 0.26, 0.24, -0.635).sphere({ r: 0.045, seg: 8, rings: 6, color: '#e53935' }).pop(); });
      this.parts = r.mesh(parts);
      // headlights (white, bright at night) and party lights (colour chase)
      const head = new JP.Builder();
      [-1, 1].forEach(s => head.push().translate(s * 0.22, 0.26, 0.62).sphere({ r: 0.055, seg: 10, rings: 6, color: '#fffde7' }).pop());
      this.headlights = r.mesh(head, { emissive: [0.4, 0.4, 0.3] });
      this.party = [];
      for (let i = 0; i < 6; i++) {
        const b = new JP.Builder();
        [-1, 1].forEach(s => b.push().translate(s * 0.36, 0.2, -0.4 + i * 0.16).sphere({ r: 0.028, seg: 6, rings: 4, color: '#ffffff' }).pop());
        this.party.push(r.mesh(b, { emissive: [0.5, 0.5, 0.5] }));
      }
      // wheels
      this.wheels = [[0.38, 0.42], [-0.38, 0.42], [0.38, -0.42], [-0.38, -0.42]].map(([x, z]) => {
        const w = new JP.Builder();
        w.push().rotateZ(Math.PI / 2).translate(0, -0.05, 0).cylinder({ r: 0.14, h: 0.1, seg: 14, color: '#212121', top: true, bottom: true }).pop();
        w.push().rotateZ(Math.PI / 2).translate(0, -0.06, 0).cylinder({ r: 0.06, h: 0.12, seg: 8, color: '#eceff1', top: true, bottom: true }).pop();
        w.block(0, 0.06, 0, 0.11, 0.03, 0.03, '#9e9e9e'); // a spoke, so you can see it turn
        return { mesh: r.mesh(w), x, z };
      });
      const sh = new JP.Builder();
      sh.push().scale(0.6, 1, 1).disc(0.75, '#000000', { seg: 20, y: 0 }).pop();
      this.shadow = r.mesh(sh, { transparent: true, alpha: 0.3, unlit: true, depthWrite: false });
      this.colorAt = 0;
      this.place();
    }

    get model() { return M.mul(M.translate(this.pos[0], this.pos[1], this.pos[2]), M.rotY(this.heading)); }
    /** Where the driver's hips go. */
    seatPoint() { return M.point(this.model, [0, 0.36, -0.15]); }
    /** Where you stand to get in or out (the left side). */
    doorPoint() { return M.point(this.model, [-0.85, 0, -0.1]); }

    /** Drive for one frame. throttle: -1..1 (back..go), steer: -1..1 (right..left). */
    drive(dt, throttle, steer) {
      const C = this.cfg, env = this.env;
      if (throttle) this.speed += throttle * C.accel * dt * (Math.sign(throttle) !== Math.sign(this.speed) && Math.abs(this.speed) > 0.2 ? 2 : 1);
      else this.speed *= Math.exp(-C.coast * dt);
      this.speed = Math.max(-C.maxBack, Math.min(C.maxSpeed, this.speed));
      if (Math.abs(this.speed) < 0.02 && !throttle) this.speed = 0;
      this.steer += (steer - this.steer) * Math.min(1, dt * 8);
      let turnK = Math.max(-1, Math.min(1, this.speed / 1.5));
      if (Math.abs(turnK) < 0.35 && throttle) turnK = 0.35 * Math.sign(throttle); // it can always turn a little (to get unstuck)
      this.heading = JP.wrapAngle(this.heading + this.steer * C.turnRate * dt * turnK);
      // people in front: stop and honk
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
      const ahead = (env.blockers ? env.blockers(this) : []).some(b => {
        const dx = b.pos[0] - this.pos[0], dz = b.pos[2] - this.pos[2], d = Math.hypot(dx, dz);
        return d < C.radius + b.r + 0.25 && (dx * fx + dz * fz) * Math.sign(this.speed || 1) > 0;
      });
      if (ahead && Math.abs(this.speed) > 0.1) { this.speed = 0; this.honk(); }
      const nx = this.pos[0] + fx * this.speed * dt, nz = this.pos[2] + fz * this.speed * dt;
      const q = env.collide(nx, nz, C.radius);
      if (Math.hypot(q[0] - nx, q[1] - nz) > 0.01 && Math.abs(this.speed) > 0.3) { // bumped into something
        this.speed *= -0.25;
        if (this.t - this.lastBump > 0.5) { this.lastBump = this.t; if (env.onBump) env.onBump(this); }
      }
      this.pos = [q[0], env.groundY(q[0], q[1]), q[1]];
    }

    honk() {
      if (this.t - this.lastHonk < 1.2) return;
      this.lastHonk = this.t;
      if (this.env.onHonk) this.env.onHonk(this);
    }

    /** Colours, lights, wheels; call every frame. */
    update(dt, night) {
      const C = this.cfg;
      this.t += dt;
      if (!this.driver) this.speed *= Math.exp(-3 * dt);
      // the body slowly changes colour (faster while driving)
      this.colorAt += dt / (this.driver ? C.colorEvery * 0.5 : C.colorEvery);
      const cols = C.colors.map(JP.rgb);
      const wrap = n => ((n % cols.length) + cols.length) % cols.length;
      const i = wrap(Math.floor(this.colorAt)), j = wrap(i + 1), f = this.colorAt - Math.floor(this.colorAt);
      const u = f * f * (3 - 2 * f);
      this.body.tint = cols[i].map((v, k) => v + (cols[j][k] - v) * u);
      // party lights chase round the car
      this.party.forEach((m, k) => {
        const c = cols[wrap(k + Math.floor(this.t * (this.driver ? 8 : 3)))];
        m.tint = c;
        m.emissive = c.map(v => v * (0.35 + 0.4 * night));
      });
      this.headlights.emissive = [0.35 + 0.6 * night, 0.35 + 0.6 * night, 0.28 + 0.45 * night];
      this.wheelSpin += (this.speed * dt) / 0.14;
      this.place();
    }

    place() {
      const T = this.model;
      [this.body, this.parts, this.headlights].concat(this.party).forEach(m => JP.setModel(m, T));
      this.wheels.forEach(w => {
        const steerA = w.z > 0 ? this.steer * 0.45 : 0;
        JP.setModel(w.mesh, M.mul(T, M.mul(M.translate(w.x, 0.14, w.z), M.mul(M.rotY(steerA), M.rotX(this.wheelSpin)))));
      });
      JP.setModel(this.shadow, M.mul(M.translate(this.pos[0], this.pos[1] + 0.02, this.pos[2]), M.rotY(this.heading)));
    }

    meshes() { return [this.body, this.parts, this.headlights, this.shadow].concat(this.party, this.wheels.map(w => w.mesh)); }
  }

  JP.ToyCar = ToyCar;
})(window.JP);
