/* ==========================================================================
   Bunny Hop: the Space bar, then the arrow keys.
   Stage 1: every Space press hops the bunny one stone along the pond to the carrot.
   Stage 2: arrow keys move the bunny one step; a big bouncing arrow and the
            glowing key show which way to go.
   Stage 3: find 3 carrots in a small garden with all four arrows. The arrow
            only appears if she needs it. Each garden is a little bigger.
   No enemies, no timer, no wrong moves: the bunny goes wherever she presses.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    pathStones: [4, 5, 6],      // stage 1: stones on each path; after the last one, stage 2
    stage2Gardens: 4,           // stage 2: carrots before stage 3
    stage3Sizes: [[4, 3], [5, 3], [5, 4], [6, 4], [6, 5], [7, 5]], // columns x rows, growing
    stage3Carrots: 3,
    stage3HintDelayMs: 4000,    // stage 3: the guide arrow shows after this long without a move
    stickerEvery: 4,            // stage 3: a star sticker every 4 gardens
    hopMs: 480,
    dirWords: { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' },
    yums: ['Yum yum!', 'Crunch crunch!', 'Yummy carrot!'],
    countWords: ['One!', 'Two!', 'Three!', 'Four!', 'Five!'],
    giggles: ['Hee hee!', 'Boing!', 'That tickles!'],
    talkGapMs: 2500,            // hints for other keys: at most this often
  };
  const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const field = document.getElementById('field');
  const tilesEl = document.getElementById('tiles');
  const guideEl = document.getElementById('guide');
  const hopper = document.getElementById('hopper');
  const spaceKey = document.getElementById('spaceKey');
  const arrowKeys = document.getElementById('arrowKeys');
  const keyEls = {};
  document.querySelectorAll('.big-key').forEach(k => { keyEls[k.dataset.code] = k; });

  let running = true;
  let stage = 1;
  let gardenNo = 0;           // gardens finished in this stage
  let cols = 4, rows = 1, cell = 120;
  let pos = { x: 0, y: 0 };
  let carrots = [];           // { x, y, el }
  let eatenHere = 0;
  let busy = false;           // true while hopping or celebrating
  let hintTimer = null;
  let awayMoves = 0;
  let lastSaidDir = null;
  let lastTalk = 0;

  BG.init({
    game: 'BUNNYHOP',
    maxLevel: 3, // the stages
    extraSettings: [
      { key: 'sayDirections', label: 'Say the direction words (left, right, up, down)', type: 'checkbox', value: true },
    ],
    onDifficulty: v => { stage = v || BG.load().stage || 1; gardenNo = 0; newGarden(true); },
    onIdle,
    onSessionEnd: () => { running = false; },
  });

  const bunny = BG.bunny(hopper);
  const saved = BG.load();
  stage = BG.difficulty() || saved.stage || 1;
  gardenNo = saved.gardenNo || 0;

  buildClouds();
  addEventListener('resize', () => layout(false));
  newGarden(true);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
  function randInt(n) { return Math.floor(Math.random() * n); }
  function persist() { BG.save(undefined, { stage, gardenNo }); }
  function say(text) { return bunny.say(text); }
  /** Talk for "not that key" hints, but not after every single key press. */
  function sayNotTooOften(text) {
    const now = performance.now();
    if (now - lastTalk < CONFIG.talkGapMs) return;
    lastTalk = now;
    say(text);
  }

  function buildClouds() {
    const box = document.getElementById('clouds');
    for (let i = 0; i < 5; i++) {
      const c = document.createElement('i');
      c.className = 'cloud';
      const t = 80 + Math.random() * 60;
      c.style.cssText = `--w:${(8 + Math.random() * 10).toFixed(1)}vw;--t:${t.toFixed(0)}s;--d:${(-Math.random() * t).toFixed(0)}s;` +
        `top:${(2 + Math.random() * 25).toFixed(1)}vh`;
      box.appendChild(c);
    }
  }

  /* ------------------------------------------------------------------------
   * Building a garden
   * ---------------------------------------------------------------------- */
  function newGarden(announce) {
    if (!running) return;
    clearTimeout(hintTimer);
    hideGuide();
    carrots.forEach(c => c.el.remove());
    carrots = [];
    eatenHere = 0;
    awayMoves = 0;
    lastSaidDir = null;
    tilesEl.innerHTML = '';

    if (stage === 1) {
      cols = CONFIG.pathStones[Math.min(gardenNo, CONFIG.pathStones.length - 1)];
      rows = 1;
      pos = { x: 0, y: 0 };
      addCarrot(cols - 1, 0);
    } else if (stage === 2) {
      cols = 4;
      rows = 3;
      // first a straight line right, then straight up, then right-and-up, then anywhere
      const layouts = [
        { b: [0, 2], c: [3, 2] },
        { b: [1, 2], c: [1, 0] },
        { b: [0, 2], c: [3, 0] },
      ];
      let L = layouts[gardenNo];
      if (!L) {
        let b, c;
        do { b = [randInt(cols), randInt(rows)]; c = [randInt(cols), randInt(rows)]; }
        while (Math.abs(b[0] - c[0]) + Math.abs(b[1] - c[1]) < 2);
        L = { b, c };
      }
      pos = { x: L.b[0], y: L.b[1] };
      addCarrot(L.c[0], L.c[1]);
    } else {
      const size = CONFIG.stage3Sizes[Math.min(gardenNo, CONFIG.stage3Sizes.length - 1)];
      cols = size[0];
      rows = size[1];
      pos = { x: randInt(cols), y: randInt(rows) };
      while (carrots.length < CONFIG.stage3Carrots) {
        const x = randInt(cols);
        const y = randInt(rows);
        if ((x === pos.x && y === pos.y) || carrots.some(c => c.x === x && c.y === y)) continue;
        addCarrot(x, y);
      }
    }

    // tiles
    field.classList.toggle('pond', stage === 1);
    field.classList.toggle('garden', stage !== 1);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const t = document.createElement('div');
        t.className = 'tile ' + (stage === 1 ? 'stone' : 'grass' + ((x + y) % 2 ? ' alt' : ''));
        t.dataset.x = x;
        t.dataset.y = y;
        tilesEl.appendChild(t);
      }
    }
    spaceKey.classList.toggle('hidden', stage !== 1);
    arrowKeys.classList.toggle('hidden', stage === 1);
    layout(false);
    if (announce) introduce();
    else nextHint();
  }

  function addCarrot(x, y) {
    const el = document.createElement('div');
    el.className = 'carrot';
    el.textContent = '\u{1F955}'; // carrot
    field.appendChild(el);
    carrots.push({ x, y, el });
  }

  /** Fit the field between the top of the screen and the key picture. */
  function layout(animate) {
    const keysTop = document.querySelector('.keys-area').getBoundingClientRect().top;
    const top = 110;
    const bottomGap = 40;
    const availW = innerWidth * 0.88;
    const availH = Math.max(120, keysTop - bottomGap - top);
    const extra = stage === 1 ? 0.6 : 0.5; // room for the pond / garden border
    cell = Math.floor(Math.min(170, availW / (cols + extra), availH / (rows + extra)));
    const w = cols * cell;
    const h = rows * cell;
    field.style.setProperty('--cell', cell + 'px');
    field.style.width = w + 'px';
    field.style.height = h + 'px';
    field.style.left = Math.round((innerWidth - w) / 2) + 'px';
    field.style.top = Math.round(top + (availH - h) / 2) + 'px';
    tilesEl.querySelectorAll('.tile').forEach(t => {
      t.style.left = t.dataset.x * cell + 'px';
      t.style.top = t.dataset.y * cell + 'px';
    });
    carrots.forEach(c => { c.el.style.left = c.x * cell + 'px'; c.el.style.top = c.y * cell + 'px'; });
    const bw = cell * 0.82;
    hopper.style.setProperty('--bw', bw + 'px');
    hopper.style.setProperty('--bh', bw * (320 / 220) + 'px');
    placeBunny(animate);
    if (guideEl.classList.contains('show')) placeGuide(guideEl.dataset.code);
    markNextStone();
  }

  function placeBunny(animate) {
    hopper.classList.toggle('no-move', !animate);
    const bw = cell * 0.82;
    const bh = bw * (320 / 220);
    hopper.style.left = (pos.x * cell + (cell - bw) / 2) + 'px';
    hopper.style.top = (pos.y * cell + cell * 0.9 - bh) + 'px';
    if (!animate) { void hopper.offsetWidth; hopper.classList.remove('no-move'); }
  }

  /** Stage 1: a dashed ring shows the next stone. */
  function markNextStone() {
    tilesEl.querySelectorAll('.tile.next').forEach(t => t.classList.remove('next'));
    if (stage !== 1) return;
    const next = tilesEl.querySelector(`.tile[data-x="${pos.x + 1}"]`);
    if (next) next.classList.add('next');
  }

  function introduce() {
    if (stage === 1) {
      glowKey('Space');
      say(gardenNo === 0 ? 'Press the long space bar to hop to the carrot!' : 'Hop hop! Press the space bar!');
    } else if (stage === 2) {
      showGuide(false);
      say(gardenNo === 0 ? 'Now use the arrow keys! Follow the big arrow!' : 'Follow the arrow to the carrot!').then(() => {
        if (!busy) showGuide(true);
      });
    } else {
      say(`Find all ${CONFIG.stage3Carrots} carrots!`);
      nextHint();
    }
  }

  /* ------------------------------------------------------------------------
   * Moving
   * ---------------------------------------------------------------------- */
  function pressKeyPicture(code) {
    const k = keyEls[code];
    if (!k) return;
    k.classList.remove('down');
    void k.offsetWidth;
    k.classList.add('down');
    setTimeout(() => k.classList.remove('down'), 160);
  }

  function hopForward() {
    if (busy) return;
    pressKeyPicture('Space');
    if (pos.x + 1 >= cols) return;
    hopTo(pos.x + 1, pos.y);
  }

  function step(code) {
    if (busy) return;
    pressKeyPicture(code);
    const d = DIRS[code];
    const nx = pos.x + d[0];
    const ny = pos.y + d[1];
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) {
      // edge of the garden: a little bump, nothing wrong
      bunny.act('think', 900);
      BG.beep('C4', 0.15, { type: 'sine', volume: 0.2 });
      return;
    }
    const before = distanceToCarrot();
    hopTo(nx, ny);
    if (distanceToCarrot() > before) awayMoves++;
    else awayMoves = 0;
  }

  function hopTo(x, y) {
    busy = true;
    clearTimeout(hintTimer);
    hideGuide();
    pos = { x, y };
    bunny.act('hop', CONFIG.hopMs + 120);
    BG.sfx.boing();
    placeBunny(true);
    markNextStone();
    setTimeout(landed, CONFIG.hopMs);
  }

  function landed() {
    busy = false;
    if (!running) return;
    const c = carrots.find(k => k.x === pos.x && k.y === pos.y);
    if (c) { eat(c); return; }
    nextHint();
  }

  function eat(c) {
    carrots = carrots.filter(k => k !== c);
    c.el.classList.add('eaten');
    setTimeout(() => c.el.remove(), 600);
    eatenHere++;
    [0, 0.12, 0.24].forEach(d => BG.beep(160 + Math.random() * 80, 0.06, { type: 'square', volume: 0.07, delay: d })); // crunch
    const r = c.el.getBoundingClientRect();
    BG.confetti(r.left + r.width / 2, r.top + r.height / 2, 40);
    if (carrots.length) {
      // stage 3: more carrots to find
      BG.sfx.note(eatenHere + 2);
      say(`${CONFIG.countWords[eatenHere - 1] || ''} ${pick(CONFIG.yums)}`);
      nextHint();
      return;
    }
    gardenDone();
  }

  function gardenDone() {
    busy = true;
    clearTimeout(hintTimer);
    hideGuide();
    glowKey(null);
    BG.sfx.tada();
    const r = hopper.getBoundingClientRect();
    BG.confetti(r.left + r.width / 2, r.top + r.height / 2, 100);
    hopper.style.setProperty('--hops', 3);
    bunny.act('hop', 1800);
    setTimeout(() => hopper.style.setProperty('--hops', 1), 1800);
    const text = stage === 3 ? `${CONFIG.countWords[eatenHere - 1] || ''} You found all the carrots!` : `${pick(CONFIG.yums)} You got the carrot!`;
    Promise.all([say(text), wait(2300)]).then(() => {
      if (!running) return;
      gardenNo++;
      let newStage = false;
      if (!BG.difficulty()) {
        if (stage === 1 && gardenNo >= CONFIG.pathStones.length) { stage = 2; gardenNo = 0; newStage = true; }
        else if (stage === 2 && gardenNo >= CONFIG.stage2Gardens) { stage = 3; gardenNo = 0; newStage = true; }
      }
      if (newStage || (stage === 3 && gardenNo % CONFIG.stickerEvery === 0)) {
        BG.awardSticker();
        BG.confetti();
      }
      persist();
      busy = false;
      newGarden(true);
    });
  }

  /* ------------------------------------------------------------------------
   * Hints: the guide arrow and the glowing key picture
   * ---------------------------------------------------------------------- */
  function distanceToCarrot() {
    let best = Infinity;
    carrots.forEach(c => { best = Math.min(best, Math.abs(c.x - pos.x) + Math.abs(c.y - pos.y)); });
    return best;
  }
  /** Which arrow to press next: toward the nearest carrot, sideways first. */
  function guideCode() {
    let target = null;
    let best = Infinity;
    carrots.forEach(c => {
      const d = Math.abs(c.x - pos.x) + Math.abs(c.y - pos.y);
      if (d < best) { best = d; target = c; }
    });
    if (!target) return null;
    const dx = target.x - pos.x;
    const dy = target.y - pos.y;
    if (dx) return dx > 0 ? 'ArrowRight' : 'ArrowLeft';
    if (dy) return dy > 0 ? 'ArrowDown' : 'ArrowUp';
    return null;
  }

  function glowKey(code) {
    Object.entries(keyEls).forEach(([c, el]) => el.classList.toggle('glow', c === code));
  }

  function placeGuide(code) {
    const d = DIRS[code];
    guideEl.style.left = (pos.x + d[0]) * cell + 'px';
    guideEl.style.top = (pos.y + d[1]) * cell + 'px';
  }

  function showGuide(speakIt) {
    if (stage === 1) return;
    const code = guideCode();
    if (!code) return;
    guideEl.className = 'guide show dir-' + code;
    guideEl.dataset.code = code;
    placeGuide(code);
    glowKey(code);
    if (speakIt && BG.setting('sayDirections', true) && code !== lastSaidDir) {
      lastSaidDir = code;
      say(`Go ${CONFIG.dirWords[code]}!`);
    }
  }

  function hideGuide() {
    guideEl.className = 'guide';
    if (stage !== 1) glowKey(null);
  }

  /** After each hop: stage 2 always shows the way; stage 3 only if she's stuck or wandering off. */
  function nextHint() {
    clearTimeout(hintTimer);
    if (stage === 1) { glowKey('Space'); return; }
    if (stage === 2 || awayMoves >= 2) { showGuide(true); return; }
    hintTimer = setTimeout(() => { if (!busy) showGuide(true); }, CONFIG.stage3HintDelayMs);
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat) return;
    const code = e.code === 'Space' || e.key === ' ' ? 'Space' : (DIRS[e.code] ? e.code : (DIRS[e.key] ? e.key : null));
    if (stage === 1) {
      if (code === 'Space') { hopForward(); return; }
      glowKey('Space');
      bunny.act('think', 900);
      sayNotTooOften('Press the long space bar!');
      BG.pointAt(spaceKey, 3000);
      return;
    }
    if (code && code !== 'Space') { step(code); return; }
    if (code === 'Space') { // a happy jump on the spot
      if (!busy) { bunny.act('hop', CONFIG.hopMs + 120); BG.sfx.boing(); }
      return;
    }
    sayNotTooOften('Use the arrow keys!');
    BG.pointAt(arrowKeys, 3000);
  });

  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    const x = e.clientX;
    const y = e.clientY;
    // the key pictures
    const k = BG.nearest(x, y, Object.values(keyEls).filter(el => el.offsetParent), 10);
    if (k) {
      const code = k.dataset.code;
      if (code === 'Space') hopForward(); else step(code);
      return;
    }
    // a tile next to the bunny: hop there
    const tile = BG.nearest(x, y, tilesEl.querySelectorAll('.tile'), 0);
    if (tile && !busy) {
      const tx = Number(tile.dataset.x);
      const ty = Number(tile.dataset.y);
      const dx = tx - pos.x;
      const dy = ty - pos.y;
      if (stage === 1 && dx === 1) { hopForward(); return; }
      if (stage !== 1 && Math.abs(dx) + Math.abs(dy) === 1) {
        step(dx === 1 ? 'ArrowRight' : dx === -1 ? 'ArrowLeft' : dy === 1 ? 'ArrowDown' : 'ArrowUp');
        return;
      }
    }
    // the bunny giggles
    if (BG.nearest(x, y, [hopper], 0)) {
      if (!busy) { bunny.act('hop', CONFIG.hopMs + 120); BG.sfx.boing(); say(pick(CONFIG.giggles)); }
      return;
    }
    BG.confetti(x, y, 10);
    BG.sfx.twinkle();
  });

  /* ------------------------------------------------------------------------
   * Idle: the bunny reminds her which key to press
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (busy || !running) return;
    if (stage === 1) {
      glowKey('Space');
      BG.pointAt(spaceKey);
      say('Press the long space bar to hop!');
      return;
    }
    lastSaidDir = null;
    showGuide(false);
    const code = guideCode();
    if (code) {
      BG.pointAt(keyEls[code]);
      say(BG.setting('sayDirections', true) ? `Press the ${CONFIG.dirWords[code]} arrow!` : 'Press the shining arrow!');
    }
  }
})();
