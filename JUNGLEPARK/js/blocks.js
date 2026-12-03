/* ==========================================================================
   Jungle Park: BIG LETTER & NUMBER BLOCKS. Five large dice-like blocks with
   ABC and 123 on their faces. SHIFT picks one up (when nothing is on top of
   it), arrows carry it, SPACE puts it down in front of her.
   Stacking: the 2nd block sits on easily; from the 3rd up it must be at
   least half on top of the one below (config blocks.minOverlap), or it
   topples off and tumbles to the ground. Jumping into a tower knocks it
   over: every block on top tumbles down (knock()). Settings in
   js/config.js -> blocks.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M } = JP;
  const rand = (a, b) => a + Math.random() * (b - a);

  /** Rotation of 90° about the x or z axis (a block tipping over an edge). */
  function tip(axis, a) { return axis === 'x' ? M.rotX(a) : M.rotZ(a); }

  class Blocks {
    /** env: { renderer, cfg, groundY, at: [x, z], clear(x, z, r): is there room on the ground here?,
     *         onLand(block, height, toppled, knocked), onTopple(block), onPick(block) } */
    constructor(env) {
      this.env = env;
      const C = this.cfg = env.cfg.blocks;
      this.size = C.size;
      // one picture holds every face: 8 x 4 tiles
      const tile = 128, cols = 8;
      const cv = document.createElement('canvas');
      cv.width = tile * cols; cv.height = tile * 4;
      const g = cv.getContext('2d');
      this.tiles = [];
      let n = 0;
      const faces = C.faces;
      for (let b = 0; b < C.count; b++) {
        const col = C.colors[b % C.colors.length];
        const list = [];
        for (let f = 0; f < 6; f++) {
          const tx = (n % cols) * tile, ty = Math.floor(n / cols) * tile;
          g.fillStyle = col; g.fillRect(tx, ty, tile, tile);
          g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(tx, ty, tile, tile * 0.18);
          g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 7;
          g.beginPath(); g.roundRect ? g.roundRect(tx + 9, ty + 9, tile - 18, tile - 18, 16) : g.rect(tx + 9, ty + 9, tile - 18, tile - 18); g.stroke();
          const glyph = (faces[b] || [])[f] || '';
          g.font = `900 ${Math.round(tile * 0.62)}px "Segoe UI", system-ui, sans-serif`;
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeText(glyph, tx + tile / 2, ty + tile * 0.54);
          g.fillStyle = '#ffffff'; g.fillText(glyph, tx + tile / 2, ty + tile * 0.54);
          const u0 = tx / cv.width, v0 = ty / cv.height, u1 = (tx + tile) / cv.width, v1 = (ty + tile) / cv.height;
          list.push([u0 + 0.002, v0 + 0.004, u1 - 0.002, v1 - 0.004]);
          n++;
        }
        this.tiles.push(list);
      }
      this.texture = env.renderer.texture(cv);
      // the blocks, in a little row on their play mat
      this.list = [];
      for (let b = 0; b < C.count; b++) {
        const x = env.at[0] + (b - (C.count - 1) / 2) * (this.size + 0.35) + rand(-0.1, 0.1);
        const z = env.at[1] + rand(-0.3, 0.3);
        this.list.push({ id: b, mesh: env.renderer.mesh(this.cube(b), { texture: this.texture }), pos: [x, env.groundY(x, z) + this.size / 2, z], rot: M.ident(), below: null, state: 'rest', anim: null });
      }
      const sh = new JP.Builder();
      sh.plane(this.size * 1.1, this.size * 1.1, '#000000', 0);
      this.shadows = this.list.map(() => env.renderer.mesh(sh, { transparent: true, alpha: 0.25, unlit: true, depthWrite: false }));
      this.held = null;
      this.list.forEach(b => this.place(b));
    }

    /** A cube with one picture tile on each face. */
    cube(b) {
      const s = this.size / 2, B = new JP.Builder(), T = this.tiles[b];
      const face = (k, a, bb, c, d) => { const [u0, v0, u1, v1] = T[k]; B.quad(a, bb, c, d, '#ffffff', [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]); };
      face(0, [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]);     // front
      face(1, [s, -s, -s], [-s, -s, -s], [-s, s, -s], [s, s, -s]); // back
      face(2, [s, -s, s], [s, -s, -s], [s, s, -s], [s, s, s]);     // right
      face(3, [-s, -s, -s], [-s, -s, s], [-s, s, s], [-s, s, -s]); // left
      face(4, [-s, s, s], [s, s, s], [s, s, -s], [-s, s, -s]);     // top
      face(5, [-s, -s, -s], [s, -s, -s], [s, -s, s], [-s, -s, s]); // bottom
      return B;
    }

    /** Is anything sitting on this block? */
    hasOnTop(b) { return this.list.some(o => o.below === b && o.state !== 'held'); }
    /** How many blocks high this block is (1 = on the ground). */
    level(b) { let n = 1, o = b.below; while (o) { n++; o = o.below; } return n; }

    /** The nearest block she can pick up (nothing on top of it), within reach. */
    nearestFree(pos, reach) {
      let best = null, bd = reach;
      this.list.forEach(b => {
        if (b.state !== 'rest' || this.hasOnTop(b)) return;
        const d = Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]);
        if (d < bd) { bd = d; best = b; }
      });
      return best;
    }
    /** Something she could reach but can't take (a block with another on top). */
    nearestStuck(pos, reach) {
      return this.list.find(b => b.state === 'rest' && this.hasOnTop(b) && Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]) < reach);
    }

    pickUp(b) {
      b.state = 'held';
      b.below = null;
      b.anim = null;
      this.held = b;
      if (this.env.onPick) this.env.onPick(b);
    }

    /** How much of a square at [x, z] lies on top of block o (0..1). */
    overlap(x, z, o) {
      const s = this.size;
      const ox = Math.max(0, s - Math.abs(x - o.pos[0])), oz = Math.max(0, s - Math.abs(z - o.pos[2]));
      return (ox * oz) / (s * s);
    }

    /** Put the held block down at [x, z] (in front of her). */
    drop(x, z) {
      const b = this.held;
      if (!b) return;
      this.held = null;
      const C = this.cfg, s = this.size;
      // the highest block under it (that it touches at all)
      let top = null, ov = 0;
      this.list.forEach(o => {
        if (o === b || o.state !== 'rest') return;
        const v = this.overlap(x, z, o);
        if (v > 0.02 && (!top || o.pos[1] > top.pos[1])) { top = o; ov = v; }
      });
      if (top && this.hasOnTop(top)) { // something's already on it: land on that one's top instead
        let t = top;
        while (this.list.some(o => o.below === t && o !== b)) t = this.list.find(o => o.below === t && o !== b);
        top = t; ov = this.overlap(x, z, top);
      }
      const from = b.pos.slice();
      if (!top) { // onto the ground
        b.below = null;
        b.state = 'anim';
        b.anim = { kind: 'drop', from, to: [x, this.env.groundY(x, z) + s / 2, z], t: 0, dur: 0.3 };
        return;
      }
      const lvl = this.level(top) + 1;
      const easy = lvl <= C.easyHeight;
      if (easy ? ov >= C.easyOverlap : ov >= C.minOverlap) {
        // it stays up: the easy ones snap to the middle, higher ones stay where they were put
        const tx = easy ? top.pos[0] : x, tz = easy ? top.pos[2] : z;
        b.below = top;
        b.state = 'anim';
        b.anim = { kind: 'drop', from, to: [tx, top.pos[1] + s, tz], t: 0, dur: 0.3, level: lvl };
      } else {
        // not enough on top: it tips over the edge and tumbles down
        const dx = x - top.pos[0], dz = z - top.pos[2];
        const alongX = Math.abs(dx) >= Math.abs(dz);
        const dir = alongX ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz) || 1];
        const gx = top.pos[0] + dir[0] * s * 1.25, gz = top.pos[2] + dir[1] * s * 1.25;
        b.below = null;
        b.state = 'anim';
        b.anim = { kind: 'topple', from: [x, top.pos[1] + s, z], to: [gx, this.env.groundY(gx, gz) + s / 2, gz], t: 0, dur: 0.75, axis: alongX ? 'z' : 'x', sign: alongX ? -dir[0] : dir[1], rot0: b.rot };
        if (this.env.onTopple) this.env.onTopple(b);
      }
    }

    /** A tower she could knock over by jumping into it: the bottom block of a
     *  still (not moving) tower within `reach` of pos, or null. */
    towerNear(pos, reach) {
      let best = null, bd = reach;
      this.list.forEach(b => {
        if (b.state !== 'rest' || b.below || !this.hasOnTop(b)) return;
        const d = Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]);
        if (d < bd && this.tower(b).every(o => o.state === 'rest')) { bd = d; best = b; }
      });
      return best;
    }
    /** The blocks sitting on top of `base`, bottom first. */
    tower(base) {
      const out = [];
      let t = base;
      for (let n = 0; n < this.list.length; n++) {
        const up = this.list.find(o => o.below === t && o.state !== 'held');
        if (!up) break;
        out.push(up);
        t = up;
      }
      return out;
    }
    /** Knock a tower over: every block on top of `base` tumbles down to the ground,
     *  away from her ([dx, dz] = the way she bumped into it). Returns how many fell. */
    knock(base, dx, dz) {
      const s = this.size, C = this.cfg, env = this.env;
      const top = this.tower(base);
      if (!top.length) return 0;
      const n = Math.hypot(dx, dz) || 1;
      dx /= n; dz /= n;
      const alongX = Math.abs(dx) >= Math.abs(dz);
      // the spots already taken on the ground (so they don't land inside each other)
      const taken = this.list.filter(o => !o.below && o.state === 'rest' && top.indexOf(o) < 0).map(o => [o.pos[0], o.pos[2]]);
      const free = (x, z) => taken.every(p => Math.max(Math.abs(p[0] - x), Math.abs(p[1] - z)) > s * 1.05) &&
        (!env.clear || env.clear(x, z, s * 0.5));
      top.forEach((b, k) => {
        let gx = 0, gz = 0;
        for (let tries = 0; tries < 24; tries++) {
          // further out for the higher ones, a little to either side, and fanning out if a spot is taken
          const fan = tries < 12 ? 0 : (tries - 11) * 0.35 * (tries % 2 ? 1 : -1);
          const ca = Math.cos(fan), sa = Math.sin(fan);
          const ux = dx * ca - dz * sa, uz = dx * sa + dz * ca;
          const dist = s * (1.15 + k * 1.1 + (tries % 12) * 0.3), side = rand(-0.45, 0.45) * s;
          gx = base.pos[0] + ux * dist - uz * side;
          gz = base.pos[2] + uz * dist + ux * side;
          if (free(gx, gz)) break;
          if (tries === 23) { gx = base.pos[0] + dx * s * (1.15 + k * 1.1); gz = base.pos[2] + dz * s * (1.15 + k * 1.1); }
        }
        taken.push([gx, gz]);
        b.below = null;
        b.state = 'anim';
        b.anim = {
          kind: 'topple', knocked: true, from: b.pos.slice(), to: [gx, env.groundY(gx, gz) + s / 2, gz],
          t: 0, dur: (C.knockTime || 0.6) + k * 0.12, delay: k * 0.06,
          axis: alongX ? 'z' : 'x', sign: alongX ? -(Math.sign(dx) || 1) : (Math.sign(dz) || 1),
          turns: 1 + (k % 2), hop: 0.22 + k * 0.1, rot0: b.rot,
        };
      });
      return top.length;
    }

    /** Every frame. holder: { pos, heading } while she carries one. */
    update(dt, holder) {
      const s = this.size;
      this.list.forEach(b => {
        if (b.state === 'held' && holder) {
          const fx = Math.sin(holder.heading), fz = Math.cos(holder.heading);
          b.pos = [holder.pos[0] + fx * this.cfg.carryAhead, holder.pos[1] + this.cfg.carryHeight + s / 2, holder.pos[2] + fz * this.cfg.carryAhead];
        } else if (b.state === 'anim') {
          const a = b.anim;
          if (a.delay > 0) { a.delay -= dt; this.place(b); return; }
          a.t += dt / a.dur;
          const u = Math.min(1, a.t);
          if (a.kind === 'drop') {
            b.pos = [a.from[0] + (a.to[0] - a.from[0]) * u, a.from[1] + (a.to[1] - a.from[1]) * u * u, a.from[2] + (a.to[2] - a.from[2]) * u];
          } else { // topple: over the edge, then down, turning a quarter turn
            const k = u * u;
            b.pos = [a.from[0] + (a.to[0] - a.from[0]) * u, a.from[1] + (a.to[1] - a.from[1]) * k + Math.sin(u * Math.PI) * (a.hop || 0.15), a.from[2] + (a.to[2] - a.from[2]) * u];
            b.rot = M.mul(tip(a.axis, a.sign * (Math.PI / 2) * (a.turns || 1) * u), a.rot0);
          }
          if (u >= 1) {
            b.pos = a.to.slice();
            if (a.kind === 'topple') b.rot = M.mul(tip(a.axis, a.sign * (Math.PI / 2) * (a.turns || 1)), a.rot0);
            b.state = 'rest';
            b.anim = null;
            if (this.env.onLand) this.env.onLand(b, this.level(b), a.kind === 'topple', !!a.knocked);
          }
        }
        this.place(b);
      });
    }

    place(b) {
      JP.setModel(b.mesh, M.mul(M.translate(b.pos[0], b.pos[1], b.pos[2]), b.rot));
      const sh = this.shadows[b.id];
      const g = this.env.groundY(b.pos[0], b.pos[2]);
      sh.visible = b.below === null;
      JP.setModel(sh, M.translate(b.pos[0], g + 0.023, b.pos[2]));
    }

    /** Circles that people and the ball bump into (blocks standing on the ground). */
    obstacles() {
      return this.list.filter(b => b.state === 'rest' && !b.below).map(b => ({ pos: b.pos, r: this.size * 0.62 }));
    }

    /** The tallest tower right now. */
    tallest() { return Math.max(...this.list.filter(b => b.state === 'rest').map(b => this.level(b)), 0); }

    meshes() { return this.list.map(b => b.mesh).concat(this.shadows); }
  }

  JP.Blocks = Blocks;
})(window.JP);
