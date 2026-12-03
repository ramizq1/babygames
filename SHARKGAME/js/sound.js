/*
 * Meenu's Shark Maze — music and sound effects.
 *
 * Every sound is optional: if a file is missing, can't be decoded, or the browser refuses to
 * play it, the game simply carries on quietly. Files are looked for in assets/sounds/ first,
 * then in assets/.
 */
(function (root) {
  'use strict';

  var FOLDERS = ['assets/sounds/', 'assets/'];
  var FILES = {
    music: 'backgroundmusic.mp3',
    sharkReleased: 'sharkreleased.wav',
    levelSuccess: 'levelsuccesful.wav',
    levelFailed: 'levelfailed.wav',
    startMoving: 'startmovingbaby.wav',
    levelLoaded: 'levelloaded.wav',
    boosterAppear: 'boosterappear.wav',
    pauser: 'pauser.wav',
    invisibility: 'invisibility.wav',
    speeder: 'speeder.wav',
    superpower: 'superpower.wav'
  };
  var VOLUME = {
    music: 0.35,
    sharkReleased: 0.85,
    levelSuccess: 0.9,
    levelFailed: 0.9,
    startMoving: 0.9,
    levelLoaded: 0.85,
    boosterAppear: 0.85,
    pauser: 0.9,
    invisibility: 0.9,
    speeder: 0.9,
    superpower: 0.95
  };
  var PENDING_MS = 1500; // a sound asked for while still loading still plays if it is ready within this time

  var AC = root.AudioContext || root.webkitAudioContext;
  var canFetch = !!(AC && root.fetch && root.location && root.location.protocol !== 'file:');

  var ctx = null, master = null;
  var status = {};    // key -> 'loading' | 'ready' | 'missing'
  var raw = {};       // key -> ArrayBuffer waiting to be decoded (decoding starts after the first tap)
  var buffers = {};   // key -> AudioBuffer (Web Audio)
  var elements = {};  // key -> HTMLAudioElement (fallback, e.g. when the page is opened from file://)
  var active = {};    // key -> list of handles that can be stopped
  var pending = {};   // key -> { at, run }
  var muted = false;
  var music = null, musicWanted = false;

  function quiet(p) { if (p && typeof p.catch === 'function') p.catch(function () {}); }
  function now() { return Date.now(); }

  function setReady(key) {
    status[key] = 'ready';
    var p = pending[key];
    delete pending[key];
    if (p && now() - p.at < PENDING_MS && !muted) p.run();
  }
  function setMissing(key) {
    status[key] = 'missing';
    delete pending[key];
  }

  // ------------------------------------------------------------------ loading

  function fetchSound(key, i) {
    if (i >= FOLDERS.length) { setMissing(key); return; }
    root.fetch(FOLDERS[i] + FILES[key]).then(function (res) {
      if (!res.ok) { fetchSound(key, i + 1); return null; }
      return res.arrayBuffer();
    }).then(function (data) {
      if (!data) return;
      raw[key] = data;
      if (ctx) decodeSound(key);
    }).catch(function () {
      loadElement(key, 0); // fetch isn't allowed here: fall back to a plain <audio> element
    });
  }

  function decodeSound(key) {
    var data = raw[key];
    if (!data || !ctx) return;
    delete raw[key];
    var done = false;
    function ok(buf) {
      if (done) return;
      done = true;
      buffers[key] = buf;
      setReady(key);
    }
    function bad() {
      if (done) return;
      done = true;
      loadElement(key, 0);
    }
    try {
      var p = ctx.decodeAudioData(data, ok, bad);
      if (p && typeof p.then === 'function') p.then(ok, bad);
    } catch (e) { bad(); }
  }

  function loadElement(key, i) {
    if (i >= FOLDERS.length) { delete elements[key]; setMissing(key); return; }
    var a = new Audio();
    a.preload = 'auto';
    a.addEventListener('error', function () {
      if (elements[key] === a) loadElement(key, i + 1);
    }, { once: true });
    a.src = FOLDERS[i] + FILES[key];
    elements[key] = a;
    setReady(key); // optimistic: if it turns out to be missing, the error handler takes it back
  }

  function loadMusic(i) {
    if (i >= FOLDERS.length) { music = null; return; }
    var a = new Audio();
    a.loop = true;
    a.preload = 'auto';
    a.volume = VOLUME.music;
    a.addEventListener('error', function () {
      if (music !== a) return;
      loadMusic(i + 1);
      if (musicWanted) startMusic();
    }, { once: true });
    a.src = FOLDERS[i] + FILES.music;
    music = a;
  }

  function init() {
    loadMusic(0);
    Object.keys(FILES).forEach(function (key) {
      if (key === 'music') return;
      status[key] = 'loading';
      if (canFetch) fetchSound(key, 0);
      else loadElement(key, 0);
    });
  }

  /** Call from inside a tap/click/key press: browsers only allow sound after the player interacts. */
  function unlock() {
    if (canFetch && !ctx) {
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 1;
        master.connect(ctx.destination);
      } catch (e) {
        ctx = null;
      }
      if (ctx) {
        Object.keys(raw).forEach(decodeSound);
      } else {
        canFetch = false;
        Object.keys(FILES).forEach(function (key) {
          if (key !== 'music' && status[key] !== 'missing' && !elements[key]) loadElement(key, 0);
        });
      }
    }
    if (ctx) {
      if (ctx.state === 'suspended') { try { quiet(ctx.resume()); } catch (e) { /* ignore */ } }
      try { // a silent blip inside the tap wakes audio up on iPhones
        var b = ctx.createBuffer(1, 1, 22050);
        var s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
      } catch (e) { /* ignore */ }
    }
  }

  // ------------------------------------------------------------------ playing

  function track(key, h) { (active[key] = active[key] || []).push(h); }
  function untrack(key, h) {
    var list = active[key];
    if (!list) return;
    var i = list.indexOf(h);
    if (i >= 0) list.splice(i, 1);
  }

  /** Play a sound now (or after `delay` seconds). Returns false if it can't be played. */
  function play(key, delay) {
    delay = delay || 0;
    if (muted) return false;
    if (status[key] === 'loading') {
      pending[key] = { at: now(), run: function () { play(key, delay); } };
      return true;
    }
    if (status[key] !== 'ready') return false;

    var buf = buffers[key];
    if (buf && ctx) {
      try {
        if (ctx.state === 'suspended') quiet(ctx.resume());
        var src = ctx.createBufferSource();
        var gain = ctx.createGain();
        gain.gain.value = VOLUME[key] || 1;
        src.buffer = buf;
        src.connect(gain);
        gain.connect(master);
        var h = { stop: function () { try { src.stop(); } catch (e) { /* ignore */ } untrack(key, h); } };
        src.onended = function () { untrack(key, h); };
        track(key, h);
        src.start(ctx.currentTime + delay);
        return true;
      } catch (e) {
        return false;
      }
    }

    var el = elements[key];
    if (!el) return false;
    var timer = null;
    var h2 = {
      clip: null,
      stop: function () {
        if (timer) clearTimeout(timer);
        timer = null;
        if (h2.clip) { try { h2.clip.pause(); } catch (e) { /* ignore */ } }
        untrack(key, h2);
      }
    };
    function fire() {
      timer = null;
      if (muted) { untrack(key, h2); return; }
      var clip = el.cloneNode(true);
      clip.volume = VOLUME[key] || 1;
      h2.clip = clip;
      clip.addEventListener('ended', function () { untrack(key, h2); });
      clip.addEventListener('error', function () { untrack(key, h2); });
      try { quiet(clip.play()); } catch (e) { untrack(key, h2); }
    }
    track(key, h2);
    if (delay > 0) timer = setTimeout(fire, delay * 1000);
    else fire();
    return true;
  }

  function duration(key) {
    if (buffers[key]) return buffers[key].duration;
    var el = elements[key];
    if (el && isFinite(el.duration) && el.duration > 0) return el.duration;
    return 0.5;
  }

  /** Play a sound `times` times with a `gap`-second pause between the end of one play and the next. */
  function playRepeated(key, times, gap) {
    if (muted) return false;
    if (status[key] === 'loading') {
      pending[key] = { at: now(), run: function () { playRepeated(key, times, gap); } };
      return true;
    }
    var step = duration(key) + gap, any = false;
    for (var i = 0; i < times; i++) any = play(key, i * step) || any;
    return any;
  }

  function stop(key) {
    delete pending[key];
    (active[key] || []).slice().forEach(function (h) { h.stop(); });
  }

  function stopAll() {
    Object.keys(active).forEach(stop);
    pending = {};
  }

  function isPlaying(key) { return !!(active[key] && active[key].length); }

  // ------------------------------------------------------------------ music

  function startMusic() {
    musicWanted = true;
    if (!music || muted || (root.document && root.document.hidden)) return;
    try { quiet(music.play()); } catch (e) { /* ignore */ }
  }
  function pauseMusic() {
    if (music) { try { music.pause(); } catch (e) { /* ignore */ } }
  }
  function resumeMusic() {
    if (musicWanted && music && music.paused) startMusic();
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 1;
    if (muted) {
      stopAll();
      pauseMusic();
    } else if (musicWanted) {
      startMusic();
    }
  }

  root.Sound = {
    init: init,
    unlock: unlock,
    play: play,
    playRepeated: playRepeated,
    stop: stop,
    stopAll: stopAll,
    isPlaying: isPlaying,
    startMusic: startMusic,
    pauseMusic: pauseMusic,
    resumeMusic: resumeMusic,
    setMuted: setMuted,
    isMuted: function () { return muted; },
    status: function (key) { return status[key] || (key === 'music' ? (music ? 'ready' : 'missing') : 'missing'); }
  };
})(window);
