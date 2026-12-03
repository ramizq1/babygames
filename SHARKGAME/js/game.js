/*
 * Meenu's Shark Maze — a gentle maze game for little ones.
 *
 * Meenu swims from START (bottom) to FINISH (top) through a new random maze every level.
 * Four baby sharks (yellow, green, pink, orange) wait in a small tank inside the big tank.
 * Each one swims out after its own random 30–60 second timer and chases Meenu at its own
 * random speed. Meenu has 3 lives; a shark touching her costs one.
 *
 * Pictures (normal/scared/happy/hurt .jpg) are looked for in assets/img/, then assets/.
 * If a picture is missing, a cartoon face is drawn instead.
 */
(function () {
  'use strict';

  var MG = window.MazeGen;
  var Sound = window.Sound;
  var DX = MG.DX, DY = MG.DY, OPP = MG.OPP;
  var UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  var TAU = Math.PI * 2;
  var FONT = '"Fredoka", "Baloo 2", "Comic Sans MS", "Chalkboard SE", "Trebuchet MS", system-ui, sans-serif';

  // =========================================================== things you may want to tweak
  var CFG = {
    lives: 5,
    alarmRepeats: 3,         // the first time sharks come out, sharkreleased.wav plays 3 times
    alarmGap: 0.5,           //   with a 0.5 second pause between plays
    sharkBaseMin: 1.1,       // every shark gets its own random speed in this range (maze cells / second)
    sharkBaseMax: 2.0,
    rampEvery: 8,            // once out, sharks get faster every 8 seconds…
    rampStep: 0.15,          //   …by another 15% of their normal speed
    maxSpeedMult: 3,         //   …but never more than 3x normal (beyond that they'd be impossible to escape)
    boosterAfter: 5,        // a booster appears this many seconds into each try
    powerTime: 10,           // PAUSER / INVISIBILITY / SPEEDER last this long
    superWait: 10,           // after SUPERPOWER the sharks wait this long in the tank…
    superBoost: 1,         //   …and come out 50% faster than they were
    // chance of each booster (SUPERPOWER is the rare shiny one)
    boosterOdds: { pauser: 28, invisibility: 28, speeder: 28, superpower: 16 },
    minCellTouch: 30,        // smallest maze square in pixels; bigger mazes scroll to follow Meenu
    minCellMouse: 26,
    sharkStep: 0.3,          // one notch on the "Shark speed" bar adds or takes away this much
    sharkOffsetMin: -5,
    sharkOffsetMax: 5,
    sharkMinSpeed: 0.4,
    meenuMin: 1,
    meenuMax: 10,
    meenuDefault: 5,         // Meenu's speed is 1.6 + 0.4 x bar value cells / second (5 -> 3.6)
    catchDistance: 0.6,      // how close (in cells) a shark must get to catch Meenu
    imageFolders: ['assets/img/', 'assets/']
  };
  function meenuSpeed() { return (1.6 + settings.meenu * 0.4) * (power.kind === 'speeder' ? 2 : 1); }

  /*
   * Difficulty tiers. `cells` is roughly how many squares the maze has (levels get much bigger),
   * `wait` is how many seconds the baby sharks stay in their tank, `braid` is how many dead ends
   * get opened up (more = easier), `exits` / `entrances` are the ways out of / into the maze.
   */
  function levelInfo(lv) {
    if (lv <= 2) {
      return { tier: 'Easy', cells: [160, 210, 260][lv - 1], wait: 10, braid: 0.6, corridor: 0.5, exits: 3, entrances: 3 };
    }
    if (lv <= 5) {
      return { tier: 'Medium', cells: [400, 480, 560][lv - 3], wait: 8, braid: 0.45, corridor: 0.65, exits: 3, entrances: 2 };
    }
    if (lv <= 8) {
      return { tier: 'Hard', cells: [760, 880, 1000][lv - 6], wait: 5, braid: 0.33, corridor: 0.75, exits: 2, entrances: 2 };
    }
    return { tier: 'Extremely hard', cells: Math.min(2600, 1300 + (lv - 9) * 150), wait: 5, braid: 0.25, corridor: 0.85, exits: 2, entrances: 2 };
  }

  var SHARK_LOOKS = [
    { name: 'YELLOW', body: '#FFD23F', dark: '#C98A00', belly: '#FFF6CC', fin: '#FFBE1A' },
    { name: 'GREEN', body: '#5BD27C', dark: '#20914A', belly: '#DDF8E4', fin: '#3CC165' },
    { name: 'PINK', body: '#FF86C2', dark: '#D1448B', belly: '#FFE3F1', fin: '#FF69B0' },
    { name: 'ORANGE', body: '#FFA04A', dark: '#D0660A', belly: '#FFE6CC', fin: '#FF8A24' }
  ];

  var WALL_COLORS = [
    { fill: '#9B5DE5', dark: '#6A2FB8', light: '#D2B3FF' },
    { fill: '#FF6F91', dark: '#C93F63', light: '#FFC6D4' },
    { fill: '#5E60CE', dark: '#3A3CA4', light: '#B6B8FF' },
    { fill: '#D65DB1', dark: '#9E3283', light: '#F8BCE6' },
    { fill: '#E8742A', dark: '#A94C0D', light: '#FFCBA6' }
  ];

  var MOODS = ['normal', 'scared', 'happy', 'hurt'];

  // =========================================================== little helpers
  function $(id) { return document.getElementById(id); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  function easeOutBack(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function rrect(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // =========================================================== saved settings
  var STORE_KEY = 'meenu-shark-maze-v1';
  var settings = { shark: 0, meenu: CFG.meenuDefault, muted: false };
  var bestLevel = 1;

  function loadStore() {
    try {
      var s = JSON.parse(window.localStorage.getItem(STORE_KEY) || '{}');
      if (typeof s.shark === 'number') settings.shark = clamp(Math.round(s.shark), CFG.sharkOffsetMin, CFG.sharkOffsetMax);
      if (typeof s.meenu === 'number') settings.meenu = clamp(Math.round(s.meenu), CFG.meenuMin, CFG.meenuMax);
      settings.muted = !!s.muted;
      if (typeof s.best === 'number') bestLevel = Math.max(1, Math.round(s.best));
    } catch (e) { /* storage blocked: keep defaults */ }
  }
  function saveStore() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify({
        shark: settings.shark, meenu: settings.meenu, muted: settings.muted, best: bestLevel
      }));
    } catch (e) { /* ignore */ }
  }

  // =========================================================== Meenu's pictures
  var pics = {}; // mood -> square canvas, cropped from the photo

  function loadPictures() {
    MOODS.forEach(function (m) { loadPicture(m, 0); });
  }
  function loadPicture(m, i) {
    if (i >= CFG.imageFolders.length) return; // not found: the cartoon face is used
    var img = new Image();
    img.onload = function () {
      try { pics[m] = squareCrop(img); } catch (e) { pics[m] = null; }
      mood = ''; // force the top-bar portrait to repaint
    };
    img.onerror = function () { loadPicture(m, i + 1); };
    img.src = CFG.imageFolders[i] + m + '.jpg';
  }
  function squareCrop(img) {
    var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(w, h);
    if (!s) throw new Error('empty picture');
    var size = Math.min(512, s);
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    cv.getContext('2d').drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
    return cv;
  }
  function pictureFor(m) { return pics[m] || pics.normal || null; }

  // =========================================================== page elements & game state
  var stage = $('stage');
  var canvas = $('game');
  var ctx = canvas.getContext('2d');
  var bg = document.createElement('canvas');
  var portrait = $('portrait');
  var portraitWrap = $('portraitWrap');

  var level = 1, lives = CFG.lives, levelMult = 1, wall = WALL_COLORS[0];
  var maze = null, outline = null, meenu = null, sharks = [];
  var state = 'title';       // title | ready | playing | caught | won | over
  var paused = false;
  var timer = 0;             // countdown for the caught / won pauses
  var winShown = false;
  var freshLevel = false;    // true until Meenu first moves in a new level
  var catcher = null;
  var gates = [0, 0, 0, 0];  // the 4 tank doors (up, right, down, left): 0 closed .. 1 open
  var playTime = 0;          // seconds of play in this round (a booster appears after CFG.boosterAfter)
  var booster = null;        // the booster waiting on the map: { kind, c, r, born }
  var boosterUsed = false;   // only one booster per round
  var power = { kind: '', left: 0, grace: 0 }; // the power Meenu has right now
  var rampWarned = false;
  var mood = '';
  var dist = null, distKey = -1;
  var bubbles = [], parts = [], texts = [];
  var shake = 0, clock = 0, decorSeed = 1, overlayAt = 0;
  var view = { cell: 40, margin: 12, w: 100, h: 100, dpr: 1, worldW: 100, worldH: 100, camX: 0, camY: 0, bgScale: 1 };
  var keys = [];
  var nudge = -1;            // a quick tap still moves Meenu one square
  var pad = { active: false, id: null, dir: -1 };
  var finger = { active: false, id: null, x: 0, y: 0 };
  var reduceMotion = mq('(prefers-reduced-motion: reduce)');
  var touchFirst = mq('(hover: none) and (pointer: coarse)');

  // =========================================================== levels & rounds
  function pickSize(lv) {
    var r = stage.getBoundingClientRect();
    var W = Math.max(240, r.width - 6), H = Math.max(240, r.height - 6);
    var aspect = clamp(W / H, 0.55, 1.0);   // never wider than tall: the swim to the top stays long
    var cells = levelInfo(lv).cells;
    var cols = clamp(Math.round(Math.sqrt(cells * aspect)), 9, 41);
    var rows = clamp(Math.round(cells / cols), 11, 70);
    if (cells <= 260) { // small mazes: match the screen's shape so they fill it without scrolling
      rows = clamp(Math.round((cols + 0.6) / aspect - 0.6), 11, 70);
    }
    return { cols: cols, rows: rows };
  }

  function makeMaze(lv) {
    var size = pickSize(lv), info = levelInfo(lv);
    maze = MG.generate({
      cols: size.cols,
      rows: size.rows,
      braid: info.braid,
      corridor: info.corridor,
      exits: info.exits,
      entrances: info.entrances
    });
    outline = tankOutline();
    decorSeed = (Math.random() * 1e9) >>> 0;
    makeBubbles();
  }

  function buildLevel(lv) {
    level = lv;
    if (lv > bestLevel) { bestLevel = lv; saveStore(); }
    makeMaze(lv);
    freshLevel = true;
    levelMult = Math.min(1.2, 1 + (lv - 1) * 0.02);
    wall = WALL_COLORS[(lv - 1) % WALL_COLORS.length];
    parts = [];
    texts = [];
    resetRound();
    layout();
    $('levelNum').textContent = lv;
    bump($('levelBadge'));
  }

  /** Before Meenu's first move in a level, re-shape the maze if the screen changed shape (phone turned, window resized). */
  function refitMaze() {
    var want = pickSize(level);
    if (want.cols === maze.cols && want.rows === maze.rows) return;
    makeMaze(level);
    var s = maze.start;
    meenu = { c: s.c, r: s.r, dir: -1, t: 0, x: s.c, y: s.r, moving: false, trail: 0, pop: 0 };
    sharks = SHARK_LOOKS.map(makeShark);
    dist = null;
    distKey = -1;
  }

  /** The glass walls of the small tank (unit edges, minus the 4 doors) and the 4 door edges. */
  function tankOutline() {
    var t = maze.tank, segs = [], i;
    function doorAt(side, c, r) {
      for (var k = 0; k < t.doors.length; k++) {
        var d = t.doors[k];
        if (d.d === side && d.c === c && d.r === r) return k;
      }
      return -1;
    }
    var doorSegs = [];
    function add(x1, y1, x2, y2, side, c, r) {
      var k = doorAt(side, c, r);
      if (k >= 0) doorSegs[k] = [x1, y1, x2, y2];
      else segs.push([x1, y1, x2, y2]);
    }
    for (i = 0; i < t.w; i++) add(t.x + i, t.y, t.x + i + 1, t.y, UP, t.x + i, t.y);
    for (i = 0; i < t.h; i++) add(t.x + t.w, t.y + i, t.x + t.w, t.y + i + 1, RIGHT, t.x + t.w - 1, t.y + i);
    for (i = t.w - 1; i >= 0; i--) add(t.x + i + 1, t.y + t.h, t.x + i, t.y + t.h, DOWN, t.x + i, t.y + t.h - 1);
    for (i = t.h - 1; i >= 0; i--) add(t.x, t.y + i + 1, t.x, t.y + i, LEFT, t.x, t.y + i);
    return { segs: segs, doors: doorSegs };
  }

  function resetRound() {
    var s = maze.start;
    meenu = { c: s.c, r: s.r, dir: -1, t: 0, x: s.c, y: s.r, moving: false, trail: 0, pop: 0 };
    sharks = SHARK_LOOKS.map(makeShark);
    catcher = null;
    gates = [0, 0, 0, 0];
    playTime = 0;
    booster = null;
    boosterUsed = false;
    rampWarned = false;
    setPower('', 0);
    dist = null;
    distKey = -1;
    state = 'ready';
    hideToast();
    showPrompt(true);
  }

  function tankBox() {
    var t = maze.tank;
    return { x0: t.x - 0.05, x1: t.x + t.w - 0.95, y0: t.y - 0.15, y1: t.y + t.h - 0.85 };
  }
  function newTankTarget(s) {
    var b = tankBox();
    s.tx = rand(b.x0, b.x1);
    s.ty = rand(b.y0, b.y1);
  }
  function makeShark(look, i) {
    var b = tankBox();
    var s = {
      look: look,
      door: i,                                        // each shark has its own door (0 up, 1 right, 2 down, 3 left)
      factor: 1,                                      // extra speed carried over (SUPERPOWER makes it 1.5x)
      outTime: 0,                                     // seconds since it got out (it speeds up every 5 s)
      state: 'tank',                                  // tank | releasing | chase
      wait: levelInfo(level).wait,                    // seconds until the sharks are let out
      base: rand(CFG.sharkBaseMin, CFG.sharkBaseMax), // its own random speed
      smart: rand(0.72, 0.92),                        // how often it picks the best way to Meenu
      x: rand(b.x0, b.x1), y: rand(b.y0, b.y1), tx: 0, ty: 0,
      c: 0, r: 0, dir: -1, last: -1, t: 0, phase: 0,
      facing: Math.random() < 0.5 ? -1 : 1, tilt: 0,
      wig: rand(0, 6), mouth: 0, trail: rand(0, 0.3)
    };
    newTankTarget(s);
    return s;
  }
  /** How much faster than normal a shark is now: +25% for every 5 s it has been out, times any SUPERPOWER bonus. */
  function speedMult(s) {
    var ramp = 1 + CFG.rampStep * Math.floor(s.outTime / CFG.rampEvery);
    return Math.min(CFG.maxSpeedMult, s.factor * ramp);
  }
  function sharkSpeed(s) {
    return Math.max(CFG.sharkMinSpeed, s.base * levelMult * speedMult(s) + settings.shark * CFG.sharkStep);
  }

  function announceLevel() {
    Sound.stop('levelSuccess');
    Sound.play('levelLoaded');
    showBanner('Level ' + level, levelInfo(level).tier);
  }

  // =========================================================== input
  var NONE = { p: -1, s: -1, keep: false };

  /** Which way does the player want Meenu to go? p = first choice, s = second choice. */
  function wanted() {
    if (pad.active && pad.dir >= 0) return { p: pad.dir, s: -1, keep: true };
    if (keys.length) {
      return { p: keys[keys.length - 1], s: keys.length > 1 ? keys[keys.length - 2] : -1, keep: true };
    }
    if (finger.active) {
      // the finger stays put on screen while the maze scrolls, so work out where it points every frame
      var r = canvas.getBoundingClientRect();
      var fx = (finger.cx - r.left + view.camX - view.margin) / view.cell - 0.5;
      var fy = (finger.cy - r.top + view.camY - view.margin) / view.cell - 0.5;
      var dx = fx - meenu.x, dy = fy - meenu.y;
      var ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax < 0.3 && ay < 0.3) return NONE;
      var h = dx > 0 ? RIGHT : LEFT, v = dy > 0 ? DOWN : UP;
      if (ax >= ay) return { p: h, s: ay > 0.3 ? v : -1, keep: false };
      return { p: v, s: ax > 0.3 ? h : -1, keep: false };
    }
    return NONE;
  }

  function clearInput() {
    keys.length = 0;
    nudge = -1;
    pad.active = false;
    pad.dir = -1;
    finger.active = false;
    markPad();
  }

  // =========================================================== game update
  function update(dt) {
    clock += dt;
    if (shake > 0) shake = Math.max(0, shake - dt);
    updateBubbles(dt);
    updateParts(dt);
    if (!maze || paused) return;
    if (meenu.pop > 0) meenu.pop = Math.max(0, meenu.pop - dt * 2.5);

    var i, s;
    if (state === 'title' || state === 'ready') {
      for (i = 0; i < sharks.length; i++) swimInTank(sharks[i], dt);
      if (state === 'ready') moveMeenu(dt);
    } else if (state === 'playing') {
      stepPlaying(dt);
    } else if (state === 'caught' || state === 'won') {
      timer -= dt;
      for (i = 0; i < sharks.length; i++) {
        s = sharks[i];
        if (s.state === 'tank') swimInTank(s, dt);
        else s.wig += dt * 4;
      }
      if (state === 'caught') {
        if (catcher) catcher.mouth = 0.5 + 0.5 * Math.sin(clock * 16);
        if (timer <= 0) afterCaught();
      } else if (timer <= 0 && !winShown) {
        showWinCard();
      }
    }

    for (i = 0; i < 4; i++) {
      var opening = false;
      for (var j = 0; j < sharks.length; j++) {
        if (sharks[j].state === 'releasing' && sharks[j].door === i) opening = true;
      }
      gates[i] = clamp(gates[i] + (opening ? 3.5 : -2.5) * dt, 0, 1);
    }
    followCamera(dt);
    refreshMood();
  }

  function stepPlaying(dt) {
    var i, s, out = [];
    var frozen = power.kind === 'pauser';
    playTime += dt;
    updatePower(dt);

    // the booster for this try pops up after a while
    if (!booster && !boosterUsed && playTime >= CFG.boosterAfter) spawnBooster();

    for (i = 0; i < sharks.length; i++) {
      s = sharks[i];
      if (s.state !== 'tank') continue;
      if (frozen) continue;
      s.wait -= dt;
      swimInTank(s, dt);
      if (s.wait <= 0) out.push(s);
    }
    if (out.length) releaseSharks(out);

    moveMeenu(dt);
    if (meenu.y <= 0.5) { winLevel(); return; }

    if (booster && Math.hypot(booster.c - meenu.x, booster.r - meenu.y) < 0.6) takeBooster();

    refreshDistances();
    frozen = power.kind === 'pauser'; // (may have just been picked up)
    if (!frozen) {
      for (i = 0; i < sharks.length; i++) {
        s = sharks[i];
        if (s.state === 'releasing') leaveTank(s, dt);
        else if (s.state === 'chase') {
          var before = Math.floor(s.outTime / CFG.rampEvery);
          s.outTime += dt;
          if (Math.floor(s.outTime / CFG.rampEvery) > before && !rampWarned && speedMult(s) > s.factor) {
            rampWarned = true;
            toast('Watch out, the sharks are getting <b style="color:#FF4B5C">faster</b>!');
          }
          chase(s, dt);
        }
      }
    }

    var safe = power.kind === 'invisibility' || power.grace > 0; // invisible sharks can't touch her
    for (i = 0; i < sharks.length; i++) {
      s = sharks[i];
      if (s.state === 'tank' || (s.state === 'releasing' && s.phase === 0)) { s.mouth = 0; continue; }
      var d = Math.hypot(s.x - meenu.x, s.y - meenu.y);
      s.mouth = frozen ? 0 : clamp((1.7 - d) / 1.1, 0, 1); // opens its mouth as it gets close
      if (!safe && d < CFG.catchDistance) { caught(s); return; }
    }
  }

  // ---------- boosters
  var BOOSTERS = {
    pauser: { name: 'PAUSER', color: '#2EA8E6', dark: '#1572A8', sound: 'pauser', text: 'The sharks are frozen!' },
    invisibility: { name: 'INVISIBILITY', color: '#9B5DE5', dark: '#6A2FB8', sound: 'invisibility', text: 'The sharks vanished!' },
    speeder: { name: 'SPEEDER', color: '#FF9F1C', dark: '#C46A00', sound: 'speeder', text: 'Meenu is super fast!' },
    superpower: { name: 'SUPERPOWER', color: '#FFD23F', dark: '#C98A00', sound: 'superpower', text: 'All sharks back in the tank!' }
  };

  function pickBoosterKind() {
    var odds = CFG.boosterOdds, total = 0, k;
    for (k in odds) total += odds[k];
    var roll = Math.random() * total;
    for (k in odds) {
      roll -= odds[k];
      if (roll < 0) return k;
    }
    return 'speeder';
  }

  /** Put this try's booster somewhere Meenu can reach: not too close, not too far, away from sharks. */
  function spawnBooster() {
    var d = maze.distancesFrom(meenu.c, meenu.r, true);
    var good = [], ok = [];
    var near = Math.max(4, Math.round(Math.sqrt(maze.cols * maze.rows) * 0.25));
    for (var r = 1; r < maze.rows; r++) {
      for (var c = 0; c < maze.cols; c++) {
        var v = d[r * maze.cols + c];
        if (v < 2 || maze.isTank(c, r)) continue;
        var nearShark = sharks.some(function (s) { return s.state !== 'tank' && Math.hypot(s.x - c, s.y - r) < 3; });
        if (nearShark) continue;
        if (v >= 3 && v <= near + 6) good.push([c, r]);
        else ok.push([c, r]);
      }
    }
    var pool = good.length ? good : ok;
    if (!pool.length) return;
    var p = pool[Math.floor(Math.random() * pool.length)];
    booster = { kind: pickBoosterKind(), c: p[0], r: p[1], born: clock };
    boosterUsed = true;
    Sound.play('boosterAppear');
    var b = BOOSTERS[booster.kind];
    toast('A <b style="color:' + b.dark + '">' + b.name + '</b> booster appeared! Go get it!');
    sparkleBurst(booster.c, booster.r, b.color, 14);
  }

  function takeBooster() {
    var kind = booster.kind, b = BOOSTERS[kind];
    sparkleBurst(booster.c, booster.r, b.color, 22);
    booster = null;
    Sound.play(b.sound);
    meenu.pop = 1;
    addText(b.name + '!', meenu.x, meenu.y - 0.9, b.dark, 1.8);
    toast('<b style="color:' + b.dark + '">' + b.name + '</b> ' + b.text);
    if (kind === 'superpower') {
      superpower();
      setPower('', 0);
    } else {
      setPower(kind, CFG.powerTime);
    }
  }

  /** SUPERPOWER: every shark is whisked back into the tank, then comes out again 50% faster. */
  function superpower() {
    var b = tankBox();
    for (var i = 0; i < sharks.length; i++) {
      var s = sharks[i];
      if (s.state !== 'tank') sparkleBurst(s.x, s.y, s.look.body, 10);
      s.factor = Math.min(CFG.maxSpeedMult, speedMult(s) * CFG.superBoost);
      s.outTime = 0;
      s.state = 'tank';
      s.phase = 0;
      s.dir = -1;
      s.t = 0;
      s.mouth = 0;
      s.wait = CFG.superWait;
      s.x = rand(b.x0, b.x1);
      s.y = rand(b.y0, b.y1);
      newTankTarget(s);
    }
    rampWarned = false;
    showBanner('SUPERPOWER!', 'Sharks back in the tank');
  }

  function setPower(kind, seconds) {
    power.kind = kind;
    power.left = seconds;
    power.grace = 0;
    renderPower();
  }

  function updatePower(dt) {
    if (power.grace > 0) power.grace = Math.max(0, power.grace - dt);
    if (!power.kind) return;
    power.left -= dt;
    if (power.left <= 0) {
      var was = power.kind;
      setPower('', 0);
      if (was === 'invisibility') power.grace = 1.2; // a moment to get away as they reappear
      toast('The ' + BOOSTERS[was].name + ' booster wore off');
    }
    renderPower();
  }

  var powerShown = '';
  function renderPower() {
    var el = $('power');
    if (!el) return;
    var label = power.kind ? BOOSTERS[power.kind].name + ' ' + Math.ceil(power.left) : '';
    if (label === powerShown) return;
    powerShown = label;
    el.classList.toggle('hidden', !power.kind);
    if (power.kind) {
      el.style.setProperty('--pc', BOOSTERS[power.kind].color);
      el.style.setProperty('--pd', BOOSTERS[power.kind].dark);
      el.innerHTML = '<span class="power-name">' + BOOSTERS[power.kind].name + '</span><span class="power-time">' + Math.ceil(power.left) + '</span>';
    }
  }

  function sparkleBurst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = i / n * TAU + rand(-0.3, 0.3), sp = rand(1.2, 2.8);
      parts.push({
        k: 'star', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.8, max: 0.8,
        size: rand(0.08, 0.16), rot: rand(0, TAU), vr: rand(-6, 6), color: i % 3 ? color : '#FFFFFF', front: true
      });
    }
  }

  // ---------- Meenu
  function chooseMeenuDir(w, cur) {
    var m = meenu;
    if (w.p >= 0 && maze.canMove(m.c, m.r, w.p)) return w.p;
    if (w.s >= 0 && maze.canMove(m.c, m.r, w.s)) return w.s;
    // keep sliding along a corridor while a key is held, so turns can be pressed early
    if (w.keep && w.p >= 0 && cur >= 0 && maze.canMove(m.c, m.r, cur)) return cur;
    return -1;
  }

  function moveMeenu(dt) {
    var m = meenu, w = wanted();
    // A quick tap that was already let go still counts: it is used at the next square.
    if (w !== NONE) nudge = -1;
    else if (nudge >= 0) w = { p: nudge, s: -1, keep: false, tap: true };

    if (m.dir >= 0 && w.p === OPP[m.dir]) { // turn straight around in the middle of a corridor
      m.c += DX[m.dir];
      m.r += DY[m.dir];
      m.t = 1 - m.t;
      m.dir = OPP[m.dir];
      if (w.tap) { nudge = -1; w = NONE; }
    }
    var move = meenuSpeed() * dt, guard = 0;
    while (move > 1e-6 && guard++ < 8) {
      if (m.dir < 0) {
        var d0 = chooseMeenuDir(w, -1);
        if (w.tap) { nudge = -1; w = NONE; }
        if (d0 < 0) break;
        if (state === 'ready') beginRound();
        m.dir = d0;
        m.t = 0;
      }
      var rem = 1 - m.t;
      if (move < rem) {
        m.t += move;
        move = 0;
      } else {
        move -= rem;
        m.c += DX[m.dir];
        m.r += DY[m.dir];
        m.t = 0;
        if (m.r === 0) { m.dir = -1; break; } // in the FINISH lane
        m.dir = chooseMeenuDir(w, m.dir);
        if (w.tap) { nudge = -1; w = NONE; }
        if (m.dir < 0) break;
      }
    }
    m.x = m.c + (m.dir >= 0 ? DX[m.dir] * m.t : 0);
    m.y = m.r + (m.dir >= 0 ? DY[m.dir] * m.t : 0);
    m.moving = m.dir >= 0;
    if (m.moving) {
      m.trail -= dt;
      if (m.trail <= 0) {
        m.trail = 0.09;
        spawnBubble(m.x - DX[m.dir] * 0.42, m.y - DY[m.dir] * 0.42, 0.9);
      }
    }
  }

  // ---------- sharks
  function face(s, dx, dy, dt) {
    if (Math.abs(dx) > 1e-4 && Math.abs(dx) >= Math.abs(dy) * 0.3) s.facing = dx > 0 ? 1 : -1;
    var len = Math.hypot(dx, dy), target = 0;
    if (len > 1e-4) target = clamp(dy / len, -1, 1) * 0.5;
    s.tilt += (target - s.tilt) * Math.min(1, dt * 8);
  }

  function swimInTank(s, dt) {
    s.wig += dt * 6;
    var dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
    if (d < 0.05) { newTankTarget(s); return; }
    var step = Math.min(d, 0.8 * dt);
    s.x += dx / d * step;
    s.y += dy / d * step;
    face(s, dx, dy, dt);
  }

  /** Let one or more sharks out of the tank (they all share the same timer, so usually all at once). */
  function releaseSharks(list) {
    var firstOut = true, i;
    for (i = 0; i < sharks.length; i++) if (sharks[i].state !== 'tank') firstOut = false;
    for (i = 0; i < list.length; i++) {
      list[i].state = 'releasing';
      list[i].phase = 0;
    }
    if (firstOut) Sound.playRepeated('sharkReleased', CFG.alarmRepeats, CFG.alarmGap);
    else if (!Sound.isPlaying('sharkReleased')) Sound.play('sharkReleased');
    var name = function (s) { return '<b style="color:' + s.look.dark + '">' + s.look.name + '</b>'; };
    if (list.length === sharks.length) toast('Uh-oh! The baby sharks are out!');
    else if (list.length === 1) toast('Uh-oh! The ' + name(list[0]) + ' shark is out!');
    else toast('Uh-oh! ' + list.map(name).join(' & ') + ' sharks are out!');
  }

  /** Swim to its own door, wait for that gate, then out into the maze. */
  function leaveTank(s, dt) {
    s.wig += dt * 10;
    var door = maze.tank.doors[s.door];
    var tx = s.phase === 0 ? door.c : door.oc;
    var ty = s.phase === 0 ? door.r : door.or;
    var dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy);
    var step = Math.max(1.5, sharkSpeed(s)) * dt;
    if (d <= step) {
      s.x = tx;
      s.y = ty;
      if (s.phase === 0) {
        if (gates[s.door] >= 0.95) s.phase = 1;
      } else {
        s.state = 'chase';
        s.c = door.oc;
        s.r = door.or;
        s.dir = -1;
        s.t = 0;
        s.last = door.d;
      }
    } else {
      s.x += dx / d * step;
      s.y += dy / d * step;
    }
    face(s, dx, dy, dt);
  }

  function sharkCanMove(c, r, d) {
    if (!maze.canMove(c, r, d)) return false;
    var nc = c + DX[d], nr = r + DY[d];
    return nr > 0 && !maze.isTank(nc, nr); // never into the FINISH lane or back into the tank
  }

  function sharkChoice(s) {
    var options = [], d;
    for (d = 0; d < 4; d++) if (sharkCanMove(s.c, s.r, d)) options.push(d);
    if (!options.length) return -1;
    var ahead = options.filter(function (o) { return s.last < 0 || o !== OPP[s.last]; });
    if (!ahead.length) ahead = options; // dead end: turn around
    if (dist && Math.random() < s.smart) {
      var best = [], bestD = 1e9;
      ahead.forEach(function (o) {
        var v = dist[(s.r + DY[o]) * maze.cols + s.c + DX[o]];
        if (v < 0) v = 9999;
        if (v < bestD) { bestD = v; best = [o]; } else if (v === bestD) best.push(o);
      });
      return best[Math.floor(Math.random() * best.length)];
    }
    return ahead[Math.floor(Math.random() * ahead.length)];
  }

  function chase(s, dt) {
    s.wig += dt * 12 * Math.min(2, speedMult(s)); // faster sharks wag their tails faster
    var ox = s.x, oy = s.y;
    var move = sharkSpeed(s) * dt, guard = 0;
    while (move > 1e-6 && guard++ < 8) {
      if (s.dir < 0) {
        s.dir = sharkChoice(s);
        if (s.dir < 0) break;
        s.t = 0;
      }
      var rem = 1 - s.t;
      if (move < rem) {
        s.t += move;
        move = 0;
      } else {
        move -= rem;
        s.c += DX[s.dir];
        s.r += DY[s.dir];
        s.t = 0;
        s.last = s.dir;
        s.dir = sharkChoice(s);
        if (s.dir < 0) break;
      }
    }
    s.x = s.c + (s.dir >= 0 ? DX[s.dir] * s.t : 0);
    s.y = s.r + (s.dir >= 0 ? DY[s.dir] * s.t : 0);
    face(s, s.x - ox, s.y - oy, dt);
    s.trail -= dt;
    if (s.trail <= 0) {
      s.trail = 0.25;
      spawnBubble(s.x - s.facing * 0.45, s.y, 0.7);
    }
  }

  function refreshDistances() {
    var c = clamp(Math.round(meenu.x), 0, maze.cols - 1);
    var r = clamp(Math.round(meenu.y), 0, maze.rows - 1);
    var key = r * maze.cols + c;
    if (dist && key === distKey) return;
    distKey = key;
    dist = maze.distancesFrom(c, r, true);
  }

  // =========================================================== big moments
  function beginRound() {
    state = 'playing';
    freshLevel = false;
    showPrompt(false);
    Sound.play('startMoving');
    addText('GO!', meenu.x, meenu.y - 0.9, '#FF4FA3', 1.1);
  }

  function caught(s) {
    state = 'caught';
    timer = 2.4;
    catcher = s;
    booster = null;
    setPower('', 0);
    lives = Math.max(0, lives - 1);
    renderHearts(true);
    Sound.stop('sharkReleased');
    Sound.play('levelFailed');
    shake = reduceMotion ? 0 : 0.45;
    try { // a little buzz on phones (only allowed after the player has tapped)
      var ua = navigator.userActivation;
      if (navigator.vibrate && (!ua || ua.hasBeenActive)) navigator.vibrate([120, 60, 160]);
    } catch (e) { /* ignore */ }
    addText('OOPS!', meenu.x, meenu.y - 0.9, '#FF4B5C', 1.8);
    burstStars(meenu.x, meenu.y, 14);
    toast(lives > 0
      ? 'Oh no, a shark caught Meenu! <b>' + lives + '</b> ' + (lives === 1 ? 'life' : 'lives') + ' left'
      : 'Oh no, a shark caught Meenu!');
  }

  function afterCaught() {
    if (lives > 0) {
      // same level number, brand-new maze, so the last route can't just be repeated
      makeMaze(level);
      freshLevel = true;
      parts = [];
      texts = [];
      resetRound();
      layout();
      showBanner('New maze!', 'Level ' + level);
      addText('Try again!', meenu.x, meenu.y - 1, '#2E86DE', 1.8);
    } else {
      state = 'over';
      hideToast();
      $('overLevel').textContent = level;
      $('overBest').textContent = bestLevel;
      showOverlay('ovOver');
    }
  }

  function winLevel() {
    state = 'won';
    timer = 1.9;
    winShown = false;
    meenu.pop = 1;
    booster = null;
    setPower('', 0);
    Sound.stop('sharkReleased');
    Sound.play('levelSuccess');
    confetti();
    addText('YAY!', meenu.x, meenu.y + 1.2, '#FF4FA3', 1.9);
    toast('Yay! Meenu made it to the <b style="color:#FF4FA3">FINISH</b>!');
  }

  function showWinCard() {
    winShown = true;
    $('winLevel').textContent = level;
    showOverlay('ovWin');
  }

  function nextLevel() {
    hideOverlays();
    hideToast();
    buildLevel(level + 1);
    announceLevel();
  }

  function restartGame() {
    hideOverlays();
    lives = CFG.lives;
    renderHearts(false);
    buildLevel(1);
    announceLevel();
  }

  function startFromTitle() {
    Sound.unlock();
    Sound.startMusic();
    hideOverlays();
    clearInput();
    state = 'ready';
    showPrompt(true);
    announceLevel();
  }

  // =========================================================== Meenu's face in the top bar
  function computeMood() {
    if (state === 'won') return 'happy';
    if (state === 'caught' || state === 'over') return 'hurt';
    for (var i = 0; i < sharks.length; i++) if (sharks[i].state !== 'tank') return 'scared';
    return 'normal';
  }
  function refreshMood() {
    var m = computeMood();
    if (m === mood) return;
    if (mood && meenu) meenu.pop = 1;
    mood = m;
    paintPortrait();
  }
  function paintPortrait() {
    var g = portrait.getContext('2d'), n = portrait.width;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, n, n);
    drawFace(g, n / 2, n / 2, n / 2 - 1, mood || 'normal', true);
    portraitWrap.className = 'portrait-wrap ' + (mood || 'normal');
    portraitWrap.setAttribute('aria-label', 'Meenu is ' + ({ normal: 'calm', scared: 'scared', happy: 'happy', hurt: 'hurt' })[mood || 'normal']);
  }

  // =========================================================== bubbles, sparkles, words
  function newBubble(anywhere) {
    return {
      x: rand(-0.4, maze.cols - 0.6),
      y: anywhere ? rand(-0.5, maze.rows - 0.5) : maze.rows - 0.3 + rand(0, 0.4),
      r: rand(0.04, 0.11),
      sp: rand(0.25, 0.6),
      ph: rand(0, TAU)
    };
  }
  function makeBubbles() {
    bubbles = [];
    var n = Math.min(160, Math.round(maze.cols * maze.rows / 7));
    for (var i = 0; i < n; i++) bubbles.push(newBubble(true));
  }
  function updateBubbles(dt) {
    for (var i = 0; i < bubbles.length; i++) {
      bubbles[i].y -= bubbles[i].sp * dt;
      if (bubbles[i].y < -0.7) bubbles[i] = newBubble(false);
    }
  }

  function spawnBubble(x, y, life) {
    parts.push({
      k: 'bubble', x: x + rand(-0.12, 0.12), y: y + rand(-0.1, 0.1),
      vx: rand(-0.15, 0.15), vy: -rand(0.4, 0.8), life: life, max: life, size: rand(0.04, 0.09)
    });
  }
  function burstStars(x, y, n) {
    var colors = ['#FFD23F', '#FF86C2', '#5BD27C', '#FFA04A'];
    for (var i = 0; i < n; i++) {
      var a = i / n * TAU + rand(-0.2, 0.2), sp = rand(1.6, 3.2);
      parts.push({
        k: 'star', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9, max: 0.9,
        size: rand(0.12, 0.2), rot: rand(0, TAU), vr: rand(-6, 6), color: colors[i % 4], front: true
      });
    }
  }
  function confetti() {
    var colors = ['#FF4FA3', '#FFD23F', '#5BD27C', '#FFA04A', '#2EA8E6', '#9B5DE5'];
    var left = view.camX / view.cell - 0.5, top = view.camY / view.cell - 0.5; // rain on what is on screen
    var across = view.w / view.cell;
    for (var i = 0; i < 150; i++) {
      parts.push({
        k: 'confetti', x: left + rand(0, across), y: top - rand(0.3, 1.6),
        vx: rand(-0.8, 0.8), vy: rand(1.5, 3.8), life: rand(2.2, 3.4), max: 3.4,
        size: rand(0.1, 0.18), rot: rand(0, TAU), vr: rand(-8, 8), color: colors[i % colors.length], front: true
      });
    }
  }
  function updateParts(dt) {
    var i;
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.k === 'star') {
        p.vx *= 0.94; p.vy *= 0.94; p.rot += p.vr * dt;
      } else if (p.k === 'confetti') {
        p.vx += Math.sin(clock * 3 + i) * 0.6 * dt;
        p.vy = Math.min(p.vy + 1.2 * dt, 4);
        p.rot += p.vr * dt;
      }
    }
    for (i = texts.length - 1; i >= 0; i--) {
      texts[i].life -= dt;
      if (texts[i].life <= 0) texts.splice(i, 1);
    }
  }
  function addText(s, x, y, color, life) {
    texts.push({ s: s, x: x, y: y, color: color, life: life, max: life });
  }

  // =========================================================== sizing & the still background
  function px(cx) { return view.margin + (cx + 0.5) * view.cell; }
  function py(cy) { return view.margin + (cy + 0.5) * view.cell; }

  function layout() {
    if (!maze) return;
    if (freshLevel && (state === 'title' || state === 'ready')) refitMaze();
    var r = stage.getBoundingClientRect();
    var availW = Math.floor(Math.max(120, r.width - 6)), availH = Math.floor(Math.max(120, r.height - 6));
    // Fit the whole maze if the squares stay a comfortable size; otherwise keep that size and scroll.
    var fit = Math.floor(Math.min(availW / (maze.cols + 0.6), availH / (maze.rows + 0.6)));
    var minCell = touchFirst ? CFG.minCellTouch : CFG.minCellMouse;
    var cell = fit >= minCell ? Math.min(fit, 96) : minCell;
    var margin = Math.round(cell * 0.3);
    var worldW = maze.cols * cell + margin * 2, worldH = maze.rows * cell + margin * 2;
    var w = Math.min(worldW, availW), h = Math.min(worldH, availH);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    // keep the cached background to ~5 million pixels so giant mazes don't run phones out of memory
    var bgScale = Math.min(dpr, Math.sqrt(5e6 / (worldW * worldH)));
    view = { cell: cell, margin: margin, w: w, h: h, dpr: dpr, worldW: worldW, worldH: worldH, camX: 0, camY: 0, bgScale: bgScale };
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.style.borderRadius = Math.round(margin * 1.8) + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (meenu) followCamera(0);
    buildBackground();
  }

  /** Keep Meenu in view when the maze is bigger than the screen (dt = 0 jumps straight there). */
  function followCamera(dt) {
    var v = view;
    if (!meenu || (v.worldW <= v.w && v.worldH <= v.h)) { v.camX = 0; v.camY = 0; return; }
    var tx = clamp(px(meenu.x) - v.w / 2, 0, v.worldW - v.w);
    var ty = clamp(py(meenu.y) - v.h * 0.55, 0, v.worldH - v.h); // a little more room above her (where she's going)
    var k = dt > 0 ? Math.min(1, dt * 6) : 1;
    v.camX += (tx - v.camX) * k;
    v.camY += (ty - v.camY) * k;
  }

  function buildBackground() {
    var v = view, c = v.cell, cols = maze.cols, rows = maze.rows;
    bg.width = Math.max(1, Math.round(v.worldW * v.bgScale));
    bg.height = Math.max(1, Math.round(v.worldH * v.bgScale));
    var g = bg.getContext('2d');
    g.setTransform(v.bgScale, 0, 0, v.bgScale, 0, 0);
    g.clearRect(0, 0, v.worldW, v.worldH);
    var x0 = v.margin, y0 = v.margin, W = cols * c, H = rows * c;
    var rnd = MG.mulberry32(decorSeed);
    var i;

    // aquarium frame
    var fr = g.createLinearGradient(0, 0, 0, v.worldH);
    fr.addColorStop(0, '#FFFFFF');
    fr.addColorStop(1, '#C9F1FF');
    g.fillStyle = fr;
    rrect(g, 0, 0, v.worldW, v.worldH, v.margin * 1.8);
    g.fill();

    g.save();
    rrect(g, x0, y0, W, H, c * 0.35);
    g.clip();

    // water + light rays
    var wg = g.createLinearGradient(0, y0, 0, y0 + H);
    wg.addColorStop(0, '#BDF5FF');
    wg.addColorStop(0.55, '#86DDF6');
    wg.addColorStop(1, '#55C3EC');
    g.fillStyle = wg;
    g.fillRect(x0, y0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.09)';
    for (i = 0; i < 4; i++) {
      var rx = x0 + W * (0.06 + i * 0.25 + rnd() * 0.08);
      g.beginPath();
      g.moveTo(rx, y0);
      g.lineTo(rx + c * 0.8, y0);
      g.lineTo(rx + c * 0.8 + H * 0.3, y0 + H);
      g.lineTo(rx + H * 0.3 - c * 0.4, y0 + H);
      g.closePath();
      g.fill();
    }

    // FINISH lane (top row)
    var fg = g.createLinearGradient(0, y0, 0, y0 + c);
    fg.addColorStop(0, '#FFF6C4');
    fg.addColorStop(1, '#FFD45C');
    g.fillStyle = fg;
    g.fillRect(x0, y0, W, c);
    var sq = c * 0.16;
    for (var sx = 0, k = 0; sx < W; sx += sq, k++) {
      for (var row = 0; row < 2; row++) {
        g.fillStyle = (k + row) % 2 ? '#2B2D42' : '#FFFFFF';
        g.fillRect(x0 + sx, y0 + row * sq, Math.min(sq, W - sx), sq);
      }
    }
    maze.exits.forEach(function (ec) { // a little rainbow over each way out
      var ax = x0 + (ec + 0.5) * c, ay = y0 + c;
      var bands = ['#FF5D73', '#FFA04A', '#FFD23F', '#5BD27C', '#3FA7F5', '#9B5DE5'];
      g.lineWidth = c * 0.055;
      for (var b = 0; b < bands.length; b++) {
        g.strokeStyle = bands[b];
        g.beginPath();
        g.arc(ax, ay, c * (0.46 - b * 0.055), Math.PI, TAU);
        g.stroke();
      }
    });
    g.font = '700 ' + Math.round(c * 0.4) + 'px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(3, c * 0.1);
    g.strokeStyle = '#FFFFFF';
    var ftx = x0 + W / 2, fty = y0 + c * 0.64;
    g.strokeText('FINISH', ftx, fty);
    g.fillStyle = '#FF4FA3';
    g.fillText('FINISH', ftx, fty);

    // START lane (bottom row): sand
    var sy = y0 + (rows - 1) * c;
    var sg = g.createLinearGradient(0, sy, 0, sy + c);
    sg.addColorStop(0, '#FFF0BE');
    sg.addColorStop(1, '#F4C46C');
    g.fillStyle = sg;
    g.fillRect(x0, sy, W, c);
    var pebbles = ['#E8B45F', '#F8DCA4', '#D99E50', '#FFF6DE'];
    for (i = 0; i < cols * 4; i++) {
      g.fillStyle = pebbles[i % 4];
      g.beginPath();
      g.ellipse(x0 + rnd() * W, sy + c * (0.5 + rnd() * 0.45), c * (0.025 + rnd() * 0.04), c * (0.018 + rnd() * 0.025), 0, 0, TAU);
      g.fill();
    }
    for (i = 0; i < Math.max(2, Math.round(cols / 4)); i++) { // starfish and shells, away from Meenu's spot
      var dc = rnd() * (cols - 1);
      if (Math.abs(dc - maze.start.c) < 1.2) dc = (dc + cols / 2) % (cols - 1);
      var fx = x0 + (dc + 0.5) * c, fy = sy + c * (0.62 + rnd() * 0.15);
      if (i % 2 === 0) drawStarfish(g, fx, fy, c * 0.17, rnd() * TAU);
      else drawShell(g, fx, fy, c * 0.15);
    }
    var spx = x0 + (maze.start.c + 0.5) * c, spy = sy + c * 0.5;
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.beginPath();
    g.arc(spx, spy, c * 0.43, 0, TAU);
    g.fill();
    g.setLineDash([c * 0.09, c * 0.07]);
    g.lineWidth = Math.max(2, c * 0.05);
    g.strokeStyle = '#FF9F43';
    g.stroke();
    g.setLineDash([]);
    g.font = '700 ' + Math.round(c * 0.3) + 'px ' + FONT;
    g.lineWidth = Math.max(3, c * 0.08);
    g.strokeStyle = '#FFFFFF';
    var stx = x0 + Math.max(c * 0.9, (spx - x0) / 2);
    if (Math.abs(stx - spx) < c * 0.9) stx = spx + c * 1.4;
    g.strokeText('START', stx, spy);
    g.fillStyle = '#E07B00';
    g.fillText('START', stx, spy);

    // the small shark tank's water
    var t = maze.tank;
    g.fillStyle = 'rgba(20, 100, 190, 0.16)';
    rrect(g, x0 + t.x * c, y0 + t.y * c, t.w * c, t.h * c, c * 0.2);
    g.fill();
    for (i = 0; i < t.w * 3; i++) { // pebbles on the tank floor
      g.fillStyle = ['#FFFFFF', '#FFD6EA', '#D9F3FF'][i % 3];
      g.beginPath();
      g.arc(x0 + (t.x + rnd() * t.w) * c, y0 + (t.y + t.h) * c - c * (0.06 + rnd() * 0.06), c * (0.03 + rnd() * 0.03), 0, TAU);
      g.fill();
    }

    drawWalls(g);
    g.restore();

    // glass edge on top of everything
    g.lineWidth = Math.max(2, v.margin * 0.3);
    g.strokeStyle = '#6CCBF2';
    rrect(g, x0, y0, W, H, c * 0.35);
    g.stroke();
    var boltColors = ['#FFD23F', '#5BD27C', '#FF86C2', '#FFA04A'];
    var bm = v.margin * 0.85;
    [[bm, bm], [v.worldW - bm, bm], [v.worldW - bm, v.worldH - bm], [bm, v.worldH - bm]].forEach(function (p, idx) {
      g.fillStyle = boltColors[idx];
      g.beginPath();
      g.arc(p[0], p[1], Math.max(2.5, v.margin * 0.32), 0, TAU);
      g.fill();
    });
  }

  function drawWalls(g) {
    var c = view.cell, x0 = view.margin, y0 = view.margin;
    var cols = maze.cols, rows = maze.rows, segs = [];
    for (var r = 0; r < rows; r++) {
      for (var col = 0; col < cols; col++) {
        var inTank = maze.isTank(col, r);
        if (col + 1 < cols && maze.hasWall(col, r, RIGHT) && inTank === maze.isTank(col + 1, r)) segs.push(col + 1, r, col + 1, r + 1);
        if (r + 1 < rows && maze.hasWall(col, r, DOWN) && inTank === maze.isTank(col, r + 1)) segs.push(col, r + 1, col + 1, r + 1);
      }
    }
    var t = Math.max(4, c * 0.2);
    function path(ox, oy) {
      g.beginPath();
      for (var i = 0; i < segs.length; i += 4) {
        g.moveTo(x0 + segs[i] * c + ox, y0 + segs[i + 1] * c + oy);
        g.lineTo(x0 + segs[i + 2] * c + ox, y0 + segs[i + 3] * c + oy);
      }
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';
    path(0, c * 0.07);
    g.strokeStyle = 'rgba(0, 50, 110, 0.22)';
    g.lineWidth = t + 2;
    g.stroke();
    path(0, 0);
    g.strokeStyle = wall.dark;
    g.lineWidth = t + Math.max(2, t * 0.4);
    g.stroke();
    g.strokeStyle = wall.fill;
    g.lineWidth = t;
    g.stroke();
    path(-t * 0.12, -t * 0.14);
    g.strokeStyle = wall.light;
    g.lineWidth = Math.max(1.5, t * 0.26);
    g.stroke();
  }

  // =========================================================== sprites
  function drawStarfish(g, x, y, s, rot) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var rr = i % 2 ? s * 0.45 : s, a = -Math.PI / 2 + i * Math.PI / 5;
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fillStyle = '#FF7A59';
    g.fill();
    g.lineJoin = 'round';
    g.lineWidth = Math.max(1, s * 0.12);
    g.strokeStyle = '#D9502F';
    g.stroke();
    g.fillStyle = '#FFE0C2';
    for (i = 0; i < 5; i++) {
      var b = -Math.PI / 2 + i * TAU / 5;
      g.beginPath();
      g.arc(Math.cos(b) * s * 0.5, Math.sin(b) * s * 0.5, s * 0.08, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  function drawShell(g, x, y, s) {
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.moveTo(-s, s * 0.35);
    g.quadraticCurveTo(-s, -s * 0.9, 0, -s * 0.9);
    g.quadraticCurveTo(s, -s * 0.9, s, s * 0.35);
    g.closePath();
    g.fillStyle = '#FFC6DD';
    g.fill();
    g.lineWidth = Math.max(1, s * 0.12);
    g.strokeStyle = '#E58BB0';
    g.stroke();
    for (var i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(0, s * 0.3);
      g.lineTo(i * s * 0.38, -s * 0.7);
      g.stroke();
    }
    g.restore();
  }

  function star5(g, x, y, s, rot, fill, stroke) {
    g.save();
    g.translate(x, y);
    g.rotate(rot || 0);
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var rr = i % 2 ? s * 0.45 : s, a = -Math.PI / 2 + i * Math.PI / 5;
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.lineJoin = 'round';
      g.lineWidth = Math.max(1, s * 0.16);
      g.strokeStyle = stroke;
      g.stroke();
    }
    g.restore();
  }

  function sparkle(g, x, y, s, color) {
    g.save();
    g.translate(x, y);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -s);
    g.quadraticCurveTo(s * 0.15, -s * 0.15, s, 0);
    g.quadraticCurveTo(s * 0.15, s * 0.15, 0, s);
    g.quadraticCurveTo(-s * 0.15, s * 0.15, -s, 0);
    g.quadraticCurveTo(-s * 0.15, -s * 0.15, 0, -s);
    g.fill();
    g.restore();
  }

  function sharkBody(g, L) {
    g.beginPath();
    g.moveTo(0.4 * L, 0);
    g.bezierCurveTo(0.4 * L, -0.2 * L, 0.18 * L, -0.27 * L, 0, -0.26 * L);
    g.bezierCurveTo(-0.18 * L, -0.25 * L, -0.28 * L, -0.14 * L, -0.34 * L, -0.04 * L);
    g.lineTo(-0.34 * L, 0.06 * L);
    g.bezierCurveTo(-0.26 * L, 0.18 * L, -0.12 * L, 0.24 * L, 0.04 * L, 0.24 * L);
    g.bezierCurveTo(0.24 * L, 0.24 * L, 0.4 * L, 0.18 * L, 0.4 * L, 0);
    g.closePath();
  }

  /** A chubby, smiley baby shark facing right (facing = -1 flips it). */
  function drawShark(g, x, y, L, look, facing, tilt, wig, mouth) {
    var lw = Math.max(1, L * 0.035);
    g.save();
    g.translate(x, y);
    g.scale(facing, 1);
    g.rotate(tilt);
    g.translate(0.08 * L, 0);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // tail
    g.save();
    g.translate(-0.32 * L, 0.01 * L);
    g.rotate(Math.sin(wig) * 0.35);
    g.beginPath();
    g.moveTo(0.04 * L, -0.07 * L);
    g.quadraticCurveTo(-0.1 * L, -0.12 * L, -0.22 * L, -0.25 * L);
    g.quadraticCurveTo(-0.17 * L, -0.06 * L, -0.12 * L, -0.005 * L);
    g.quadraticCurveTo(-0.18 * L, 0.06 * L, -0.2 * L, 0.19 * L);
    g.quadraticCurveTo(-0.08 * L, 0.11 * L, 0.04 * L, 0.07 * L);
    g.closePath();
    g.fillStyle = look.fin;
    g.fill();
    g.lineWidth = lw;
    g.strokeStyle = look.dark;
    g.stroke();
    g.restore();

    // back fin
    g.beginPath();
    g.moveTo(0.02 * L, -0.235 * L);
    g.quadraticCurveTo(-0.04 * L, -0.4 * L, -0.19 * L, -0.43 * L);
    g.quadraticCurveTo(-0.14 * L, -0.3 * L, -0.2 * L, -0.17 * L);
    g.closePath();
    g.fillStyle = look.fin;
    g.fill();
    g.lineWidth = lw;
    g.strokeStyle = look.dark;
    g.stroke();

    // body, belly and shine
    sharkBody(g, L);
    g.fillStyle = look.body;
    g.fill();
    g.save();
    sharkBody(g, L);
    g.clip();
    g.fillStyle = look.belly;
    g.beginPath();
    g.ellipse(0.08 * L, 0.19 * L, 0.36 * L, 0.14 * L, -0.08, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.beginPath();
    g.ellipse(0.04 * L, -0.16 * L, 0.17 * L, 0.05 * L, -0.15, 0, TAU);
    g.fill();
    g.restore();
    sharkBody(g, L);
    g.lineWidth = lw;
    g.strokeStyle = look.dark;
    g.stroke();

    // gills
    g.globalAlpha = 0.45;
    g.lineWidth = lw * 0.8;
    for (var i = 0; i < 2; i++) {
      g.beginPath();
      g.arc(-0.02 * L - i * 0.06 * L, 0, 0.07 * L, -0.9, 0.9);
      g.stroke();
    }
    g.globalAlpha = 1;

    // side fin (flaps)
    g.save();
    g.translate(0, 0.1 * L);
    g.rotate(Math.sin(wig * 0.8) * 0.25);
    g.beginPath();
    g.moveTo(0.04 * L, -0.02 * L);
    g.quadraticCurveTo(-0.02 * L, 0.14 * L, -0.15 * L, 0.18 * L);
    g.quadraticCurveTo(-0.09 * L, 0.06 * L, -0.07 * L, -0.02 * L);
    g.closePath();
    g.fillStyle = look.fin;
    g.fill();
    g.lineWidth = lw;
    g.strokeStyle = look.dark;
    g.stroke();
    g.restore();

    // big eye
    g.fillStyle = '#FFFFFF';
    g.beginPath();
    g.arc(0.2 * L, -0.07 * L, 0.085 * L, 0, TAU);
    g.fill();
    g.lineWidth = lw * 0.7;
    g.stroke();
    g.fillStyle = '#1D2B4F';
    g.beginPath();
    g.arc(0.222 * L, -0.065 * L, 0.052 * L, 0, TAU);
    g.fill();
    g.fillStyle = '#FFFFFF';
    g.beginPath();
    g.arc(0.24 * L, -0.087 * L, 0.019 * L, 0, TAU);
    g.fill();

    // rosy cheek
    g.fillStyle = 'rgba(255, 90, 130, 0.45)';
    g.beginPath();
    g.ellipse(0.25 * L, 0.06 * L, 0.045 * L, 0.03 * L, 0, 0, TAU);
    g.fill();

    // mouth: a smile, or open when close to Meenu
    if (mouth > 0.05) {
      var mh = 0.02 * L + 0.07 * L * mouth, mx = 0.31 * L, my = 0.12 * L;
      g.fillStyle = '#8E1F47';
      g.beginPath();
      g.ellipse(mx, my, 0.065 * L, mh, -0.15, 0, TAU);
      g.fill();
      g.fillStyle = '#FF8FB1';
      g.beginPath();
      g.ellipse(mx, my + mh * 0.45, 0.04 * L, mh * 0.4, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#FFFFFF';
      g.beginPath();
      g.moveTo(mx - 0.035 * L, my - mh * 0.85);
      g.lineTo(mx - 0.02 * L, my - mh * 0.3);
      g.lineTo(mx - 0.005 * L, my - mh * 0.9);
      g.closePath();
      g.moveTo(mx + 0.005 * L, my - mh * 0.9);
      g.lineTo(mx + 0.02 * L, my - mh * 0.35);
      g.lineTo(mx + 0.035 * L, my - mh * 0.8);
      g.closePath();
      g.fill();
    } else {
      g.strokeStyle = look.dark;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(0.27 * L, 0.11 * L);
      g.quadraticCurveTo(0.32 * L, 0.16 * L, 0.37 * L, 0.1 * L);
      g.stroke();
    }
    g.restore();
  }

  /** How visible sharks are right now (INVISIBILITY hides them, then they fade/blink back in). */
  function sharkAlpha() {
    if (power.kind === 'invisibility') return power.left < 1.5 ? (1.5 - power.left) / 1.5 * 0.35 : 0;
    if (power.grace > 0) return Math.floor(clock * 10) % 2 ? 0.35 : 0.85;
    return 1;
  }

  function drawSharkObj(g, s) {
    var c = view.cell, a = sharkAlpha();
    if (a <= 0) return;
    var x = px(s.x), y = py(s.y) + Math.sin(s.wig * 0.5) * c * 0.03;
    g.save();
    g.globalAlpha = a;
    var steps = s.state === 'chase' ? Math.round((speedMult(s) - 1) / CFG.rampStep) : 0;
    if (steps > 0 && power.kind !== 'pauser') { // speed streaks behind faster sharks
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineCap = 'round';
      g.lineWidth = Math.max(1.5, c * 0.05);
      for (var i = 0; i < Math.min(4, steps); i++) {
        var oy = (i - (Math.min(4, steps) - 1) / 2) * c * 0.14, len = c * (0.25 + 0.08 * Math.sin(clock * 20 + i));
        g.beginPath();
        g.moveTo(x - s.facing * c * 0.55, y + oy);
        g.lineTo(x - s.facing * (c * 0.55 + len), y + oy);
        g.stroke();
      }
    }
    drawShark(g, x, y, c * 0.9, s.look, s.facing, s.tilt, s.wig, s.mouth);
    if (power.kind === 'pauser') { // frozen in an ice bubble
      g.fillStyle = 'rgba(190, 235, 255, 0.45)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      g.lineWidth = Math.max(1.5, c * 0.04);
      rrect(g, x - c * 0.5, y - c * 0.38, c, c * 0.76, c * 0.2);
      g.fill();
      g.stroke();
      drawSnowflake(g, x + c * 0.36, y - c * 0.32, c * 0.13);
    }
    g.restore();
  }

  function drawSnowflake(g, x, y, s) {
    g.save();
    g.translate(x, y);
    g.rotate(clock * 0.8);
    g.strokeStyle = '#FFFFFF';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.5, s * 0.25);
    for (var i = 0; i < 3; i++) {
      g.rotate(Math.PI / 3);
      g.beginPath();
      g.moveTo(-s, 0);
      g.lineTo(s, 0);
      g.stroke();
    }
    g.restore();
  }

  /** The booster waiting on the map: a round badge that gently bobs, pulses and sparkles. */
  function drawBooster(g, kind, x, y, s, t) {
    var b = BOOSTERS[kind];
    var bob = Math.sin(t * 3) * s * 0.12, pulse = 1 + Math.sin(t * 5) * 0.06;
    y += bob;
    g.save();
    // soft glow
    var glow = g.createRadialGradient(x, y, s * 0.3, x, y, s * 1.5);
    glow.addColorStop(0, kind === 'superpower' ? 'rgba(255,240,150,0.85)' : 'rgba(255,255,255,0.7)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(x, y, s * 1.5, 0, TAU);
    g.fill();

    g.translate(x, y);
    g.scale(pulse, pulse);
    g.rotate(Math.sin(t * 2) * 0.12);
    if (kind === 'superpower') {
      // shiny rainbow star
      var rainbow = ['#FF5D73', '#FFA04A', '#FFD23F', '#5BD27C', '#3FA7F5', '#9B5DE5'];
      g.rotate(t * 0.8);
      for (var k = 0; k < 6; k++) {
        g.fillStyle = rainbow[k];
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, s * 1.05, k * TAU / 6, (k + 1) * TAU / 6);
        g.closePath();
        g.fill();
      }
      g.rotate(-t * 0.8);
      star5(g, 0, 0, s * 0.85, 0, '#FFF3A0', '#E09A00');
      sparkle(g, -s * 0.3, -s * 0.3, s * 0.18, '#FFFFFF');
    } else {
      g.beginPath();
      g.arc(0, 0, s, 0, TAU);
      g.fillStyle = b.color;
      g.fill();
      g.lineWidth = Math.max(2, s * 0.14);
      g.strokeStyle = '#FFFFFF';
      g.stroke();
      g.fillStyle = '#FFFFFF';
      g.strokeStyle = '#FFFFFF';
      if (kind === 'pauser') { // pause bars
        rrect(g, -s * 0.38, -s * 0.45, s * 0.26, s * 0.9, s * 0.08);
        g.fill();
        rrect(g, s * 0.12, -s * 0.45, s * 0.26, s * 0.9, s * 0.08);
        g.fill();
      } else if (kind === 'invisibility') { // a little ghost
        g.beginPath();
        g.moveTo(-s * 0.45, s * 0.45);
        g.lineTo(-s * 0.45, -s * 0.05);
        g.arc(0, -s * 0.05, s * 0.45, Math.PI, 0);
        g.lineTo(s * 0.45, s * 0.45);
        for (var w = 0; w < 3; w++) {
          var wx = s * 0.45 - (w + 0.5) * s * 0.3;
          g.quadraticCurveTo(wx + s * 0.08, s * 0.28, wx, s * 0.45);
          g.quadraticCurveTo(wx - s * 0.08, s * 0.28, wx - s * 0.15, s * 0.45);
        }
        g.closePath();
        g.fill();
        g.fillStyle = b.dark;
        g.beginPath();
        g.arc(-s * 0.16, -s * 0.08, s * 0.08, 0, TAU);
        g.arc(s * 0.16, -s * 0.08, s * 0.08, 0, TAU);
        g.fill();
      } else { // speeder: lightning bolt
        g.beginPath();
        g.moveTo(s * 0.12, -s * 0.6);
        g.lineTo(-s * 0.32, s * 0.08);
        g.lineTo(-s * 0.02, s * 0.08);
        g.lineTo(-s * 0.14, s * 0.6);
        g.lineTo(s * 0.34, -s * 0.1);
        g.lineTo(s * 0.04, -s * 0.1);
        g.closePath();
        g.fill();
      }
      sparkle(g, s * 0.62, -s * 0.62, s * (0.16 + 0.06 * Math.sin(t * 6)), '#FFFFFF');
    }
    g.restore();
  }

  /** Cartoon stand-in for Meenu when a picture can't be found. */
  function drawCartoonFace(g, x, y, r, md) {
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.clip();
    g.fillStyle = '#BDEBFF';
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.fillStyle = '#3B2416'; // hair
    g.beginPath();
    g.ellipse(x, y - r * 0.02, r * 0.9, r * 0.95, 0, 0, TAU);
    g.fill();
    g.beginPath(); // pigtails
    g.arc(x - r * 0.88, y + r * 0.05, r * 0.26, 0, TAU);
    g.arc(x + r * 0.88, y + r * 0.05, r * 0.26, 0, TAU);
    g.fill();
    g.fillStyle = '#F6CFAE'; // face
    g.beginPath();
    g.ellipse(x, y + r * 0.14, r * 0.66, r * 0.7, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#3B2416'; // fringe
    g.beginPath();
    g.moveTo(x - r * 0.7, y - r * 0.02);
    g.quadraticCurveTo(x - r * 0.62, y - r * 0.72, x, y - r * 0.7);
    g.quadraticCurveTo(x + r * 0.62, y - r * 0.72, x + r * 0.7, y - r * 0.02);
    g.quadraticCurveTo(x + r * 0.42, y - r * 0.36, x + r * 0.04, y - r * 0.34);
    g.quadraticCurveTo(x - r * 0.42, y - r * 0.38, x - r * 0.7, y - r * 0.02);
    g.fill();
    g.fillStyle = '#FF5DA2'; // hair ties
    g.beginPath();
    g.arc(x - r * 0.72, y - r * 0.12, r * 0.09, 0, TAU);
    g.arc(x + r * 0.72, y - r * 0.12, r * 0.09, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255, 110, 140, 0.45)'; // cheeks
    g.beginPath();
    g.arc(x - r * 0.38, y + r * 0.32, r * 0.11, 0, TAU);
    g.arc(x + r * 0.38, y + r * 0.32, r * 0.11, 0, TAU);
    g.fill();

    var ey = y + r * 0.1, ex = r * 0.25, ink = '#2B1A10';
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(1, r * 0.07);
    if (md === 'happy') {
      [-1, 1].forEach(function (sd) {
        g.beginPath();
        g.arc(x + sd * ex, ey + r * 0.04, r * 0.1, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      });
      g.fillStyle = '#B5294E';
      g.beginPath();
      g.moveTo(x - r * 0.24, y + r * 0.36);
      g.quadraticCurveTo(x, y + r * 0.78, x + r * 0.24, y + r * 0.36);
      g.closePath();
      g.fill();
    } else if (md === 'hurt') {
      [-1, 1].forEach(function (sd) {
        var cx = x + sd * ex, d = r * 0.08;
        g.beginPath();
        g.moveTo(cx - d, ey - d); g.lineTo(cx + d, ey + d);
        g.moveTo(cx + d, ey - d); g.lineTo(cx - d, ey + d);
        g.stroke();
      });
      g.beginPath();
      g.moveTo(x - r * 0.18, y + r * 0.5);
      g.quadraticCurveTo(x - r * 0.09, y + r * 0.42, x, y + r * 0.5);
      g.quadraticCurveTo(x + r * 0.09, y + r * 0.58, x + r * 0.18, y + r * 0.5);
      g.stroke();
    } else if (md === 'scared') {
      [-1, 1].forEach(function (sd) {
        g.fillStyle = '#FFFFFF';
        g.beginPath();
        g.arc(x + sd * ex, ey, r * 0.12, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = ink;
        g.beginPath();
        g.arc(x + sd * ex, ey + r * 0.02, r * 0.05, 0, TAU);
        g.fill();
        g.beginPath(); // worried eyebrows: inner ends raised
        g.moveTo(x + sd * (ex - r * 0.1), ey - r * 0.27);
        g.lineTo(x + sd * (ex + r * 0.1), ey - r * 0.2);
        g.stroke();
      });
      g.fillStyle = '#7A1F3D';
      g.beginPath();
      g.ellipse(x, y + r * 0.5, r * 0.09, r * 0.12, 0, 0, TAU);
      g.fill();
    } else {
      [-1, 1].forEach(function (sd) {
        g.fillStyle = ink;
        g.beginPath();
        g.ellipse(x + sd * ex, ey, r * 0.07, r * 0.09, 0, 0, TAU);
        g.fill();
        g.fillStyle = '#FFFFFF';
        g.beginPath();
        g.arc(x + sd * ex + r * 0.025, ey - r * 0.03, r * 0.025, 0, TAU);
        g.fill();
      });
      g.beginPath();
      g.arc(x, y + r * 0.34, r * 0.16, Math.PI * 0.15, Math.PI * 0.85);
      g.stroke();
    }
    g.restore();
  }

  /** Meenu's face in a circle: her picture for this mood, or the cartoon face. */
  function drawFace(g, x, y, r, md, thinBorder) {
    var pic = pictureFor(md);
    if (pic) {
      g.save();
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.clip();
      g.drawImage(pic, x - r, y - r, r * 2, r * 2);
      if (md === 'hurt' && !pics.hurt) { // using the normal picture: tint it so the change still shows
        g.fillStyle = 'rgba(110, 120, 150, 0.35)';
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.restore();
    } else {
      drawCartoonFace(g, x, y, r, md);
    }
    if (!thinBorder) {
      g.lineWidth = Math.max(1.5, r * 0.09);
      g.strokeStyle = '#FFFFFF';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.stroke();
    }
  }

  function drawSweat(g, x, y, s, t) {
    var drop = (t * 0.9) % 1;
    g.save();
    g.globalAlpha = 1 - drop * 0.6;
    g.translate(x, y + drop * s * 0.8);
    g.beginPath();
    g.moveTo(0, -s);
    g.quadraticCurveTo(s * 0.6, -s * 0.1, s * 0.5, s * 0.25);
    g.arc(0, s * 0.25, s * 0.5, 0, Math.PI);
    g.quadraticCurveTo(-s * 0.6, -s * 0.1, 0, -s);
    g.closePath();
    g.fillStyle = '#8EDCFF';
    g.fill();
    g.lineWidth = Math.max(1, s * 0.14);
    g.strokeStyle = '#2E9BD6';
    g.stroke();
    g.restore();
  }

  /** Meenu in her pink swim ring, with a little mood effect. */
  function drawMeenu(g, x, y, R, md, t, moving, pop) {
    var scale = 1 + 0.28 * (pop || 0) * Math.sin((1 - (pop || 0)) * Math.PI);
    R *= scale;
    y += Math.sin(t * 3) * R * 0.06;
    if (md === 'scared') x += Math.sin(t * 38) * R * 0.035;

    var ringR = R * 0.86, ringW = R * 0.27;
    g.lineWidth = ringW + Math.max(2, R * 0.08);
    g.strokeStyle = '#C2185B';
    g.beginPath();
    g.arc(x, y, ringR, 0, TAU);
    g.stroke();
    g.lineWidth = ringW;
    g.strokeStyle = '#FF5DA2';
    g.stroke();
    var spin = t * (moving ? 2.4 : 0.5);
    g.strokeStyle = '#FFFFFF';
    for (var i = 0; i < 4; i++) {
      var a = spin + i * Math.PI / 2;
      g.beginPath();
      g.arc(x, y, ringR, a, a + 0.55);
      g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = ringW * 0.25;
    g.beginPath();
    g.arc(x, y, ringR + ringW * 0.18, Math.PI * 1.08, Math.PI * 1.42);
    g.stroke();

    var faceR = R * 0.74;
    drawFace(g, x, y, faceR, md, false);

    if (md === 'scared') {
      drawSweat(g, x + faceR * 0.82, y - faceR * 0.55, R * 0.2, t);
    } else if (md === 'happy') {
      for (i = 0; i < 5; i++) {
        var b = t * 1.6 + i * TAU / 5;
        sparkle(g, x + Math.cos(b) * R * 1.2, y + Math.sin(b) * R * 1.1, R * (0.14 + 0.05 * Math.sin(t * 6 + i)), '#FFE14D');
      }
    } else if (md === 'hurt') {
      for (i = 0; i < 3; i++) {
        var c2 = t * 4 + i * TAU / 3;
        star5(g, x + Math.cos(c2) * R * 0.6, y - R * 1.0 + Math.sin(c2) * R * 0.18, R * 0.2, c2, '#FFD23F', '#D49500');
      }
    }
  }

  // =========================================================== drawing a frame
  function drawTank(g) {
    var c = view.cell, t = maze.tank, x0 = view.margin, y0 = view.margin;
    var x = x0 + t.x * c, y = y0 + t.y * c, w = t.w * c, h = t.h * c;
    var i, s;

    // sharks waiting inside (clipped to the glass)
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    for (i = 0; i < sharks.length; i++) {
      s = sharks[i];
      if (s.state === 'tank' || (s.state === 'releasing' && s.phase === 0)) drawSharkObj(g, s);
    }
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineCap = 'round';
    g.lineWidth = c * 0.07;
    g.beginPath();
    g.moveTo(x + w * 0.1, y + h * 0.8);
    g.lineTo(x + w * 0.24, y + h * 0.2);
    g.moveTo(x + w * 0.2, y + h * 0.9);
    g.lineTo(x + w * 0.3, y + h * 0.5);
    g.stroke();
    g.restore();

    // glass walls with gaps for the 4 doors
    function gx(v) { return x0 + v * c; }
    function gy(v) { return y0 + v * c; }
    g.beginPath();
    outline.segs.forEach(function (sg) {
      g.moveTo(gx(sg[0]), gy(sg[1]));
      g.lineTo(gx(sg[2]), gy(sg[3]));
    });
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#2C8FD0';
    g.lineWidth = c * 0.2 + 3;
    g.stroke();
    g.strokeStyle = '#DDF6FF';
    g.lineWidth = c * 0.2;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = c * 0.05;
    g.stroke();

    // soonest release, used for the countdown and the warning blink
    var soon = Infinity;
    for (i = 0; i < sharks.length; i++) if (sharks[i].state === 'tank') soon = Math.min(soon, sharks[i].wait);
    var warn = state === 'playing' && soon < 3.5;
    var blink = Math.floor(clock * 6) % 2 === 0;

    // the 4 gates: striped barriers that slide open
    for (var gi = 0; gi < outline.doors.length; gi++) drawGate(gi);
    function drawGate(gi) {
    var ds = outline.doors[gi];
    var ax = gx(ds[0]), ay = gy(ds[1]), bx = gx(ds[2]), by = gy(ds[3]);
    var len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
    var th = c * 0.2, vis = len * (1 - gates[gi]);
    g.save();
    g.translate(ax, ay);
    g.rotate(ang);
    if (vis > 1) {
      g.save();
      rrect(g, 0, -th / 2, vis, th, th / 2);
      g.clip();
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, -th, vis, th * 2);
      g.fillStyle = warn && blink ? '#FFB300' : '#FF4B5C';
      for (var sx = -th * 2; sx < vis + th; sx += th * 1.3) {
        g.beginPath();
        g.moveTo(sx, th);
        g.lineTo(sx + th * 0.65, th);
        g.lineTo(sx + th * 1.65, -th);
        g.lineTo(sx + th, -th);
        g.closePath();
        g.fill();
      }
      g.restore();
      rrect(g, 0, -th / 2, vis, th, th / 2);
      g.lineWidth = 1.5;
      g.strokeStyle = '#B3122E';
      g.stroke();
    }
    [0, len].forEach(function (p) {
      g.beginPath();
      g.arc(p, 0, th * 0.55, 0, TAU);
      g.fillStyle = '#FFD23F';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#C98A00';
      g.stroke();
    });
    g.restore();
    }

    // countdown bubble until the next shark is let out
    if (soon < Infinity && (state === 'title' || state === 'ready' || state === 'playing')) {
      var n = Math.max(0, Math.ceil(soon));
      var ph = c * 0.42, fs = Math.round(c * 0.3);
      g.font = '700 ' + fs + 'px ' + FONT;
      var label = String(n);
      var tw = g.measureText(label).width + ph + c * 0.18;
      var cx = x + w / 2, cy = y + ph * 0.5 + c * 0.08;
      rrect(g, cx - tw / 2, cy - ph / 2, tw, ph, ph / 2);
      g.fillStyle = warn && blink ? '#FF4B5C' : 'rgba(255,255,255,0.93)';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#2C8FD0';
      g.stroke();
      var ix = cx - tw / 2 + ph * 0.52, ir = ph * 0.3;
      g.beginPath();
      g.arc(ix, cy, ir, 0, TAU);
      g.fillStyle = '#FFD23F';
      g.fill();
      g.lineWidth = Math.max(1, ir * 0.25);
      g.strokeStyle = '#1D2B4F';
      g.stroke();
      g.beginPath();
      g.moveTo(ix, cy);
      g.lineTo(ix, cy - ir * 0.6);
      g.moveTo(ix, cy);
      g.lineTo(ix + ir * 0.45, cy);
      g.stroke();
      g.fillStyle = warn && blink ? '#FFFFFF' : '#1D2B4F';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(label, ix + ir + c * 0.07, cy + 1);
    }
  }

  function drawBubbles(g) {
    var c = view.cell;
    g.lineWidth = Math.max(1, c * 0.025);
    var top = view.camY - c, bottom = view.camY + view.h + c;
    for (var i = 0; i < bubbles.length; i++) {
      var b = bubbles[i];
      var x = px(b.x + Math.sin(clock * 1.5 + b.ph) * 0.08), y = py(b.y), r = b.r * c;
      if (y < top || y > bottom) continue; // off screen

      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath();
      g.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, TAU);
      g.fill();
    }
  }

  function drawSeaweed(g) {
    var c = view.cell, baseY = py(maze.rows - 1) + c * 0.5;
    var strands = [[-0.32, 1.1, 0, '#2FBF71'], [-0.14, 0.8, 1.3, '#57D98D'], [maze.cols - 0.86, 0.85, 2.1, '#57D98D'], [maze.cols - 0.68, 1.15, 3.4, '#2FBF71']];
    g.lineCap = 'round';
    g.lineWidth = c * 0.12;
    strands.forEach(function (sd) {
      var x = px(sd[0]), top = baseY - sd[1] * c, sway = Math.sin(clock * 1.6 + sd[2]) * c * 0.16;
      g.strokeStyle = sd[3];
      g.beginPath();
      g.moveTo(x, baseY);
      g.quadraticCurveTo(x + sway, baseY - sd[1] * c * 0.5, x + sway * 1.6, top);
      g.stroke();
    });
  }

  function drawExitStars(g) {
    var c = view.cell;
    maze.exits.forEach(function (ec, i) {
      var s = c * (0.13 + 0.03 * Math.sin(clock * 4 + i * 2));
      star5(g, px(ec), py(0) + c * 0.12, s, Math.sin(clock * 2 + i) * 0.3, '#FFE14D', '#E09A00');
    });
  }

  function drawParts(g, front) {
    var c = view.cell;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!!p.front !== front) continue;
      var a = clamp(p.life / p.max * 1.6, 0, 1);
      var x = px(p.x), y = py(p.y), s = p.size * c;
      g.globalAlpha = a;
      if (p.k === 'bubble') {
        g.lineWidth = Math.max(1, c * 0.02);
        g.strokeStyle = 'rgba(255,255,255,0.9)';
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.beginPath();
        g.arc(x, y, s, 0, TAU);
        g.fill();
        g.stroke();
      } else if (p.k === 'star') {
        star5(g, x, y, s, p.rot, p.color, null);
      } else {
        g.save();
        g.translate(x, y);
        g.rotate(p.rot);
        g.fillStyle = p.color;
        g.fillRect(-s / 2, -s * 0.3, s, s * 0.6);
        g.restore();
      }
    }
    g.globalAlpha = 1;
  }

  function drawTexts(g) {
    var c = view.cell;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (var i = 0; i < texts.length; i++) {
      var t = texts[i], age = t.max - t.life;
      var size = c * 0.62 * (0.5 + 0.6 * easeOutBack(clamp(age / 0.3, 0, 1)));
      g.globalAlpha = clamp(t.life / 0.4, 0, 1);
      g.font = '700 ' + Math.round(size) + 'px ' + FONT;
      var half = g.measureText(t.s).width / 2 + size * 0.2;
      var x = clamp(px(t.x), view.camX + half, view.camX + view.w - half);
      var y = clamp(py(t.y) - age * c * 0.45, view.camY + size * 0.6, view.camY + view.h - size * 0.6);
      g.lineWidth = size * 0.22;
      g.strokeStyle = '#FFFFFF';
      g.strokeText(t.s, x, y);
      g.fillStyle = t.color;
      g.fillText(t.s, x, y);
    }
    g.globalAlpha = 1;
  }

  /** Bouncing arrow over Meenu while she waits at START. */
  function drawStartHint(g) {
    var c = view.cell, x = px(meenu.x), y = py(meenu.y) - c * (1.0 + 0.12 * Math.sin(clock * 6));
    var s = c * 0.3;
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.moveTo(0, -s);
    g.lineTo(s * 0.9, 0);
    g.lineTo(s * 0.36, 0);
    g.lineTo(s * 0.36, s * 0.9);
    g.lineTo(-s * 0.36, s * 0.9);
    g.lineTo(-s * 0.36, 0);
    g.lineTo(-s * 0.9, 0);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2, s * 0.22);
    g.strokeStyle = '#FF4FA3';
    g.stroke();
    g.fillStyle = '#FFE14D';
    g.fill();
    g.restore();
  }

  function render() {
    if (!maze) return;
    var g = ctx, v = view, c = v.cell;
    g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    g.clearRect(0, 0, v.w, v.h);
    g.save();
    if (shake > 0) g.translate((Math.random() - 0.5) * 14 * shake, (Math.random() - 0.5) * 14 * shake);
    g.translate(-v.camX, -v.camY);
    var k = v.bgScale;
    g.drawImage(bg, v.camX * k, v.camY * k, Math.min(v.w * k, bg.width - v.camX * k), Math.min(v.h * k, bg.height - v.camY * k),
      v.camX, v.camY, v.w, v.h);

    g.save();
    rrect(g, v.margin, v.margin, maze.cols * c, maze.rows * c, c * 0.35);
    g.clip();
    drawBubbles(g);
    drawSeaweed(g);
    drawExitStars(g);
    drawTank(g);
    for (var i = 0; i < sharks.length; i++) {
      var s = sharks[i];
      if (s.state === 'chase' || (s.state === 'releasing' && s.phase === 1)) drawSharkObj(g, s);
    }
    if (booster) drawBooster(g, booster.kind, px(booster.c), py(booster.r), c * 0.34, clock - booster.born);
    drawParts(g, false);
    if (power.kind === 'speeder' && meenu.moving) { // zoom lines behind speedy Meenu
      g.save();
      g.strokeStyle = 'rgba(255, 159, 28, 0.8)';
      g.lineCap = 'round';
      g.lineWidth = Math.max(2, c * 0.07);
      for (var z = -1; z <= 1; z++) {
        var bx = px(meenu.x - DX[meenu.dir] * 0.55) + DY[meenu.dir] * z * c * 0.2;
        var by = py(meenu.y - DY[meenu.dir] * 0.55) + DX[meenu.dir] * z * c * 0.2;
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx - DX[meenu.dir] * c * 0.4, by - DY[meenu.dir] * c * 0.4);
        g.stroke();
      }
      g.restore();
    }
    drawMeenu(g, px(meenu.x), py(meenu.y), c * 0.48, mood || 'normal', clock, meenu.moving, meenu.pop);
    if (state === 'ready' && !paused) drawStartHint(g);
    g.restore();

    drawParts(g, true);
    drawTexts(g);
    drawOffscreenSharks(g);
    g.restore();
  }

  /** When the maze scrolls, little coloured arrows at the screen edge show where sharks out of sight are. */
  function drawOffscreenSharks(g) {
    var v = view, c = v.cell;
    if (v.worldW <= v.w && v.worldH <= v.h) return;
    if (state === 'title') return;
    var pad = c * 0.35, cx = v.camX + v.w / 2, cy = v.camY + v.h / 2;
    for (var i = 0; i < sharks.length; i++) {
      var s = sharks[i];
      if (s.state !== 'chase' || sharkAlpha() < 0.3) continue;
      var x = px(s.x), y = py(s.y);
      if (x > v.camX && x < v.camX + v.w && y > v.camY && y < v.camY + v.h) continue;
      var ex = clamp(x, v.camX + pad, v.camX + v.w - pad), ey = clamp(y, v.camY + pad, v.camY + v.h - pad);
      var ang = Math.atan2(y - cy, x - cx), sz = c * 0.28;
      g.save();
      g.translate(ex, ey);
      g.rotate(ang);
      g.beginPath();
      g.moveTo(sz, 0);
      g.lineTo(-sz * 0.7, -sz * 0.75);
      g.lineTo(-sz * 0.7, sz * 0.75);
      g.closePath();
      g.globalAlpha = 0.6 + 0.4 * Math.sin(clock * 8);
      g.fillStyle = s.look.body;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = s.look.dark;
      g.stroke();
      g.restore();
    }
    g.globalAlpha = 1;
    if (booster) { // a booster out of sight: a mini booster badge at the edge, pointing to it
      var bx = px(booster.c), by = py(booster.r);
      if (bx < v.camX || bx > v.camX + v.w || by < v.camY || by > v.camY + v.h) {
        var px2 = clamp(bx, v.camX + c * 0.45, v.camX + v.w - c * 0.45);
        var py2 = clamp(by, v.camY + c * 0.45, v.camY + v.h - c * 0.45);
        drawBooster(g, booster.kind, px2, py2, c * 0.24, clock);
      }
    }
  }

  // ---------- pictures on the overlay cards
  function fitCanvas(cv) {
    var w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return null;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    return { g: g, w: w, h: h };
  }

  function drawHero() {
    var f = fitCanvas($('hero'));
    if (!f) return;
    var g = f.g, cx = f.w / 2, cy = f.h / 2 + 2;
    var R = Math.min(f.h * 0.34, 54);
    var orbitX = Math.min(f.w * 0.38, 160), orbitY = f.h * 0.2;
    var list = SHARK_LOOKS.map(function (look, i) {
      var a = clock * 0.7 + i * Math.PI / 2;
      return { look: look, a: a, x: cx + Math.cos(a) * orbitX, y: cy + Math.sin(a) * orbitY, depth: Math.sin(a) };
    });
    list.sort(function (p, q) { return p.depth - q.depth; });
    function drawOne(p) {
      var L = R * 1.35 * (0.8 + 0.2 * (p.depth + 1) / 2);
      drawShark(g, p.x, p.y, L, p.look, -Math.sin(p.a) >= 0 ? 1 : -1, 0, clock * 8 + p.a * 3, 0);
    }
    list.forEach(function (p) { if (p.depth < 0) drawOne(p); });
    drawMeenu(g, cx, cy, R, 'normal', clock, true, 0);
    list.forEach(function (p) { if (p.depth >= 0) drawOne(p); });
  }

  function drawCardAvatar(id, md) {
    var f = fitCanvas($(id));
    if (!f) return;
    drawMeenu(f.g, f.w / 2, f.h / 2 + f.h * 0.08, Math.min(f.w, f.h) * 0.3, md, clock, false, 0);
  }

  function renderCards() {
    if (isShown('ovStart')) drawHero();
    if (isShown('ovWin')) drawCardAvatar('winAvatar', 'happy');
    if (isShown('ovOver')) drawCardAvatar('overAvatar', 'hurt');
  }

  // =========================================================== top bar, cards and messages
  var HEART_SVG = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 20.5s-8.3-5.1-10.3-9.8C.2 7 2.6 2.2 6.8 2.2c2.3 0 3.9 1.3 5.2 3.1 1.3-1.8 2.9-3.1 5.2-3.1 4.2 0 6.6 4.8 5.1 8.5-2 4.7-10.3 9.8-10.3 9.8z"/></svg>';

  function renderHearts(lostOne) {
    var box = $('hearts');
    box.innerHTML = '';
    for (var i = 0; i < CFG.lives; i++) {
      var span = document.createElement('span');
      span.className = 'heart' + (i < lives ? '' : ' empty') + (lostOne && i === lives ? ' breaking' : '');
      span.innerHTML = HEART_SVG;
      box.appendChild(span);
    }
    box.setAttribute('aria-label', lives + ' of ' + CFG.lives + ' lives left');
  }

  function segColor(k) { return 'hsl(' + Math.round(135 - 135 * k) + ', 78%, 52%)'; }

  function fillMeter(el, filled, total, label) {
    var i;
    if (el.children.length !== total + 1) {
      el.innerHTML = '';
      for (i = 0; i < total; i++) {
        var seg = document.createElement('i');
        seg.setAttribute('data-index', String(i));
        seg.style.setProperty('--seg', segColor(i / (total - 1)));
        el.appendChild(seg);
      }
      el.appendChild(document.createElement('b'));
    }
    for (i = 0; i < total; i++) el.children[i].className = i < filled ? 'on' : '';
    el.lastChild.textContent = label;
  }

  function renderSettings() {
    var sh = settings.shark;
    var sharkLabel = sh > 0 ? '+' + sh : sh < 0 ? '−' + Math.abs(sh) : '0';
    fillMeter($('sharkMeter'), sh - CFG.sharkOffsetMin + 1, CFG.sharkOffsetMax - CFG.sharkOffsetMin + 1, sharkLabel);
    fillMeter($('meenuMeter'), settings.meenu, CFG.meenuMax, String(settings.meenu));
    $('sharkMeter').setAttribute('aria-valuenow', String(sh));
    $('sharkMeter').setAttribute('aria-valuetext', 'Shark speed ' + sharkLabel);
    $('meenuMeter').setAttribute('aria-valuenow', String(settings.meenu));
    $('meenuMeter').setAttribute('aria-valuetext', 'Meenu speed ' + settings.meenu);
  }

  function changeSetting(which, value) {
    if (which === 'shark') settings.shark = clamp(value, CFG.sharkOffsetMin, CFG.sharkOffsetMax);
    else settings.meenu = clamp(value, CFG.meenuMin, CFG.meenuMax);
    renderSettings();
    saveStore();
  }

  function isShown(id) { return !$(id).classList.contains('hidden'); }
  function anyOverlay() {
    return isShown('ovStart') || isShown('ovWin') || isShown('ovOver') || isShown('ovPause');
  }
  function showOverlay(id) {
    var list = document.querySelectorAll('.overlay');
    for (var i = 0; i < list.length; i++) list[i].classList.toggle('hidden', list[i].id !== id);
    overlayAt = performance.now();
    clearInput();
    showPrompt(false);
  }
  function hideOverlays() {
    var list = document.querySelectorAll('.overlay');
    for (var i = 0; i < list.length; i++) list[i].classList.add('hidden');
  }

  var toastTimer = 0;
  function toast(html) {
    var el = $('toast');
    el.innerHTML = html;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2700);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    $('toast').classList.remove('show');
  }

  function showBanner(text, small) {
    var el = $('banner');
    el.textContent = text;
    if (small) {
      var sm = document.createElement('small');
      sm.textContent = small;
      el.appendChild(sm);
    }
    el.classList.remove('show');
    void el.offsetWidth; // restart the animation
    el.classList.add('show');
  }

  function bump(el) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  function showPrompt(on) {
    var el = $('prompt');
    if (on) {
      el.innerHTML = touchFirst
        ? 'Tap the arrows or drag to swim!'
        : 'Press the arrow keys to swim up to the <b>FINISH</b>!';
    }
    el.classList.toggle('hidden', !on || state === 'title' || anyOverlay());
  }

  function setPaused(p) {
    if (p && !(state === 'ready' || state === 'playing')) return;
    if (p === paused) return;
    paused = p;
    clearInput();
    if (p) {
      showOverlay('ovPause');
    } else {
      $('ovPause').classList.add('hidden');
      if (state === 'ready') showPrompt(true);
    }
    $('btnPause').classList.toggle('is-paused', paused);
    $('btnPause').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  }

  function setMuted(m) {
    settings.muted = m;
    Sound.setMuted(m);
    if (!m) {
      Sound.unlock();
      if (state !== 'title') Sound.startMusic();
    }
    $('btnMute').classList.toggle('is-muted', m);
    $('btnMute').setAttribute('aria-label', m ? 'Turn sound on' : 'Turn sound off');
    saveStore();
  }

  /** Enter / Space: press the button on whichever card is showing. */
  function primaryAction() {
    if (performance.now() - overlayAt < 650) return anyOverlay(); // ignore taps right as a card pops up
    if (isShown('ovStart')) { startFromTitle(); return true; }
    if (isShown('ovWin')) { nextLevel(); return true; }
    if (isShown('ovOver')) { restartGame(); return true; }
    if (isShown('ovPause')) { setPaused(false); return true; }
    return false;
  }

  // =========================================================== wiring up the page
  var KEYMAP = {
    ArrowUp: UP, KeyW: UP, ArrowRight: RIGHT, KeyD: RIGHT,
    ArrowDown: DOWN, KeyS: DOWN, ArrowLeft: LEFT, KeyA: LEFT
  };

  function bindEvents() {
    window.addEventListener('keydown', function (e) {
      Sound.unlock();
      var d = KEYMAP[e.code];
      if (d !== undefined) {
        e.preventDefault();
        if (anyOverlay()) return;
        var at = keys.indexOf(d);
        if (at >= 0) keys.splice(at, 1);
        keys.push(d);
        if (!e.repeat) nudge = d;
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
        if (primaryAction()) e.preventDefault();
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) setPaused(!paused);
      } else if (e.code === 'KeyM') {
        if (!e.repeat) setMuted(!settings.muted);
      }
    });
    window.addEventListener('keyup', function (e) {
      var d = KEYMAP[e.code];
      if (d === undefined) return;
      var at = keys.indexOf(d);
      if (at >= 0) keys.splice(at, 1);
    });
    window.addEventListener('blur', clearInput);

    // any tap wakes up sound (browsers need a tap first) and resumes music if the phone paused it
    window.addEventListener('pointerdown', function () {
      Sound.unlock();
      if (state !== 'title') Sound.resumeMusic();
    }, true);

    // touch & drag on the maze: Meenu swims toward your finger
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      finger.active = true;
      finger.id = e.pointerId;
      setFinger(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (finger.active && e.pointerId === finger.id) setFinger(e);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
      canvas.addEventListener(type, function (e) {
        if (e.pointerId === finger.id) finger.active = false;
      });
    });

    // on-screen arrow pad
    var dp = $('dpad');
    dp.addEventListener('pointerdown', function (e) {
      if (anyOverlay()) return;
      pad.active = true;
      pad.id = e.pointerId;
      padDir(e);
      nudge = pad.dir;
      try { dp.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    dp.addEventListener('pointermove', function (e) {
      if (pad.active && e.pointerId === pad.id) padDir(e);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
      dp.addEventListener(type, function (e) {
        if (e.pointerId !== pad.id) return;
        pad.active = false;
        pad.dir = -1;
        markPad();
      });
    });
    dp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // speed bars
    var steps = document.querySelectorAll('.step-btn');
    for (var i = 0; i < steps.length; i++) {
      steps[i].addEventListener('click', function (e) {
        var b = e.currentTarget, which = b.getAttribute('data-set'), step = +b.getAttribute('data-step');
        changeSetting(which, (which === 'shark' ? settings.shark : settings.meenu) + step);
        if (e.detail > 0) b.blur();
      });
    }
    $('sharkMeter').addEventListener('click', function (e) {
      var idx = e.target.getAttribute && e.target.getAttribute('data-index');
      if (idx !== null && idx !== undefined) changeSetting('shark', CFG.sharkOffsetMin + Number(idx));
    });
    $('meenuMeter').addEventListener('click', function (e) {
      var idx = e.target.getAttribute && e.target.getAttribute('data-index');
      if (idx !== null && idx !== undefined) changeSetting('meenu', CFG.meenuMin + Number(idx));
    });

    // buttons
    $('btnPlay').addEventListener('click', function () { startFromTitle(); });
    $('btnNext').addEventListener('click', function () { if (performance.now() - overlayAt > 650) nextLevel(); });
    $('btnAgain').addEventListener('click', function () { if (performance.now() - overlayAt > 650) restartGame(); });
    $('btnResume').addEventListener('click', function () { setPaused(false); });
    $('btnPause').addEventListener('click', function (e) {
      setPaused(!paused);
      if (e.detail > 0) e.currentTarget.blur();
    });
    $('btnMute').addEventListener('click', function (e) {
      setMuted(!settings.muted);
      if (e.detail > 0) e.currentTarget.blur();
    });

    var root = document.documentElement;
    var requestFS = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!requestFS || document.fullscreenEnabled === false) {
      $('btnFull').hidden = true;
    } else {
      $('btnFull').addEventListener('click', function (e) {
        var doc = document;
        try {
          if (doc.fullscreenElement || doc.webkitFullscreenElement) {
            var exit = doc.exitFullscreen || doc.webkitExitFullscreen;
            var p1 = exit.call(doc);
            if (p1 && p1.catch) p1.catch(function () {});
          } else {
            var p2 = requestFS.call(root);
            if (p2 && p2.catch) p2.catch(function () {});
          }
        } catch (err) { /* ignore */ }
        if (e.detail > 0) e.currentTarget.blur();
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        Sound.pauseMusic();
        clearInput();
        if (state === 'playing') setPaused(true);
      } else if (state !== 'title') {
        Sound.resumeMusic();
      }
    });

    if (window.ResizeObserver) new ResizeObserver(function () { layout(); }).observe(stage);
    else window.addEventListener('resize', layout);
  }

  function setFinger(e) {
    finger.cx = e.clientX; // screen position; turned into a maze position each frame (the maze may scroll)
    finger.cy = e.clientY;
  }

  function padDir(e) {
    var r = $('dpad').getBoundingClientRect();
    var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    var dead = Math.min(r.width, r.height) * 0.12;
    if (Math.abs(dx) < dead && Math.abs(dy) < dead) pad.dir = -1;
    else if (Math.abs(dx) > Math.abs(dy)) pad.dir = dx > 0 ? RIGHT : LEFT;
    else pad.dir = dy > 0 ? DOWN : UP;
    markPad();
  }

  function markPad() {
    var btns = document.querySelectorAll('.pad-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('on', pad.active && Number(btns[i].getAttribute('data-dir')) === pad.dir);
    }
  }

  function decorateTitle() {
    var colors = ['#FF4FA3', '#FF9F43', '#F2B600', '#3CC165', '#2EA8E6', '#9B5DE5'];
    var spots = document.querySelectorAll('.rainbow');
    var k = 0;
    for (var i = 0; i < spots.length; i++) {
      var el = spots[i], text = el.textContent;
      el.textContent = '';
      for (var j = 0; j < text.length; j++) {
        if (text[j] === ' ') { el.appendChild(document.createTextNode(' ')); continue; }
        var s = document.createElement('span');
        s.textContent = text[j];
        s.style.color = colors[k % colors.length];
        s.style.setProperty('--i', String(k));
        el.appendChild(s);
        k++;
      }
    }
  }

  function makeSeaBubbles() {
    var sea = $('sea');
    if (!sea || reduceMotion) return;
    for (var i = 0; i < 16; i++) {
      var b = document.createElement('span');
      var size = rand(8, 30);
      b.className = 'bubble';
      b.style.width = b.style.height = size.toFixed(0) + 'px';
      b.style.left = rand(0, 100).toFixed(1) + '%';
      b.style.animationDuration = rand(9, 20).toFixed(1) + 's';
      b.style.animationDelay = (-rand(0, 20)).toFixed(1) + 's';
      b.style.setProperty('--drift', rand(-40, 40).toFixed(0) + 'px');
      sea.appendChild(b);
    }
  }

  // =========================================================== start
  var last = 0;
  function frame(now) {
    var dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0;
    last = now;
    try {
      update(dt);
      render();
      renderCards();
    } catch (err) {
      if (window.console) console.error(err);
    }
    window.requestAnimationFrame(frame);
  }

  function init() {
    loadStore();
    Sound.init();
    Sound.setMuted(settings.muted);
    loadPictures();
    decorateTitle();
    makeSeaBubbles();
    renderSettings();
    renderHearts(false);
    $('btnMute').classList.toggle('is-muted', settings.muted);
    $('controlsHint').textContent = touchFirst
      ? 'Drag a finger on the maze, or use the arrow pad.'
      : 'Arrow keys or W A S D to swim · P to pause · M for sound';
    if (bestLevel > 1) $('bestStart').textContent = 'Best so far: Level ' + bestLevel;
    bindEvents();

    // index.html?level=7 starts at that level (handy for trying the harder mazes)
    var startAt = 1;
    try { startAt = clamp(parseInt(new URLSearchParams(location.search).get('level'), 10) || 1, 1, 99); } catch (e) { /* ignore */ }
    buildLevel(startAt);
    state = 'title';
    showPrompt(false);
    paintPortrait();

    if (document.fonts && document.fonts.load) {
      document.fonts.load('700 20px "Fredoka"').then(function () { if (maze) buildBackground(); }, function () {});
    }

    // handy while testing in the browser console
    window.MeenuGame = {
      get state() { return state; },
      get level() { return level; },
      get lives() { return lives; },
      get maze() { return maze; },
      get sharks() { return sharks; },
      get meenu() { return meenu; },
      get mood() { return mood; },
      get booster() { return booster; },
      get power() { return power; },
      /** run the game forward by `seconds` without waiting for the screen (for testing) */
      /** put a booster of this kind right on Meenu's square (for testing) */
      testBooster: function (kind) {
        booster = { kind: kind, c: meenu.c, r: meenu.r, born: clock };
      },
      tick: function (seconds) {
        for (var t = 0; t < seconds; t += 1 / 60) update(1 / 60);
        render();
      },
      settings: settings
    };

    window.requestAnimationFrame(frame);
  }

  init();
})();
