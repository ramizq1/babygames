/* ==========================================================================
   BABYGAMES shared library  (_shared/shared.js)
   --------------------------------------------------------------------------
   One global object, BG, used by the landing page and by every game.
   It is a plain <script> (no modules, no fetch) so pages work from file://.

   Quick start in a game page (load ../_shared/shared.css first):

       <script src="../_shared/shared.js"></script>
       <script src="js/main.js"></script>

       // js/main.js
       BG.init({
         game: 'LETTERHUNT',                       // this game's folder name
         onIdle: () => BG.buddySay('Find the B!', targetEl),
         onSessionEnd: () => stopMyGame(),
       });

   The full list of what BG offers is in the "PUBLIC API" block at the end.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: safe to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    defaultSessionMinutes: 10,  // parents can change this in the parent panel
    breakMinutesToReset: 30,    // a break at least this long starts a fresh session
    sharedSession: true,        // true: one time budget across all games in a sitting
    activeWindowSeconds: 45,    // time only counts if she touched something this recently
    stickerAfterMinutes: 1,     // play this long in a game to earn its sticker when the session ends
    idleSeconds: 8,             // quiet time before the buddy gives a friendly prompt
    idleMaxSeconds: 60,         // repeated prompts slow down to at most one per minute
    escHoldMs: 3000,            // hold Esc this long to open the parent panel
    parentWord: 'parent',       // type this word to open the parent panel
    magnetRadius: 70,           // px: clicks this close to a target still count
    voice: { rate: 0.85, pitch: 1.4 },
    // Voices tried in this order. Offline (built-in) voices are always preferred,
    // because the laptop may have no internet. Parents can pick any voice in the panel.
    preferredVoices: ['Zira', 'Hazel', 'Susan', 'Heera', 'Libby', 'Sonia', 'Aria', 'Jenny',
      'Samantha', 'Karen', 'Moira', 'Tessa', 'Serena', 'Female'],
    cheers: ['Yay!', 'Great job!', 'Hooray!', 'You did it!', 'Wow!', 'Super duper!', 'Amazing!'],
    tryAgains: ['Oopsie! Try again!', 'Almost! Try again!', "Let's try again!"],
    idlePrompts: ["Let's play!", 'Your turn!', 'Can you try?'],
    byeBye: name => `Bye-bye${name ? ', ' + name : ''}! Great job! Time to rest.`,
    confettiColors: ['#ff4d6d', '#ffb703', '#3a86ff', '#06d6a0', '#8338ec', '#fb5607', '#ff70a6'],
  };

  /* ------------------------------------------------------------------------
   * State
   * ---------------------------------------------------------------------- */
  const state = {
    game: 'home',          // folder name of the current game, 'home' on the landing page
    maxLevel: 5,           // levels offered in the parent panel's difficulty override
    activated: false,      // has the page had its first click/key yet
    panelOpen: false,      // parent panel is showing
    parentMode: false,     // keyboard and cursor unlocked for a grown-up
    sessionEnded: false,   // bye-bye screen is showing
    scorecardOpen: false,  // the scorecard screen is showing
    lastInput: Date.now(),
    fullscreenFilter: null,
  };

  /* ------------------------------------------------------------------------
   * Small helpers
   * ---------------------------------------------------------------------- */
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* ------------------------------------------------------------------------
   * Storage (localStorage, keys start with "babygames_")
   * ---------------------------------------------------------------------- */
  const KEY = 'babygames_';
  const SETTINGS_KEY = KEY + 'settings';   // volume, mute, session length, voice
  const SESSION_KEY = KEY + 'session';     // time used in the current sitting
  const NAME_KEY = KEY + 'name';           // her name, plain text
  const KEEP_ON_RESET = [SETTINGS_KEY, SESSION_KEY, NAME_KEY];

  function readJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked or full */ }
  }
  /** Progress object for a game (always an object). */
  function load(gameId) {
    const d = readJSON(KEY + (gameId || state.game), {});
    return d && typeof d === 'object' ? d : {};
  }
  /** Merge `data` into a game's progress object and save it. */
  function save(gameId, data) {
    gameId = gameId || state.game;
    const merged = Object.assign(load(gameId), data);
    writeJSON(KEY + gameId, merged);
    return merged;
  }
  function awardSticker(gameId) {
    gameId = gameId || state.game;
    if (!gameId || gameId === 'home') return 0;
    return save(gameId, { stickers: (load(gameId).stickers || 0) + 1 }).stickers;
  }
  function getName() {
    try { return (localStorage.getItem(NAME_KEY) || '').trim(); } catch (e) { return ''; }
  }
  function setName(name) {
    try { localStorage.setItem(NAME_KEY, String(name || '').trim()); } catch (e) { /* ignore */ }
  }

  const settings = Object.assign(
    { volume: 0.8, muted: false, sessionMinutes: null, voiceName: '' },
    readJSON(SETTINGS_KEY, {})
  );
  function saveSettings() { writeJSON(SETTINGS_KEY, settings); }

  /** A game's own extra setting (from the parent panel), or its default. */
  function setting(key, fallback) {
    const saved = load(state.game).settings || {};
    if (Object.prototype.hasOwnProperty.call(saved, key)) return saved[key];
    const def = (panelConfig.extraSettings || []).find(s => s.key === key);
    return def && def.value !== undefined ? def.value : fallback;
  }
  /** Parent's difficulty override for this game: a level number, or null for automatic. */
  function difficulty() {
    const d = load(state.game).difficultyOverride;
    return d ? Number(d) : null;
  }

  /* ------------------------------------------------------------------------
   * Sound (Web Audio API only, no audio files)
   * ---------------------------------------------------------------------- */
  let actx = null;
  let master = null;

  function audio() {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      master = actx.createGain();
      master.connect(actx.destination);
      applyVolume();
    }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }
  function applyVolume() {
    if (master) master.gain.setTargetAtTime(settings.muted ? 0 : settings.volume, actx.currentTime, 0.02);
  }

  const NOTE_INDEX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6,
    G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  /** 'C5' -> 523.25 Hz. Numbers pass straight through. */
  function noteFreq(note) {
    if (typeof note === 'number') return note;
    const m = /^([A-G][#b]?)(-?\d)$/.exec(String(note).trim());
    if (!m) return 440;
    const midi = NOTE_INDEX[m[1]] + (parseInt(m[2], 10) + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Play one tone.
   * @param note      'C5', 'F#4' or a frequency in Hz
   * @param duration  seconds (default 0.25)
   * @param opts      { type: 'sine'|'triangle'|'square'|'sawtooth', volume: 0..1,
   *                    delay: seconds, slideTo: note, attack: seconds }
   */
  function beep(note, duration, opts) {
    const ctx = audio();
    if (!ctx || settings.muted) return;
    opts = opts || {};
    duration = duration || 0.25;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(noteFreq(note), t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(noteFreq(opts.slideTo), t0 + duration);
    const vol = opts.volume == null ? 0.35 : opts.volume;
    const attack = opts.attack || Math.min(0.02, duration / 4);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  /** Filtered noise sweep, used for whooshes. */
  function noise(duration, opts) {
    const ctx = audio();
    if (!ctx || settings.muted) return;
    opts = opts || {};
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = opts.q || 1;
    const t0 = ctx.currentTime;
    filter.frequency.setValueAtTime(opts.from || 400, t0);
    filter.frequency.exponentialRampToValueAtTime(opts.to || 3000, t0 + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.volume || 0.4, t0 + duration * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  // A happy pentatonic scale: any sequence of these notes sounds nice.
  const PENTATONIC = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6'];

  /** Ready-made sound effects. */
  const sfx = {
    pop() { beep(480, 0.13, { type: 'sine', slideTo: 1150, volume: 0.45 }); noise(0.06, { from: 2500, to: 5000, volume: 0.08 }); },
    boing() { beep(170, 0.38, { type: 'sine', slideTo: 520, volume: 0.45 }); },
    whoosh() { noise(0.6, { from: 300, to: 4000, volume: 0.35, q: 0.8 }); },
    twinkle() { ['E6', 'G6', 'C7'].forEach((n, i) => beep(n, 0.2, { type: 'sine', delay: i * 0.07, volume: 0.16 })); },
    tada() {
      ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => beep(n, i === 3 ? 0.6 : 0.22, { type: 'triangle', delay: i * 0.11, volume: 0.32 }));
      beep('G5', 0.6, { type: 'sine', delay: 0.33, volume: 0.14 });
    },
    oops() { beep('E4', 0.2, { type: 'sine', volume: 0.28 }); beep('C4', 0.35, { type: 'sine', delay: 0.18, volume: 0.28 }); },
    lullaby() { ['G5', 'E5', 'C5', 'D5', 'C5'].forEach((n, i) => beep(n, 0.75, { type: 'sine', delay: i * 0.55, volume: 0.16, attack: 0.08 })); },
    note(i) { const n = PENTATONIC.length; beep(PENTATONIC[((i % n) + n) % n], 0.3, { type: 'triangle', volume: 0.26 }); },
  };

  /**
   * A flexible synth voice (used for the animal sounds).
   * o: { type: 'sawtooth'|'square'|'triangle'|'sine', noise: true (instead of a tone),
   *      dur, vol, delay, attack, release (seconds),
   *      freqs: [[time, hz], ...]            pitch over time
   *      filter: { type, q, freqs: [[time, hz], ...] }
   *      vibrato: { rate (hz), depth (hz) }, tremolo: { rate (hz), depth (0..1) } }
   */
  function synthTone(o) {
    const ctx = audio();
    if (!ctx || settings.muted) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.5;
    const end = t0 + dur;
    let src;
    if (o.noise) {
      const len = Math.floor(ctx.sampleRate * (dur + 0.1));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      src = ctx.createBufferSource();
      src.buffer = buf;
    } else {
      src = ctx.createOscillator();
      src.type = o.type || 'sawtooth';
      const pts = o.freqs || [[0, 440]];
      src.frequency.setValueAtTime(pts[0][1], t0);
      for (let i = 1; i < pts.length; i++) src.frequency.linearRampToValueAtTime(pts[i][1], t0 + pts[i][0]);
      if (o.vibrato) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = o.vibrato.rate;
        depth.gain.value = o.vibrato.depth;
        lfo.connect(depth);
        depth.connect(src.frequency);
        lfo.start(t0);
        lfo.stop(end + 0.1);
      }
    }
    let node = src;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter.type || 'lowpass';
      f.Q.value = o.filter.q || 1;
      const fp = o.filter.freqs || [[0, 1000]];
      f.frequency.setValueAtTime(fp[0][1], t0);
      for (let i = 1; i < fp.length; i++) f.frequency.linearRampToValueAtTime(fp[i][1], t0 + fp[i][0]);
      node.connect(f);
      node = f;
    }
    const g = ctx.createGain();
    const vol = o.vol == null ? 0.3 : o.vol;
    const attack = o.attack || 0.02;
    const release = Math.min(o.release || 0.08, dur / 2);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.setValueAtTime(vol, Math.max(t0 + attack, end - release));
    g.gain.linearRampToValueAtTime(0.0001, end);
    node.connect(g);
    node = g;
    if (o.tremolo) {
      const tg = ctx.createGain();
      tg.gain.value = 1 - o.tremolo.depth / 2;
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = o.tremolo.rate;
      depth.gain.value = o.tremolo.depth / 2;
      lfo.connect(depth);
      depth.connect(tg.gain);
      lfo.start(t0);
      lfo.stop(end + 0.1);
      node.connect(tg);
      node = tg;
    }
    node.connect(master);
    src.start(t0);
    src.stop(end + 0.05);
  }

  /** Cartoon animal noises, all made with the synth (no sound files). */
  const ANIMAL_SOUNDS = {
    cow() { synthTone({ type: 'sawtooth', dur: 1.2, vol: 0.32, attack: 0.12, freqs: [[0, 105], [0.3, 125], [1.2, 95]], filter: { type: 'lowpass', q: 4, freqs: [[0, 300], [0.35, 1100], [1.2, 350]] }, vibrato: { rate: 5, depth: 3 } }); },
    yak() { synthTone({ type: 'sawtooth', dur: 1.1, vol: 0.32, attack: 0.12, freqs: [[0, 80], [0.3, 95], [1.1, 72]], filter: { type: 'lowpass', q: 4, freqs: [[0, 250], [0.35, 800], [1.1, 280]] } }); },
    duck() { [0, 0.25].forEach(d => synthTone({ type: 'sawtooth', delay: d, dur: 0.18, vol: 0.28, freqs: [[0, 520], [0.18, 330]], filter: { type: 'bandpass', q: 3, freqs: [[0, 1400]] } })); },
    bird() { [0, 0.14, 0.28].forEach(d => synthTone({ type: 'sine', delay: d, dur: 0.1, vol: 0.2, freqs: [[0, 2600], [0.1, 3900]] })); },
    cat() { synthTone({ type: 'sawtooth', dur: 0.75, vol: 0.25, attack: 0.08, freqs: [[0, 480], [0.25, 820], [0.75, 420]], filter: { type: 'bandpass', q: 4, freqs: [[0, 900], [0.3, 2200], [0.75, 900]] } }); },
    dog() {
      [0, 0.28].forEach(d => {
        synthTone({ type: 'sawtooth', delay: d, dur: 0.16, vol: 0.32, freqs: [[0, 260], [0.16, 150]], filter: { type: 'lowpass', q: 2, freqs: [[0, 1400], [0.16, 500]] } });
        synthTone({ noise: true, delay: d, dur: 0.08, vol: 0.12, filter: { type: 'bandpass', q: 1, freqs: [[0, 900]] } });
      });
    },
    fox() { [0, 0.2, 0.4].forEach(d => synthTone({ type: 'sawtooth', delay: d, dur: 0.12, vol: 0.22, freqs: [[0, 700], [0.12, 450]], filter: { type: 'bandpass', q: 2, freqs: [[0, 1600]] } })); },
    pig() { [0, 0.3].forEach(d => synthTone({ type: 'sawtooth', delay: d, dur: 0.22, vol: 0.28, freqs: [[0, 240], [0.22, 190]], filter: { type: 'lowpass', q: 6, freqs: [[0, 900]] }, tremolo: { rate: 32, depth: 0.8 } })); },
    sheep() { synthTone({ type: 'sawtooth', dur: 0.8, vol: 0.26, attack: 0.05, freqs: [[0, 380], [0.8, 340]], filter: { type: 'bandpass', q: 3, freqs: [[0, 1000]] }, vibrato: { rate: 8, depth: 18 } }); },
    goat() { synthTone({ type: 'sawtooth', dur: 0.7, vol: 0.24, attack: 0.04, freqs: [[0, 520], [0.7, 470]], filter: { type: 'bandpass', q: 3, freqs: [[0, 1300]] }, vibrato: { rate: 10, depth: 30 } }); },
    horse() { synthTone({ type: 'sawtooth', dur: 1.1, vol: 0.24, freqs: [[0, 700], [0.25, 1000], [1.1, 450]], filter: { type: 'bandpass', q: 2, freqs: [[0, 1400]] }, vibrato: { rate: 13, depth: 60 } }); },
    zebra() { synthTone({ type: 'sawtooth', dur: 0.9, vol: 0.24, freqs: [[0, 800], [0.2, 1100], [0.9, 520]], filter: { type: 'bandpass', q: 2, freqs: [[0, 1500]] }, vibrato: { rate: 15, depth: 70 } }); },
    unicorn() {
      ANIMAL_SOUNDS.horse();
      ['E6', 'G6', 'B6', 'E7'].forEach((n, i) => beep(n, 0.25, { type: 'sine', volume: 0.12, delay: 0.9 + i * 0.08 }));
    },
    frog() { [0, 0.35].forEach(d => synthTone({ type: 'square', delay: d, dur: 0.22, vol: 0.2, freqs: [[0, 130], [0.22, 110]], filter: { type: 'lowpass', q: 8, freqs: [[0, 700]] }, tremolo: { rate: 45, depth: 0.9 } })); },
    fish() { [0, 0.18, 0.36].forEach((d, i) => synthTone({ type: 'sine', delay: d, dur: 0.12, vol: 0.25, freqs: [[0, 300 + i * 80], [0.12, 750 + i * 100]] })); },
    lion() {
      synthTone({ type: 'sawtooth', dur: 1.2, vol: 0.3, attack: 0.15, freqs: [[0, 90], [0.4, 120], [1.2, 70]], filter: { type: 'lowpass', q: 3, freqs: [[0, 400], [0.4, 900], [1.2, 300]] }, vibrato: { rate: 18, depth: 8 } });
      synthTone({ noise: true, dur: 1.1, vol: 0.12, attack: 0.2, filter: { type: 'lowpass', q: 1, freqs: [[0, 600]] } });
    },
    tiger() {
      synthTone({ type: 'sawtooth', dur: 1.0, vol: 0.3, attack: 0.1, freqs: [[0, 110], [0.3, 150], [1.0, 85]], filter: { type: 'lowpass', q: 3, freqs: [[0, 500], [0.3, 1100], [1.0, 350]] }, vibrato: { rate: 22, depth: 10 } });
      synthTone({ noise: true, dur: 0.9, vol: 0.12, attack: 0.15, filter: { type: 'lowpass', q: 1, freqs: [[0, 700]] } });
    },
    bear() { synthTone({ type: 'sawtooth', dur: 1.0, vol: 0.3, attack: 0.12, freqs: [[0, 75], [0.3, 95], [1.0, 60]], filter: { type: 'lowpass', q: 3, freqs: [[0, 300], [0.4, 700], [1.0, 250]] }, vibrato: { rate: 14, depth: 6 } }); },
    owl() { [0, 0.5].forEach(d => synthTone({ type: 'sine', delay: d, dur: 0.38, vol: 0.28, attack: 0.08, freqs: [[0, 420], [0.38, 380]] })); },
    bee() { synthTone({ type: 'sawtooth', dur: 0.9, vol: 0.16, freqs: [[0, 220], [0.9, 240]], filter: { type: 'lowpass', q: 2, freqs: [[0, 1200]] }, vibrato: { rate: 6, depth: 12 }, tremolo: { rate: 50, depth: 0.4 } }); },
    chicken() { [0, 0.15, 0.3, 0.6].forEach(d => synthTone({ type: 'square', delay: d, dur: 0.1, vol: 0.14, freqs: [[0, 650], [0.1, 520]], filter: { type: 'bandpass', q: 3, freqs: [[0, 1500]] } })); },
    rooster() { [[0, 500, 0.15], [0.18, 650, 0.15], [0.36, 800, 0.2], [0.6, 700, 0.5]].forEach(([d, f, len]) => synthTone({ type: 'sawtooth', delay: d, dur: len, vol: 0.22, freqs: [[0, f], [len, f * 0.92]], filter: { type: 'bandpass', q: 3, freqs: [[0, 1600]] }, vibrato: { rate: 9, depth: 15 } })); },
    elephant() { synthTone({ type: 'sawtooth', dur: 1.0, vol: 0.26, freqs: [[0, 380], [0.3, 720], [1.0, 600]], filter: { type: 'bandpass', q: 2, freqs: [[0, 1300]] }, vibrato: { rate: 9, depth: 25 } }); },
    monkey() { [[0, 500, 900], [0.3, 500, 900], [0.6, 700, 1300]].forEach(([d, a, b]) => synthTone({ type: 'triangle', delay: d, dur: 0.25, vol: 0.25, freqs: [[0, a], [0.12, b], [0.25, a]] })); },
    mouse() { [0, 0.12].forEach(d => synthTone({ type: 'sine', delay: d, dur: 0.08, vol: 0.15, freqs: [[0, 3000], [0.08, 3600]] })); },
    snake() { synthTone({ noise: true, dur: 0.9, vol: 0.18, attack: 0.1, filter: { type: 'highpass', q: 1, freqs: [[0, 4000]] } }); },
    whale() { synthTone({ type: 'sine', dur: 1.6, vol: 0.28, attack: 0.3, freqs: [[0, 300], [0.8, 700], [1.6, 250]], vibrato: { rate: 3, depth: 10 } }); },
    alligator() { [0, 0.3].forEach(d => { synthTone({ noise: true, delay: d, dur: 0.07, vol: 0.3, filter: { type: 'lowpass', q: 1, freqs: [[0, 1200]] } }); beep(90, 0.1, { type: 'square', volume: 0.12, delay: d }); }); },
    worm() { beep(300, 0.25, { type: 'sine', slideTo: 600, volume: 0.2 }); beep(600, 0.25, { type: 'sine', slideTo: 300, volume: 0.2, delay: 0.25 }); },
    rabbit() { [0, 0.2].forEach(d => beep(700, 0.12, { type: 'sine', slideTo: 1100, volume: 0.15, delay: d })); },
  };
  /** Play an animal's noise by name: 'cow', 'duck', 'dog', 'cat', 'pig', 'sheep', 'horse', 'frog', 'lion'... */
  function animalSound(name) {
    const f = ANIMAL_SOUNDS[name];
    if (f) f(); else sfx.pop();
  }

  /* ------------------------------------------------------------------------
   * Voice (speechSynthesis)
   * Browsers only allow speech after the first click/key, so anything said
   * before that waits and plays on her first input.
   * ---------------------------------------------------------------------- */
  const synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
  let voice = null;
  let speakToken = 0;
  let liveUtterance = null;   // keep a reference: Chrome skips events on garbage-collected utterances
  let pendingSpeech = null;

  function allVoices() {
    try { return synth ? synth.getVoices() : []; } catch (e) { return []; }
  }
  function pickVoice() {
    const voices = allVoices();
    if (!voices.length) return null;
    if (settings.voiceName) {
      const chosen = voices.find(v => v.name === settings.voiceName);
      if (chosen) return chosen;
    }
    const english = voices.filter(v => /^en/i.test(v.lang));
    const offline = english.filter(v => v.localService);
    const pool = offline.length ? offline : english.length ? english : voices;
    for (const want of CONFIG.preferredVoices) {
      const v = pool.find(x => x.name.toLowerCase().includes(want.toLowerCase()));
      if (v) return v;
    }
    return pool[0];
  }
  if (synth) {
    voice = pickVoice();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', () => { voice = pickVoice(); });
  }
  function hasActivation() {
    return navigator.userActivation ? navigator.userActivation.hasBeenActive : state.activated;
  }

  /**
   * Say something in the warm, slow voice.
   * Returns a Promise that resolves when speech ends (or right away when muted).
   * opts: { rate, pitch, onstart, onend }
   */
  function speak(text, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      if (!synth || !text || settings.muted) return resolve();
      if (!hasActivation()) {
        if (pendingSpeech) pendingSpeech.resolve();
        pendingSpeech = { text, opts, resolve };
        // The words still play on her first click/key, but a game waiting on them never gets stuck.
        setTimeout(resolve, 2500 + String(text).split(/\s+/).length * 800);
        return;
      }
      const token = ++speakToken;
      const u = new SpeechSynthesisUtterance(String(text));
      const v = voice || pickVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'en-US'; }
      u.rate = opts.rate || CONFIG.voice.rate;
      u.pitch = opts.pitch || CONFIG.voice.pitch;
      u.volume = clamp(settings.volume, 0, 1);
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(safety);
        if (opts.onend) opts.onend();
        resolve();
      };
      const safety = setTimeout(finish, 2500 + String(text).split(/\s+/).length * 800);
      u.onstart = () => { if (opts.onstart) opts.onstart(); };
      u.onend = finish;
      u.onerror = finish;
      liveUtterance = u;
      const go = () => {
        if (token !== speakToken) return finish();
        try { synth.resume(); synth.speak(u); } catch (e) { finish(); }
      };
      // Chrome sometimes drops an utterance queued right after cancel(), so wait a moment.
      if (synth.speaking || synth.pending) { synth.cancel(); setTimeout(go, 60); } else { go(); }
    });
  }
  function stopSpeaking() {
    speakToken++;
    if (synth) { try { synth.cancel(); } catch (e) { /* ignore */ } }
  }
  function flushPendingSpeech() {
    if (!pendingSpeech) return;
    const p = pendingSpeech;
    pendingSpeech = null;
    speak(p.text, p.opts).then(p.resolve);
  }

  /** Happy sound + cheering voice. Sometimes uses her name. */
  function cheer(text) {
    sfx.tada();
    if (!text) {
      text = pick(CONFIG.cheers);
      const name = getName();
      if (name && Math.random() < 0.35) text = text.replace(/!$/, `, ${name}!`);
    }
    return speak(text);
  }
  /** Confetti at (x, y) + happy sound + cheering voice. */
  function celebrate(x, y, text) {
    confetti(x, y);
    return cheer(text);
  }
  /** Gentle "not quite": wiggle what she picked, glow the right answer, say try again. */
  function tryAgain(element, hintElement, text) {
    sfx.oops();
    if (element) wiggle(element);
    if (hintElement) glow(hintElement, true);
    return speak(text || pick(CONFIG.tryAgains));
  }

  /* ------------------------------------------------------------------------
   * Visual effects
   * ---------------------------------------------------------------------- */
  let confettiCanvas = null;
  let confettiCtx = null;
  let particles = [];
  let confettiRunning = false;
  let confettiLast = 0;

  function sizeConfetti() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = Math.round(innerWidth * dpr);
    confettiCanvas.height = Math.round(innerHeight * dpr);
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  /** Burst of confetti at (x, y). Defaults to the middle of the screen. */
  function confetti(x, y, count) {
    if (!document.body) return;
    if (!confettiCanvas) {
      confettiCanvas = el('canvas', 'bg-confetti');
      confettiCtx = confettiCanvas.getContext('2d');
      document.body.appendChild(confettiCanvas);
      sizeConfetti();
      addEventListener('resize', sizeConfetti);
    }
    if (x == null || y == null) { x = innerWidth / 2; y = innerHeight / 2; }
    count = count || 90;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 10;
      particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 7,
        size: 9 + Math.random() * 11,
        rot: Math.random() * 6.28,
        spin: (Math.random() - 0.5) * 0.35,
        color: pick(CONFIG.confettiColors),
        kind: Math.random(),
        age: 0,
        life: 70 + Math.random() * 60,
      });
    }
    if (particles.length > 600) particles.splice(0, particles.length - 600);
    if (!confettiRunning) {
      confettiRunning = true;
      confettiLast = performance.now();
      requestAnimationFrame(confettiFrame);
    }
  }
  function drawStar(c, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    c.closePath();
    c.fill();
  }
  function confettiFrame(t) {
    const f = Math.min((t - confettiLast) / 16.67, 3); // frame-rate independent
    confettiLast = t;
    const c = confettiCtx;
    c.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += f;
      p.vy += 0.32 * f;
      p.vx *= Math.pow(0.985, f);
      p.vy *= Math.pow(0.985, f);
      p.x += p.vx * f;
      p.y += p.vy * f;
      p.rot += p.spin * f;
      if (p.age > p.life || p.y > innerHeight + 40) { particles.splice(i, 1); continue; }
      c.save();
      c.globalAlpha = Math.min(1, (p.life - p.age) / 25);
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.color;
      if (p.kind < 0.35) { c.beginPath(); c.arc(0, 0, p.size / 2, 0, 6.283); c.fill(); }
      else if (p.kind < 0.6) drawStar(c, p.size * 0.7);
      else c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      c.restore();
    }
    if (particles.length) requestAnimationFrame(confettiFrame);
    else { confettiRunning = false; c.clearRect(0, 0, innerWidth, innerHeight); }
  }

  /**
   * Friendly side-to-side wiggle (for "not that one"). It is added on top of the
   * element's own transform and animations, so it never restarts or breaks them.
   */
  function wiggle(element) {
    if (!element || !element.animate) return;
    if (element._bgWiggle) element._bgWiggle.cancel();
    element._bgWiggle = element.animate([
      { transform: 'translateX(0) rotate(0)' },
      { transform: 'translateX(-12px) rotate(-4deg)', offset: 0.15 },
      { transform: 'translateX(10px) rotate(3deg)', offset: 0.3 },
      { transform: 'translateX(-8px) rotate(-2deg)', offset: 0.45 },
      { transform: 'translateX(6px) rotate(1deg)', offset: 0.6 },
      { transform: 'translateX(-3px) rotate(0)', offset: 0.75 },
      { transform: 'translateX(0) rotate(0)' },
    ], { duration: 600, easing: 'ease', composite: 'add' });
  }

  /**
   * Pulsing golden glow as a hint: a ring drawn on top of the element (so the
   * element's own animations are never touched). glow(el, false) turns it off.
   * Works for anything with getBoundingClientRect(), and follows it if it moves.
   */
  const glows = new Map(); // target -> ring element
  let glowLoop = false;
  function glow(element, on) {
    if (!element || !element.getBoundingClientRect) return;
    if (on === false) {
      const ring = glows.get(element);
      if (ring) { ring.remove(); glows.delete(element); }
      return;
    }
    if (glows.has(element) || !document.body) return;
    const ring = el('div', 'bg-glow-ring');
    ring.style.borderRadius = element instanceof Element ? (getComputedStyle(element).borderRadius || '24px') : '50%';
    document.body.appendChild(ring);
    glows.set(element, ring);
    placeGlows();
    if (!glowLoop) { glowLoop = true; requestAnimationFrame(glowTick); }
  }
  function placeGlows() {
    glows.forEach((ring, target) => {
      if (target instanceof Element && !target.isConnected) { ring.remove(); glows.delete(target); return; }
      const r = target.getBoundingClientRect();
      ring.style.display = r.width || r.height ? '' : 'none';
      ring.style.left = r.left + 'px';
      ring.style.top = r.top + 'px';
      ring.style.width = r.width + 'px';
      ring.style.height = r.height + 'px';
    });
  }
  function glowTick() {
    placeGlows();
    if (glows.size) requestAnimationFrame(glowTick); else glowLoop = false;
  }
  /**
   * Magnet effect: the element nearest to (x, y), if it is within `radius` px
   * (default CONFIG.magnetRadius). A point inside an element has distance 0.
   */
  function nearest(x, y, elements, radius) {
    radius = radius == null ? CONFIG.magnetRadius : radius;
    let best = null;
    let bestD = Infinity;
    for (const e of elements || []) {
      if (!e || !e.getBoundingClientRect) continue;
      const r = e.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const d = Math.hypot(dx, dy);
      if (d <= radius && d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  /* ------------------------------------------------------------------------
   * Pictures used by the shared UI
   * ---------------------------------------------------------------------- */
  const STAR_POINTS = '50,6 61.8,35.8 93.7,37.8 69,58.2 77,89.2 50,72 23,89.2 31,58.2 6.3,37.8 38.2,35.8';
  const STAR_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="bgCursorFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff27a"/><stop offset="1" stop-color="#ffb703"/></linearGradient></defs>
    <polygon points="${STAR_POINTS}" fill="url(#bgCursorFill)" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>
    <circle cx="42" cy="52" r="4" fill="#2b2d42"/><circle cx="58" cy="52" r="4" fill="#2b2d42"/>
    <circle cx="35" cy="60" r="3.5" fill="#ff8fab" opacity=".85"/><circle cx="65" cy="60" r="3.5" fill="#ff8fab" opacity=".85"/>
    <path d="M43.5 60.5q6.5 6 13 0" fill="none" stroke="#2b2d42" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`;

  const HOUSE_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true">
    <rect x="42" y="9" width="8" height="14" rx="2" fill="#fff"/>
    <path d="M32 6 3 31h9v25a3 3 0 0 0 3 3h34a3 3 0 0 0 3-3V31h9z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
    <rect x="25" y="38" width="14" height="21" rx="5" fill="#ff70a6"/>
    <circle cx="35.5" cy="49" r="1.8" fill="#fff"/>
  </svg>`;

  const ICON_SOUND = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.5 9.6v4.8a1 1 0 0 0 1 1h3l4.4 3.7a1 1 0 0 0 1.6-.8V5.7a1 1 0 0 0-1.6-.8L7.5 8.6h-3a1 1 0 0 0-1 1z"/><path d="M16.2 8.6a4.8 4.8 0 0 1 0 6.8M18.8 6a8.4 8.4 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  const ICON_MUTED = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.5 9.6v4.8a1 1 0 0 0 1 1h3l4.4 3.7a1 1 0 0 0 1.6-.8V5.7a1 1 0 0 0-1.6-.8L7.5 8.6h-3a1 1 0 0 0-1 1z"/><path d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;

  // "Peep", the helper chick. Classes let CSS make it blink, talk, wave and sleep.
  const BUDDY_SVG = `<svg class="bg-buddy-svg" viewBox="0 0 200 200" aria-hidden="true">
    <ellipse cx="100" cy="188" rx="58" ry="8" fill="rgba(0,0,0,.13)"/>
    <path d="M80 170l-12 14h24zM120 170l-12 14h24z" fill="#ff9f1c" stroke="#ff9f1c" stroke-width="4" stroke-linejoin="round"/>
    <ellipse class="wing-l" cx="38" cy="122" rx="22" ry="31" fill="#ffc300"/>
    <ellipse class="wing-r" cx="162" cy="122" rx="22" ry="31" fill="#ffc300"/>
    <path d="M97 44c-7-20 6-29 12-28-4 9 1 17 6 21 3-9 12-14 19-11-11 5-15 13-16 21z" fill="#ffc300"/>
    <circle cx="100" cy="110" r="70" fill="#ffd93d"/>
    <ellipse cx="76" cy="76" rx="26" ry="15" fill="#fff" opacity=".35"/>
    <g class="eyes-open">
      <ellipse cx="74" cy="102" rx="13" ry="16" fill="#2b2d42"/><circle cx="78" cy="96" r="5" fill="#fff"/>
      <ellipse cx="126" cy="102" rx="13" ry="16" fill="#2b2d42"/><circle cx="130" cy="96" r="5" fill="#fff"/>
    </g>
    <g class="eyes-closed" fill="none" stroke="#2b2d42" stroke-width="6" stroke-linecap="round">
      <path d="M61 103q13 10 26 0"/><path d="M113 103q13 10 26 0"/>
    </g>
    <circle cx="56" cy="128" r="11" fill="#ff8fab" opacity=".75"/>
    <circle cx="144" cy="128" r="11" fill="#ff8fab" opacity=".75"/>
    <path class="beak-low" d="M90 124h20l-10 13z" fill="#f77f00" stroke="#f77f00" stroke-width="3" stroke-linejoin="round"/>
    <path class="beak-top" d="M86 116h28l-14 15z" fill="#ff9f1c" stroke="#ff9f1c" stroke-width="3" stroke-linejoin="round"/>
  </svg>`;

  /* ------------------------------------------------------------------------
   * Big star cursor (a real element, so it can be large and animated)
   * ---------------------------------------------------------------------- */
  let cursorEl = null;
  function starCursor() {
    if (cursorEl || !document.body) return;
    cursorEl = el('div', 'bg-cursor', `<div class="bg-cursor-squish">${STAR_SVG}</div>`);
    document.body.appendChild(cursorEl);
    document.documentElement.classList.add('bg-hide-cursor');
    const place = e => {
      if (e.pointerType === 'touch') return;
      cursorEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      cursorEl.classList.add('show');
    };
    addEventListener('pointermove', place, { capture: true, passive: true });
    addEventListener('pointerdown', e => {
      place(e);
      cursorEl.classList.remove('press');
      void cursorEl.offsetWidth;
      cursorEl.classList.add('press');
    }, { capture: true, passive: true });
    document.documentElement.addEventListener('mouseleave', () => cursorEl.classList.remove('show'));
    addEventListener('blur', () => cursorEl.classList.remove('show'));
  }

  /* ------------------------------------------------------------------------
   * Fullscreen + keyboard lock
   * ---------------------------------------------------------------------- */
  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function lockKeyboard() {
    // Keyboard Lock (Chrome/Edge, fullscreen only) sends Esc, Ctrl+W, Alt+Tab... to the page.
    if (navigator.keyboard && navigator.keyboard.lock && isFullscreen() && !state.panelOpen && !state.parentMode) {
      navigator.keyboard.lock().catch(() => {});
    }
  }
  function unlockKeyboard() {
    try { if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } catch (e) { /* ignore */ }
  }
  function enterFullscreen() {
    if (isFullscreen()) { lockKeyboard(); return Promise.resolve(); }
    const root = document.documentElement;
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!req) return Promise.resolve();
    try {
      return Promise.resolve(req.call(root, { navigationUI: 'hide' })).then(lockKeyboard).catch(() => {});
    } catch (e) {
      return Promise.resolve();
    }
  }
  function exitFullscreen() {
    unlockKeyboard();
    if (!isFullscreen()) return;
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      const p = exit.call(document);
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------------
   * Key safety and gestures
   * ---------------------------------------------------------------------- */
  let guardsOn = false;
  let escTimer = null;
  let escDone = false;
  let typed = '';
  let lastMove = { x: -1, y: -1 };

  function inParentUi(target) {
    return !!(target && target.closest && target.closest('.bg-panel-backdrop, .bg-parentbar'));
  }
  function blockUnlessParentUi(e) { if (!inParentUi(e.target)) e.preventDefault(); }
  function blockMouseNav(e) { if (e.button === 3 || e.button === 4) e.preventDefault(); }

  /** Block risky keys, browser shortcuts, zoom, right-click and back navigation. */
  function lockKeys() {
    if (guardsOn) return;
    guardsOn = true;
    addEventListener('keydown', onKeyDown, true);
    addEventListener('keyup', onKeyUp, true);
    addEventListener('pointerdown', onPointerDown, true);
    addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
    addEventListener('contextmenu', blockUnlessParentUi, true);
    addEventListener('dragstart', blockUnlessParentUi, true);
    addEventListener('selectstart', blockUnlessParentUi, true);
    addEventListener('wheel', blockUnlessParentUi, { capture: true, passive: false }); // ctrl+wheel zoom, swipes
    addEventListener('mouseup', blockMouseNav, true);   // mouse side buttons (back/forward)
    addEventListener('auxclick', blockMouseNav, true);
    addEventListener('blur', () => { clearTimeout(escTimer); escTimer = null; });
    addEventListener('popstate', () => {
      if (!state.parentMode) { try { history.pushState({ bg: 1 }, ''); } catch (e) { /* ignore */ } }
    });
    document.addEventListener('fullscreenchange', () => { if (isFullscreen()) lockKeyboard(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopSpeaking(); });
  }

  function markInput() {
    state.lastInput = Date.now();
    idles.forEach(c => c.poke());
  }
  function trackParentWord(e) {
    if (!e.key || e.key.length !== 1) return false;
    typed = (typed + e.key.toLowerCase()).slice(-CONFIG.parentWord.length);
    if (typed !== CONFIG.parentWord) return false;
    typed = '';
    openPanel();
    return true;
  }
  function onKeyDown(e) {
    markInput();
    hidePointer();
    if (e.key === 'Escape' && !escTimer && !escDone) {
      escTimer = setTimeout(() => { escTimer = null; escDone = true; exitFullscreen(); openPanel(); }, CONFIG.escHoldMs);
    }
    // Parent panel open: let the grown-up type, but keep the game from reacting.
    if (state.panelOpen) { e.stopImmediatePropagation(); return; }
    // Scorecard open: any key closes it (after a moment, so a mashed key doesn't close it at once).
    if (state.scorecardOpen) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat && e.key !== 'Escape' && performance.now() - scorecardOpenedAt > 900) closeScorecard();
      return;
    }
    if (!state.parentMode) e.preventDefault();
    if (trackParentWord(e)) { e.stopImmediatePropagation(); return; }
    if (state.parentMode) return;
    if (state.sessionEnded) { e.stopImmediatePropagation(); return; }
    if (e.key !== 'Escape' && !e.repeat) onGesture(e);
  }
  function onKeyUp(e) {
    if (e.key === 'Escape') { clearTimeout(escTimer); escTimer = null; escDone = false; }
    if (state.panelOpen || state.sessionEnded) { e.stopImmediatePropagation(); return; }
    if (!state.parentMode) e.preventDefault();
  }
  function onPointerDown(e) {
    markInput();
    if (inParentUi(e.target)) return;
    hidePointer();
    blockMouseNav(e);
    onGesture(e);
  }
  function onPointerMove(e) {
    // Small trackpad jitter doesn't count as "doing something".
    if (Math.abs(e.clientX - lastMove.x) + Math.abs(e.clientY - lastMove.y) < 6) return;
    lastMove = { x: e.clientX, y: e.clientY };
    markInput();
  }
  /** First input unlocks sound and speech; every input re-enters fullscreen if needed. */
  function onGesture(e) {
    audio();
    if (!state.activated) {
      state.activated = true;
      // Back-button trap. Done on a real input so Chrome doesn't skip the history entry.
      try { history.pushState({ bg: 1 }, ''); } catch (err) { /* ignore */ }
      flushPendingSpeech();
    }
    if (state.parentMode || state.panelOpen || isFullscreen()) return;
    if (e && e.target && e.target.closest && e.target.closest('.bg-home-btn')) return; // leaving anyway
    if (state.fullscreenFilter && e && state.fullscreenFilter(e) === false) return;
    enterFullscreen();
  }

  /* ------------------------------------------------------------------------
   * Idle helper: Peep the chick pops up, talks and points
   * ---------------------------------------------------------------------- */
  let buddyEl = null;
  let buddyHideTimer = null;
  let buddyToken = 0;
  let pointerEl = null;
  let pointerTimer = null;
  let glowTarget = null;

  /**
   * Show a big bouncing hand pointing at an element (and make it glow).
   * `target` can also be any object with getBoundingClientRect(), e.g. a shape drawn on a canvas.
   */
  function pointAt(target, ms) {
    if (!target || !target.getBoundingClientRect || !document.body) return;
    if (!pointerEl) { pointerEl = el('div', 'bg-pointer'); document.body.appendChild(pointerEl); }
    const r = target.getBoundingClientRect();
    const fromBelow = r.top < 130; // no room above: point up from underneath
    pointerEl.textContent = fromBelow ? '\u{1F446}' : '\u{1F447}'; // pointing up / down hand
    pointerEl.classList.toggle('up', fromBelow);
    pointerEl.style.left = (r.left + r.width / 2) + 'px';
    pointerEl.style.top = (fromBelow ? r.bottom + 8 : r.top - 8) + 'px';
    pointerEl.classList.add('show');
    if (glowTarget && glowTarget !== target) glow(glowTarget, false);
    glow(target, true);
    glowTarget = target;
    clearTimeout(pointerTimer);
    pointerTimer = setTimeout(hidePointer, ms || 6000);
  }
  function hidePointer() {
    clearTimeout(pointerTimer);
    if (pointerEl) pointerEl.classList.remove('show');
    if (glowTarget) { glow(glowTarget, false); glowTarget = null; }
  }

  /** Peep pops up, says `text` (beak moving) and optionally points at `target`. */
  function buddySay(text, target) {
    if (!document.body || state.panelOpen || state.sessionEnded) return Promise.resolve();
    if (!buddyEl) { buddyEl = el('div', 'bg-buddy', BUDDY_SVG); document.body.appendChild(buddyEl); }
    const b = buddyEl;
    const token = ++buddyToken;
    clearTimeout(buddyHideTimer);
    b.classList.add('show', 'waving');
    if (target) pointAt(target);
    return speak(text, { onstart: () => { if (token === buddyToken) b.classList.add('talking'); } }).then(() => {
      if (token !== buddyToken) return;
      b.classList.remove('talking', 'waving');
      buddyHideTimer = setTimeout(() => b.classList.remove('show'), 2500);
    });
  }

  const idles = [];
  /**
   * Call `callback` after `seconds` with no input. Repeats while she stays idle,
   * each time a bit later (up to CONFIG.idleMaxSeconds). Any input restarts it.
   * Returns { stop(), start(), poke() }.
   */
  function idle(seconds, callback) {
    const base = (seconds || CONFIG.idleSeconds) * 1000;
    const c = {
      delay: base,
      timer: null,
      stopped: false,
      arm() { clearTimeout(c.timer); if (!c.stopped) c.timer = setTimeout(c.fire, c.delay); },
      poke() { c.delay = base; c.arm(); },
      fire() {
        if (!state.panelOpen && !state.parentMode && !state.sessionEnded && !state.scorecardOpen && !document.hidden) {
          try { callback(); } catch (e) { console.error(e); }
        }
        c.delay = Math.min(c.delay * 1.6, CONFIG.idleMaxSeconds * 1000);
        c.arm();
      },
      stop() { c.stopped = true; clearTimeout(c.timer); },
      start() { c.stopped = false; c.poke(); },
    };
    idles.push(c);
    c.arm();
    return c;
  }

  /* ------------------------------------------------------------------------
   * Session timer and the gentle bye-bye screen
   * ---------------------------------------------------------------------- */
  let session = null;
  let sessionTick = null;
  let sessionEndCb = null;
  let sessionDefaultMin = null;
  let pagePlayedMs = 0;

  function sessionLimitMs() {
    return (settings.sessionMinutes || sessionDefaultMin || CONFIG.defaultSessionMinutes) * 60000;
  }
  function saveSession() { if (session) writeJSON(SESSION_KEY, session); }

  /**
   * Start counting play time. Only time with recent input counts.
   * `minutes` is used when the parent hasn't set a length. `onEnd` runs once
   * when time is up, just before the bye-bye screen appears.
   */
  function sessionTimer(minutes, onEnd) {
    if (typeof minutes === 'function') { onEnd = minutes; minutes = null; }
    sessionDefaultMin = minutes || null;
    sessionEndCb = onEnd || null;
    const now = Date.now();
    let s = CONFIG.sharedSession ? readJSON(SESSION_KEY, null) : null;
    if (!s || typeof s.used !== 'number' || now - (s.lastActive || 0) > CONFIG.breakMinutesToReset * 60000) {
      s = { used: 0, lastActive: now };
    }
    session = s;
    saveSession();
    clearInterval(sessionTick);
    let last = performance.now();
    sessionTick = setInterval(() => {
      const t = performance.now();
      const dt = Math.min(t - last, 2000);
      last = t;
      if (state.sessionEnded || state.panelOpen || state.parentMode || document.hidden) return;
      if (Date.now() - state.lastInput > CONFIG.activeWindowSeconds * 1000) return;
      session.used += dt;
      session.lastActive = Date.now();
      pagePlayedMs += dt;
      saveSession();
      if (session.used >= sessionLimitMs()) endSession();
    }, 1000);
    if (session.used >= sessionLimitMs()) onReady(endSession);
    return {
      remainingMs: () => Math.max(0, sessionLimitMs() - session.used),
      end: endSession,
    };
  }
  function endSession() {
    if (state.sessionEnded) return;
    state.sessionEnded = true;
    if (state.game !== 'home' && pagePlayedMs >= CONFIG.stickerAfterMinutes * 60000) awardSticker(state.game);
    hidePointer();
    if (buddyEl) buddyEl.classList.remove('show');
    try { if (sessionEndCb) sessionEndCb(); } catch (e) { console.error(e); }
    showByeBye();
  }
  function showByeBye() {
    if (!document.body) return;
    let stars = '';
    for (let i = 0; i < 26; i++) {
      stars += `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 70).toFixed(1)}%;` +
        `--s:${(4 + Math.random() * 6).toFixed(1)}px;animation-delay:${(-Math.random() * 3).toFixed(2)}s"></i>`;
    }
    const bye = el('div', 'bg-bye', `
      <div class="bg-bye-stars">${stars}</div>
      <div class="bg-bye-moon"></div>
      <div class="bg-bye-buddy">${BUDDY_SVG}<div class="bg-zzz"><span>z</span><span>z</span><span>z</span></div></div>`);
    // Keep the game underneath from reacting to clicks on the bye-bye screen.
    ['pointerdown', 'pointerup', 'click', 'mousedown', 'mouseup'].forEach(t => bye.addEventListener(t, e => e.stopPropagation()));
    // Today's scorecard (big number and stars) on the bye-bye screen
    closeScorecard();
    let byeText = CONFIG.byeBye(getName());
    if (scoreOn) {
      bye.appendChild(el('div', 'bg-bye-score', scorecardHtml(true)));
      const n = scoreState().today.score;
      if (n > 0) byeText = byeText.replace('Great job!', `You got ${n} ${scoreCfg.unit}! Great job!`);
    }
    document.body.appendChild(bye);
    requestAnimationFrame(() => requestAnimationFrame(() => bye.classList.add('show')));
    sfx.lullaby();
    setTimeout(() => speak(byeText, { rate: 0.75 }), 700);
    if (state.game !== 'home') {
      setTimeout(() => {
        const holder = el('div', 'bg-bye-home');
        holder.appendChild(makeHomeButton('bg-home-btn bg-home-big'));
        bye.appendChild(holder);
      }, 3500);
    }
  }
  function newSession() {
    session = { used: 0, lastActive: Date.now() };
    saveSession();
  }

  /* ------------------------------------------------------------------------
   * Home and mute buttons
   * ---------------------------------------------------------------------- */
  let leaving = false;
  function goHome(href) {
    if (leaving) return;
    leaving = true;
    sfx.pop();
    speak('Home!');
    setTimeout(() => { location.href = href || '../index.html'; }, 650);
  }
  function makeHomeButton(cls, href) {
    const b = el('button', cls, HOUSE_SVG);
    b.type = 'button';
    b.setAttribute('aria-label', 'Home');
    b.addEventListener('click', e => { e.stopPropagation(); goHome(href); });
    return b;
  }
  /** Big house button (top-left) that goes back to the landing page. */
  function homeButton(href) {
    if (!document.body || document.querySelector('.bg-home-corner')) return;
    document.body.appendChild(makeHomeButton('bg-home-btn bg-home-corner', href));
  }

  let muteBtn = null;
  function updateMuteBtn() {
    if (!muteBtn) return;
    muteBtn.innerHTML = settings.muted ? ICON_MUTED : ICON_SOUND;
    muteBtn.classList.toggle('muted', settings.muted);
    muteBtn.setAttribute('aria-label', settings.muted ? 'Sound is off' : 'Sound is on');
  }
  function setMuted(muted) {
    settings.muted = !!muted;
    saveSettings();
    applyVolume();
    if (settings.muted) stopSpeaking();
    updateMuteBtn();
  }
  /** Small mute toggle (top-right) for grown-ups. */
  function muteButton() {
    if (muteBtn || !document.body) return;
    muteBtn = el('button', 'bg-mute');
    muteBtn.type = 'button';
    muteBtn.addEventListener('click', e => {
      e.stopPropagation();
      setMuted(!settings.muted);
      if (!settings.muted) sfx.pop();
    });
    document.body.appendChild(muteBtn);
    updateMuteBtn();
  }

  /* ------------------------------------------------------------------------
   * Parent panel (type "parent" or hold Esc for 3 seconds)
   * ---------------------------------------------------------------------- */
  const panelConfig = { extraSettings: [], onDifficulty: null };
  let panelEl = null;
  let parentBar = null;

  /**
   * Configure the parent panel for this game.
   * extraSettings: [{ key, label, type: 'range'|'number'|'text'|'checkbox'|'select',
   *                   min, max, step, options: ['a','b'] or [{value,label}], value, onChange(v) }]
   */
  function parentPanel(opts) {
    Object.assign(panelConfig, opts || {});
    return BG;
  }
  function setParentClass() {
    document.documentElement.classList.toggle('bg-parent', state.panelOpen || state.parentMode);
  }
  function fmtTime(ms) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function openPanel() {
    if (state.panelOpen || !document.body) return;
    state.panelOpen = true;
    setParentClass();
    unlockKeyboard();
    stopSpeaking();
    hidePointer();
    buildPanel();
  }
  function closePanel(toParentMode) {
    if (!state.panelOpen) return;
    state.panelOpen = false;
    if (panelEl) { panelEl.remove(); panelEl = null; }
    if (toParentMode) {
      state.parentMode = true;
      exitFullscreen();
      showParentBar();
    } else {
      state.parentMode = false;
      hideParentBar();
      enterFullscreen();
    }
    setParentClass();
    // The parent gave more time (or started a new session): wake the page up.
    if (state.sessionEnded && session && session.used < sessionLimitMs()) { location.reload(); return; }
    markInput();
  }
  function showParentBar() {
    if (parentBar || !document.body) return;
    parentBar = el('div', 'bg-parentbar', '<span>Parent mode: keyboard unlocked</span>' +
      '<button type="button" data-act="lock">Lock for child</button>' +
      '<button type="button" data-act="panel">Settings</button>');
    parentBar.addEventListener('click', e => {
      const act = e.target.closest('button') && e.target.closest('button').dataset.act;
      if (act === 'lock') { state.parentMode = false; hideParentBar(); setParentClass(); enterFullscreen(); markInput(); }
      if (act === 'panel') openPanel();
    });
    document.body.appendChild(parentBar);
  }
  function hideParentBar() {
    if (parentBar) { parentBar.remove(); parentBar = null; }
  }
  /** Button that needs two clicks (for resets). */
  function twoStep(btn, action) {
    const label = btn.textContent;
    let armed = false;
    let t = null;
    btn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        btn.textContent = 'Click again to confirm';
        t = setTimeout(() => { armed = false; btn.textContent = label; }, 3000);
        return;
      }
      clearTimeout(t);
      action();
    });
  }

  function buildPanel() {
    const isGame = state.game !== 'home';
    const data = isGame ? load(state.game) : {};
    panelEl = el('div', 'bg-panel-backdrop');
    const p = el('div', 'bg-panel');
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Parent settings');
    let levels = '<option value="">Automatic (adapts to her)</option>';
    for (let i = 1; i <= state.maxLevel; i++) levels += `<option value="${i}">Level ${i}</option>`;
    p.innerHTML = `
      <h2>Parent settings</h2>
      <label class="bg-field"><span>Child's name</span>
        <input type="text" data-k="name" maxlength="24" placeholder="e.g. Meenu" autocomplete="off"></label>
      <label class="bg-field"><span>Session length: <b data-out="session"></b></span>
        <input type="range" data-k="session" min="2" max="60" step="1"></label>
      <div class="bg-field bg-row"><span>Played this session: <b data-out="used"></b></span>
        <button type="button" data-act="newsession">Start a new session</button></div>
      <label class="bg-field"><span>Volume: <b data-out="volume"></b></span>
        <input type="range" data-k="volume" min="0" max="100" step="5"></label>
      <label class="bg-check"><input type="checkbox" data-k="muted"> Mute all sound</label>
      <div class="bg-field"><span>Voice</span>
        <div class="bg-row"><select data-k="voice"></select><button type="button" data-act="testvoice">Test</button></div></div>
      ${isGame && state.maxLevel > 0 ? `<label class="bg-field"><span>Difficulty</span><select data-k="difficulty">${levels}</select></label>` : ''}
      <div data-extras></div>
      <div class="bg-field bg-row">
        <button type="button" class="bg-danger" data-act="reset">${isGame ? "Reset this game's progress" : 'Reset all games (stickers and levels)'}</button>
      </div>
      <div class="bg-actions">
        <button type="button" class="bg-primary" data-act="close">Back to play</button>
        <button type="button" data-act="parentmode">Exit full screen</button>
        ${isGame ? '<button type="button" data-act="home">Go to home page</button>' : ''}
      </div>
      <p class="bg-tip">Open this panel any time by typing <b>${CONFIG.parentWord}</b> or by holding <b>Esc</b> for 3 seconds.
        Chrome or Edge give the strongest key lock. Settings are saved on this laptop.</p>`;
    panelEl.appendChild(p);

    const q = sel => p.querySelector(sel);
    const out = (k, v) => { const o = q(`[data-out="${k}"]`); if (o) o.textContent = v; };

    // Name
    const nameIn = q('[data-k="name"]');
    nameIn.value = getName();
    nameIn.addEventListener('input', () => setName(nameIn.value));

    // Session length + time used
    const sess = q('[data-k="session"]');
    sess.value = Math.round(sessionLimitMs() / 60000);
    out('session', sess.value + ' min');
    out('used', fmtTime(session ? session.used : 0));
    sess.addEventListener('input', () => {
      settings.sessionMinutes = Number(sess.value);
      saveSettings();
      out('session', sess.value + ' min');
    });
    q('[data-act="newsession"]').addEventListener('click', () => { newSession(); out('used', '0:00'); });

    // Volume + mute
    const vol = q('[data-k="volume"]');
    vol.value = Math.round(settings.volume * 100);
    out('volume', vol.value + '%');
    vol.addEventListener('input', () => {
      settings.volume = Number(vol.value) / 100;
      saveSettings();
      applyVolume();
      out('volume', vol.value + '%');
    });
    vol.addEventListener('change', () => sfx.pop());
    const mute = q('[data-k="muted"]');
    mute.checked = settings.muted;
    mute.addEventListener('change', () => setMuted(mute.checked));

    // Voice picker (offline voices listed first)
    const vs = q('[data-k="voice"]');
    const voices = allVoices().slice().sort((a, b) =>
      (/^en/i.test(b.lang) - /^en/i.test(a.lang)) || (b.localService - a.localService) || a.name.localeCompare(b.name));
    const auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Automatic (best offline voice)';
    vs.appendChild(auto);
    voices.forEach(v => {
      const o = document.createElement('option');
      o.value = v.name;
      o.textContent = `${v.name} (${v.lang})${v.localService ? '' : ', needs internet'}`;
      vs.appendChild(o);
    });
    vs.value = settings.voiceName || '';
    vs.addEventListener('change', () => { settings.voiceName = vs.value; saveSettings(); voice = pickVoice(); });
    q('[data-act="testvoice"]').addEventListener('click', () => {
      const n = getName();
      speak(`Hello${n ? ' ' + n : ''}! Let's play together!`);
    });

    // Difficulty override
    const diff = q('[data-k="difficulty"]');
    if (diff) {
      diff.value = data.difficultyOverride ? String(data.difficultyOverride) : '';
      diff.addEventListener('change', () => {
        const v = diff.value ? Number(diff.value) : null;
        save(state.game, { difficultyOverride: v });
        if (panelConfig.onDifficulty) panelConfig.onDifficulty(v);
      });
    }

    // Game-specific extra settings
    const extras = q('[data-extras]');
    (panelConfig.extraSettings || []).forEach(s => extras.appendChild(buildExtraField(s)));

    // Reset
    twoStep(q('[data-act="reset"]'), () => {
      try {
        if (isGame) {
          localStorage.removeItem(KEY + state.game);
        } else {
          const doomed = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf(KEY) === 0 && KEEP_ON_RESET.indexOf(k) < 0) doomed.push(k);
          }
          doomed.forEach(k => localStorage.removeItem(k));
        }
      } catch (e) { /* ignore */ }
      location.reload();
    });

    // Actions
    q('[data-act="close"]').addEventListener('click', () => closePanel(false));
    q('[data-act="parentmode"]').addEventListener('click', () => closePanel(true));
    const home = q('[data-act="home"]');
    if (home) home.addEventListener('click', () => { location.href = '../index.html'; });

    // Click on the dimmed area closes the panel. Nothing in here reaches the game.
    panelEl.addEventListener('click', e => { if (e.target === panelEl) closePanel(false); });
    ['pointerdown', 'pointerup', 'click', 'mousedown', 'mouseup', 'pointermove'].forEach(t =>
      panelEl.addEventListener(t, e => e.stopPropagation()));

    document.body.appendChild(panelEl);
    setTimeout(() => nameIn.focus(), 50);
  }

  function buildExtraField(s) {
    const saved = load(state.game).settings || {};
    const value = Object.prototype.hasOwnProperty.call(saved, s.key) ? saved[s.key] : s.value;
    const store = v => {
      const cur = load(state.game).settings || {};
      cur[s.key] = v;
      save(state.game, { settings: cur });
      if (s.onChange) { try { s.onChange(v); } catch (e) { console.error(e); } }
    };
    const type = s.type || 'text';
    if (type === 'checkbox') {
      const label = el('label', 'bg-check');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!value;
      input.addEventListener('change', () => store(input.checked));
      label.appendChild(input);
      label.appendChild(document.createTextNode(' ' + (s.label || s.key)));
      return label;
    }
    const label = el('label', 'bg-field');
    const title = document.createElement('span');
    title.textContent = (s.label || s.key) + (type === 'range' ? ': ' : '');
    const shown = document.createElement('b');
    if (type === 'range') { shown.textContent = value; title.appendChild(shown); }
    label.appendChild(title);
    let input;
    if (type === 'select') {
      input = document.createElement('select');
      (s.options || []).forEach(opt => {
        const o = document.createElement('option');
        o.value = typeof opt === 'object' ? opt.value : opt;
        o.textContent = typeof opt === 'object' ? (opt.label || opt.value) : opt;
        input.appendChild(o);
      });
      input.value = value == null ? '' : value;
      input.addEventListener('change', () => store(input.value));
    } else {
      input = document.createElement('input');
      input.type = type;
      ['min', 'max', 'step'].forEach(a => { if (s[a] != null) input.setAttribute(a, s[a]); });
      input.value = value == null ? '' : value;
      const numeric = type === 'range' || type === 'number';
      input.addEventListener('input', () => {
        const v = numeric ? Number(input.value) : input.value;
        if (type === 'range') shown.textContent = v;
        store(v);
      });
    }
    label.appendChild(input);
    return label;
  }

  /* ------------------------------------------------------------------------
   * On-screen keyboard (for games that teach the keys)
   * ---------------------------------------------------------------------- */
  const KB_ROWS = [
    { offset: 0, keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'] },
    { offset: 0.5, keys: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'] },
    { offset: 0.75, keys: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Enter'] },
    { offset: 1.25, keys: ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM'] },
    { offset: 2.6, keys: ['Space'] },
  ];
  const KB_WIDTH = { Enter: 1.9, Space: 6.4 }; // in key widths
  const KB_GAP = 0.14;                          // gap between keys, in key widths
  const KB_PITCH = 1 + KB_GAP;

  /**
   * Build an on-screen keyboard (number row, letter rows, Enter and Space) inside `container`.
   * Rows are staggered like a real laptop keyboard so she builds a map of the keys.
   * opts: { labels: { Enter: '⭐' }, classes: { Space: 'rainbow' },
   *         maxKey: 58 (px), widthShare: 0.92, heightShare: 0.3 (of the screen) }
   * Colors are themed with CSS variables on the container (see shared.css).
   * Returns {
   *   el, keys: { KeyB: element, ... },
   *   layout()            re-size to the screen (also runs on window resize)
   *   light(code, color)  flash a key in a color
   *   hint(code, on)      golden pulsing "press me" glow; clearHints() removes all
   *   position(code)      { fx: 0 left .. 1 right, row: 0 numbers .. 4 space } or null
   *   keyChar(code)       the KeyboardEvent.key for a code: 'KeyB' -> 'b', 'Space' -> ' '
   * }
   * Codes are KeyboardEvent.code values: 'KeyA', 'Digit1', 'Enter', 'Space'.
   */
  function keyboard(container, opts) {
    opts = opts || {};
    const labels = opts.labels || {};
    const classes = opts.classes || {};
    const keys = {};
    const pos = {};
    let units = 0;
    container.classList.add('bg-kb');
    container.setAttribute('aria-hidden', 'true');
    KB_ROWS.forEach((row, r) => {
      const rowEl = el('div', 'bg-kb-row');
      rowEl.style.marginLeft = `calc(var(--u) * ${row.offset * KB_PITCH})`;
      let x = row.offset * KB_PITCH;
      row.keys.forEach(code => {
        const w = KB_WIDTH[code] || 1;
        const k = el('div', 'bg-key' + (classes[code] ? ' ' + classes[code] : ''));
        k.dataset.code = code;
        if (w !== 1) k.style.setProperty('--w', w);
        k.textContent = Object.prototype.hasOwnProperty.call(labels, code) ? labels[code]
          : code === 'Enter' ? '↵' : code === 'Space' ? '' : code.replace(/^(Key|Digit)/, '');
        rowEl.appendChild(k);
        keys[code] = k;
        pos[code] = { center: x + w / 2, row: r };
        x += w + KB_GAP;
      });
      units = Math.max(units, x - KB_GAP);
      container.appendChild(rowEl);
    });
    Object.values(pos).forEach(p => { p.fx = p.center / units; });

    const api = {
      el: container,
      keys,
      layout() {
        const u = Math.floor(Math.min(
          opts.maxKey || 58,
          (innerWidth * (opts.widthShare || 0.92)) / (units + 0.6),
          (innerHeight * (opts.heightShare || 0.3)) / (KB_ROWS.length * KB_PITCH + 0.5)));
        container.style.setProperty('--u', u + 'px');
        container.style.setProperty('--gap', Math.round(u * KB_GAP) + 'px');
        return u;
      },
      light(code, color, ms) {
        const k = keys[code];
        if (!k) return;
        if (color) k.style.setProperty('--c', color);
        k.classList.remove('bg-key-lit');
        void k.offsetWidth;
        k.classList.add('bg-key-lit');
        clearTimeout(k._litTimer);
        k._litTimer = setTimeout(() => k.classList.remove('bg-key-lit'), ms || 420);
      },
      hint(code, on) {
        if (keys[code]) keys[code].classList.toggle('bg-key-hint', on !== false);
      },
      clearHints() {
        Object.values(keys).forEach(k => k.classList.remove('bg-key-hint'));
      },
      position(code) {
        return pos[code] || null;
      },
      keyChar(code) {
        if (code === 'Space') return ' ';
        if (code === 'Enter') return 'Enter';
        return code.replace(/^(Key|Digit)/, '').toLowerCase();
      },
    };
    api.layout();
    addEventListener('resize', () => api.layout());
    return api;
  }

  /* ------------------------------------------------------------------------
   * Bunny character (Letter Hunt, Bunny Hop)
   * ---------------------------------------------------------------------- */
  const BUNNY_SVG = `<svg viewBox="0 0 220 320" aria-hidden="true">
    <ellipse cx="110" cy="309" rx="72" ry="9" fill="rgba(0,0,0,.12)"/>
    <g class="ear-l">
      <ellipse cx="80" cy="64" rx="22" ry="58" fill="#fff" stroke="#d9d9ea" stroke-width="3" transform="rotate(-10 80 64)"/>
      <ellipse cx="80" cy="68" rx="11" ry="42" fill="#ffc2d4" transform="rotate(-10 80 68)"/>
    </g>
    <g class="ear-r">
      <ellipse cx="140" cy="64" rx="22" ry="58" fill="#fff" stroke="#d9d9ea" stroke-width="3" transform="rotate(10 140 64)"/>
      <ellipse cx="140" cy="68" rx="11" ry="42" fill="#ffc2d4" transform="rotate(10 140 68)"/>
    </g>
    <ellipse cx="110" cy="246" rx="66" ry="62" fill="#fff" stroke="#d9d9ea" stroke-width="3"/>
    <ellipse cx="110" cy="257" rx="40" ry="42" fill="#fff0f5"/>
    <ellipse cx="72" cy="300" rx="28" ry="12" fill="#fff" stroke="#d9d9ea" stroke-width="3"/>
    <ellipse cx="148" cy="300" rx="28" ry="12" fill="#fff" stroke="#d9d9ea" stroke-width="3"/>
    <ellipse class="arm-l" cx="62" cy="230" rx="15" ry="26" fill="#fff" stroke="#d9d9ea" stroke-width="3" transform="rotate(25 62 230)"/>
    <ellipse class="arm-r" cx="158" cy="230" rx="15" ry="26" fill="#fff" stroke="#d9d9ea" stroke-width="3" transform="rotate(-25 158 230)"/>
    <circle cx="110" cy="150" r="66" fill="#fff" stroke="#d9d9ea" stroke-width="3"/>
    <g class="eyes">
      <ellipse cx="86" cy="142" rx="10" ry="13" fill="#2b2d42"/><circle cx="89" cy="137" r="4" fill="#fff"/>
      <ellipse cx="134" cy="142" rx="10" ry="13" fill="#2b2d42"/><circle cx="137" cy="137" r="4" fill="#fff"/>
    </g>
    <circle cx="70" cy="166" r="10" fill="#ffb3c8" opacity=".85"/>
    <circle cx="150" cy="166" r="10" fill="#ffb3c8" opacity=".85"/>
    <path d="M103 157h14l-7 8z" fill="#ff8fab" stroke="#ff8fab" stroke-width="3" stroke-linejoin="round"/>
    <path class="mouth-closed" d="M100 170q5 7 10 0q5 7 10 0" fill="none" stroke="#2b2d42" stroke-width="3.5" stroke-linecap="round"/>
    <ellipse class="mouth-open" cx="110" cy="176" rx="9" ry="8" fill="#c9184a"/>
    <g stroke="#c8c8da" stroke-width="2.5" stroke-linecap="round" fill="none">
      <path d="M58 160H33M60 168l-24 6M162 160h25M160 168l24 6"/>
    </g>
  </svg>`;

  /**
   * Put the friendly bunny inside `container` (give the container a width and height;
   * the drawing is 220 x 320). Returns {
   *   el,
   *   say(text)    speak with the bunny's mouth moving (returns a Promise)
   *   act(name)    'hop' (set CSS --hops on the container for how many) or 'think'
   * }
   */
  function bunny(container) {
    container.classList.add('bg-bunny');
    container.innerHTML = BUNNY_SVG;
    return {
      el: container,
      say(text, opts) {
        return speak(text, Object.assign({}, opts, {
          onstart: () => container.classList.add('talking'),
          onend: () => container.classList.remove('talking'),
        }));
      },
      act(name, ms) {
        container.classList.remove('hop', 'think');
        void container.offsetWidth;
        container.classList.add(name);
        clearTimeout(container._actTimer);
        container._actTimer = setTimeout(() => container.classList.remove(name), ms || 1200);
      },
    };
  }

  /* ------------------------------------------------------------------------
   * Shared content: letters and numbers
   * ---------------------------------------------------------------------- */
  const DATA = {
    // how the voice says each letter's name ("Ay" instead of "a", which is read as "uh")
    letterNames: {
      A: 'Ay', B: 'Bee', C: 'See', D: 'Dee', E: 'Ee', F: 'Eff', G: 'Jee', H: 'Aitch', I: 'Eye',
      J: 'Jay', K: 'Kay', L: 'Ell', M: 'Em', N: 'En', O: 'Oh', P: 'Pee', Q: 'Cue', R: 'Are',
      S: 'Ess', T: 'Tee', U: 'You', V: 'Vee', W: 'Double you', X: 'Ex', Y: 'Why', Z: 'Zee',
    },
    letterSounds: {
      A: 'ah', B: 'buh', C: 'kuh', D: 'duh', E: 'eh', F: 'fuh', G: 'guh', H: 'huh', I: 'ih',
      J: 'juh', K: 'kuh', L: 'luh', M: 'mmm', N: 'nuh', O: 'aw', P: 'puh', Q: 'kwuh', R: 'ruh',
      S: 'sss', T: 'tuh', U: 'uh', V: 'vuh', W: 'wuh', X: 'ks', Y: 'yuh', Z: 'zzz',
    },
    // a word and a picture for every letter
    letterWords: {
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
    numberWords: ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'],
    /** Each letter's own color, the same in every game. `light` = lightness % (default 60). */
    letterColor(L, light) {
      const hue = Math.round(('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(String(L).toUpperCase()) * 137.508) % 360);
      return `hsl(${hue}, 90%, ${light || 60}%)`;
    },
  };

  /* ------------------------------------------------------------------------
   * Scorecard: numbers that only ever go up
   * A score pill (top-left), a little icon flying into it, and a scorecard
   * screen (click the pill; it also shows on the bye-bye screen).
   * ---------------------------------------------------------------------- */
  const scoreCfg = { icon: '⭐', unit: 'stars', stars: [10, 30, 60, 100, 160], say: null, card: null };
  let scoreOn = false;
  let scoreData = null;
  let scorePill = null;
  let scorePillNum = null;
  let scorecardEl = null;
  let scorecardOpenedAt = 0;
  let scorecardTimer = null;
  let flyingIcons = 0;

  function dayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function scoreState() {
    if (!scoreData) {
      const d = load(state.game).scorecard || {};
      scoreData = { total: d.total || 0, best: d.best || 0, stats: d.stats || {}, collections: d.collections || {}, today: d.today };
    }
    if (!scoreData.today || scoreData.today.date !== dayKey()) {
      scoreData.today = { date: dayKey(), score: 0, stats: {}, collections: {} };
    }
    return scoreData;
  }
  function saveScore() { save(state.game, { scorecard: scoreData }); }
  function fmtNum(n) { return Number(n || 0).toLocaleString(); }

  function buildPill() {
    if (scorePill || !document.body) return;
    scorePill = el('button', 'bg-score', `<span class="bg-score-icon">${scoreCfg.icon}</span><span class="bg-score-num"></span>`);
    scorePill.type = 'button';
    scorePill.setAttribute('aria-label', 'Scorecard');
    scorePillNum = scorePill.querySelector('.bg-score-num');
    scorePillNum.textContent = fmtNum(scoreState().today.score);
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup'].forEach(t => scorePill.addEventListener(t, e => e.stopPropagation()));
    scorePill.addEventListener('click', e => { e.stopPropagation(); openScorecard(); });
    document.body.appendChild(scorePill);
  }
  function bumpPill() {
    if (!scorePill) return;
    scorePillNum.textContent = fmtNum(scoreState().today.score);
    scorePill.classList.remove('bump');
    void scorePill.offsetWidth;
    scorePill.classList.add('bump');
  }
  /** A little icon flies from (x, y) into the pill, then the number goes up. */
  function flyToPill(x, y) {
    if (!scorePill || flyingIcons > 6) { bumpPill(); return; }
    const r = scorePill.getBoundingClientRect();
    const f = el('div', 'bg-score-fly', scoreCfg.icon);
    f.style.left = x + 'px';
    f.style.top = y + 'px';
    document.body.appendChild(f);
    flyingIcons++;
    const dx = r.left + 40 - x;
    const dy = r.top + r.height / 2 - y;
    if (f.animate) {
      f.animate([
        { transform: 'translate(-50%, -50%) scale(1)' },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.6)` },
      ], { duration: 650, easing: 'cubic-bezier(.5, 0, .75, .4)', fill: 'forwards' });
    }
    setTimeout(() => { f.remove(); flyingIcons--; bumpPill(); }, 650);
  }

  function ratingStars(n) { return scoreCfg.stars.filter(t => n >= t).length; }
  function scorecardHtml(compact) {
    const s = scoreState();
    const t = s.today;
    let card = { rows: [], collections: [] };
    if (scoreCfg.card) { try { card = Object.assign(card, scoreCfg.card() || {}); } catch (e) { console.error(e); } }
    const filled = ratingStars(t.score);
    const stars = scoreCfg.stars.map((_, i) => `<span class="${i < filled ? 'on' : ''}" style="animation-delay:${0.3 + i * 0.15}s">★</span>`).join('');
    const rows = (card.rows || []).filter(r => r && r.value !== undefined).map(r =>
      `<div class="bg-sc-row"><span class="bg-sc-ico">${r.icon}</span><b>${typeof r.value === 'number' ? fmtNum(r.value) : r.value}</b><small>${r.label || ''}</small></div>`).join('');
    const cols = (card.collections || []).filter(c => c && c.items && c.items.length).map(c =>
      `<div class="bg-sc-col"><small>${c.label || ''}</small><div class="bg-sc-items">${c.items.map(it =>
        `<span style="--c:${it.color || '#8338ec'}">${it.text}</span>`).join('')}</div></div>`).join('');
    return `<div class="bg-sc-head"><span class="bg-sc-icon">${scoreCfg.icon}</span><span class="bg-sc-num">${fmtNum(t.score)}</span></div>` +
      `<div class="bg-sc-stars">${stars}</div>` +
      (compact ? '' : (rows ? `<div class="bg-sc-rows">${rows}</div>` : '') + cols) +
      `<div class="bg-sc-foot">Today: ${fmtNum(t.score)} ${scoreCfg.unit} · Best day: ${fmtNum(s.best)} · All time: ${fmtNum(s.total)}</div>`;
  }

  function openScorecard() {
    if (!scoreOn || scorecardEl || !document.body || state.sessionEnded) return;
    state.scorecardOpen = true;
    hidePointer();
    scorecardEl = el('div', 'bg-scorecard-backdrop', `<div class="bg-scorecard">${scorecardHtml(false)}</div>`);
    ['pointerdown', 'pointerup', 'click', 'mousedown', 'mouseup', 'pointermove'].forEach(t =>
      scorecardEl.addEventListener(t, e => e.stopPropagation()));
    scorecardEl.addEventListener('pointerdown', () => { if (performance.now() - scorecardOpenedAt > 900) closeScorecard(); });
    document.body.appendChild(scorecardEl);
    scorecardOpenedAt = performance.now();
    sfx.tada();
    const n = scoreState().today.score;
    speak(scoreCfg.say ? scoreCfg.say(n) : `You got ${n} ${scoreCfg.unit} today! Wow!`);
    clearTimeout(scorecardTimer);
    scorecardTimer = setTimeout(closeScorecard, 25000);
  }
  function closeScorecard() {
    clearTimeout(scorecardTimer);
    if (scorecardEl) { scorecardEl.remove(); scorecardEl = null; }
    if (state.scorecardOpen) { state.scorecardOpen = false; sfx.pop(); }
    markInput();
  }

  const score = {
    /** Turn the scorecard on for this game: { icon, unit, stars: [thresholds], say(n), card() }. */
    setup(opts) {
      Object.assign(scoreCfg, opts || {});
      scoreOn = true;
      scoreState();
      onReady(buildPill);
      return score;
    },
    /** Add to today's score (never goes down). With x, y an icon flies from there to the pill. */
    add(n, x, y) {
      const s = scoreState();
      n = n == null ? 1 : n;
      s.today.score += n;
      s.total += n;
      if (s.today.score > s.best) s.best = s.today.score;
      saveScore();
      if (x != null && y != null) flyToPill(x, y); else bumpPill();
      return s.today.score;
    },
    /** Count something (today and all time). */
    stat(key, n) {
      const s = scoreState();
      n = n == null ? 1 : n;
      s.today.stats[key] = (s.today.stats[key] || 0) + n;
      s.stats[key] = (s.stats[key] || 0) + n;
      saveScore();
      return s.today.stats[key];
    },
    /** Keep the biggest value (e.g. best combo). */
    max(key, value) {
      const s = scoreState();
      s.today.stats[key] = Math.max(s.today.stats[key] || 0, value);
      s.stats[key] = Math.max(s.stats[key] || 0, value);
      saveScore();
    },
    /** Add to a collection (each item once). Returns true if it's new today. */
    collect(key, item) {
      const s = scoreState();
      const today = s.today.collections[key] || (s.today.collections[key] = []);
      const isNew = today.indexOf(item) < 0;
      if (isNew) today.push(item);
      const all = s.collections[key] || (s.collections[key] = []);
      if (all.indexOf(item) < 0) all.push(item);
      saveScore();
      return isNew;
    },
    today() { return scoreState().today; },
    data() { return scoreState(); },
    show() { openScorecard(); },
    hide() { closeScorecard(); },
  };

  /* ------------------------------------------------------------------------
   * One-call setup
   * ---------------------------------------------------------------------- */
  /**
   * BG.init({
   *   game: 'FOLDER',          // folder name; 'home' for the landing page
   *   home: true,              // add the Home button (games only)
   *   homeHref: '../index.html',
   *   muteButton: true,
   *   maxLevel: 5,             // levels offered in the parent panel
   *   extraSettings: [...],    // see parentPanel()
   *   onDifficulty(level),     // parent changed the difficulty override
   *   idleSeconds: 8,
   *   onIdle() {...},          // false to turn the idle helper off
   *   sessionLength: 10,       // minutes, if the parent hasn't chosen one
   *   onSessionEnd() {...},    // stop the game; the bye-bye screen follows
   *   session: true,           // false to skip the session timer
   *   fullscreenFilter(e),     // return false to skip auto-fullscreen for this input
   *   starCursor: true,        // false if the game draws its own cursor (e.g. a paintbrush)
   * })
   */
  function init(opts) {
    opts = opts || {};
    state.game = opts.game || 'home';
    state.maxLevel = opts.maxLevel == null ? 5 : opts.maxLevel; // 0 = no levels, hides the difficulty option
    state.fullscreenFilter = opts.fullscreenFilter || null;
    if (opts.extraSettings) panelConfig.extraSettings = opts.extraSettings;
    if (opts.onDifficulty) panelConfig.onDifficulty = opts.onDifficulty;
    lockKeys();
    onReady(() => {
      if (opts.starCursor !== false) starCursor(); // a game can draw its own cursor instead
      if (opts.muteButton !== false) muteButton();
      if (opts.home !== false && state.game !== 'home') homeButton(opts.homeHref);
      if (opts.onIdle !== false) {
        idle(opts.idleSeconds, typeof opts.onIdle === 'function' ? opts.onIdle : () => buddySay(pick(CONFIG.idlePrompts)));
      }
      if (opts.session !== false) sessionTimer(opts.sessionLength, opts.onSessionEnd);
    });
    if (state.game !== 'home') save(state.game, { lastPlayed: Date.now() });
    return BG;
  }

  /* ------------------------------------------------------------------------
   * PUBLIC API
   * ---------------------------------------------------------------------- */
  const BG = {
    config: CONFIG,
    init,
    // voice and sound
    speak, stopSpeaking, beep, sfx, synth: synthTone, animalSound, cheer, celebrate, tryAgain,
    // visuals
    confetti, wiggle, glow, nearest, pointAt, hidePointer, buddySay,
    // safety
    enterFullscreen, exitFullscreen, lockKeys, starCursor,
    // parents
    parentPanel, openPanel, setMuted, muteButton,
    // timing
    idle, sessionTimer,
    // storage
    save, load, awardSticker, setting, difficulty, name: getName,
    // navigation
    homeButton, goHome,
    // on-screen keyboard and characters
    keyboard, bunny,
    // scorecard and shared content
    score, data: DATA,
    /** True while the parent panel, scorecard or bye-bye screen is up: games should ignore input. */
    isPaused: () => state.panelOpen || state.sessionEnded || state.scorecardOpen,
    get muted() { return settings.muted; },
    get volume() { return settings.volume; },
  };
  window.BG = BG;
})();
