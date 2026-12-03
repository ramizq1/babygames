/* ==========================================================================
   Animal Piano: a key-to-sound explorer.
   Every letter key is an animal (C = cow, D = dog, P = pig...): press it and
   the animal pops up big with its letter and makes its noise. The number
   keys are a little piano (1 = C ... 0 = E).
   Song mode (the 🎵 button, Enter, or when she's been quiet): the voice
   shows 3 keys lighting up in order and she copies them. Any key she presses
   still plays; there's no failing.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * CONFIG: easy to tweak
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    // letter -> animal: emoji, the word the voice says, and which synthesized noise plays
    animals: {
      A: { emoji: '🐊', name: 'Alligator', sound: 'alligator' },
      B: { emoji: '🐝', name: 'Bee', sound: 'bee' },
      C: { emoji: '🐄', name: 'Cow', sound: 'cow' },
      D: { emoji: '🐶', name: 'Dog', sound: 'dog' },
      E: { emoji: '🐘', name: 'Elephant', sound: 'elephant' },
      F: { emoji: '🐸', name: 'Frog', sound: 'frog' },
      G: { emoji: '🐐', name: 'Goat', sound: 'goat' },
      H: { emoji: '🐴', name: 'Horse', sound: 'horse' },
      I: { emoji: '🐛', name: 'Inchworm', sound: 'worm' },
      J: { emoji: '🐆', name: 'Jaguar', sound: 'tiger' },
      K: { emoji: '🐱', name: 'Kitty', sound: 'cat' },
      L: { emoji: '🦁', name: 'Lion', sound: 'lion' },
      M: { emoji: '🐵', name: 'Monkey', sound: 'monkey' },
      N: { emoji: '🐦', name: 'Nightingale', sound: 'bird' },
      O: { emoji: '🦉', name: 'Owl', sound: 'owl' },
      P: { emoji: '🐷', name: 'Pig', sound: 'pig' },
      Q: { emoji: '🦆', name: 'Quack quack duck', sound: 'duck' },
      R: { emoji: '🐓', name: 'Rooster', sound: 'rooster' },
      S: { emoji: '🐑', name: 'Sheep', sound: 'sheep' },
      T: { emoji: '🐯', name: 'Tiger', sound: 'tiger' },
      U: { emoji: '🦄', name: 'Unicorn', sound: 'unicorn' },
      V: { emoji: '🐍', name: 'Viper snake', sound: 'snake' },
      W: { emoji: '🐳', name: 'Whale', sound: 'whale' },
      X: { emoji: '🦊', name: 'Fox', sound: 'fox' },
      Y: { emoji: '🐂', name: 'Yak', sound: 'yak' },
      Z: { emoji: '🦓', name: 'Zebra', sound: 'zebra' },
    },
    // number keys -> piano notes and their colors
    notes: { 1: 'C4', 2: 'D4', 3: 'E4', 4: 'F4', 5: 'G4', 6: 'A4', 7: 'B4', 8: 'C5', 9: 'D5', 0: 'E5' },
    noteColors: { 1: '#ff4d6d', 2: '#ff9f1c', 3: '#f4b400', 4: '#2ec27e', 5: '#00b4d8', 6: '#3a86ff', 7: '#9b5de5', 8: '#ff70a6', 9: '#e76f51', 0: '#8ac926' },
    // song mode: 3 keys to copy (codes as on the keyboard)
    songs: [
      { name: 'Twinkle twinkle!', keys: ['Digit1', 'Digit1', 'Digit5'] },
      { name: 'Little star!', keys: ['Digit6', 'Digit6', 'Digit5'] },
      { name: 'Mary had a little lamb!', keys: ['Digit3', 'Digit2', 'Digit1'] },
      { name: 'Do re mi!', keys: ['Digit1', 'Digit2', 'Digit3'] },
      { name: 'Cow, dog, pig!', keys: ['KeyC', 'KeyD', 'KeyP'] },
      { name: 'Moo, baa, neigh!', keys: ['KeyC', 'KeyS', 'KeyH'] },
    ],
    speechGapMs: 600,          // when she mashes keys, say only the newest animal
    songWaitMs: 15000,         // song mode ends quietly if she doesn't play for this long
    stickerAfterSongs: 2,      // songs played in one visit for a star sticker
  };

  /* ------------------------------------------------------------------------
   * Setup
   * ---------------------------------------------------------------------- */
  const stage = document.getElementById('stage');
  const show = document.getElementById('show');
  const showLetter = document.getElementById('showLetter');
  const showPic = document.getElementById('showPic');
  const songBtn = document.getElementById('songBtn');
  const kbEl = document.getElementById('keyboard');

  let running = true;
  let song = null;            // { keys, step } while song mode is on
  let songTimer = null;
  let demoPlaying = false;
  let songsPlayed = 0;
  let stickerGiven = false;
  let idleTurn = 0;

  BG.init({
    game: 'ANIMALPIANO',
    maxLevel: 0,
    extraSettings: [
      { key: 'sayNames', label: 'Say the animal names', type: 'checkbox', value: true },
    ],
    onIdle,
    onSessionEnd: () => { running = false; endSong(); },
  });

  const kb = BG.keyboard(kbEl, { heightShare: 0.44, maxKey: 80 });
  decorateKeys();
  layout();
  addEventListener('resize', layout);
  setTimeout(() => BG.buddySay('Press a key to hear an animal!', kbEl), 900);

  /* ------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
  function letterColor(L) {
    const hue = Math.round(('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(L) * 137.508) % 360);
    return `hsl(${hue}, 85%, ${hue > 35 && hue < 100 ? 42 : 52}%)`;
  }

  /** Put an animal (and its letter) on every letter key, and colored notes on the number keys. */
  function decorateKeys() {
    Object.entries(kb.keys).forEach(([code, el]) => {
      if (/^Key[A-Z]$/.test(code)) {
        const L = code.slice(3);
        el.innerHTML = `<span class="em">${CONFIG.animals[L].emoji}</span><span class="lt">${L}</span>`;
      } else if (/^Digit\d$/.test(code)) {
        const d = code.slice(5);
        el.classList.add('note');
        el.style.setProperty('--nc', CONFIG.noteColors[d]);
        el.innerHTML = `<span class="em">♪</span><span class="lt">${d}</span>`;
      }
    });
  }

  function layout() {
    kb.layout();
    const kbTop = kbEl.getBoundingClientRect().top;
    stage.style.setProperty('--stage-h', Math.max(120, kbTop - 70 - 20) + 'px');
  }

  /* ------------------------------------------------------------------------
   * Playing a key
   * ---------------------------------------------------------------------- */
  let lastSpeak = 0;
  let speakTimer = null;
  function sayNewest(text) {
    clearTimeout(speakTimer);
    const delay = Math.max(700, lastSpeak + CONFIG.speechGapMs - performance.now()); // let the animal noise come first
    speakTimer = setTimeout(() => { lastSpeak = performance.now(); BG.speak(text); }, delay);
  }

  function popShow(letter, pic, color) {
    showLetter.textContent = letter;
    showLetter.style.setProperty('--c', color);
    showPic.textContent = pic;
    show.classList.remove('pop');
    void show.offsetWidth;
    show.classList.add('pop');
  }

  function playNote(d, quiet) {
    const note = CONFIG.notes[d];
    BG.beep(note, 0.9, { type: 'triangle', volume: 0.32 });
    BG.beep(note, 0.6, { type: 'sine', volume: 0.1, delay: 0.005 });
    kb.light('Digit' + d, CONFIG.noteColors[d], 400);
    popShow('', '\u{1F3B5}', CONFIG.noteColors[d]);
    if (!quiet) { /* notes speak for themselves */ }
  }

  function playAnimal(L, quiet) {
    const a = CONFIG.animals[L];
    BG.animalSound(a.sound);
    kb.light('Key' + L, letterColor(L), 500);
    popShow(L, a.emoji, letterColor(L));
    if (!quiet && BG.setting('sayNames', true)) sayNewest(`${a.name}!`);
  }

  /** Any key: animals on letters, notes on numbers, a surprise animal on Space. Returns the code that played. */
  function playCode(code, key) {
    if (/^[a-z]$/i.test(key) || /^Key[A-Z]$/.test(code)) {
      const L = /^[a-z]$/i.test(key) ? key.toUpperCase() : code.slice(3);
      playAnimal(L);
      return 'Key' + L;
    }
    const d = /^[0-9]$/.test(key) ? key : (/^(Digit|Numpad)[0-9]$/.test(code) ? code.slice(-1) : null);
    if (d !== null) { playNote(d); return 'Digit' + d; }
    if (code === 'Space') {
      const L = pick(Object.keys(CONFIG.animals));
      playAnimal(L);
      return 'Space';
    }
    BG.sfx.twinkle();
    return code;
  }

  /* ------------------------------------------------------------------------
   * Song mode: watch 3 keys light up, then copy them
   * ---------------------------------------------------------------------- */
  async function startSong() {
    if (song || demoPlaying || !running) return;
    const s = pick(CONFIG.songs);
    song = { keys: s.keys, step: 0 };
    demoPlaying = true;
    songBtn.classList.add('on');
    BG.hidePointer();
    await Promise.race([BG.speak(`Let's play a song! ${s.name} Watch!`), wait(4500)]);
    for (const code of s.keys) {
      if (!song || !running) return;
      kb.hint(code, true);
      if (code.startsWith('Digit')) playNote(code.slice(5), true); else playAnimal(code.slice(3), true);
      await wait(900);
      kb.hint(code, false);
      await wait(150);
    }
    demoPlaying = false;
    if (!song) return;
    await Promise.race([BG.speak('Your turn!'), wait(2000)]);
    showNextSongKey();
  }

  function showNextSongKey() {
    if (!song) return;
    kb.clearHints();
    const code = song.keys[song.step];
    kb.hint(code, true);
    BG.pointAt(kb.keys[code], 2500);
    clearTimeout(songTimer);
    songTimer = setTimeout(endSong, CONFIG.songWaitMs); // no pressure: it just ends quietly
  }

  function songKeyPressed(code) {
    if (!song || demoPlaying) return;
    if (code !== song.keys[song.step]) return; // other keys just play, nothing wrong
    song.step++;
    if (song.step < song.keys.length) { showNextSongKey(); return; }
    // she played the whole song
    endSong();
    songsPlayed++;
    BG.sfx.tada();
    BG.confetti();
    setTimeout(() => BG.speak('You played a song! Hooray!'), 500);
    if (!stickerGiven && songsPlayed >= CONFIG.stickerAfterSongs) { stickerGiven = true; BG.awardSticker(); }
  }

  function endSong() {
    clearTimeout(songTimer);
    song = null;
    demoPlaying = false;
    kb.clearHints();
    songBtn.classList.remove('on');
  }

  /* ------------------------------------------------------------------------
   * Input
   * ---------------------------------------------------------------------- */
  addEventListener('keydown', e => {
    if (BG.isPaused() || !running || e.repeat) return;
    if (e.key === 'Enter' && !song) { startSong(); return; }
    if (demoPlaying) return; // let her watch the song first
    const code = playCode(e.code || '', e.key || '');
    songKeyPressed(code);
  });

  addEventListener('pointerdown', e => {
    if (BG.isPaused() || !running || e.button > 0) return;
    if (e.target.closest && e.target.closest('.bg-home-btn, .bg-mute')) return;
    if (BG.nearest(e.clientX, e.clientY, [songBtn], 10)) { BG.sfx.pop(); startSong(); return; }
    if (demoPlaying) return;
    const keyEl = BG.nearest(e.clientX, e.clientY, Object.values(kb.keys), 6);
    if (keyEl) {
      const code = keyEl.dataset.code;
      const played = playCode(code, kb.keyChar(code));
      songKeyPressed(played);
      return;
    }
    BG.confetti(e.clientX, e.clientY, 10);
    BG.sfx.twinkle();
  });

  /* ------------------------------------------------------------------------
   * Idle: offer a song, or suggest pressing a key
   * ---------------------------------------------------------------------- */
  function onIdle() {
    if (song) {
      if (!demoPlaying) { const code = song.keys[song.step]; BG.pointAt(kb.keys[code]); BG.speak('Press the shining key!'); }
      return;
    }
    if (idleTurn++ % 2 === 0) startSong();
    else BG.buddySay('Press a key to hear an animal!', kbEl);
  }
})();
