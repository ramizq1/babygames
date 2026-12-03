/* ==========================================================================
   Jungle Park: BUILDERS for every kind of thing in the park.
   JP.MODELS[type](obj, ctx) adds geometry, colliders, activities and ground
   paint for one layout object. Shapes are made in "local" space (front faces
   +z) and placed with the object's x, z, rot from js/layout.js.

   ctx gives each builder:
     b                    the shared geometry builder (world space)
     solidCircle(x, z, r) / solidBox([x, z], w, d, rotRad)   things she bumps into
     bump(x, z, r, h, shape)       hills she can walk over ('dome' or 'cone')
     activity(def)                 something she can do (see js/activities.js)
     dynamic(builder, update)      a moving part (swing, spring rider...)
     textured(key, makeCanvas)     a builder for parts that use a canvas texture
     paint(layer, fn)              draw on the ground picture
     shadowPoly / shadowBox / shadowLine / shadowBlob   painted shadows
     column(x, z, h)               a white column (shared by sail corners)
     setTrack(t), trampoline(t), trigger(t)
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { V, M } = JP;
  const rad = d => ((d || 0) * Math.PI) / 180;

  // Colors taken from the park photos
  const C = {
    wood: '#b9824e', woodDark: '#8a5a32',
    greenLight: '#9bd162', greenMid: '#6fb33f', greenDark: '#3e7d36', slideGreen: '#1f6b4a',
    rope: '#2f322c', ropeBrown: '#7a4e2d',
    yellow: '#f2c230', red: '#e0262f', postRed: '#d62828',
    steel: '#c3cbd3', steelDark: '#8d97a1', grayRoof: '#6f7880', deck: '#6e7b74',
    white: '#f3f0e8', cream: '#ead6a6', creamDark: '#d6bb84',
    croc: '#3f8c3e', crocDark: '#2f6f30', black: '#222222',
    benchWood: '#e8913a', pergolaWood: '#5b3a24', slat: '#9a6b45',
  };

  /** Local -> world placement for a layout object. */
  function place(o) { return M.mul(M.translate(o.x || 0, o.y || 0, o.z || 0), M.rotY(rad(o.rot))); }
  const at = (T, p) => M.point(T, p);

  /** Small seeded random numbers, so a layout always looks the same. */
  function seeded(seed) {
    let s = (seed || 1) * 1103515245 + 12345;
    return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  }

  /* ------------------------------------------------------------------------
   * Shape helpers
   * ---------------------------------------------------------------------- */
  /** A panel shape with a wavy top (XY plane, bottom at y = 0). */
  function wavyPanel(w, h, amp, waves) {
    const pts = [[-w / 2, 0], [w / 2, 0]];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const u = 1 - i / n;
      pts.push([-w / 2 + w * u, h + amp * Math.sin(u * Math.PI * waves)]);
    }
    return pts;
  }
  /** A slide's centerline from a (top) to b (bottom): flat lip, smooth drop, flat run-out, optional waves. */
  function slideCurve(a, b, wave, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const y = b[1] + (a[1] - b[1]) * (0.5 + 0.5 * Math.cos(Math.PI * t)) + (wave || 0) * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t);
      pts.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]);
    }
    return pts;
  }
  /** U-shaped slide cross-section: [across, up]. */
  function slideProfile(w, h) {
    const x = w / 2;
    return [[-x - 0.04, h], [-x, h * 0.3], [-x + 0.07, 0], [x - 0.07, 0], [x, h * 0.3], [x + 0.04, h]];
  }
  function leafShape(w, h) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([-w / 2 + w * t, h * 0.08 * Math.sin(Math.PI * t)]); }
    for (let i = 0; i <= 14; i++) { const t = 1 - i / 14; pts.push([-w / 2 + w * t, h * Math.pow(Math.sin(Math.PI * t * 0.95), 0.8) * (0.4 + 0.6 * t)]); }
    return pts;
  }
  function starShape(r, inner) {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * (inner || 0.45) : r; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    return pts;
  }
  function circleShape(r, n) {
    const pts = [];
    for (let i = 0; i < (n || 20); i++) { const a = (i / (n || 20)) * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return pts;
  }
  /** Arched window / doorway shape (XY, bottom at 0). */
  function archShape(w, h) {
    const pts = [[-w / 2, 0], [w / 2, 0], [w / 2, h - w / 2]];
    for (let i = 1; i < 10; i++) { const a = (i / 10) * Math.PI; pts.push([(w / 2) * Math.cos(a), h - w / 2 + (w / 2) * Math.sin(a)]); }
    pts.push([-w / 2, h - w / 2]);
    return pts;
  }

  /* ------------------------------------------------------------------------
   * Ground paint helpers (canvas). P(x, z) -> [px, py]; S = pixels per meter.
   * ---------------------------------------------------------------------- */
  function roundRect(g, P, S, x0, z0, w, d, r) {
    const [px, py] = P(x0, z0);
    const W = w * S, H = d * S, R = Math.min(r * S, W / 2, H / 2);
    g.moveTo(px + R, py);
    g.arcTo(px + W, py, px + W, py + H, R);
    g.arcTo(px + W, py + H, px, py + H, R);
    g.arcTo(px, py + H, px, py, R);
    g.arcTo(px, py, px + W, py, R);
    g.closePath();
  }
  function smoothLine(g, P, points) {
    const pts = points.map(([x, z]) => P(x, z));
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const l = pts[pts.length - 1];
    g.lineTo(l[0], l[1]);
  }

  /** Points around the track's center line (for running laps). */
  function trackLoop(t, n) {
    const pts = [];
    const hw = t.hw - t.r, hd = t.hd - t.r;
    const corners = [[t.cx + hw, t.cz + hd, 0], [t.cx - hw, t.cz + hd, 90], [t.cx - hw, t.cz - hd, 180], [t.cx + hw, t.cz - hd, 270]];
    corners.forEach(([x, z, a0]) => {
      for (let i = 0; i <= 8; i++) {
        const a = rad(a0 + (i / 8) * 90);
        pts.push([x + Math.cos(a) * t.r, 0, z + Math.sin(a) * t.r]);
      }
    });
    // resample evenly
    const out = [];
    let total = 0;
    const segs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      segs.push([a, b, l]);
      total += l;
    }
    for (let k = 0; k < n; k++) {
      let d = (k / n) * total;
      for (const [a, b, l] of segs) {
        if (d <= l) { const f = l ? d / l : 0; out.push([a[0] + (b[0] - a[0]) * f, 0, a[2] + (b[2] - a[2]) * f]); break; }
        d -= l;
      }
    }
    return out;
  }

  const MODELS = {};

  /* ======================================================================
   * Ground paint: track, paths, rubber floor, floor art
   * ==================================================================== */
  MODELS.track = (o, ctx) => {
    const t = { cx: o.x, cz: o.z, hw: o.halfW, hd: o.halfD, r: o.corner, w: o.width };
    t.loop = trackLoop(t, 160);
    ctx.setTrack(t);
    ctx.paint(1, (g, P, S) => {
      const rr = inset => roundRect(g, P, S, t.cx - t.hw - inset, t.cz - t.hd - inset, (t.hw + inset) * 2, (t.hd + inset) * 2, Math.max(0.1, t.r + inset));
      g.beginPath(); rr(t.w / 2); rr(-t.w / 2);
      g.fillStyle = o.color; g.fill('evenodd');
      g.strokeStyle = o.lines; g.lineWidth = 0.09 * S;
      [-t.w / 2 + 0.05, 0, t.w / 2 - 0.05].forEach(ins => { g.beginPath(); rr(ins); g.stroke(); });
      // start line
      const [a, b] = [P(t.cx - 8, t.cz + t.hd - t.w / 2), P(t.cx - 8, t.cz + t.hd + t.w / 2)];
      g.lineWidth = 0.25 * S; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    });
    const startPt = [t.cx - 8, 0, t.cz + t.hd];
    ctx.activity({
      id: 'track', kind: 'run', name: 'running track', icon: 'run',
      approach: [startPt[0], startPt[2]], loop: t.loop,
      marker: [startPt[0], 2.0, startPt[2]], click: { c: [startPt[0], 0.5, startPt[2]], r: 1.2 },
    });
  };

  MODELS.path = (o, ctx) => ctx.paint(2, (g, P, S) => {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath(); smoothLine(g, P, o.points);
    g.strokeStyle = '#a7a196'; g.lineWidth = (o.width + 0.3) * S; g.stroke();
    g.strokeStyle = o.color || '#d2ccc1'; g.lineWidth = o.width * S; g.stroke();
    g.setLineDash([0.04 * S, 0.46 * S]); // paver joints
    g.strokeStyle = 'rgba(110, 100, 90, 0.35)'; g.lineWidth = o.width * S * 0.96; g.stroke();
    g.setLineDash([]);
  });

  MODELS.floorBlob = (o, ctx) => ctx.paint(3, (g, P, S) => {
    const rnd = seeded(o.seed);
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    g.beginPath();
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const k = 1 + (o.wobble || 0) * (Math.sin(3 * a + ph[0]) + 0.6 * Math.sin(5 * a + ph[1]) + 0.4 * Math.sin(7 * a + ph[2]));
      const [px, py] = P(o.x + Math.cos(a) * o.rx * k, o.z + Math.sin(a) * o.rz * k);
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
    g.fillStyle = o.color; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 0.08 * S; g.stroke();
  });

  MODELS.floorBand = (o, ctx) => ctx.paint(3, (g, P, S) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); smoothLine(g, P, o.points);
    g.strokeStyle = o.color; g.lineWidth = o.width * S; g.stroke();
  });

  MODELS.floorArt = (o, ctx) => ctx.paint(4, (g, P, S) => {
    const [px, py] = P(o.x, o.z);
    const k = (o.size * S) / 4;
    g.save();
    g.translate(px, py);
    g.rotate(rad(o.rot));
    g.scale(k, k);
    g.fillStyle = o.color; g.strokeStyle = o.color; g.lineCap = 'round';
    if (o.art === 'lizard') {
      g.beginPath(); g.ellipse(0, 0, 1.1, 0.35, 0, 0, Math.PI * 2); g.fill();          // body
      g.beginPath(); g.ellipse(1.25, 0, 0.42, 0.28, 0, 0, Math.PI * 2); g.fill();      // head
      g.lineWidth = 0.28; g.beginPath(); g.moveTo(-1, 0); g.quadraticCurveTo(-1.9, 0.1, -2.1, 0.7); g.quadraticCurveTo(-2.2, 1.2, -1.7, 1.2); g.stroke(); // tail
      g.lineWidth = 0.18;
      [[0.6, 1], [0.6, -1], [-0.6, 1], [-0.6, -1]].forEach(([x, s]) => { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 0.35, s * 0.75); g.lineTo(x + 0.6, s * 0.7); g.stroke(); });
    } else {
      // waves: a band with curly crests
      g.beginPath(); g.moveTo(-2, 0.5);
      for (let i = 0; i < 4; i++) {
        const x = -2 + i;
        g.quadraticCurveTo(x + 0.3, -0.6, x + 0.75, -0.3);
        g.quadraticCurveTo(x + 0.5, -0.1, x + 1, 0.1);
      }
      g.lineTo(2, 0.5); g.closePath(); g.fill();
    }
    g.restore();
  });

  /* ======================================================================
   * Entrance arch with the Jungle Park sign
   * ==================================================================== */
  function signCanvas() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    // wooden planks
    const planks = ['#9c5b33', '#a8643a', '#93532d', '#a15e36'];
    for (let i = 0; i < 4; i++) {
      g.fillStyle = planks[i]; g.fillRect(0, 70 + i * 100, 1024, 100);
      g.fillStyle = 'rgba(60,30,15,0.5)'; g.fillRect(0, 70 + i * 100, 1024, 6);
      for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(70,35,15,0.12)'; g.fillRect(Math.random() * 1024, 80 + i * 100 + Math.random() * 85, 60 + Math.random() * 160, 3); }
    }
    g.fillStyle = 'rgba(0,0,0,0)';
    g.clearRect(0, 0, 1024, 70); g.clearRect(0, 470, 1024, 42);
    // palm leaves on top
    g.fillStyle = '#2f8f3a';
    [[430, 70], [600, 70]].forEach(([x, y]) => {
      for (let k = -3; k <= 3; k++) { g.save(); g.translate(x, y); g.rotate(k * 0.35); g.beginPath(); g.ellipse(0, -40, 14, 48, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
    });
    // red monkey (top right)
    g.fillStyle = '#c0392b';
    g.beginPath(); g.ellipse(880, 60, 46, 40, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(840, 30, 26, 0, Math.PI * 2); g.fill();
    g.lineWidth = 16; g.strokeStyle = '#c0392b'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(920, 80); g.quadraticCurveTo(980, 130, 940, 170); g.stroke();
    // green chameleon (left)
    g.fillStyle = '#8bc34a'; g.strokeStyle = '#2e7d32'; g.lineWidth = 6;
    g.beginPath(); g.ellipse(130, 230, 70, 40, -0.2, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(70, 210, 30, 0, Math.PI * 2); g.fill(); g.stroke();
    g.lineWidth = 22; g.strokeStyle = '#8bc34a';
    g.beginPath(); g.moveTo(190, 250); g.quadraticCurveTo(230, 330, 160, 350); g.quadraticCurveTo(120, 350, 135, 320); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(62, 202, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(60, 202, 4, 0, Math.PI * 2); g.fill();
    // Arabic name and "Jungle Park"
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = 'bold 74px "Segoe UI", Tahoma, Arial, sans-serif';
    g.lineWidth = 12; g.strokeStyle = '#1b4d22'; g.strokeText('حديقة الأدغال', 560, 170);
    g.fillStyle = '#5cc265'; g.fillText('حديقة الأدغال', 560, 170);
    g.font = 'bold 120px "Arial Rounded MT Bold", "Comic Sans MS", "Segoe UI", sans-serif';
    g.lineWidth = 16; g.strokeText('Jungle Park', 560, 330);
    g.fillText('Jungle Park', 560, 330);
    return c;
  }

  MODELS.arch = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const signY = 4.35, signW = 4.9, signH = 1.45;
    b.push().transform(T);
    b.rod([-3.4, 0, 0.0], [-2.25, signY + 0.85, -0.12], 0.11, C.white, 10);
    b.rod([3.4, 0, 0.0], [2.25, signY + 0.85, -0.12], 0.11, C.white, 10);
    b.block(0, signY - signH / 2, -0.14, signW, signH, 0.12, '#8c5230');
    // 3D palm tufts and a monkey on top
    for (let k = -3; k <= 3; k++) {
      [-0.6, 0.65].forEach(x => b.push().translate(x, signY + signH / 2 - 0.05, -0.1).rotateZ(k * 0.32).translate(0, 0.32, 0).scale(0.12, 0.42, 0.04).sphere({ r: 1, seg: 6, rings: 4, color: '#2f8f3a', flat: true }).pop());
    }
    b.pop();
    const tb = ctx.textured('sign', signCanvas);
    tb.push().transform(T).translate(0, signY - signH / 2 - 0.15, -0.075);
    const x = signW / 2, y0 = 0, y1 = signH + 0.3;
    tb.quad([-x, y0, 0], [x, y0, 0], [x, y1, 0], [-x, y1, 0], '#ffffff', [[0, 1], [1, 1], [1, 0], [0, 0]]);
    tb.pop();
    tb.push().transform(T).translate(0, signY - signH / 2 - 0.15, -0.205);
    tb.quad([x, y0, 0], [-x, y0, 0], [-x, y1, 0], [x, y1, 0], '#ffffff', [[0, 1], [1, 1], [1, 0], [0, 0]]);
    tb.pop();
    [[-3.4, 0], [3.4, 0]].forEach(p => { const w = at(T, [p[0], 0, p[1]]); ctx.solidCircle(w[0], w[2], 0.25); ctx.shadowLine(w[0], w[2], 5, 0.22); });
    const inside = at(T, [0, 0, -2]);
    ctx.trigger({ x: inside[0], z: inside[2], r: 3.2, id: 'welcome' });
    // two little spotlights that light up the sign at night
    [-1.7, 1.7].forEach(x => {
      const p = at(T, [x, 0, 1.1]);
      b.push().translate(p[0], 0, p[2]).cylinder({ r: 0.14, r2: 0.1, h: 0.22, seg: 8, color: '#3a3d42' }).pop();
      (ctx.glow || b).push().translate(p[0], 0.22, p[2]).cylinder({ r: 0.1, h: 0.03, seg: 8, color: '#fff6dc' }).pop();
      if (ctx.lamp) { const q = at(T, [x * 0.6, signY - 1.2, 1.4]); ctx.lamp(q[0], q[1], q[2], 4.2); }
    });
  };

  /* ======================================================================
   * Fence with lamp pillars (bars are a see-through canvas texture)
   * ==================================================================== */
  function fenceCanvas() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = '#f7f7f4';
    for (let x = 6; x < 256; x += 32) g.fillRect(x, 24, 10, 232);
    g.fillRect(0, 22, 256, 12); g.fillRect(0, 230, 256, 12); g.fillRect(0, 196, 256, 6);
    for (let x = 11; x < 256; x += 32) { g.beginPath(); g.moveTo(x - 9, 24); g.lineTo(x, 2); g.lineTo(x + 9, 24); g.fill(); }
    return c;
  }
  MODELS.fence = (o, ctx) => {
    const b = ctx.b;
    const tb = ctx.textured('fence', fenceCanvas, { alphaTest: 0.5, repeat: true });
    const h = o.height || 1.35;
    const sides = [
      { name: 'south', a: [o.minX, o.maxZ], b: [o.maxX, o.maxZ] },
      { name: 'north', a: [o.minX, o.minZ], b: [o.maxX, o.minZ] },
      { name: 'west', a: [o.minX, o.minZ], b: [o.minX, o.maxZ] },
      { name: 'east', a: [o.maxX, o.minZ], b: [o.maxX, o.maxZ] },
    ];
    sides.forEach(s => {
      const horizontal = s.a[1] === s.b[1];
      const from = horizontal ? s.a[0] : s.a[1];
      const to = horizontal ? s.b[0] : s.b[1];
      // split into runs around gaps
      let runs = [[from, to]];
      (o.gaps || []).filter(gp => gp.side === s.name).forEach(gp => {
        runs = runs.flatMap(([r0, r1]) => (gp.to <= r0 || gp.from >= r1) ? [[r0, r1]] : [[r0, gp.from], [gp.to, r1]].filter(([p, q]) => q - p > 0.2));
      });
      const P = u => horizontal ? [u, s.a[1]] : [s.a[0], u];
      runs.forEach(([r0, r1]) => {
        const len = r1 - r0;
        const n = Math.max(1, Math.round(len / (o.pillarEvery || 4)));
        for (let i = 0; i <= n; i++) {
          const [x, z] = P(r0 + (len * i) / n);
          b.block(x, 0, z, 0.34, h + 0.25, 0.34, C.white);
          b.block(x, h + 0.25, z, 0.42, 0.08, 0.42, '#e2ddd2');
          (ctx.glow || b).push().translate(x, h + 0.33, z).sphere({ r: 0.13, seg: 10, rings: 8, color: '#fff7dc' }).pop();
          if (ctx.lamp) ctx.lamp(x, h + 0.45, z, 5.5, { live: false });
        }
        const [x0, z0] = P(r0), [x1, z1] = P(r1);
        tb.quad([x0, 0.05, z0], [x1, 0.05, z1], [x1, h, z1], [x0, h, z0], '#ffffff', [[0, 1], [len, 1], [len, 0], [0, 0]]);
        ctx.solidBox([(x0 + x1) / 2, (z0 + z1) / 2], horizontal ? len : 0.3, horizontal ? 0.3 : len, 0);
      });
    });
  };

  /* ======================================================================
   * Shade sails, columns, light poles
   * ==================================================================== */
  MODELS.sail = (o, ctx) => {
    const c = o.corners;
    (ctx.fabric || ctx.b).sail(c[0], c[1], c[2], c[3], o.color, o.sag === undefined ? 0.35 : o.sag, 10);
    const hem = JP.shade(o.color, -0.25);
    for (let i = 0; i < 4; i++) (ctx.tent || ctx.b).rod(c[i], c[(i + 1) % 4], 0.03, hem, 4); // the hems go with the sails (ctx.tent)
    c.forEach(p => ctx.column(p[0], p[2], p[1] + 0.3));
    ctx.shadowPoly(c, 0.85);
    if (ctx.roof) ctx.roof(c); // the camera stays underneath
  };

  MODELS.lightPole = (o, ctx) => {
    const b = ctx.b;
    const h = o.h || 6.2;
    b.block(o.x, 0, o.z, 0.44, 0.5, 0.44, '#e9e6df');
    b.block(o.x, 0.5, o.z, 0.2, h - 0.5, 0.2, '#2a2c30', { front: '#3c4350' });
    const glow = ctx.glow || b; // parts that light up at night
    glow.block(o.x, h * 0.62, o.z, 0.23, 0.14, 0.23, '#fff6dc');
    b.push().translate(o.x, h, o.z).cylinder({ r: 0.18, r2: 0.12, h: 0.28, seg: 8, color: '#2a2c30' }).pop();
    glow.push().translate(o.x, h - 0.05, o.z).cylinder({ r: 0.2, r2: 0.18, h: 0.06, seg: 10, color: '#fff6dc' }).pop();
    if (ctx.lamp) ctx.lamp(o.x, h - 0.3, o.z, o.reach || 16);
    ctx.solidCircle(o.x, o.z, 0.32);
    ctx.shadowLine(o.x, o.z, h, 0.2);
  };

  /* ======================================================================
   * Green playset: two tall towers and a lookout deck joined by three rope
   * bridges (one wobbly), a climbing net, a long wavy slide, a bell, a
   * telescope and a fireman's pole. Meenu walks around up top.
   * ==================================================================== */
  MODELS.greenPlayset = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const deckY = o.deckY || 1.75;          // how high the decks are
    const postH = deckY + 1.4;
    const A = { x0: -3.0, x1: -0.8, z0: -1.0, z1: 1.0 };   // left tower: the rope net climbs up to it
    const B = { x0: 0.6, x1: 2.6, z0: -1.0, z1: 1.0 };     // right tower: the slide goes down from it
    const Cd = { x0: -2.4, x1: 2.2, z0: -4.0, z1: -2.4 };  // lookout deck at the back: bell, telescope, fireman's pole
    const bw = 0.42;                        // half width of the rope bridges
    const xAC = -1.9, xBC = 1.6;            // where the back bridges run
    const netX = [-2.6, -1.4], slideX = 1.6, slideW = 0.7;
    const z1 = A.z1;
    const wall = (x, z, w, h, col, rot, amp) => {
      if (w < 0.15) return;
      b.push().translate(x, deckY, z);
      if (rot) b.rotateY(rot);
      b.extrude(wavyPanel(w, h, amp === undefined ? 0.08 : amp, 1.5), 0.05, col).pop();
    };
    /** a wall along x from xa to xb at z, leaving gaps [g0, g1] */
    const wallX = (xa, xb, z, h, col, gaps, amp) => {
      let runs = [[xa, xb]];
      (gaps || []).forEach(([g0, g1]) => { runs = runs.flatMap(([r0, r1]) => (g1 <= r0 || g0 >= r1) ? [[r0, r1]] : [[r0, g0], [g1, r1]]); });
      runs.forEach(([r0, r1]) => wall((r0 + r1) / 2, z, r1 - r0, h, col, 0, amp));
    };
    const wallZ = (za, zb, x, h, col, gaps, amp) => {
      let runs = [[za, zb]];
      (gaps || []).forEach(([g0, g1]) => { runs = runs.flatMap(([r0, r1]) => (g1 <= r0 || g0 >= r1) ? [[r0, r1]] : [[r0, g0], [g1, r1]]); });
      runs.forEach(([r0, r1]) => wall(x, (r0 + r1) / 2, r1 - r0, h, col, Math.PI / 2, amp));
    };
    const deck = (t, col) => {
      [[t.x0, t.z0], [t.x1, t.z0], [t.x0, t.z1], [t.x1, t.z1]].concat(t.x1 - t.x0 > 3 ? [[(t.x0 + t.x1) / 2, t.z0], [(t.x0 + t.x1) / 2, t.z1]] : []).forEach(([x, z]) =>
        b.push().translate(x, 0, z).cylinder({ r: 0.085, h: postH, seg: 8, color: C.wood, topColor: C.woodDark }).pop());
      b.block((t.x0 + t.x1) / 2, deckY - 0.1, (t.z0 + t.z1) / 2, t.x1 - t.x0, 0.1, t.z1 - t.z0, col || C.deck);
      b.block((t.x0 + t.x1) / 2, deckY - 0.16, (t.z0 + t.z1) / 2, t.x1 - t.x0 - 0.1, 0.06, t.z1 - t.z0 - 0.1, C.woodDark);
    };
    /** a rope bridge from p (x,z) to q, planks across; wobbly ones sag more */
    const bridge = (p, q, sag) => {
      const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, sx = -uz, sz = ux;
      for (let u = 0.08; u < L - 0.05; u += 0.17) {
        const x = p[0] + ux * u, z = p[1] + uz * u, dip = Math.sin((u / L) * Math.PI) * sag;
        b.push().translate(x, deckY - 0.08 - dip, z).rotateY(Math.atan2(ux, uz)).block(0, 0, 0, bw * 2, 0.05, 0.12, C.wood).pop();
      }
      [-1, 1].forEach(s => {
        const rail = [];
        for (let i = 0; i <= 10; i++) { const u = i / 10; rail.push([p[0] + dx * u + sx * s * bw, deckY + 0.78 - Math.sin(u * Math.PI) * (0.08 + sag), p[1] + dz * u + sz * s * bw]); }
        b.tube(rail, 0.025, C.rope, 6);
        for (let i = 1; i < 10; i++) { const u = i / 10; b.rod(rail[i], [rail[i][0], deckY - 0.06 - Math.sin(u * Math.PI) * sag, rail[i][2]], 0.012, C.rope, 4); }
      });
    };
    b.push().transform(T);
    deck(A); deck(B); deck(Cd, '#c9a36b');
    // walls (gaps for the net, the slide and the bridges)
    wallX(A.x0, A.x1, A.z0, 0.95, C.greenLight, [[xAC - bw, xAC + bw]]);
    wallX(B.x0, B.x1, B.z0, 1.0, C.greenMid, [[xBC - bw, xBC + bw]]);
    wallZ(A.z0, A.z1, A.x0, 0.9, C.greenMid);
    wallZ(B.z0, B.z1, B.x1, 1.0, C.greenLight);
    wallZ(A.z0, A.z1, A.x1, 0.8, C.greenMid, [[-bw, bw]], 0.04);
    wallZ(B.z0, B.z1, B.x0, 0.8, C.greenMid, [[-bw, bw]], 0.04);
    wallX(A.x0, A.x1, z1, 0.8, C.greenLight, [netX], 0.03);
    wallX(B.x0, B.x1, z1, 0.85, C.greenMid, [[slideX - slideW / 2, slideX + slideW / 2]], 0.03);
    wallX(Cd.x0, Cd.x1, Cd.z0, 1.05, C.greenLight);
    wallX(Cd.x0, Cd.x1, Cd.z1, 0.85, C.greenMid, [[xAC - bw, xAC + bw], [xBC - bw, xBC + bw]], 0.04);
    wallZ(Cd.z0, Cd.z1, Cd.x1, 0.95, C.greenMid);
    wallZ(Cd.z0, Cd.z1, Cd.x0, 0.95, C.greenMid, [[-3.45, -2.95]]); // opening for the fireman's pole
    // slots in the back walls
    for (let x = Cd.x0 + 0.3; x < Cd.x1 - 0.2; x += 0.27) [Cd.z0 + 0.03, Cd.z0 - 0.03].forEach(z => b.block(x, deckY + 0.24, z, 0.08, 0.5, 0.02, C.greenDark));
    // bubble window, round window, steering wheel
    b.push().translate(B.x1 + 0.03, deckY + 0.55, -0.2).rotateZ(-Math.PI / 2).sphere({ r: 0.24, hemi: true, seg: 12, rings: 8, color: '#d5dde2' }).pop();
    b.push().translate(A.x0 - 0.03, deckY + 0.5, 0.1).rotateZ(Math.PI / 2).disc(0.22, '#b9e08d', { seg: 14 }).pop();
    const wheel = [];
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; wheel.push([-2.5 + Math.cos(a) * 0.2, deckY + 0.8 + Math.sin(a) * 0.2, A.z0 + 0.1]); }
    b.tube(wheel, 0.025, '#ffca3a', 6);
    b.rod([-2.5, deckY + 0.8, A.z0 + 0.05], [-2.5, deckY + 0.8, A.z0 + 0.12], 0.05, '#ff595e', 8);
    // the bell, hanging from a little arch on the lookout deck
    const bellX = -0.1, bellZ = Cd.z0 + 0.35;
    b.rod([bellX - 0.45, deckY, bellZ], [bellX - 0.45, deckY + 1.6, bellZ], 0.04, '#ffca3a', 6);
    b.rod([bellX + 0.45, deckY, bellZ], [bellX + 0.45, deckY + 1.6, bellZ], 0.04, '#ffca3a', 6);
    b.rod([bellX - 0.5, deckY + 1.6, bellZ], [bellX + 0.5, deckY + 1.6, bellZ], 0.045, '#ffca3a', 6);
    b.rod([bellX, deckY + 1.6, bellZ], [bellX, deckY + 1.42, bellZ], 0.012, '#555', 4);
    b.push().translate(bellX, deckY + 1.1, bellZ).cylinder({ r: 0.2, r2: 0.09, h: 0.32, seg: 14, color: '#f2b705' }).pop();
    b.push().translate(bellX, deckY + 1.06, bellZ).sphere({ r: 0.05, seg: 8, rings: 6, color: '#8a6d00' }).pop();
    // a telescope looking out over the park
    const telX = 1.4, telZ = Cd.z0 + 0.3;
    b.rod([telX, deckY, telZ], [telX, deckY + 0.9, telZ], 0.035, '#5a6270', 6);
    b.push().translate(telX, deckY + 0.95, telZ).rotateX(-0.35).rotateZ(Math.PI / 2).translate(0, -0.3, 0).cylinder({ r: 0.07, r2: 0.05, h: 0.6, seg: 10, color: '#1982c4', top: true, bottom: true }).pop();
    // fireman's pole on the west end of the lookout deck
    const poleX = Cd.x0 - 0.45, poleZ = -3.2;
    b.rod([poleX, 0, poleZ], [poleX, postH + 0.2, poleZ], 0.045, '#c0c6cf', 8);
    b.rod([poleX, postH + 0.2, poleZ], [Cd.x0, postH + 0.2, poleZ], 0.04, '#c0c6cf', 6);
    // (no roofs: the gable over the slide tower, the leafy canopy over the net tower and the striped
    //  awning over the lookout were taken off in v3.0: they hid the view in Meenu's view up on the decks)
    // three rope bridges: A-B (straight), A-lookout (wobbly), B-lookout
    bridge([A.x1, 0], [B.x0, 0], 0);
    bridge([xAC, A.z0], [xAC, Cd.z1], 0.1);
    bridge([xBC, B.z0], [xBC, Cd.z1], 0.03);
    // climbing net up the front of the left tower
    const net = (u, v) => [netX[0] + (netX[1] - netX[0]) * u, deckY * (1 - v), z1 + 1.6 * v + 0.08 * Math.sin(v * Math.PI)];
    for (let i = 0; i <= 5; i++) { const pts = []; for (let k = 0; k <= 8; k++) pts.push(net(i / 5, k / 8)); b.tube(pts, 0.018, C.rope, 5); }
    for (let k = 0; k <= 8; k++) { const pts = []; for (let i = 0; i <= 8; i++) pts.push(net(i / 8, k / 8)); b.tube(pts, 0.016, C.rope, 5); }
    for (let i = 0; i <= 5; i++) for (let k = 1; k <= 7; k++) b.push().translate(...net(i / 5, k / 8)).sphere({ r: 0.03, seg: 6, rings: 4, color: '#3e8a3a' }).pop();
    // the long wavy slide
    const slideLen = o.slideLength || 4.4;
    const slidePts = slideCurve([slideX, deckY + 0.02, z1], [slideX, 0.2, z1 + slideLen], 0.1, 30);
    b.sweep(slidePts, slideProfile(slideW, 0.22), C.slideGreen);
    b.push().translate(slideX, 0, z1 + slideLen - 0.05).cylinder({ r: 0.05, h: 0.2, seg: 6, color: C.slideGreen }).pop();
    b.push().translate(slideX, 0, z1 + slideLen * 0.45).cylinder({ r: 0.05, h: slidePts[Math.round(30 * 0.45)][1], seg: 6, color: C.woodDark }).pop();
    // leaf-shaped panel at the side
    b.push().translate(B.x1 + 0.45, 0, 0.35).rotateY(Math.PI / 2).extrude(leafShape(1.7, 2.1), 0.05, C.greenMid).pop();
    b.pop();

    const W = p => at(T, p);
    const r = rad(o.rot);
    // posts are solid, but she can walk under the decks
    [A, B, Cd].forEach(t => [[t.x0, t.z0], [t.x1, t.z0], [t.x0, t.z1], [t.x1, t.z1]].concat(t.x1 - t.x0 > 3 ? [[(t.x0 + t.x1) / 2, t.z0], [(t.x0 + t.x1) / 2, t.z1]] : []).forEach(([x, z]) => { const p = W([x, 0, z]); ctx.solidCircle(p[0], p[2], 0.14); }));
    { const p = W([poleX, 0, poleZ]); ctx.solidCircle(p[0], p[2], 0.1); }
    const sm = W([slideX, 0, z1 + slideLen / 2]);
    ctx.solidBox([sm[0], sm[2]], slideW + 0.15, slideLen, r);
    const nm = W([(netX[0] + netX[1]) / 2, 0, z1 + 0.7]);
    ctx.solidBox([nm[0], nm[2]], netX[1] - netX[0] + 0.1, 1.4, r);
    const lp = W([B.x1 + 0.45, 0, 0.35]);
    ctx.solidBox([lp[0], lp[2]], 0.2, 1.8, r);
    ctx.shadowBox(W([(A.x0 + B.x1) / 2, 0, (Cd.z0 + z1) / 2]), B.x1 - A.x0, z1 - Cd.z0, r, postH);
    ctx.shadowPoly(slidePts.filter((_, i) => i % 5 === 0).map(W).concat(slidePts.filter((_, i) => i % 5 === 0).reverse().map(p => W([p[0] + 0.35, p[1], p[2]]))), 0.5);

    const climb = [];
    const netMid = (netX[0] + netX[1]) / 2;
    for (let k = 8; k >= 0; k--) climb.push(W(net(0.5, k / 8)));
    // where she can walk up top (boxes shrunk a little so she doesn't poke through the walls)
    const m = 0.24;
    const rect = (x0, x1, za, zb, mx, mz) => { const c = W([(x0 + x1) / 2, 0, (za + zb) / 2]); return { cx: c[0], cz: c[2], hw: (x1 - x0) / 2 - (mx === undefined ? m : mx), hd: (zb - za) / 2 - (mz === undefined ? m : mz), rot: r }; };
    const wob = q => Object.assign(q, { wobble: true });
    ctx.activity({
      id: 'greenSlide', kind: 'slide', name: 'green slide', icon: 'slide', color: C.slideGreen, climbPose: 'climb',
      approach: (p => [p[0], p[2]])(W([netMid, 0, z1 + 2.0])),
      climb: [W([netMid, 0, z1 + 1.9])].concat(climb, [W([netMid, deckY, z1 - 0.15]), W([netMid + 0.3, deckY, z1 - 0.85])]),
      // the other children walk this way across; Meenu walks around herself
      deck: [W([-1.2, deckY, 0]), W([0.9, deckY, 0]), W([slideX, deckY, z1 - 0.4])],
      deckArea: {
        y: deckY,
        rects: [
          rect(A.x0, A.x1, A.z0, A.z1), rect(A.x1 - 0.5, B.x0 + 0.5, -bw, bw, m, 0.17), rect(B.x0, B.x1, B.z0, B.z1),
          rect(Cd.x0, Cd.x1, Cd.z0, Cd.z1),
          wob(rect(xAC - bw, xAC + bw, Cd.z1 - 0.5, A.z0 + 0.5, 0.17, m)), rect(xBC - bw, xBC + bw, Cd.z1 - 0.5, B.z0 + 0.5, 0.17, m),
          rect(Cd.x0 - 0.3, Cd.x0 + 0.6, -3.45, -2.95, 0.05, 0.05), // the doorway to the pole
        ],
        // doorways: walking toward one of these and bumping a wall steers her onto it
        links: [W([A.x1 - 0.35, deckY, 0]), W([B.x0 + 0.35, deckY, 0]), W([slideX, deckY, z1 - 0.4]),
          W([xAC, deckY, A.z0 + 0.3]), W([xAC, deckY, Cd.z1 - 0.3]), W([xBC, deckY, B.z0 + 0.3]), W([xBC, deckY, Cd.z1 - 0.3])],
      },
      // fun spots up top: what the pop-up offers when she stands there
      spots: [
        { kind: 'slide', at: W([slideX, deckY, z1 - 0.35]), r: 0.7, key: 'action', text: 'Press SPACE to slide down!', speak: 'Press the space bar to slide down!' },
        { kind: 'down', at: W([netMid, deckY, z1 - 0.28]), r: 0.55, key: 'down', text: 'Press DOWN to climb down', speak: '' },
        { kind: 'bell', at: W([bellX, deckY, bellZ + 0.45]), r: 0.6, key: 'action', text: 'Press SPACE to ring the bell!', speak: 'Ring the bell! Press the space bar!' },
        { kind: 'look', at: W([telX, deckY, telZ + 0.45]), r: 0.55, key: 'action', text: 'Press SPACE to look in the telescope!', speak: 'A telescope! Press the space bar to look!' },
        { kind: 'pole', at: W([Cd.x0 + 0.05, deckY, poleZ]), r: 0.55, key: 'down', text: 'Press DOWN to slide down the pole!', speak: 'A fireman pole! Press the down arrow to slide down!', bottom: W([poleX, 0, poleZ + 0.3]), top: W([poleX, deckY, poleZ]) },
      ],
      slideTop: W([slideX, deckY, z1 - 0.35]),
      netTop: W([netMid, deckY, z1 - 0.28]),
      slide: slidePts.map(p => W([p[0], p[1] + 0.03, p[2]])),
      exit: W([slideX, 0, z1 + slideLen + 0.7]),
      marker: W([-0.1, postH + 1.2, 0]),
      click: { c: W([-0.1, 1.5, -1]), r: 3.2 },
    });
  };

  /* ======================================================================
   * Gray tower: peaked roof, stairs, wide steel slide, abacus balls
   * ==================================================================== */
  MODELS.grayTower = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const deckY = o.deckY || 1.93, h = 0.65;
    const steps = o.steps || 9, rise = deckY / (steps + 0.1), run = 0.26;
    const sx0 = -h - steps * run;          // where the stairs start
    const lift = deckY - 1.1;              // the roof sits higher with the deck
    b.push().transform(T);
    [[-h, -h], [h, -h], [-h, h], [h, h]].forEach(([x, z]) => b.push().translate(x, 0, z).cylinder({ r: 0.07, h: 2.5 + lift, seg: 8, color: C.wood, topColor: C.woodDark }).pop());
    b.block(0, deckY - 0.07, 0, h * 2, 0.07, h * 2, C.deck);
    // peaked roof (ridge front to back)
    const ry = 2.45 + lift, rt = 3.1 + lift, e = 0.85;
    b.quad([-e, ry, -e], [-e, ry, e], [0, rt, e], [0, rt, -e], C.grayRoof);
    b.quad([e, ry, e], [e, ry, -e], [0, rt, -e], [0, rt, e], JP.shade(C.grayRoof, -0.08));
    b.tri([-e, ry, e], [e, ry, e], [0, rt, e], '#5c656c');
    b.tri([e, ry, -e], [-e, ry, -e], [0, rt, -e], '#5c656c');
    b.rod([-e, ry, e + 0.02], [0, rt + 0.02, e + 0.02], 0.04, '#4f575d', 5);
    b.rod([e, ry, e + 0.02], [0, rt + 0.02, e + 0.02], 0.04, '#4f575d', 5);
    // green panels
    b.block(0, deckY, -h, h * 2, 0.7, 0.05, '#7cc242');
    b.block(h, deckY, 0, 0.05, 0.7, h * 2, '#8fcf5a');
    b.block(h + 0.03, deckY + 0.25, 0, 0.02, 0.25, 0.4, '#3e7d36');
    b.rod([-h, deckY + 0.75, h], [h, deckY + 0.75, h], 0.03, C.steelDark, 6);
    // stairs on the left
    for (let i = 0; i < steps; i++) b.block(sx0 + run * i + run / 2, rise * (i + 1) - 0.04, 0, run, 0.04, 0.6, '#9aa3ab');
    [-0.32, 0.32].forEach(z => {
      b.rod([sx0 - 0.1, 0, z], [-h, deckY, z], 0.035, '#7d868f', 6);
      b.rod([sx0, 0.8, z + Math.sign(z) * 0.03], [-h, deckY + 0.7, z + Math.sign(z) * 0.03], 0.025, C.steelDark, 6);
      b.rod([sx0, 0, z + Math.sign(z) * 0.03], [sx0, 0.8, z + Math.sign(z) * 0.03], 0.025, C.steelDark, 6);
      b.rod([sx0 + (-h - sx0) * 0.5, 0, z], [sx0 + (-h - sx0) * 0.5, deckY * 0.5, z], 0.03, '#7d868f', 6);
    });
    // steel slide (longer, because it's higher)
    const slideLen = o.slideLength || 4.6;
    const slidePts = slideCurve([0, deckY + 0.02, h], [0, 0.2, h + slideLen], 0.03, 28);
    b.push().translate(0, 0, h + slideLen * 0.45).cylinder({ r: 0.05, h: slidePts[Math.round(28 * 0.45)][1], seg: 6, color: C.steelDark }).pop();
    b.sweep(slidePts, slideProfile(0.72, 0.22), j => (j === 2 ? C.steel : C.steelDark));
    // abacus pole
    b.rod([1.05, 0, 0.35], [1.05, 1.65, 0.35], 0.03, '#9aa3ab', 6);
    [0.9, 1.15, 1.4].forEach(y => b.push().translate(1.05, y, 0.35).sphere({ r: 0.12, seg: 10, rings: 8, color: '#1d1d1f' }).pop());
    b.pop();

    const W = p => at(T, p);
    ctx.solidBox([W([0, 0, 0])[0], W([0, 0, 0])[2]], h * 2 + 0.3, h * 2 + 0.3, rad(o.rot));
    const st = W([(sx0 - h) / 2, 0, 0]);
    ctx.solidBox([st[0], st[2]], -h - sx0 + 0.2, 0.8, rad(o.rot));
    const sm = W([0, 0, h + slideLen / 2]);
    ctx.solidBox([sm[0], sm[2]], 0.85, slideLen, rad(o.rot));
    ctx.solidCircle(W([1.05, 0, 0.35])[0], W([1.05, 0, 0.35])[2], 0.2);
    ctx.shadowBox(W([0, 0, 0]), 1.7, 1.7, rad(o.rot), 3.0 + lift);

    const climb = [W([sx0 - 0.3, 0, 0])];
    for (let i = 0; i < steps; i++) climb.push(W([sx0 + run * i + run / 2, rise * (i + 1), 0]));
    climb.push(W([-0.45, deckY, 0]));
    ctx.activity({
      id: 'graySlide', kind: 'slide', name: 'gray slide', icon: 'slide', color: '#8d97a1', climbPose: 'stairs', countSteps: Math.min(10, steps),
      approach: (p => [p[0], p[2]])(W([sx0 - 0.55, 0, 0.1])),
      climb,
      deck: [W([0, deckY, 0.05]), W([0, deckY, h - 0.12])],
      slide: slidePts.map(p => W([p[0], p[1] + 0.03, p[2]])),
      exit: W([0, 0, h + slideLen + 0.5]),
      marker: W([0, 3.7 + lift, 0]),
      click: { c: W([0, 1.3 + lift / 2, 0.8]), r: 2.1 },
    });
  };

  /* ======================================================================
   * Red slide on a yellow frame with rope ramps
   * ==================================================================== */
  MODELS.redRopeSet = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const py = o.height || 1.75, h = 0.45;
    const lens = { '-1': o.ropeLength || 5.5, '1': o.otherRopeLength || 2.6 }; // the left ramp is the long climb
    b.push().transform(T);
    [[-h, -h], [h, -h], [-h, h], [h, h]].forEach(([x, z]) => b.rod([x, 0, z], [x, py, z], 0.045, C.yellow, 8));
    [[[-h, py, -h], [h, py, -h]], [[h, py, -h], [h, py, h]], [[-h, py, h], [-h, py, -h]]].forEach(([p, q]) => b.rod(p, q, 0.045, C.yellow, 8));
    b.block(0, py - 0.05, 0, h * 2, 0.05, h * 2, '#e3b321');
    const ramp = (dir, t, z) => {
      const x = dir * (h + lens[dir] * t);
      const y = py * Math.pow(1 - t, 1.15) + 0.06 * Math.max(0, t - 0.9) * 10 * 0.4;
      return [x, y, z];
    };
    [-1, 1].forEach(dir => {
      [-h, h].forEach(z => { const pts = []; for (let i = 0; i <= 12; i++) pts.push(ramp(dir, i / 12, z)); b.tube(pts, 0.045, C.yellow, 8); });
      const n = Math.round(lens[dir] * 5);
      [-0.25, 0, 0.25].forEach(z => { const pts = []; for (let i = 0; i <= 24; i++) pts.push(ramp(dir, i / 24, z)); b.tube(pts, 0.016, C.ropeBrown, 5); });
      for (let i = 1; i < n; i++) { const t = i / n; b.rod(ramp(dir, t, -h), ramp(dir, t, h), 0.015, C.ropeBrown, 5); }
      // yellow legs holding the long ramp up
      [0.3, 0.6].forEach(t => [-h, h].forEach(z => { const p = ramp(dir, t, z); if (p[1] > 0.3) b.rod([p[0], 0, z], p, 0.035, C.yellow, 6); }));
    });
    const arc = [];
    for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; arc.push([0.38 * Math.cos(a), py + 0.95 * Math.sin(a), h]); }
    b.tube(arc, 0.045, C.yellow, 8);
    const slideLen = o.slideLength || 3.6;
    const slidePts = slideCurve([0, py + 0.02, h], [0, 0.2, h + slideLen], 0.09, 26);
    b.push().translate(0, 0, h + slideLen * 0.45).cylinder({ r: 0.045, h: slidePts[Math.round(26 * 0.45)][1], seg: 6, color: C.yellow }).pop();
    b.sweep(slidePts, slideProfile(0.6, 0.22), C.red);
    b.pop();

    const W = p => at(T, p);
    ctx.solidBox([W([0, 0, 0])[0], W([0, 0, 0])[2]], 1.1, 1.1, rad(o.rot));
    [-1, 1].forEach(dir => { const c = W([dir * (h + lens[dir] / 2), 0, 0]); ctx.solidBox([c[0], c[2]], lens[dir], 1.05, rad(o.rot)); });
    const sm = W([0, 0, h + slideLen / 2]);
    ctx.solidBox([sm[0], sm[2]], 0.75, slideLen, rad(o.rot));
    ctx.shadowBox(W([(lens['1'] - lens['-1']) / 2, 0, 0]), lens['1'] + lens['-1'] + 2 * h, 1.0, rad(o.rot), py * 0.6);

    const climb = [];
    const cn = Math.round(lens['-1'] * 4);
    for (let i = cn; i >= 0; i--) climb.push(W(ramp(-1, i / cn, 0)));
    ctx.activity({
      id: 'redSlide', kind: 'slide', name: 'red slide', icon: 'slide', color: C.red, climbPose: 'crawl',
      approach: (p => [p[0], p[2]])(W([-(h + lens['-1'] + 0.5), 0, 0])),
      climb,
      deck: [W([0, py, 0.05]), W([0, py, h - 0.1])],
      slide: slidePts.map(p => W([p[0], p[1] + 0.03, p[2]])),
      exit: W([0, 0, h + slideLen + 0.5]),
      marker: W([0, py + 1.8, 0]),
      click: { c: W([0, py * 0.8, 0.7]), r: 2.0 },
    });
  };

  /* ======================================================================
   * Nest swing: red posts, black ropes, round woven nest (moves)
   * ==================================================================== */
  MODELS.nestSwing = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const pivotY = 2.4;
    b.push().transform(T);
    [-1, 1].forEach(s => {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([s * (1.55 - 0.32 * t * t), 2.45 * t, 0]); }
      b.tube(pts, 0.075, C.postRed, 10);
      b.push().translate(s * 1.23, 2.45, 0).sphere({ r: 0.08, seg: 8, rings: 6, color: C.postRed }).pop();
    });
    b.pop();
    // the moving part: ropes + nest, built around the pivot line (x axis at pivotY)
    const sb = new JP.Builder();
    [-1, 1].forEach(s => {
      [-0.2, 0.2].forEach(z => sb.rod([s * 1.2, pivotY, 0], [s * 0.4, 0.58, z], 0.014, '#2b2b2b', 5));
    });
    const ring = [];
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; ring.push([Math.cos(a) * 0.5, 0.55, Math.sin(a) * 0.5]); }
    sb.tube(ring, 0.06, '#1f1f1f', 8);
    sb.push().translate(0, 0.42, 0).cylinder({ r: 0.2, r2: 0.5, h: 0.12, seg: 16, color: '#2b2b2b', top: false, bottom: true }).pop();
    [0.25, 0.38].forEach(r => { const pts = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; pts.push([Math.cos(a) * r, 0.47 + r * 0.12, Math.sin(a) * r]); } sb.tube(pts, 0.012, '#555', 4); });
    const swing = { angle: 0, busy: false, T, pivotY, mesh: null };
    swing.model = () => M.mul(T, M.mul(M.translate(0, pivotY, 0), M.mul(M.rotX(swing.angle), M.translate(0, -pivotY, 0))));
    swing.mesh = ctx.dynamic(sb, (dt, t, mesh) => {
      if (!swing.busy) swing.angle += (Math.sin(t * 0.9) * 0.04 - swing.angle) * Math.min(1, dt * 2);
      JP.setModel(mesh, swing.model());
    });

    const W = p => at(T, p);
    [-1.5, 1.5].forEach(x => { const p = W([x, 0, 0]); ctx.solidCircle(p[0], p[2], 0.15); ctx.shadowLine(p[0], p[2], 2.4, 0.15); });
    const c = W([0, 0, 0]);
    ctx.solidCircle(c[0], c[2], 0.5);
    ctx.shadowBlob(c[0], c[2], 0.55, 0.4, 0.35);
    ctx.activity({
      id: 'swing', kind: 'swing', name: 'nest swing', icon: 'swing', swing,
      approach: (p => [p[0], p[2]])(W([0, 0, 1.35])),
      seat: [0, 0.5, 0], heading: rad(o.rot),
      exit: W([0, 0, 1.2]),
      marker: W([0, 3.2, 0]),
      click: { c: W([0, 1.2, 0]), r: 1.4 },
    });
  };

  /* ======================================================================
   * Spring rider (rocks when she sits on it)
   * ==================================================================== */
  MODELS.springRider = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const col = o.color || C.greenLight;
    b.push().transform(T);
    b.push().translate(0, 0, 0).cylinder({ r: 0.28, h: 0.05, seg: 14, color: '#2f5d3a' }).pop();
    const coil = [];
    for (let k = 0; k <= 70; k++) { const a = (k / 70) * Math.PI * 2 * 5; coil.push([0.09 * Math.cos(a), 0.05 + 0.37 * (k / 70), 0.09 * Math.sin(a)]); }
    b.tube(coil, 0.016, '#c9d1d9', 5);
    b.pop();
    const pivot = 0.42;
    const rb = new JP.Builder();
    const side = [[-0.3, 0], [0.3, 0], [0.32, 0.22], [0.2, 0.5], [0.02, 0.6], [-0.18, 0.52], [-0.3, 0.28]];
    [-0.13, 0.13].forEach(x => rb.push().translate(x, pivot, 0).rotateY(-Math.PI / 2).extrude(side, 0.04, col).pop());
    rb.block(0, pivot + 0.2, -0.02, 0.26, 0.04, 0.32, JP.shade(col, -0.2));
    rb.rod([-0.13, pivot + 0.42, 0.16], [0.13, pivot + 0.42, 0.16], 0.025, '#d9d9d9', 6);
    rb.rod([-0.2, pivot + 0.08, 0.12], [0.2, pivot + 0.08, 0.12], 0.02, '#d9d9d9', 6);
    const rider = { tilt: 0, roll: 0, busy: false };
    rider.model = () => M.mul(T, M.mul(M.translate(0, pivot, 0), M.mul(M.rotX(rider.tilt), M.mul(M.rotZ(rider.roll), M.translate(0, -pivot, 0)))));
    ctx.dynamic(rb, (dt, t, mesh) => {
      if (!rider.busy) { rider.tilt *= Math.max(0, 1 - dt * 3); rider.roll *= Math.max(0, 1 - dt * 3); }
      JP.setModel(mesh, rider.model());
    });
    const W = p => at(T, p);
    const c = W([0, 0, 0]);
    ctx.solidCircle(c[0], c[2], 0.3);
    ctx.shadowBlob(c[0], c[2], 0.35, 0.3, 0.3);
    ctx.activity({
      id: 'rider_' + Math.round(o.x) + '_' + Math.round(o.z), kind: 'rider', name: 'spring rider', icon: 'rider', rider,
      approach: (p => [p[0], p[2]])(W([0, 0, 0.75])),
      seat: [0, pivot + 0.22, -0.02], heading: rad(o.rot),
      exit: W([0, 0, 0.7]),
      marker: W([0, 1.7, 0]),
      click: { c: W([0, 0.6, 0]), r: 0.7 },
    });
  };

  /* ======================================================================
   * Ground trampolines (bouncy circles) and striped hills
   * ==================================================================== */
  MODELS.trampoline = (o, ctx) => {
    const t = { x: o.x, z: o.z, rx: o.rx, rz: o.rz, rot: rad(o.rot) };
    ctx.trampoline(t);
    ctx.paint(5, (g, P, S) => {
      const [px, py] = P(o.x, o.z);
      g.save(); g.translate(px, py); g.rotate(rad(o.rot));
      g.beginPath(); g.ellipse(0, 0, (o.rx + 0.06) * S, (o.rz + 0.06) * S, 0, 0, Math.PI * 2); g.fillStyle = '#6f7a76'; g.fill();
      g.beginPath(); g.ellipse(0, 0, o.rx * S, o.rz * S, 0, 0, Math.PI * 2); g.fillStyle = '#2c2f33'; g.fill();
      g.clip();
      g.fillStyle = '#16181a';
      const step = 0.08 * S;
      for (let x = -o.rx * S; x < o.rx * S; x += step) for (let y = -o.rz * S; y < o.rz * S; y += step) g.fillRect(x, y, step * 0.4, step * 0.4);
      g.restore();
    });
    // every bouncy circle is its own thing to play on (its own bubble, its own turn)
    if (o.marker !== false) {
      ctx.activity({
        id: `trampoline_${Math.round(o.x)}_${Math.round(o.z)}`, kind: 'bounce', name: 'bouncy circles', icon: 'bounce', tramp: t,
        approach: [o.x, o.z], marker: [o.x, 1.9, o.z], click: { c: [o.x, 0.2, o.z], r: Math.max(o.rx, o.rz) + 0.15 },
      });
    }
  };

  /* ======================================================================
   * Merry-go-round: a low round platform with coloured wedges, 4 seats
   * facing a centre post with a steering wheel. Spins when pushed.
   * ==================================================================== */
  MODELS.merryGoRound = (o, ctx) => {
    const T = place(o);
    const R = o.r || 1.15;
    const cols = o.colors || ['#ff595e', '#ffca3a', '#8ac926', '#1982c4'];
    const b = new JP.Builder();
    const top = 0.2;
    b.push().translate(0, 0.02, 0).cylinder({ r: R, h: top - 0.02, seg: 32, color: '#d9dde3' }).pop();
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const steps = 4;
      for (let k = 0; k < steps; k++) {
        const u0 = a0 + ((a1 - a0) * k) / steps, u1 = a0 + ((a1 - a0) * (k + 1)) / steps;
        b.tri([0, top + 0.005, 0], [Math.sin(u0) * (R - 0.04), top + 0.005, Math.cos(u0) * (R - 0.04)], [Math.sin(u1) * (R - 0.04), top + 0.005, Math.cos(u1) * (R - 0.04)], cols[i % cols.length]);
      }
    }
    b.push().translate(0, top, 0).cylinder({ r: 0.08, r2: 0.06, h: 0.72, seg: 12, color: '#ffca3a' }).pop();
    b.push().translate(0, top + 0.72, 0).sphere({ r: 0.1, seg: 12, rings: 8, color: '#ff595e' }).pop();
    const ring = [];
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; ring.push([Math.sin(a) * 0.24, top + 0.62, Math.cos(a) * 0.24]); }
    b.tube(ring, 0.025, '#1982c4', 6);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; b.rod([0, top + 0.62, 0], [Math.sin(a) * 0.24, top + 0.62, Math.cos(a) * 0.24], 0.015, '#1982c4', 5); }
    const seats = [], seatHeadings = [], exits = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const sx = Math.sin(a), sz = Math.cos(a);
      const r0 = 0.7;
      const col = cols[(i + 2) % cols.length];
      b.push().translate(sx * r0, top, sz * r0).rotateY(a);
      b.block(0, 0, 0, 0.36, 0.17, 0.3, '#f4f4f4');
      b.block(0, 0.17, 0, 0.38, 0.05, 0.32, col);
      b.block(0, 0.17, 0.15, 0.38, 0.3, 0.05, col); // back rest on the outside, so she faces the middle
      b.pop();
      // a handle bar in front of each seat
      const hx = sx * 0.4, hz = sz * 0.4, px = Math.cos(a) * 0.16, pz = -Math.sin(a) * 0.16;
      b.rod([hx - px, top, hz - pz], [hx - px, top + 0.42, hz - pz], 0.018, '#c0c6cf', 5);
      b.rod([hx + px, top, hz + pz], [hx + px, top + 0.42, hz + pz], 0.018, '#c0c6cf', 5);
      b.rod([hx - px, top + 0.42, hz - pz], [hx + px, top + 0.42, hz + pz], 0.018, '#c0c6cf', 5);
      seats.push([sx * r0, top + 0.22, sz * r0]);
      seatHeadings.push(rad(o.rot || 0) + a + Math.PI);
      exits.push([sx * (R + 0.55), 0, sz * (R + 0.55)]);
    }
    const mg = { angle: 0, speed: 0 };
    mg.model = () => M.mul(T, M.rotY(mg.angle));
    const I = (JP.CONFIG && JP.CONFIG.interact) || { merryDamping: 0.22 };
    ctx.dynamic(b, (dt, t, mesh) => {
      mg.angle += mg.speed * dt;
      mg.speed *= Math.exp(-I.merryDamping * dt);
      if (mg.speed < 0.03) mg.speed = 0;
      JP.setModel(mesh, mg.model());
    });
    ctx.paint(5, (g, P, S) => {
      const [px, py] = P(o.x, o.z);
      g.beginPath(); g.arc(px, py, (R + 0.25) * S, 0, Math.PI * 2); g.fillStyle = '#8d96a3'; g.fill();
    });
    ctx.shadowBlob(o.x, o.z, R * 1.05, R * 1.05, 0.6);
    ctx.solidCircle(o.x, o.z, R + 0.05);
    const W = p => at(T, p);
    ctx.activity({
      id: 'merry', kind: 'merry', name: 'merry-go-round', icon: 'merry', merry: mg, capacity: 4,
      seats, seatHeadings, exits,
      approach: (p => [p[0], p[2]])(W([0, 0, R + 0.5])),
      marker: [o.x, 2.0, o.z],
      click: { c: [o.x, 0.4, o.z], r: R + 0.2 },
    });
  };

  /* ======================================================================
   * Inflatable pool: stacked blue-and-white rings, water to splash in,
   * a little rope net to climb in; UP pops her back out next to the pool.
   * ==================================================================== */
  MODELS.pool = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const R = o.r || 1.7;
    const waterY = o.waterY || 0.32;
    const ringCols = o.colors || ['#29b6f6', '#ffffff', '#29b6f6'];
    const top = 0.15 + 0.27 * (ringCols.length - 1) + 0.14;
    b.push().transform(T);
    b.push().translate(0, 0.02, 0).cylinder({ r: R, h: 0.04, seg: 32, color: '#0288d1' }).pop(); // floor
    ringCols.forEach((col, k) => {
      const ring = [];
      for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; ring.push([Math.sin(a) * R, 0.15 + k * 0.27, Math.cos(a) * R]); }
      b.tube(ring, 0.15, col, 10);
    });
    // a little rope net up the west side to climb in
    const net = (u, v) => [-R - 1.0 * (1 - v) - 0.15, top * v, -0.35 + 0.7 * u];
    for (let i = 0; i <= 4; i++) { const pts = []; for (let k = 0; k <= 6; k++) pts.push(net(i / 4, k / 6)); b.tube(pts, 0.016, C.rope, 5); }
    for (let k = 0; k <= 6; k++) { const pts = []; for (let i = 0; i <= 6; i++) pts.push(net(i / 6, k / 6)); b.tube(pts, 0.014, C.rope, 5); }
    [-0.4, 0.4].forEach(z => b.rod([-R - 1.2, 0, z], [-R - 0.1, top, z], 0.03, '#ffca3a', 6));
    b.pop();
    // the water (see-through, gently moving)
    const wb = new JP.Builder();
    wb.disc(R - 0.08, '#4fc3f7', { seg: 32, y: 0 });
    const water = ctx.dynamic(wb, (dt, t, mesh) => JP.setModel(mesh, M.mul(T, M.translate(0, waterY + Math.sin(t * 2.2) * 0.01, 0))), { transparent: true, alpha: 0.72, depthWrite: false });
    // a splash of droplets that shoots up when someone splashes
    const sb = new JP.Builder();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      sb.push().translate(Math.cos(a) * 0.18, (i % 3) * 0.08, Math.sin(a) * 0.18).sphere({ r: 0.045, seg: 6, rings: 4, color: '#b3e5fc' }).pop();
    }
    sb.push().translate(0, 0.12, 0).sphere({ r: 0.06, seg: 6, rings: 4, color: '#e1f5fe' }).pop();
    const splash = { t: 9, at: [0, 0, 0] };
    ctx.dynamic(sb, (dt, t, mesh) => {
      splash.t += dt;
      const u = splash.t / 0.7;
      mesh.visible = u < 1;
      if (!mesh.visible) return;
      const sc = 0.6 + u * 2.2;
      JP.setModel(mesh, M.mul(M.translate(splash.at[0], splash.at[1] + 0.25 + u * 1.1 - u * u * 1.2, splash.at[2]), M.scale(sc, 1 + u, sc)));
      mesh.alpha = 1 - u;
    }, { transparent: true, alpha: 1, depthWrite: false, unlit: true });
    const W = p => at(T, p);
    const c = W([0, 0, 0]);
    ctx.solidCircle(c[0], c[2], R + 0.15);
    const nb = W([-R - 0.6, 0, 0]);
    ctx.solidBox([nb[0], nb[2]], 1.2, 0.9, rad(o.rot));
    ctx.shadowBlob(c[0], c[2], R * 1.1, R * 1.1, 0.5);
    const climb = [];
    for (let k = 0; k <= 6; k++) climb.push(W(net(0.5, k / 6)));
    ctx.activity({
      id: 'pool', kind: 'pool', name: 'splash pool', icon: 'pool', capacity: 3,
      water, splash, waterY,
      approach: (p => [p[0], p[2]])(W([-R - 1.55, 0, 0])),
      climb: climb.concat([W([-R + 0.05, top + 0.05, 0])]),
      // where the children stand in the water (feet on the pool floor)
      slots: [W([-0.55, 0.05, 0.1]), W([0.35, 0.05, -0.65]), W([0.3, 0.05, 0.7])],
      // where she pops out when she's done (one spot for each place in the water)
      exits: [W([R + 0.7, 0, 0.5]), W([0.5, 0, -R - 0.7]), W([0.5, 0, R + 0.7])],
      marker: W([0, 2.3, 0]),
      click: { c: W([0, 0.5, 0]), r: R + 0.3 },
    });
  };

  /* ======================================================================
   * The corner shop: a little kiosk with a striped awning, a shopkeeper,
   * and stacks of candies and cans on the counter.
   * ==================================================================== */
  MODELS.shop = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const w = o.w || 3.2, d = o.d || 2.0, h = o.h || 2.5;
    const items = (JP.CONFIG.shop && JP.CONFIG.shop.items) || [];
    const counterY = 0.8, counterZ = d / 2 - 0.25;
    b.push().transform(T);
    b.block(0, 0, -d / 2 + 0.05, w, h, 0.1, '#fff1d6');                       // back wall
    [-1, 1].forEach(s => b.block(s * (w / 2 - 0.05), 0, 0, 0.1, h, d, '#ffe0b2')); // side walls
    b.block(0, 0, counterZ, w - 0.1, counterY, 0.5, '#ff70a6');               // counter
    for (let x = -w / 2 + 0.25; x < w / 2 - 0.1; x += 0.36) b.block(x, 0.1, counterZ + 0.255, 0.16, counterY - 0.2, 0.01, '#ffffff'); // candy stripes
    b.block(0, counterY, counterZ, w - 0.05, 0.06, 0.56, '#ffffff');           // counter top
    b.block(0, h, 0, w + 0.2, 0.15, d + 0.2, '#ff70a6');                       // roof
    // striped awning sloping out over the counter
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 - 0.1 + ((w + 0.2) * i) / n, x1 = -w / 2 - 0.1 + ((w + 0.2) * (i + 1)) / n;
      b.quad([x0, h, d / 2 + 0.1], [x1, h, d / 2 + 0.1], [x1, h - 0.45, d / 2 + 0.9], [x0, h - 0.45, d / 2 + 0.9], i % 2 ? '#ffffff' : '#ef476f');
      b.push().translate((x0 + x1) / 2, h - 0.45, d / 2 + 0.9).sphere({ r: (x1 - x0) / 2, hemi: true, seg: 8, rings: 3, color: i % 2 ? '#ffffff' : '#ef476f' }).pop();
    }
    [-1, 1].forEach(s => b.rod([s * (w / 2 + 0.05), 0, d / 2 + 0.85], [s * (w / 2 + 0.05), h - 0.45, d / 2 + 0.85], 0.04, '#ffffff', 6));
    // shelves on the back wall with jars and boxes
    [1.15, 1.65].forEach((y, k) => {
      b.block(0, y, -d / 2 + 0.3, w - 0.4, 0.05, 0.4, '#c8935a');
      for (let x = -w / 2 + 0.45; x < w / 2 - 0.3; x += 0.32) {
        const col = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c'][Math.floor((x + 5) * 3 + k) % 6];
        if (k === 0) b.push().translate(x, y + 0.05, -d / 2 + 0.3).cylinder({ r: 0.1, h: 0.26, seg: 10, color: '#e3f2fd', topColor: col }).pop();
        else b.block(x, y + 0.05, -d / 2 + 0.3, 0.2, 0.28, 0.2, col);
      }
    });
    // the things to buy, in stacks on the counter (left to right)
    const spots = [];
    const span = w - 0.6;
    items.forEach((it, i) => {
      const x = -span / 2 + (span * (i + 0.5)) / items.length;
      const y0 = counterY + 0.06, z = counterZ + 0.05;
      spots.push(W0 => W0([x, y0 + 0.75, z]));
      const count = it.stack || 3;
      for (let k = 0; k < count; k++) {
        if (it.type === 'can') {
          b.push().translate(x, y0 + k * 0.17, z).cylinder({ r: 0.06, h: 0.16, seg: 12, color: it.color, topColor: '#cfd8dc' }).pop();
          b.block(x, y0 + k * 0.17 + 0.05, z + 0.058, 0.07, 0.05, 0.005, '#ffffff');
        } else if (it.type === 'bar') {
          b.block(x, y0 + k * 0.05, z, 0.24, 0.045, 0.11, k % 2 ? it.color : JP.shade(it.color, -0.12));
          b.block(x, y0 + k * 0.05 + 0.001, z + 0.056, 0.1, 0.03, 0.005, '#ffd23f');
        } else if (it.type === 'cone') { // ice cream cones in a row
          const cx = x + (k - (count - 1) / 2) * 0.09;
          b.push().translate(cx, y0, z).cylinder({ r: 0.006, r2: 0.04, h: 0.13, seg: 8, color: '#d9a066' }).pop();
          b.push().translate(cx, y0 + 0.15, z).sphere({ r: 0.045, seg: 8, rings: 6, color: it.color }).pop();
          b.push().translate(cx, y0 + 0.2, z).sphere({ r: 0.012, seg: 5, rings: 3, color: '#e53935' }).pop();
        } else if (it.type === 'cookie') { // a pile of cookies
          b.push().translate(x + (k % 2) * 0.015, y0 + k * 0.022, z).cylinder({ r: 0.065, h: 0.02, seg: 12, color: JP.shade(it.color, k % 2 ? -0.06 : 0.04), bottom: true }).pop();
          if (k === count - 1) [[0.02, 0.01], [-0.025, -0.015], [0.0, 0.03]].forEach(([dx, dz]) => b.push().translate(x + dx, y0 + k * 0.022 + 0.021, z + dz).sphere({ r: 0.008, seg: 5, rings: 3, color: '#4e342e' }).pop());
        } else if (it.type === 'lolly') {
          b.push().translate(x + (k - (count - 1) / 2) * 0.09, y0, z).cylinder({ r: 0.008, h: 0.22, seg: 5, color: '#ffffff' }).pop();
          b.push().translate(x + (k - (count - 1) / 2) * 0.09, y0 + 0.27, z).rotateX(Math.PI / 2).translate(0, -0.015, 0).cylinder({ r: 0.06, h: 0.03, seg: 14, color: it.color, topColor: '#ffffff' }).pop();
        } else { // wrapped round candies, stacked
          b.push().translate(x, y0 + 0.045 + k * 0.085, z).scale(1, 0.75, 1).sphere({ r: 0.06, seg: 10, rings: 6, color: it.color }).pop();
          [-1, 1].forEach(s => b.push().translate(x + s * 0.08, y0 + 0.045 + k * 0.085, z).rotateZ(s * Math.PI / 2).cylinder({ r: 0.035, r2: 0.005, h: 0.05, seg: 6, color: JP.shade(it.color, 0.15) }).pop());
        }
      }
    });
    b.pop();
    // a price tag on the front of the counter under each treat: gold coins (1 to 3)
    const tagW = 128, tagH = 80;
    const tags = ctx.textured('shoptags', () => {
      const c = document.createElement('canvas');
      c.width = tagW * Math.max(1, items.length); c.height = tagH;
      const g = c.getContext('2d');
      items.forEach((it, i) => {
        const x0 = i * tagW;
        g.fillStyle = it.color; g.fillRect(x0, 0, tagW, tagH);
        g.fillStyle = '#ffffff';
        g.beginPath(); g.roundRect ? g.roundRect(x0 + 6, 6, tagW - 12, tagH - 12, 14) : g.rect(x0 + 6, 6, tagW - 12, tagH - 12); g.fill();
        const n = it.price || 1, r = 15, gap = 6, wAll = n * r * 2 + (n - 1) * gap;
        const stars = JP.CONFIG.shop.pay !== 'free'; // treats cost stars (or pretend coins when the shop is free)
        for (let k = 0; k < n; k++) {
          const cx = x0 + tagW / 2 - wAll / 2 + r + k * (r * 2 + gap), cy = tagH / 2;
          if (stars) {
            const pts = starShape(r + 3, 0.48);
            g.beginPath();
            pts.forEach((p, j) => (j ? g.lineTo(cx + p[0], cy - p[1] + 1) : g.moveTo(cx + p[0], cy - p[1] + 1)));
            g.closePath();
            g.fillStyle = '#ffd23f'; g.fill();
            g.lineWidth = 3; g.strokeStyle = '#e0a100'; g.stroke();
            continue;
          }
          g.fillStyle = '#e0a100'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#ffd84d'; g.beginPath(); g.arc(cx, cy, r - 3.5, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(cx - 4, cy - 4, 4, 0, Math.PI * 2); g.fill();
        }
      });
      return c;
    });
    items.forEach((it, i) => {
      const x = -span / 2 + (span * (i + 0.5)) / items.length, tw = Math.min(0.28, (span / items.length) * 0.86), th = tw * (tagH / tagW);
      const u0 = (i * tagW + 1) / (tagW * items.length), u1 = ((i + 1) * tagW - 1) / (tagW * items.length);
      tags.push().transform(T).translate(x, counterY - 0.22, counterZ + 0.272);
      tags.quad([-tw / 2, 0, 0], [tw / 2, 0, 0], [tw / 2, th, 0], [-tw / 2, th, 0], '#ffffff', [[u0, 1], [u1, 1], [u1, 0], [u0, 0]]);
      tags.pop();
    });
    // the sign over the awning
    const tb = ctx.textured('shopsign', () => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 128);
      g.fillStyle = '#ef476f'; g.font = '900 64px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(o.title || 'Sweets & Drinks', 256, 66);
      return c;
    });
    tb.push().transform(T).translate(0, h + 0.15, d / 2 + 0.105);
    tb.quad([-w / 2 + 0.1, 0, 0], [w / 2 - 0.1, 0, 0], [w / 2 - 0.1, 0.55, 0], [-w / 2 + 0.1, 0.55, 0], '#ffffff', [[0, 1], [1, 1], [1, 0], [0, 0]]);
    tb.pop();
    const W = p => at(T, p);
    const c0 = W([0, 0, 0]);
    ctx.solidBox([c0[0], c0[2]], w + 0.2, d + 0.2, rad(o.rot));
    ctx.shadowBox(c0, w, d, rad(o.rot), h);
    // the shopkeeper behind the counter
    const keeperAt = W([0, 0, -0.15]);
    const keeper = ctx.person ? ctx.person(Object.assign({ hairStyle: 'short', outfit: 'pants', skinColor: '#c68863', hairColor: '#2a1c15', shirtColor: '#ffffff', jeansColor: '#455a64', shoeColor: '#3e2723', shoeTrim: '#3e2723', scale: 1.5 }, o.keeper || {}),
      keeperAt, rad(o.rot)) : null;
    // a bobbing arrow over the thing she's choosing
    const ab = new JP.Builder();
    ab.push().rotateX(Math.PI).cylinder({ r: 0.09, r2: 0.0, h: 0.16, seg: 10, color: '#ffd23f' }).pop();
    const shop = { selected: -1, keeper, items, spots: spots.map(f => f(W)), counterTop: W([0, counterY + 0.06, 0])[1] };
    ctx.dynamic(ab, (dt, t, mesh) => {
      mesh.visible = shop.selected >= 0;
      if (!mesh.visible) return;
      const p = shop.spots[shop.selected];
      JP.setModel(mesh, M.translate(p[0], p[1] + Math.sin(t * 6) * 0.05, p[2]));
    }, { emissive: [0.4, 0.33, 0] });
    ctx.activity({
      id: 'shop', kind: 'shop', name: 'shop', icon: 'shop', shop,
      approach: (p => [p[0], p[2]])(W([0, 0, d / 2 + 0.95])),
      heading: rad(o.rot) + Math.PI,
      camYaw: rad(o.rot), // while shopping the camera looks over her shoulder at the counter
      camDrop: o.camDrop !== undefined ? o.camDrop : 0.5, // ...from a little lower, so the counter shows above the menu cards
      marker: W([0, h + 1.3, 0.5]),
      click: { c: W([0, 1.0, d / 2]), r: 1.7 },
    });
  };

  /* ======================================================================
   * The race: a checkered start line across the track and a flag
   * ==================================================================== */
  MODELS.raceStart = (o, ctx) => {
    const t = ctx.track && ctx.track();
    if (!t) return;
    const z = t.cz + t.hd; // the south straight
    const x = o.x;
    ctx.paint(2, (g, P, S) => {
      const n = 10, sq = t.w / n;
      for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
        const p = P(x - sq + k * sq, z - t.w / 2 + i * sq);
        g.fillStyle = (i + k) % 2 ? '#222222' : '#ffffff';
        g.fillRect(p[0], p[1], sq * S + 1, sq * S + 1);
      }
    });
    // a flag pole just outside the track, with a checkered flag
    const fx = x, fz = z + t.w / 2 + 0.5;
    ctx.b.rod([fx, 0, fz], [fx, 2.6, fz], 0.04, '#e0e0e0', 6);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
      const y0 = 2.55 - k * 0.15, x0 = fx + 0.04 + i * 0.17;
      ctx.b.quad([x0, y0 - 0.15, fz], [x0 + 0.17, y0 - 0.15, fz], [x0 + 0.17, y0, fz], [x0, y0, fz], (i + k) % 2 ? '#222222' : '#ffffff');
    }
    ctx.solidCircle(fx, fz, 0.1);
    ctx.activity({
      id: 'race', kind: 'race', name: 'race', icon: 'race', capacity: 1,
      approach: [x, z + 0.65], start: [x, z], lanes: [0.65, -0.65],
      marker: [x, 2.2, z], click: { c: [x, 0.6, z], r: 1.3 },
    });
  };

  /* ======================================================================
   * Race shortcuts: dirt paths across the corners of the track
   * ==================================================================== */
  MODELS.shortcut = (o, ctx) => {
    if (ctx.shortcut) ctx.shortcut(o.points, o.width || 1.6);
    ctx.paint(1.5, (g, P, S) => {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); smoothLine(g, P, o.points);
      g.strokeStyle = '#a07a4a'; g.lineWidth = ((o.width || 1.6) + 0.25) * S; g.stroke();
      g.strokeStyle = o.color || '#c9a36b'; g.lineWidth = (o.width || 1.6) * S; g.stroke();
      g.setLineDash([0.1 * S, 0.7 * S]);
      g.strokeStyle = 'rgba(120, 90, 50, 0.45)'; g.lineWidth = (o.width || 1.6) * S * 0.5; g.stroke();
      g.setLineDash([]);
    });
  };

  /* ======================================================================
   * The globe: a big desk globe on a stand (the ball itself and the game
   * are in js/globe.js; main.js makes it and puts it here as def.globe)
   * ==================================================================== */
  MODELS.globe = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const R = o.r || 1.0, cy = 0.7 + R;
    b.push().transform(T);
    b.push().translate(0, 0, 0).cylinder({ r: 0.55, r2: 0.48, h: 0.12, seg: 20, color: '#8d6e63' }).pop();
    b.push().translate(0, 0.12, 0).cylinder({ r: 0.12, r2: 0.07, h: 0.6, seg: 12, color: '#a1887f' }).pop();
    const arc = [];
    for (let i = 0; i <= 28; i++) { const a = -Math.PI / 2 - 0.35 + (i / 28) * (Math.PI + 0.7); arc.push([0, cy + Math.sin(a) * (R + 0.08), -Math.cos(a) * (R + 0.08)]); }
    b.tube(arc, 0.035, '#d4a017', 8); // the half ring that holds it
    b.rod([0, 0.7, 0], arc[0], 0.035, '#d4a017', 6);
    b.push().translate(0, cy + R + 0.1, 0).sphere({ r: 0.05, seg: 8, rings: 6, color: '#d4a017' }).pop();
    b.pop();
    const W = p => at(T, p);
    const c = W([0, 0, 0]);
    ctx.solidCircle(c[0], c[2], 0.6);
    ctx.shadowBlob(c[0], c[2], R * 0.9, R * 0.9, 0.5);
    const stand = W([0.85, 0, R + 1.3]);
    ctx.activity({
      id: 'globe', kind: 'globe', name: 'globe', icon: 'globe',
      R, center: W([0, cy, 0]), rot: rad(o.rot || 0),
      approach: [stand[0], stand[2]],
      heading: Math.atan2(c[0] - stand[0], c[2] - stand[2]),
      camYaw: rad(o.rot || 0), // the camera looks at the front of the globe
      marker: W([0, cy + R + 0.7, 0]),
      click: { c: W([0, cy, 0]), r: R + 0.1 },
    });
  };

  /* ======================================================================
   * The flag pole for the flag game: a stone base with flowers, a tall pole
   * with a gold ball, the rope and its cleat. The flag itself (a waving cloth)
   * and the game are js/flags.js; main.js makes them as def.flagGame.
   * ==================================================================== */
  MODELS.flagPole = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const F = (JP.CONFIG && JP.CONFIG.flags) || {};
    const H = o.poleHeight || F.poleHeight || 5.0, fh = F.flagHeight || 1.1, pr = 0.075;
    b.push().transform(T);
    b.push().cylinder({ r: 0.95, r2: 0.9, h: 0.14, seg: 24, color: '#d8d2c4' }).pop();
    b.push().translate(0, 0.14, 0).cylinder({ r: 0.58, r2: 0.54, h: 0.14, seg: 20, color: '#ece7dc' }).pop();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      b.push().translate(Math.cos(a) * 0.76, 0.17, Math.sin(a) * 0.76).sphere({ r: 0.075, seg: 6, rings: 4, color: ['#ff595e', '#ffca3a', '#ff70a6', '#ffffff'][i % 4] }).pop();
    }
    b.push().translate(0, 0.28, 0).cylinder({ r: pr, r2: pr * 0.7, h: H - 0.28, seg: 12, color: '#eef1f4' }).pop();
    b.push().translate(0, H + 0.07, 0).sphere({ r: 0.12, seg: 12, rings: 8, color: '#f4c430' }).pop();
    b.rod([pr + 0.01, H - 0.06, 0], [pr + 0.01, 0.98, 0], 0.008, '#4d535c', 4); // the rope
    b.block(pr + 0.02, 0.92, 0, 0.05, 0.14, 0.05, '#8d97a1');                    // the cleat it's tied to
    b.pop();
    const W = p => at(T, p);
    const c = W([0, 0, 0]);
    ctx.solidCircle(c[0], c[2], 0.85);
    ctx.shadowBlob(c[0], c[2], 1.0, 1.0, 0.45);
    const stand = W([0.7, 0, 2.7]), look = W([0.9, 0, 0]);
    ctx.activity({
      id: 'flags', kind: 'flags', name: 'flag pole', icon: 'flags',
      // the flag's top edge goes from `low` (bottom of the pole) to `high` (the top)
      pole: { T, r: pr, low: 1.0 + fh, high: H - 0.12, height: H },
      approach: [stand[0], stand[2]],
      heading: Math.atan2(look[0] - stand[0], look[2] - stand[2]),
      camYaw: rad(o.rot || 0),                     // the park camera faces the pole...
      camDrop: -(F.camLift === undefined ? 1.1 : F.camLift), // ...goes up a little...
      camPitch: F.camPitch === undefined ? 3 : F.camPitch,   // ...and looks down less, so the top of the pole shows
      camAim: W([pr + 0.9, H - 0.7, 0]),           // Meenu's view looks up at the flag
      marker: W([0, H + 0.85, 0]),
      click: { c: W([0.3, 1.3, 0]), r: 1.3 },
    });
  };

  /* ======================================================================
   * The whiteboard (v3.2): a big white board on a metal stand with a marker
   * tray, and a teacher (a grown-up with grey hair and glasses) on its left
   * who points at the board with a long stick. Only his stick arm moves.
   * The picture on the board is drawn by js/whiteboard.js (def.face), the game
   * runs in KINDS.board (js/activities.js). It stands where a bench was, near
   * the merry-go-round. Local space: the board faces +z (south at rot 0).
   * ==================================================================== */
  MODELS.whiteboard = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const BW = o.width || 3.4, BH = o.height || 2.0, y0 = o.bottom || 0.8;
    const FRAME = '#b9c1c9', METAL = '#8c959e', DARK = '#5f6871';
    b.push().transform(T);
    b.block(0, y0, -0.012, BW, BH, 0.05, '#f2f4f6');                     // the board (its picture goes on the front)
    b.block(0, y0 - 0.05, 0, BW + 0.12, 0.07, 0.09, FRAME);              // the aluminium frame
    b.block(0, y0 + BH - 0.02, 0, BW + 0.12, 0.07, 0.09, FRAME);
    [-1, 1].forEach(s => b.block(s * (BW / 2 + 0.025), y0 - 0.05, 0, 0.07, BH + 0.12, 0.09, FRAME));
    [-1, 1].forEach(s => {                                                // the stand: two posts on long feet
      const x = s * (BW / 2 + 0.1);
      b.block(x, 0.1, -0.07, 0.08, y0 + BH - 0.05, 0.08, METAL);
      b.block(x, 0.04, -0.07, 0.1, 0.07, 1.2, DARK);
      [-0.55, 0.55].forEach(z => b.block(x, 0, z - 0.07, 0.07, 0.06, 0.1, '#2f3439')); // little wheels
    });
    b.block(0, 0.5, -0.07, BW + 0.2, 0.05, 0.05, METAL);                 // a bar between the posts
    b.block(0, y0 - 0.1, 0.1, BW * 0.72, 0.035, 0.17, FRAME);            // the marker tray...
    ['#e53935', '#1e88e5', '#43a047', '#212121'].forEach((col, i) => {     // ...with four markers
      const x = -0.55 + i * 0.32;
      b.block(x, y0 - 0.065, 0.12, 0.17, 0.04, 0.04, '#f5f5f5');
      b.block(x + 0.1, y0 - 0.065, 0.12, 0.05, 0.042, 0.042, col);
    });
    b.pop();
    const W = p => at(T, p);
    const c = W([0, 0, -0.07]);
    ctx.solidBox([c[0], c[2]], BW + 0.35, 1.25, rad(o.rot));
    ctx.shadowBox(W([0, 0, -0.01]), BW + 0.15, 0.1, rad(o.rot), y0 + BH);
    // the teacher, on the left of the board (seen from the front), turned a little toward it
    const tp = W([-(BW / 2 + (o.teacherGap !== undefined ? o.teacherGap : 0.5)), 0, o.teacherFront !== undefined ? o.teacherFront : 0.55]);
    const teacher = ctx.person ? ctx.person(Object.assign({ hairStyle: 'short', outfit: 'pants', skinColor: '#e0ac69', hairColor: '#b8b8b8',
      shirtColor: '#7b5e57', jeansColor: '#37474f', shoeColor: '#3e2723', shoeTrim: '#3e2723', glasses: true, mustache: '#a8a8a8', scale: 1.5 }, o.teacher || {}),
      tp, rad(o.rot) + Math.PI / 4) : null;
    if (teacher) teacher.keeperPose = 'point'; // he only ever points (main.js: people take their keeperPose)
    if (teacher) ctx.solidCircle(tp[0], tp[2], 0.42);
    ctx.activity({
      id: 'board', kind: 'board', name: 'whiteboard', icon: 'board', hideMarkers: true, // (no bubbles over the board while she plays)
      face: { T, w: BW - 0.02, h: BH - 0.02, y: y0 + 0.01, z: 0.016 }, // where the picture goes (board space)
      teacher,
      approach: (p => [p[0], p[2]])(W([0.2, 0, 2.05])),
      heading: rad(o.rot) + Math.PI,
      camYaw: rad(o.rot),                          // the park camera faces the board...
      camDist: o.camDist !== undefined ? o.camDist : 4.2,    // ...comes closer...
      camDrop: o.camDrop !== undefined ? o.camDrop : 0.4,    // ...and looks a little lower, so the whole board shows
      camPitch: o.camPitch !== undefined ? o.camPitch : 8,   //    in the top half, above the pictures to choose from
      camAim: W([0, y0 + BH * 0.5, 0]),            // Meenu's view looks at the board
      marker: W([0, y0 + BH + 0.65, 0]),
      click: { c: W([0, y0 + BH / 2, 0]), r: BW / 2 + 0.1 },
    });
  };

  /* ======================================================================
   * The giant slide (v3.1): a 6 m gray tower with long gray stairs and a big
   * pink slide that goes round a spiral (1¼ turns), then wiggles down to the
   * ground. It stands where the splash pool is (parent panel: pool or giant
   * slide), between the playground and the track's east side, so it has its
   * own room. Local space: (0, 0) is the pool's spot; the tower is to the
   * north-east, the stairs come down to the south, the slide ends in the south.
   * ==================================================================== */
  /** A smooth line through 2D points [x, z] (Catmull-Rom); the first and last points only steer it. */
  function catmull(c, k) {
    const out = [];
    for (let i = 1; i < c.length - 2; i++) {
      const p0 = c[i - 1], p1 = c[i], p2 = c[i + 1], p3 = c[i + 2];
      for (let j = i === 1 ? 0 : 1; j <= k; j++) {
        const t = j / k, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(d => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    return out;
  }
  MODELS.bigSlide = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const H = o.deckY || 6.0;
    const GRAY = '#9aa3ab', GRAY_D = '#6f7880', GRAY_L = '#c3cbd3', PINK = '#ff6fb5', PINK_D = '#e0559a';
    // the deck on top of the tower
    const dx0 = 1.7, dx1 = 3.3, dz0 = -6.0, dz1 = -4.2;
    // the stairs: from the south straight up into the middle of the deck's south side
    const steps = o.steps || 20, rise = H / steps, run = 0.38, sx = 2.5, sw = 1.1;
    const sTop = dz1, sBottom = sTop + steps * run;
    // ---- the slide's centre line (the bottom of the trough) ----
    const pts = [];
    const add = p => { const l = pts[pts.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 0.05) pts.push(p); };
    const hc = [-0.2, -4.3], hr = 1.2, pitch = 2.3, turns = 1.25, yIn = H - 0.25;
    // 1. out of the deck, going west. It starts a little way onto the deck, so she doesn't sit right
    //    behind the corner post (the park camera looks at her from the south)
    const sx0 = dx0 + 0.55;
    for (let i = 0; i <= 7; i++) { const u = i / 7; add([sx0 + (hc[0] - sx0) * u, H + (yIn - H) * u, hc[1] - hr]); }
    // 2. round and round: a spiral
    const spiral = [];
    for (let i = 1; i <= 64; i++) {
      const u = i / 64, a = -Math.PI / 2 - u * turns * Math.PI * 2;
      const p = [hc[0] + hr * Math.cos(a), yIn - u * turns * pitch, hc[1] + hr * Math.sin(a)];
      add(p); spiral.push(p);
    }
    // 3. a long wiggle down to the ground (it flattens out at the end)
    const yS = yIn - turns * pitch, yEnd = 0.28;
    const wig = catmull([[hc[0] - hr, -5.3], [hc[0] - hr, -4.3], [-1.2, -2.2], [0.4, -0.6], [0.9, 1.2], [-0.5, 3.0], [-0.8, 4.8], [-0.3, 6.4], [0.7, 7.4], [1.7, 8.4]], 10);
    const sAt = [0];
    for (let i = 1; i < wig.length; i++) sAt.push(sAt[i - 1] + Math.hypot(wig[i][0] - wig[i - 1][0], wig[i][1] - wig[i - 1][1]));
    const S = sAt[sAt.length - 1];
    const wiggle = wig.map((q, i) => [q[0], yEnd + (yS - yEnd) * Math.pow(1 - Math.min(1, sAt[i] / (S * 0.88)), 1.35), q[1]]);
    wiggle.forEach(add);

    b.push().transform(T);
    // ---- the soft floor under it all ----
    const pad = [], px0 = -2.1, px1 = 3.7, pz0 = -6.7, pz1 = 8.4, pr = 1.2;
    [[px1 - pr, pz1 - pr, 0], [px0 + pr, pz1 - pr, 90], [px0 + pr, pz0 + pr, 180], [px1 - pr, pz0 + pr, 270]].forEach(([cx, cz, a0]) => {
      for (let i = 0; i <= 6; i++) { const a = rad(a0 + i * 15); pad.push([cx + Math.cos(a) * pr, 0.014, cz + Math.sin(a) * pr]); }
    });
    const pc = [(px0 + px1) / 2, 0.014, (pz0 + pz1) / 2];
    pad.forEach((p, i) => b.tri(pc, pad[(i + 1) % pad.length], p, '#e8cad9'));
    // ---- the slide (pink) ----
    const R = 0.46, prof = [[-R - 0.08, 0.56]];
    for (let k = 0; k <= 10; k++) { const ph = rad(-100 + 20 * k); prof.push([R * Math.sin(ph), R * (1 - Math.cos(ph))]); }
    prof.push([R + 0.08, 0.56]);
    b.sweep(pts, prof, j => (j === 0 || j === prof.length - 2 ? PINK_D : PINK));
    // ---- what holds it up (gray) ----
    b.push().translate(hc[0], 0, hc[1]).cylinder({ r: 0.13, h: H + 0.25, seg: 10, color: GRAY }).pop();     // the spiral's middle pole
    b.push().translate(hc[0], H + 0.25, hc[1]).sphere({ r: 0.2, seg: 10, rings: 8, color: PINK }).pop();
    spiral.forEach((p, i) => { if (i % 8 === 4) b.rod([hc[0], p[1] - 0.1, hc[1]], [p[0], p[1] - 0.02, p[2]], 0.045, GRAY_D, 6); });
    const legs = [];
    for (let s = 1.4; s < S - 0.6; s += 2.1) {
      const i = sAt.findIndex(v => v >= s);
      const p = wiggle[i];
      if (p[1] < 0.55) continue;
      legs.push(p);
      b.rod([p[0], 0, p[2]], [p[0], p[1] - 0.02, p[2]], 0.06, GRAY, 6);
      b.push().translate(p[0], 0, p[2]).cylinder({ r: 0.14, h: 0.06, seg: 8, color: GRAY_D }).pop();
    }
    // ---- the tower ----
    const posts = [[dx0, dz0], [dx1, dz0], [dx0, dz1], [dx1, dz1]];
    posts.forEach(([x, z]) => {
      b.push().translate(x, 0, z).cylinder({ r: 0.1, h: H + 1.0, seg: 10, color: GRAY }).pop();
      b.push().translate(x, H + 1.05, z).sphere({ r: 0.13, seg: 10, rings: 8, color: PINK }).pop();
    });
    // cross braces on each side, three levels
    const sides = [[0, 1], [1, 3], [3, 2], [2, 0]];
    [[0.3, H / 3], [H / 3, (2 * H) / 3], [(2 * H) / 3, H - 0.2]].forEach(([ya, yb]) => sides.forEach(([i, j]) => {
      const [ax, az] = posts[i], [bx, bz] = posts[j];
      b.rod([ax, ya, az], [bx, yb, bz], 0.035, GRAY_D, 5);
      b.rod([bx, ya, bz], [ax, yb, az], 0.035, GRAY_D, 5);
    }));
    b.block((dx0 + dx1) / 2, H - 0.12, (dz0 + dz1) / 2, dx1 - dx0 + 0.12, 0.12, dz1 - dz0 + 0.12, '#7d868f');
    // railings round the deck (gaps for the stairs and the slide)
    const rail = (a, c) => { [0.5, 0.95].forEach(h => b.rod([a[0], H + h, a[1]], [c[0], H + h, c[1]], 0.035, GRAY_L, 6)); };
    rail([dx0, dz0], [dx1, dz0]);
    rail([dx1, dz0], [dx1, dz1]);
    rail([dx0, hc[1] - hr + 0.55], [dx0, dz1]);
    rail([dx0, dz1], [sx - sw / 2, dz1]);
    rail([sx + sw / 2, dz1], [dx1, dz1]);
    // a pink pennant on top (you can see it from far away)
    b.rod([dx1, H + 1.0, dz0], [dx1, H + 2.6, dz0], 0.03, GRAY_L, 6);
    b.tri([dx1, H + 2.55, dz0], [dx1, H + 2.0, dz0], [dx1 - 0.9, H + 2.3, dz0], PINK);
    // ---- the stairs (gray) ----
    for (let i = 0; i < steps; i++) b.block(sx, rise * (i + 1) - 0.06, sBottom - run * (i + 0.5), sw, 0.06, run + 0.02, i % 2 ? GRAY : '#a9b1b8');
    [-1, 1].forEach(sd => {
      const x = sx + sd * (sw / 2 + 0.04);
      b.rod([x, 0, sBottom], [x, H, sTop], 0.055, GRAY_D, 6);                       // the side beam
      b.rod([x, 0.9, sBottom + 0.05], [x, H + 0.95, sTop], 0.035, GRAY_L, 6);       // the handrail
      for (let i = 0; i <= steps; i += 4) { const z = sBottom - run * i; b.rod([x, rise * i, z], [x, rise * i + 0.92, z], 0.025, GRAY_L, 5); }
      [0.33, 0.66].forEach(f => { const z = sBottom + (sTop - sBottom) * f; b.rod([x, 0, z], [x, H * f - 0.05, z], 0.05, GRAY, 6); });
    });
    b.pop();

    // ---- bumping into it, shadows, the activity ----
    const W = p => at(T, p);
    posts.forEach(([x, z]) => { const p = W([x, 0, z]); ctx.solidCircle(p[0], p[2], 0.16); });
    const sm = W([sx, 0, (sTop + sBottom) / 2]);
    ctx.solidBox([sm[0], sm[2]], sw + 0.2, sBottom - sTop, rad(o.rot));
    const hp = W([hc[0], 0, hc[1]]);
    ctx.solidCircle(hp[0], hp[2], 0.22);
    wiggle.forEach((p, i) => { if (p[1] < 1.25 && i % 2 === 0) { const q = W(p); ctx.solidCircle(q[0], q[2], 0.55); } });
    legs.forEach(p => { if (p[1] >= 1.25) { const q = W(p); ctx.solidCircle(q[0], q[2], 0.1); } });
    const dc = W([(dx0 + dx1) / 2, 0, (dz0 + dz1) / 2]);
    ctx.shadowBlob(dc[0], dc[2], 1.3, 1.2, 0.5);
    ctx.shadowBlob(hp[0], hp[2], 1.7, 1.7, 0.45);
    wiggle.forEach((p, i) => { if (i % 6 === 3) { const q = W(p); ctx.shadowBlob(q[0], q[2], 0.6, 0.6, 0.35); } });

    const climb = [W([sx, 0, sBottom + 0.25])];
    for (let i = 0; i < steps; i++) climb.push(W([sx, rise * (i + 1), sBottom - run * (i + 0.5)]));
    climb.push(W([sx, H, sTop - 0.25]));
    const approach = W([sx, 0, sBottom + 0.9]);
    ctx.activity({
      id: 'bigSlide', kind: 'slide', name: 'giant slide', icon: 'slide', color: PINK, climbPose: 'stairs', countSteps: 0,
      // climbing is quick: hold UP (or press UP / Space), each press goes a long way up
      climbSpeed: 3.2, climbPer: 0.7, climbMax: 1.6, climbHold: true, climbAlso: 'action',
      climbText: 'Hold UP to climb the big stairs!', climbSpeak: 'Hold the up arrow to climb the big stairs!',
      slideMax: 5.5, slideAccel: 4.5, stars: 4,
      approach: [approach[0], approach[2]],
      climb,
      deck: [W([sx, H, sTop - 0.6]), W([sx0 + 0.5, H, hc[1] - hr])],
      slide: pts.map(p => W([p[0], p[1] + 0.03, p[2]])),
      exit: W([1.4, 0, 8.2]),
      marker: W([sx, 2.6, sBottom + 0.2]),
      click: { c: W([1.0, 2.5, -0.8]), r: 3.6 },
    });
  };

  /** The toy car's parking spot (the car itself is js/car.js; main.js makes it as def.car). */
  MODELS.toyCar = (o, ctx) => {
    ctx.activity({
      id: 'car', kind: 'drive', name: 'toy car', icon: 'car', start: { x: o.x, z: o.z, rot: o.rot || 0 },
      approach: [o.x, o.z], marker: [o.x, 1.5, o.z], click: { c: [o.x, 0.4, o.z], r: 0.9 },
    });
  };

  /** A soft play mat where the big letter blocks live. */
  MODELS.blockMat = (o, ctx) => ctx.paint(5, (g, P, S) => {
    const [x0, y0] = P(o.x - o.w / 2, o.z - o.d / 2);
    const w = o.w * S, h = o.d * S, n = 6;
    const cols = ['#ff8fab', '#ffd166', '#8ecae6', '#95d5b2'];
    for (let i = 0; i < n; i++) for (let k = 0; k < Math.round(n * o.d / o.w); k++) {
      g.fillStyle = cols[(i + k) % cols.length];
      g.fillRect(x0 + (w / n) * i, y0 + (w / n) * k, w / n + 1, w / n + 1);
    }
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.06 * S; g.strokeRect(x0, y0, w, h);
  });

  MODELS.mound = (o, ctx) => {
    const b = ctx.b;
    const r = o.r, h = o.h;
    b.push().translate(o.x, 0, o.z);
    b.cylinder({ r, r2: r * 0.7, h: h * 0.42, seg: 18, color: '#3f6b57', top: false });
    b.push().translate(0, h * 0.42, 0).cylinder({ r: r * 0.7, r2: r * 0.5, h: h * 0.28, seg: 18, color: '#e5a24a', top: false }).pop();
    b.push().translate(0, h * 0.7, 0).cylinder({ r: r * 0.5, r2: r * 0.1, h: h * 0.3, seg: 18, color: '#3f6b57' }).pop();
    b.pop();
    ctx.bump(o.x, o.z, r, h, 'cone');
  };

  /* ======================================================================
   * The smiling crocodile (head + humps you can walk and sit on)
   * ==================================================================== */
  MODELS.alligator = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    b.push().transform(T);
    b.push().translate(0, 0, 0.1).scale(0.76, 0.42, 1.0).sphere({ r: 0.62, hemi: true, seg: 20, rings: 10, color: C.croc }).pop();
    [-1, 1].forEach(s => {
      b.push().translate(s * 0.18, 0.17, -0.12).sphere({ r: 0.12, seg: 12, rings: 8, color: '#ffffff', sy: 0.85 }).pop();
      b.push().translate(s * 0.18, 0.22, -0.03).sphere({ r: 0.055, seg: 8, rings: 6, color: '#111111' }).pop();
      b.push().translate(s * 0.1, 0.13, 0.55).sphere({ r: 0.03, seg: 6, rings: 4, color: C.crocDark }).pop();
    });
    const mouth = [];
    for (let i = 0; i <= 18; i++) { const f = -1.35 + (i / 18) * 2.7; mouth.push([0.47 * Math.sin(f), 0.07, 0.1 + 0.62 * Math.cos(f)]); }
    b.tube(mouth, 0.04, '#c8102e', 6);
    for (let i = 1; i < 18; i += 1.5) {
      const k = Math.floor(i);
      const p = mouth[k], q = mouth[k + 1];
      const out = V.norm([p[0], 0, p[2] - 0.1]);
      const up = i % 3 < 1.5 ? 1 : -1;
      b.tri(V.add(p, V.mul(out, 0.02)), V.add(q, V.mul(out, 0.02)), V.add(V.lerp(p, q, 0.5), [out[0] * 0.03, up * 0.06, out[2] * 0.03]), '#ffffff');
    }
    const humps = [[-0.85, 0.5], [-1.72, 0.47], [-2.5, 0.42], [-3.18, 0.36]];
    humps.forEach(([z, r]) => b.push().translate(0, 0, z).sphere({ r, hemi: true, seg: 16, rings: 8, sy: 0.85, color: C.croc }).pop());
    b.pop();
    const W = p => at(T, p);
    const head = W([0, 0, 0.1]);
    ctx.bump(head[0], head[2], 0.55, 0.26, 'dome');
    humps.forEach(([z, r]) => { const p = W([0, 0, z]); ctx.bump(p[0], p[2], r, r * 0.85, 'dome'); });
    ctx.shadowBox(W([0, 0, -1.4]), 1.0, 4.6, rad(o.rot), 0.3);
    ctx.activity({
      id: 'croc', kind: 'hop', name: 'crocodile', icon: 'croc',
      // she sits on the first hump, right behind the head (facing the camera so her face shows)
      approach: (p => [p[0], p[2]])(W([0.9, 0, -0.85])),
      seat: W([0, 0.4, -0.85]), heading: 0, sound: 'alligator',
      exit: W([0.9, 0, -0.6]),
      // hop, hop, hop: the tops of the humps from the head to the tail, then off the end
      humps: humps.map(([z, r]) => W([0, r * 0.85 - 0.02, z])),
      tailOff: W([0, 0, -3.95]),
      along: rad(o.rot) + Math.PI, // facing from the head toward the tail
      marker: W([0, 1.6, -0.8]),
      click: { c: W([0, 0.25, -1.2]), r: 1.4 },
    });
  };

  /* ======================================================================
   * Swan bench (orange slats, white swan sides)
   * ==================================================================== */
  const SWAN = [[-0.28, 0], [0.3, 0], [0.3, 0.1], [0.18, 0.38], [-0.12, 0.42], [-0.2, 0.56], [-0.17, 0.85], [-0.05, 0.93], [0.09, 0.89], [-0.05, 0.84], [-0.1, 0.7], [-0.06, 0.5], [-0.28, 0.38]];
  MODELS.bench = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const len = 1.6;
    b.push().transform(T);
    [-0.15, -0.04, 0.07, 0.18].forEach(z => b.block(0, 0.4, z, len, 0.04, 0.09, C.benchWood));
    [0.52, 0.64, 0.76].forEach((y, i) => b.push().translate(0, y, -0.25 - i * 0.02).rotateX(-0.12).box(len, 0.09, 0.03, C.benchWood).pop());
    [-1, 1].forEach(s => b.push().translate(s * 0.78, 0, 0).rotateY(-Math.PI / 2).extrude(SWAN, 0.04, '#eef0f2').pop());
    b.pop();
    const W = p => at(T, p);
    const c = W([0, 0, 0]);
    ctx.solidBox([c[0], c[2]], len + 0.1, 0.65, rad(o.rot));
    ctx.shadowBox(c, len, 0.5, rad(o.rot), 0.5);
    ctx.activity({
      id: 'bench_' + Math.round(o.x) + '_' + Math.round(o.z), kind: 'sit', name: 'bench', icon: 'bench',
      approach: (p => [p[0], p[2]])(W([0, 0, 0.75])),
      seat: W([0, 0.42, 0.04]), heading: rad(o.rot),
      exit: W([0, 0, 0.7]),
      marker: W([0, 1.6, 0]),
      click: { c: W([0, 0.5, 0]), r: 0.95 },
    });
  };

  /* ======================================================================
   * Pergola: white pillars on two arcs, curved slatted wooden roof, benches
   * ==================================================================== */
  MODELS.pergola = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const cz = 7, rIn = 5.3, rOut = 7.5, angles = [-28, -10, 10, 28], top = 2.75;
    const P = (r, a) => [r * Math.sin(rad(a)), 0, cz - r * Math.cos(rad(a))];
    b.push().transform(T);
    [rIn, rOut].forEach(r => angles.forEach(a => { const [x, , z] = P(r, a); b.block(x, 0, z, 0.32, top, 0.32, C.white); }));
    [rIn, rOut].forEach(r => {
      for (let a = -34; a < 34; a += 4) {
        const p = P(r, a), q = P(r, a + 4);
        b.push().translate((p[0] + q[0]) / 2, top + 0.12, (p[2] + q[2]) / 2).rotateY(-rad(a + 2)).box(Math.hypot(q[0] - p[0], q[2] - p[2]) + 0.02, 0.24, 0.16, C.pergolaWood).pop();
      }
    });
    angles.forEach(a => { const p = P(rIn - 0.3, a), q = P(rOut + 0.3, a); b.rod([p[0], top + 0.28, p[2]], [q[0], top + 0.28, q[2]], 0.08, C.pergolaWood, 6); });
    for (let a = -33; a <= 33; a += 2.2) {
      const p = P(rIn - 0.2, a), q = P(rOut + 0.2, a);
      b.rod([p[0], top + 0.38, p[2]], [q[0], top + 0.38, q[2]], 0.035, C.slat, 4);
    }
    b.pop();
    const W = p => at(T, p);
    [rIn, rOut].forEach(r => angles.forEach(a => { const p = W(P(r, a)); ctx.solidCircle(p[0], p[2], 0.25); ctx.shadowLine(p[0], p[2], top, 0.3); }));
    const corners = [P(rIn, -33), P(rOut, -33), P(rOut, 33), P(rIn, 33)].map(p => W([p[0], top + 0.4, p[2]]));
    ctx.shadowPoly(corners, 0.45);
    ctx.paint(3, (g, Pp, S) => {
      const c = W([0, 0, cz]);
      const [px, py] = Pp(c[0], c[2]);
      g.save(); g.translate(px, py); g.rotate(rad(o.rot));
      g.beginPath();
      g.arc(0, 0, (rOut + 0.8) * S, rad(-90 - 38), rad(-90 + 38));
      g.arc(0, 0, (rIn - 0.8) * S, rad(-90 + 38), rad(-90 - 38), true);
      g.closePath();
      g.fillStyle = '#d5d0c6'; g.fill();
      g.clip();
      g.strokeStyle = 'rgba(120,110,100,0.35)'; g.lineWidth = 1;
      for (let x = -12 * S; x < 12 * S; x += 0.4 * S) { g.beginPath(); g.moveTo(x, -12 * S); g.lineTo(x, 12 * S); g.stroke(); }
      for (let y = -12 * S; y < 12 * S; y += 0.4 * S) { g.beginPath(); g.moveTo(-12 * S, y); g.lineTo(12 * S, y); g.stroke(); }
      g.restore();
    });
    [-12, 12].forEach(a => {
      const p = W(P(6.4, a));
      MODELS.bench({ x: p[0], z: p[2], rot: (o.rot || 0) - a }, ctx);
    });
  };

  /* ======================================================================
   * Activity panels (spin the wheel), recycling bins
   * ==================================================================== */
  MODELS.activityPanels = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const panels = [[-1.15, '#2f5e8f', '#f2c230'], [0, '#a2386d', '#f2c230'], [1.15, '#d63a2f', '#ffffff']];
    const board = [[-0.5, 0], [0.5, 0], [0.5, 1.05], [0.3, 1.2], [-0.3, 1.2], [-0.5, 1.05]];
    b.push().transform(T);
    panels.forEach(([x, col, deco], i) => {
      [-0.55, 0.55].forEach(dx => b.push().translate(x + dx, 0, 0).cylinder({ r: 0.06, h: 1.75, seg: 8, color: C.wood, topColor: C.woodDark }).pop());
      b.push().translate(x, 0.45, 0).extrude(board, 0.06, col).pop();
      if (i !== 1) b.push().translate(x, 1.05, 0.04).rotateX(Math.PI / 2).disc(0.28, deco, { seg: 20 }).pop();
    });
    b.pop();
    const wb = new JP.Builder();
    wb.push().rotateX(Math.PI / 2);
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
      wb.tri([0, 0, 0], [0.32 * Math.cos(a1), 0, 0.32 * Math.sin(a1)], [0.32 * Math.cos(a0), 0, 0.32 * Math.sin(a0)], ['#f2c230', '#ff70a6', '#3a86ff', '#2ec27e', '#ff9f1c', '#9b5de5'][k]);
    }
    wb.pop();
    const spinner = { angle: 0, speed: 0 };
    ctx.dynamic(wb, (dt, t, mesh) => {
      spinner.angle += spinner.speed * dt;
      spinner.speed *= Math.max(0, 1 - dt * 0.8);
      JP.setModel(mesh, M.mul(T, M.mul(M.translate(0, 1.05, 0.045), M.rotZ(spinner.angle))));
    });
    const W = p => at(T, p);
    const c = W([0, 0, 0]);
    ctx.solidBox([c[0], c[2]], 3.6, 0.35, rad(o.rot));
    ctx.shadowBox(c, 3.4, 0.1, rad(o.rot), 1.6);
    ctx.activity({
      id: 'panels', kind: 'spin', name: 'spinning wheel', icon: 'spin', spinner,
      approach: (p => [p[0], p[2]])(W([0, 0, 0.9])), heading: rad(o.rot) + Math.PI,
      marker: W([0, 2.4, 0]), click: { c: W([0, 1.0, 0]), r: 1.2 },
    });
  };

  MODELS.bins = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    [[-0.8, '#2fb59a'], [0, '#e0303c'], [0.8, '#2b6fd6']].forEach(([x, col]) => {
      b.push().transform(T).translate(x, 0, 0);
      b.push().translate(0, 0.42, 0).sphere({ r: 0.34, seg: 14, rings: 10, sy: 1.3, color: col }).pop();
      b.push().translate(0, 0.62, 0.27).rotateX(Math.PI / 2 - 0.4).disc(0.12, '#1e1e1e', { seg: 12 }).pop();
      b.push().translate(0, 0.38, 0.335).rotateX(Math.PI / 2).disc(0.08, '#ffffff', { seg: 12 }).pop();
      b.pop();
      const p = at(T, [x, 0, 0]);
      ctx.solidCircle(p[0], p[2], 0.34);
      ctx.shadowBlob(p[0], p[2], 0.35, 0.3, 0.3);
    });
  };

  /* ======================================================================
   * Mosque (cream walls, battlements, arched windows, tall minaret)
   * ==================================================================== */
  MODELS.mosque = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const W = 20, H = 7, Dp = 13;
    b.push().transform(T);
    b.block(0, 0, 0, W, H, Dp, C.cream);
    b.block(0, 0, 0, W + 0.2, 0.6, Dp + 0.2, C.creamDark);
    b.block(0, H, 0, W + 0.3, 0.35, Dp + 0.3, C.creamDark);
    for (let x = -W / 2; x <= W / 2; x += 0.9) { b.block(x, H + 0.35, Dp / 2, 0.45, 0.55, 0.3, C.cream); b.block(x, H + 0.35, -Dp / 2, 0.45, 0.55, 0.3, C.cream); }
    for (let z = -Dp / 2; z <= Dp / 2; z += 0.9) { b.block(W / 2, H + 0.35, z, 0.3, 0.55, 0.45, C.cream); b.block(-W / 2, H + 0.35, z, 0.3, 0.55, 0.45, C.cream); }
    const win = ctx.windows || b; // windows glow warm at night
    win.push();
    if (win !== b) win.transform(T);
    for (let x = -7.5; x <= 7.5; x += 3) win.push().translate(x, 1.2, Dp / 2 + 0.02).extrude(archShape(1.4, 3.2), 0.06, '#7a6544').pop();
    win.push().translate(0, 0.6, Dp / 2 + 1.22).extrude(archShape(2.4, 3.8), 0.06, '#5d4a31').pop();
    win.push().translate(-12, 0, 2.5).translate(0, 16.2, 0);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; win.push().translate(Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86).rotateY(a).extrude(archShape(0.22, 0.9), 0.04, '#6b5a3c').pop(); }
    win.pop();
    win.pop();
    b.push().translate(0, 0, Dp / 2 + 0.6).block(0, 0, 0, 5, 5, 1.2, C.creamDark).pop();
    // minaret
    b.push().translate(-12, 0, 2.5);
    b.block(0, 0, 0, 2.8, 7, 2.8, C.cream);
    b.block(0, 7, 0, 3.1, 0.35, 3.1, C.creamDark);
    b.cylinder({ r: 1.05, h: 15, seg: 8, color: C.cream, flat: true });
    b.push().translate(0, 14, 0).cylinder({ r: 1.6, r2: 1.6, h: 0.45, seg: 8, color: C.creamDark, flat: true }).pop();
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; b.block(Math.cos(a) * 1.5, 14.45, Math.sin(a) * 1.5, 0.12, 0.7, 0.12, C.cream); }
    b.push().translate(0, 15, 0).cylinder({ r: 0.85, h: 4.2, seg: 8, color: C.cream, flat: true }).pop();
    b.push().translate(0, 18.6, 0).cylinder({ r: 1.25, h: 0.4, seg: 8, color: C.creamDark, flat: true }).pop();
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; b.block(Math.cos(a) * 1.15, 19.0, Math.sin(a) * 1.15, 0.1, 0.55, 0.1, C.cream); }
    b.push().translate(0, 19.2, 0).cylinder({ r: 0.62, h: 1.8, seg: 8, color: C.cream, flat: true }).pop();
    b.push().translate(0, 21.0, 0).sphere({ r: 0.68, seg: 10, rings: 8, sy: 1.25, color: C.creamDark }).pop();
    b.rod([0, 21.7, 0], [0, 23.3, 0], 0.05, '#c9a23a', 6);
    b.push().translate(0, 23.0, 0).sphere({ r: 0.12, seg: 8, rings: 6, color: '#c9a23a' }).pop();
    b.pop();
    b.pop();
    const c = at(T, [0, 0, 0]);
    ctx.solidBox([c[0], c[2]], W, Dp, rad(o.rot));
    ctx.shadowBox(c, W, Dp, rad(o.rot), H);
  };

  /* ======================================================================
   * Villas, palms, leafy trees
   * ==================================================================== */
  MODELS.villa = (o, ctx) => {
    const T = place(o);
    const b = ctx.b;
    const w = o.w || 10, d = o.d || 10, h = o.h || 6.5;
    b.push().transform(T);
    b.block(0, 0, 0, w, h, d, '#f1e6cf');
    b.block(0, h, 0, w + 0.3, 0.5, d + 0.3, '#e6d6b5');
    b.block(0, 0, 0, w + 0.1, 0.4, d + 0.1, '#d8c7a4');
    [1, 3.8].forEach(y => {
      for (let x = -w / 2 + 1.4; x < w / 2 - 0.8; x += 2.4) {
        const lit = Math.random() < 0.6 && ctx.windows; // some rooms have the lights on at night
        const win = lit ? ctx.windows : b;
        if (lit) win.push().transform(T);
        win.block(x, y, d / 2 + 0.02, 1.1, 1.5, 0.06, '#7d9bb0');
        win.block(x, y, -d / 2 - 0.02, 1.1, 1.5, 0.06, '#7d9bb0');
        if (lit) win.pop();
      }
    });
    b.block(0, 0, d / 2 + 0.05, 1.3, 2.4, 0.08, '#8a5a32');
    b.pop();
    const c = at(T, [0, 0, 0]);
    ctx.solidBox([c[0], c[2]], w, d, rad(o.rot));
    ctx.shadowBox(c, w, d, rad(o.rot), h);
  };

  MODELS.palm = (o, ctx) => {
    const b = ctx.b;
    const h = o.h || 7;
    const lean = [(o.x % 3) * 0.12, 0, (o.z % 3) * 0.1];
    const trunk = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; trunk.push([o.x + lean[0] * t * t * h * 0.1, h * t, o.z + lean[2] * t * t * h * 0.1]); }
    b.tube(trunk, t => 0.24 - 0.09 * t, '#8a6a48', 8);
    for (let i = 1; i < 10; i++) { const p = trunk[i]; b.push().translate(p[0], p[1], p[2]).cylinder({ r: 0.24 - 0.009 * i * 1, h: 0.06, seg: 8, color: '#735638' }).pop(); }
    const top = trunk[10];
    const fronds = 11;
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * Math.PI * 2 + (o.x + o.z) * 0.3;
      const dir = [Math.cos(a), 0, Math.sin(a)];
      const side = [-dir[2], 0, dir[0]];
      const L = 2.6 + (f % 3) * 0.3;
      const rise = 0.6 + (f % 2) * 0.3;
      const pt = s => [top[0] + dir[0] * L * s, top[1] + rise * s * 2 - (rise + 1.4) * s * s * 1.4, top[2] + dir[2] * L * s];
      const col = f % 2 ? '#3c8a35' : '#55a645';
      for (let k = 0; k < 8; k++) {
        const s0 = k / 8, s1 = (k + 1) / 8;
        const w0 = 0.42 * Math.sin(Math.PI * Math.max(0.08, s0)), w1 = 0.42 * Math.sin(Math.PI * s1);
        const p0 = pt(s0), p1 = pt(s1);
        b.quad(V.add(p0, V.mul(side, -w0)), V.add(p1, V.mul(side, -w1)), V.add(p1, V.mul(side, w1)), V.add(p0, V.mul(side, w0)), col);
      }
    }
    ctx.solidCircle(o.x, o.z, 0.3);
    ctx.shadowLine(o.x, o.z, h, 0.4);
    ctx.shadowBlob(o.x - ctx.sun[0] / ctx.sun[1] * h, o.z - ctx.sun[2] / ctx.sun[1] * h, 2.4, 2.4, 0.5);
  };

  MODELS.tree = (o, ctx) => {
    const b = ctx.b;
    const r = o.r || 2;
    b.push().translate(o.x, 0, o.z).cylinder({ r: 0.18, r2: 0.13, h: 2.4, seg: 8, color: '#7a5636' }).pop();
    const rnd = seeded(Math.round(o.x * 7 + o.z * 13));
    const greens = ['#3f9a46', '#58b24f', '#2f7f3c', '#4aa84a'];
    for (let i = 0; i < 5; i++) {
      const a = rnd() * Math.PI * 2, d = i ? r * 0.45 : 0;
      b.push().translate(o.x + Math.cos(a) * d, 2.6 + r * 0.45 + rnd() * r * 0.4, o.z + Math.sin(a) * d)
        .sphere({ r: r * (i ? 0.62 : 0.8), seg: 8, rings: 6, color: greens[i % 4], flat: true }).pop();
    }
    ctx.solidCircle(o.x, o.z, 0.3);
    ctx.shadowBlob(o.x - ctx.sun[0] / ctx.sun[1] * 3.2, o.z - ctx.sun[2] / ctx.sun[1] * 3.2, r * 1.1, r * 1.0, 0.7);
  };

  /** White column (used under the shade sail corners). */
  /** A white sail column. With `glow`, it gets a ring lamp that lights the play area at night. */
  JP.buildColumn = (b, x, z, h, glow) => {
    b.push().translate(x, 0, z);
    b.cylinder({ r: 0.32, h: 0.25, seg: 12, color: '#e6e1d6' });
    b.cylinder({ r: 0.2, h, seg: 12, color: C.white });
    b.push().translate(0, h, 0).cylinder({ r: 0.24, h: 0.12, seg: 12, color: '#e6e1d6' }).pop();
    if (glow) {
      b.push().translate(0, h * 0.7 + 0.1, 0).cylinder({ r: 0.25, r2: 0.23, h: 0.06, seg: 12, color: '#3a3d42' }).pop();
      glow.push().translate(x, h * 0.7, z).cylinder({ r: 0.235, h: 0.1, seg: 12, color: '#fff6dc' }).pop();
    }
    b.pop();
  };

  JP.MODELS = MODELS;
  JP.trackLoop = trackLoop;
  JP.starShape = starShape;
  JP.circleShape = circleShape;
})(window.JP);
