/* ==========================================================================
   Keyboard Fireworks: every key makes something happen.
   - Letters: a firework that bursts into the SHAPE of the letter, in the
     letter's own color and note; a card shows the letter and its picture and
     the voice says "Bee! buh! Bear!".
   - Numbers: that many rockets, each bursting into its count (1, 2, 3...).
   - Space: a huge rainbow burst. Enter: a star shower.
   - Arrow keys: comets streak across the sky that way.
   - Shift / Ctrl / Alt / Tab / Caps: sparkler fountains on that side.
   - Backspace / Delete: a gust of wind blows the sky clean.
   - Typing her name: a giant firework spelling her name.
   - Every 50 fireworks the sky changes: city, mountains, beach, outer space.
   - Scorecard: fireworks today, letters found, rainbows, comets...
   No goals and no levels: just joyful cause and effect.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    rainbowWords: ['Rainbow!', 'Wow! A rainbow!'],
    starWords: ['Stars!', 'Star shower!', 'Twinkle twinkle!'],
    cometWords: ['Whoosh!', 'A comet!', 'Zoom!'],
    greeting: 'Press any key to make fireworks!',
    milestoneEvery: 20,   // every 20 fireworks: a grand finale and a cheer
    sceneEvery: 50,       // every 50 fireworks: a new sky
    stickerAt: 40,        // fireworks in one visit for a star sticker
    speechGapMs: 450,     // when she mashes keys, talk at most this often (newest key wins)
    maxRockets: 16,
    maxParticles: 3200,
    shootingStarMs: [8000, 16000],
    burstStyles: ['peony', 'ring', 'willow', 'double', 'crossette', 'glitter', 'heart', 'star', 'smiley'],
    scoreStars: [10, 30, 60, 120, 200],   // fireworks for 1..5 stars on the scorecard
  };
  const D = BG.data;
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const SCALE = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const RAINBOW = ['#ff3b3b', '#ff9f1c', '#ffe14d', '#3ddc84', '#3a86ff', '#5e60ce', '#c77dff'];
  const STAR_COLORS = ['#fff6a8', '#ffffff', '#ffd1e6', '#bde7ff', '#ffe066'];

  const letterColor = L => D.letterColor(L, 63);
  const letterNote = i => SCALE[i % 7] + (3 + Math.floor(i / 7));
  const digitColor = d => `hsl(${(d * 36 + 200) % 360}, 95%, 65%)`;
  const digitNote = d => SCALE[d % 7] + (5 + Math.floor(d / 7));

  // Keys that aren't on the on-screen keyboard still get a sensible spot:
  // [fraction across, 0 = left .. 1 = right, row: -1 function keys .. 4 space row]
  const EXTRA_POS = {
    Escape: [0, -1], Backquote: [0, 0], Minus: [0.93, 0], Equal: [0.97, 0], Backspace: [1, 0],
    Tab: [0, 1], BracketLeft: [0.92, 1], BracketRight: [0.96, 1], Backslash: [1, 1],
    CapsLock: [0, 2], Semicolon: [0.84, 2], Quote: [0.88, 2],
    ShiftLeft: [0, 3], Comma: [0.7, 3], Period: [0.76, 3], Slash: [0.82, 3], ShiftRight: [0.95, 3],
    ControlLeft: [0, 4], MetaLeft: [0.07, 4], AltLeft: [0.14, 4], AltRight: [0.8, 4], ContextMenu: [0.85, 4], ControlRight: [0.9, 4],
    Delete: [1, -1], Home: [0.95, -1], End: [0.97, -1], PageUp: [0.98, 0], PageDown: [0.98, 1], Insert: [0.93, -1],
  };
  // Keys that make a sparkler fountain: [where across, color]
  const FOUNTAINS = {
    ShiftLeft: [0.06, '#7bdff2'], ShiftRight: [0.94, '#7bdff2'], ControlLeft: [0.04, '#ff9f1c'], ControlRight: [0.96, '#ff9f1c'],
    AltLeft: [0.16, '#c77dff'], AltRight: [0.84, '#c77dff'], MetaLeft: [0.1, '#3ddc84'], MetaRight: [0.9, '#3ddc84'],
    CapsLock: [0.05, '#ffe14d'], Tab: [0.05, '#ff70a6'], ContextMenu: [0.88, '#3ddc84'],
  };
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  /* ------------------------------------------------------------------------
   * Scenes: the sky changes as she plays (pictures drawn as SVG)
   * ---------------------------------------------------------------------- */
  function citySvg() {
    let s = '';
    let x = -10;
    while (x < 1010) {
      const w = 45 + Math.random() * 70;
      const h = 70 + Math.random() * 190;
      s += `<rect x="${x.toFixed(0)}" y="${(600 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="#141947"/>`;
      for (let wy = 600 - h + 14; wy < 588; wy += 24) {
        for (let wx = x + 9; wx < x + w - 12; wx += 17) {
          if (Math.random() < 0.33) {
            s += `<rect class="window" style="animation-delay:${(-Math.random() * 5).toFixed(1)}s" x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="8" height="11" rx="1.5" fill="#ffe08a"/>`;
          }
        }
      }
      x += w + 5;
    }
    return s;
  }
  const SCENES = [
    { id: 'city', sky: 'radial-gradient(ellipse at 50% 115%, #4a2f8f 0%, #1d2266 42%, #0b1033 100%)', svg: citySvg },
    {
      id: 'mountains', sky: 'linear-gradient(180deg, #08122e 0%, #16306a 60%, #2e4c8f 100%)',
      svg: () => '<defs><radialGradient id="moonGlow"><stop offset="0" stop-color="#fff7d1"/><stop offset=".55" stop-color="#ffeaa0"/><stop offset="1" stop-color="#ffeaa0" stop-opacity="0"/></radialGradient></defs>' +
        '<circle cx="820" cy="110" r="90" fill="url(#moonGlow)" opacity=".5"/><circle cx="820" cy="110" r="46" fill="#fff4c2"/>' +
        '<circle cx="806" cy="100" r="8" fill="#f0e2a0"/><circle cx="832" cy="124" r="6" fill="#f0e2a0"/>' +
        '<path d="M0 600V430L110 330 210 410 330 290 440 400 560 310 690 420 800 330 900 400 1000 340V600z" fill="#2a3577"/>' +
        '<path d="M310 310l20-20 22 24-14-4z M540 330l20-20 22 24-14-4z M780 350l20-20 22 24-14-4z" fill="#e8eeff" opacity=".85"/>' +
        '<path d="M0 600V490L140 420 260 480 400 400 520 470 650 410 800 480 920 430 1000 470V600z" fill="#18204f"/>',
    },
    {
      id: 'beach', sky: 'linear-gradient(180deg, #120c35 0%, #3b1f5e 55%, #8a3f7a 85%, #c76a8a 100%)',
      svg: () => '<circle cx="230" cy="150" r="44" fill="#fff4c2"/>' +
        '<rect x="0" y="440" width="1000" height="160" fill="#1b2a6b"/>' +
        '<g fill="#fff4c2"><rect class="shimmer" x="190" y="460" width="80" height="4" rx="2"/><rect class="shimmer" style="animation-delay:-1s" x="200" y="485" width="60" height="4" rx="2"/>' +
        '<rect class="shimmer" style="animation-delay:-2s" x="212" y="510" width="36" height="4" rx="2"/><rect class="shimmer" style="animation-delay:-1.5s" x="600" y="470" width="120" height="3" rx="2"/></g>' +
        '<path d="M0 600V560Q300 530 600 556T1000 548V600z" fill="#2a2145"/>' +
        '<path d="M860 560q-6-90 24-170" stroke="#1a1430" stroke-width="16" fill="none" stroke-linecap="round"/>' +
        '<path d="M884 392q-60-20-110 10 60-6 110-10zM884 392q50-40 110-26-60 6-110 26zM884 392q-20-50-80-60 50 20 80 60zM884 392q30-56 90-56-50 16-90 56zM884 392q-70 10-96 60 40-40 96-60z" fill="#1a1430"/>',
    },
    {
      id: 'space', sky: 'radial-gradient(ellipse at 30% 20%, #2a0f4f 0%, #0b0420 55%, #000008 100%)',
      svg: () => '<g class="planet"><circle cx="190" cy="430" r="80" fill="#ff9f6b"/><path d="M130 400q60-20 120 0M120 440q70 20 140 0" stroke="#e9764a" stroke-width="10" fill="none" stroke-linecap="round"/></g>' +
        '<ellipse cx="190" cy="430" rx="140" ry="26" fill="none" stroke="#ffd59e" stroke-width="8" opacity=".85" transform="rotate(-14 190 430)"/>' +
        '<circle cx="840" cy="170" r="38" fill="#7bdff2"/><circle cx="828" cy="160" r="9" fill="#bdf3ff"/>' +
        '<circle cx="640" cy="520" r="22" fill="#c77dff"/><circle cx="470" cy="120" r="12" fill="#ffe14d"/>',
    },
  ];

  /* ------------------------------------------------------------------------
   * Page elements and setup
   * ---------------------------------------------------------------------- */
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  const night = document.getElementById('night');
  const sceneEl = document.getElementById('scene');
  const card = document.getElementById('letterCard');
  const cardChar = card.querySelector('.lc-char');
  const cardPic = card.querySelector('.lc-pic');
  const kbEl = document.getElementById('keyboard');

  let W = 0, H = 0, S = 1;
  let running = true;
  let visitCount = 0;         // fireworks this visit
  let stickerGiven = false;
  let nameStickerGiven = false;
  let typed = '';             // recent letters, to spot her name
  let sceneIdx = 0;

  BG.init({
    game: 'KEYBOARDFIREWORKS',
    maxLevel: 0, // no levels in this game
    extraSettings: [
      { key: 'sounds', label: 'Say letter sounds too ("Bee! buh!")', type: 'checkbox', value: true },
      { key: 'words', label: 'Say a word for each letter ("Bear!")', type: 'checkbox', value: true },
      { key: 'keyboard', label: 'Show the on-screen keyboard', type: 'checkbox', value: true, onChange: v => { kbEl.style.display = v ? '' : 'none'; layout(); } },
      { key: 'placement', label: 'Where fireworks appear', type: 'select', value: 'keys',
        options: [{ value: 'keys', label: 'Where the key is on the keyboard' }, { value: 'random', label: 'Random spots' }] },
    ],
    onIdle,
    onSessionEnd: () => { running = false; },
  });

  BG.score.setup({
    icon: '🎆',
    unit: 'fireworks',
    stars: CONFIG.scoreStars,
    say: n => `You made ${n} fireworks today! Wow!`,
    card: scorecard,
  });

  // Shared on-screen keyboard. Enter shows a star (star shower), Space is a rainbow bar.
  const kb = BG.keyboard(kbEl, { labels: { Enter: '⭐' }, classes: { Enter: 'enter', Space: 'space' } });
  const keyEls = kb.keys;

  buildStars();
  if (!BG.setting('keyboard', true)) kbEl.style.display = 'none';
  sceneIdx = Math.floor((BG.score.today().score || 0) / CONFIG.sceneEvery) % SCENES.length;
  showScene(sceneIdx, false);
  layout();
  addEventListener('resize', layout);
  scheduleShootingStar();
  setTimeout(() => BG.buddySay(CONFIG.greeting, kbEl.style.display === 'none' ? null : kbEl), 900);

  function buildStars() {
    const box = document.getElementById('stars');
    for (let i = 0; i < 90; i++) {
      const s = document.createElement('i');
      s.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 70).toFixed(1)}%;` +
        `--s:${(1.5 + Math.random() * 3).toFixed(1)}px;--t:${(2 + Math.random() * 3).toFixed(1)}s;--d:${(-Math.random() * 4).toFixed(1)}s`;
      box.appendChild(s);
    }
  }

  function showScene(i, animate) {
    const sc = SCENES[i % SCENES.length];
    const apply = () => {
      night.style.setProperty('--sky', sc.sky);
      sceneEl.innerHTML = `<svg viewBox="0 0 1000 600" preserveAspectRatio="xMidYMax slice">${sc.svg()}</svg>`;
      sceneEl.classList.remove('fading');
    };
    if (!animate) { apply(); return; }
    sceneEl.classList.add('fading');
    setTimeout(apply, 1200);
  }

  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth;
    H = innerHeight;
    S = Math.max(0.7, Math.min(1.6, Math.min(W, H) / 700));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    kb.layout(); // keys fit the width and about 30% of the height
  }

  function skyBottom() {
    if (kbEl.style.display === 'none') return H * 0.92;
    return kbEl.getBoundingClientRect().top - 10;
  }

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

  // Speech: when she mashes keys, wait a moment and say only the newest one.
  let lastSpeak = 0;
  let speakTimer = null;
  function say(text) {
    clearTimeout(speakTimer);
    const wait = Math.max(0, lastSpeak + CONFIG.speechGapMs - performance.now());
    speakTimer = setTimeout(() => { lastSpeak = performance.now(); BG.speak(text); }, wait);
  }

  function showCard(text, color, pic) {
    cardChar.textContent = text;
    cardChar.style.setProperty('--c', color);
    cardPic.textContent = pic || '';
    card.classList.remove('show');
    void card.offsetWidth;
    card.classList.add('show');
  }

  /* ------------------------------------------------------------------------
   * Shapes for bursts: points in a box about 1 unit tall, centered on 0, 0
   * ---------------------------------------------------------------------- */
  const pointCache = {};
  /** Points that fill the shape of some text (a letter, a number, her name). */
  function textPoints(text, maxPts) {
    const key = text + '|' + maxPts;
    if (pointCache[key]) return pointCache[key];
    const h = 140;
    const c = document.createElement('canvas');
    let g = c.getContext('2d');
    const font = `900 ${h}px "Arial Rounded MT Bold", "Arial Black", "Segoe UI", sans-serif`;
    g.font = font;
    const w = Math.ceil(g.measureText(text).width) + 20;
    c.width = w;
    c.height = h + 20;
    g = c.getContext('2d');
    g.font = font;
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, (h + 20) / 2 + h * 0.04);
    const data = g.getImageData(0, 0, w, h + 20).data;
    let pts = [];
    for (let y = 0; y < h + 20; y += 4) {
      for (let x = 0; x < w; x += 4) {
        if (data[(y * w + x) * 4 + 3] > 140) pts.push([(x - w / 2) / h, (y - (h + 20) / 2) / h]);
      }
    }
    pts = shuffle(pts).slice(0, maxPts);
    pointCache[key] = pts;
    return pts;
  }
  function heartPoints(n) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      pts.push([(16 * Math.pow(Math.sin(t), 3)) / 34, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 34]);
    }
    return pts;
  }
  function starPoints(n) {
    const v = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.22 : 0.5;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      v.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 10;
      const a = v[Math.floor(t) % 10];
      const b = v[(Math.floor(t) + 1) % 10];
      const k = t - Math.floor(t);
      pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
    return pts;
  }
  function smileyPoints() {
    const pts = [];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; pts.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5]); }
    [[-0.17, -0.13], [0.17, -0.13]].forEach(([x, y]) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pts.push([x + Math.cos(a) * 0.04, y + Math.sin(a) * 0.05]); } });
    for (let i = 0; i <= 14; i++) { const a = Math.PI * (0.15 + 0.7 * (i / 14)); pts.push([Math.cos(a) * 0.28, 0.02 + Math.sin(a) * 0.24]); }
    return pts;
  }

  /* ------------------------------------------------------------------------
   * Fireworks engine (canvas)
   * ---------------------------------------------------------------------- */
  const rockets = [];
  const particles = [];
  const fountains = [];
  let looping = false;
  let lastT = 0;
  let quietFrames = 0;

  function wake() {
    if (looping || !running) return;
    looping = true;
    lastT = performance.now();
    requestAnimationFrame(frame);
  }
  function addParticle(p) {
    if (particles.length >= CONFIG.maxParticles) return;
    p.age = 0;
    p.size *= S;
    particles.push(p);
  }
  function boom() { BG.beep(110, 0.35, { type: 'sine', slideTo: 45, volume: 0.22 }); }
  function bell(note) {
    BG.beep(note, 0.55, { type: 'triangle', volume: 0.3 });
    BG.beep(note, 0.35, { type: 'sine', volume: 0.08, delay: 0.005 });
  }
  function crackle(times) {
    for (let k = 0; k < times; k++) {
      BG.synth({ noise: true, delay: 0.45 + k * 0.08 + Math.random() * 0.05, dur: 0.04, vol: 0.09, filter: { type: 'highpass', freqs: [[0, 3500]] } });
    }
  }

  /** Every firework counts on the scorecard (with a little icon flying to the pill). */
  function scored(x, y) {
    BG.score.add(1, x, y);
    visitCount++;
    if (visitCount % CONFIG.milestoneEvery === 0) setTimeout(grandFinale, 300);
    if (!stickerGiven && visitCount >= CONFIG.stickerAt) {
      stickerGiven = true;
      BG.awardSticker();
      setTimeout(() => { BG.confetti(); say('You got a star sticker!'); }, 900);
    }
    const today = BG.score.today().score;
    if (today % CONFIG.sceneEvery === 0) {
      sceneIdx = (sceneIdx + 1) % SCENES.length;
      BG.score.stat('skies');
      showScene(sceneIdx, true);
      setTimeout(() => say('Ooh! A new sky!'), 1300);
    }
  }

  /** A rocket rises to (spot) and then calls burstFn(x, y). */
  function launch(spot, burstFn) {
    if (rockets.length >= CONFIG.maxRockets) { burstFn(spot.x, spot.y); return; }
    rockets.push({ x0: spot.x + rand(-40, 40), y0: H + 10, tx: spot.x, ty: spot.y, x: spot.x, y: H + 10, t: 0, dur: rand(0.42, 0.62), burstFn });
    BG.beep(320, 0.4, { type: 'sine', slideTo: 900, volume: 0.04 }); // soft whistle
    wake();
  }

  /** Classic bursts (and heart / star / smiley shapes). */
  function burst(x, y, color, style) {
    style = style || pick(CONFIG.burstStyles);
    if (style === 'heart') { burstShape(x, y, heartPoints(70), 150 * S, () => color); return; }
    if (style === 'star') { burstShape(x, y, starPoints(70), 170 * S, () => color); return; }
    if (style === 'smiley') { burstShape(x, y, smileyPoints(), 160 * S, () => '#ffe14d'); return; }
    const n = style === 'ring' ? 54 : 72;
    for (let i = 0; i < n; i++) {
      const a = style === 'ring' ? (i / n) * Math.PI * 2 : rand(0, Math.PI * 2);
      const sp = (style === 'ring' ? 5 : rand(1.2, 6)) * S;
      const willow = style === 'willow';
      addParticle({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.9, 1.5) * (willow ? 1.7 : 1), size: rand(2, 3.6),
        color: Math.random() < 0.14 ? '#ffffff' : color,
        g: willow ? 0.045 : 0.07, drag: willow ? 0.972 : 0.962,
        twinkle: style === 'glitter' || Math.random() < 0.3,
        split: style === 'crossette' && i % 3 === 0,
      });
    }
    if (style === 'double') {
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2;
        addParticle({ x, y, vx: Math.cos(a) * 2.4 * S, vy: Math.sin(a) * 2.4 * S, life: 1.1, size: 2.4, color: '#ffffff', g: 0.05, drag: 0.962 });
      }
    }
    if (style === 'glitter') crackle(7);
    addParticle({ x, y, vx: 0, vy: 0, life: 0.28, size: 34, color, g: 0, drag: 1, flash: true });
    boom();
    wake();
  }

  /** Sparks fly out and settle into a shape (a letter, number, heart...), hold, then fall. */
  function burstShape(x, y, pts, size, colorOf) {
    pts.forEach((pt, i) => {
      addParticle({
        shape: true, sx: x, sy: y, x, y, tx: x + pt[0] * size, ty: y + pt[1] * size,
        life: 2.6, size: 2.7, color: colorOf(i, pt), vx: 0, vy: 0, g: 0.05, drag: 0.99, seed: i,
      });
    });
    for (let i = 0; i < 24; i++) { // a little ring of sparks for flair
      const a = (i / 24) * Math.PI * 2;
      addParticle({ x, y, vx: Math.cos(a) * 6 * S, vy: Math.sin(a) * 6 * S, life: 0.7, size: 2, color: '#ffffff', g: 0.03, drag: 0.94 });
    }
    addParticle({ x, y, vx: 0, vy: 0, life: 0.3, size: 40, color: '#fff', g: 0, drag: 1, flash: true });
    boom();
    wake();
  }

  function rainbowBurst() {
    const x = W / 2;
    const y = skyBottom() * 0.45;
    RAINBOW.forEach((color, k) => {
      const n = 60;
      const sp = (7.4 - k * 0.8) * S; // red on the outside, violet inside
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + k * 0.05;
        addParticle({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.9, size: 3.4, color, g: 0.022, drag: 0.972, twinkle: Math.random() < 0.25 });
      }
    });
    addParticle({ x, y, vx: 0, vy: 0, life: 0.4, size: 70, color: '#ffffff', g: 0, drag: 1, flash: true });
    ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => BG.beep(n, 0.5, { type: 'triangle', volume: 0.22, delay: i * 0.06 }));
    BG.sfx.whoosh();
    wake();
    scored(x, y);
  }

  function starShower() {
    const bottom = skyBottom();
    for (let i = 0; i < 42; i++) {
      addParticle({
        x: rand(W * 0.03, W * 0.97), y: -rand(10, bottom * 0.9),
        vx: rand(-0.4, 0.4), vy: rand(2.2, 3.6) * S, life: 6, size: rand(7, 13),
        color: pick(STAR_COLORS), g: 0.004, drag: 1, star: true, spin: rand(-0.06, 0.06), rot: rand(0, 6), floor: bottom,
      });
    }
    ['C7', 'A6', 'G6', 'E6', 'D6', 'C6', 'A5', 'G5'].forEach((n, i) => BG.beep(n, 0.3, { type: 'sine', volume: 0.12, delay: i * 0.07 }));
    wake();
    scored(W / 2, bottom * 0.3);
  }

  /** A comet streaking across the sky in a direction (dx, dy). */
  function comet(dx, dy, color, small) {
    const bottom = skyBottom();
    const speed = (small ? 13 : 10) * S;
    let x;
    let y;
    if (dx) { x = dx > 0 ? -30 : W + 30; y = rand(bottom * 0.12, bottom * 0.55); }
    else { x = rand(W * 0.2, W * 0.8); y = dy > 0 ? -30 : bottom; }
    addParticle({
      comet: true, x, y, vx: dx * speed + (dy ? rand(-2, 2) : 0), vy: dy * speed + (dx ? rand(-1.2, 1.2) : 0),
      life: 4, size: small ? 3 : 6, color, g: 0, drag: 1,
    });
    wake();
  }

  function fountain(fx, color) {
    fountains.push({ x: fx * W, until: performance.now() + 1400, color });
    BG.synth({ noise: true, dur: 1.3, vol: 0.06, attack: 0.1, filter: { type: 'bandpass', q: 1, freqs: [[0, 3000], [1.3, 6000]] } });
    wake();
  }

  /** Backspace: a gust of wind blows every spark away. */
  function wind() {
    particles.forEach(p => {
      if (p.shape) { p.shape = false; p.life = p.age + 1.2; }
      p.vx = (p.vx || 0) + rand(8, 13) * S;
      p.vy = (p.vy || 0) - rand(0, 2);
      p.drag = 0.985;
    });
    BG.sfx.whoosh();
    wake();
  }

  function grandFinale() {
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        const spot = randomSpot();
        const color = pick(RAINBOW);
        launch(spot, (x, y) => burst(x, y, color));
      }, i * 160);
    }
    setTimeout(() => { BG.sfx.tada(); say(`Wow! ${BG.score.today().score} fireworks! Hooray!`); }, 700);
  }

  /** Her name typed in order: a giant firework spelling it. */
  function nameFinale(name) {
    const word = name.toUpperCase().replace(/[^A-Z]/g, '');
    const bottom = skyBottom();
    const pts = textPoints(word, Math.min(520, 120 * word.length));
    const size = Math.min((W * 0.85) / Math.max(1, word.length * 0.75), bottom * 0.38);
    const x = W / 2;
    const y = Math.max(size * 0.6 + 30, bottom * 0.42);
    const colorAt = (i, pt) => `hsl(${Math.round(((pt[0] / (word.length * 0.4) + 0.5) * 300 + 360) % 360)}, 95%, 65%)`;
    for (let i = 0; i < 4; i++) setTimeout(() => launch(randomSpot(), (bx, by) => burst(bx, by, pick(RAINBOW), 'peony')), i * 200);
    setTimeout(() => {
      launch({ x, y }, (bx, by) => burstShape(bx, by, pts, size, colorAt));
      BG.sfx.tada();
    }, 500);
    BG.score.stat('names');
    BG.score.add(5);
    if (!nameStickerGiven) { nameStickerGiven = true; BG.awardSticker(); }
    const spelled = word.split('').map(L => D.letterNames[L]).join('! ');
    setTimeout(() => { clearTimeout(speakTimer); BG.speak(`${spelled}! ${name}! That's your name!`); }, 900);
  }

  /* ------------------------------------------------------------------------
   * Where fireworks go: left keys on the left, top row high, bottom row low
   * ---------------------------------------------------------------------- */
  function randomSpot() {
    const bottom = skyBottom();
    return { x: rand(W * 0.1, W * 0.9), y: rand(bottom * 0.2, bottom * 0.65) };
  }
  function spotFor(code) {
    if (BG.setting('placement', 'keys') === 'random') return randomSpot();
    let fx;
    let row;
    const onScreen = kb.position(code) || (/^Numpad[0-9]$/.test(code) ? kb.position('Digit' + code.slice(-1)) : null);
    if (onScreen) { fx = onScreen.fx; row = onScreen.row; }
    else if (EXTRA_POS[code]) { fx = EXTRA_POS[code][0]; row = EXTRA_POS[code][1]; }
    else if (/^F\d+$/.test(code)) { fx = (Number(code.slice(1)) - 0.5) / 12; row = -1; }
    else return randomSpot();
    const bottom = skyBottom();
    return {
      x: W * 0.1 + fx * W * 0.8 + rand(-W * 0.025, W * 0.025),
      y: Math.max(bottom * 0.2, bottom * (0.24 + row * 0.12) + rand(-bottom * 0.04, bottom * 0.04)),
    };
  }

  /* ------------------------------------------------------------------------
   * Shooting stars now and then (just for beauty)
   * ---------------------------------------------------------------------- */
  function scheduleShootingStar() {
    setTimeout(() => {
      if (running && !BG.isPaused() && !document.hidden) comet(Math.random() < 0.5 ? 1 : -1, 0, '#ffffff', true);
      if (running) scheduleShootingStar();
    }, rand(CONFIG.shootingStarMs[0], CONFIG.shootingStarMs[1]));
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  addEventListener('keydown', e => {
    if (BG.isPaused() || e.repeat) return;
    handleKey(e.code || '', e.key || '');
  });

  // Click: press an on-screen key, or make a sparkle anywhere else.
  addEventListener('pointerdown', e => {
    if (BG.isPaused() || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute, .bg-score')) return;
    const keyEl = kbEl.style.display === 'none' ? null : BG.nearest(e.clientX, e.clientY, Object.values(keyEls), 6);
    if (keyEl) {
      const code = keyEl.dataset.code;
      handleKey(code, kb.keyChar(code));
      return;
    }
    sparkle(e.clientX, e.clientY);
    BG.sfx.twinkle();
  });

  // A soft glitter trail behind the star cursor.
  let lastTrail = 0;
  addEventListener('pointermove', e => {
    if (BG.isPaused() || e.pointerType === 'touch') return;
    const now = performance.now();
    if (now - lastTrail < 30) return;
    lastTrail = now;
    addParticle({ x: e.clientX, y: e.clientY, vx: rand(-0.6, 0.6), vy: rand(0.2, 1.2), life: 0.55, size: rand(1.5, 2.8), color: pick(RAINBOW), g: 0.02, drag: 0.98 });
    wake();
  });

  function sparkle(x, y) {
    for (let i = 0; i < 22; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(1, 3.6) * S;
      addParticle({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.4, 0.75), size: rand(1.8, 3), color: pick(RAINBOW.concat(STAR_COLORS)), g: 0.03, drag: 0.95 });
    }
    wake();
  }

  function handleKey(code, key) {
    const letter = /^[a-z]$/i.test(key) ? key.toUpperCase() : (/^Key[A-Z]$/.test(code) ? code.slice(3) : null);
    const digit = /^[0-9]$/.test(key) ? Number(key) : (/^(Digit|Numpad)[0-9]$/.test(code) ? Number(code.slice(-1)) : null);

    if (code === 'Space' || key === ' ') {
      kb.light('Space', '#ff9f1c');
      rainbowBurst();
      BG.score.stat('rainbows');
      say(pick(CONFIG.rainbowWords));
    } else if (code === 'Enter' || code === 'NumpadEnter' || key === 'Enter') {
      kb.light('Enter', '#ffe066');
      starShower();
      BG.score.stat('starShowers');
      say(pick(CONFIG.starWords));
    } else if (letter) {
      pressLetter(letter);
    } else if (digit != null) {
      pressNumber(digit);
    } else if (ARROWS[code]) {
      const [dx, dy] = ARROWS[code];
      const color = pick(RAINBOW);
      comet(dx, dy, color, false);
      BG.synth({ noise: true, dur: 0.9, vol: 0.12, filter: { type: 'bandpass', q: 2, freqs: [[0, 800], [0.9, 3000]] } });
      BG.score.stat('comets');
      scored(W / 2, skyBottom() * 0.4);
      say(pick(CONFIG.cometWords));
    } else if (FOUNTAINS[code]) {
      fountain(FOUNTAINS[code][0], FOUNTAINS[code][1]);
      BG.score.stat('fountains');
      scored(FOUNTAINS[code][0] * W, skyBottom() * 0.7);
    } else if (code === 'Backspace' || code === 'Delete') {
      wind();
    } else if (code === 'Escape') {
      BG.sfx.twinkle(); // Esc belongs to grown-ups (hold it to open the parent panel)
    } else {
      const color = pick(RAINBOW);
      bell(pick(['C5', 'D5', 'E5', 'G5', 'A5', 'C6']));
      launch(spotFor(code), (x, y) => { burst(x, y, color); scored(x, y); });
    }
  }

  function pressLetter(L) {
    const i = LETTERS.indexOf(L);
    const color = letterColor(L);
    const w = D.letterWords[L];
    kb.light('Key' + L, color);
    bell(letterNote(i));
    showCard(L, color, w.emoji);
    // the firework bursts into the letter's shape
    const spot = spotFor('Key' + L);
    const size = Math.min(W, H) * 0.26;
    spot.y = Math.max(spot.y, size * 0.6 + 20);
    const pts = textPoints(L, 150);
    launch(spot, (x, y) => { burstShape(x, y, pts, size, () => color); scored(x, y); });
    BG.score.stat('letters');
    BG.score.stat('letter_' + L);
    BG.score.collect('letters', L);
    // voice: "Bee! buh! Bear!"
    let text = `${D.letterNames[L]}!`;
    if (BG.setting('sounds', true)) text += ` ${D.letterSounds[L]}!`;
    if (BG.setting('words', true)) text += ` ${w.phrase ? w.phrase : w.word + '!'}`;
    say(text);
    // her name typed in order?
    typed = (typed + L).slice(-20);
    const name = BG.name().toUpperCase().replace(/[^A-Z]/g, '');
    if (name.length >= 2 && typed.endsWith(name)) { typed = ''; setTimeout(() => nameFinale(BG.name()), 700); }
  }

  /** A number key launches that many rockets; each one bursts into its count. */
  function pressNumber(d) {
    const n = d === 0 ? 10 : d;
    const color = digitColor(d);
    kb.light('Digit' + d, color);
    bell(digitNote(d));
    showCard(String(n), color, '');
    const bottom = skyBottom();
    const size = Math.min(140 * S, (W * 0.8) / n);
    for (let i = 1; i <= n; i++) {
      setTimeout(() => {
        const spot = { x: W * (0.1 + 0.8 * (i - 0.5) / n), y: Math.max(size * 0.6 + 20, bottom * (i % 2 ? 0.3 : 0.42)) };
        const pts = textPoints(String(i), 110);
        launch(spot, (x, y) => { burstShape(x, y, pts, size, () => digitColor(i % 10)); scored(x, y); });
      }, (i - 1) * 260);
    }
    BG.score.stat('numbers');
    BG.score.collect('numbers', String(n));
    say(D.numberWords.slice(1, n + 1).join(', ') + '!');
  }

  /* ------------------------------------------------------------------------
   * Drawing
   * ---------------------------------------------------------------------- */
  function drawStar(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r * 0.45 : r;
      const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  function frame(t) {
    const dt = Math.min((t - lastT) / 1000, 0.05);
    lastT = t;
    const f = dt * 60; // 1.0 at 60 fps
    const now = performance.now();

    // fade what was drawn before, leaving soft trails
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // fountains spray upward
    for (let i = fountains.length - 1; i >= 0; i--) {
      const fo = fountains[i];
      if (now > fo.until) { fountains.splice(i, 1); continue; }
      const base = skyBottom();
      for (let k = 0; k < 5 * f; k++) {
        const a = -Math.PI / 2 + rand(-0.3, 0.3);
        const sp = rand(7, 12) * S;
        addParticle({ x: fo.x + rand(-6, 6), y: base, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(1, 1.5), size: rand(1.6, 2.8),
          color: Math.random() < 0.3 ? '#ffffff' : fo.color, g: 0.16, drag: 0.985, twinkle: true });
      }
    }

    // rockets rising
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      const p = Math.min(1, r.t / r.dur);
      const e = 1 - (1 - p) * (1 - p);
      r.x = r.x0 + (r.tx - r.x0) * e;
      r.y = r.y0 + (r.ty - r.y0) * e;
      addParticle({ x: r.x + rand(-1.5, 1.5), y: r.y + 4, vx: rand(-0.3, 0.3), vy: rand(0.5, 1.5), life: 0.35, size: rand(1.5, 2.4), color: '#ffd9a0', g: 0.02, drag: 0.96 });
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(r.x, r.y, 3.2 * S, 0, Math.PI * 2);
      ctx.fill();
      if (p >= 1) { rockets.splice(i, 1); r.burstFn(r.tx, r.ty); }
    }

    // sparks, shapes, stars, comets
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life || (p.floor && p.y > p.floor)) { particles.splice(i, 1); continue; }
      let alpha;
      if (p.shape) {
        // fly out to the shape, hold it, then drift down and fade
        if (p.age < 0.5) {
          const k = 1 - Math.pow(1 - p.age / 0.5, 3);
          p.x = p.sx + (p.tx - p.sx) * k;
          p.y = p.sy + (p.ty - p.sy) * k;
        } else if (p.age < 1.5) {
          p.x = p.tx + Math.sin(p.age * 18 + p.seed) * 0.7;
          p.y = p.ty;
        } else {
          p.vy += p.g * f;
          p.x += p.vx * f;
          p.y += p.vy * f;
        }
        alpha = p.age < 1.5 ? 0.75 + 0.25 * Math.sin(p.age * 25 + p.seed) : 1 - (p.age - 1.5) / (p.life - 1.5);
      } else {
        p.vx *= Math.pow(p.drag, f);
        p.vy *= Math.pow(p.drag, f);
        p.vy += p.g * f;
        p.x += p.vx * f;
        p.y += p.vy * f;
        alpha = p.star || p.comet ? 1 : 1 - p.age / p.life;
        if (p.twinkle) alpha *= 0.55 + 0.45 * Math.sin(p.age * 30 + i);
        // crossette: split into four little sparks
        if (p.split && !p.didSplit && p.age > p.life * 0.4) {
          p.didSplit = true;
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
            addParticle({ x: p.x, y: p.y, vx: Math.cos(a) * 2.6 * S, vy: Math.sin(a) * 2.6 * S, life: 0.7, size: 2, color: p.color, g: 0.05, drag: 0.96 });
          }
          particles.splice(particles.indexOf(p), 1);
          continue;
        }
        // comets leave a glowing tail; they leave when they're off screen
        if (p.comet) {
          for (let k = 0; k < 2; k++) {
            addParticle({ x: p.x + rand(-2, 2), y: p.y + rand(-2, 2), vx: -p.vx * 0.05 + rand(-0.4, 0.4), vy: -p.vy * 0.05 + rand(-0.4, 0.4),
              life: rand(0.4, 0.8), size: p.size * 0.35, color: Math.random() < 0.5 ? '#ffffff' : p.color, g: 0.01, drag: 0.95 });
          }
          if (p.x < -60 || p.x > W + 60 || p.y < -60 || p.y > H + 60) { particles.splice(i, 1); continue; }
        }
      }
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      if (p.flash) {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        g.addColorStop(0, 'rgba(255,255,255,0.9)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.globalAlpha = (1 - p.age / p.life) * 0.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + p.age * 2), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.star) {
        p.rot += p.spin * f;
        drawStar(p.x, p.y, p.size * (0.85 + 0.15 * Math.sin(p.age * 8 + i)), p.rot);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // keep going while something is moving, then let the trails fade and rest
    quietFrames = rockets.length || particles.length || fountains.length ? 0 : quietFrames + 1;
    if (running && quietFrames < 45) {
      requestAnimationFrame(frame);
    } else {
      looping = false;
      ctx.clearRect(0, 0, W, H);
    }
  }

  /* ------------------------------------------------------------------------
   * Scorecard rows (shown when she clicks the 🎆 pill, and at bye-bye time)
   * ---------------------------------------------------------------------- */
  function scorecard() {
    const t = BG.score.today();
    const st = t.stats;
    let fav = null;
    let favCount = 0;
    LETTERS.split('').forEach(L => { const c = st['letter_' + L] || 0; if (c > favCount) { fav = L; favCount = c; } });
    const rows = [
      { icon: '🔤', value: st.letters || 0, label: 'Letter fireworks' },
      { icon: '🔢', value: st.numbers || 0, label: 'Number rockets' },
      { icon: '🌈', value: st.rainbows || 0, label: 'Rainbows (Space)' },
      { icon: '🌠', value: st.starShowers || 0, label: 'Star showers (Enter)' },
      { icon: '☄️', value: st.comets || 0, label: 'Comets (arrow keys)' },
      { icon: '⛲', value: st.fountains || 0, label: 'Fountains (Shift, Ctrl...)' },
    ];
    if (st.names) rows.push({ icon: '💖', value: st.names, label: 'Name fireworks' });
    if (fav) rows.push({ icon: '⭐', value: fav, label: `Favorite letter (${favCount} times)` });
    const letters = (t.collections.letters || []).slice().sort().map(L => ({ text: L, color: D.letterColor(L, 50) }));
    const numbers = (t.collections.numbers || []).slice().sort((a, b) => a - b).map(n => ({ text: n, color: digitColor(Number(n) % 10) }));
    return {
      rows,
      collections: [
        { label: `Letters found today (${letters.length} of 26)`, items: letters },
        { label: 'Numbers found today', items: numbers },
      ],
    };
  }

  /* ------------------------------------------------------------------------
   * Idle prompts: Peep points at something to press
   * ---------------------------------------------------------------------- */
  function onIdle() {
    const kbShown = kbEl.style.display !== 'none';
    const r = Math.random();
    if (r < 0.2) {
      BG.buddySay('Press the long space bar for a rainbow!', kbShown ? keyEls.Space : null);
    } else if (r < 0.35) {
      BG.buddySay('Press the big Enter key for stars!', kbShown ? keyEls.Enter : null);
    } else if (r < 0.55) {
      const d = 1 + Math.floor(Math.random() * 5);
      BG.buddySay(`Press ${D.numberWords[d]} for ${D.numberWords[d].toLowerCase()} rockets!`, kbShown ? keyEls['Digit' + d] : null);
    } else {
      // prefer the letters of her name
      const name = BG.name().toUpperCase().replace(/[^A-Z]/g, '');
      const letter = name ? pick(name.split('')) : pick(LETTERS.split(''));
      const spoken = D.letterNames[letter];
      const text = name ? `Can you press ${spoken}? ${spoken} is in ${BG.name()}!` : `Can you press ${spoken}?`;
      BG.buddySay(text, kbShown ? keyEls['Key' + letter] : null);
    }
  }
})();
