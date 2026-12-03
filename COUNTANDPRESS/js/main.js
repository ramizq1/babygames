/* ==========================================================================
   Count and Press: numbers 1-3, then up to 10.
   Cute objects pop up and bounce one by one while the voice counts them.
   She presses the matching number key. Right: the objects jump into the
   basket and a big number sparkles. Wrong: the objects are counted again,
   slowly, so she hears the number, and its key glows.
   From level 2 she sometimes counts by clicking each object herself.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    maxByLevel: [null, 3, 5, 7, 10],  // highest number at each level
    things: [
      { emoji: '🍎', one: 'apple', many: 'apples' }, { emoji: '🦆', one: 'duck', many: 'ducks' },
      { emoji: '🎈', one: 'balloon', many: 'balloons' }, { emoji: '⭐', one: 'star', many: 'stars' },
      { emoji: '🐟', one: 'fish', many: 'fish' }, { emoji: '🍪', one: 'cookie', many: 'cookies' },
      { emoji: '🐰', one: 'bunny', many: 'bunnies' }, { emoji: '🌸', one: 'flower', many: 'flowers' },
      { emoji: '🚗', one: 'car', many: 'cars' }, { emoji: '🦋', one: 'butterfly', many: 'butterflies' },
      { emoji: '🐞', one: 'ladybug', many: 'ladybugs' }, { emoji: '🧁', one: 'cupcake', many: 'cupcakes' },
    ],
    numberWords: ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'],
    colors: ['#ff4d6d', '#ff9f1c', '#f4b400', '#2ec27e', '#3a86ff', '#9b5de5', '#ff70a6', '#00b4d8', '#e76f51', '#8ac926'],
    roundsBeforeLevelUp: 8,   // rounds at a level before more numbers can unlock...
    levelUpCorrect: 6,        // ...with this many of the last 8 right on the first try
    hintDelayMs: [null, 0, 5000, null], // number key glow: at once, after 5 s, or only after a wrong key
    hintLevelUpStreak: 6,
    praise: ['Yes!', 'You got it!', 'Hooray!', 'Great counting!'],
    countGapMs: 550,          // pause between numbers when counting
    slowCountGapMs: 1000,     // pause when counting again after a wrong key
  };
  const KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]; // laptop order; 0 means ten

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const stage = document.getElementById('stage');
  const objectsEl = document.getElementById('objects');
  const basket = document.getElementById('basket');
  const bigNumber = document.getElementById('bigNumber');
  const numRow = document.getElementById('numRow');
  const keyEls = {};

  let running = true;
  let n = 0;                  // how many objects this round
  let thing = null;
  let objs = [];
  let accepting = false;      // waiting for a number key
  let clickMode = false;      // she clicks each object to count it
  let clickCounted = 0;
  let missesThisRound = 0;
  let token = 0;              // stops old rounds' timers when a new round starts
  let hintTimer = null;
  let lastN = 0;
  let lastThing = null;
  let roundNo = 0;
  let streak = 0;
  let missStreak = 0;

  BG.init({
    game: 'COUNTANDPRESS',
    maxLevel: 4,
    extraSettings: [
      { key: 'clickCount', label: 'From level 2, sometimes count by clicking each object', type: 'checkbox', value: true },
    ],
    onDifficulty: () => { markKeys(); newRound(); },
    onIdle,
    onSessionEnd: () => { running = false; accepting = false; },
  });

  const saved = BG.load();
  let level = saved.level || 1;
  let hintLevel = saved.hintLevel || 1;
  let recent = saved.recent || [];          // true = right on the first try
  let roundsAtLevel = saved.roundsAtLevel || 0;
  const missed = saved.missed || {};        // number -> times it was hard

  buildClouds();
  buildKeys();
  layout();
  addEventListener('resize', layout);
  setTimeout(newRound, 500);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
  function word(k) { return CONFIG.numberWords[k] || String(k); }
  function plural(k) { return k === 1 ? thing.one : thing.many; }
  function maxNumber() { return CONFIG.maxByLevel[BG.difficulty() || level]; }
  function colorOf(k) { return CONFIG.colors[(k - 1) % CONFIG.colors.length]; }
  function keyFor(k) { return keyEls[k === 10 ? 0 : k]; }
  function persist() { BG.save(undefined, { level, hintLevel, recent: recent.slice(-10), roundsAtLevel, missed }); }
  /** Speak, but never wait longer than `ms`. */
  function sayFor(text, ms) { return Promise.race([BG.speak(text), wait(ms)]); }

  function buildClouds() {
    const box = document.getElementById('clouds');
    for (let i = 0; i < 4; i++) {
      const c = document.createElement('i');
      c.className = 'cloud';
      const t = 80 + Math.random() * 60;
      c.style.cssText = `--w:${(8 + Math.random() * 10).toFixed(1)}vw;--t:${t.toFixed(0)}s;--d:${(-Math.random() * t).toFixed(0)}s;` +
        `top:${(2 + Math.random() * 25).toFixed(1)}vh`;
      box.appendChild(c);
    }
  }

  function buildKeys() {
    KEYS.forEach(d => {
      const k = document.createElement('div');
      k.className = 'num-key';
      k.textContent = d;
      k.dataset.digit = d;
      numRow.appendChild(k);
      keyEls[d] = k;
    });
    markKeys();
  }
  /** Numbers she is learning are bright; the others are faint. */
  function markKeys() {
    const max = maxNumber();
    KEYS.forEach(d => keyEls[d].classList.toggle('off', (d === 0 ? 10 : d) > max));
  }

  function layout() {
    const k = Math.floor(Math.min(86, (innerWidth * 0.9) / 11.6, innerHeight * 0.12));
    numRow.style.setProperty('--k', k + 'px');
    const rowTop = numRow.getBoundingClientRect().top;
    const top = 96;
    const h = Math.max(160, rowTop - 24 - top);
    const rows = n > 5 ? 2 : 1;
    const cols = Math.min(5, Math.max(n, 1));
    // object size: fit the objects plus the basket across, and 1-2 rows (with number badges) down
    const s = Math.floor(Math.min(150, (innerWidth * 0.9) / (cols * 1.18 + 2.4), h / (rows * 1.5 + 0.2)));
    stage.style.top = top + 'px';
    stage.style.height = h + 'px';
    stage.style.setProperty('--s', s + 'px');
    objectsEl.style.setProperty('--cols', cols);
    document.body.style.setProperty('--bn-size', Math.round(Math.min(320, h * 0.85)) + 'px');
    document.body.style.setProperty('--bn-top', Math.round(top + h / 2) + 'px');
  }

  /* ------------------------------------------------------------------------
   * Rounds
   * ---------------------------------------------------------------------- */
  /** A number up to the level's max; ones she found hard come up more. Not the same twice in a row. */
  function pickNumber() {
    const max = maxNumber();
    const pool = [];
    for (let k = 1; k <= max; k++) {
      if (k === lastN && max > 1) continue;
      const weight = 1 + Math.min(3, missed[k] || 0) + (k > CONFIG.maxByLevel[Math.max(1, (BG.difficulty() || level) - 1)] ? 1 : 0);
      for (let w = 0; w < weight; w++) pool.push(k);
    }
    return pick(pool);
  }

  async function newRound() {
    if (!running) return;
    const my = ++token;
    accepting = false;
    clearTimeout(hintTimer);
    clearHints();
    BG.hidePointer();
    n = pickNumber();
    lastN = n;
    const options = CONFIG.things.filter(t => t !== lastThing);
    thing = pick(options);
    lastThing = thing;
    missesThisRound = 0;
    roundNo++;
    clickMode = (BG.difficulty() || level) >= 2 && BG.setting('clickCount', true) && roundNo % 2 === 0;
    clickCounted = 0;

    // objects pop in
    objectsEl.innerHTML = '';
    objs = [];
    layout();
    for (let i = 0; i < n; i++) {
      const o = document.createElement('div');
      o.className = 'obj' + (clickMode ? ' clickable' : '');
      o.innerHTML = `${thing.emoji}<span class="badge"></span>`;
      o.style.setProperty('--c', colorOf(i + 1));
      objectsEl.appendChild(o);
      objs.push(o);
    }
    for (let i = 0; i < n; i++) {
      await wait(130);
      if (my !== token) return;
      objs[i].classList.add('in');
      BG.beep(['C5', 'D5', 'E5', 'G5', 'A5'][i % 5], 0.12, { type: 'sine', volume: 0.12 });
    }
    await wait(350);
    if (my !== token) return;

    if (clickMode) {
      BG.speak(`Let's count the ${thing.many}! Click each one!`);
      BG.pointAt(objs[0], 4000);
      return; // counting continues in the click handler
    }
    await countAloud(false, my);
    if (my !== token) return;
    askHowMany();
  }

  /** Bounce each object while saying its number. */
  async function countAloud(slow, my) {
    objs.forEach(o => { o.classList.remove('counted'); o.querySelector('.badge').textContent = ''; });
    for (let i = 0; i < n; i++) {
      if (my !== token || !running) return;
      countOne(i);
      await Promise.all([sayFor(word(i + 1), 1500), wait(slow ? CONFIG.slowCountGapMs : CONFIG.countGapMs)]);
    }
  }
  function countOne(i) {
    const o = objs[i];
    o.querySelector('.badge').textContent = i + 1;
    o.classList.remove('bounce', 'in');
    void o.offsetWidth;
    o.classList.add('bounce', 'counted');
    BG.beep(['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6', 'D6', 'E6'][i], 0.2, { type: 'triangle', volume: 0.2 });
  }

  function askHowMany() {
    accepting = true;
    BG.speak(`How many ${thing.many}? Press the number!`);
    scheduleHint();
  }

  function scheduleHint() {
    clearTimeout(hintTimer);
    const delay = CONFIG.hintDelayMs[hintLevel];
    if (delay === 0) keyFor(n).classList.add('hint');
    else if (delay) hintTimer = setTimeout(() => { if (accepting) keyFor(n).classList.add('hint'); }, delay);
  }
  function clearHints() {
    Object.values(keyEls).forEach(k => k.classList.remove('hint'));
  }

  function lightKey(d, color) {
    const k = keyEls[d];
    if (!k) return;
    k.style.setProperty('--c', color);
    k.classList.remove('lit');
    void k.offsetWidth;
    k.classList.add('lit');
    setTimeout(() => k.classList.remove('lit'), 450);
  }

  function pressNumber(d) {
    const value = d === 0 ? 10 : d;
    if (!accepting) { lightKey(d, '#b8bed6'); return; }
    if (value === n) correct(d);
    else wrong(d);
  }

  async function correct(d) {
    accepting = false;
    const my = token;
    clearTimeout(hintTimer);
    clearHints();
    BG.hidePointer();
    lightKey(d, colorOf(n));
    record(missesThisRound === 0);

    // big sparkly number
    bigNumber.textContent = n;
    bigNumber.style.setProperty('--c', colorOf(n));
    bigNumber.classList.remove('show');
    void bigNumber.offsetWidth;
    bigNumber.classList.add('show');
    const r = stage.getBoundingClientRect();
    BG.confetti(innerWidth / 2, r.top + r.height / 2, 100);
    BG.sfx.tada();
    sayFor(`${pick(CONFIG.praise)} ${word(n)} ${plural(n)}!`, 4000);

    // everyone jumps into the basket
    await wait(500);
    const b = basket.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      if (my !== token) return;
      const o = objs[i];
      const or = o.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (or.left + or.width / 2);
      const dy = b.top + b.height * 0.35 - (or.top + or.height / 2);
      o.animate([
        { transform: 'translate(0, 0) scale(1)' },
        { transform: `translate(${dx / 2}px, ${dy / 2 - 120}px) scale(.8)`, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(.3)` },
      ], { duration: 520, easing: 'ease-in-out', fill: 'forwards' });
      setTimeout(() => { o.classList.add('gone'); basket.classList.remove('wiggle'); void basket.offsetWidth; basket.classList.add('wiggle'); }, 500);
      BG.beep(['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6', 'D6', 'E6'][i], 0.15, { type: 'sine', volume: 0.15, delay: 0.45 });
      await wait(160);
    }
    await wait(1600);
    if (my !== token) return;
    if (!maybeLevelUp()) newRound();
  }

  async function wrong(d) {
    accepting = false;
    const my = token;
    missesThisRound++;
    missed[n] = (missed[n] || 0) + 1;
    lightKey(d, '#b8bed6');
    BG.sfx.oops();
    BG.wiggle(objectsEl);
    await sayFor("Let's count again!", 2500);
    if (my !== token) return;
    await countAloud(true, my); // slowly, so she hears the number again
    if (my !== token) return;
    accepting = true;
    keyFor(n).classList.add('hint');
    BG.pointAt(keyFor(n));
    BG.speak(`${word(n)}! Press ${word(n)}!`);
  }

  function record(firstTry) {
    recent.push(firstTry);
    recent = recent.slice(-10);
    roundsAtLevel++;
    if (firstTry) { streak++; missStreak = 0; } else { streak = 0; missStreak++; }
    if (streak >= CONFIG.hintLevelUpStreak && hintLevel < 3) { hintLevel++; streak = 0; }
    if (missStreak >= 3) {
      if (hintLevel > 1) hintLevel--;
      // quietly make it easier again
      if (!BG.difficulty() && level > 1) { level--; roundsAtLevel = 0; markKeys(); }
      missStreak = 0;
    }
    persist();
  }

  /** More numbers when she's ready. Returns true if it took over (and starts the next round itself). */
  function maybeLevelUp() {
    if (BG.difficulty() || level >= 4 || roundsAtLevel < CONFIG.roundsBeforeLevelUp) return false;
    const last = recent.slice(-CONFIG.roundsBeforeLevelUp);
    if (last.filter(Boolean).length < CONFIG.levelUpCorrect) return false;
    const oldMax = maxNumber();
    level++;
    roundsAtLevel = 0;
    persist();
    markKeys();
    BG.awardSticker();
    BG.confetti();
    BG.sfx.tada();
    for (let k = oldMax + 1; k <= maxNumber(); k++) {
      const el = keyFor(k);
      el.classList.remove('new');
      void el.offsetWidth;
      el.classList.add('new');
    }
    Promise.all([sayFor(`Wow! You can count to ${word(oldMax)}! Now let's count to ${word(maxNumber())}!`, 6000), wait(2500)])
      .then(() => newRound());
    return true;
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat) return;
    let d = null;
    if (/^[0-9]$/.test(e.key)) d = Number(e.key);
    else if (/^(Digit|Numpad)[0-9]$/.test(e.code)) d = Number(e.code.slice(-1));
    if (d !== null) { pressNumber(d); return; }
    // other keys: a little bounce of the objects
    if (objs.length && !clickMode) {
      const o = pick(objs.filter(x => !x.classList.contains('gone')));
      if (o) { o.classList.remove('bounce'); void o.offsetWidth; o.classList.add('bounce'); }
    }
    BG.beep(pick(['C5', 'E5', 'G5']), 0.12, { type: 'sine', volume: 0.1 });
  });

  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    const x = e.clientX;
    const y = e.clientY;
    const key = BG.nearest(x, y, Object.values(keyEls), 6);
    if (key) { pressNumber(Number(key.dataset.digit)); return; }
    const o = BG.nearest(x, y, objs.filter(el => !el.classList.contains('gone')), 30);
    if (o) { clickObject(objs.indexOf(o)); return; }
    BG.confetti(x, y, 10);
    BG.sfx.twinkle();
  });

  /** Click-to-count: each click counts the next number. Clicking a counted one says its number again. */
  function clickObject(i) {
    const o = objs[i];
    if (clickMode && !accepting && !o.classList.contains('counted')) {
      BG.hidePointer();
      clickCounted++;
      o.querySelector('.badge').textContent = clickCounted;
      o.classList.remove('bounce', 'in');
      void o.offsetWidth;
      o.classList.add('bounce', 'counted');
      BG.beep(['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6', 'D6', 'E6'][clickCounted - 1], 0.2, { type: 'triangle', volume: 0.2 });
      BG.speak(word(clickCounted));
      if (clickCounted === n) {
        const my = token;
        setTimeout(() => { if (my === token) askHowMany(); }, 900);
      }
      return;
    }
    // already counted (or normal mode): bounce and say its number
    const num = o.querySelector('.badge').textContent;
    o.classList.remove('bounce', 'in');
    void o.offsetWidth;
    o.classList.add('bounce');
    if (num) BG.speak(word(Number(num)));
    else BG.sfx.pop();
  }

  /* ------------------------------------------------------------------------
   * Idle: help her along
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (!running) return;
    if (clickMode && !accepting && clickCounted < n) {
      const next = objs.find(o => !o.classList.contains('counted'));
      if (next) { BG.pointAt(next); BG.speak(`Click a ${thing.one} to count it!`); }
      return;
    }
    if (!accepting) return;
    keyFor(n).classList.add('hint');
    BG.pointAt(keyFor(n));
    BG.speak(`How many ${thing.many}? Look, ${word(n)} is shining!`);
  }
})();
