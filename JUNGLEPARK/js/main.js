/* ==========================================================================
   Jungle Park: THE GAME. Builds the park from js/layout.js, then runs Meenu,
   the camera, the controls, the stars, the music and the scorecard.

   Controls (for her):
     arrow keys / W A S D   walk. Park view: the up arrow walks "into" the screen.
                            Meenu's view: up = forward, left/right = turn, down = step back
     click the ground       walk there
     click a bubble or a thing (slide, swing, bench...)   go and play on it
     Space / Enter          play on whatever is close, or jump
     V or the eyes button   switch between park view and Meenu's view
     any other key          Meenu waves and says hi
   Mouse wheel zooms the camera (for grown-ups).
   ========================================================================== */
(function () {
  'use strict';
  const JP = window.JP;
  const { V, M } = JP;
  const CFG = JP.CONFIG;
  const LAYOUT = JP.LAYOUT;
  const rad = d => (d * Math.PI) / 180;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ------------------------------------------------------------------------
   * Shared library: key safety, Home button, parent panel, session, scorecard
   * ---------------------------------------------------------------------- */
  let running = true;
  BG.init({
    game: 'JUNGLEPARK',
    maxLevel: 0,
    extraSettings: [
      { key: 'walkSpeed', label: 'Walking speed (%)', type: 'range', min: 50, max: 200, step: 10, value: 100 },
      { key: 'view', label: 'Camera at the start', type: 'select', value: CFG.camera.startView,
        options: [{ value: 'park', label: 'Park view (behind and above her)' }, { value: 'pov', label: "Meenu's view (close behind her)" }],
        onChange: v => setView(v, true) },
      { key: 'camDistance', label: 'Camera distance (meters)', type: 'range', min: CFG.camera.minDistance, max: CFG.camera.maxDistance, step: 0.5, value: CFG.camera.distance, onChange: v => { camDist = Number(v); } },
      { key: 'interact', label: 'Rides wait for button presses (off = they play by themselves)', type: 'checkbox', value: CFG.interact.on, onChange: v => { meenuInput.auto = !v; } },
      { key: 'shopPay', label: 'Shop', type: 'select', value: CFG.shop.pay,
        options: [{ value: 'stars', label: 'Treats cost her stars ⭐ (taken off her score)' }, { value: 'free', label: 'Free (pretend coins)' }],
        onChange: v => { CFG.shop.pay = v; } },
      { key: 'gameSpot', label: 'Where the globe stands', type: 'select', value: CFG.gameSpot,
        options: [{ value: 'flags', label: 'Flag game: find the flag, up the flag pole it goes' }, { value: 'globe', label: 'Globe game: spin it and find the country' }, { value: 'off', label: 'Nothing (an empty spot)' }],
        onChange: v => setSpot(v) },
      { key: 'poolSpot', label: 'Where the splash pool stands', type: 'select', value: CFG.poolSpot,
        options: [{ value: 'bigSlide', label: 'Giant slide: a huge pink twisty slide with gray stairs' }, { value: 'pool', label: 'Splash pool' }, { value: 'off', label: 'Nothing (an empty spot)' }],
        onChange: v => setSpotOf(poolSpot, v) },
      // a tick box for each thing in the park that can be switched off (config toggles), to make it less busy
      ...(CFG.toggles || []).map(t => ({ key: 'show_' + t.key, label: 'Show ' + t.label, type: 'checkbox', value: true,
        onChange: v => setGroup(t.key, v === true || v === 'true' || v === 1) })),
      { key: 'boardTopic', label: 'Whiteboard game topic', type: 'select', value: 'all',
        options: [{ value: 'all', label: 'Mixed: a random topic for every question' }, { value: 'turns', label: 'Take turns: a few pictures from each topic, then the next' }]
          .concat((CFG.board.order || []).map(k => ({ value: k, label: 'Only ' + ((CFG.board.topics[k] || {}).title || k).toLowerCase() }))) },
      { key: 'globeLevel', label: 'Globe game countries', type: 'select', value: CFG.globe.level,
        options: [{ value: 'all', label: 'All 58 countries' }, { value: 'big', label: 'Only the big, famous ones' }] },
      { key: 'timeOfDay', label: 'Time of day', type: 'select', value: CFG.daytime.start,
        options: [{ value: 'morning', label: 'Morning' }, { value: 'day', label: 'Day' }, { value: 'sunset', label: 'Sunset' }, { value: 'night', label: 'Night (lights on)' },
          { value: 'cycle', label: 'Goes round by itself' }, { value: 'clock', label: 'Same as the real clock' }],
        onChange: v => { if (daytime) { daytime.setMode(v); updateTodButton(); } } },
      { key: 'kidCount', label: 'Other children in the park', type: 'range', min: 0, max: 10, step: 1, value: CFG.kids.count, onChange: v => { if (kidsPark) kidsPark.setTarget(Number(v)); } },
      { key: 'music', label: 'Background music', type: 'checkbox', value: true },
      { key: 'azaan', label: 'Azaan from the mosque (after each round of the music)', type: 'checkbox', value: true },
      { key: 'autoTime', label: 'Time of day changes after each azaan (each round of the music)', type: 'checkbox', value: CFG.daytime.changeAfterAzaan },
      { key: 'musicVolume', label: 'Music volume (%)', type: 'range', min: 0, max: 100, step: 5, value: Math.round(CFG.sound.musicVolume * 100) },
      { key: 'chatter', label: 'How much the voice talks', type: 'select', value: String((CFG.voice || {}).chatter !== undefined ? CFG.voice.chatter : 0.7),
        options: [{ value: '1', label: 'A lot: every fun line ("Yay!", "Wheee!", "Yum yum!")' }, { value: '0.7', label: 'Less: about 7 in 10 fun lines' },
          { value: '0.35', label: 'A little: about 1 in 3 fun lines' }, { value: '0', label: 'Only what she needs (questions, names, counting, which key)' }] },
      { key: 'markers', label: 'Bubbles above things to play on', type: 'checkbox', value: CFG.markers.show },
      { key: 'starCount', label: 'Stars to collect', type: 'range', min: 0, max: 20, step: 1, value: CFG.stars.count, onChange: () => makeStars() },
    ],
    onIdle,
    onSessionEnd: () => { running = false; },
  });

  CFG.shop.pay = BG.setting('shopPay', CFG.shop.pay) === 'free' ? 'free' : 'stars'; // the price tags on the counter are drawn with it

  BG.score.setup({
    icon: '⭐',
    unit: 'stars',
    stars: CFG.scoreStars,
    say: n => `You got ${n} stars at the park today! Wow!`,
    card: scorecard,
  });

  /* ------------------------------------------------------------------------
   * Page and renderer
   * ---------------------------------------------------------------------- */
  const canvas = document.getElementById('view');
  const faceEl = document.getElementById('face');
  const markerLayer = document.getElementById('markers');
  const welcomeEl = document.getElementById('welcome');
  let renderer;
  try {
    renderer = new JP.Renderer(canvas, CFG.world.pixelRatioMax);
  } catch (e) {
    document.getElementById('nogl').hidden = false;
    console.error(e);
    return;
  }
  const cam = new JP.Camera();
  cam.fov = CFG.camera.fov;
  let camDist = Number(BG.setting('camDistance', CFG.camera.distance));

  const sun = (() => {
    const az = rad(CFG.world.sunAzimuth), el = rad(CFG.world.sunElevation);
    return V.norm([Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]);
  })();
  const env = {
    sunDir: sun,
    sunCol: JP.rgb(CFG.world.sunColor).map(v => v * CFG.world.sunStrength),
    skyCol: JP.rgb(CFG.world.skyLight).map(v => v * CFG.world.skyStrength),
    groundCol: JP.rgb(CFG.world.groundLight).map(v => v * CFG.world.groundStrength),
    fogCol: JP.rgb(CFG.world.skyHorizon),
    fog: [CFG.world.fogStart, CFG.world.fogEnd],
    clear: JP.rgb(CFG.world.skyHorizon),
  };

  /* ------------------------------------------------------------------------
   * Build the park from the layout
   * ---------------------------------------------------------------------- */
  const world = { circles: [], boxes: [], bumps: [], activities: [], dynamics: [], tramps: [], triggers: [], track: null, columns: [], paints: [], shadows: [], lamps: [], roofs: [], people: [], shortcuts: [] };
  const statics = new JP.Builder();
  const fabrics = new JP.Builder(); // shade sails: sunlight shines through them
  const tentEdges = new JP.Builder(); // the sails' hems (hidden with the sails in the top-down car view)
  const glows = new JP.Builder();   // lamp bulbs: light up at night
  const windowsB = new JP.Builder(); // windows: warm light at night
  let daytime = null;               // times of day (made below)
  const texturedGroups = {};
  const toGround = p => [p[0] - (sun[0] / sun[1]) * p[1], p[2] - (sun[2] / sun[1]) * p[1]];
  function hull(points) {
    const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [], upper = [];
    pts.forEach(p => { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
    pts.slice().reverse().forEach(p => { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); });
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }
  const ctx = {
    b: statics,
    fabric: fabrics,
    tent: tentEdges,
    glow: glows,
    track: () => world.track,
    // race shortcuts (dirt paths): faster than grass, slower than the track
    shortcut: (points, width) => world.shortcuts.push({ points, width }),
    // a grown-up who stands somewhere (the shopkeeper): a Kid with a bigger size
    person: (look, pos, heading) => { const k = new JP.Kid(renderer, look); k.pos = pos.slice(); k.heading = heading; k.wave = 0; world.people.push(k); return k; },
    roof: corners => world.roofs.push(corners.map(p => p.slice())), // sails the camera must stay under
    windows: windowsB,
    // a night light. live: false = only a glow on the ground (no live lighting), for the many small fence lamps
    lamp: (x, y, z, reach, o) => world.lamps.push({ x, y, z, reach, live: !(o && o.live === false) }),
    sun,
    solidCircle: (x, z, r) => world.circles.push({ x, z, r }),
    solidBox: (c, w, d, rot) => world.boxes.push({ x: c[0], z: c[1], hw: w / 2, hd: d / 2, c: Math.cos(rot || 0), s: Math.sin(rot || 0) }),
    bump: (x, z, r, h, shape) => world.bumps.push({ x, z, r, h, shape }),
    activity: def => world.activities.push(def),
    dynamic: (builder, update, opts) => { const mesh = renderer.mesh(builder, opts); world.dynamics.push({ mesh, update }); return mesh; },
    textured: (key, makeCanvas, opts) => (texturedGroups[key] || (texturedGroups[key] = { b: new JP.Builder(), makeCanvas, opts: opts || {} })).b,
    paint: (layer, fn) => world.paints.push({ layer, fn }),
    shadowPoly: (pts3, a) => world.shadows.push({ kind: 'poly', pts: pts3.map(toGround), a: a || 1 }),
    shadowBox: (c3, w, d, rot, h) => {
      const cs = Math.cos(rot), sn = Math.sin(rot);
      const pts = [];
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
        const lx = (sx * w) / 2, lz = (sz * d) / 2;
        const x = c3[0] + cs * lx + sn * lz, z = c3[2] - sn * lx + cs * lz;
        pts.push([x, z], toGround([x, h, z]));
      });
      world.shadows.push({ kind: 'poly', pts: hull(pts), a: 1 });
    },
    shadowLine: (x, z, h, w) => world.shadows.push({ kind: 'line', a0: [x, z], a1: toGround([x, h, z]), w }),
    shadowBlob: (x, z, rx, rz, a) => world.shadows.push({ kind: 'blob', x, z, rx, rz, a: a || 1 }),
    column: (x, z, h) => {
      const c = world.columns.find(k => Math.hypot(k.x - x, k.z - z) < 0.8);
      if (c) c.h = Math.max(c.h, h); else world.columns.push({ x, z, h });
    },
    setTrack: t => { world.track = t; },
    trampoline: t => world.tramps.push(t),
    trigger: t => world.triggers.push(t),
  };

  /* ---------- spots where the parent picks what stands (parent panel) ----------
     gameSpot: the flag game, the globe game or nothing ("Where the globe stands").
     poolSpot: the giant slide or the splash pool ("Where the splash pool stands").
     Every choice is built here, each into its own pieces (mesh, bumps, moving parts, activities), and only
     the chosen one is shown, bumped into and played (setSpotOf). Their shadows are see-through discs, not
     painted on the ground, so they can go too. */
  const SPOTS = {
    gameSpot: { type: 'gameSpot', models: { flags: 'flagPole', globe: 'globe' } },
    poolSpot: { type: 'poolSpot', models: { bigSlide: 'bigSlide', pool: 'pool' } },
  };
  /* ---------- things the parent can switch off (parent panel "Show ...", config toggles) ----------
     Each group is built with its own ctx: its own pieces of the big meshes (merged back into them when a
     group is switched: parkMeshes), and everything else it makes is marked with the group, so a group
     that's off isn't bumped into (off), played on (its activities leave world.activities), lit, shaded
     or painted on the ground (paintGround / paintLightPools skip it). */
  const GROUPS = {}, groupOfType = {};
  const SHOW = key => !GROUPS[key] || GROUPS[key].on;
  const offGroup = x => !!(x && x.group && !x.group.on); // something (a shadow, a lamp, a paint...) of a group that's off
  (CFG.toggles || []).forEach(t => {
    const g = GROUPS[t.key] = { key: t.key, label: t.label, on: BG.setting('show_' + t.key, true) !== false,
      parts: { statics: new JP.Builder(), fabric: new JP.Builder(), tent: new JP.Builder(), glow: new JP.Builder(), windows: new JP.Builder() },
      tex: {}, solids: [], defs: [], people: [] };
    const tag = (list, n) => { for (let i = list.length - n; i < list.length; i++) if (list[i]) list[i].group = g; };
    const after = (list, fn) => (...a) => { const n = list.length; const r = fn(...a); tag(list, list.length - n); return r; };
    g.ctx = Object.assign({}, ctx, {
      b: g.parts.statics, fabric: g.parts.fabric, tent: g.parts.tent, glow: g.parts.glow, windows: g.parts.windows,
      textured: (key, makeCanvas, opts) => { ctx.textured(key, makeCanvas, opts); return g.tex[key] || (g.tex[key] = new JP.Builder()); },
      solidCircle: (x, z, r) => { const c = { x, z, r, off: !g.on }; world.circles.push(c); g.solids.push(c); },
      solidBox: (c, w, d, rot) => { const q = { x: c[0], z: c[1], hw: w / 2, hd: d / 2, c: Math.cos(rot || 0), s: Math.sin(rot || 0), off: !g.on }; world.boxes.push(q); g.solids.push(q); },
      bump: (x, z, r, h, shape) => { const q = { x, z, r, h, shape, off: !g.on }; world.bumps.push(q); g.solids.push(q); },
      activity: def => { def.group = g; g.defs.push(def); world.activities.push(def); }, // (all in for now; syncGroup takes them out)
      dynamic: (builder, update, opts) => {
        const mesh = renderer.mesh(builder, opts);
        world.dynamics.push({ mesh, group: g, update: (dt, t, m) => { if (!g.on) { m.visible = false; m.hiddenByGroup = true; return; } if (m.hiddenByGroup) { m.visible = true; m.hiddenByGroup = false; } update(dt, t, m); } });
        return mesh;
      },
      person: (look, pos, heading) => { const k = ctx.person(look, pos, heading); k.group = g; g.people.push(k); return k; },
      paint: (layer, fn) => world.paints.push({ layer, fn, group: g }),
      shadowPoly: after(world.shadows, ctx.shadowPoly), shadowBox: after(world.shadows, ctx.shadowBox),
      shadowLine: after(world.shadows, ctx.shadowLine), shadowBlob: after(world.shadows, ctx.shadowBlob),
      lamp: after(world.lamps, ctx.lamp),
      roof: after(world.roofs, ctx.roof),
      trampoline: t => { t.group = g; world.tramps.push(t); },
      trigger: t => { t.group = g; world.triggers.push(t); },
      column: (x, z, h) => { ctx.column(x, z, h); const c = world.columns.find(k => Math.hypot(k.x - x, k.z - z) < 0.8); if (c && !c.group) c.group = g; },
    });
    (t.types || []).forEach(ty => { groupOfType[ty] = g; });
  });
  LAYOUT.objects.forEach(o => {
    if (SPOTS[o.type]) return; // built below
    const build = JP.MODELS[o.type];
    if (!build) { console.warn('Jungle Park: no builder for', o.type); return; }
    const g = groupOfType[o.type];
    try { build(o, g ? g.ctx : ctx); } catch (e) { console.error('Jungle Park: could not build', o.type, e); }
  });
  world.columns.forEach(c => {
    const cx = c.group ? c.group.ctx : ctx; // (the sails' white poles go with the sails)
    JP.buildColumn(cx.b, c.x, c.z, c.h, cx.glow); // each sail column has a ring lamp
    cx.lamp(c.x, c.h * 0.7, c.z, CFG.daytime.columnLampReach);
    cx.solidCircle(c.x, c.z, 0.28);
    cx.shadowLine(c.x, c.z, c.h, 0.4);
  });

  Object.keys(SPOTS).forEach(key => {
    const S = SPOTS[key];
    Object.assign(S, { key, now: 'off', parts: {}, defs: [] });
    LAYOUT.objects.filter(o => o.type === S.type).forEach(o => {
      Object.keys(S.models).forEach(v => {
        const part = S.parts[v] = { b: new JP.Builder(), shade: new JP.Builder(), solids: [], defs: [], mesh: null, shadeMesh: null, on: false };
        const sub = Object.assign({}, ctx, {
          b: part.b,
          solidCircle: (x, z, r) => { const c = { x, z, r, off: true }; world.circles.push(c); part.solids.push(c); },
          solidBox: (c, w, d, rot) => { const q = { x: c[0], z: c[1], hw: w / 2, hd: d / 2, c: Math.cos(rot || 0), s: Math.sin(rot || 0), off: true }; world.boxes.push(q); part.solids.push(q); },
          activity: def => { part.defs.push(def); S.defs.push(def); },
          // moving parts (the pool's water) only show while it's the chosen one
          dynamic: (builder, update, opts) => {
            const mesh = renderer.mesh(builder, opts);
            world.dynamics.push({ mesh, update: (dt, t, m) => { if (!part.on) { m.visible = false; return; } m.visible = true; update(dt, t, m); } });
            return mesh;
          },
          shadowBlob: (x, z, rx, rz) => part.shade.push().translate(x, 0.02, z).scale(rx, 1, rz).disc(1, '#000000', { seg: 28 }).pop(),
          shadowPoly: () => {}, shadowBox: () => {}, shadowLine: () => {}, paint: () => {}, lamp: () => {},
        });
        try { JP.MODELS[S.models[v]](Object.assign({}, o, { type: S.models[v] }), sub); } catch (e) { console.error('Jungle Park: could not build', v, e); }
        part.mesh = renderer.mesh(part.b);
        part.shadeMesh = renderer.mesh(part.shade, { unlit: true, transparent: true, depthWrite: false, alpha: 0.2 });
      });
    });
  });
  const spot = SPOTS.gameSpot, poolSpot = SPOTS.poolSpot;
  /** Show (and play) one of a spot's choices ('off' = nothing there). */
  function setSpotOf(S, v, quiet) {
    v = S.parts[v] ? v : 'off';
    if (!quiet) {
      // anyone playing there gets off (on the ground next to it)
      if (runner.def && S.defs.indexOf(runner.def) >= 0) runner.leave();
      if (kidsPark) kidsPark.list.forEach(e => { if (e.runner && e.runner.def && S.defs.indexOf(e.runner.def) >= 0) e.runner.leave(); });
      if (S === spot) flagGames.forEach(f => f.reset());
    }
    S.now = v;
    Object.keys(S.parts).forEach(k => {
      const part = S.parts[k], on = k === v;
      part.on = on;
      part.solids.forEach(c => { c.off = !on; });
      part.defs.forEach(d => {
        const i = world.activities.indexOf(d);
        if (on && i < 0) world.activities.push(d);
        else if (!on && i >= 0) world.activities.splice(i, 1);
      });
    });
    if (!quiet) { buildMarkers(); BG.sfx.pop(); }
  }
  const setSpot = (v, quiet) => setSpotOf(spot, v, quiet);
  /** A switchable group's bumps and activities follow its on/off (see GROUPS above). */
  function syncGroup(g) {
    g.solids.forEach(c => { c.off = !g.on; });
    g.defs.forEach(d => {
      d.off = !g.on;
      const i = world.activities.indexOf(d);
      if (g.on && i < 0) world.activities.push(d);
      else if (!g.on && i >= 0) world.activities.splice(i, 1);
    });
  }
  /** The parent panel's "Show ..." tick boxes: switch a group on or off, straight away. */
  function setGroup(key, on) {
    const g = GROUPS[key];
    on = !!on;
    if (!g || g.on === on) return;
    if (!on) { // anyone on it gets off (on the ground next to it)
      if (runner.def && (g.defs.indexOf(runner.def) >= 0 || (key === 'cats' && runner.def.kind === 'pet'))) runner.leave();
      if (kidsPark) kidsPark.list.forEach(e => { if (e.runner && e.runner.def && g.defs.indexOf(e.runner.def) >= 0) e.runner.leave(); });
      if (key === 'blocks' && blocks.held) dropBlock();
      if (key === 'whiteboard') boardGames.forEach(o => o.reset());
    }
    g.on = on;
    syncGroup(g);
    rebuildPark();
    buildMarkers();
    BG.sfx.pop();
  }
  setSpot(BG.setting('gameSpot', CFG.gameSpot), true);
  setSpotOf(poolSpot, BG.setting('poolSpot', CFG.poolSpot), true);

  /* ---------- ground pictures ---------- */
  const park = LAYOUT.park;
  const groundArea = { x0: -32, z0: -32, size: 64 };
  let groundShadowCanvas = null;
  function paintGround() {
    const S = CFG.world.groundTexturePixelsPerMeter;
    const px = Math.min(4096, Math.pow(2, Math.ceil(Math.log2(groundArea.size * S))));
    const s = px / groundArea.size;
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const g = cv.getContext('2d');
    const P = (x, z) => [(x - groundArea.x0) * s, (z - groundArea.z0) * s];
    // artificial grass with mowing stripes and speckles
    g.fillStyle = '#5bb446'; g.fillRect(0, 0, px, px);
    for (let x = 0; x < groundArea.size; x += 4) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(x * s, 0, 2 * s, px); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(20,70,20,0.10)' : 'rgba(200,255,160,0.08)'; g.fillRect(Math.random() * px, Math.random() * px, 2, 2); }
    // sidewalk outside the fence
    g.beginPath();
    g.rect(0, 0, px, px);
    const [a0, a1] = [P(park.minX - 0.4, park.minZ - 0.4), P(park.maxX + 0.4, park.maxZ + 0.4)];
    g.rect(a0[0], a0[1], a1[0] - a0[0], a1[1] - a0[1]);
    g.fillStyle = '#d9d2c4'; g.fill('evenodd');
    world.paints.slice().sort((p, q) => p.layer - q.layer).forEach(p => { if (offGroup(p)) return; g.save(); try { p.fn(g, P, s); } catch (e) { console.error(e); } g.restore(); });
    // soft shadows from the sun
    const sh = document.createElement('canvas');
    sh.width = sh.height = px;
    const h = sh.getContext('2d');
    h.fillStyle = '#000'; h.strokeStyle = '#000'; h.lineCap = 'round';
    world.shadows.forEach(o => {
      if (offGroup(o)) return; // (switched off in the parent panel)
      h.globalAlpha = Math.min(1, o.a);
      if (o.kind === 'poly') { h.beginPath(); o.pts.forEach((p, i) => { const q = P(p[0], p[1]); i ? h.lineTo(q[0], q[1]) : h.moveTo(q[0], q[1]); }); h.closePath(); h.fill(); }
      else if (o.kind === 'line') { const a = P(o.a0[0], o.a0[1]), b = P(o.a1[0], o.a1[1]); h.lineWidth = o.w * s; h.beginPath(); h.moveTo(a[0], a[1]); h.lineTo(b[0], b[1]); h.stroke(); }
      else { const c = P(o.x, o.z); h.beginPath(); h.ellipse(c[0], c[1], o.rx * s, o.rz * s, 0, 0, Math.PI * 2); h.fill(); }
    });
    // the shadows get their own see-through picture laid over the ground, so they can fade at night
    const soft = document.createElement('canvas');
    soft.width = soft.height = px;
    const q = soft.getContext('2d');
    q.filter = `blur(${Math.round(s * 0.18)}px)`;
    q.drawImage(sh, 0, 0);
    groundShadowCanvas = soft;
    return cv;
  }
  function paintLightPools() {
    const D = CFG.daytime;
    const px = Math.pow(2, Math.ceil(Math.log2(groundArea.size * D.poolPixelsPerMeter)));
    const s = px / groundArea.size;
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const g = cv.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    const c = JP.rgb(D.lampColor).map(v => Math.round(v * 255)).join(',');
    world.lamps.forEach(l => {
      if (offGroup(l)) return;
      const r = Math.max(1.2, Math.min(l.reach * 0.62, l.y * 1.7 + 1)) * s; // higher lamps make wider pools
      const x = (l.x - groundArea.x0) * s, y = (l.z - groundArea.z0) * s;
      const k = l.live ? 0.6 : 0.45;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${c},${k})`);
      grad.addColorStop(0.4, `rgba(${c},${k * 0.55})`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    });
    return cv;
  }
  function paintOuterGround() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1024;
    const g = cv.getContext('2d');
    const size = 320, s = 1024 / size, P = (x, z) => [(x + size / 2) * s, (z + size / 2) * s];
    g.fillStyle = '#e4d8bd'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 4000; i++) { g.fillStyle = 'rgba(150,120,80,0.08)'; g.fillRect(Math.random() * 1024, Math.random() * 1024, 3, 3); }
    // roads around the park
    g.strokeStyle = '#5d6168'; g.lineWidth = 8 * s;
    const r0 = P(-38, -36), r1 = P(38, 46);
    g.strokeRect(r0[0], r0[1], r1[0] - r0[0], r1[1] - r0[1]);
    g.setLineDash([2 * s, 2 * s]); g.strokeStyle = '#f2e9c9'; g.lineWidth = 0.25 * s;
    g.strokeRect(r0[0], r0[1], r1[0] - r0[0], r1[1] - r0[1]);
    g.setLineDash([]);
    const q0 = P(groundArea.x0, groundArea.z0);
    g.fillStyle = '#d9d2c4'; g.fillRect(q0[0], q0[1], groundArea.size * s, groundArea.size * s);
    return cv;
  }

  function skyBuilder(top, hor) {
    const skyB = new JP.Builder();
    skyB.sphere({ r: 380, seg: 24, rings: 14, colorAt: y => { const t = Math.pow(Math.max(0, y / 380), 0.55); return [hor[0] + (top[0] - hor[0]) * t, hor[1] + (top[1] - hor[1]) * t, hor[2] + (top[2] - hor[2]) * t]; } });
    return skyB;
  }
  const meshes = { sky: null, clouds: null, outer: null, inner: null, statics: null, fabrics: null, textured: [], shadows: null, pools: null, glow: null, windows: null, nightSky: null, moon: null, halo: null };
  /** One of the park's big meshes ('statics', 'fabric', 'tent', 'glow', 'windows', or a textured group's key):
      what's always there plus each switchable group that's on, in one piece ({ data, vertexCount }, for the renderer). */
  const BASE_PARTS = { statics, fabric: fabrics, tent: tentEdges, glow: glows, windows: windowsB };
  function parkPart(part, texKey) {
    const list = [texKey ? texturedGroups[texKey].b : BASE_PARTS[part]];
    Object.values(GROUPS).forEach(g => { if (!g.on) return; const b = texKey ? g.tex[texKey] : g.parts[part]; if (b) list.push(b); });
    let n = 0;
    list.forEach(b => { n += b.data.length; });
    const data = new Float32Array(n);
    let o = 0;
    list.forEach(b => { data.set(b.data, o); o += b.data.length; });
    return { data, vertexCount: n / 11 };
  }
  /** A group was switched: the big meshes again, and the ground (paint, shadows) and the lamps' pools of light. */
  function rebuildPark() {
    renderer.reshape(meshes.statics, parkPart('statics'));
    renderer.reshape(meshes.fabrics, parkPart('fabric'));
    renderer.reshape(meshes.tentEdges, parkPart('tent'));
    renderer.reshape(meshes.glow, parkPart('glow'));
    renderer.reshape(meshes.windows, parkPart('windows'));
    Object.keys(texturedGroups).forEach(key => { const t = texturedGroups[key]; if (t.mesh) renderer.reshape(t.mesh, parkPart(null, key)); });
    renderer.updateTexture(meshes.inner.texture, paintGround());
    renderer.updateTexture(meshes.shadows.texture, groundShadowCanvas);
    renderer.updateTexture(meshes.pools.texture, paintLightPools());
  }
  (function buildMeshes() {
    const outerB = new JP.Builder();
    outerB.plane(320, 320, '#ffffff', -0.03);
    meshes.outer = renderer.mesh(outerB, { texture: renderer.texture(paintOuterGround()) });
    const innerB = new JP.Builder();
    innerB.translate(groundArea.x0 + groundArea.size / 2, 0, groundArea.z0 + groundArea.size / 2).plane(groundArea.size, groundArea.size, '#ffffff', 0);
    meshes.inner = renderer.mesh(innerB, { texture: renderer.texture(paintGround()) });
    const shadowB = new JP.Builder();
    shadowB.translate(groundArea.x0 + groundArea.size / 2, 0, groundArea.z0 + groundArea.size / 2).plane(groundArea.size, groundArea.size, '#ffffff', 0.02);
    meshes.shadows = renderer.mesh(shadowB, { texture: renderer.texture(groundShadowCanvas), unlit: true, transparent: true, depthWrite: false, alpha: CFG.world.shadowStrength });
    meshes.glow = renderer.mesh(parkPart('glow'));
    // every lamp's pool of light painted into one picture laid over the ground (cheap, so all lamps glow at once)
    const poolB = new JP.Builder();
    poolB.translate(groundArea.x0 + groundArea.size / 2, 0, groundArea.z0 + groundArea.size / 2).plane(groundArea.size, groundArea.size, '#ffffff', 0.03);
    meshes.pools = renderer.mesh(poolB, { texture: renderer.texture(paintLightPools()), unlit: true, transparent: true, additive: true, depthWrite: false, noFog: true, alpha: 0, visible: false });
    meshes.windows = renderer.mesh(parkPart('windows'));
    meshes.statics = renderer.mesh(parkPart('statics'));
    meshes.fabrics = renderer.mesh(parkPart('fabric'), { through: CFG.world.sailGlow });
    meshes.tentEdges = renderer.mesh(parkPart('tent'));
    Object.keys(texturedGroups).forEach(key => {
      const t = texturedGroups[key];
      const m = t.mesh = renderer.mesh(parkPart(null, key), { texture: renderer.texture(t.makeCanvas(), t.opts), alphaTest: t.opts.alphaTest || 0 });
      meshes.textured.push(m);
    });
    // sky dome with a gradient, and soft clouds
    meshes.sky = renderer.mesh(skyBuilder(JP.rgb(CFG.world.skyTop), JP.rgb(CFG.world.skyHorizon)), { unlit: true, noFog: true });
    // night sky: stars and the moon (they fade in at night)
    const starsB = new JP.Builder();
    for (let i = 0; i < 520; i++) {
      const a = Math.random() * Math.PI * 2, el = Math.asin(rand(0.12, 1));
      const d = [Math.cos(el) * Math.sin(a), Math.sin(el), Math.cos(el) * Math.cos(a)];
      const c = V.mul(d, 360);
      const u = V.norm(V.cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = V.cross(d, u);
      const r = rand(0.7, 1.9);
      const col = Math.random() < 0.2 ? '#cfe0ff' : Math.random() < 0.1 ? '#ffe9b0' : '#ffffff';
      starsB.tri(V.add(c, V.mul(u, r)), V.add(c, V.add(V.mul(u, -r * 0.5), V.mul(w, r * 0.87))), V.add(c, V.add(V.mul(u, -r * 0.5), V.mul(w, -r * 0.87))), col);
    }
    meshes.nightSky = renderer.mesh(starsB, { unlit: true, noFog: true, transparent: true, depthWrite: false, alpha: 0, visible: false });
    const night = CFG.daytime.times.night;
    const az = rad(night.sunAzimuth + 25), el = rad(night.sunElevation + 6);
    const md = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
    const disc = (r, col) => {
      const B = new JP.Builder();
      const c = V.mul(md, 340);
      const u = V.norm(V.cross(md, [0, 1, 0])), w = V.cross(md, u);
      for (let i = 0; i < 24; i++) {
        const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
        B.tri(c, V.add(c, V.add(V.mul(u, Math.cos(a0) * r), V.mul(w, Math.sin(a0) * r))), V.add(c, V.add(V.mul(u, Math.cos(a1) * r), V.mul(w, Math.sin(a1) * r))), col);
      }
      return B;
    };
    meshes.halo = renderer.mesh(disc(30, '#c9d6ff'), { unlit: true, noFog: true, transparent: true, depthWrite: false, alpha: 0, visible: false });
    meshes.moon = renderer.mesh(disc(11, '#fff8de'), { unlit: true, noFog: true, transparent: true, depthWrite: false, alpha: 0, visible: false });
    const cloudB = new JP.Builder();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rand(-0.15, 0.15), d = rand(170, 280), y = rand(55, 95);
      for (let k = 0; k < 5; k++) {
        cloudB.push().translate(Math.sin(a) * d + rand(-14, 14), y + rand(-3, 3), -Math.cos(a) * d + rand(-8, 8)).scale(rand(9, 16), rand(3, 5), rand(7, 11))
          .sphere({ r: 1, seg: 10, rings: 6, colorAt: yy => (yy > 0 ? [1, 1, 1] : [0.86, 0.9, 0.96]) }).pop();
      }
    }
    meshes.clouds = renderer.mesh(cloudB, { unlit: true, noFog: true });
  })();

  /* ------------------------------------------------------------------------
   * Meenu, the target ring, the stars
   * ---------------------------------------------------------------------- */
  const meenu = new JP.Meenu(renderer, CFG.meenu, faceEl);
  meenu.pos = [LAYOUT.start.x, 0, LAYOUT.start.z];
  meenu.heading = rad(LAYOUT.start.heading);

  const ringB = new JP.Builder();
  ringB.disc(0.5, '#ffffff', { inner: 0.36, seg: 28, y: 0 });
  const ring = renderer.mesh(ringB, { transparent: true, alpha: 0.75, unlit: true, depthWrite: false, visible: false });

  const starB = new JP.Builder();
  starB.extrude(JP.starShape(0.25, 0.48), 0.08, '#ffd23f', { sides: '#f4b400' });
  const starBase = renderer.mesh(starB, { emissive: [0.32, 0.26, 0.0] });
  let stars = [];
  function makeStars() {
    const n = Number(BG.setting('starCount', CFG.stars.count));
    stars = [];
    for (let i = 0; i < n; i++) { const s = { mesh: Object.assign({}, starBase, { model: M.ident() }), active: true, respawn: 0, x: 0, y: 0, z: 0, spin: rand(0, 6) }; placeStar(s); stars.push(s); }
  }

  /* ------------------------------------------------------------------------
   * Walking: bumping into things, hills, the track
   * ---------------------------------------------------------------------- */
  const WB = LAYOUT.walkBounds;
  function collide(x, z, r) {
    for (const c of world.circles) {
      if (c.off) continue; // a game at the globe spot that isn't there now
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), min = r + c.r;
      if (d < min && d > 1e-6) { x = c.x + (dx / d) * min; z = c.z + (dz / d) * min; }
    }
    for (const b of world.boxes) {
      if (b.off) continue;
      const dx = x - b.x, dz = z - b.z;
      let lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz;
      const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
      const ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz);
      if (d >= r) continue;
      if (d < 1e-6) {
        if (b.hw - Math.abs(lx) < b.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (b.hw + r);
        else lz = Math.sign(lz || 1) * (b.hd + r);
      } else { lx = qx + (ox / d) * r; lz = qz + (oz / d) * r; }
      x = b.x + b.c * lx + b.s * lz;
      z = b.z - b.s * lx + b.c * lz;
    }
    return [Math.max(WB.minX, Math.min(WB.maxX, x)), Math.max(WB.minZ, Math.min(WB.maxZ, z))];
  }
  function groundY(x, z) {
    let y = 0;
    for (const b of world.bumps) {
      if (b.off) continue;
      const d = Math.hypot(x - b.x, z - b.z);
      if (d >= b.r) continue;
      const h = b.shape === 'cone' ? b.h * (1 - d / b.r) : b.h * Math.sqrt(1 - (d / b.r) * (d / b.r));
      if (h > y) y = h;
    }
    return y;
  }
  function trackDistance(x, z) {
    const t = world.track;
    if (!t) return Infinity;
    const qx = Math.abs(x - t.cx) - (t.hw - t.r), qz = Math.abs(z - t.cz) - (t.hd - t.r);
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - t.r;
  }
  const onTrack = (x, z) => world.track && Math.abs(trackDistance(x, z)) < world.track.w / 2;
  function onShortcut(x, z) {
    return world.shortcuts.some(sc => {
      for (let i = 0; i < sc.points.length - 1; i++) {
        const a = sc.points[i], b = sc.points[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
        if (Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u) < sc.width / 2) return true;
      }
      return false;
    });
  }
  const speedScale = () => Number(BG.setting('walkSpeed', 100)) / 100;
  let kidsPark = null; // the other children (js/kids.js), made once the park is built
  let extraObstacles = () => []; // the toy car and the big blocks (set up below)
  const notThroughKids = (x, z) => {
    let q = kidsPark ? kidsPark.pushOut(x, z, CFG.meenu.radius) : [x, z];
    extraObstacles().forEach(o => {
      const vx = q[0] - o.pos[0], vz = q[1] - o.pos[2], dd = Math.hypot(vx, vz), rr = o.r + CFG.meenu.radius;
      if (dd < rr && dd > 1e-4) q = [o.pos[0] + (vx / dd) * rr, o.pos[2] + (vz / dd) * rr];
    });
    return q;
  };

  let stepPhase = 0;
  function footstep(dt, speed) {
    if (!CFG.sound.footsteps) return;
    stepPhase += dt * speed * 1.6;
    if (stepPhase > 1) { stepPhase = 0; BG.beep(rand(150, 190), 0.05, { type: 'triangle', volume: 0.035 }); }
  }

  /** Move toward [x, z]; returns the distance still to go. Used by free walking and activities. */
  function walkToward(xz, dt, run) {
    const p = meenu.pos;
    const dx = xz[0] - p[0], dz = xz[1] - p[2], d = Math.hypot(dx, dz);
    if (d < 1e-3) return 0;
    const fast = run || onTrack(p[0], p[2]);
    const sp = (fast ? CFG.meenu.runSpeed : onShortcut(p[0], p[2]) ? CFG.meenu.runSpeed * CFG.race.shortcutSpeed : CFG.meenu.walkSpeed) * speedScale();
    const stepLen = Math.min(d, sp * dt);
    let [nx, nz] = collide(p[0] + (dx / d) * stepLen, p[2] + (dz / d) * stepLen, CFG.meenu.radius);
    [nx, nz] = collide(...notThroughKids(nx, nz), CFG.meenu.radius);
    meenu.pos = [nx, groundY(nx, nz), nz];
    meenu.turnTo(Math.atan2(dx, dz), dt);
    gait(sp, fast, dt);
    return Math.hypot(xz[0] - nx, xz[1] - nz);
  }
  /** Walk or run legs to match her speed, plus footsteps. */
  function gait(sp, fast, dt) {
    const run = fast || sp > CFG.meenu.runPoseAbove;
    meenu.state = run ? 'run' : 'walk';
    meenu.speed = run ? sp / 1.1 : sp / 1.6;
    footstep(dt, sp);
  }

  /** Meenu's view: up/down walk forward/back along where she faces, left/right turn her. */
  function povMove(dt) {
    let f = 0, turn = 0;
    keys.forEach(k => { const m = MOVE[k]; if (m === 'f') f++; if (m === 'b') f--; if (m === 'l') turn++; if (m === 'r') turn--; });
    f = Math.sign(f); turn = Math.sign(turn);
    const P = CFG.camera.pov;
    meenu.heading = JP.wrapAngle(meenu.heading + turn * rad(P.turnSpeed) * dt);
    if (!f) { meenu.state = 'walk'; meenu.speed = 0.6; return; } // little steps while turning on the spot
    const p = meenu.pos;
    const fast = f > 0 && onTrack(p[0], p[2]);
    const sp = (fast ? CFG.meenu.runSpeed : f > 0 && onShortcut(p[0], p[2]) ? CFG.meenu.runSpeed * CFG.race.shortcutSpeed : CFG.meenu.walkSpeed) * speedScale() * (f < 0 ? P.backSpeed : 1);
    let [nx, nz] = collide(p[0] + Math.sin(meenu.heading) * f * sp * dt, p[2] + Math.cos(meenu.heading) * f * sp * dt, CFG.meenu.radius);
    [nx, nz] = collide(...notThroughKids(nx, nz), CFG.meenu.radius);
    meenu.pos = [nx, groundY(nx, nz), nz];
    gait(sp, fast, dt);
  }

  /* ------------------------------------------------------------------------
   * Talking, sounds, music
   * ---------------------------------------------------------------------- */
  let talkUntil = 0;
  let talkPrio = 0;
  function say(text, prio, voice) { // voice: { pitch, rate } (the shopkeeper talks lower)
    prio = prio || 1;
    const now = performance.now();
    if (now < talkUntil && prio < talkPrio) return;
    talkPrio = prio;
    talkUntil = now + 1600;
    BG.speak(text, voice);
  }
  /** A line only for fun ("Yay!", "Wheee!", "Yum yum!"): said only part of the time (config voice.chatter,
      parent panel "How much the voice talks"). Questions, names, counting and what to press use say(). */
  function chat(text, prio, voice) {
    const c = Number(BG.setting('chatter', (CFG.voice && CFG.voice.chatter !== undefined) ? CFG.voice.chatter : 0.7));
    if (Math.random() < (isNaN(c) ? 0.7 : c)) say(text, prio, voice);
  }
  /** Said only the first time (this visit): the camera views' names. */
  const saidOnce = {};
  function sayOnce(key, text, prio) { if (saidOnce[key]) return; saidOnce[key] = true; say(text, prio); }
  /* The flag game calls out a country's name: nothing else talks over it and the music dips.
     Resolves when the voice has finished. */
  let calling = 0;
  function announce(text, voice) {
    talkPrio = 9;
    talkUntil = performance.now() + 8000;
    calling++;
    const done = () => { calling = Math.max(0, calling - 1); talkUntil = 0; talkPrio = 0; };
    return Promise.resolve(speakLoud(text, voice || CFG.flags.callVoice)).then(done, done);
  }
  /** Say a name out loud at full volume (the flag's country, the whiteboard's picture). BG.speak keeps to
      the parent's volume setting (0.8 unless changed), so this speaks itself, with the same voice BG picks.
      opts: { rate, pitch, volume (0..1, default 1) }. Resolves when it's said. */
  let loudUtterance = null; // keep a reference: Chrome skips the end event of a forgotten utterance
  function speakLoud(text, opts) {
    opts = opts || {};
    const S = window.speechSynthesis;
    const active = navigator.userActivation ? navigator.userActivation.hasBeenActive : true;
    if (!S || BG.muted || !active || !window.SpeechSynthesisUtterance) return BG.speak(text, opts); // (BG waits for her first key)
    return new Promise(resolve => {
      let finished = false;
      const finish = () => { if (finished) return; finished = true; clearTimeout(safety); resolve(); };
      const safety = setTimeout(finish, 2500 + String(text).split(/\s+/).length * 800);
      BG.stopSpeaking();
      const u = new SpeechSynthesisUtterance(String(text));
      const v = loudVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
      const VC = (BG.config && BG.config.voice) || {};
      u.rate = opts.rate || VC.rate || 0.85;
      u.pitch = opts.pitch || VC.pitch || 1.3;
      u.volume = Math.max(0, Math.min(1, opts.volume !== undefined ? opts.volume : 1));
      u.onend = finish; u.onerror = finish;
      loudUtterance = u;
      // (Chrome sometimes drops an utterance queued right after cancel(), so wait a moment)
      setTimeout(() => { try { S.resume(); S.speak(u); } catch (e) { finish(); } }, 70);
    });
  }
  /** The voice BG.speak uses: the parent's choice, else an offline English voice from BG's list. */
  function loudVoice() {
    let all = [];
    try { all = window.speechSynthesis.getVoices() || []; } catch (e) { return null; }
    if (!all.length) return null;
    let chosen = '';
    try { chosen = (JSON.parse(localStorage.getItem('babygames_settings') || '{}') || {}).voiceName || ''; } catch (e) { /* none */ }
    if (chosen) { const c = all.find(v => v.name === chosen); if (c) return c; }
    const english = all.filter(v => /^en/i.test(v.lang));
    const offline = english.filter(v => v.localService);
    const pool = offline.length ? offline : english.length ? english : all;
    for (const want of ((BG.config && BG.config.preferredVoices) || [])) {
      const v = pool.find(x => x.name.toLowerCase().includes(String(want).toLowerCase()));
      if (v) return v;
    }
    return pool[0];
  }
  /* A little playlist: each track plays to the end, then the next one. When the whole
     playlist has played (one "loop"), the azaan plays from the mosque, and when it
     finishes the time of day moves on (morning -> day -> sunset -> night) and the
     music starts again. No azaan (file missing, switched off, sound muted)? Then the
     time of day just moves on at the end of each loop. (Music switched off in the
     parent panel keeps playing silently, so the loops still count.) */
  const playlist = [].concat(CFG.sound.music || []).filter(Boolean);
  let trackNo = 0;
  let badTracks = 0;
  let musicBroken = !playlist.length; // no music file plays at all: a timer takes over (see updateAzaan)
  const music = new Audio(playlist[0] || '');
  music.volume = 0;
  music.loop = false;
  function nextTrack() {
    if (!playlist.length || !running) return;
    trackNo = (trackNo + 1) % playlist.length;
    music.src = playlist[trackNo];
    music.play().catch(() => {});
  }
  music.addEventListener('ended', () => {
    badTracks = 0;
    if (trackNo === playlist.length - 1) onMusicLoop(); else nextTrack();
  });
  music.addEventListener('error', () => { // a missing file is skipped
    if (++badTracks < playlist.length) nextTrack(); else musicBroken = true;
  });
  /** The whole playlist has played: the azaan, then the next time of day, then the music again. */
  let musicRounds = 0;
  function onMusicLoop() {
    musicRounds++;
    if (musicRounds < (CFG.sound.roundsBeforeAzaan || 1)) { nextTrack(); return; } // play the playlist again first
    musicRounds = 0;
    if (playAzaan('loop')) return; // when it finishes, afterAzaan() carries on
    afterAzaan('loop');
  }
  /** After the azaan (or instead of it): the time of day moves on; after a music loop the music starts again. */
  function afterAzaan(reason) {
    if ((reason === 'loop' || reason === 'timer') && CFG.daytime.changeAfterAzaan && BG.setting('autoTime', true)) advanceDaytime();
    if (reason === 'loop') nextTrack();
  }
  let audioStarted = false;
  function startAudio() {
    if (audioStarted || !playlist.length) return;
    audioStarted = true;
    music.play().catch(() => { audioStarted = false; });
  }
  function playFx(src) {
    if (BG.muted) return;
    const a = new Audio(src);
    a.volume = Math.max(0, Math.min(1, CFG.sound.effectsVolume * BG.volume));
    a.play().catch(() => {});
  }
  function updateMusic(dt) {
    let want = !running || BG.muted || !BG.setting('music', true) ? 0 : (Number(BG.setting('musicVolume', CFG.sound.musicVolume * 100)) / 100) * BG.volume;
    if (azaan.playing) want *= CFG.sound.azaan.musicWhilePlaying; // quiet while the azaan plays
    if (calling) want *= CFG.flags.musicWhileCalling;               // and while a flag's name is called out
    music.volume = Math.max(0, Math.min(1, music.volume + (want - music.volume) * Math.min(1, dt * 2)));
    updateAzaan(dt);
  }

  /* The azaan from the mosque next door (assets/sounds/azaan.mp3): now and then, and at sunset.
     It sounds further away the further she is from the mosque. A missing file is simply skipped. */
  const AZ = CFG.sound.azaan;
  const mosqueAt = (LAYOUT.objects.find(o => o.type === 'mosque') || { x: 0, z: -60 });
  const azaan = { el: null, ok: false, bad: false, playing: false, next: AZ.firstAfter, lastStart: -1e9, reason: '' };
  if (AZ && AZ.src) {
    const a = new Audio();
    a.preload = 'auto';
    a.addEventListener('canplaythrough', () => { azaan.ok = true; }, { once: true });
    a.addEventListener('error', () => { azaan.bad = true; }, { once: true });
    a.addEventListener('ended', () => { azaan.playing = false; afterAzaan(azaan.reason); });
    a.src = AZ.src;
    azaan.el = a;
  }
  function azaanVolume() {
    const dist = Math.hypot(meenu.pos[0] - mosqueAt.x, meenu.pos[2] - mosqueAt.z);
    const u = Math.max(0, Math.min(1, (dist - AZ.nearDistance) / Math.max(1, AZ.farDistance - AZ.nearDistance)));
    return AZ.volume * (1 - u * (1 - AZ.farVolume)) * BG.volume;
  }
  /** Play the azaan. reason: 'loop' (end of the music), 'timer' (no music), 'sunset'. Returns false if it can't play. */
  function playAzaan(reason) {
    if (!azaan.el || azaan.bad || !azaan.ok || azaan.playing || !audioStarted || !running) return false;
    if (!BG.setting('azaan', true) || BG.muted) return false;
    if (reason === 'sunset' && performance.now() - azaan.lastStart < 90000) return false; // not twice in a row
    azaan.lastStart = performance.now();
    azaan.reason = reason || '';
    azaan.el.currentTime = 0;
    azaan.el.volume = Math.min(1, azaanVolume());
    azaan.playing = true;
    azaan.el.play().catch(() => { azaan.playing = false; afterAzaan(azaan.reason); });
    return true;
  }
  function updateAzaan(dt) {
    if (!azaan.el || azaan.bad) return;
    if (azaan.playing) {
      const want = !running || BG.muted || !BG.setting('azaan', true) ? 0 : azaanVolume();
      azaan.el.volume = Math.max(0, Math.min(1, azaan.el.volume + (want - azaan.el.volume) * Math.min(1, dt * 1.5)));
      if (!running || !BG.setting('azaan', true)) { azaan.el.pause(); azaan.playing = false; if (running) afterAzaan(azaan.reason); }
      return;
    }
    // only when no music can play: a timer stands in for the music loops
    if (!musicBroken || !audioStarted || BG.isPaused()) return;
    azaan.next -= dt;
    if (azaan.next <= 0) {
      azaan.next = rand(AZ.every[0], AZ.every[1]);
      if (!playAzaan('timer')) afterAzaan('timer');
    }
  }

  /* ------------------------------------------------------------------------
   * Activities and rewards
   * ---------------------------------------------------------------------- */
  const game = {
    cfg: CFG, meenu, kid: meenu, npc: false, groundY, walkToward, say, chat, speedScale,
    input: null, // Meenu's keys (set below)
    fx: { beep: (...a) => BG.beep(...a), sfx: n => BG.sfx[n] && BG.sfx[n](), animal: n => BG.animalSound(n) },
    onWait: () => say("Let's wait for our turn!", 2),
    /** Something fun up on the green slide (bell, telescope, pole): a little star for the first time. */
    onFun(what) {
      if (BG.score.collect('places', what)) { const p = cam.project(meenu.headCenter); BG.score.add(1, p.x, p.y); BG.confetti(p.x, p.y, 25); }
    },
    /** Walk around up on a deck with the arrows (park view: like on the ground; Meenu's view: turn and walk). */
    deckMove(dt, area) {
      const sp = CFG.meenu.deckSpeed * speedScale();
      const p = meenu.pos;
      let nx = p[0], nz = p[2], moving = false;
      if (view === 'pov') {
        let f = 0, turn = 0;
        keys.forEach(k => { const m = MOVE[k]; if (m === 'f') f++; if (m === 'b') f--; if (m === 'l') turn++; if (m === 'r') turn--; });
        f = Math.sign(f); turn = Math.sign(turn);
        meenu.heading = JP.wrapAngle(meenu.heading + turn * rad(CFG.camera.pov.turnSpeed) * dt);
        if (f) { const k = sp * (f < 0 ? CFG.camera.pov.backSpeed : 1) * f * dt; nx += Math.sin(meenu.heading) * k; nz += Math.cos(meenu.heading) * k; moving = true; }
        else if (turn) { meenu.state = 'walk'; meenu.speed = 0.6; }
      } else {
        const dir = moveInput();
        if (dir) { nx += dir[0] * sp * dt; nz += dir[1] * sp * dt; meenu.turnTo(Math.atan2(dir[0], dir[1]), dt); moving = true; }
      }
      if (moving) {
        // stay on the deck: slide along its edges
        if (!JP.onDeck(area, nx, nz)) {
          // bumped a wall: if she's heading for a doorway (the bridge, the slide), steer her onto it
          const mx = nx - p[0], mz = nz - p[2], ml = Math.hypot(mx, mz) || 1;
          const steer = (area.links || [])
            .map(L => { const vx = L[0] - p[0], vz = L[2] - p[2], d = Math.hypot(vx, vz); return { d, ok: d > 0.04 && d < 2.2 && (vx * mx + vz * mz) / (d * ml) > -0.3, x: p[0] + (vx / Math.max(d, 1e-3)) * Math.min(ml, d), z: p[2] + (vz / Math.max(d, 1e-3)) * Math.min(ml, d) }; })
            .filter(c => c.ok && JP.onDeck(area, c.x, c.z))
            .sort((u, v) => u.d - v.d)[0];
          if (steer) { nx = steer.x; nz = steer.z; }
          else if (JP.onDeck(area, nx, p[2])) nz = p[2];
          else if (JP.onDeck(area, p[0], nz)) nx = p[0];
          else { nx = p[0]; nz = p[2]; }
        }
        // the wobbly bridge bounces a little under her feet
        const wob = area.rects.some(q => q.wobble && JP.onDeck({ rects: [q] }, nx, nz));
        meenu.pos = [nx, area.y - (wob ? 0.05 + 0.05 * Math.abs(Math.sin(meenu.time * 9)) : 0), nz];
        if (wob && Math.random() < dt * 2) BG.beep(150 + Math.random() * 60, 0.06, { type: 'triangle', volume: 0.05 });
        gait(sp, false, dt);
        idleTime = 0;
      } else {
        meenu.pos[1] = area.y;
        if (meenu.state !== 'walk' || !keys.size) { meenu.state = 'idle'; meenu.speed = 0; }
      }
    },
    finish(def, statKey, stars, big) {
      BG.score.stat(statKey);
      const firstToday = BG.score.collect('places', def.name);
      const p = cam.project(meenu.headCenter);
      BG.score.add(stars || 1, p.x, p.y);
      BG.confetti(p.x, p.y, big ? 90 : 45);
      if (big) playFx(CFG.sound.applause); else BG.sfx.tada();
      meenu.express('excited', 3);
      chat(firstToday ? `Yay! The ${def.name}!` : pick(['Yay!', 'Hooray!', 'Again! Again!', 'Wow!']), 2);
    },
  };
  /* ---------- Which key to press: the pop-up, and Meenu's key presses ---------- */
  const promptEl = document.createElement('div');
  promptEl.className = 'key-prompt';
  promptEl.setAttribute('role', 'status');
  document.body.appendChild(promptEl);
  const KEYCAPS = {
    up: '<span class="kc">▲</span>',
    action: '<span class="kc kc-space">SPACE</span>',
    leftright: '<span class="kc">◀</span><span class="kc">▶</span>',
    down: '<span class="kc">▼</span>',
    z: '<span class="kc">Z</span>',
    drive: '<span class="kc kc-arrows">◀</span><span class="kc kc-arrows">▲</span><span class="kc kc-arrows">▶</span><span class="kc kc-space">SPACE</span>',
    globe: '<span class="kc">Z</span><span class="kc">X</span><span class="kc kc-space">SHIFT</span>',
    shift: '<span class="kc kc-space">SHIFT</span>',
    drop: '<span class="kc kc-space">SPACE</span>',
    splash: '<span class="kc kc-space">SPACE</span><span class="kc">▼</span>',
    shop: '<span class="kc">◀</span><span class="kc">▶</span><span class="kc kc-space">SPACE</span>',
    thanks: '<span class="kc kc-space">SPACE</span><span class="kc kc-heart">💖</span>',
    arrows: '<span class="kc kc-arrows">◀</span><span class="kc kc-arrows">▲</span><span class="kc kc-arrows">▶</span>',
    wait: '<span class="kc kc-wait">⏳</span>',
  };
  function showPrompt(p) {
    if (!p || meenuInput.auto) { promptEl.classList.remove('show'); return; }
    promptEl.innerHTML = '<div class="kc-row">' + (KEYCAPS[p.key] || '') + '</div><div class="kp-text">' + p.text + '</div>';
    promptEl.dataset.key = p.key;
    promptEl.classList.add('show');
  }
  function flashPrompt() {
    promptEl.classList.remove('hit');
    void promptEl.offsetWidth;
    promptEl.classList.add('hit');
  }
  let lastWrongHint = 0;
  function hint(short) {
    const w = meenuInput.wanted;
    if (!w || meenuInput.auto) return;
    BG.wiggle(promptEl);
    if (short) {
      if (performance.now() - lastWrongHint < 2500) return;
      lastWrongHint = performance.now();
      say(w.key === 'wait' ? 'Wait for your turn!' : w.key === 'up' ? 'Press the up arrow!' : w.key === 'down' ? 'Press the down arrow!' : w.key === 'arrows' ? 'Walk to the slide first!' : w.key === 'leftright' ? 'Press left and right!' : w.key === 'shop' ? 'Left and right to choose, space to buy!' : w.key === 'thanks' ? 'Press space to say thank you!' : w.key === 'globe' ? 'Spin with Z and X, then press shift!' : w.key === 'drive' ? 'Use the arrows to drive!' : w.key === 'splash' ? 'Press space to splash!' : 'Press the space bar!', 1);
    } else if (w.speak) say(w.speak, 1);
  }
  const meenuInput = {
    auto: !BG.setting('interact', CFG.interact.on),
    autoIn: new JP.AutoInput(CFG),
    wanted: null, counts: {}, since: 0, side: 0,
    want(p) {
      this.autoIn.want(p);
      if (p === this.wanted) return;
      this.wanted = p;
      this.counts = {};
      this.since = 0;
      showPrompt(p);
      if (p && p.speak && !this.auto) say(p.speak, 2);
    },
    take(k) {
      if (this.auto) return this.autoIn.take(k);
      const n = this.counts[k] || 0;
      this.counts[k] = 0;
      return n;
    },
    press(k) { this.counts[k] = (this.counts[k] || 0) + 1; this.since = 0; flashPrompt(); },
    /** Is a key of this kind held down right now? (holding UP keeps her climbing the giant slide's stairs) */
    held(k) { if (this.auto) return false; for (const c of heldCodes) if (PRESS[c] === k) return true; return false; },
    accepts(k) {
      const w = this.wanted;
      if (!w || this.auto || w.key === 'wait' || w.key === 'arrows') return false;
      if (w.key === 'splash') return k === 'action' || k === 'down';
      if (w.key === 'shop') return k === 'left' || k === 'right' || k === 'action';
      if (w.key === 'thanks') return k === 'action' || k === 'left' || k === 'right'; // ◀ ▶ go back to the menu
      if (w.also && k === w.also) return true; // (the giant slide's stairs: Space climbs too)
      return w.key === 'leftright' ? k === 'left' || k === 'right' : w.key === k;
    },
    update(dt) {
      if (this.auto) { this.autoIn.update(dt); return; }
      if (!this.wanted || this.wanted.key === 'wait') return;
      this.since += dt;
      if (this.since > CFG.interact.hintAfter) { this.since = 0; hint(false); }
    },
  };
  game.input = meenuInput;
  // the pop-up is a big button too (for the mouse)
  promptEl.addEventListener('pointerdown', e => {
    e.stopPropagation();
    e.preventDefault();
    const w = meenuInput.wanted;
    if (!w || w.key === 'wait' || w.key === 'arrows') return;
    let k = w.key;
    if (k === 'leftright') { meenuInput.side = 1 - meenuInput.side; k = meenuInput.side ? 'right' : 'left'; }
    if (k === 'splash' || k === 'shop' || k === 'thanks') k = 'action';
    meenuInput.press(k);
  });

  const runner = new JP.ActivityRunner(game);
  // handy for grown-ups poking around in the browser console: JP.debug.goDo(JP.debug.world.activities[0])
  JP.debug = { game, world, runner, cam, renderer, groups: GROUPS, setGroup: (k, on) => setGroup(k, on), boards: () => boardGames, meshes, cars: () => cars, globes: () => globes, blocks: () => blocks, cats: () => cats, ball: () => ball, balls: () => balls, shop: () => shop, azaan: () => azaan, music: () => music, race: () => race, daytime: () => daytime, kids: () => kidsPark, input: () => meenuInput, stars: () => stars, drawList: () => drawList(), env, goDo: d => goDo(d), step: (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) { const t = performance.now() / 1000; update(dt, t); world.dynamics.forEach(d => d.update(dt, t, d.mesh)); } } };
  // the other children: they play, take turns and walk around Meenu (js/kids.js)
  function kidFx(e) {
    const near = r => Math.hypot(e.kid.pos[0] - meenu.pos[0], e.kid.pos[2] - meenu.pos[2]) < r;
    const far = () => Math.hypot(e.kid.pos[0] - meenu.pos[0], e.kid.pos[2] - meenu.pos[2]) / 9;
    return {
      beep: (f, d, o) => { if (near(9)) BG.beep(f, d, Object.assign({}, o, { volume: ((o && o.volume) || 0.1) * 0.6 * Math.max(0, 1 - far()) })); },
      sfx: n => { if (near(5) && BG.sfx[n]) BG.sfx[n](); },
      animal: n => { if (near(7)) BG.animalSound(n); },
    };
  }
  kidsPark = new JP.KidsPark({ renderer, cfg: CFG, world, groundY, collide, meenu, meenuGoal: () => runner.def, fx: kidFx, obstacles: e => kidObstacles(e),
    shopBuy: (def, it, kid) => shop.buy(def, it, kid, true) });
  kidsPark.populate(Number(BG.setting('kidCount', CFG.kids.count)));

  // the race on the track (js/race.js)
  const race = new JP.Race({
    cfg: CFG, world, meenu, kids: () => kidsPark, groundY, onTrack, say,
    fx: { beep: (...a) => BG.beep(...a), sfx: n => BG.sfx[n] && BG.sfx[n]() },
    reward(result) {
      const p = cam.project(meenu.headCenter);
      BG.score.stat('races');
      if (result === 'win') {
        BG.score.stat('racesWon');
        BG.score.collect('places', 'race');
        BG.score.add(CFG.race.winStars, p.x, p.y);
        BG.confetti(innerWidth / 2, innerHeight * 0.3, 160);
        playFx(CFG.sound.applause);
        meenu.express('excited', 4);
        treatPop('🏆');
      } else if (result !== 'timeout') {
        BG.score.add(CFG.race.tryStars, p.x, p.y);
        BG.confetti(p.x, p.y, 40);
        treatPop('🏅');
      }
    },
  });
  game.startRace = def => { moveTarget = null; race.start(def); };

  // the park cats (js/cats.js): Z near one pets it
  const P = LAYOUT.park;
  const cats = new JP.Cats({
    renderer, cfg: CFG, collide, groundY, meenu,
    area: { minX: P.minX + 2, maxX: P.maxX - 2, minZ: P.minZ + 2, maxZ: P.maxZ - 2 },
    onMeow: c => {
      const p = cam.project([c.pos[0], c.pos[1] + 0.45, c.pos[2]]);
      if (!p.inFront || p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight) return;
      const el = document.createElement('div');
      el.className = 'meow-pop';
      el.textContent = c.petting ? 'Meow! 💕' : 'Meow!';
      el.style.left = p.x + 'px';
      el.style.top = p.y + 'px';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1500);
    },
  });
  /** A system the parent can switch off (the cats, the balls, the blocks): with its group off, these methods do
      nothing / find nothing / draw nothing. */
  function switchable(obj, key, nothing) {
    Object.keys(nothing).forEach(m => {
      const f = obj[m].bind(obj), none = nothing[m];
      obj[m] = (...a) => (SHOW(key) ? f(...a) : (typeof none === 'function' ? none() : none));
    });
  }
  switchable(cats, 'cats', { update: undefined, meshes: () => [], nearest: () => ({ cat: null, d: Infinity }) });
  let catHint = false, lastNoCat = 0;
  const P_CAT = { key: 'z', text: 'Press Z to pet the kitty!' };
  function petCat() {
    if (runner.busy || race.active) return;
    const n = cats.nearest(meenu.pos[0], meenu.pos[2]);
    if (n.cat && n.d < CFG.cats.petDistance) {
      moveTarget = null;
      BG.sfx.pop();
      runner.start({ id: 'cat', kind: 'pet', name: 'kitty', cat: n.cat, meow: () => cats.meow(n.cat, true) });
    } else if (performance.now() - lastNoCat > 3000) {
      lastNoCat = performance.now();
      say("Let's find a kitty!", 1);
    }
  }
  const P_PICK = { key: 'shift', text: 'Press SHIFT to pick up the block!' };
  const P_DROP = { key: 'drop', text: 'Walk, then SPACE to put it down' };
  let hintNow = null;
  /** The little "press this key" pop-up when she isn't on a ride: block, cat. */
  function updateHints() {
    let h = null;
    if (!runner.busy && !race.active) {
      if (blocks.held) h = P_DROP;
      else if (blocks.nearestFree(meenu.pos, CFG.blocks.reach)) h = P_PICK;
      else { const n = cats.nearest(meenu.pos[0], meenu.pos[2]); if (n.cat && n.d < CFG.cats.petDistance) h = P_CAT; }
    }
    if (h !== hintNow) { hintNow = h; showPrompt(h || meenuInput.wanted); } // on a ride: back to the ride's own pop-up (or none)
  }

  // the beach balls (js/ball.js): push them by running into them; they bump into each other too
  const nearMeenu = (b, d) => Math.hypot(b.pos[0] - meenu.pos[0], b.pos[2] - meenu.pos[2]) < d;
  const ballStarts = LAYOUT.ballStarts || [LAYOUT.ballStart || [2, 5]];
  const balls = [];
  for (let i = 0; i < Math.max(1, CFG.ball.count || 1); i++) {
    const st = ballStarts[i] || [ballStarts[0][0] + (i % 3 - 1) * 1.5, ballStarts[0][1] + Math.floor(i / 3) * 1.5];
    balls.push(new JP.Ball({
      renderer, cfg: CFG, collide, groundY, start: st,
      colors: i ? (CFG.ball.colorSets || [])[(i - 1) % Math.max(1, (CFG.ball.colorSets || []).length)] : null,
      bounds: { minX: P.minX + 0.4, maxX: P.maxX - 0.4, minZ: P.minZ + 0.4, maxZ: P.maxZ - 0.4 },
      onKick: (b, speed, who) => {
        BG.beep(140 + Math.random() * 30, 0.12, { type: 'sine', slideTo: 90, volume: Math.min(0.25, 0.06 + speed * 0.03) });
        if (who.isMeenu) { BG.score.stat('kicks'); if (Math.random() < 0.3) chat(pick(['Kick!', 'Go ball, go!']), 1); }
      },
      onBounce: b => { if (nearMeenu(b, 16)) BG.beep(320, 0.07, { type: 'sine', slideTo: 220, volume: 0.05 }); },
    }));
  }
  balls.forEach(b => switchable(b, 'balls', { update: undefined, meshes: () => [] }));
  const ball = balls[0];
  let lastBallHit = 0;
  const ballHit = (a, b, speed) => { // two balls bonk into each other
    const now = performance.now();
    if (now - lastBallHit < 90 || !(nearMeenu(a, 14) || nearMeenu(b, 14))) return;
    lastBallHit = now;
    BG.beep(380 + Math.random() * 80, 0.09, { type: 'sine', slideTo: 260, volume: Math.min(0.16, 0.04 + speed * 0.025) });
  };
  /* ---------- the toy car (js/car.js) ---------- */
  const cars = [];
  world.activities.filter(df => df.kind === 'drive').forEach(df => {
    df.car = new JP.ToyCar({
      renderer, cfg: CFG, collide, groundY, start: df.start,
      blockers: car => {
        const out = [];
        if (car.driver !== meenu) out.push({ pos: meenu.pos, r: CFG.meenu.radius });
        kidsPark.list.forEach(e => { if (car.driver !== e.kid && !e.onRide) out.push({ pos: e.kid.pos, r: CFG.meenu.radius * e.kid.scale }); });
        return out.concat(blocks.obstacles());
      },
      onBump: car => { if (Math.hypot(car.pos[0] - meenu.pos[0], car.pos[2] - meenu.pos[2]) < 12) BG.beep(110, 0.14, { type: 'square', volume: 0.05 }); },
      onHonk: car => {
        if (Math.hypot(car.pos[0] - meenu.pos[0], car.pos[2] - meenu.pos[2]) > 14) return;
        BG.beep(620, 0.12, { type: 'square', volume: 0.06 });
        setTimeout(() => BG.beep(620, 0.16, { type: 'square', volume: 0.06 }), 170);
      },
    });
    df.car.def = df;
    cars.push(df.car);
  });
  const liveCars = () => cars.filter(c => !c.def || !c.def.off); // (the little car can be switched off)
  let nightNow = 0;
  function updateCars(dt) {
    world.activities.forEach(df => {
      if (!df.car) return;
      const c = df.car;
      c.update(dt, nightNow);
      df.marker[0] = c.pos[0]; df.marker[1] = c.pos[1] + 1.5; df.marker[2] = c.pos[2]; // the bubble and the door follow the car
      const dp = c.doorPoint();
      df.approach[0] = dp[0]; df.approach[1] = dp[2];
      df.click.c[0] = c.pos[0]; df.click.c[1] = c.pos[1] + 0.4; df.click.c[2] = c.pos[2];
    });
  }
  game.driveInput = car => {
    if (view === 'pov') { // Meenu's view: up = go, down = back, left / right = steer
      let f = 0, turn = 0;
      keys.forEach(k => { const m = MOVE[k]; if (m === 'f') f++; if (m === 'b') f--; if (m === 'l') turn++; if (m === 'r') turn--; });
      return { throttle: Math.sign(f), steer: Math.sign(turn) };
    }
    // park view: the car drives where you press, like walking
    const dir = moveInput();
    if (!dir) return { throttle: 0, steer: 0 };
    const diff = JP.wrapAngle(Math.atan2(dir[0], dir[1]) - car.heading);
    return { throttle: Math.abs(diff) > 1.6 ? 0.35 : 1, steer: Math.max(-1, Math.min(1, diff * 2.5)) };
  };

  /* ---------- the globe game (js/globe.js) ---------- */
  const globes = [];
  spot.defs.filter(df => df.kind === 'globe').forEach(df => {
    const G = new JP.Globe({ cfg: CFG, makeTexture: c => renderer.texture(c), updateTexture: (tx, c) => renderer.updateTexture(tx, c) });
    df.globe = G;
    const pinB = new JP.Builder();
    pinB.rod([0, 0, 0], [0, 0.32, 0], 0.02, '#ffffff', 6);
    pinB.push().translate(0, 0.38, 0).sphere({ r: 0.075, seg: 10, rings: 8, color: '#e53935' }).pop();
    globes.push({ df, G, sphere: renderer.mesh(JP.Globe.sphere(df.R, 56, 28), { texture: G.texture }), pin: renderer.mesh(pinB, { emissive: [0.35, 0.05, 0.05] }) });
  });
  /** A matrix that stands something up along direction n at point p. */
  function alongNormal(p, n) {
    let x = V.cross([0, 1, 0], n);
    x = V.len(x) < 1e-3 ? [1, 0, 0] : V.norm(x);
    const z = V.cross(x, n);
    return [x[0], x[1], x[2], 0, n[0], n[1], n[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1];
  }
  function updateGlobes(dt, t) {
    globes.forEach(o => {
      o.G.update(dt);
      const R = M.rotY(o.df.rot + o.G.spin);
      JP.setModel(o.sphere, M.mul(M.translate(o.df.center[0], o.df.center[1], o.df.center[2]), R));
      o.pin.visible = !!o.df.pin;
      if (o.df.pin) {
        const n = V.norm(M.point(R, o.G.dir(o.df.pin.at[0], o.df.pin.at[1])));
        JP.setModel(o.pin, alongNormal(V.add(o.df.center, V.mul(n, o.df.R + 0.02 + Math.abs(Math.sin(t * 5)) * 0.06)), n));
      }
    });
  }
  /* ---------- the flag game (js/flags.js) ---------- */
  const flagGames = [];
  spot.defs.filter(df => df.kind === 'flags').forEach(df => {
    df.flagGame = new JP.FlagGame({
      renderer, cfg: CFG, def: df, say, announce,
      beep: (n, d, o) => BG.beep(n, d, o),
      confetti: (x, y, n) => BG.confetti(x, y, n),
      playing: () => runner.def === df,
      lastFlag: () => BG.load('JUNGLEPARK').lastFlag || null,
      keepFlag: code => BG.save('JUNGLEPARK', { lastFlag: code }),
      onRight: (country, at) => { // the flag is at the top: confetti and stars, no applause (the name is called out next)
        const p = cam.project(at);
        const x = p.inFront ? p.x : innerWidth / 2, y = p.inFront ? p.y : innerHeight * 0.3;
        BG.confetti(x, y, 90);
        BG.score.stat('flags');
        const first = BG.score.collect('flags', country.name);
        BG.score.add(first ? CFG.flags.firstStars : CFG.flags.stars, x, y);
        if (runner.def === df) meenu.express('excited', 3);
      },
    });
    flagGames.push(df.flagGame);
  });
  /* ---------- the whiteboard game (js/whiteboard.js) ---------- */
  const boardGames = [];
  world.activities.filter(df => df.kind === 'board').forEach(df => {
    df.boardGame = new JP.BoardGame({
      renderer, cfg: CFG, def: df, say, announce,
      beep: (n, d, o) => BG.beep(n, d, o),
      confetti: (x, y, n) => BG.confetti(x, y, n),
      playing: () => runner.def === df,
      topicSetting: () => BG.setting('boardTopic', 'all'),
      loadState: () => BG.load('JUNGLEPARK').board || null,
      saveState: o => BG.save('JUNGLEPARK', { board: o }),
      onRight: (item, at) => { // the picture is up on the board: confetti and stars (no applause; the name is called out next)
        const p = cam.project(at);
        const x = p.inFront ? p.x : innerWidth / 2, y = p.inFront ? p.y : innerHeight * 0.3;
        BG.confetti(x, y, 70);
        BG.score.stat('boardPics');
        const first = BG.score.collect('pictures', item.show);
        BG.score.add(first ? CFG.board.firstStars : CFG.board.stars, x, y);
        if (runner.def === df) meenu.express('excited', 2.5);
      },
    });
    boardGames.push(df.boardGame);
  });

  game.viewer = () => cam.eye;
  game.globeLevel = () => BG.setting('globeLevel', CFG.globe.level);
  game.onGlobe = (kind, country, streak) => {
    if (kind === 'right') {
      playFx(CFG.sound.applause);
      if (BG.sfx.tada) BG.sfx.tada();
      BG.confetti(innerWidth / 2, innerHeight * 0.35, 110);
      BG.score.stat('countries');
      const first = BG.score.collect('countries', country.name);
      const p = cam.project(meenu.headCenter);
      BG.score.add((first ? 2 : 1) + (streak > 0 && streak % 3 === 0 ? 2 : 0), p.x, p.y);
      meenu.express('excited', 3);
      say(`Yay! ${country.say}!` + (streak >= 3 ? ` ${streak} in a row!` : ''), 3);
    } else if (kind === 'wrong') {
      BG.beep(130, 0.32, { type: 'square', volume: 0.08 });
      say(pick(['Not that one. Keep spinning!', 'Hmm, try again!', 'Not quite! Spin, spin!']), 1);
    }
  };

  /* ---------- big letter & number blocks (js/blocks.js) ---------- */
  const blocks = new JP.Blocks({
    renderer, cfg: CFG, groundY, at: LAYOUT.blocksAt || [6.5, 7],
    clear: (x, z, r) => { const q = collide(x, z, r); return Math.hypot(q[0] - x, q[1] - z) < 0.01; },
    onPick: () => { BG.sfx.pop(); chat(pick(['Got it!', 'A big block!']), 1); },
    onTopple: () => setTimeout(() => say(pick(['It fell! Put it more in the middle.', 'Bonk! Try again!']), 2), 400),
    onLand: (b, h, toppled, knocked) => {
      BG.beep(toppled ? 140 + (knocked ? Math.random() * 90 : 0) : 260, toppled ? 0.25 : 0.1, { type: toppled ? 'square' : 'triangle', slideTo: toppled ? 80 : undefined, volume: 0.09 });
      if (knocked) BG.synth({ noise: true, dur: 0.12, vol: 0.14, filter: { type: 'lowpass', q: 1, freqs: [[0, 900]] } });
      if (toppled || h < 2) return;
      BG.score.stat('stacks');
      const p = cam.project(meenu.headCenter);
      if (BG.score.collect('towers', `${h} blocks high`)) { BG.score.add(h - 1, p.x, p.y); BG.confetti(p.x, p.y, 30 + h * 15); }
      if (h >= 4) playFx(CFG.sound.applause);
      say(h === 2 ? 'Two blocks high!' : `${JP.NUMBER_WORDS[h]} blocks high!`, 2);
    },
  });
  switchable(blocks, 'blocks', { update: undefined, meshes: () => [], obstacles: () => [], nearestFree: null, nearestStuck: null, towerNear: null });
  let lastNoBlock = 0;
  function dropBlock() {
    if (!blocks.held) return;
    const f = CFG.blocks.carryAhead;
    blocks.drop(meenu.pos[0] + Math.sin(meenu.heading) * f, meenu.pos[2] + Math.cos(meenu.heading) * f);
    meenu.carrying = false;
  }
  function blockKey() {
    if (runner.busy || race.active) return;
    if (blocks.held) { dropBlock(); return; }
    const b = blocks.nearestFree(meenu.pos, CFG.blocks.reach);
    if (b) { blocks.pickUp(b); meenu.carrying = true; moveTarget = null; return; }
    if (performance.now() - lastNoBlock < 2500) return;
    lastNoBlock = performance.now();
    if (blocks.nearestStuck(meenu.pos, CFG.blocks.reach)) say('Take the top block first!', 1);
    else say('The blocks are on the play mat!', 1);
  }
  // jumping into a tower knocks it over (moving towards it, in the air or just landing)
  let lastJumpAt = -9, lastKnock = -9;
  function checkKnock(dir) {
    if (blocks.held || runner.busy || race.active) return;
    const now = performance.now() / 1000;
    if (jumpT >= 0) lastJumpAt = now;
    if (now - lastJumpAt > 0.25 || now - lastKnock < 0.8) return;
    if (!dir && !moveTarget) return; // she has to be going somewhere, not just hopping on the spot
    const reach = CFG.blocks.size * 0.62 + CFG.meenu.radius + (CFG.blocks.knockReach || 0.42);
    const base = blocks.towerNear(meenu.pos, reach);
    if (!base) return;
    const dx = base.pos[0] - meenu.pos[0], dz = base.pos[2] - meenu.pos[2], d = Math.hypot(dx, dz) || 1;
    if ((Math.sin(meenu.heading) * dx + Math.cos(meenu.heading) * dz) / d < 0.45) return; // ...and going at it
    const n = blocks.knock(base, dx, dz);
    if (!n) return;
    lastKnock = now;
    BG.score.stat('knockdowns');
    BG.sfx.boing();
    BG.synth({ noise: true, dur: 0.4, vol: 0.22, filter: { type: 'lowpass', q: 0.8, freqs: [[0, 1500], [0.4, 250]] } }); // crash!
    const p = cam.project(meenu.headCenter);
    BG.confetti(p.x, p.y, 20 + n * 12);
    if (BG.score.collect('places', 'knocked a tower')) BG.score.add(1, p.x, p.y);
    setTimeout(() => chat(pick(n > 1 ? ['Crash! Bonk, bonk!', 'Ka-boom!'] : ['Bonk!', 'Crash!']), 2), 250);
    setTimeout(() => chat(pick(["Let's build it again!", 'Again, again!']), 1), 2600);
  }
  extraObstacles = () => liveCars().filter(c => c.driver !== meenu).map(c => ({ pos: c.pos, r: CFG.car.radius * 0.85 })).concat(blocks.obstacles());
  function kidObstacles(e) { return liveCars().filter(c => c.driver !== e.kid).map(c => ({ pos: c.pos, r: CFG.car.radius * 0.85 })).concat(blocks.obstacles()); }

  let meenuPrev = meenu.pos.slice();
  function updateBall(dt) {
    const vel = dt > 0 ? [(meenu.pos[0] - meenuPrev[0]) / dt, (meenu.pos[2] - meenuPrev[2]) / dt] : [0, 0];
    meenuPrev = meenu.pos.slice();
    const pushers = [{ pos: meenu.pos, vel, r: CFG.meenu.radius, isMeenu: true }];
    kidsPark.list.forEach(e => {
      const k = e.kid;
      const prev = e._prev || k.pos;
      pushers.push({ pos: k.pos, vel: dt > 0 ? [(k.pos[0] - prev[0]) / dt, (k.pos[2] - prev[2]) / dt] : [0, 0], r: CFG.meenu.radius * k.scale });
      e._prev = k.pos.slice();
    });
    liveCars().forEach(c => pushers.push({ pos: c.pos, vel: [Math.sin(c.heading) * c.speed, Math.cos(c.heading) * c.speed], r: CFG.car.radius * 0.85 }));
    blocks.obstacles().forEach(o => pushers.push({ pos: o.pos, vel: [0, 0], r: o.r }));
    balls.forEach(b => b.update(dt, pushers));
    JP.Ball.collideAll(balls, ballHit);
  }
  // a treat (or a medal) pops up over her head
  function treatPop(emoji) {
    const p = cam.project(meenu.headCenter);
    const el = document.createElement('div');
    el.className = 'treat-pop';
    el.textContent = emoji;
    el.style.left = p.x + 'px';
    el.style.top = (p.y - 40) + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  }
  /* ---------- the shop: menu cards, the shopkeeper, paying, treats, balloons (js/shop.js) ---------- */
  // her stars (the ⭐ score at the top left) are her money: the shop takes them off her score
  const money = new JP.Stars({ on: () => CFG.shop.pay !== 'free' });
  const shop = new JP.Shop({
    renderer, cfg: CFG, cam, meenu, say, money,
    confetti: (x, y, n) => BG.confetti(x, y, n),
    pop: emoji => treatPop(emoji),
    onCard: i => { const cur = runner.current; if (runner.busy && cur && cur.shopPick) cur.shopPick(i); },
    onThank: () => {
      BG.score.stat('thankYous');
      if (BG.score.collect('places', 'said thank you')) { const p = cam.project(meenu.headCenter); BG.score.add(1, p.x, p.y); }
    },
    onEaten: (kid, it) => {
      if (kid !== meenu) return;
      const p = cam.project(meenu.headCenter);
      BG.confetti(p.x, p.y, 14);
      chat(it.type === 'can' ? pick(['Slurp!', 'All gone!']) : it.type === 'cone' ? pick(['Lick lick!', 'Brrr, cold!']) : pick(['Yum yum!', 'Crunch munch!']), 1);
    },
    onBalloonGone: kid => { if (kid === meenu) chat('Bye bye, balloon!', 1); },
  });
  game.shopShow = shop;
  game.shopPose = kid => shop.pose(kid);
  game.shopBuy = (def, it) => {
    BG.score.stat('treats');
    const first = BG.score.collect('treats', it.name);
    if (!shop.paysStars) { const p = cam.project(meenu.headCenter); BG.score.add(first ? 2 : 1, p.x, p.y); } // (no stars back for stars she paid)
    return shop.buy(def, it, meenu, false);
  };

  function goDo(def) {
    if (race.active) return; // racing!
    if (def.flagGame && runner.def === def) return; // already at the flag pole (clicking it again would start over)
    if (def.boardGame && runner.def === def) return; // already playing at the whiteboard
    if (runner.busy && !runner.interruptible) return;
    if (runner.busy) runner.cancel();
    moveTarget = null;
    BG.sfx.pop();
    runner.start(def);
  }
  /** How near she is to a thing to play on: below 1 = near enough for Space (its bubble glows).
      Near the place where you get on it (activities.nearDistance), or near the thing itself
      (activities.nearEdge from the edge of its click ball), whichever is nearer. */
  function reachOf(def) {
    const A = CFG.activities, mx = meenu.pos[0], mz = meenu.pos[2];
    const ax = def.approach ? def.approach[0] : def.marker[0], az = def.approach ? def.approach[1] : def.marker[2];
    let r = Math.hypot(ax - mx, az - mz) / (A.nearDistance || 1.5);
    if (def.click && def.kind !== 'run') { // (the running track's ball sits on the start line only)
      const c = def.click.c;
      r = Math.min(r, Math.max(0, Math.hypot(c[0] - mx, c[2] - mz) - def.click.r) / (A.nearEdge || 1));
    }
    return r;
  }
  function nearestActivity() {
    let best = null;
    let bestR = 1;
    world.activities.forEach(def => {
      const r = reachOf(def);
      if (r < bestR) { best = def; bestR = r; }
    });
    return best;
  }

  /* ------------------------------------------------------------------------
   * Stars to collect
   * ---------------------------------------------------------------------- */
  function placeStar(s) {
    for (let tries = 0; tries < 80; tries++) {
      const x = rand(park.minX + 2, park.maxX - 2), z = rand(park.minZ + 2, park.maxZ - 2);
      const [cx, cz] = collide(x, z, 0.7);
      if (Math.hypot(cx - x, cz - z) > 0.01) continue;
      if (world.activities.some(a => a.approach && Math.hypot(a.approach[0] - x, a.approach[1] - z) < 1.6)) continue;
      if (Math.hypot(x - meenu.pos[0], z - meenu.pos[2]) < 4) continue;
      s.x = x; s.z = z; s.y = groundY(x, z) + CFG.stars.height;
      s.active = true;
      return;
    }
    s.active = false;
    s.respawn = CFG.stars.respawnTime;
  }
  function updateStars(dt, t) {
    stars.forEach((s, i) => {
      if (!s.active) {
        s.mesh.visible = false;
        s.respawn -= dt;
        if (s.respawn <= 0) placeStar(s);
        return;
      }
      s.spin += dt * 2.2;
      s.mesh.visible = true;
      JP.setModel(s.mesh, M.mul(M.translate(s.x, s.y + Math.sin(t * 2 + i) * 0.1, s.z), M.rotY(s.spin)));
      if (Math.hypot(s.x - meenu.pos[0], s.z - meenu.pos[2]) < CFG.stars.collectDistance && Math.abs(s.y - (meenu.pos[1] + meenu.extraY + 0.6)) < 1.2) {
        s.active = false;
        s.respawn = CFG.stars.respawnTime;
        const p = cam.project([s.x, s.y, s.z]);
        ['E6', 'G6', 'C7'].forEach((n, k) => BG.beep(n, 0.18, { type: 'sine', volume: 0.16, delay: k * 0.06 }));
        BG.score.add(1, p.x, p.y);
        BG.score.stat('starsFound');
        BG.confetti(p.x, p.y, 18);
        meenu.express('excited', 1.5);
        if (Math.random() < 0.4) chat(pick(['A star!', 'Shiny star!']), 1);
      }
    });
  }

  /* ------------------------------------------------------------------------
   * Bubbles above things to play on (DOM)
   * ---------------------------------------------------------------------- */
  const ICONS = {
    slide: c => `<svg viewBox="0 0 64 64"><path d="M14 56V14M24 56V14M14 24h10M14 34h10M14 44h10" stroke="#8a5a32" stroke-width="4" stroke-linecap="round"/><path d="M24 16c12 0 14 8 21 22 5 10 8 14 14 14" fill="none" stroke="${c || '#2e9e5b'}" stroke-width="9" stroke-linecap="round"/></svg>`,
    swing: () => '<svg viewBox="0 0 64 64"><path d="M10 58 18 6M54 58 46 6" stroke="#d62828" stroke-width="6" stroke-linecap="round"/><path d="M18 8 25 40M46 8 39 40" stroke="#333" stroke-width="3"/><ellipse cx="32" cy="42" rx="13" ry="5.5" fill="#2b2b2b"/></svg>',
    bounce: () => '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="52" rx="24" ry="8" fill="#2c2f33"/><path d="M32 42V10M21 21 32 10l11 11" fill="none" stroke="#ff9f1c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    bench: () => '<span>🪑</span>', croc: () => '<span>🐊</span>', rider: () => '<span>🐞</span>', run: () => '<span>🏃</span>', spin: () => '<span>🎡</span>', merry: () => '<span>🎠</span>', pool: () => '<span>🏊</span>', shop: () => '<span>🍭</span>', race: () => '<span>🏁</span>', car: () => '<span>🚗</span>', globe: () => '<span>🌍</span>', flags: () => '<span>🚩</span>', board: () => '<span>🧑‍🏫</span>',
  };
  function buildMarkers() {
    markerLayer.innerHTML = '';
    world.activities.forEach(def => {
      if (!def.marker) return;
      const el = document.createElement('div');
      el.className = 'marker';
      el.style.setProperty('--size', CFG.markers.size + 'px');
      el.innerHTML = `<div class="marker-in">${(ICONS[def.icon] || ICONS.bench)(def.color)}</div>`;
      el.addEventListener('pointerdown', e => {
        if (BG.isPaused() || e.button > 0) return;
        e.stopPropagation();
        startAudio();
        goDo(def);
      });
      markerLayer.appendChild(el);
      def.el = el;
    });
  }
  function placeMarkers() {
    // (at the whiteboard the other bubbles would float over the board: none while she plays there)
    const show = BG.setting('markers', CFG.markers.show) && !BG.isPaused() && !(runner.def && runner.def.hideMarkers);
    const nearNow = runner.busy ? null : nearestActivity(); // the one Space would start
    world.activities.forEach(def => {
      if (!def.el) return;
      const p = cam.project(def.marker);
      const d = Math.hypot(def.marker[0] - meenu.pos[0], def.marker[2] - meenu.pos[2]);
      const visible = show && p.inFront && d < CFG.markers.maxDistance && runner.def !== def;
      def.el.style.display = visible ? '' : 'none';
      if (!visible) return;
      def.el.classList.toggle('busy', JP.turns.busyFor(def, meenu) || !!(def.flagGame && def.flagGame.locked())); // someone else is on it (or a flag is going up): wait
      const sc = Math.max(0.55, Math.min(1.15, 12 / p.depth));
      def.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%) scale(${sc.toFixed(3)})`;
      def.el.classList.toggle('near', def === nearNow);
    });
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  const keys = new Set();
  const MOVE = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  const PRESS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'action', Enter: 'action', NumpadEnter: 'action' };
  let moveTarget = null;
  let jumpT = -1;
  let waveUntil = 0;

  // Ctrl + arrows spin the camera around her (left/right turn the view, up/down look up/down)
  const SPIN = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' };
  const spinKeys = new Set();
  // arrow keys still held down when Space started something: their key-repeats don't walk her away from it
  const swallowed = new Set();
  const heldCodes = new Set(); // every key held down right now (meenuInput.held)
  addEventListener('keydown', e => {
    if (BG.isPaused() || !running) return;
    startAudio();
    heldCodes.add(e.code);
    if (e.repeat && swallowed.has(e.code)) { e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && SPIN[e.code]) { e.preventDefault(); spinKeys.add(e.code); keys.delete(e.code); return; }
    // a ride waiting for a key: up to climb, Space to slide / push / bounce, left/right to rock...
    // a ride with its own keys (the globe: Z / X / SHIFT; the car: Space, beep beep)
    const cur0 = runner.current;
    if (runner.busy && cur0 && cur0.onKey && cur0.onKey(e.code, true, e.repeat)) { e.preventDefault(); return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (!e.repeat) blockKey(); return; } // pick up / put down a block
    const kind = PRESS[e.code];
    if (runner.busy && kind) {
      if (meenuInput.accepts(kind)) { if (!e.repeat) meenuInput.press(kind); return; }
      const cur = runner.current;
      if (cur && cur.free && MOVE[e.code]) { keys.add(e.code); return; } // walking around up on a deck
      if (kind === 'down' && cur && cur.exitOnDown) { if (!e.repeat) { runner.leave(); say('Back down we go.', 1); } return; }
      if (meenuInput.wanted && (!runner.interruptible || kind === 'action')) { if (!e.repeat) hint(true); return; }
    }
    if (MOVE[e.code]) { keys.add(e.code); return; }
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') { action(); return; }
    if (e.code === 'KeyV' || e.code === 'KeyC') { toggleView(); return; }
    if (e.code === 'KeyZ') { petCat(); return; }
    if (e.code === 'KeyT') { nextDaytime(); return; }
    if (e.key === 'Escape') return;
    if (!runner.busy) {
      waveUntil = meenu.time + 1.4;
      chat(pick(['Hi!', 'Hee hee!']), 1);
    }
  });
  addEventListener('keyup', e => { const c1 = runner.current; if (c1 && c1.onKey) c1.onKey(e.code, false, false); keys.delete(e.code); spinKeys.delete(e.code); swallowed.delete(e.code); heldCodes.delete(e.code); if (e.key === 'Control' || e.key === 'Meta') spinKeys.clear(); });
  addEventListener('blur', () => { keys.clear(); spinKeys.clear(); swallowed.clear(); heldCodes.clear(); });

  let jumpQueued = false;
  function action() {
    if (blocks.held && !runner.busy) { dropBlock(); return; } // carrying a block: Space puts it down
    if (runner.busy || race.frozen) return;
    // next to something to play on (its bubble glows): play on it, even with an arrow key held down.
    // (Running at a block tower and pressing Space still jumps into it, to knock it down.)
    const near = nearestActivity();
    const atTower = (keys.size || moveTarget) && blocks.towerNear(meenu.pos, CFG.blocks.size * 0.62 + CFG.meenu.radius + 1.2);
    if (near && !atTower && !race.active) { keys.forEach(k => swallowed.add(k)); keys.clear(); goDo(near); return; }
    // otherwise jump (a press near the end of a jump jumps again as soon as she lands)
    if (jumpT < 0) startJump();
    else if (jumpT / CFG.meenu.jumpTime > 0.55) jumpQueued = true;
  }
  function startJump() { jumpT = 0; jumpQueued = false; BG.beep(300, 0.25, { type: 'sine', slideTo: 600, volume: 0.15 }); }

  function raySphere(ray, c, r) {
    const oc = V.sub(ray.o, c);
    const b = V.dot(oc, ray.d);
    const disc = b * b - (V.dot(oc, oc) - r * r);
    if (disc < 0) return Infinity;
    const t = -b - Math.sqrt(disc);
    return t > 0 ? t : Infinity;
  }
  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute, .bg-score, .marker, .view-btn, .view-tip, .key-prompt, .tod-btn, .flag-menu')) return;
    startAudio();
    const ray = cam.ray(e.clientX, e.clientY);
    // Meenu herself: she waves
    if (raySphere(ray, [meenu.pos[0], meenu.pos[1] + 0.6, meenu.pos[2]], 0.5) < Infinity && !runner.busy) {
      waveUntil = meenu.time + 1.4;
      chat(pick(['Hi!', 'Hee hee!', 'That tickles!']), 1);
      return;
    }
    // a thing to play on
    let best = null;
    let bestT = Infinity;
    world.activities.forEach(def => { if (!def.click) return; const t = raySphere(ray, def.click.c, def.click.r); if (t < bestT) { bestT = t; best = def; } });
    const tGround = ray.d[1] < -1e-4 ? -ray.o[1] / ray.d[1] : Infinity;
    if (best && bestT <= tGround + 0.5) { goDo(best); return; }
    if (tGround === Infinity) return;
    const gx = ray.o[0] + ray.d[0] * tGround, gz = ray.o[2] + ray.d[2] * tGround;
    const close = world.activities.find(def => def.approach && Math.hypot(def.approach[0] - gx, def.approach[1] - gz) < CFG.activities.approachDistance);
    if (close) { goDo(close); return; }
    if (runner.busy && !runner.interruptible) return;
    if (runner.busy) runner.cancel();
    moveTarget = [Math.max(WB.minX, Math.min(WB.maxX, gx)), Math.max(WB.minZ, Math.min(WB.maxZ, gz))];
    BG.beep('G5', 0.08, { type: 'sine', volume: 0.12 });
  });

  addEventListener('wheel', e => {
    if (BG.isPaused()) return;
    if (view === 'pov') povDist = Math.max(CFG.camera.pov.minDistance, Math.min(CFG.camera.pov.maxDistance, povDist + e.deltaY * 0.004));
    else camDist = Math.max(CFG.camera.minDistance, Math.min(CFG.camera.maxDistance, camDist + e.deltaY * 0.01));
  }, { passive: true });

  /* ------------------------------------------------------------------------
   * Update
   * ---------------------------------------------------------------------- */
  let idleTime = 0;
  let welcomed = false;
  let lapAngle = null;
  let lapSum = 0;
  let trampCooldown = false;
  let birdTimer = rand(12, 25);

  function moveInput() {
    const yaw = camYaw; // relative to what's on screen
    const fwd = [-Math.sin(yaw), -Math.cos(yaw)], right = [Math.cos(yaw), -Math.sin(yaw)];
    let x = 0, z = 0;
    keys.forEach(k => {
      const m = MOVE[k];
      if (m === 'f') { x += fwd[0]; z += fwd[1]; }
      if (m === 'b') { x -= fwd[0]; z -= fwd[1]; }
      if (m === 'r') { x += right[0]; z += right[1]; }
      if (m === 'l') { x -= right[0]; z -= right[1]; }
    });
    const l = Math.hypot(x, z);
    return l > 0 ? [x / l, z / l] : null;
  }

  function update(dt, t) {
    race.update(dt);
    const dir = race.frozen ? null : moveInput();
    if (race.frozen) moveTarget = null;
    if (dir && runner.busy && runner.interruptible) runner.cancel();
    if (runner.busy) {
      runner.update(dt);
      idleTime = 0;
    } else if (dir) {
      moveTarget = null;
      const p = meenu.pos;
      if (view === 'pov') povMove(dt);
      else walkToward([p[0] + dir[0] * 2, p[2] + dir[1] * 2], dt);
      idleTime = 0;
    } else if (moveTarget) {
      if (walkToward(moveTarget, dt) < 0.15) moveTarget = null;
      idleTime = 0;
    } else {
      idleTime += dt;
      meenu.state = meenu.time < waveUntil ? 'wave' : 'idle';
      if (view === 'park' && !meenu.carrying && idleTime > CFG.meenu.faceCameraAfter) meenu.turnTo(camYaw, dt, 3); // look at the camera (not while carrying a block: she'd swing it away)
    }
    // jump
    if (jumpT >= 0 && !runner.busy) {
      jumpT += dt;
      const u = jumpT / CFG.meenu.jumpTime;
      if (u >= 1) { jumpT = -1; meenu.extraY = 0; if (jumpQueued) startJump(); } else { meenu.extraY = 4 * CFG.meenu.jumpHeight * u * (1 - u); meenu.state = 'jump'; }
    }
    if (!runner.busy) meenu.pos[1] = groundY(meenu.pos[0], meenu.pos[2]);
    meenu.update(dt, groundY(meenu.pos[0], meenu.pos[2]));

    // welcome sign when she walks in
    world.triggers.forEach(tr => {
      if (offGroup(tr)) return;
      if (tr.id === 'welcome' && !welcomed && Math.hypot(meenu.pos[0] - tr.x, meenu.pos[2] - tr.z) < tr.r) {
        welcomed = true;
        welcomeEl.classList.remove('show');
        void welcomeEl.offsetWidth;
        welcomeEl.classList.add('show');
        playFx(CFG.sound.start);
        BG.confetti(innerWidth / 2, innerHeight * 0.25, 120);
        say(`Welcome to Jungle Park${BG.name() ? ', ' + BG.name() : ''}!`, 3);
      }
    });
    // bouncy circles: walking onto one starts bouncing
    if (!runner.busy && !race.active) {
      const tr = world.tramps.find(k => {
        if (offGroup(k)) return false;
        const dx = meenu.pos[0] - k.x, dz = meenu.pos[2] - k.z;
        const lx = Math.cos(k.rot) * dx - Math.sin(k.rot) * dz, lz = Math.sin(k.rot) * dx + Math.cos(k.rot) * dz;
        return (lx / k.rx) ** 2 + (lz / k.rz) ** 2 < 1;
      });
      if (tr && !trampCooldown && !JP.turns.busyFor({ tramp: tr }, meenu)) {
        trampCooldown = true;
        const def = world.activities.find(a => a.kind === 'bounce' && a.tramp === tr) || Object.assign({}, world.activities.find(a => a.kind === 'bounce') || {}, { kind: 'bounce', name: 'bouncy circles', tramp: tr });
        runner.start(def);
        moveTarget = null;
      } else if (!tr) trampCooldown = false;
    }
    // laps of the track when she runs it herself
    if (!runner.busy && !race.active && world.track && onTrack(meenu.pos[0], meenu.pos[2])) {
      const t2 = world.track;
      const a = Math.atan2((meenu.pos[2] - t2.cz) / t2.hd, (meenu.pos[0] - t2.cx) / t2.hw);
      if (lapAngle !== null) lapSum += JP.wrapAngle(a - lapAngle);
      lapAngle = a;
      if (Math.abs(lapSum) >= Math.PI * 2) {
        lapSum = 0;
        game.finish({ name: 'running track' }, 'laps', CFG.activities.lapStars, true);
      }
    } else if (!runner.busy) lapAngle = null;
    // birds now and then
    birdTimer -= dt;
    if (birdTimer < 0) { birdTimer = rand(15, 30); BG.animalSound('bird'); }
    updateStars(dt, t);
    kidsPark.update(dt);
    shop.update(dt);
    cats.update(dt);
    updateCars(dt);
    if (spot.now === 'globe') updateGlobes(dt, t);
    if (spot.now === 'flags') flagGames.forEach(f => f.update(dt, nightNow));
    boardGames.forEach(o => { if (o.def.off) return; o.update(dt, nightNow); });
    if (blocks.held && (runner.busy || race.active)) dropBlock(); // going on a ride? put the block down first
    checkKnock(dir);
    blocks.update(dt, blocks.held ? { pos: meenu.pos, heading: meenu.heading } : null);
    updateBall(dt);
    updateHints();
    world.people.forEach(k => { if (offGroup(k)) return; k.wave = Math.max(0, (k.wave || 0) - dt); k.state = k.keeperPose || (k.wave > 0 ? 'wave' : 'idle'); k.update(dt, groundY(k.pos[0], k.pos[2])); });
  }

  /* ------------------------------------------------------------------------
   * Camera, drawing, loop
   * ---------------------------------------------------------------------- */
  /* Two views share one smoothed anchor (her position) and one yaw, and blend
     between each other's eye/target so switching glides instead of jumping. */
  let view = BG.setting('view', CFG.camera.startView) === 'pov' ? 'pov' : 'park';
  let povDist = CFG.camera.pov.distance;
  let povBlend = view === 'pov' ? 1 : 0;
  let camYaw = view === 'pov' ? meenu.heading + Math.PI : rad(CFG.camera.yaw);
  let placeDropNow = 0; // how far the camera comes down at the shop (smoothed; negative = up, at the flag pole)
  let placePitchNow = rad(CFG.camera.pitch); // the park camera's look-down angle (the flag pole looks down less)
  let placeDistNow = camDist;                // the park camera's distance (the whiteboard brings it closer)
  let aimBlend = 0, lastAim = null;          // Meenu's view looks up at something (the flag)
  let topView = false, topBlend = 0, topSpeed = 0; // driving, seen from high above (V in the car)
  const topLead = [0, 0];
  /** The car she is driving right now (null if she isn't). */
  function drivingCar() {
    const s = runner.current;
    return runner.def && runner.def.car && s && s.drive ? runner.def.car : null;
  }
  const camAnchor = meenu.pos.slice();
  let spinYaw = 0, spinPitch = 0; // Ctrl + arrows (reset when the view changes)
  let petBlend = 0, lastPetCat = null, petSide = 0; // Meenu's view swings aside while she pets a cat
  let buyBlend = 0, lastBuy = null; // the close-up while she buys something at the shop
  function insidePoly(q, x, z) {
    let inside = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      if ((q[i][2] > z) !== (q[j][2] > z) && x < ((q[j][0] - q[i][0]) * (z - q[i][2])) / (q[j][2] - q[i][2]) + q[i][0]) inside = !inside;
    }
    return inside;
  }
  function updateCamera(dt) {
    const C = CFG.camera, P = C.pov;
    povBlend = Math.max(0, Math.min(1, povBlend + (view === 'pov' ? 1 : -1) * dt / Math.max(0.05, C.switchTime)));
    const b = povBlend * povBlend * (3 - 2 * povBlend); // ease in and out
    // her spot (a big jump, like being helped out of a corner, snaps instead of gliding)
    const want = [meenu.pos[0], meenu.pos[1] + (meenu.extraY || 0) * b * 0.5, meenu.pos[2]];
    const rate = C.follow + (P.follow - C.follow) * b;
    const k = Math.hypot(want[0] - camAnchor[0], want[2] - camAnchor[2]) > 6 ? 1 : 1 - Math.exp(-rate * dt);
    for (let i = 0; i < 3; i++) camAnchor[i] += (want[i] - camAnchor[i]) * k;
    // which way the camera looks: north in park view, where she faces in Meenu's view
    // Ctrl + arrows: spin around her and look up / down
    if (spinKeys.size) {
      const sp = rad(C.spinSpeed) * dt;
      spinKeys.forEach(k => {
        const m = SPIN[k];
        if (m === 'l') spinYaw += sp;
        if (m === 'r') spinYaw -= sp;
        if (m === 'u') spinPitch += sp * 0.7;
        if (m === 'd') spinPitch -= sp * 0.7;
      });
      spinYaw = JP.wrapAngle(spinYaw);
      // park view: keep the camera's look-down angle within pitchLimits; Meenu's view: look up/down within its limits
      const lo = view === 'pov' ? rad(C.pov.spinPitchLimits[0]) : rad(C.pitch - C.pitchLimits[1]);
      const hi = view === 'pov' ? rad(C.pov.spinPitchLimits[1]) : rad(C.pitch - C.pitchLimits[0]);
      spinPitch = Math.max(lo, Math.min(hi, spinPitch));
    }
    // some places (the shop) turn the park camera to look at them
    const placeYaw = runner.def && runner.def.camYaw !== undefined && runner.i > 0 ? runner.def.camYaw : null;
    if (topView && !drivingCar()) setTop(false, true); // out of the car: back down (the sails come back)
    const yawWant = (topView ? rad(C.yaw) : view === 'pov' ? meenu.heading + Math.PI : placeYaw !== null ? placeYaw : rad(C.yaw)) + spinYaw;
    const turnRate = view === 'pov' && !topView ? P.turnFollow : C.turnFollow;
    camYaw = JP.wrapAngle(camYaw + JP.wrapAngle(yawWant - camYaw) * (1 - Math.exp(-turnRate * dt)));
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw), A = camAnchor;
    // park view
    // some places (the shop) bring the camera down a little, so the counter shows above the menu cards
    const placeDrop = runner.def && runner.def.camDrop !== undefined && runner.i > 0 ? runner.def.camDrop : 0;
    placeDropNow += (placeDrop - placeDropNow) * (1 - Math.exp(-3 * dt));
    const placePitch = runner.def && runner.def.camPitch !== undefined && runner.i > 0 ? rad(runner.def.camPitch) : rad(C.pitch);
    placePitchNow += (placePitch - placePitchNow) * (1 - Math.exp(-3 * dt));
    const pitch = placePitchNow - spinPitch; // looking up = camera lower
    const parkLook = [A[0] - sy * C.lookAhead, A[1] + C.targetHeight - placeDropNow, A[2] - cy * C.lookAhead];
    // some places (the whiteboard) bring the park camera closer, so the board is big enough to see
    const placeDist = runner.def && runner.def.camDist !== undefined && runner.i > 0 ? Math.min(camDist, runner.def.camDist) : camDist;
    placeDistNow += (placeDist - placeDistNow) * (1 - Math.exp(-3 * dt));
    const dist = placeDistNow;
    const parkEye = [parkLook[0] + sy * Math.cos(pitch) * dist, parkLook[1] + Math.sin(pitch) * dist, parkLook[2] + cy * Math.cos(pitch) * dist];
    parkEye[1] = Math.max(parkEye[1], A[1] + 0.35); // never under the ground
    // Meenu's view
    let povLook = [A[0] - sy * P.lookAhead, A[1] + P.lookHeight + Math.tan(spinPitch) * P.lookAhead, A[2] - cy * P.lookAhead];
    // some places make Meenu's view look up at something (the flag on its pole)
    const aim = runner.def && runner.def.camAim && runner.i > 0 ? runner.def.camAim : null;
    if (aim) lastAim = aim;
    aimBlend = Math.max(0, Math.min(1, aimBlend + (aim ? 1 : -1) * dt / 0.8));
    if (aimBlend > 0 && lastAim) povLook = V.lerp(povLook, lastAim, aimBlend * aimBlend * (3 - 2 * aimBlend) * 0.85);
    const povEye = [A[0] + sy * povDist, A[1] + P.eyeHeight, A[2] + cy * povDist];
    cam.eye = V.lerp(parkEye, povEye, b);
    // under a shade sail (e.g. up on the green slide), keep the camera below the fabric
    world.roofs.forEach(q => {
      if (offGroup(q) || !insidePoly(q, cam.eye[0], cam.eye[2])) return;
      const low = Math.min(...q.map(p => p[1])) - 0.35;
      if (cam.eye[1] > low) cam.eye[1] = Math.max(A[1] + 0.8, low);
    });
    cam.target = V.lerp(parkLook, povLook, b);
    cam.fov = C.fov + (P.fov - C.fov) * b;
    // Meenu's view while she pets a cat: swing round to the side so you can see her and the cat
    const petting = view === 'pov' && runner.def && runner.def.kind === 'pet' && runner.i >= 2 ? runner.def.cat : null;
    if (petting) lastPetCat = petting;
    petBlend = Math.max(0, Math.min(1, petBlend + (petting ? 1 : -1) * dt / 0.6));
    if (petBlend > 0.001 && lastPetCat) {
      const c = lastPetCat.pos, m = meenu.pos;
      const mid = [(c[0] + m[0]) / 2, (c[1] + m[1]) / 2, (c[2] + m[2]) / 2];
      let dx = c[0] - m[0], dz = c[2] - m[2];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      if (!petSide) petSide = ((cam.eye[0] - mid[0]) * -dz + (cam.eye[2] - mid[2]) * dx) >= 0 ? 1 : -1; // stay on the side the camera is on
      const sx = -dz * petSide, sz = dx * petSide;
      const eye = [mid[0] + sx * P.petSide - dx * 0.5, mid[1] + P.petHeight, mid[2] + sz * P.petSide - dz * 0.5];
      const k = petBlend * petBlend * (3 - 2 * petBlend);
      cam.eye = V.lerp(cam.eye, eye, k);
      cam.target = V.lerp(cam.target, [mid[0], mid[1] + 0.3, mid[2]], k);
    } else petSide = 0;
    // buying at the shop: the camera comes in close, a little to the side, to see the shopkeeper hand it over
    const buying = shop.closeUp(meenu);
    if (buying) lastBuy = buying;
    const SC = CFG.shop.closeUp || {};
    buyBlend = Math.max(0, Math.min(1, buyBlend + (buying ? 1 : -1) * dt / Math.max(0.05, SC.blendTime || 0.7)));
    if (buyBlend > 0.001 && lastBuy) {
      const m = lastBuy.kid, kp = lastBuy.keeper;
      let dx = kp[0] - m[0], dz = kp[2] - m[2];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      const tw = SC.toward !== undefined ? SC.toward : 0.5;
      const mid = [m[0] + (kp[0] - m[0]) * tw, m[1], m[2] + (kp[2] - m[2]) * tw];
      // her right-hand side (seen from behind her) unless the parent turned it round (side < 0)
      const sx = -dz, sz = dx, side = SC.side !== undefined ? SC.side : 1.5, back = SC.back !== undefined ? SC.back : 1.9;
      const eye = [mid[0] + sx * side - dx * back, mid[1] + (SC.height || 1.5), mid[2] + sz * side - dz * back];
      const k = buyBlend * buyBlend * (3 - 2 * buyBlend);
      cam.eye = V.lerp(cam.eye, eye, k);
      cam.target = V.lerp(cam.target, [mid[0], mid[1] + (SC.lookHeight || 0.95), mid[2]], k);
      cam.fov += ((SC.fov || cam.fov) - cam.fov) * k;
    }
    // driving, seen from high above (like an old top-down car game): north at the top,
    // higher up when going fast, looking a little ahead of the car
    topBlend = Math.max(0, Math.min(1, topBlend + (topView ? 1 : -1) * dt / Math.max(0.05, C.switchTime * 1.4)));
    if (topBlend > 0.001) {
      const T = C.top, car = drivingCar();
      const speed = car ? car.speed : 0;
      topSpeed += (Math.abs(speed) - topSpeed) * (1 - Math.exp(-1.5 * dt));
      const lx = car ? Math.sin(car.heading) * speed * T.lead : 0, lz = car ? Math.cos(car.heading) * speed * T.lead : 0;
      topLead[0] += (lx - topLead[0]) * (1 - Math.exp(-2 * dt));
      topLead[1] += (lz - topLead[1]) * (1 - Math.exp(-2 * dt));
      const h = T.height + Math.min(T.maxZoom, topSpeed * T.speedZoom);
      const c = [A[0] + topLead[0], A[1], A[2] + topLead[1]];
      const eye = [c[0] + sy * h * T.tilt, c[1] + h, c[2] + cy * h * T.tilt];
      const k = topBlend * topBlend * (3 - 2 * topBlend);
      cam.eye = V.lerp(cam.eye, eye, k);
      cam.target = V.lerp(cam.target, c, k);
      cam.fov += (T.fov - cam.fov) * k;
    }
    updateViewBtn();
  }

  /* The eyes button (top right) and the V key switch views. */
  const viewBtn = document.createElement('button');
  viewBtn.type = 'button';
  viewBtn.className = 'view-btn';
  viewBtn.setAttribute('aria-label', 'Change the camera view');
  viewBtn.addEventListener('pointerdown', e => e.preventDefault()); // don't keep focus, or Space would press it
  viewBtn.addEventListener('click', () => { startAudio(); toggleView(); });
  document.body.appendChild(viewBtn);
  /* The tip under it: "V change view". At the start and when she gets into the car it grows for a
     few seconds and says where the next press goes ("Press V for the view from up high"). */
  const TIP = CFG.camera.tip || {};
  const viewTip = document.createElement('div');
  viewTip.className = 'view-tip';
  viewTip.setAttribute('aria-hidden', 'true');
  viewTip.addEventListener('pointerdown', e => e.preventDefault());
  viewTip.addEventListener('click', () => { startAudio(); toggleView(); });
  if (TIP.show !== false) document.body.appendChild(viewTip);
  let tipUntil = TIP.nudgeAtStart === false ? 0 : performance.now() + 1000 * (TIP.nudgeTime || 8);
  let tipShown = '', tipCar = false;
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function updateViewTip(car, next) {
    if (car && !tipCar && TIP.nudgeInCar !== false) tipUntil = performance.now() + 1000 * (TIP.nudgeTime || 8);
    tipCar = car;
    const big = performance.now() < tipUntil;
    const want = (big ? 'big:' : '') + next;
    if (want === tipShown) return;
    tipShown = want;
    const label = (TIP.labels || {})[next] || '';
    const text = big ? (TIP.nudgeText || 'Press {key} for {label}') : (TIP.text || '{key} change view');
    viewTip.innerHTML = esc(text.replace('{label}', label)).replace('{key}', '<span class="vk">' + esc(TIP.key || 'V') + '</span>');
    viewTip.classList.toggle('big', big);
  }
  let lastViewSwitch = -Infinity;
  function toggleView() {
    if (performance.now() - lastViewSwitch < 700) return; // key mashing shouldn't spin the camera
    lastViewSwitch = performance.now();
    if (drivingCar()) { // in the car: park view -> from high above -> Meenu's view -> park view
      if (topView) { setTop(false, true); setView('pov'); } else if (view === 'park') setTop(true); else setView('park');
      return;
    }
    setView(view === 'pov' ? 'park' : 'pov');
  }
  /** The top-down car view on or off (the shade sails are away while it's on). */
  function setTop(on, quiet) {
    if (topView === on) return;
    topView = on;
    if (on) { view = 'park'; spinYaw = 0; spinPitch = 0; }
    updateViewBtn();
    if (quiet) return;
    BG.sfx.pop();
    if (on) sayOnce('top', 'Up high, like a bird!', 2);
  }
  /** The button shows where the next press of V goes. */
  function updateViewBtn() {
    const car = !!drivingCar();
    const next = car ? (topView ? 'pov' : view === 'park' ? 'top' : 'park') : (view === 'pov' ? 'park' : 'pov');
    const txt = next === 'top' ? '🚁' : next === 'pov' ? '👀' : '🏞️';
    if (viewBtn.textContent !== txt) {
      viewBtn.textContent = txt;
      viewBtn.title = next === 'top' ? 'Look from high up (V)' : next === 'pov' ? "Meenu's view (V)" : 'Park view (V)';
    }
    viewBtn.classList.toggle('pov', view === 'pov' && !topView);
    updateViewTip(car, next);
  }
  function setView(v, quiet) {
    view = v === 'pov' ? 'pov' : 'park';
    spinYaw = 0;
    spinPitch = 0;
    updateViewBtn();
    if (quiet) return;
    BG.sfx.pop();
    sayOnce(view, view === 'pov' ? `Look with ${BG.name() || 'Meenu'}'s eyes!` : 'The whole park!', 2);
  }
  setView(view, true);

  function drawList() {
    const list = [meshes.sky, meshes.clouds, meshes.nightSky, meshes.halo, meshes.moon, meshes.outer, meshes.inner, meshes.shadows, meshes.pools, meshes.statics, meshes.glow, meshes.windows].concat(meshes.textured, kidsPark.meshes());
    if (!topView && topBlend < 0.02) list.push(meshes.fabrics, meshes.tentEdges); // the shade sails (away while driving seen from above)
    [spot, poolSpot].forEach(S => { const sp = S.parts[S.now]; if (sp) list.push(sp.mesh, sp.shadeMesh); });
    if (spot.now === 'flags') flagGames.forEach(f => f.meshes().forEach(m => list.push(m)));
    boardGames.forEach(o => { if (!o.def.off) o.meshes().forEach(m => list.push(m)); });
    world.dynamics.forEach(d => list.push(d.mesh));
    stars.forEach(s => list.push(s.mesh));
    world.people.forEach(k => { if (!offGroup(k)) k.list.forEach(m => list.push(m)); });
    shop.meshes().forEach(m => list.push(m));
    cats.meshes().forEach(m => list.push(m));
    liveCars().forEach(c => c.meshes().forEach(m => list.push(m)));
    if (spot.now === 'globe') globes.forEach(o => { list.push(o.sphere); list.push(o.pin); });
    blocks.meshes().forEach(m => list.push(m));
    balls.forEach(b => b.meshes().forEach(m => list.push(m)));
    meenu.list.forEach(m => list.push(m));
    if (moveTarget) {
      ring.visible = true;
      const sc = 1 + Math.sin(performance.now() / 150) * 0.12;
      JP.setModel(ring, M.mul(M.translate(moveTarget[0], groundY(moveTarget[0], moveTarget[1]) + 0.03, moveTarget[1]), M.scale(sc, 1, sc)));
    } else ring.visible = false;
    list.push(ring);
    return list;
  }

  /* ------------------------------------------------------------------------
   * Times of day (js/daytime.js): sun, sky, lamps, stars and moon
   * ---------------------------------------------------------------------- */
  daytime = new JP.DayTime(CFG.daytime);
  daytime.setMode(BG.setting('timeOfDay', CFG.daytime.start), true);
  env.lamps = new Float32Array(32);
  let skyKey = '';
  let lastTimeName = daytime.name;
  function applyDaytime(dt) {
    const T = daytime.update(dt);
    if (daytime.name !== lastTimeName) { if (daytime.name === 'sunset' && CFG.sound.azaan.atSunset) playAzaan('sunset'); lastTimeName = daytime.name; }
    const az = rad(T.sunAzimuth), el = rad(T.sunElevation);
    env.sunDir = V.norm([Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]);
    env.sunCol = T.sunColor.map(v => v * T.sunStrength);
    env.skyCol = T.skyLight.map(v => v * T.skyStrength);
    env.groundCol = T.groundLight.map(v => v * T.groundStrength);
    env.fogCol = T.skyHorizon.slice();
    env.clear = T.skyHorizon.slice();
    const key = T.skyTop.concat(T.skyHorizon).map(v => v.toFixed(3)).join();
    if (key !== skyKey) { skyKey = key; renderer.reshape(meshes.sky, skyBuilder(T.skyTop, T.skyHorizon)); }
    meshes.clouds.tint = T.clouds;
    [[meshes.nightSky, 1], [meshes.moon, 1], [meshes.halo, 0.22]].forEach(([m, k]) => { m.alpha = T.stars * k; m.visible = T.stars > 0.01; });
    const D = CFG.daytime;
    meshes.glow.emissive = JP.rgb(D.lampColor).map(v => v * T.lamps * D.glowBrightness);
    meshes.windows.emissive = JP.rgb(D.windowColor).map(v => v * T.lamps * D.glowBrightness * 0.85);
    meshes.shadows.alpha = CFG.world.shadowStrength * T.shadows;
    meshes.pools.alpha = T.lamps * D.poolBrightness;
    meshes.pools.visible = T.lamps > 0.01;
    meshes.shadows.visible = T.shadows > 0.01;
    // the 8 lamps that matter most around her light the ground
    env.lamps.fill(0);
    if (T.lamps > 0.01) {
      const ax = camAnchor[0], az2 = camAnchor[2];
      world.lamps
        .filter(l => l.live && !offGroup(l))
        .map(l => [l, Math.hypot(l.x - ax, l.z - az2) - l.reach * 1.2])
        .sort((p, q) => p[1] - q[1])
        .slice(0, 8)
        .forEach(([l], i) => { env.lamps.set([l.x, l.y, l.z, l.reach], i * 4); });
      env.lampCol = JP.rgb(D.lampColor).map(v => v * T.lamps * D.lampBrightness);
    } else env.lampCol = [0, 0, 0];
    meenu.faceLight = T.face;
    nightNow = T.lamps;
    kidsPark.crowd = T.kids;
  }
  // the sun / moon button (and the T key): morning -> day -> sunset -> night
  const todBtn = document.createElement('button');
  todBtn.type = 'button';
  todBtn.className = 'tod-btn';
  todBtn.setAttribute('aria-label', 'Change the time of day');
  todBtn.addEventListener('pointerdown', e => e.preventDefault());
  todBtn.addEventListener('click', () => { startAudio(); nextDaytime(); });
  document.body.appendChild(todBtn);
  function updateTodButton() {
    const look = CFG.daytime.times[daytime.name] || {};
    todBtn.textContent = look.icon || '☀️';
    todBtn.title = 'Time of day (T)';
    todBtn.dataset.time = daytime.name;
  }
  let lastTod = -Infinity;
  /** After an azaan: the next time of day (only when it's set to a fixed time, not 'cycle' or 'clock'). */
  function advanceDaytime() {
    if (!CFG.daytime.order.includes(daytime.mode)) return;
    lastTod = -Infinity;
    nextDaytime();
  }
  function nextDaytime() {
    if (performance.now() - lastTod < 900) return;
    lastTod = performance.now();
    const name = daytime.next();
    updateTodButton();
    BG.sfx.twinkle && BG.sfx.twinkle();
    const look = CFG.daytime.times[name];
    if (look && look.say) say(look.say, 2);
  }
  updateTodButton();
  setInterval(() => { if (daytime.mode === 'cycle' || daytime.mode === 'clock') updateTodButton(); }, 2000);

  Object.values(GROUPS).forEach(syncGroup); // things the parent switched off: out of the way from the start
  makeStars();
  buildMarkers();
  updateCamera(1);
  cam.update(canvas.clientWidth, canvas.clientHeight);
  let last = performance.now();
  let probeTick = 0, faceBlocked = false;
  let lastError = '';
  /** Run one part of a frame; if it breaks, tell the console (once) and keep the game going. */
  function safely(what, fn) {
    try { fn(); } catch (e) {
      const msg = what + ': ' + (e && e.message);
      if (msg !== lastError) { lastError = msg; console.error('Jungle Park, ' + what + ':', e); }
    }
  }
  function frame(now) {
    requestAnimationFrame(frame); // ask for the next frame first, so one bad frame can't stop the game
    // the browser's frame time can be a little before the time the game started: never step backwards
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = Math.max(last, now);
    const t = now / 1000;
    if (!BG.isPaused() && running) safely('update', () => update(dt, t));
    safely('moving parts', () => world.dynamics.forEach(d => d.update(dt, t, d.mesh)));
    safely('music', () => updateMusic(dt));
    safely('camera', () => updateCamera(dt));
    renderer.resize();
    cam.update(canvas.clientWidth, canvas.clientHeight);
    const skyAt = M.translate(cam.eye[0], 0, cam.eye[2]);
    [meshes.sky, meshes.nightSky, meshes.halo, meshes.moon].forEach(m => JP.setModel(m, skyAt));
    applyDaytime(dt);
    const list = drawList();
    // every few frames: is something (the sign, a slide, a pillar) in front of her face?
    if (probeTick++ % 3 === 0) {
      const pr = cam.project(meenu.headCenter);
      faceBlocked = pr.inFront && renderer.blocked(list, cam, env, meenu.meshes.head, pr.x, pr.y, meenu.list);
    }
    renderer.draw(list, cam, env);
    meenu.placeFace(cam, faceBlocked);
    safely('bubbles', placeMarkers);
    safely('shop bubble', () => shop.placeDom());
  }
  requestAnimationFrame(frame);
  setTimeout(() => BG.buddySay('Let\'s walk into Jungle Park! Use the arrows, or click!', null), 1200);

  /* ------------------------------------------------------------------------
   * Idle helper and scorecard
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (runner.busy) return;
    const done = (BG.score.today().collections.places || []);
    const list = world.activities.filter(d => d.el);
    const fresh = list.filter(d => done.indexOf(d.name) < 0);
    const pool = (fresh.length ? fresh : list).slice().sort((a, b) =>
      Math.hypot(a.marker[0] - meenu.pos[0], a.marker[2] - meenu.pos[2]) - Math.hypot(b.marker[0] - meenu.pos[0], b.marker[2] - meenu.pos[2]));
    const d = pool[0];
    if (d) BG.buddySay(pick([`Let's go to the ${d.name}!`, `How about the ${d.name}?`, `Click the bubble for the ${d.name}!`]), d.el.style.display === 'none' ? null : d.el.firstChild);
  }

  function scorecard() {
    const st = BG.score.today().stats;
    const ICON = { 'green slide': '🛝', 'gray slide': '🛝', 'red slide': '🛝', 'nest swing': '🧺', 'spring rider': '🐞', 'bouncy circles': '🦘', crocodile: '🐊', bench: '🪑', 'running track': '🏃', 'spinning wheel': '🎡', 'merry-go-round': '🎠', 'splash pool': '🏊', 'giant slide': '🛝', shop: '🍭', race: '🏆', kitty: '🐱', 'toy car': '🚗', globe: '🌍', 'flag pole': '🚩', bell: '🔔', telescope: '🔭', pole: '🚒' , whiteboard: '🧑‍🏫' };
    const COLOR = { 'green slide': '#1f6b4a', 'gray slide': '#8d97a1', 'red slide': '#e0262f' };
    const places = (BG.score.today().collections.places || []).map(n => ({ text: ICON[n] || '⭐', color: COLOR[n] || '#e3f6ff' }));
    return {
      rows: [
        { icon: '🛝', value: st.slides || 0, label: 'Slides' },
        { icon: '🧺', value: st.swings || 0, label: 'Swings' },
        { icon: '🦘', value: st.bounces || 0, label: 'Bounces' },
        { icon: '🐊', value: st.crocRides || 0, label: 'Crocodile rides' },
        { icon: '🐞', value: st.riders || 0, label: 'Spring rides' },
        { icon: '🎠', value: st.merry || 0, label: 'Merry-go-round rides' },
        { icon: '🏃', value: st.laps || 0, label: 'Laps of the track' },
        { icon: '🪑', value: st.benches || 0, label: 'Rests on a bench' },
        { icon: '🏊', value: st.splashes || 0, label: 'Splash pool' },
        { icon: '🍭', value: st.treats || 0, label: 'Treats from the shop' },
        { icon: '🛍️', value: st.starsSpent || 0, label: 'Stars spent at the shop' },
        { icon: '💖', value: st.thankYous || 0, label: 'Thank yous' },
        { icon: '🏁', value: st.races || 0, label: 'Races' },
        { icon: '🐱', value: st.catPets || 0, label: 'Kitties petted' },
        { icon: '🚗', value: st.drives || 0, label: 'Car drives' },
        { icon: '🌍', value: st.countries || 0, label: 'Countries found' },
        { icon: '🚩', value: st.flags || 0, label: 'Flags raised' },
        { icon: '🧑‍🏫', value: st.boardPics || 0, label: 'Pictures found on the whiteboard' },
        { icon: '🧱', value: st.stacks || 0, label: 'Blocks stacked' },
        { icon: '💥', value: st.knockdowns || 0, label: 'Towers knocked down' },
        { icon: '⚽', value: st.kicks || 0, label: 'Ball kicks' },
        { icon: '🏆', value: st.racesWon || 0, label: 'Races won' },
        { icon: '⭐', value: st.starsFound || 0, label: 'Stars found' },
      ],
      collections: [
        { label: `Places she played today (${places.length})`, items: places },
        { label: 'Flags raised today', items: (BG.score.today().collections.flags || []).map(n => ({ text: n, color: '#e8f4ff' })) },
        { label: 'Whiteboard pictures today', items: (BG.score.today().collections.pictures || []).map(n => ({ text: n, color: '#fff8e1' })) },
        { label: 'Treats today', items: (BG.score.today().collections.treats || []).map(n => ({ text: ((CFG.shop.items.find(i => i.name === n) || {}).emoji) || '🍬', color: '#fff0f6' })) },
      ],
    };
  }
})();
