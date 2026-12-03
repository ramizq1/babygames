/* ==========================================================================
   Jungle Park: a tiny 3D engine (WebGL, no libraries, works from file://)
   - JP.M         4x4 matrix helpers (column-major, like WebGL)
   - JP.V         small vector helpers
   - JP.Builder   builds low-poly geometry with a transform stack: boxes,
                  cylinders, spheres, tubes (ropes, rails), sweeps (slides),
                  extruded 2D shapes (panels, signs), sails, discs...
   - JP.Renderer  draws meshes with sun + sky light and distance haze
   - JP.Camera    perspective camera, projecting to the screen, click rays
   Pictures from files are never put into WebGL (browsers block that on
   file://). Textures are always drawn on canvases instead.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';

  /* ------------------------------------------------------------------------
   * Vectors
   * ---------------------------------------------------------------------- */
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  };

  /* ------------------------------------------------------------------------
   * Matrices (Float32Array(16), column-major)
   * ---------------------------------------------------------------------- */
  const M = {
    ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        }
      }
      return o;
    },
    translate(x, y, z) { const m = M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    scale(x, y, z) { const m = M.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
    rotX(a) { const c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    rotY(a) { const c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    rotZ(a) { const c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
    perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      const nf = 1 / (near - far);
      const m = new Float32Array(16);
      m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1; m[14] = 2 * far * near * nf;
      return m;
    },
    lookAt(eye, target, up) {
      const z = V.norm(V.sub(eye, target));
      const x = V.norm(V.cross(up, z));
      const y = V.cross(z, x);
      const m = M.ident();
      m[0] = x[0]; m[4] = x[1]; m[8] = x[2];
      m[1] = y[0]; m[5] = y[1]; m[9] = y[2];
      m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
      m[12] = -V.dot(x, eye); m[13] = -V.dot(y, eye); m[14] = -V.dot(z, eye);
      return m;
    },
    invert(a) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
      const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
      const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
      const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return M.ident();
      det = 1 / det;
      const o = new Float32Array(16);
      o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
      o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
      o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
      o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
      o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
      o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
      o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
      o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
      o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return o;
    },
    point(m, p) {
      return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
    },
    dir(m, v) {
      return [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]];
    },
    /** Normal matrix (inverse transpose of the upper 3x3), as a 3x3 Float32Array. */
    normal(m) {
      const a00 = m[0], a01 = m[1], a02 = m[2], a10 = m[4], a11 = m[5], a12 = m[6], a20 = m[8], a21 = m[9], a22 = m[10];
      const b01 = a22 * a11 - a12 * a21, b11 = -a22 * a10 + a12 * a20, b21 = a21 * a10 - a11 * a20;
      let det = a00 * b01 + a01 * b11 + a02 * b21;
      if (!det) det = 1;
      const id = 1 / det;
      const inv = [b01 * id, (-a22 * a01 + a02 * a21) * id, (a12 * a01 - a02 * a11) * id,
        b11 * id, (a22 * a00 - a02 * a20) * id, (-a12 * a00 + a02 * a10) * id,
        b21 * id, (-a21 * a00 + a01 * a20) * id, (a11 * a00 - a01 * a10) * id];
      return new Float32Array([inv[0], inv[3], inv[6], inv[1], inv[4], inv[7], inv[2], inv[5], inv[8]]);
    },
  };

  /* ------------------------------------------------------------------------
   * Colors: '#rrggbb' -> [r, g, b] (0..1), cached
   * ---------------------------------------------------------------------- */
  const colorCache = {};
  function rgb(c) {
    if (Array.isArray(c)) return c;
    if (colorCache[c]) return colorCache[c];
    const n = parseInt(String(c).slice(1), 16);
    return (colorCache[c] = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
  }
  /** Lighten (amount > 0) or darken (amount < 0) a color. */
  function shade(c, amount) {
    const v = rgb(c);
    return amount >= 0 ? v.map(x => x + (1 - x) * amount) : v.map(x => x * (1 + amount));
  }

  /* ------------------------------------------------------------------------
   * 2D polygon triangulation (ear clipping), for extruded shapes
   * ---------------------------------------------------------------------- */
  function area2(pts) {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    return a / 2;
  }
  function triangulate(pts) {
    const n = pts.length;
    if (n < 3) return [];
    let idx = [];
    for (let i = 0; i < n; i++) idx.push(i);
    if (area2(pts) < 0) idx.reverse();
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const inTri = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
    const out = [];
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      let clipped = false;
      for (let i = 0; i < idx.length; i++) {
        const a = idx[(i + idx.length - 1) % idx.length];
        const b = idx[i];
        const c = idx[(i + 1) % idx.length];
        if (cross(pts[a], pts[b], pts[c]) <= 1e-9) continue;
        let inside = false;
        for (const k of idx) {
          if (k === a || k === b || k === c) continue;
          if (inTri(pts[k], pts[a], pts[b], pts[c])) { inside = true; break; }
        }
        if (inside) continue;
        out.push([a, b, c]);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
      if (!clipped) break;
    }
    if (idx.length === 3) out.push(idx.slice());
    return out;
  }

  /* ------------------------------------------------------------------------
   * Geometry builder
   * Positions are in "local" space and transformed by the current matrix,
   * so you can translate / rotate / scale and then add shapes.
   * Flat shading by default (low-poly look); spheres and tubes are smooth.
   * ---------------------------------------------------------------------- */
  class Builder {
    constructor() {
      this.data = [];          // interleaved: pos3 nor3 col3 uv2
      this.m = M.ident();
      this.stack = [];
    }
    get vertexCount() { return this.data.length / 11; }
    push() { this.stack.push(this.m); return this; }
    pop() { this.m = this.stack.pop() || M.ident(); return this; }
    transform(mat) { this.m = M.mul(this.m, mat); return this; }
    translate(x, y, z) { return this.transform(M.translate(x, y, z)); }
    rotateX(a) { return this.transform(M.rotX(a)); }
    rotateY(a) { return this.transform(M.rotY(a)); }
    rotateZ(a) { return this.transform(M.rotZ(a)); }
    scale(x, y, z) { return this.transform(M.scale(x, y, z === undefined ? x : z)); }

    _vert(p, n, c, uv) { this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], uv ? uv[0] : 0, uv ? uv[1] : 0); }

    /** Flat triangle (normal from the triangle itself). */
    tri(a, b, c, color, ua, ub, uc) {
      const A = M.point(this.m, a), B = M.point(this.m, b), C = M.point(this.m, c);
      const n = V.norm(V.cross(V.sub(B, A), V.sub(C, A)));
      const col = rgb(color);
      this._vert(A, n, col, ua); this._vert(B, n, col, ub); this._vert(C, n, col, uc);
      return this;
    }
    /** Smooth triangle with given (local) normals. Winding is fixed to match the normals. */
    triS(a, b, c, na, nb, nc, color, ua, ub, uc) {
      const A = M.point(this.m, a), B = M.point(this.m, b), C = M.point(this.m, c);
      const nm = M.normal(this.m);
      const tn = v => V.norm([nm[0] * v[0] + nm[3] * v[1] + nm[6] * v[2], nm[1] * v[0] + nm[4] * v[1] + nm[7] * v[2], nm[2] * v[0] + nm[5] * v[1] + nm[8] * v[2]]);
      let NA = tn(na), NB = tn(nb), NC = tn(nc);
      const face = V.cross(V.sub(B, A), V.sub(C, A));
      const col = rgb(color);
      if (V.dot(face, V.add(V.add(NA, NB), NC)) < 0) {
        this._vert(A, NA, col, ua); this._vert(C, NC, col, uc); this._vert(B, NB, col, ub);
      } else {
        this._vert(A, NA, col, ua); this._vert(B, NB, col, ub); this._vert(C, NC, col, uc);
      }
      return this;
    }
    quad(a, b, c, d, color, uvs) {
      this.tri(a, b, c, color, uvs && uvs[0], uvs && uvs[1], uvs && uvs[2]);
      this.tri(a, c, d, color, uvs && uvs[0], uvs && uvs[2], uvs && uvs[3]);
      return this;
    }

    /** Box centered on the current origin. colors: one color or { top, bottom, sides, front, back } */
    box(w, h, d, color, faces) {
      const x = w / 2, y = h / 2, z = d / 2;
      const f = faces || {};
      const side = f.sides || color;
      this.quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], f.front || side);
      this.quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], f.back || side);
      this.quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], side);
      this.quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], side);
      this.quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], f.top || color);
      if (!f.noBottom) this.quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], f.bottom || color);
      return this;
    }
    /** Box standing on the ground: (x, z) center, from y0 up by h. */
    block(x, y0, z, w, h, d, color, faces) {
      return this.push().translate(x, y0 + h / 2, z).box(w, h, d, color, faces).pop();
    }

    /** Cylinder / cone from y = 0 up to h. opts: { r, r2, h, seg, color, top, bottom, flat, topColor } */
    cylinder(o) {
      const r = o.r, r2 = o.r2 === undefined ? o.r : o.r2, h = o.h, seg = o.seg || 12;
      const slope = (r - r2) / h;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const b0 = [r * c0, 0, r * s0], b1 = [r * c1, 0, r * s1], t0 = [r2 * c0, h, r2 * s0], t1 = [r2 * c1, h, r2 * s1];
        if (o.flat) {
          this.quad(b0, t0, t1, b1, o.color);
        } else {
          const n0 = [c0, slope, s0], n1 = [c1, slope, s1];
          this.triS(b0, t0, t1, n0, n0, n1, o.color);
          this.triS(b0, t1, b1, n0, n1, n1, o.color);
        }
        if (o.top !== false && r2 > 0) this.tri([0, h, 0], t1, t0, o.topColor || o.color);
        if (o.bottom) this.tri([0, 0, 0], b0, b1, o.color);
      }
      return this;
    }
    /** Cylinder between two points (posts, beams, rails). */
    rod(p0, p1, r, color, seg) {
      const d = V.sub(p1, p0);
      const len = V.len(d);
      if (len < 1e-6) return this;
      const dir = V.mul(d, 1 / len);
      // rotation that turns +y into dir
      const up = [0, 1, 0];
      let axis = V.cross(up, dir);
      const s = V.len(axis);
      const c = V.dot(up, dir);
      let rot;
      if (s < 1e-6) rot = c > 0 ? M.ident() : M.rotX(Math.PI);
      else {
        axis = V.mul(axis, 1 / s);
        const a = Math.atan2(s, c);
        const [x, y, z] = axis, t = 1 - Math.cos(a), sn = Math.sin(a), cs = Math.cos(a);
        rot = M.ident();
        rot[0] = t * x * x + cs; rot[1] = t * x * y + sn * z; rot[2] = t * x * z - sn * y;
        rot[4] = t * x * y - sn * z; rot[5] = t * y * y + cs; rot[6] = t * y * z + sn * x;
        rot[8] = t * x * z + sn * y; rot[9] = t * y * z - sn * x; rot[10] = t * z * z + cs;
      }
      this.push().translate(p0[0], p0[1], p0[2]).transform(rot);
      this.cylinder({ r, h: len, seg: seg || 8, color, top: true, bottom: true });
      return this.pop();
    }

    /** Sphere (or dome). opts: { r, seg, rings, color, hemi, sy, flat, colorAt(y, point) } */
    sphere(o) {
      const r = o.r, seg = o.seg || 14, rings = o.rings || 9, sy = o.sy || 1;
      const ringEnd = o.hemi ? Math.ceil(rings / 2) : rings;
      const pt = (i, j) => {
        const th = (j / rings) * Math.PI, ph = (i / seg) * Math.PI * 2;
        return [r * Math.sin(th) * Math.cos(ph), r * Math.cos(th) * sy, r * Math.sin(th) * Math.sin(ph)];
      };
      const nrm = p => V.norm([p[0], p[1] / (sy * sy), p[2]]);
      for (let j = 0; j < ringEnd; j++) {
        for (let i = 0; i < seg; i++) {
          const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
          const col = o.colorAt ? o.colorAt((a[1] + c[1]) / 2, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]) : o.color; // colorAt(y, middle point)
          if (o.flat) { this.quad(a, b, c, d, col); continue; }
          if (j > 0) this.triS(a, b, c, nrm(a), nrm(b), nrm(c), col);
          if (j < rings - 1) this.triS(a, c, d, nrm(a), nrm(c), nrm(d), col);
        }
      }
      if (o.hemi && o.base !== false) {
        for (let i = 0; i < seg; i++) this.tri([0, pt(0, ringEnd)[1], 0], pt(i + 1, ringEnd), pt(i, ringEnd), o.baseColor || o.color);
      }
      return this;
    }

    /** A tube along a path (ropes, curved rails). radius can be a number or fn(t 0..1). */
    tube(points, radius, color, seg) {
      seg = seg || 6;
      const n = points.length;
      if (n < 2) return this;
      const rings = [];
      let prevSide = null;
      for (let i = 0; i < n; i++) {
        const t = V.norm(V.sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]));
        let side = V.cross(t, [0, 1, 0]);
        if (V.len(side) < 1e-3) side = prevSide || V.cross(t, [1, 0, 0]);
        side = V.norm(side);
        prevSide = side;
        const up = V.norm(V.cross(side, t));
        const r = typeof radius === 'function' ? radius(i / (n - 1)) : radius;
        const ring = [];
        for (let k = 0; k < seg; k++) {
          const a = (k / seg) * Math.PI * 2;
          const off = V.add(V.mul(side, Math.cos(a)), V.mul(up, Math.sin(a)));
          ring.push({ p: V.add(points[i], V.mul(off, r)), n: off });
        }
        rings.push(ring);
      }
      for (let i = 0; i < n - 1; i++) {
        for (let k = 0; k < seg; k++) {
          const a = rings[i][k], b = rings[i][(k + 1) % seg], c = rings[i + 1][(k + 1) % seg], d = rings[i + 1][k];
          this.triS(a.p, b.p, c.p, a.n, b.n, c.n, color);
          this.triS(a.p, c.p, d.p, a.n, c.n, d.n, color);
        }
      }
      return this;
    }

    /**
     * Sweep a 2D profile along a path (used for slides). profile: [[across, up], ...].
     * colors: one color, or fn(segmentIndex) for stripes.
     */
    sweep(points, profile, color) {
      const n = points.length;
      const frames = [];
      for (let i = 0; i < n; i++) {
        const t = V.norm(V.sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]));
        const side = V.norm(V.cross([0, 1, 0], t));
        const up = V.norm(V.cross(t, side));
        frames.push(profile.map(([u, v]) => V.add(V.add(points[i], V.mul(side, u)), V.mul(up, v))));
      }
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < profile.length - 1; j++) {
          this.quad(frames[i][j], frames[i][j + 1], frames[i + 1][j + 1], frames[i + 1][j], typeof color === 'function' ? color(j) : color);
        }
      }
      return this;
    }

    /** Extrude a 2D shape ([[x, y], ...] in the XY plane) by depth along z (centered). */
    extrude(shape, depth, color, faces) {
      const f = faces || {};
      const z = depth / 2;
      const tris = triangulate(shape);
      tris.forEach(([a, b, c]) => {
        const A = shape[a], B = shape[b], C = shape[c];
        this.tri([A[0], A[1], z], [B[0], B[1], z], [C[0], C[1], z], f.front || color);
        this.tri([A[0], A[1], -z], [C[0], C[1], -z], [B[0], B[1], -z], f.back || color);
      });
      for (let i = 0; i < shape.length; i++) {
        const p = shape[i], q = shape[(i + 1) % shape.length];
        this.quad([p[0], p[1], z], [p[0], p[1], -z], [q[0], q[1], -z], [q[0], q[1], z], f.sides || color);
      }
      return this;
    }

    /** Flat ring or disc on the XZ plane at height y. */
    disc(r, color, opts) {
      const o = opts || {};
      const seg = o.seg || 24, inner = o.inner || 0, y = o.y || 0;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const p0 = [r * Math.cos(a0), y, r * Math.sin(a0)], p1 = [r * Math.cos(a1), y, r * Math.sin(a1)];
        if (inner > 0) {
          const q0 = [inner * Math.cos(a0), y, inner * Math.sin(a0)], q1 = [inner * Math.cos(a1), y, inner * Math.sin(a1)];
          this.quad(q0, q1, p1, p0, color);
        } else {
          this.tri([0, y, 0], p1, p0, color);
        }
      }
      return this;
    }

    /** Flat rectangle on the XZ plane (w along x, d along z), with UVs 0..1. */
    plane(w, d, color, y) {
      const x = w / 2, z = d / 2, h = y || 0;
      this.quad([-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z], color, [[0, 1], [1, 1], [1, 0], [0, 0]]);
      return this;
    }

    /** Fabric shade sail between 4 corners (world-ish points), sagging in the middle. */
    sail(c0, c1, c2, c3, color, sag, n) {
      n = n || 8;
      const P = (u, v) => {
        const a = V.lerp(c0, c1, u), b = V.lerp(c3, c2, u);
        const p = V.lerp(a, b, v);
        p[1] -= (sag || 0) * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2);
        return p;
      };
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          this.quad(P(i / n, j / n), P((i + 1) / n, j / n), P((i + 1) / n, (j + 1) / n), P(i / n, (j + 1) / n), color);
        }
      }
      return this;
    }
  }

  /* ------------------------------------------------------------------------
   * Renderer
   * ---------------------------------------------------------------------- */
  const VS = `
    attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute vec2 aUv;
    uniform mat4 uProj, uView, uModel; uniform mat3 uNorm;
    varying vec3 vNor; varying vec3 vCol; varying vec2 vUv; varying vec3 vWorld;
    void main() {
      vec4 w = uModel * vec4(aPos, 1.0);
      vWorld = w.xyz; vNor = uNorm * aNor; vCol = aCol; vUv = aUv;
      gl_Position = uProj * uView * w;
    }`;
  const FS = `
    precision mediump float;
    varying vec3 vNor; varying vec3 vCol; varying vec2 vUv; varying vec3 vWorld;
    uniform vec3 uSunDir, uSunCol, uSkyCol, uGroundCol, uFogCol, uEye, uTint, uEmissive;
    uniform vec2 uFog; uniform sampler2D uTex;
    uniform float uUseTex, uUnlit, uAlpha, uAlphaTest, uNoFog, uThrough;
    uniform vec4 uFlat;
    uniform vec4 uLamps[8]; // night lamps: xyz = where, w = how far the light reaches (0 = off)
    uniform vec3 uLampCol; // used by the 'is anything in front of her face?' check
    void main() {
      vec3 n = normalize(vNor);
      if (!gl_FrontFacing) n = -n;
      vec4 base = vec4(vCol * uTint, 1.0);
      if (uUseTex > 0.5) base *= texture2D(uTex, vUv);
      if (base.a < uAlphaTest) discard;
      vec3 col = base.rgb;
      if (uUnlit < 0.5) {
        // uThrough: thin fabric (shade sails) lets sunlight shine through to its shady side
        float d = max(dot(n, uSunDir), 0.0) + uThrough * max(dot(-n, uSunDir), 0.0);
        vec3 hemi = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5);
        col = base.rgb * (hemi + uSunCol * d);
        for (int i = 0; i < 8; i++) {
          vec4 L = uLamps[i];
          if (L.w > 0.0) {
            vec3 v = L.xyz - vWorld;
            float dist = length(v);
            float att = clamp(1.0 - dist / L.w, 0.0, 1.0);
            att = att * att * (1.6 - 0.6 * att); // soft pool of light, brightest under the lamp
            float lam = max(dot(n, v / max(dist, 0.001)), 0.0) * 0.75 + 0.25;
            col += base.rgb * uLampCol * att * lam;
          }
        }
      }
      col += uEmissive;
      if (uNoFog < 0.5) {
        float f = clamp((length(vWorld - uEye) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
        col = mix(col, uFogCol, f);
      }
      gl_FragColor = vec4(col, base.a * uAlpha);
      if (uFlat.a > 0.5) gl_FragColor = vec4(uFlat.rgb, 1.0);
    }`;

  class Renderer {
    constructor(canvas, pixelRatioMax) {
      this.canvas = canvas;
      this.pixelRatioMax = pixelRatioMax || 1.5;
      const gl = canvas.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false });
      if (!gl) throw new Error('WebGL is not available');
      this.gl = gl;
      this.aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      this.prog = p;
      gl.useProgram(p);
      this.a = {};
      ['aPos', 'aNor', 'aCol', 'aUv'].forEach(n => { this.a[n] = gl.getAttribLocation(p, n); });
      this.u = {};
      this.u.uLamps = gl.getUniformLocation(p, 'uLamps[0]');
      ['uLampCol', 'uProj', 'uView', 'uModel', 'uNorm', 'uSunDir', 'uSunCol', 'uSkyCol', 'uGroundCol', 'uFogCol', 'uEye', 'uTint', 'uEmissive',
        'uFog', 'uTex', 'uUseTex', 'uUnlit', 'uAlpha', 'uAlphaTest', 'uNoFog', 'uFlat', 'uThrough'].forEach(n => { this.u[n] = gl.getUniformLocation(p, n); });
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE); // both sides are drawn (thin panels, sails, slides)
      this.white = this.texture(null);
      this.identNormal = M.normal(M.ident());
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, this.pixelRatioMax);
      const w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      this.gl.viewport(0, 0, w, h);
    }

    /** Upload a Builder as a mesh. opts: { texture, unlit, alpha, alphaTest, transparent, noFog, tint, depthWrite, through (0-1: light shines through), additive (adds light) } */
    mesh(builder, opts) {
      const gl = this.gl;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.data), gl.STATIC_DRAW);
      return Object.assign({
        buf, count: builder.vertexCount, model: M.ident(), visible: true,
        tint: [1, 1, 1], emissive: [0, 0, 0], alpha: 1, alphaTest: 0, unlit: false, transparent: false, noFog: false, depthWrite: true, through: 0,
      }, opts || {});
    }

    /** Redraw a texture from its canvas (e.g. a country lighting up on the globe). */
    updateTexture(tex, canvas) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      const pot = (canvas.width & (canvas.width - 1)) === 0 && (canvas.height & (canvas.height - 1)) === 0;
      if (pot) gl.generateMipmap(gl.TEXTURE_2D);
    }

    /** Throw a mesh away (a child going home). */
    free(mesh) { if (mesh && mesh.buf) { this.gl.deleteBuffer(mesh.buf); mesh.buf = null; mesh.visible = false; } }

    /** Replace a mesh's shape (e.g. the sky when the time of day changes). */
    reshape(mesh, builder) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.data), gl.DYNAMIC_DRAW);
      mesh.count = builder.vertexCount;
    }

    /** Texture from a canvas (or a 1x1 white pixel). Power-of-two canvases get mipmaps. */
    texture(canvas, opts) {
      const gl = this.gl;
      const o = opts || {};
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (!canvas) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
        return t;
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      const pot = (canvas.width & (canvas.width - 1)) === 0 && (canvas.height & (canvas.height - 1)) === 0;
      const wrap = o.repeat && pot ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (pot) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    }

    /**
     * Is something drawn in front of `target` (a mesh) at one screen point?
     * Draws just that one pixel: the target's depth first, then everything
     * else in a flat colour, and reads the pixel back. Used to hide Meenu's
     * face photo when she walks behind the sign, a slide, a pillar...
     * px, py are CSS pixels from the top left. skip: meshes never counted.
     */
    blocked(meshes, cam, env, target, px, py, skip) {
      const gl = this.gl;
      const u = this.u;
      const W = this.canvas.width, H = this.canvas.height;
      const dpr = W / Math.max(1, this.canvas.clientWidth);
      const x = Math.round(px * dpr), y = Math.round(H - py * dpr);
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      if (!this.probe) { // a tiny 1x1 picture of its own, so reading it back is cheap
        const fb = gl.createFramebuffer(), col = gl.createRenderbuffer(), dep = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, col); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA4, 1, 1);
        gl.bindRenderbuffer(gl.RENDERBUFFER, dep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1, 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, col);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dep);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.probe = ok ? { fb, px: new Uint8Array(4) } : { failed: true };
      }
      if (this.probe.failed) return false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.probe.fb);
      gl.viewport(-x, -y, W, H); // the screen pixel (x, y) lands on the probe's only pixel
      gl.useProgram(this.prog);
      gl.uniformMatrix4fv(u.uProj, false, cam.proj);
      gl.uniformMatrix4fv(u.uView, false, cam.view);
      gl.uniform3fv(u.uEye, cam.eye);
      gl.uniform2fv(u.uFog, env.fog);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.colorMask(false, false, false, false);
      gl.uniform4f(u.uFlat, 0, 0, 0, 0);
      this._drawOne(target);
      gl.colorMask(true, true, true, true);
      gl.uniform4f(u.uFlat, 1, 0, 1, 1);
      gl.depthMask(false);
      meshes.forEach(m => { if (m.visible && m !== target && !skip.includes(m) && m.alpha >= 0.5) this._drawOne(m); });
      gl.depthMask(true);
      gl.uniform4f(u.uFlat, 0, 0, 0, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.probe.px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      const c = this.probe.px;
      return c[0] > 128 && c[2] > 128 && c[1] < 64;
    }

    /** Draw everything. env: { sunDir, sunCol, skyCol, groundCol, fogCol, fog: [start, end], clear } */
    draw(meshes, cam, env) {
      const gl = this.gl;
      const u = this.u;
      gl.uniform4f(u.uFlat, 0, 0, 0, 0);
      gl.clearColor(env.clear[0], env.clear[1], env.clear[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.prog);
      gl.uniformMatrix4fv(u.uProj, false, cam.proj);
      gl.uniformMatrix4fv(u.uView, false, cam.view);
      gl.uniform3fv(u.uSunDir, env.sunDir);
      gl.uniform3fv(u.uSunCol, env.sunCol);
      gl.uniform3fv(u.uSkyCol, env.skyCol);
      gl.uniform3fv(u.uGroundCol, env.groundCol);
      gl.uniform3fv(u.uFogCol, env.fogCol);
      gl.uniform2fv(u.uFog, env.fog);
      gl.uniform3fv(u.uEye, cam.eye);
      gl.uniform1i(u.uTex, 0);
      gl.uniform4fv(u.uLamps, env.lamps || this._noLamps || (this._noLamps = new Float32Array(32)));
      gl.uniform3fv(u.uLampCol, env.lampCol || [0, 0, 0]);
      const opaque = meshes.filter(m => m.visible && !m.transparent);
      const clear = meshes.filter(m => m.visible && m.transparent);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      opaque.forEach(m => this._drawOne(m));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      clear.forEach(m => {
        gl.depthMask(!!m.depthWrite && m.alpha >= 1);
        if (m.additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // light adds up (night light pools)
        this._drawOne(m);
        if (m.additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      });
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    _drawOne(m) {
      const gl = this.gl;
      const u = this.u;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
      const stride = 44;
      gl.enableVertexAttribArray(this.a.aPos); gl.vertexAttribPointer(this.a.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(this.a.aNor); gl.vertexAttribPointer(this.a.aNor, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(this.a.aCol); gl.vertexAttribPointer(this.a.aCol, 3, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(this.a.aUv); gl.vertexAttribPointer(this.a.aUv, 2, gl.FLOAT, false, stride, 36);
      gl.uniformMatrix4fv(u.uModel, false, m.model);
      gl.uniformMatrix3fv(u.uNorm, false, m.normalMat || (m.model._n || (m.model._n = M.normal(m.model))));
      gl.uniform3fv(u.uTint, m.tint);
      gl.uniform3fv(u.uEmissive, m.emissive);
      gl.uniform1f(u.uAlpha, m.alpha);
      gl.uniform1f(u.uAlphaTest, m.alphaTest);
      gl.uniform1f(u.uUnlit, m.unlit ? 1 : 0);
      gl.uniform1f(u.uNoFog, m.noFog ? 1 : 0);
      gl.uniform1f(u.uThrough, m.through || 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, m.texture || this.white);
      gl.uniform1f(u.uUseTex, m.texture ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
    }
  }

  /** Set a mesh's model matrix (and refresh its normal matrix). */
  function setModel(mesh, mat) {
    mesh.model = mat;
    mesh.normalMat = M.normal(mat);
  }

  /* ------------------------------------------------------------------------
   * Camera
   * ---------------------------------------------------------------------- */
  class Camera {
    constructor() {
      this.eye = [0, 10, 10];
      this.target = [0, 0, 0];
      this.fov = 50;
      this.near = 0.1;
      this.far = 600;
      this.width = 1;
      this.height = 1;
      this.update(1, 1); // usable before the first frame
    }
    update(width, height) {
      this.width = width;
      this.height = height;
      this.proj = M.perspective((this.fov * Math.PI) / 180, width / Math.max(1, height), this.near, this.far);
      this.view = M.lookAt(this.eye, this.target, [0, 1, 0]);
      this.viewProj = M.mul(this.proj, this.view);
      this.invViewProj = M.invert(this.viewProj);
    }
    /** World point -> CSS pixels. { x, y, inFront, depth } */
    project(p) {
      const m = this.viewProj;
      const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
      const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
      const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      return { x: (x / w * 0.5 + 0.5) * this.width, y: (1 - (y / w * 0.5 + 0.5)) * this.height, inFront: w > 0.01, depth: w };
    }
    /** CSS pixel -> ray { o, d } in the world. */
    ray(px, py) {
      const nx = (px / this.width) * 2 - 1, ny = 1 - (py / this.height) * 2;
      const un = (x, y, z) => {
        const m = this.invViewProj;
        const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13];
        const Z = m[2] * x + m[6] * y + m[10] * z + m[14], W = m[3] * x + m[7] * y + m[11] * z + m[15];
        return [X / W, Y / W, Z / W];
      };
      const a = un(nx, ny, -1), b = un(nx, ny, 1);
      return { o: a, d: V.norm(V.sub(b, a)) };
    }
  }

  JP.V = V;
  JP.M = M;
  JP.rgb = rgb;
  JP.shade = shade;
  JP.triangulate = triangulate;
  JP.Builder = Builder;
  JP.Renderer = Renderer;
  JP.Camera = Camera;
  JP.setModel = setModel;
})(window.JP);
