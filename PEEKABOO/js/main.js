/* ==========================================================================
   Peekaboo Cards: matching with clicks.
   Level 1: 2 pairs face up (just find the two that match).
   Level 2: 2 pairs face down. Level 3: 3 pairs. Level 4: 4 pairs.
   Click a card and it flips with a "pop" showing an animal. A matching pair
   dances and the animal makes its noise. A mismatch flips back gently, with
   no penalty. Arrow keys + Enter/Space work too (keyboard practice).
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    animals: [
      { emoji: '🐶', name: 'dog', many: 'dogs', sound: 'dog', says: 'Woof woof!', soft: '#ffe8cc' },
      { emoji: '🐱', name: 'cat', many: 'cats', sound: 'cat', says: 'Meow!', soft: '#ffe3ec' },
      { emoji: '🐮', name: 'cow', many: 'cows', sound: 'cow', says: 'Moo!', soft: '#e8f5e9' },
      { emoji: '🐷', name: 'pig', many: 'pigs', sound: 'pig', says: 'Oink oink!', soft: '#ffe0ea' },
      { emoji: '🦆', name: 'duck', many: 'ducks', sound: 'duck', says: 'Quack quack!', soft: '#fff7cc' },
      { emoji: '🐸', name: 'frog', many: 'frogs', sound: 'frog', says: 'Ribbit!', soft: '#e3f9d9' },
      { emoji: '🦁', name: 'lion', many: 'lions', sound: 'lion', says: 'Roar!', soft: '#fff0d6' },
      { emoji: '🐑', name: 'sheep', many: 'sheep', sound: 'sheep', says: 'Baa!', soft: '#eef1f8' },
      { emoji: '🐴', name: 'horse', many: 'horses', sound: 'horse', says: 'Neigh!', soft: '#f3e6da' },
      { emoji: '🐔', name: 'chicken', many: 'chickens', sound: 'chicken', says: 'Cluck cluck!', soft: '#fff3e0' },
      { emoji: '🦉', name: 'owl', many: 'owls', sound: 'owl', says: 'Hoo hoo!', soft: '#ece3d9' },
      { emoji: '🐵', name: 'monkey', many: 'monkeys', sound: 'monkey', says: 'Ooh ooh aah aah!', soft: '#f6e7d7' },
      { emoji: '🐘', name: 'elephant', many: 'elephants', sound: 'elephant', says: 'Toot!', soft: '#e6ecf5' },
      { emoji: '🐟', name: 'fish', many: 'fish', sound: 'fish', says: 'Blub blub!', soft: '#ddf3ff' },
    ],
    levels: [null, { pairs: 2, faceUp: true }, { pairs: 2 }, { pairs: 3 }, { pairs: 4 }],
    roundsToLevelUp: 2,
    flipBackMs: 1300,       // how long a mismatch stays up before flipping back
    backEmoji: '🙈',        // peekaboo!
    cheers: ['Yay! You found them all!', 'Hooray! All the pairs!', 'Wow! Great matching!'],
  };

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const board = document.getElementById('board');
  let running = true;
  let cards = [];          // { el, animal, up, matched }
  let open = [];           // face-down mode: cards turned up this turn
  let selected = null;     // face-up mode: the first card picked
  let focusIdx = 0;        // keyboard highlight
  let cols = 2;
  let busy = false;
  let flipBackTimer = null;
  let roundsAtLevel = 0;

  BG.init({
    game: 'PEEKABOO',
    maxLevel: 4,
    onDifficulty: () => newRound(),
    onIdle,
    onSessionEnd: () => { running = false; },
  });

  const saved = BG.load();
  let level = saved.level || 1;
  roundsAtLevel = saved.roundsAtLevel || 0;

  addEventListener('resize', layout);
  setTimeout(newRound, 400);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) { return arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]); }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
  function cfg() { return CONFIG.levels[BG.difficulty() || level]; }
  function persist() { BG.save(undefined, { level, roundsAtLevel }); }
  function flipSound(up) {
    if (up) BG.beep(500, 0.12, { type: 'sine', slideTo: 1000, volume: 0.3 });
    else BG.beep(700, 0.18, { type: 'sine', slideTo: 350, volume: 0.15 });
  }

  function layout() {
    const n = Math.max(cards.length, 4);
    cols = n <= 4 ? (innerWidth > innerHeight * 1.2 ? 4 : 2) : n === 6 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    const top = 110;
    const h = innerHeight - top - 30;
    const gap = Math.round(Math.min(32, innerWidth * 0.025));
    let cw = Math.min(220, (innerWidth * 0.9 - gap * (cols - 1)) / cols, ((h - gap * (rows - 1)) / rows) / 1.25);
    cw = Math.floor(Math.max(110, cw));
    board.style.setProperty('--cols', cols);
    board.style.setProperty('--cw', cw + 'px');
    board.style.setProperty('--ch', Math.round(cw * 1.25) + 'px');
    board.style.setProperty('--gap', gap + 'px');
    board.style.setProperty('--top', top + 'px');
    board.style.setProperty('--h', h + 'px');
  }

  /* ------------------------------------------------------------------------
   * Rounds
   * ---------------------------------------------------------------------- */
  function newRound() {
    if (!running) return;
    clearTimeout(flipBackTimer);
    busy = false;
    open = [];
    selected = null;
    board.innerHTML = '';
    const c = cfg();
    const animals = shuffle(CONFIG.animals).slice(0, c.pairs);
    cards = shuffle(animals.concat(animals)).map((animal, i) => {
      const el = document.createElement('div');
      el.className = 'card' + (c.faceUp ? ' up' : '');
      el.style.animationDelay = (i * 0.08) + 's';
      el.style.setProperty('--soft', animal.soft);
      el.innerHTML = `<div class="card-inner"><div class="face back">${CONFIG.backEmoji}</div>` +
        `<div class="face front"><span class="pic">${animal.emoji}</span></div></div>`;
      el.setAttribute('aria-label', 'card');
      board.appendChild(el);
      return { el, animal, up: !!c.faceUp, matched: false };
    });
    focusIdx = 0;
    showFocus(false);
    layout();
    setTimeout(() => BG.speak(c.faceUp ? 'Find two that match!' : 'Peekaboo! Click a card to peek!'), 600);
  }

  function showFocus(on) {
    cards.forEach((c, i) => c.el.classList.toggle('focus', on && i === focusIdx));
  }

  /** A card was clicked or chosen with the keyboard. */
  function choose(i) {
    const card = cards[i];
    if (!card || card.matched || busy) return;
    focusIdx = i;
    if (cfg().faceUp) chooseFaceUp(card);
    else chooseFaceDown(card);
  }

  // Level 1: everything is face up; pick one, then its twin.
  function chooseFaceUp(card) {
    if (!selected) {
      selected = card;
      card.el.classList.add('selected');
      BG.animalSound(card.animal.sound);
      BG.speak(`${card.animal.name}! Find the other ${card.animal.name}!`);
      return;
    }
    if (card === selected) { // tap again to put it down
      card.el.classList.remove('selected');
      selected = null;
      BG.sfx.pop();
      return;
    }
    if (card.animal === selected.animal) {
      const first = selected;
      selected = null;
      first.el.classList.remove('selected');
      matchFound(first, card);
    } else {
      card.el.classList.remove('nope');
      void card.el.offsetWidth;
      card.el.classList.add('nope');
      BG.sfx.oops();
      BG.speak(`That's a ${card.animal.name}. Find the other ${selected.animal.name}!`);
      const twin = cards.find(c => c !== selected && c.animal === selected.animal);
      if (twin) BG.pointAt(twin.el, 3000);
    }
  }

  // Levels 2+: face down; peek at two, keep them if they match.
  function chooseFaceDown(card) {
    if (card.up) { // already showing: say its name again
      BG.animalSound(card.animal.sound);
      return;
    }
    if (open.length === 2) flipBack(); // she's quick: turn the last two down now
    card.up = true;
    card.el.classList.add('up');
    flipSound(true);
    open.push(card);
    BG.speak(card.animal.name + '!');
    if (open.length === 2) {
      const [a, b] = open;
      if (a.animal === b.animal) {
        open = [];
        setTimeout(() => matchFound(a, b), 450);
      } else {
        flipBackTimer = setTimeout(flipBack, CONFIG.flipBackMs);
      }
    }
  }

  function flipBack() {
    clearTimeout(flipBackTimer);
    open.forEach(c => { c.up = false; c.el.classList.remove('up'); });
    if (open.length) flipSound(false);
    open = [];
  }

  function matchFound(a, b) {
    a.matched = b.matched = true;
    a.up = b.up = true;
    [a, b].forEach(c => c.el.classList.add('matched', 'up'));
    BG.animalSound(a.animal.sound);
    const r1 = a.el.getBoundingClientRect();
    const r2 = b.el.getBoundingClientRect();
    BG.confetti((r1.left + r1.right) / 2, (r1.top + r1.bottom) / 2, 40);
    BG.confetti((r2.left + r2.right) / 2, (r2.top + r2.bottom) / 2, 40);
    setTimeout(() => BG.speak(`Two ${a.animal.many}! ${a.animal.says}`), 700);
    if (cards.every(c => c.matched)) {
      busy = true;
      setTimeout(roundDone, 2600);
    } else {
      setTimeout(() => [a, b].forEach(c => c.el.classList.add('done')), 2600);
    }
  }

  async function roundDone() {
    BG.sfx.tada();
    BG.confetti();
    await Promise.race([BG.speak(pick(CONFIG.cheers)), wait(4000)]);
    if (!running) return;
    if (!BG.difficulty()) {
      roundsAtLevel++;
      if (roundsAtLevel >= CONFIG.roundsToLevelUp && level < 4) {
        level++;
        roundsAtLevel = 0;
        BG.awardSticker();
      }
      persist();
    }
    await wait(700);
    newRound();
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    const el = BG.nearest(e.clientX, e.clientY, cards.map(c => c.el), 20);
    if (el) { showFocus(false); choose(cards.findIndex(c => c.el === el)); return; }
    BG.confetti(e.clientX, e.clientY, 10);
    BG.sfx.twinkle();
  });

  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat || !cards.length) return;
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
    if (moves[e.key] !== undefined) {
      const next = focusIdx + moves[e.key];
      if (next >= 0 && next < cards.length) {
        focusIdx = next;
        BG.beep(['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'][next % 8], 0.15, { type: 'triangle', volume: 0.18 });
      } else {
        BG.wiggle(cards[focusIdx].el);
      }
      showFocus(true);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') { showFocus(true); choose(focusIdx); return; }
    // other keys: the highlighted card wiggles
    showFocus(true);
    BG.wiggle(cards[focusIdx].el);
    BG.beep('G5', 0.12, { type: 'sine', volume: 0.12 });
  });

  /* ------------------------------------------------------------------------
   * Idle: Peep points at a card to try
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (busy) return;
    if (cfg().faceUp) {
      if (selected) {
        const twin = cards.find(c => c !== selected && c.animal === selected.animal);
        BG.buddySay(`Find the other ${selected.animal.name}!`, twin && twin.el);
      } else {
        const c = cards.find(x => !x.matched);
        if (c) BG.buddySay(`Find two ${c.animal.many}!`, c.el);
      }
      return;
    }
    const c = pick(cards.filter(x => !x.matched && !x.up));
    if (c) BG.buddySay('Click a card to peek!', c.el);
  }
})();
