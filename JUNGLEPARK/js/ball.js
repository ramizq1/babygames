/* ==========================================================================
   Jungle Park: THE BEACH BALL. A big light ball that rolls, bounces and
   spins. Meenu (and the other children) push it just by running into it,
   like kicking a football. It bounces off posts, fences and the rides,
   and off the other balls (Ball.collideAll).
   Settings in js/config.js -> ball.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M, V } = JP;

  /** Rotation matrix about any axis (unit vector) by angle a. */
  function axisRot(ax, a) {
    const [x, y, z] = ax, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    const m = M.ident();
    m[0] = t * x * x + c;     m[4] = t * x * y - s * z; m[8] = t * x * z + s * y;
    m[1] = t * x * y + s * z; m[5] = t * y * y + c;     m[9] = t * y * z - s * x;
    m[2] = t * x * z - s * y; m[6] = t * y * z + s * x; m[10] = t * z * z + c;
    return m;
  }

  class Ball {
    /** env: { renderer, cfg, collide, groundY, bounds: { minX, maxX, minZ, maxZ }, start: [x, z], colors (stripes; default cfg.ball.colors), onKick() } */
    constructor(env) {
      this.env = env;
      const C = this.cfg = env.cfg.ball;
      this.r = C.radius;
      this.pos = [env.start[0], env.groundY(env.start[0], env.start[1]) + this.r, env.start[1]];
      this.vel = [0, 0, 0];
      this.spin = M.ident();
      this.lastKick = 0;
      this.t = 0;
      // beach-ball stripes: coloured wedges round the middle, white caps top and bottom
      const b = new JP.Builder();
      const cols = env.colors || C.colors;
      b.sphere({
        r: this.r, seg: 24, rings: 14,
        colorAt: (y, p) => {
          if (Math.abs(y) > this.r * 0.86) return JP.rgb('#ffffff');
          const a = p ? Math.atan2(p[2], p[0]) : 0;
          const i = Math.floor(((a + Math.PI) / (Math.PI * 2)) * cols.length) % cols.length;
          return JP.rgb(cols[i]);
        },
      });
      this.mesh = env.renderer.mesh(b);
      const sb = new JP.Builder();
      sb.disc(this.r * 1.05, '#000000', { seg: 20, y: 0 });
      this.shadow = env.renderer.mesh(sb, { transparent: true, alpha: 0.28, unlit: true, depthWrite: false });
    }

    /** pushers: [{ pos: [x, y, z], vel: [vx, vz], r }] (Meenu and the other children) */
    update(dt, pushers) {
      const env = this.env, C = this.cfg, r = this.r;
      this.t += dt;
      dt = Math.min(dt, 0.05);
      const p = this.pos, v = this.vel;
      // gravity and bouncing on the ground
      v[1] -= C.gravity * dt;
      p[1] += v[1] * dt;
      const floor = env.groundY(p[0], p[2]) + r;
      const onGround = p[1] <= floor + 0.01;
      if (p[1] < floor) {
        p[1] = floor;
        if (v[1] < -0.8) { v[1] = -v[1] * C.bounce; if (v[1] > 1.2 && this.env.onBounce) this.env.onBounce(this); } else v[1] = 0;
      }
      // rolling slows it down
      const fr = Math.exp(-(onGround ? C.rollFriction : C.airFriction) * dt);
      v[0] *= fr; v[2] *= fr;
      // move, bouncing off things
      let nx = p[0] + v[0] * dt, nz = p[2] + v[2] * dt;
      const q = env.collide(nx, nz, r * 0.9);
      if (Math.hypot(q[0] - nx, q[1] - nz) > 1e-4) {
        let n = [q[0] - nx, q[1] - nz];
        const l = Math.hypot(n[0], n[1]);
        n = [n[0] / l, n[1] / l];
        const vn = v[0] * n[0] + v[2] * n[1];
        if (vn < 0) { v[0] -= (1 + C.wallBounce) * vn * n[0]; v[2] -= (1 + C.wallBounce) * vn * n[1]; }
        nx = q[0]; nz = q[1];
      }
      // stay inside the play area
      const B = env.bounds;
      if (nx < B.minX + r) { nx = B.minX + r; v[0] = Math.abs(v[0]) * C.wallBounce; }
      if (nx > B.maxX - r) { nx = B.maxX - r; v[0] = -Math.abs(v[0]) * C.wallBounce; }
      if (nz < B.minZ + r) { nz = B.minZ + r; v[2] = Math.abs(v[2]) * C.wallBounce; }
      if (nz > B.maxZ - r) { nz = B.maxZ - r; v[2] = -Math.abs(v[2]) * C.wallBounce; }
      p[0] = nx; p[2] = nz;
      // children push it: like kicking a football
      (pushers || []).forEach(k => {
        if (k.pos[1] - env.groundY(k.pos[0], k.pos[2]) > 0.4) return; // up on something
        const dx = p[0] - k.pos[0], dz = p[2] - k.pos[2], d = Math.hypot(dx, dz), reach = r + k.r;
        if (d >= reach || d < 1e-4) return;
        const n = [dx / d, dz / d];
        p[0] = k.pos[0] + n[0] * reach; p[2] = k.pos[2] + n[1] * reach; // never inside a child
        const kv = k.vel[0] * n[0] + k.vel[1] * n[1];           // how fast she runs into it
        const bv = v[0] * n[0] + v[2] * n[1];
        const want = Math.max(kv * C.kick, C.nudge);
        if (bv < want) {
          v[0] += (want - bv) * n[0]; v[2] += (want - bv) * n[1];
          if (kv > 1.2) {
            v[1] = Math.max(v[1], Math.min(C.maxPop, kv * C.pop)); // a good kick pops it up a bit
            if (this.t - this.lastKick > 0.3 && env.onKick) { this.lastKick = this.t; env.onKick(this, kv, k); }
          }
        }
      });
      // spin as it rolls
      const sp = Math.hypot(v[0], v[2]);
      if (sp > 0.01) {
        const axis = V.norm([v[2], 0, -v[0]]);
        this.spin = M.mul(axisRot(axis, (sp * dt) / r), this.spin);
      }
      JP.setModel(this.mesh, M.mul(M.translate(p[0], p[1], p[2]), this.spin));
      const g = env.groundY(p[0], p[2]);
      const h = Math.max(0, p[1] - r - g);
      const sc = Math.max(0.4, 1 - h * 0.4);
      JP.setModel(this.shadow, M.mul(M.translate(p[0], g + 0.022, p[2]), M.scale(sc, 1, sc)));
      this.shadow.alpha = 0.28 * sc;
    }

    meshes() { return [this.mesh, this.shadow]; }

    /** Balls bump into each other (same weight: they swap the push along the line between them).
        onHit(a, b, speed) for a sound. */
    static collideAll(balls, onHit) {
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i], b = balls[j];
          const d = V.sub(b.pos, a.pos), len = V.len(d), min = a.r + b.r;
          if (len >= min || len < 1e-5) continue;
          const n = V.mul(d, 1 / len);
          // push them apart (half each; never into the ground)
          const push = (min - len) / 2;
          a.pos = V.sub(a.pos, V.mul(n, push));
          b.pos = V.add(b.pos, V.mul(n, push));
          a.pos[1] = Math.max(a.pos[1], a.env.groundY(a.pos[0], a.pos[2]) + a.r);
          b.pos[1] = Math.max(b.pos[1], b.env.groundY(b.pos[0], b.pos[2]) + b.r);
          // coming together: bounce
          const rv = V.dot(V.sub(a.vel, b.vel), n);
          if (rv <= 0) continue;
          const e = a.cfg.ballBounce !== undefined ? a.cfg.ballBounce : 0.85;
          const k = ((1 + e) * rv) / 2;
          a.vel = V.sub(a.vel, V.mul(n, k));
          b.vel = V.add(b.vel, V.mul(n, k));
          if (onHit && rv > 0.8) onHit(a, b, rv);
        }
      }
    }
  }

  JP.Ball = Ball;
})(window.JP);
