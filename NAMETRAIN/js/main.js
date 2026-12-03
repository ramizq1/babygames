/* ==========================================================================
   My Name Train: spelling her name.
   A train with one empty car per letter of her name. The voice says each
   letter and shows it big; she presses the key and the letter flies into its
   car. When every car is full the train toots, the voice spells the word and
   says it, and the train rolls away. A new train arrives with the next word.
   Level 1: her name (set "Child's name" in the parent panel).
   Level 2: Mom, Dad and other family or pet names (parent panel list).
   Level 3: simple words with a picture (CAT, DOG, SUN...).
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    letterNames: {
      A: 'Ay', B: 'Bee', C: 'See', D: 'Dee', E: 'Ee', F: 'Eff', G: 'Jee', H: 'Aitch', I: 'Eye',
      J: 'Jay', K: 'Kay', L: 'Ell', M: 'Em', N: 'En', O: 'Oh', P: 'Pee', Q: 'Cue', R: 'Are',
      S: 'Ess', T: 'Tee', U: 'You', V: 'Vee', W: 'Double you', X: 'Ex', Y: 'Why', Z: 'Zee',
    },
    simpleWords: [
      { text: 'Cat', picture: '🐱' }, { text: 'Dog', picture: '🐶' }, { text: 'Sun', picture: '☀️' },
      { text: 'Bus', picture: '🚌' }, { text: 'Cow', picture: '🐮' }, { text: 'Pig', picture: '🐷' },
      { text: 'Hat', picture: '👒' }, { text: 'Bed', picture: '🛏️' }, { text: 'Fox', picture: '🦊' },
      { text: 'Bee', picture: '🐝' }, { text: 'Egg', picture: '🥚' }, { text: 'Car', picture: '🚗' },
      { text: 'Owl', picture: '🦉' }, { text: 'Ant', picture: '🐜' }, { text: 'Cup', picture: '☕' },
      { text: 'Hen', picture: '🐔' },
    ],
    familyDefault: 'Mom, Dad',
    // pictures for family words (anything else gets a heart)
    familyPictures: {
      MOM: '👩', MUM: '👩', MOMMY: '👩', MUMMY: '👩', MAMA: '👩', AMMA: '👩', AMMI: '👩',
      DAD: '👨', DADDY: '👨', PAPA: '👨', ABBA: '👨', ABBU: '👨', BABA: '👨',
      GRANDMA: '👵', GRANNY: '👵', NANA: '👵', NANI: '👵', DADI: '👵',
      GRANDPA: '👴', NANU: '👴', DADU: '👴', BABY: '👶',
    },
    namePicture: '⭐',
    otherPicture: '💖',
    nameRoundsBeforeFamily: 3,   // level 1 -> 2 after spelling her name 3 times
    familyRoundsBeforeWords: 4,  // level 2 -> 3 after 4 family words
    stickerEvery: 3,             // a star sticker every 3 words
    maxLetters: 10,              // longer words are cut to fit the screen
    hintDelayMs: [null, 0, 5000, null], // key glow: at once, after 5 s, or only when needed
    levelUpStreak: 6,            // letters found first try in a row before hints fade one step
    praise: ['Yes!', 'Good!', 'Yay!', 'Super!'],
    wrongTalkGapMs: 1800,
    carColors: ['#ff4d6d', '#ff9f1c', '#f4b400', '#2ec27e', '#3a86ff', '#9b5de5', '#ff70a6'],
  };
  const AN = new Set(['A', 'E', 'F', 'H', 'I', 'L', 'M', 'N', 'O', 'R', 'S', 'X']); // "an M", "a B"
  const DING_NOTES = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6'];

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const bigLetter = document.getElementById('bigLetter');
  const pictureEl = document.getElementById('picture');
  const track = document.getElementById('track');
  const trainWrap = document.getElementById('trainWrap');
  const train = document.getElementById('train');
  const carsEl = document.getElementById('cars');
  const engine = document.getElementById('engine');
  const kbEl = document.getElementById('keyboard');

  let running = true;
  let current = null;          // { text, letters, picture, kind }
  let carEls = [];
  let idx = 0;                 // which letter she is finding
  let accepting = false;
  let missesThisLetter = 0;
  let hintTimer = null;
  let lastWrongTalk = 0;
  let lastText = '';
  let moving = false;
  let streak = 0;
  let missStreak = 0;

  BG.init({
    game: 'NAMETRAIN',
    maxLevel: 3, // 1 her name, 2 family words, 3 simple words
    extraSettings: [
      { key: 'family', label: 'Family and pet names for level 2 (separate with commas)', type: 'text', value: CONFIG.familyDefault },
    ],
    onDifficulty: () => { if (!moving) startWord(); },
    onIdle,
    onSessionEnd: () => { running = false; accepting = false; },
  });

  const kb = BG.keyboard(kbEl, { heightShare: 0.28 });
  const saved = BG.load();
  let level = saved.level || 1;
  let hintLevel = saved.hintLevel || 1;
  const counts = Object.assign({ name: 0, family: 0, words: 0, total: 0 }, saved.counts);

  buildClouds();
  addEventListener('resize', layout);
  setInterval(puffTick, 400);
  setTimeout(startWord, 400);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
  function nameOf(L) { return CONFIG.letterNames[L] || L; }
  function carColor(i) { return CONFIG.carColors[i % CONFIG.carColors.length]; }
  function persist() { BG.save(undefined, { level, hintLevel, counts }); }
  function letterOf(code, key) {
    if (/^[a-z]$/i.test(key)) return key.toUpperCase();
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    return null;
  }
  /** The engine bounces while the voice talks. */
  function say(text) {
    return BG.speak(text, {
      onstart: () => { engine.classList.remove('talk'); void engine.offsetWidth; engine.classList.add('talk'); },
    });
  }
  function toot() {
    [0, 0.42].forEach(d => {
      BG.beep(523, 0.36, { type: 'sawtooth', volume: 0.05, delay: d });
      BG.beep(659, 0.36, { type: 'sawtooth', volume: 0.05, delay: d });
      BG.beep(784, 0.36, { type: 'triangle', volume: 0.08, delay: d });
    });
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
   * Choosing words
   * ---------------------------------------------------------------------- */
  function familyList() {
    return String(BG.setting('family', CONFIG.familyDefault) || '')
      .split(',').map(s => s.trim()).filter(s => /[a-z]/i.test(s)).slice(0, 12);
  }
  function makeWord(text, picture, kind) {
    const letters = text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CONFIG.maxLetters).split('');
    return { text, letters, picture, kind };
  }
  function familyWord(text) {
    const key = text.toUpperCase().replace(/[^A-Z]/g, '');
    return makeWord(text, CONFIG.familyPictures[key] || CONFIG.otherPicture, 'family');
  }
  function pickWord() {
    const name = BG.name();
    const family = familyList();
    let lvl = BG.difficulty() || level;
    if (lvl === 1 && !name) lvl = 2;        // no name set yet: start with family words
    if (lvl === 2 && !family.length) lvl = 3;
    const n = counts.total;
    if (lvl === 1) return makeWord(name, CONFIG.namePicture, 'name');
    if (lvl === 2) {
      if (name && n % 3 === 2) return makeWord(name, CONFIG.namePicture, 'name'); // her name now and then
      const options = family.filter(t => t !== lastText);
      return familyWord(pick(options.length ? options : family));
    }
    if (n % 4 === 3) { // keep the name and family words fresh
      if (name && (n % 8 === 7 || !family.length)) return makeWord(name, CONFIG.namePicture, 'name');
      if (family.length) return familyWord(pick(family));
    }
    const options = CONFIG.simpleWords.filter(w => w.text !== lastText);
    const w = pick(options);
    return makeWord(w.text, w.picture, 'words');
  }

  /* ------------------------------------------------------------------------
   * Layout
   * ---------------------------------------------------------------------- */
  function layout() {
    kb.layout();
    const kbTop = kbEl.getBoundingClientRect().top;
    const n = Math.max(1, current ? current.letters.length : 4);
    const gap = 10;
    const railY = kbTop - 34;
    const letterTop = 84;
    const minLetterArea = 150;
    // cars fit the width; the train never squeezes the big letter too much
    let carW = Math.min(130, (innerWidth * 0.94 - gap * (n + 1)) / (n + 1.7));
    const maxTrainH = railY - letterTop - minLetterArea - 16;
    carW = Math.max(36, Math.min(carW, maxTrainH / 1.36));
    const carH = carW * 1.05;
    const engineW = carW * 1.7;
    const trainH = Math.max(carH, engineW * 0.8);
    trainWrap.style.setProperty('--car-w', carW + 'px');
    trainWrap.style.setProperty('--car-h', carH + 'px');
    trainWrap.style.setProperty('--engine-w', engineW + 'px');
    trainWrap.style.setProperty('--gap', gap + 'px');
    trainWrap.style.top = (railY - trainH) + 'px';
    trainWrap.style.height = trainH + 'px';
    trainWrap.style.alignItems = 'flex-end';
    track.style.top = (railY - 2) + 'px';
    // the big letter fills the space above the train
    const area = railY - trainH - 20 - letterTop;
    const size = Math.max(90, Math.min(230, area * 0.95));
    document.body.style.setProperty('--bl-size', size + 'px');
    document.body.style.setProperty('--bl-top', (letterTop + (area - size) / 2) + 'px');
    document.body.style.setProperty('--pic-top', (letterTop + (area - size * 0.6) / 2) + 'px');
  }

  /* ------------------------------------------------------------------------
   * The train arriving and leaving
   * ---------------------------------------------------------------------- */
  function buildCars() {
    carsEl.innerHTML = '';
    carEls = current.letters.map((L, i) => {
      const car = document.createElement('div');
      car.className = 'car';
      car.style.setProperty('--c', carColor(i));
      car.innerHTML = `<div class="car-body"><span class="slot ghost">${L}</span></div><div class="wheels"><i></i><i></i></div>`;
      carsEl.appendChild(car);
      return car;
    });
  }

  let chugTimer = null;
  function setMoving(on) {
    moving = on;
    train.classList.toggle('moving', on);
    clearInterval(chugTimer);
    if (on) {
      let k = 0;
      chugTimer = setInterval(() => { BG.beep(k++ % 2 ? 70 : 90, 0.07, { type: 'square', volume: 0.04 }); }, 260);
    }
  }
  function trainArrive() {
    train.getAnimations().forEach(a => a.cancel());
    setMoving(true);
    train.animate([{ transform: 'translateX(-130vw)' }, { transform: 'translateX(0)' }],
      { duration: 2000, easing: 'cubic-bezier(.25,.8,.35,1)', fill: 'forwards' });
    setTimeout(() => setMoving(false), 2000);
  }
  function trainDepart() {
    setMoving(true);
    train.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(130vw)' }],
      { duration: 2800, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' });
    setTimeout(() => setMoving(false), 2800);
  }
  let puffCount = 0;
  function puffTick() {
    puffCount++;
    if (!moving && puffCount % 4) return; // slow puffs when standing, fast when moving
    const r = engine.getBoundingClientRect();
    if (r.right < 0 || r.left > innerWidth) return;
    const p = document.createElement('div');
    p.className = 'puff';
    p.style.left = (r.left + r.width * 0.7) + 'px';
    p.style.top = (r.top + r.height * 0.02) + 'px';
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 1900);
  }

  /* ------------------------------------------------------------------------
   * Spelling
   * ---------------------------------------------------------------------- */
  function startWord() {
    if (!running) return;
    current = pickWord();
    lastText = current.text;
    idx = 0;
    accepting = false;
    clearTimeout(hintTimer);
    kb.clearHints();
    BG.hidePointer();
    buildCars();
    layout();
    hideBigLetter();
    pictureEl.textContent = current.picture;
    pictureEl.classList.add('show');
    trainArrive();
    setTimeout(() => { toot(); askLetter(true); }, 2100);
  }

  function showBigLetter(L, color) {
    bigLetter.textContent = L;
    bigLetter.style.setProperty('--c', color);
    bigLetter.classList.remove('show', 'wiggle');
    void bigLetter.offsetWidth;
    bigLetter.classList.add('show');
  }
  function hideBigLetter() {
    bigLetter.classList.remove('show', 'wiggle');
  }

  function askLetter(first) {
    if (!running) return;
    const L = current.letters[idx];
    missesThisLetter = 0;
    carEls.forEach((c, i) => c.classList.toggle('current', i === idx));
    showBigLetter(L, carColor(idx));
    accepting = true;
    say(first ? `Let's spell ${current.text}! Find ${nameOf(L)}!` : `${pick(CONFIG.praise)} Find ${nameOf(L)}!`);
    scheduleHint();
  }

  function scheduleHint() {
    clearTimeout(hintTimer);
    if (!accepting) return;
    const code = 'Key' + current.letters[idx];
    const delay = CONFIG.hintDelayMs[hintLevel];
    if (delay === 0) kb.hint(code);
    else if (delay) hintTimer = setTimeout(() => { if (accepting) kb.hint(code); }, delay);
  }

  function pressLetter(L) {
    if (!accepting) { kb.light('Key' + L, '#b8bed6'); return; }
    if (L === current.letters[idx]) loadLetter();
    else wrong(L);
  }

  function loadLetter() {
    accepting = false;
    clearTimeout(hintTimer);
    kb.clearHints();
    BG.hidePointer();
    const L = current.letters[idx];
    const car = carEls[idx];
    const color = carColor(idx);
    kb.light('Key' + L, color, 700);
    record(missesThisLetter === 0);
    flyLetter(L, color, car.querySelector('.slot'));
    hideBigLetter();
    setTimeout(() => {
      car.querySelector('.slot').classList.remove('ghost');
      car.classList.remove('current');
      car.classList.add('filled');
      BG.beep(DING_NOTES[idx % DING_NOTES.length], 0.3, { type: 'triangle', volume: 0.3 });
      BG.beep(110, 0.1, { type: 'square', volume: 0.05 }); // clunk
      idx++;
      if (idx < current.letters.length) askLetter(false);
      else wordDone();
    }, 480);
  }

  function flyLetter(L, color, toEl) {
    const from = bigLetter.getBoundingClientRect();
    const to = toEl.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const fly = document.createElement('div');
    fly.className = 'flying';
    fly.textContent = L;
    fly.style.setProperty('--c', color);
    fly.style.left = from.left + 'px';
    fly.style.top = from.top + 'px';
    document.body.appendChild(fly);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scale = Math.max(0.15, (to.height / from.height) * 0.85);
    fly.animate([{ transform: 'translate(0, 0) scale(1)' }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }],
      { duration: 460, easing: 'cubic-bezier(.5,0,.5,1)', fill: 'forwards' });
    setTimeout(() => fly.remove(), 480);
  }

  function wrong(L) {
    missesThisLetter++;
    const target = current.letters[idx];
    kb.light('Key' + L, '#b8bed6');
    bigLetter.classList.remove('wiggle');
    void bigLetter.offsetWidth;
    bigLetter.classList.add('wiggle');
    setTimeout(() => bigLetter.classList.remove('wiggle'), 520);
    BG.sfx.oops();
    kb.hint('Key' + target);
    BG.pointAt(kb.keys['Key' + target]);
    const now = performance.now();
    if (now - lastWrongTalk > CONFIG.wrongTalkGapMs) {
      lastWrongTalk = now;
      say(`That's ${AN.has(L) ? 'an' : 'a'} ${nameOf(L)}! Find ${nameOf(target)}.`);
    }
  }

  /** Hints fade as she gets good, and come back if it's hard. */
  function record(firstTry) {
    if (firstTry) { streak++; missStreak = 0; } else { streak = 0; missStreak++; }
    if (streak >= CONFIG.levelUpStreak && hintLevel < 3) { hintLevel++; streak = 0; }
    if (missStreak >= 3 && hintLevel > 1) { hintLevel--; missStreak = 0; }
    persist();
  }

  async function wordDone() {
    accepting = false;
    toot();
    const r = train.getBoundingClientRect();
    BG.confetti(r.left + r.width / 2, r.top, 80);
    // spell it, lighting each car as its letter is said
    for (let i = 0; i < carEls.length; i++) {
      if (!running) return;
      carEls[i].classList.add('shine');
      await Promise.race([BG.speak(nameOf(current.letters[i]) + '.'), wait(1400)]);
      carEls[i].classList.remove('shine');
    }
    if (!running) return;
    BG.sfx.tada();
    BG.confetti(r.left + r.width / 2, r.top, 100);
    const finale = current.kind === 'name' ? `${current.text}! That's your name! Hooray!` : `${current.text}! Hooray!`;
    await Promise.race([say(finale), wait(4000)]);
    if (!running) return;
    // count it, move up a level when ready, maybe a sticker
    counts.total++;
    counts[current.kind]++;
    if (!BG.difficulty()) {
      if (level === 1 && counts.name >= CONFIG.nameRoundsBeforeFamily) level = 2;
      else if (level === 2 && counts.family >= CONFIG.familyRoundsBeforeWords) level = 3;
    }
    if (counts.total % CONFIG.stickerEvery === 0) BG.awardSticker();
    persist();
    toot();
    pictureEl.classList.remove('show');
    trainDepart();
    await wait(2900);
    startWord();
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
    if (code === 'Space') { toot(); engine.classList.remove('talk'); void engine.offsetWidth; engine.classList.add('talk'); return; }
    if (code === 'Enter' && accepting) { say(`Find ${nameOf(current.letters[idx])}!`); return; }
    BG.beep(pick(['C5', 'E5', 'G5']), 0.15, { type: 'sine', volume: 0.12 });
  }

  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    const x = e.clientX;
    const y = e.clientY;
    const keyEl = BG.nearest(x, y, Object.values(kb.keys), 6);
    if (keyEl) {
      const code = keyEl.dataset.code;
      const L = letterOf(code, '');
      if (L) pressLetter(L); else otherKey(code);
      return;
    }
    if (BG.nearest(x, y, [engine], 10)) { toot(); say('Choo choo!'); return; }
    const car = BG.nearest(x, y, carEls, 4);
    if (car && car.classList.contains('filled')) {
      car.classList.add('shine');
      setTimeout(() => car.classList.remove('shine'), 500);
      say(nameOf(current.letters[carEls.indexOf(car)]));
      return;
    }
    if (accepting && BG.nearest(x, y, [bigLetter], 20)) { say(`Find ${nameOf(current.letters[idx])}!`); return; }
    BG.confetti(x, y, 10);
    BG.sfx.twinkle();
  });

  /* ------------------------------------------------------------------------
   * Idle: the key glows and a hand points at it
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (!accepting || !current) return;
    const L = current.letters[idx];
    kb.hint('Key' + L);
    BG.pointAt(kb.keys['Key' + L]);
    say(`Find ${nameOf(L)}! Look, it's shining!`);
  }
})();
