/* ==========================================================================
   Bubble Pop: mouse control basics, with lots to discover.
   Level 1: giant slow bubbles pop when the star cursor just touches them.
   Level 2: she clicks to pop. Level 3: smaller, faster bubbles.
   Level 4: pop only the color the voice asks for ("Pop the red ones!").
   Level 5: letter bubbles: "Pop the M!" (press the M key, or click it).
   Extras everywhere: golden star bubbles (+5), rainbow bubbles that burst
   into baby bubbles, giant bubbles that split in three, animal surprises
   (with their real sound), combos, a treasure chest that fills with pearls.
   Keys: Space blows a stream of bubbles, number keys blow that many,
   letter keys blow (or pop) letter bubbles.
   Every 5th pop is counted aloud. Scorecard: bubbles, stars, friends found...
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    // radius in px (on an ~800px tall screen), rise speed in px per second, bubbles on screen
    levels: [
      null,
      { radius: [118, 140], speed: [36, 52], count: 3, hoverPops: true },
      { radius: [98, 120], speed: [45, 66], count: 3 },
      { radius: [78, 95], speed: [75, 105], count: 4 },
      { radius: [88, 108], speed: [48, 70], count: 4, colorHunt: true },
      { radius: [92, 110], speed: [40, 58], count: 4, letterHunt: true },
    ],
    // pops at a level before moving up (levels 2+ also need half her clicks to hit)
    popsToLevelUp: [0, 12, 15, 18, 20],
    levelIntros: [null, 'Touch the bubbles with your star!', 'Now click to pop the bubbles!', 'Little fast bubbles! Pop pop pop!', '', ''],
    levelUpCheers: ['Hooray! Bubble popper!', 'Wow! You are so good at this!', 'Yay! Super popping!'],
    colors: [
      { name: 'red', hex: '#ff4d6d' }, { name: 'orange', hex: '#ff9f1c' }, { name: 'yellow', hex: '#ffd60a' },
      { name: 'green', hex: '#2ec27e' }, { name: 'blue', hex: '#3a86ff' }, { name: 'purple', hex: '#9b5de5' },
      { name: 'pink', hex: '#ff70a6' },
    ],
    huntColors: ['red', 'blue', 'green', 'yellow', 'purple', 'orange'],
    huntPopsPerColor: 5,       // level 4: a new color after this many
    huntPopsPerLetter: 4,      // level 5: a new letter after this many
    special: { golden: 0.06, rainbow: 0.07, giant: 0.06 }, // chance for each new bubble
    surpriseChance: 0.15,
    surprises: [
      { emoji: '🐶', word: 'A puppy!', sound: 'dog' }, { emoji: '🐱', word: 'A kitty!', sound: 'cat' },
      { emoji: '🐰', word: 'A bunny!', sound: 'rabbit' }, { emoji: '🐥', word: 'A baby chick!', sound: 'chicken' },
      { emoji: '🐸', word: 'A froggy!', sound: 'frog' }, { emoji: '🦆', word: 'A duck!', sound: 'duck' },
      { emoji: '🐠', word: 'A fishy!', sound: 'fish' }, { emoji: '🐷', word: 'A piggy!', sound: 'pig' },
      { emoji: '🐮', word: 'A cow!', sound: 'cow' }, { emoji: '🦁', word: 'A lion!', sound: 'lion' },
      { emoji: '🐑', word: 'A sheep!', sound: 'sheep' }, { emoji: '🐳', word: 'A whale!', sound: 'whale' },
      { emoji: '🐢', word: 'A turtle!' }, { emoji: '🦋', word: 'A butterfly!' }, { emoji: '🐞', word: 'A ladybug!' },
    ],
    comboGapMs: 1100,          // pops closer together than this make a combo
    pearlsEvery: 5,            // a pearl in the chest every 5 pops
    chestPearls: 5,            // full chest = treasure!
    countEvery: 5,             // say the number on every 5th pop
    stickerAt: 30,             // pops in one visit for a star sticker
    magnet: 40,                // px: near-misses this close still pop
    minRadius: 75,             // never smaller than 150px across (baby bubbles are extras)
    maxBubbles: 14,
    scoreStars: [10, 30, 60, 100, 160],
  };

  const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const COLOR = Object.fromEntries(CONFIG.colors.map(c => [c.name, c]));
  const GOLD = { name: 'gold', hex: '#ffc300' };
  const D = BG.data;

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const targetEl = document.getElementById('target');
  const bigNumber = document.getElementById('bigNumber');
  const chestEl = document.getElementById('chest');

  let W = 0, H = 0, S = 1;
  let running = true;
  let level = 1;
  let popsAtLevel = 0;
  let visitPops = 0;
  let clicks = [];            // recent clicks: true = hit a bubble
  let targetColor = null;     // level 4
  let huntOthers = [];
  let targetLetter = null;    // level 5
  let huntPops = 0;
  let stickerGiven = false;
  let spawnCooldown = 0;
  let pointer = { x: -9999, y: -9999 };
  let glowTargetsUntil = 0;
  let combo = 0;
  let lastPopAt = 0;
  let pearls = 0;
  let chestOpening = false;

  const bubbles = [];
  const particles = [];
  const drops = [];           // surprises falling out of bubbles

  BG.init({
    game: 'BUBBLEPOP',
    maxLevel: 5,
    extraSettings: [
      { key: 'size', label: 'Bubble size (%)', type: 'range', min: 80, max: 150, step: 10, value: 100 },
      { key: 'speed', label: 'Bubble speed (%)', type: 'range', min: 50, max: 150, step: 10, value: 100 },
      { key: 'surprises', label: 'Surprises and special bubbles', type: 'checkbox', value: true },
      { key: 'count', label: 'Count every 5th pop aloud', type: 'checkbox', value: true },
    ],
    onDifficulty: v => setLevel(v || startLevel(), true),
    onIdle,
    onSessionEnd: () => { running = false; },
  });

  BG.score.setup({
    icon: '🫧',
    unit: 'bubbles',
    stars: CONFIG.scoreStars,
    say: n => `You popped ${n} bubbles today! Wow!`,
    card: scorecard,
  });

  // Browsers keep sound off until the first click or key. Level 1 pops on touch, so she
  // first clicks one giant "start" bubble; that click switches the sound on.
  let started = !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
  let startBubble = null;

  buildScenery();
  resize();
  addEventListener('resize', resize);
  setLevel(startLevel(), false);
  if (!started) addStartBubble();
  setTimeout(() => {
    if (started) introduce();
    else BG.buddySay('Click the big bubble to start!', rectOf(startBubble));
  }, 700);
  requestAnimationFrame(frame);

  /** Parent override, or one level below where she got to last time (a warm-up). */
  function startLevel() {
    const forced = BG.difficulty();
    if (forced) return forced;
    return Math.max(1, (BG.load().level || 1) - 1);
  }

  function buildScenery() {
    const tiny = document.getElementById('tiny');
    for (let i = 0; i < 16; i++) {
      const b = document.createElement('i');
      const t = 9 + Math.random() * 10;
      b.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;--s:${(6 + Math.random() * 14).toFixed(0)}px;--t:${t.toFixed(1)}s;--d:${(-Math.random() * t).toFixed(1)}s`;
      tiny.appendChild(b);
    }
    const fishes = document.getElementById('fishes');
    ['🐠', '🐟', '🐡', '🐠'].forEach((f, i) => {
      const el = document.createElement('div');
      el.className = 'fish' + (i % 2 ? ' rtl' : '');
      el.textContent = f;
      const t = 26 + Math.random() * 20;
      el.style.cssText = `--y:${(15 + i * 17 + Math.random() * 8).toFixed(0)}vh;--size:${(34 + Math.random() * 26).toFixed(0)}px;--t:${t.toFixed(0)}s;--d:${(-Math.random() * t).toFixed(0)}s`;
      fishes.appendChild(el);
    });
    const weed = document.getElementById('seaweed');
    [4, 9, 14, 24, 70, 78, 92].forEach(x => {
      const el = document.createElement('i');
      el.style.cssText = `--x:${x}vw;--w:${(18 + Math.random() * 16).toFixed(0)}px;--h:${(12 + Math.random() * 14).toFixed(0)}vh;--t:${(2.5 + Math.random() * 2).toFixed(1)}s;--d:${(-Math.random() * 3).toFixed(1)}s`;
      weed.appendChild(el);
    });
    // pearl slots on the chest
    const g = chestEl.querySelector('.pearls');
    for (let i = 0; i < CONFIG.chestPearls; i++) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('class', 'pearl');
      c.setAttribute('cx', 24 + i * 18);
      c.setAttribute('cy', 76);
      c.setAttribute('r', 6);
      g.appendChild(c);
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth;
    H = innerHeight;
    S = Math.max(0.75, Math.min(1.3, Math.min(W, H) / 800));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  /** Lets the shared pointing hand and glow ring find a bubble drawn on the canvas. */
  function rectOf(b) {
    return { getBoundingClientRect: () => ({ left: b.x - b.r, right: b.x + b.r, top: b.y - b.r, bottom: b.y + b.r, width: b.r * 2, height: b.r * 2 }) };
  }
  function bubbleAt(x, y, extra) {
    let best = null;
    let bestD = Infinity;
    for (const b of bubbles) {
      const d = Math.hypot(b.x - x, b.y - y) - b.r;
      if (d <= extra && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }
  function accuracy(n) {
    const recent = clicks.slice(-n);
    if (!recent.length) return 1;
    return recent.filter(Boolean).length / recent.length;
  }
  function cfg() { return CONFIG.levels[level]; }
  function letterPool() {
    const name = BG.name().toUpperCase().replace(/[^A-Z]/g, '');
    const pool = (name + 'ABCDEMPST').split('');
    return pool.filter((L, i) => pool.indexOf(L) === i);
  }

  // Talking: more important things win; small things wait their turn.
  let talkUntil = 0;
  let talkPrio = 0;
  function talk(text, prio) {
    prio = prio || 1;
    const now = performance.now();
    if (now < talkUntil && prio < talkPrio) return;
    talkPrio = prio;
    talkUntil = now + 1700;
    BG.speak(text);
  }

  /* ------------------------------------------------------------------------
   * Levels
   * ---------------------------------------------------------------------- */
  function setLevel(n, announce) {
    level = Math.max(1, Math.min(5, n));
    popsAtLevel = 0;
    clicks = [];
    targetEl.classList.remove('show', 'letter');
    targetEl.textContent = '';
    targetColor = null;
    targetLetter = null;
    if (level === 4) newTargetColor(false);
    if (level === 5) newTargetLetter(false);
    if (announce) introduce();
  }

  function introduce() {
    if (level === 4) { announceColor(); return; }
    if (level === 5) { announceLetter(); return; }
    const b = bubbles.slice().sort((p, q) => Math.abs(p.y - H / 2) - Math.abs(q.y - H / 2))[0];
    BG.buddySay(CONFIG.levelIntros[level], b ? rectOf(b) : null);
  }

  function levelUp() {
    const next = level + 1;
    BG.save(undefined, { level: Math.max(next, BG.load().level || 1) });
    BG.awardSticker();
    BG.celebrate(W / 2, H / 2, pick(CONFIG.levelUpCheers)).then(() => setLevel(next, true));
  }

  function maybeChangeLevel() {
    if (BG.difficulty()) return; // the parent fixed the level
    if (level < 5 && popsAtLevel >= CONFIG.popsToLevelUp[level] && (level === 1 || accuracy(10) >= 0.5)) {
      levelUp();
      return;
    }
    // lots of misses: quietly make it easier again
    if (level >= 2 && clicks.length >= 8 && accuracy(8) < 0.25) setLevel(level - 1, true);
  }

  function showTarget(color, letter) {
    targetEl.style.setProperty('--c', color);
    targetEl.textContent = letter || '';
    targetEl.classList.toggle('letter', !!letter);
    targetEl.classList.remove('show');
    void targetEl.offsetWidth;
    targetEl.classList.add('show');
  }

  function newTargetColor(announce) {
    const prev = targetColor;
    targetColor = pick(CONFIG.huntColors.filter(c => c !== prev));
    huntOthers = CONFIG.huntColors.filter(c => c !== targetColor).sort(() => Math.random() - 0.5).slice(0, 2);
    huntPops = 0;
    showTarget(COLOR[targetColor].hex);
    if (announce) announceColor();
  }
  function announceColor() {
    const b = bubbles.find(x => x.color.name === targetColor);
    BG.buddySay(`Pop the ${targetColor} bubbles!`, b ? rectOf(b) : targetEl);
  }

  function newTargetLetter(announce) {
    const prev = targetLetter;
    const pool = letterPool().filter(L => L !== prev);
    targetLetter = pick(pool);
    huntPops = 0;
    showTarget(D.letterColor(targetLetter, 50), targetLetter);
    if (announce) announceLetter();
  }
  function announceLetter() {
    const b = bubbles.find(x => x.letter === targetLetter);
    BG.buddySay(`Pop the ${D.letterNames[targetLetter]}! Press ${D.letterNames[targetLetter]} or click it!`, b ? rectOf(b) : targetEl);
  }

  /* ------------------------------------------------------------------------
   * Bubbles
   * ---------------------------------------------------------------------- */
  function addStartBubble() {
    startBubble = {
      kind: 'start', baseX: W / 2, x: W / 2, y: H * 0.5, r: Math.max(130, 160 * S), color: COLOR.blue,
      vy: 0, phase: 0, sway: 0, jiggle: 0, waitUntil: Infinity, hover: 0, age: 0,
    };
    bubbles.push(startBubble);
  }
  function begin() {
    if (started) return;
    started = true;
    const i = bubbles.indexOf(startBubble);
    if (i >= 0) bubbles.splice(i, 1);
    splash(startBubble);
    BG.sfx.pop();
    BG.sfx.tada();
    BG.confetti(startBubble.x, startBubble.y, 60);
    setTimeout(introduce, 500);
  }

  /** A new bubble from the bottom. opts: { kind, letter, x, r, vy, color } to override. */
  function spawn(opts) {
    opts = opts || {};
    if (bubbles.length >= CONFIG.maxBubbles) return null;
    const L = cfg();
    const sizePct = BG.setting('size', 100) / 100;
    const speedPct = BG.setting('speed', 100) / 100;
    const extras = BG.setting('surprises', true);
    let kind = opts.kind || 'normal';
    if (!opts.kind && extras) {
      const r = Math.random();
      if (r < CONFIG.special.golden) kind = 'golden';
      else if (level <= 3 && r < CONFIG.special.golden + CONFIG.special.rainbow) kind = 'rainbow';
      else if (level <= 3 && r < CONFIG.special.golden + CONFIG.special.rainbow + CONFIG.special.giant) kind = 'giant';
    }
    let r = opts.r || Math.max(CONFIG.minRadius, rand(L.radius[0], L.radius[1]) * S * sizePct);
    if (kind === 'giant') r *= 1.55;
    // a spot that doesn't overlap the bubbles still near the bottom
    let x = opts.x;
    if (x == null) {
      x = W / 2;
      for (let i = 0; i < 14; i++) {
        x = rand(r + 12, Math.max(r + 13, W - r - 12));
        if (!bubbles.some(b => b.y > H * 0.45 && Math.abs(b.x - x) < (b.r + r) * 0.95)) break;
      }
    }
    let color = opts.color;
    let letter = opts.letter || null;
    if (!color) {
      if (kind === 'golden') color = GOLD;
      else if (L.colorHunt && kind === 'normal') {
        const needTarget = !bubbles.some(b => b.color.name === targetColor);
        color = COLOR[needTarget || Math.random() < 0.5 ? targetColor : pick(huntOthers)];
      } else color = pick(CONFIG.colors);
    }
    if (!letter && L.letterHunt && kind === 'normal') {
      const needTarget = !bubbles.some(b => b.letter === targetLetter);
      letter = needTarget || Math.random() < 0.5 ? targetLetter : pick(letterPool().filter(Lt => Lt !== targetLetter).concat(['O', 'B', 'K']));
    }
    const surprise = extras && kind === 'normal' && !letter && Math.random() < CONFIG.surpriseChance ? pick(CONFIG.surprises) : null;
    const b = {
      kind, letter, baseX: x, x, y: opts.y || H + r + rand(0, 40), r, color, surprise,
      vy: opts.vy || rand(L.speed[0], L.speed[1]) * (H / 800) * speedPct * (kind === 'giant' ? 0.75 : 1),
      phase: rand(0, Math.PI * 2), sway: rand(10, 28) * S,
      jiggle: 0, waitUntil: 0, hover: 0, age: 0,
    };
    bubbles.push(b);
    return b;
  }

  function splash(b) {
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2 + rand(-0.15, 0.15);
      const sp = rand(2.5, 6) * S;
      particles.push({ x: b.x + Math.cos(a) * b.r * 0.8, y: b.y + Math.sin(a) * b.r * 0.8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        size: rand(4, 8) * S, color: b.kind === 'rainbow' ? pick(CONFIG.colors).hex : (k % 4 ? b.color.hex : '#ffffff'), life: rand(0.5, 0.8), age: 0, g: 0.12 });
    }
    particles.push({ ring: true, x: b.x, y: b.y, r: b.r, color: b.color.hex, life: 0.35, age: 0 });
  }

  function floatText(x, y, text, color) {
    particles.push({ text, x, y, vx: 0, vy: -1.4, size: 1, color, life: 1.1, age: 0, g: 0 });
  }

  function pop(b) {
    const i = bubbles.indexOf(b);
    if (i < 0) return;
    bubbles.splice(i, 1);
    splash(b);
    BG.sfx.pop();
    BG.sfx.note(visitPops);
    let points = 1;

    // special bubbles
    if (b.kind === 'golden') {
      points = 5;
      for (let k = 0; k < 3; k++) BG.confetti(b.x + rand(-30, 30), b.y + rand(-30, 30), 25);
      ['E6', 'G6', 'C7', 'E7'].forEach((n, k) => BG.beep(n, 0.3, { type: 'sine', volume: 0.18, delay: k * 0.07 }));
      BG.score.stat('golden');
      floatText(b.x, b.y - b.r * 0.5, '+5', '#ffc300');
      talk('A golden star!', 2);
    } else if (b.kind === 'rainbow') {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        spawn({ kind: 'baby', x: b.x + Math.cos(a) * b.r * 0.6, y: b.y + Math.sin(a) * b.r * 0.6, r: Math.max(55, b.r * 0.45),
          vy: rand(55, 95) * (H / 800), color: CONFIG.colors[k % CONFIG.colors.length] });
      }
      BG.score.stat('rainbows');
      ['C5', 'E5', 'G5', 'C6'].forEach((n, k) => BG.beep(n, 0.2, { type: 'triangle', volume: 0.16, delay: k * 0.05 }));
      talk('Rainbow bubbles!', 2);
    } else if (b.kind === 'giant') {
      for (let k = 0; k < 3; k++) {
        spawn({ kind: 'normal', x: b.x + (k - 1) * b.r * 0.6, y: b.y + rand(-10, 10), r: Math.max(CONFIG.minRadius, b.r * 0.55), color: pick(CONFIG.colors) });
      }
      BG.score.stat('giants');
      BG.beep(120, 0.3, { type: 'sine', slideTo: 60, volume: 0.25 });
      talk('A giant bubble!', 2);
    }

    // combos: quick pops in a row
    const now = performance.now();
    combo = now - lastPopAt < CONFIG.comboGapMs ? combo + 1 : 1;
    lastPopAt = now;
    if (combo >= 3) {
      floatText(b.x, b.y, `x${combo}`, '#ffffff');
      BG.score.max('bestCombo', combo);
      if (combo === 5 || combo === 10) talk(combo === 5 ? 'Super popper!' : 'Wow! Ten in a row!', 2);
    }

    // a surprise falls out (and makes its sound)
    if (b.surprise) {
      drops.push({ emoji: b.surprise.emoji, x: b.x, y: b.y, vy: -4 * S, size: b.r * 1.1, age: 0, bounces: 0 });
      if (b.surprise.sound) setTimeout(() => BG.animalSound(b.surprise.sound), 250);
      BG.score.collect('friends', b.surprise.emoji);
      setTimeout(() => talk(b.surprise.word, 2), 700);
    }
    if (b.letter) BG.score.collect('letters', b.letter);
    if (b.color && b.kind !== 'golden') BG.score.stat('color_' + b.color.name);
    if (b.kind === 'baby') BG.score.stat('babies');

    BG.score.add(points, b.x, b.y);
    visitPops++;
    popsAtLevel++;
    addPearl();
    if (BG.setting('count', true) && visitPops % CONFIG.countEvery === 0) {
      showNumber(visitPops, b.color.hex);
      talk(`${visitPops}!`, 1);
    }
    if (level === 4 && b.color.name === targetColor && ++huntPops >= CONFIG.huntPopsPerColor) {
      setTimeout(() => { if (level === 4) newTargetColor(true); }, 1200);
    }
    if (level === 5 && b.letter === targetLetter && ++huntPops >= CONFIG.huntPopsPerLetter) {
      setTimeout(() => { if (level === 5) newTargetLetter(true); }, 1200);
    }
    if (!stickerGiven && visitPops >= CONFIG.stickerAt) {
      stickerGiven = true;
      BG.awardSticker();
      setTimeout(() => BG.celebrate(W / 2, H / 3, 'You got a star sticker!'), 600);
      return;
    }
    maybeChangeLevel();
  }

  /** A pearl in the treasure chest every few pops; a full chest opens with treasure. */
  function addPearl() {
    if (chestOpening || visitPops % CONFIG.pearlsEvery !== 0) return;
    pearls++;
    const slots = chestEl.querySelectorAll('.pearl');
    slots.forEach((s, i) => s.classList.toggle('on', i < pearls));
    chestEl.classList.remove('bump');
    void chestEl.offsetWidth;
    chestEl.classList.add('bump');
    BG.beep('A6', 0.15, { type: 'sine', volume: 0.15 });
    if (pearls < CONFIG.chestPearls) return;
    chestOpening = true;
    setTimeout(() => {
      chestEl.classList.add('open');
      const r = chestEl.getBoundingClientRect();
      for (let k = 0; k < 3; k++) setTimeout(() => BG.confetti(r.left + r.width / 2, r.top + r.height * 0.3, 60), k * 250);
      BG.sfx.tada();
      BG.score.stat('chests');
      BG.score.add(5, r.left + r.width / 2, r.top);
      talk('Treasure! You filled the treasure chest!', 3);
      setTimeout(() => {
        chestEl.classList.remove('open');
        pearls = 0;
        slots.forEach(s => s.classList.remove('on'));
        chestOpening = false;
      }, 3500);
    }, 400);
  }

  function wrongColor(b) {
    b.jiggle = 1;
    BG.sfx.oops();
    glowTargetsUntil = performance.now() + 2500;
    talk(`That's ${b.color.name}! Pop the ${targetColor} ones!`, 2);
  }
  function wrongLetter(L, b) {
    if (b) b.jiggle = 1;
    BG.sfx.oops();
    glowTargetsUntil = performance.now() + 2500;
    talk(`That's ${D.letterNames[L]}! Find ${D.letterNames[targetLetter]}!`, 2);
  }

  /** Space: the bubble wand blows a stream of little bubbles. */
  function wand(n, spoken) {
    for (let k = 0; k < n; k++) {
      setTimeout(() => {
        const x = W / 2 + (k - (n - 1) / 2) * Math.min(90, W / (n + 1));
        spawn({ kind: 'baby', x, y: H + 60, r: Math.max(55, 70 * S), vy: rand(90, 140) * (H / 800), color: CONFIG.colors[k % CONFIG.colors.length] });
        BG.beep(300 + k * 60, 0.12, { type: 'sine', slideTo: 600 + k * 80, volume: 0.15 });
      }, k * 120);
    }
    if (spoken) talk(spoken, 1);
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  addEventListener('pointermove', e => { pointer = { x: e.clientX, y: e.clientY }; });
  document.documentElement.addEventListener('mouseleave', () => { pointer = { x: -9999, y: -9999 }; });

  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute, .bg-score')) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!started) { begin(); return; }
    const b = bubbleAt(e.clientX, e.clientY, CONFIG.magnet);
    if (!b) {
      clicks.push(false);
      BG.confetti(e.clientX, e.clientY, 8); // a tiny sparkle, never a "miss" sound
      maybeChangeLevel();
      return;
    }
    clicks.push(true);
    const L = cfg();
    if (L.colorHunt && b.kind === 'normal' && b.color.name !== targetColor) wrongColor(b);
    else if (L.letterHunt && b.letter && b.letter !== targetLetter) wrongLetter(b.letter, b);
    else pop(b);
  });

  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat) return;
    if (!started && e.key !== 'Escape') { begin(); return; }
    const key = e.key || '';
    const code = e.code || '';
    const letter = /^[a-z]$/i.test(key) ? key.toUpperCase() : (/^Key[A-Z]$/.test(code) ? code.slice(3) : null);
    const digit = /^[1-9]$/.test(key) ? Number(key) : (/^(Digit|Numpad)[1-9]$/.test(code) ? Number(code.slice(-1)) : null);
    if (code === 'Space' || key === ' ') { BG.score.stat('wand'); wand(6, 'Bubbles!'); return; }
    if (digit) { wand(digit, D.numberWords.slice(1, digit + 1).join(', ') + '!'); return; }
    if (letter) { pressLetter(letter); return; }
    BG.beep(pick(['C5', 'D5', 'E5', 'G5', 'A5']), 0.18, { type: 'sine', volume: 0.18, slideTo: 'C6' });
  });

  /** A letter key pops a bubble with that letter, or blows a new one. */
  function pressLetter(Lt) {
    const L = cfg();
    const match = bubbles.filter(b => b.letter === Lt).sort((p, q) => q.y - p.y)[0];
    if (L.letterHunt && Lt !== targetLetter) { wrongLetter(Lt, match); return; }
    if (match) { pop(match); return; }
    if (L.letterHunt) { talk(`Find ${D.letterNames[Lt]}!`, 1); glowTargetsUntil = performance.now() + 2000; return; }
    const b = spawn({ kind: 'normal', letter: Lt, x: rand(W * 0.25, W * 0.75), r: Math.max(CONFIG.minRadius, 85 * S), color: { name: 'letter', hex: D.letterColor(Lt, 55) } });
    if (b) talk(`${D.letterNames[Lt]}!`, 1);
  }

  /* ------------------------------------------------------------------------
   * Idle: Peep points at a bubble, which waits for her
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (!running) return;
    if (!started) { BG.buddySay('Click the big bubble to start!', rectOf(startBubble)); return; }
    let pool = bubbles.filter(b => b.y > b.r && b.y < H - b.r);
    if (level === 4) pool = pool.filter(b => b.color.name === targetColor);
    if (level === 5) pool = pool.filter(b => b.letter === targetLetter);
    const b = pool.sort((p, q) => Math.abs(p.y - H / 2) - Math.abs(q.y - H / 2))[0];
    if (b) b.waitUntil = performance.now() + 6000; // hold still so she can reach it
    const text = level === 1 ? 'Touch a bubble with your star!'
      : level === 4 ? `Pop the ${targetColor} bubble!`
        : level === 5 ? `Press ${D.letterNames[targetLetter]} to pop it!`
          : pick(['Click a bubble to pop it!', 'Press the space bar for more bubbles!']);
    BG.buddySay(text, b ? rectOf(b) : null);
  }

  /* ------------------------------------------------------------------------
   * Drawing
   * ---------------------------------------------------------------------- */
  function showNumber(n, color) {
    bigNumber.textContent = n;
    bigNumber.style.setProperty('--c', color);
    bigNumber.classList.remove('show');
    void bigNumber.offsetWidth;
    bigNumber.classList.add('show');
  }

  function drawStarPath(r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  }

  function drawBubble(b, t) {
    const hex = b.color.hex;
    const wob = 0.035 * Math.sin(t * 2.6 + b.phase) * (b.kind === 'giant' ? 1.8 : 1);
    const jig = b.jiggle > 0 ? Math.sin(b.jiggle * 28) * 0.12 * b.jiggle : 0;
    const r = b.r * (1 + b.hover * 0.07);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(jig);
    ctx.scale(1 + wob, 1 - wob);

    // golden ring: a hint (after a wrong pick) or the bubble under the cursor
    const isTarget = (level === 4 && b.color.name === targetColor) || (level === 5 && b.letter === targetLetter);
    const glow = (isTarget && performance.now() < glowTargetsUntil) || b.waitUntil > performance.now();
    if (glow || b.hover > 0.05) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 10 + 4 * Math.sin(t * 8), 0, Math.PI * 2);
      ctx.lineWidth = 9;
      ctx.strokeStyle = glow ? 'rgba(255, 214, 10, 0.95)' : `rgba(255, 255, 255, ${0.7 * b.hover})`;
      ctx.stroke();
    }

    // body: see-through center, colorful rim (rainbow bubbles shimmer through every color)
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.08, 0, 0, r);
    if (b.kind === 'rainbow') {
      const h = (t * 90) % 360;
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.4, `hsla(${h}, 90%, 65%, 0.3)`);
      g.addColorStop(0.75, `hsla(${(h + 120) % 360}, 90%, 60%, 0.55)`);
      g.addColorStop(1, `hsla(${(h + 240) % 360}, 90%, 55%, 0.95)`);
    } else {
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.35, rgba(hex, b.kind === 'golden' ? 0.45 : 0.22));
      g.addColorStop(0.8, rgba(hex, 0.5));
      g.addColorStop(1, rgba(hex, 0.92));
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // what's inside: a star, a letter, or a surprise
    if (b.kind === 'golden') {
      ctx.save();
      ctx.rotate(Math.sin(t * 2 + b.phase) * 0.2);
      drawStarPath(r * 0.55);
      ctx.fillStyle = '#fff3a0';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#f4b400';
      ctx.stroke();
      ctx.restore();
    } else if (b.letter) {
      ctx.font = `900 ${Math.round(r * 1.05)}px "Arial Rounded MT Bold", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(4, r * 0.08);
      ctx.strokeStyle = rgba(hex, 0.9);
      ctx.strokeText(b.letter, 0, r * 0.06);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.letter, 0, r * 0.06);
    } else if (b.surprise) {
      ctx.globalAlpha = 0.85;
      ctx.font = `${Math.round(r * 0.85)}px ${EMOJI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.surprise.emoji, 0, r * 0.06);
      ctx.globalAlpha = 1;
    }

    // rim and shine
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(3, r * 0.05);
    ctx.strokeStyle = b.kind === 'golden' ? 'rgba(255,240,170,0.95)' : 'rgba(255,255,255,0.8)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.22, r * 0.12, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.12, -r * 0.62, r * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // golden bubbles sparkle
    if (b.kind === 'golden' && Math.random() < 0.3) {
      const a = rand(0, Math.PI * 2);
      particles.push({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, vx: 0, vy: -0.5, size: rand(2, 4), color: '#fff3a0', life: 0.5, age: 0, g: 0 });
    }
  }

  let lastT = performance.now();
  function frame(t) {
    const dt = Math.min((t - lastT) / 1000, 0.05);
    lastT = t;
    const f = dt * 60;
    const now = performance.now();
    const paused = BG.isPaused() || !running;
    const L = cfg();

    // keep the right number of bubbles coming
    if (!paused && started) {
      spawnCooldown -= dt;
      const regular = bubbles.filter(b => b.kind !== 'baby').length;
      if (regular < L.count && spawnCooldown <= 0) {
        spawn();
        spawnCooldown = rand(0.6, 1.2);
      }
    }

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.age += dt;
      const waiting = b.waitUntil > now;
      if (!paused && !waiting) {
        b.y -= b.vy * dt;
        b.x = b.baseX + Math.sin(b.age * 0.9 + b.phase) * b.sway;
      }
      if (b.jiggle > 0) b.jiggle = Math.max(0, b.jiggle - dt * 1.6);
      // hovering: level 1 pops on touch, other levels just light up
      const d = Math.hypot(b.x - pointer.x, b.y - pointer.y) - b.r;
      const over = d <= CONFIG.magnet * (L.hoverPops ? 1 : 0.5);
      if (!paused && over && L.hoverPops && b.kind !== 'start') { pop(b); continue; }
      b.hover += ((over ? 1 : 0) - b.hover) * Math.min(1, dt * 10);
      if (b.y < -b.r - 30) bubbles.splice(i, 1); // floated away: no problem, more are coming
    }

    // surprises falling out and bouncing on the sand
    const floor = H - H * 0.06;
    for (let i = drops.length - 1; i >= 0; i--) {
      const dd = drops[i];
      dd.age += dt;
      dd.vy += 0.35 * f;
      dd.y += dd.vy * f;
      if (dd.y + dd.size / 2 > floor) {
        dd.y = floor - dd.size / 2;
        dd.vy = dd.bounces < 2 ? -dd.vy * 0.45 : 0;
        dd.bounces++;
      }
      if (dd.age > 3.2) drops.splice(i, 1);
    }

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      if (!p.ring) {
        p.vy += p.g * f;
        p.x += p.vx * f;
        p.y += p.vy * f;
      }
    }

    // draw
    ctx.clearRect(0, 0, W, H);
    bubbles.forEach(b => drawBubble(b, t / 1000));
    for (const p of particles) {
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a;
      if (p.ring) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1 + (p.age / p.life) * 0.6), 0, Math.PI * 2);
        ctx.lineWidth = 6 * a + 1;
        ctx.strokeStyle = p.color;
        ctx.stroke();
      } else if (p.text) {
        ctx.font = `900 ${Math.round(46 * S)}px "Arial Rounded MT Bold", "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(30, 60, 120, 0.6)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const dd of drops) {
      ctx.globalAlpha = dd.age > 2.6 ? Math.max(0, (3.2 - dd.age) / 0.6) : 1;
      ctx.save();
      ctx.translate(dd.x, dd.y);
      if (dd.bounces > 2) ctx.rotate(Math.sin(dd.age * 9) * 0.15); // a happy wiggle on the sand
      ctx.font = `${Math.round(dd.size)}px ${EMOJI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dd.emoji, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    if (running) requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
   * Scorecard rows (shown when she clicks the 🫧 pill, and at bye-bye time)
   * ---------------------------------------------------------------------- */
  function scorecard() {
    const t = BG.score.today();
    const st = t.stats;
    const rows = [
      { icon: '⭐', value: st.golden || 0, label: 'Golden stars' },
      { icon: '🌈', value: st.rainbows || 0, label: 'Rainbow bubbles' },
      { icon: '🎈', value: st.giants || 0, label: 'Giant bubbles' },
      { icon: '💎', value: st.chests || 0, label: 'Treasure chests' },
      { icon: '⚡', value: st.bestCombo ? 'x' + st.bestCombo : 0, label: 'Best combo' },
      { icon: '🪄', value: st.wand || 0, label: 'Bubble wand (Space)' },
    ];
    const colors = CONFIG.colors.filter(c => st['color_' + c.name]).map(c => ({ text: st['color_' + c.name], color: c.hex }));
    const friends = (t.collections.friends || []).map(e => ({ text: e, color: '#e3f6ff' }));
    const letters = (t.collections.letters || []).slice().sort().map(Lt => ({ text: Lt, color: D.letterColor(Lt, 50) }));
    return {
      rows,
      collections: [
        { label: 'Colors popped', items: colors },
        { label: `Friends found (${friends.length})`, items: friends },
        { label: 'Letter bubbles popped', items: letters },
      ],
    };
  }
})();
