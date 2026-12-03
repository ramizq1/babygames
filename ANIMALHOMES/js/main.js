/* ==========================================================================
   Animal Homes: drag and drop (or click the animal, then click its home).
   The voice says "Help the cow go home!". When the cow reaches the barn it
   moos. A wrong home is no problem: the animal hops back and the right home glows.
   Level 1: 2 animals, their 2 homes, the right home glows straight away.
   Level 2: 3 animals. Level 3: 3 animals and an extra home.
   Level 4: colors ("Put the red ball in the red box!").
   Level 5: shapes ("Put the star in the star box!").
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    animals: [
      { id: 'cow', emoji: '🐄', name: 'cow', home: 'barn', homeName: 'barn', sound: 'cow', says: 'Moo!' },
      { id: 'fish', emoji: '🐟', name: 'fish', home: 'pond', homeName: 'pond', sound: 'fish', says: 'Blub blub!' },
      { id: 'bird', emoji: '🐦', name: 'bird', home: 'nest', homeName: 'nest', sound: 'bird', says: 'Tweet tweet!' },
      { id: 'dog', emoji: '🐶', name: 'dog', home: 'doghouse', homeName: 'doghouse', sound: 'dog', says: 'Woof woof!' },
      { id: 'bee', emoji: '🐝', name: 'bee', home: 'hive', homeName: 'beehive', sound: 'bee', says: 'Buzz buzz!' },
      { id: 'pig', emoji: '🐷', name: 'pig', home: 'mud', homeName: 'mud puddle', sound: 'pig', says: 'Oink oink!' },
      { id: 'rabbit', emoji: '🐰', name: 'bunny', home: 'burrow', homeName: 'burrow', sound: 'rabbit', says: 'Hop hop!' },
      { id: 'cat', emoji: '🐱', name: 'cat', home: 'basket', homeName: 'basket', sound: 'cat', says: 'Meow!' },
    ],
    colors: [
      { name: 'red', hex: '#ef233c', dark: '#a4161a' },
      { name: 'blue', hex: '#3a86ff', dark: '#1d4ed8' },
      { name: 'yellow', hex: '#ffc300', dark: '#c99700' },
      { name: 'green', hex: '#2ec27e', dark: '#1a7f4e' },
    ],
    shapes: [
      { id: 'circle', thing: 'ball' }, { id: 'square', thing: 'block' }, { id: 'triangle', thing: 'triangle' },
      { id: 'star', thing: 'star' }, { id: 'heart', thing: 'heart' },
    ],
    levels: [
      null,
      { kind: 'animals', pairs: 2, extraHomes: 0, hintAtOnce: true },
      { kind: 'animals', pairs: 3, extraHomes: 0 },
      { kind: 'animals', pairs: 3, extraHomes: 1 },
      { kind: 'colors', groups: 3, items: 4 },
      { kind: 'shapes', groups: 3, items: 4 },
    ],
    roundsToLevelUp: 2,  // rounds in a row with at most 1 slip
    magnet: 90,          // px: dropping this close to a home counts
    cheers: ['Yay!', 'Hooray!', 'You did it!', 'Great job!'],
  };

  // Homes and boxes, drawn as pictures (viewBox 0 0 200 160)
  const HOMES = {
    barn: '<path d="M20 70 100 18 180 70v80H20z" fill="#e63946"/><path d="M10 74 100 14l90 60" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><rect x="70" y="88" width="60" height="62" fill="#fff"/><path d="M74 92l52 54M126 92l-52 54" stroke="#e63946" stroke-width="7"/><rect x="88" y="44" width="24" height="22" rx="4" fill="#fff"/>',
    pond: '<ellipse cx="100" cy="105" rx="92" ry="48" fill="#4cc9f0"/><ellipse cx="100" cy="100" rx="78" ry="36" fill="#7fdbff"/><path d="M50 98q15-8 30 0M115 112q15-8 30 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="150" cy="90" rx="22" ry="10" fill="#57cc99"/><path d="M28 72q4-30 10 0M42 72q6-36 12 0" stroke="#2d6a4f" stroke-width="5" fill="none" stroke-linecap="round"/>',
    nest: '<path d="M24 80h152q-6 60-76 60T24 80z" fill="#a0522d"/><ellipse cx="72" cy="74" rx="18" ry="22" fill="#fff8e7"/><ellipse cx="100" cy="68" rx="18" ry="22" fill="#e0f2ff"/><ellipse cx="128" cy="74" rx="18" ry="22" fill="#fff8e7"/><path d="M20 84h160" stroke="#8b4513" stroke-width="14" stroke-linecap="round"/><path d="M34 102q30 10 66 0t66 0M46 120q27 8 54 0t54 0" stroke="#c97b47" stroke-width="5" fill="none" stroke-linecap="round"/>',
    doghouse: '<path d="M30 70 100 20l70 50v80H30z" fill="#3a86ff"/><path d="M20 76 100 16l80 60" fill="none" stroke="#ff9f1c" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/><path d="M72 150v-40a28 28 0 0 1 56 0v40z" fill="#1d3557"/><rect x="84" y="54" width="32" height="14" rx="7" fill="#fff"/>',
    hive: '<path d="M100 14c-38 0-62 30-62 66v54a10 10 0 0 0 10 10h104a10 10 0 0 0 10-10V80c0-36-24-66-62-66z" fill="#ffc300"/><path d="M42 60h116M38 90h124M40 118h120" stroke="#e09f00" stroke-width="7" stroke-linecap="round"/><ellipse cx="100" cy="124" rx="16" ry="13" fill="#5c3d00"/>',
    mud: '<path d="M22 84V40M62 80V36M138 80V36M178 84V40M14 52h172M14 70h172" stroke="#d4a373" stroke-width="7" stroke-linecap="round"/><ellipse cx="100" cy="114" rx="90" ry="38" fill="#8b5a2b"/><ellipse cx="96" cy="108" rx="70" ry="24" fill="#a0693a"/><circle cx="70" cy="104" r="6" fill="#c08552"/><circle cx="122" cy="112" r="8" fill="#c08552"/><circle cx="142" cy="100" r="4" fill="#c08552"/>',
    burrow: '<path d="M8 150q20-110 92-110t92 110z" fill="#7cc46d"/><path d="M62 150v-26a38 38 0 0 1 76 0v26z" fill="#4a2c17"/><path d="M40 72l-6-14M60 56l-2-14M150 68l8-12" stroke="#2d6a4f" stroke-width="5" stroke-linecap="round"/>',
    basket: '<ellipse cx="100" cy="86" rx="84" ry="28" fill="#ff8fab"/><path d="M16 86q4 62 84 62t84-62" fill="#d4a373"/><path d="M30 104q70 24 140 0M40 124q60 20 120 0" stroke="#b07d4f" stroke-width="5" fill="none"/><ellipse cx="100" cy="86" rx="84" ry="28" fill="none" stroke="#b07d4f" stroke-width="8"/>',
  };
  // Shapes (viewBox 0 0 100 100)
  const SHAPES = {
    circle: c => `<circle cx="50" cy="50" r="42" fill="${c}"/>`,
    square: c => `<rect x="10" y="10" width="80" height="80" rx="12" fill="${c}"/>`,
    triangle: c => `<path d="M50 8 94 88H6z" fill="${c}" stroke="${c}" stroke-width="8" stroke-linejoin="round"/>`,
    star: c => `<path d="M50 6 61.8 35.8 93.7 37.8 69 58.2 77 89.2 50 72 23 89.2 31 58.2 6.3 37.8 38.2 35.8z" fill="${c}" stroke="${c}" stroke-width="5" stroke-linejoin="round"/>`,
    heart: c => `<path d="M50 88C10 60 6 34 22 20s30-6 28 10c-2-16 12-24 28-10s12 40-28 68z" fill="${c}"/>`,
  };
  function boxSvg(fill, dark, shapeId) {
    const shape = shapeId ? `<g transform="translate(62 70) scale(.76)" opacity=".9">${SHAPES[shapeId]('none').replace('fill="none"', 'fill="none" stroke="#3b3f63" stroke-width="9" stroke-dasharray="14 10"')}</g>` : '';
    return `<path d="M18 58h164l-15 92H33z" fill="${fill}"/><path d="M18 58h164" stroke="${dark}" stroke-width="12" stroke-linecap="round"/><path d="M40 78h120" stroke="rgba(255,255,255,.35)" stroke-width="8" stroke-linecap="round"/>${shape}`;
  }

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const itemsEl = document.getElementById('items');
  const targetsEl = document.getElementById('targets');
  const play = document.getElementById('play');

  let running = true;
  let items = [];      // { el, match, label, data, placed }
  let targets = [];    // { el, match, label, residents }
  let asked = null;    // the item the voice asked for
  let selected = null; // click-click: the picked-up item
  let drag = null;     // { item, sx, sy, moved }
  let slips = 0;
  let busy = false;

  BG.init({
    game: 'ANIMALHOMES',
    maxLevel: 5,
    onDifficulty: () => newRound(),
    onIdle,
    onSessionEnd: () => { running = false; },
  });

  const saved = BG.load();
  let level = saved.level || 1;
  let goodRounds = saved.goodRounds || 0;

  buildClouds();
  addEventListener('resize', layout);
  setTimeout(newRound, 400);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) { return arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]); }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
  function cfg() { return CONFIG.levels[BG.difficulty() || level]; }
  function persist() { BG.save(undefined, { level, goodRounds }); }

  function buildClouds() {
    const box = document.getElementById('clouds');
    for (let i = 0; i < 4; i++) {
      const c = document.createElement('i');
      c.className = 'cloud';
      const t = 80 + Math.random() * 60;
      c.style.cssText = `--w:${(8 + Math.random() * 10).toFixed(1)}vw;--t:${t.toFixed(0)}s;--d:${(-Math.random() * t).toFixed(0)}s;` +
        `top:${(2 + Math.random() * 20).toFixed(1)}vh`;
      box.appendChild(c);
    }
  }

  function layout() {
    const nItems = Math.max(1, items.length);
    const nTargets = Math.max(1, targets.length);
    const s = Math.floor(Math.min(160, (innerWidth * 0.86) / (nItems * 1.5), innerHeight * 0.24));
    const t = Math.floor(Math.min(230, (innerWidth * 0.9) / (nTargets * 1.25), innerHeight * 0.34));
    play.style.setProperty('--s', s + 'px');
    play.style.setProperty('--t', t + 'px');
    play.style.setProperty('--gap', Math.round(Math.max(s * 0.5, 24)) + 'px');
    play.style.setProperty('--items-top', Math.round(Math.max(110, innerHeight * 0.17)) + 'px');
    play.style.setProperty('--targets-top', Math.round(innerHeight * 0.9 - t) + 'px');
  }

  /* ------------------------------------------------------------------------
   * Rounds
   * ---------------------------------------------------------------------- */
  function newRound() {
    if (!running) return;
    busy = false;
    slips = 0;
    selected = null;
    drag = null;
    asked = null;
    itemsEl.innerHTML = '';
    targetsEl.innerHTML = '';
    items = [];
    targets = [];
    const c = cfg();

    if (c.kind === 'animals') {
      const chosen = shuffle(CONFIG.animals).slice(0, c.pairs);
      const extra = shuffle(CONFIG.animals.filter(a => chosen.indexOf(a) < 0)).slice(0, c.extraHomes);
      chosen.forEach(a => addItem(a.emoji, a.home, a.name, a));
      shuffle(chosen.concat(extra)).forEach(a => addTarget(`<svg viewBox="0 0 200 160">${HOMES[a.home]}</svg>`, a.home, a.homeName));
    } else if (c.kind === 'colors') {
      const cols = shuffle(CONFIG.colors).slice(0, c.groups);
      const list = cols.concat(shuffle(cols).slice(0, c.items - cols.length));
      shuffle(list).forEach(col => {
        const sh = pick(CONFIG.shapes.slice(0, 2)); // balls and blocks
        addItem(`<svg viewBox="0 0 100 100">${SHAPES[sh.id](col.hex)}</svg>`, col.name, `${col.name} ${sh.thing}`, { color: col, shape: sh }, true);
      });
      shuffle(cols).forEach(col => addTarget(`<svg viewBox="0 0 200 160">${boxSvg(col.hex, col.dark)}</svg>`, col.name, `${col.name} box`));
    } else {
      const shs = shuffle(CONFIG.shapes).slice(0, c.groups);
      const list = shs.concat(shuffle(shs).slice(0, c.items - shs.length));
      shuffle(list).forEach(sh => {
        const col = pick(CONFIG.colors);
        addItem(`<svg viewBox="0 0 100 100">${SHAPES[sh.id](col.hex)}</svg>`, sh.id, sh.id, { color: col, shape: sh }, true);
      });
      shuffle(shs).forEach(sh => addTarget(`<svg viewBox="0 0 200 160">${boxSvg('#fff6e0', '#e0c9a6', sh.id)}</svg>`, sh.id, `${sh.id} box`));
    }
    layout();
    setTimeout(askNext, 700);
  }

  function addItem(content, match, label, data, isHtml) {
    const el = document.createElement('div');
    el.className = 'item';
    if (isHtml) el.innerHTML = content; else el.textContent = content;
    el.style.animationDelay = (items.length * 0.1) + 's';
    itemsEl.appendChild(el);
    items.push({ el, match, label, data, placed: false, dx: 0, dy: 0 });
  }
  function addTarget(svg, match, label) {
    const el = document.createElement('div');
    el.className = 'target';
    el.innerHTML = svg + '<div class="residents"></div>';
    targetsEl.appendChild(el);
    targets.push({ el, match, label, residents: el.querySelector('.residents') });
  }
  function targetFor(item) { return targets.find(t => t.match === item.match); }

  /** The voice asks for one thing (the one it asked before, if it's still waiting). */
  function askNext() {
    if (!running) return;
    const left = items.filter(i => !i.placed);
    if (!left.length) return;
    if (!asked || asked.placed) asked = pick(left);
    items.forEach(i => i.el.classList.toggle('asked', i === asked));
    targets.forEach(t => BG.glow(t.el, false));
    if (cfg().hintAtOnce) BG.glow(targetFor(asked).el, true);
    BG.speak(requestText(asked));
  }
  function requestText(item) {
    const k = cfg().kind;
    if (k === 'animals') return `Help the ${item.data.name} go home!`;
    if (k === 'colors') return `Put the ${item.label} in the ${item.data.color.name} box!`;
    return `Put the ${item.label} in the ${item.label} box!`;
  }

  /* ------------------------------------------------------------------------
   * Placing
   * ---------------------------------------------------------------------- */
  function tryPlace(item, target) {
    if (item.placed || busy) return;
    if (target.match === item.match) placeItem(item, target);
    else wrongPlace(item, target);
  }

  function placeItem(item, target) {
    busy = true;
    deselect();
    item.placed = true;
    item.el.classList.remove('asked');
    BG.glow(target.el, false);
    BG.hidePointer();
    // fly into the home
    const r = item.el.getBoundingClientRect();
    const tr = target.el.getBoundingClientRect();
    const cx = r.left + r.width / 2 - item.dx;
    const cy = r.top + r.height / 2 - item.dy;
    const dx = tr.left + tr.width / 2 - cx;
    const dy = tr.top + tr.height * 0.65 - cy;
    item.el.classList.add('lifted', 'moving');
    item.el.style.transform = `translate(${dx}px, ${dy}px) scale(.4)`;
    setTimeout(() => {
      item.el.classList.add('placed');
      item.el.classList.remove('moving');
      const res = document.createElement('span');
      res.className = 'happy';
      if (cfg().kind === 'animals') res.textContent = item.data.emoji;
      else res.innerHTML = item.el.innerHTML;
      target.residents.appendChild(res);
      BG.confetti(tr.left + tr.width / 2, tr.top + tr.height / 2, 40);
      celebratePlace(item);
    }, 420);
  }

  function celebratePlace(item) {
    let text;
    if (cfg().kind === 'animals') {
      BG.animalSound(item.data.sound);
      text = `${item.data.says} The ${item.data.name} is home!`;
    } else {
      BG.sfx.tada();
      text = cfg().kind === 'colors' ? `Yes! ${item.data.color.name}!` : `Yes! The ${item.label}!`;
    }
    const delay = cfg().kind === 'animals' ? 900 : 300;
    setTimeout(() => {
      Promise.all([Promise.race([BG.speak(text), wait(4000)]), wait(900)]).then(() => {
        busy = false;
        if (items.every(i => i.placed)) roundDone();
        else askNext();
      });
    }, delay);
  }

  function wrongPlace(item, target) {
    slips++;
    returnItem(item);
    target.el.classList.remove('bump');
    void target.el.offsetWidth;
    target.el.classList.add('bump');
    BG.sfx.oops();
    const right = targetFor(item);
    BG.glow(right.el, true);
    BG.pointAt(right.el, 4000);
    const k = cfg().kind;
    const text = k === 'animals' ? `Oops! The ${item.data.name} lives in the ${item.data.homeName}!`
      : k === 'colors' ? `That's the ${target.label}. Find the ${item.data.color.name} box!`
        : `That's the ${target.label}. Find the ${item.label} box!`;
    BG.speak(text);
  }

  function returnItem(item) {
    item.el.classList.add('moving');
    item.el.style.transform = '';
    item.dx = 0;
    item.dy = 0;
    setTimeout(() => item.el.classList.remove('moving', 'lifted'), 420);
  }

  async function roundDone() {
    busy = true;
    BG.sfx.tada();
    BG.confetti();
    const k = cfg().kind;
    await Promise.race([BG.speak(k === 'animals' ? `${pick(CONFIG.cheers)} Everyone is home!` : `${pick(CONFIG.cheers)} All tidy!`), wait(4500)]);
    if (!running) return;
    // move up when ready, or quietly make it easier
    if (!BG.difficulty()) {
      if (slips <= 1) goodRounds++; else goodRounds = 0;
      if (goodRounds >= CONFIG.roundsToLevelUp && level < 5) {
        level++;
        goodRounds = 0;
        BG.awardSticker();
        BG.confetti();
      } else if (slips >= 4 && level > 1) {
        level--;
        goodRounds = 0;
      }
      persist();
    }
    await wait(800);
    newRound();
  }

  /* ------------------------------------------------------------------------
   * Input: drag and drop, or click the thing and then its home
   * ---------------------------------------------------------------------- */
  function select(item) {
    deselect();
    selected = item;
    item.el.classList.add('selected');
    if (cfg().kind === 'animals') {
      BG.animalSound(item.data.sound);
      BG.speak(`${item.data.name}! Where does the ${item.data.name} live?`);
    } else {
      BG.sfx.pop();
      BG.speak(`The ${item.label}! Where does it go?`);
    }
  }
  function deselect() {
    if (selected) selected.el.classList.remove('selected');
    selected = null;
  }
  function hoverTargets(x, y) {
    const t = BG.nearest(x, y, targets.map(t2 => t2.el), CONFIG.magnet);
    targets.forEach(t2 => t2.el.classList.toggle('hover', t2.el === t));
    return t ? targets.find(t2 => t2.el === t) : null;
  }

  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0 || busy) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    const x = e.clientX;
    const y = e.clientY;
    const itemEl = BG.nearest(x, y, items.filter(i => !i.placed).map(i => i.el), 30);
    if (itemEl) {
      const item = items.find(i => i.el === itemEl);
      drag = { item, sx: x, sy: y, moved: false };
      item.el.classList.add('lifted');
      BG.beep('G5', 0.1, { type: 'sine', volume: 0.15 });
      return;
    }
    const tEl = BG.nearest(x, y, targets.map(t => t.el), 30);
    if (tEl) {
      const target = targets.find(t => t.el === tEl);
      if (selected) { const it = selected; deselect(); tryPlace(it, target); return; }
      target.el.classList.remove('bump');
      void target.el.offsetWidth;
      target.el.classList.add('bump');
      BG.speak(`The ${target.label}!`);
      return;
    }
    deselect();
    BG.confetti(x, y, 10);
    BG.sfx.twinkle();
  });

  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) > 12) {
      drag.moved = true;
      deselect();
    }
    if (drag.moved) {
      drag.item.dx = dx;
      drag.item.dy = dy;
      drag.item.el.style.transform = `translate(${dx}px, ${dy}px) scale(1.15)`;
      hoverTargets(e.clientX, e.clientY);
    }
  });

  addEventListener('pointerup', e => {
    if (!drag) return;
    const { item, moved } = drag;
    drag = null;
    targets.forEach(t => t.el.classList.remove('hover'));
    if (!moved) { item.el.classList.remove('lifted'); select(item); return; }
    const target = hoverTargets(e.clientX, e.clientY);
    targets.forEach(t => t.el.classList.remove('hover'));
    if (target) tryPlace(item, target); else returnItem(item);
  });

  // Keys: the animal she's asked about wiggles and makes its noise; Space repeats the question.
  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat || !asked || asked.placed) return;
    if (e.code === 'Space' || e.key === 'Enter') { BG.speak(requestText(asked)); return; }
    BG.wiggle(asked.el);
    if (cfg().kind === 'animals') BG.animalSound(asked.data.sound); else BG.sfx.pop();
  });

  /* ------------------------------------------------------------------------
   * Idle: ask again and show where it goes
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (busy || !asked || asked.placed) return;
    BG.glow(targetFor(asked).el, true);
    BG.pointAt(asked.el, 4000);
    BG.speak(requestText(asked));
  }
})();
