/* ==========================================================================
   Paint Splash: mouse creativity and colors.
   A big sheet of paper and a fat paintbrush. "Just move to paint" is the easy
   start (a parent can switch to "hold the button to paint").
   - 6 color blobs on the left: click one (or press 1-6) and the voice says its name.
   - R: rainbow brush. 0: brush. 7, 8, 9: star, heart and paw-print stamps.
   - A click on the paper makes a splat (or a stamp).
   - Space: the picture flies away with a whoosh and the paper is clean.
   - S: saves the picture as a PNG in Downloads, to print.
   - Soft calm music plays (it can be turned off in the parent panel).
   No levels, no right or wrong: just painting.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    colors: [
      { name: 'red', hex: '#ff3b30' },
      { name: 'orange', hex: '#ff9500' },
      { name: 'yellow', hex: '#ffcc00' },
      { name: 'green', hex: '#34c759' },
      { name: 'blue', hex: '#007aff' },
      { name: 'purple', hex: '#af52de' },
    ],
    // tools on the right; `key` is the number key that picks it
    tools: [
      { id: 'brush', emoji: '🖌️', key: '0', word: 'Paintbrush!' },
      { id: 'star', emoji: '⭐', key: '7', word: 'Stars!' },
      { id: 'heart', emoji: '❤️', key: '8', word: 'Hearts!' },
      { id: 'paw', emoji: '🐾', key: '9', word: 'Paw prints!' },
    ],
    brushSizes: { small: 16, medium: 28, big: 44 },
    stampSize: 46,              // stamp radius in px
    saveGapMs: 15000,           // S saves at most this often (so mashing S doesn't fill Downloads)
    stickerAfterPx: 15000,      // painted this far (or 25 stamps/splats) in one visit: a star sticker
    idlePrompts: [
      { text: 'Move the brush on the paper to paint!', target: 'paper' },
      { text: 'Pick a color!', target: 'color' },
      { text: 'Try the stars!', target: 'star' },
    ],
  };
  const MUSIC_NOTES = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6'];
  const MUSIC_BASS = ['C3', 'A2', 'F2', 'G2'];

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const paper = document.getElementById('paper');
  const ctx = paper.getContext('2d');
  const easel = document.getElementById('easel');
  const colorsEl = document.getElementById('colors');
  const toolsEl = document.getElementById('tools');
  const brushEl = document.getElementById('brush');
  const colorEls = [];
  const toolEls = {};
  let rainbowEl = null;

  let running = true;
  let colorIdx = 4;           // start with blue
  let rainbow = false;
  let tool = 'brush';
  let hue = 0;
  let last = null;            // last brush point (paper coordinates)
  let pointer = { x: -1, y: -1, inside: false };
  let paintedPx = 0;
  let marks = 0;              // splats and stamps
  let stickerGiven = false;
  let lastSave = -Infinity;
  let W = 0, H = 0, dpr = 1;

  BG.init({
    game: 'PAINTSPLASH',
    maxLevel: 0,
    starCursor: false, // the paintbrush is the cursor here
    extraSettings: [
      { key: 'mode', label: 'How to paint', type: 'select', value: 'move',
        options: [{ value: 'move', label: 'Just move the mouse (easiest)' }, { value: 'hold', label: 'Hold the button down' }] },
      { key: 'size', label: 'Brush size', type: 'select', value: 'medium',
        options: [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'big', label: 'Big' }],
        onChange: () => updateBrush() },
      { key: 'music', label: 'Soft music', type: 'checkbox', value: true },
      { key: 'saveKey', label: 'S key saves the picture to Downloads', type: 'checkbox', value: true },
    ],
    onIdle,
    onSessionEnd: () => { running = false; },
  });

  buildPalettes();
  layout();
  addEventListener('resize', layout);
  updateBrush();
  setInterval(musicTick, 420);
  setTimeout(() => BG.buddySay('Let\'s paint! Move the brush on the paper!', paperMiddle), 900);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  /** The middle of the paper, for Peep's pointing hand (the whole paper is too big to point at). */
  const paperMiddle = {
    getBoundingClientRect() {
      const r = paper.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      return { left: cx - 60, right: cx + 60, top: cy - 60, bottom: cy + 60, width: 120, height: 120 };
    },
  };
  function brushSize() { return CONFIG.brushSizes[BG.setting('size', 'medium')] || 28; }
  function currentColor() { return rainbow ? `hsl(${hue % 360}, 95%, 55%)` : CONFIG.colors[colorIdx].hex; }
  function bounce(el) { el.classList.remove('bounce'); void el.offsetWidth; el.classList.add('bounce'); }

  function badge(text) {
    const b = document.createElement('span');
    b.className = 'key-badge';
    b.textContent = text;
    return b;
  }

  function buildPalettes() {
    CONFIG.colors.forEach((c, i) => {
      const blob = document.createElement('div');
      blob.className = 'blob';
      blob.style.setProperty('--c', c.hex);
      blob.appendChild(badge(String(i + 1)));
      colorsEl.appendChild(blob);
      colorEls.push(blob);
    });
    rainbowEl = document.createElement('div');
    rainbowEl.className = 'blob rainbow';
    rainbowEl.appendChild(badge('R'));
    colorsEl.appendChild(rainbowEl);
    CONFIG.tools.forEach(t => {
      const el = document.createElement('div');
      el.className = 'tool';
      el.textContent = t.emoji;
      el.appendChild(badge(t.key));
      toolsEl.appendChild(el);
      toolEls[t.id] = el;
    });
    markSelected();
  }

  function markSelected() {
    colorEls.forEach((el, i) => el.classList.toggle('on', !rainbow && i === colorIdx));
    rainbowEl.classList.toggle('on', rainbow);
    Object.entries(toolEls).forEach(([id, el]) => el.classList.toggle('on', id === tool));
  }

  /** Palettes on both sides, the paper fills the middle. Keeps the picture when the window changes size. */
  function layout() {
    const p = Math.floor(Math.max(48, Math.min(84, (innerHeight - 170) / 7.8)));
    colorsEl.style.setProperty('--p', p + 'px');
    toolsEl.style.setProperty('--p', p + 'px');
    const side = 22 + p * 1.25 + 26;
    const left = Math.max(side, 140);
    easel.style.left = left + 'px';
    easel.style.right = left + 'px';
    easel.style.top = '22px';
    easel.style.bottom = '22px';

    // keep what's painted
    const old = document.createElement('canvas');
    old.width = paper.width;
    old.height = paper.height;
    if (paper.width && paper.height) old.getContext('2d').drawImage(paper, 0, 0);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = easel.getBoundingClientRect();
    W = r.width;
    H = r.height;
    paper.width = Math.round(W * dpr);
    paper.height = Math.round(H * dpr);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (old.width && old.height) ctx.drawImage(old, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function updateBrush() {
    const stamp = tool !== 'brush';
    const d = stamp ? CONFIG.stampSize * 1.6 : Math.max(26, brushSize() + 6);
    brushEl.style.setProperty('--d', d + 'px');
    brushEl.style.setProperty('--c', CONFIG.colors[colorIdx].hex);
    brushEl.classList.toggle('rainbow', rainbow && !stamp);
    brushEl.classList.toggle('stamp', stamp);
    brushEl.textContent = stamp ? CONFIG.tools.find(t => t.id === tool).emoji : '';
  }

  /* ------------------------------------------------------------------------
   * Picking colors and tools
   * ---------------------------------------------------------------------- */
  function pickColor(i) {
    colorIdx = i;
    rainbow = false;
    markSelected();
    updateBrush();
    bounce(colorEls[i]);
    BG.beep(MUSIC_NOTES[i % MUSIC_NOTES.length], 0.25, { type: 'triangle', volume: 0.22 });
    BG.speak(CONFIG.colors[i].name[0].toUpperCase() + CONFIG.colors[i].name.slice(1) + '!');
  }
  function toggleRainbow() {
    rainbow = !rainbow;
    markSelected();
    updateBrush();
    bounce(rainbowEl);
    ['C5', 'E5', 'G5', 'C6'].forEach((n, k) => BG.beep(n, 0.25, { type: 'triangle', volume: 0.18, delay: k * 0.06 }));
    BG.speak(rainbow ? 'Rainbow!' : CONFIG.colors[colorIdx].name + '!');
  }
  function pickTool(id) {
    tool = id;
    markSelected();
    updateBrush();
    bounce(toolEls[id]);
    BG.sfx.pop();
    BG.speak(CONFIG.tools.find(t => t.id === id).word);
  }

  /* ------------------------------------------------------------------------
   * Painting
   * ---------------------------------------------------------------------- */
  function toPaper(e) {
    const r = paper.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom };
  }

  function strokeTo(p) {
    if (!last) { last = p; return; }
    const dist = Math.hypot(p.x - last.x, p.y - last.y);
    if (dist < 0.5) return;
    if (dist > 220) { last = p; return; } // the pointer jumped (e.g. window focus): don't draw a long line
    hue += dist * 0.5;
    ctx.strokeStyle = currentColor();
    ctx.lineWidth = brushSize();
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last = p;
    paintedPx += dist;
    checkSticker();
  }

  /** A round blob of paint with little drops around it. */
  function splat(x, y) {
    const r = brushSize() * 0.9;
    ctx.fillStyle = currentColor();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = r * (1.2 + Math.random() * 1.3);
      hue += 12;
      ctx.fillStyle = currentColor();
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.15 + Math.random() * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    BG.beep(200 + Math.random() * 120, 0.12, { type: 'sine', slideTo: 90, volume: 0.25 }); // plop
    marks++;
    checkSticker();
  }

  function stamp(x, y) {
    const r = CONFIG.stampSize;
    hue += 50;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((Math.random() - 0.5) * 0.7);
    ctx.fillStyle = currentColor();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (tool === 'star') {
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 ? r * 0.45 : r;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (tool === 'heart') {
      ctx.moveTo(0, r * 0.85);
      ctx.bezierCurveTo(-r * 1.3, -r * 0.05, -r * 0.55, -r * 1.05, 0, -r * 0.4);
      ctx.bezierCurveTo(r * 0.55, -r * 1.05, r * 1.3, -r * 0.05, 0, r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else { // paw print: a big pad and four toes
      ctx.ellipse(0, r * 0.25, r * 0.5, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      [[-0.62, -0.28], [-0.22, -0.62], [0.22, -0.62], [0.62, -0.28]].forEach(([tx, ty]) => {
        ctx.beginPath();
        ctx.ellipse(tx * r, ty * r, r * 0.2, r * 0.25, tx * 0.6, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
    BG.beep(MUSIC_NOTES[marks % MUSIC_NOTES.length], 0.18, { type: 'sine', volume: 0.25 });
    BG.sfx.pop();
    marks++;
    checkSticker();
  }

  function checkSticker() {
    if (stickerGiven || (paintedPx < CONFIG.stickerAfterPx && marks < 25)) return;
    stickerGiven = true;
    BG.awardSticker();
    BG.sfx.tada();
    BG.confetti();
    BG.speak('What a beautiful picture! You got a star sticker!');
  }

  /** Space: the old picture flies away and the paper is clean. */
  function whooshClean() {
    const r = paper.getBoundingClientRect();
    const copy = document.createElement('canvas');
    copy.width = paper.width;
    copy.height = paper.height;
    copy.getContext('2d').drawImage(paper, 0, 0);
    copy.className = 'whoosh';
    Object.assign(copy.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    document.body.appendChild(copy);
    setTimeout(() => copy.remove(), 950);
    ctx.clearRect(0, 0, W, H);
    last = null;
    BG.sfx.whoosh();
    BG.speak('Whoosh! A clean page!');
  }

  /** S: download the picture (white background) to print. */
  function savePicture() {
    if (!BG.setting('saveKey', true)) return;
    const now = performance.now();
    if (now - lastSave < CONFIG.saveGapMs) return;
    lastSave = now;
    const out = document.createElement('canvas');
    out.width = paper.width;
    out.height = paper.height;
    const o = out.getContext('2d');
    o.fillStyle = '#ffffff';
    o.fillRect(0, 0, out.width, out.height);
    o.drawImage(paper, 0, 0);
    const d = new Date();
    const stamp2 = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
    const a = document.createElement('a');
    a.download = `painting-${stamp2}.png`;
    a.href = out.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    a.remove();
    const flash = document.createElement('div');
    flash.className = 'flash';
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 520);
    BG.beep(1800, 0.05, { type: 'square', volume: 0.08 });          // camera click
    BG.beep(1200, 0.06, { type: 'square', volume: 0.06, delay: 0.07 });
    BG.speak('Click! Picture saved!');
    if (!stickerGiven) { stickerGiven = true; BG.awardSticker(); }
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  function moveCursor(e) {
    brushEl.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    brushEl.classList.add('show');
  }
  document.documentElement.addEventListener('mouseleave', () => { brushEl.classList.remove('show'); last = null; });

  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    moveCursor(e);
    if (BG.isPaused() || !running) { last = null; return; }
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of events.length ? events : [e]) {
      const p = toPaper(ev);
      pointer = { x: p.x, y: p.y, inside: p.inside };
      const painting = tool === 'brush' && p.inside &&
        (BG.setting('mode', 'move') === 'move' || (ev.buttons & 1));
      if (painting) strokeTo(p);
      else last = null;
    }
  }, { passive: true });

  addEventListener('pointerdown', e => {
    moveCursor(e);
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    const x = e.clientX;
    const y = e.clientY;
    const c = BG.nearest(x, y, colorEls, 12);
    if (c) { pickColor(colorEls.indexOf(c)); return; }
    if (BG.nearest(x, y, [rainbowEl], 12)) { toggleRainbow(); return; }
    const t = BG.nearest(x, y, Object.values(toolEls), 12);
    if (t) { pickTool(Object.keys(toolEls).find(id => toolEls[id] === t)); return; }
    const p = toPaper(e);
    if (p.inside) {
      if (tool === 'brush') { splat(p.x, p.y); last = p; } else stamp(p.x, p.y);
    }
  });
  addEventListener('pointerup', () => { if (BG.setting('mode', 'move') === 'hold') last = null; });

  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat) return;
    const key = (e.key || '').toLowerCase();
    const digit = /^[0-9]$/.test(e.key) ? e.key : (/^(Digit|Numpad)[0-9]$/.test(e.code) ? e.code.slice(-1) : null);
    if (digit && digit >= '1' && digit <= '6') { pickColor(Number(digit) - 1); return; }
    const t = digit && CONFIG.tools.find(x => x.key === digit);
    if (t) { pickTool(t.id); return; }
    if (e.code === 'Space' || key === ' ') { whooshClean(); return; }
    if (key === 'r') { toggleRainbow(); return; }
    if (key === 's') { savePicture(); return; }
    // any other key: a splat where the brush is (or somewhere on the paper)
    const x = pointer.inside ? pointer.x : 60 + Math.random() * (W - 120);
    const y = pointer.inside ? pointer.y : 60 + Math.random() * (H - 120);
    if (tool === 'brush') splat(x, y); else stamp(x, y);
  });

  /* ------------------------------------------------------------------------
   * Soft calm music (a gentle wander over a happy scale)
   * ---------------------------------------------------------------------- */
  let step = 0;
  let noteIdx = 2;
  function musicTick() {
    if (!running || BG.muted || BG.isPaused() || !BG.setting('music', true)) return;
    // wait for her first click or key: browsers keep sound off until then
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (step % 8 === 0) BG.beep(MUSIC_BASS[(step / 8) % MUSIC_BASS.length], 3, { type: 'sine', volume: 0.05, attack: 0.4 });
    if (Math.random() < 0.55) {
      noteIdx = Math.max(0, Math.min(MUSIC_NOTES.length - 1, noteIdx + pick([-2, -1, -1, 1, 1, 2])));
      BG.beep(MUSIC_NOTES[noteIdx], 1.3, { type: 'sine', volume: 0.035, attack: 0.06 });
    }
    step++;
  }

  /* ------------------------------------------------------------------------
   * Idle: Peep suggests something to try
   * ---------------------------------------------------------------------- */
  let idleTurn = 0;
  function onIdle() {
    const prompt = paintedPx < 200 && marks === 0 ? CONFIG.idlePrompts[0] : CONFIG.idlePrompts[idleTurn++ % CONFIG.idlePrompts.length];
    const target = prompt.target === 'paper' ? paperMiddle
      : prompt.target === 'color' ? colorEls[(colorIdx + 1) % colorEls.length]
        : toolEls.star;
    BG.buddySay(prompt.text, target);
  }
})();
