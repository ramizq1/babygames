/* ==========================================================================
   Letter Hunt: key recognition.
   Bunny asks "Can you find the letter Bee? Bee for Bear!" and shows a giant B
   with a picture. She presses that key. Right key: the letter turns into the
   picture and dances. Wrong key: "That's an Em! Let's find Bee." and the B key
   glows on the on-screen keyboard.
   - Starts with 5 letters (the letters of her name first), then unlocks 2-3 more
     each time she knows the current ones well.
   - Letters she finds hard come up more often.
   - Hints fade as she improves: level 1 the key glows at once, level 2 after a
     few seconds, level 3 only after a wrong key or when she's stuck.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    // A word and picture for every letter. `phrase` replaces "Ay for Apple!" when the word doesn't start with it.
    words: {
      A: { word: 'Apple', emoji: '🍎' }, B: { word: 'Bear', emoji: '🐻' }, C: { word: 'Cat', emoji: '🐱' },
      D: { word: 'Dog', emoji: '🐶' }, E: { word: 'Elephant', emoji: '🐘' }, F: { word: 'Fish', emoji: '🐟' },
      G: { word: 'Giraffe', emoji: '🦒' }, H: { word: 'Horse', emoji: '🐴' }, I: { word: 'Ice cream', emoji: '🍦' },
      J: { word: 'Juice', emoji: '🧃' }, K: { word: 'Koala', emoji: '🐨' }, L: { word: 'Lion', emoji: '🦁' },
      M: { word: 'Monkey', emoji: '🐵' }, N: { word: 'Nose', emoji: '👃' }, O: { word: 'Owl', emoji: '🦉' },
      P: { word: 'Pig', emoji: '🐷' }, Q: { word: 'Queen', emoji: '👸' }, R: { word: 'Rainbow', emoji: '🌈' },
      S: { word: 'Sun', emoji: '☀️' }, T: { word: 'Tiger', emoji: '🐯' }, U: { word: 'Unicorn', emoji: '🦄' },
      V: { word: 'Van', emoji: '🚐' }, W: { word: 'Whale', emoji: '🐳' }, X: { word: 'Fox', emoji: '🦊', phrase: 'Ex is in fox!' },
      Y: { word: 'Yo-yo', emoji: '🪀' }, Z: { word: 'Zebra', emoji: '🦓' },
    },
    // How the voice says each letter's name.
    letterNames: {
      A: 'Ay', B: 'Bee', C: 'See', D: 'Dee', E: 'Ee', F: 'Eff', G: 'Jee', H: 'Aitch', I: 'Eye',
      J: 'Jay', K: 'Kay', L: 'Ell', M: 'Em', N: 'En', O: 'Oh', P: 'Pee', Q: 'Cue', R: 'Are',
      S: 'Ess', T: 'Tee', U: 'You', V: 'Vee', W: 'Double you', X: 'Ex', Y: 'Why', Z: 'Zee',
    },
    startCount: 5,            // letters to begin with
    unlockAfterRounds: 8,     // rounds since the last unlock before new letters can come...
    unlockAccuracy: 0.7,      // ...and found on the first try this often in the last 8 rounds
    hintDelayMs: [null, 0, 5000, null], // per hint level: glow at once, after 5 s, or only when needed
    levelUpStreak: 8,         // first-try finds in a row before hints fade one step
    cheers: ['Yes!', 'You found it!', 'Hooray!', 'Yay!', 'Great job!'],
    bunnyGiggles: ['Hee hee!', 'Boing boing!', 'That tickles!'],
    wrongTalkGapMs: 1800,     // when she mashes keys, don't talk after every one
  };

  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  // "an M", "an F" but "a B": letter names that start with a vowel sound
  const AN = new Set(['A', 'E', 'F', 'H', 'I', 'L', 'M', 'N', 'O', 'R', 'S', 'X']);

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const stage = document.getElementById('stage');
  const bunnyEl = document.getElementById('bunny');
  const card = document.getElementById('card');
  const letterEl = document.getElementById('letter');
  const pictureEl = document.getElementById('picture');
  const revealEl = document.getElementById('reveal');
  const oopsEl = document.getElementById('oops');
  const kbEl = document.getElementById('keyboard');

  let running = true;
  let target = null;          // the letter to find
  let missesThisRound = 0;
  let accepting = false;      // false while celebrating
  let hintTimer = null;
  let lastWrongTalk = 0;
  let lastTarget = null;
  let streak = 0;
  let missStreak = 0;

  BG.init({
    game: 'LETTERHUNT',
    maxLevel: 3, // hint levels
    extraSettings: [
      { key: 'letters', label: 'Practise only these letters (e.g. MEENU). Leave empty to unlock letters automatically.', type: 'text', value: '' },
    ],
    onDifficulty: () => scheduleHint(),
    onIdle,
    onSessionEnd: () => { running = false; accepting = false; },
  });

  const kb = BG.keyboard(kbEl, { heightShare: 0.3 });
  const bunny = BG.bunny(bunnyEl);
  const saved = BG.load();
  let active = Array.isArray(saved.active) && saved.active.length ? saved.active : letterOrder().slice(0, CONFIG.startCount);
  const stats = saved.stats || {};             // per letter: { seen, first, miss }
  let autoLevel = saved.hintLevel || 1;
  let recent = saved.recent || [];             // recent rounds: true = found on the first try
  let roundsSinceUnlock = saved.roundsSinceUnlock || 0;

  buildClouds();
  layout();
  addEventListener('resize', layout);
  persist();
  setTimeout(newRound, 600);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  // (function declarations, so they can be used by the setup code above)
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
  function unique(arr) { return arr.filter((x, i) => arr.indexOf(x) === i); }
  function nameOf(L) { return CONFIG.letterNames[L] || L; }
  function phraseOf(L) { return CONFIG.words[L].phrase || `${nameOf(L)} for ${CONFIG.words[L].word}!`; }

  /** Her name's letters first, then the rest of the alphabet. */
  function letterOrder() {
    const name = BG.name().toUpperCase().replace(/[^A-Z]/g, '');
    return unique(name.split('').concat(ALPHABET));
  }
  /** Letters the parent typed in the panel, if any. */
  function customLetters() {
    const s = String(BG.setting('letters', '') || '').toUpperCase().replace(/[^A-Z]/g, '');
    return unique(s.split(''));
  }
  function activeLetters() {
    const custom = customLetters();
    return custom.length ? custom : active;
  }
  function hintLevel() {
    return BG.difficulty() || autoLevel;
  }
  function persist() {
    BG.save(undefined, { active, stats, hintLevel: autoLevel, recent: recent.slice(-12), roundsSinceUnlock });
  }
  function letterOf(code, key) {
    if (/^[a-z]$/i.test(key)) return key.toUpperCase();
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    return null;
  }
  /** Same color for each letter as in Keyboard Fireworks, a little darker so it shows on white. */
  function colorsFor(L) {
    const hue = Math.round((ALPHABET.indexOf(L) * 137.508) % 360);
    const light = hue > 35 && hue < 100 ? 40 : 52;
    return { main: `hsl(${hue}, 85%, ${light}%)`, soft: `hsl(${hue}, 90%, 92%)` };
  }
  function bunnySay(text) { return bunny.say(text); }
  function bunnyDo(name) { bunny.act(name); }

  /* ------------------------------------------------------------------------
   * Layout: bunny and card fill the space above the keyboard
   * ---------------------------------------------------------------------- */
  function buildClouds() {
    const box = document.getElementById('clouds');
    for (let i = 0; i < 5; i++) {
      const c = document.createElement('i');
      c.className = 'cloud';
      const t = 80 + Math.random() * 60;
      c.style.cssText = `--w:${(8 + Math.random() * 10).toFixed(1)}vw;--t:${t.toFixed(0)}s;--d:${(-Math.random() * t).toFixed(0)}s;` +
        `top:${(2 + Math.random() * 30).toFixed(1)}vh`;
      box.appendChild(c);
    }
  }

  function layout() {
    kb.layout();
    const kbTop = kbEl.getBoundingClientRect().top;
    const top = 70;
    const avail = Math.max(180, kbTop - top - 16);
    let cardH = avail * 0.88;
    let cardW = cardH * 1.25;
    let bunnyH = avail * 0.95;
    let bunnyW = bunnyH * (220 / 320);
    let gap = Math.max(16, innerWidth * 0.03);
    const total = cardW + bunnyW + gap;
    const maxW = innerWidth * 0.94;
    if (total > maxW) {
      const k = maxW / total;
      cardH *= k; cardW *= k; bunnyH *= k; bunnyW *= k; gap *= k;
    }
    stage.style.top = top + 'px';
    stage.style.height = avail + 'px';
    stage.style.setProperty('--gap', Math.round(gap) + 'px');
    stage.style.setProperty('--card-w', Math.round(cardW) + 'px');
    stage.style.setProperty('--card-h', Math.round(cardH) + 'px');
    stage.style.setProperty('--bunny-w', Math.round(bunnyW) + 'px');
    stage.style.setProperty('--bunny-h', Math.round(bunnyH) + 'px');
  }

  /* ------------------------------------------------------------------------
   * Rounds
   * ---------------------------------------------------------------------- */
  /** Letters she finds hard (and brand-new ones) come up more often. Never the same twice in a row. */
  function pickTarget() {
    let pool = activeLetters();
    if (pool.length > 1) pool = pool.filter(L => L !== lastTarget);
    const weights = pool.map(L => {
      const s = stats[L] || { seen: 0, first: 0, miss: 0 };
      const newBonus = s.seen < 2 ? 1 : 0;
      const struggle = Math.min(3, (s.miss * 1.5) / (s.seen + 1));
      return 1 + newBonus + struggle;
    });
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  function newRound() {
    if (!running) return;
    kb.clearHints();
    BG.hidePointer();
    target = pickTarget();
    lastTarget = target;
    missesThisRound = 0;
    showCard(target);
    accepting = true;
    askForLetter();
    scheduleHint();
  }

  function showCard(L) {
    const c = colorsFor(L);
    const w = CONFIG.words[L];
    card.style.setProperty('--c', c.main);
    card.style.setProperty('--soft', c.soft);
    letterEl.textContent = L;
    pictureEl.textContent = w.emoji;
    revealEl.textContent = w.emoji;
    card.classList.remove('found', 'enter');
    void card.offsetWidth;
    card.classList.add('enter');
  }

  function askForLetter() {
    bunnySay(`Can you find the letter ${nameOf(target)}? ${phraseOf(target)}`);
  }

  function scheduleHint() {
    clearTimeout(hintTimer);
    if (!accepting || !target) return;
    const delay = CONFIG.hintDelayMs[hintLevel()];
    if (delay === 0) kb.hint('Key' + target);
    else if (delay) hintTimer = setTimeout(() => { if (accepting) kb.hint('Key' + target); }, delay);
  }

  function pressLetter(L) {
    if (!accepting) { kb.light('Key' + L, '#b8bed6'); return; }
    if (L === target) found();
    else wrong(L);
  }

  function found() {
    accepting = false;
    clearTimeout(hintTimer);
    kb.clearHints();
    BG.hidePointer();
    kb.light('Key' + target, colorsFor(target).main, 900);
    record(target, missesThisRound === 0);

    card.classList.add('found');
    bunnyDo('hop');
    const r = card.getBoundingClientRect();
    BG.confetti(r.left + r.width / 2, r.top + r.height / 2, 100);
    BG.sfx.tada();
    let cheer = pick(CONFIG.cheers);
    const name = BG.name();
    if (name && Math.random() < 0.3) cheer = cheer.replace(/!$/, `, ${name}!`);
    Promise.all([bunnySay(`${cheer} ${phraseOf(target)}`), wait(2400)]).then(() => {
      if (!running) return;
      if (!maybeUnlock()) newRound();
    });
  }

  function wrong(L) {
    missesThisRound++;
    const s = stats[target] || (stats[target] = { seen: 0, first: 0, miss: 0 });
    s.miss++;
    kb.light('Key' + L, '#b8bed6');
    BG.wiggle(card);
    bunnyDo('think');
    BG.sfx.oops();
    // show the letter she pressed, softly
    oopsEl.textContent = L;
    oopsEl.classList.remove('show');
    void oopsEl.offsetWidth;
    oopsEl.classList.add('show');
    // glow the right key and point at it
    kb.hint('Key' + target);
    BG.pointAt(kb.keys['Key' + target]);
    const now = performance.now();
    if (now - lastWrongTalk > CONFIG.wrongTalkGapMs) {
      lastWrongTalk = now;
      bunnySay(`That's ${AN.has(L) ? 'an' : 'a'} ${nameOf(L)}! Let's find ${nameOf(target)}.`);
    }
  }

  function record(L, firstTry) {
    const s = stats[L] || (stats[L] = { seen: 0, first: 0, miss: 0 });
    s.seen++;
    if (firstTry) s.first++;
    recent.push(firstTry);
    recent = recent.slice(-12);
    roundsSinceUnlock++;
    if (firstTry) { streak++; missStreak = 0; } else { streak = 0; missStreak++; }
    // Hints fade as she gets good, and come back if she's finding it hard.
    if (!BG.difficulty()) {
      if (streak >= CONFIG.levelUpStreak && autoLevel < 3) { autoLevel++; streak = 0; }
      if (missStreak >= 3 && autoLevel > 1) { autoLevel--; missStreak = 0; }
    }
    persist();
  }

  /** New letters when she knows the current ones. Returns true if it unlocked (and started the next round itself). */
  function maybeUnlock() {
    if (customLetters().length) return false;
    const remaining = letterOrder().filter(L => active.indexOf(L) < 0);
    if (!remaining.length || roundsSinceUnlock < CONFIG.unlockAfterRounds) return false;
    const last = recent.slice(-CONFIG.unlockAfterRounds);
    if (last.filter(Boolean).length / last.length < CONFIG.unlockAccuracy) return false;

    const added = remaining.slice(0, active.length < 10 ? 2 : 3);
    active = active.concat(added);
    roundsSinceUnlock = 0;
    persist();
    BG.awardSticker();
    BG.confetti(innerWidth * 0.3, innerHeight * 0.4, 80);
    setTimeout(() => BG.confetti(innerWidth * 0.7, innerHeight * 0.4, 80), 300);
    BG.sfx.tada();
    added.forEach(L => kb.hint('Key' + L));
    bunnyDo('hop');
    const names = added.map(nameOf);
    const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    Promise.all([bunnySay(`Wow! You know so many letters! New letters: ${list}!`), wait(3000)]).then(() => {
      kb.clearHints();
      newRound();
    });
    return true;
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat) return;
    const L = letterOf(e.code || '', e.key || '');
    if (L) { pressLetter(L); return; }
    otherKey(e.code || '');
  });

  function otherKey(code) {
    kb.light(code, '#b8bed6');
    if (code === 'Space') { bunnyDo('hop'); BG.sfx.boing(); return; }
    if (code === 'Enter' && accepting) { askForLetter(); return; } // Enter repeats the question
    BG.beep(pick(['C5', 'E5', 'G5']), 0.15, { type: 'sine', volume: 0.12 });
  }

  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    // clicking a key on the screen keyboard works like pressing it
    const keyEl = BG.nearest(e.clientX, e.clientY, Object.values(kb.keys), 6);
    if (keyEl) {
      const code = keyEl.dataset.code;
      const L = letterOf(code, '');
      if (L) pressLetter(L); else otherKey(code);
      return;
    }
    // the card: hear the question again
    if (BG.nearest(e.clientX, e.clientY, [card], 20)) {
      if (accepting) { BG.sfx.pop(); askForLetter(); }
      return;
    }
    // the bunny giggles
    if (BG.nearest(e.clientX, e.clientY, [bunnyEl], 10)) {
      bunnyDo('hop');
      BG.sfx.boing();
      bunnySay(pick(CONFIG.bunnyGiggles));
      return;
    }
    BG.confetti(e.clientX, e.clientY, 10);
    BG.sfx.twinkle();
  });

  /* ------------------------------------------------------------------------
   * Idle: Bunny asks again and the key glows with a pointing hand
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (!accepting || !target) return;
    kb.hint('Key' + target);
    BG.pointAt(kb.keys['Key' + target]);
    bunnySay(`Can you find ${nameOf(target)}? Look, it's shining!`);
  }
})();
