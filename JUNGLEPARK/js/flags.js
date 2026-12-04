/* ==========================================================================
   Jungle Park: THE FLAG GAME ("FlagGuessr"). A big flag pole stands where the
   globe was (the parent panel picks: the flag game, the globe game, or nothing).
   - Meenu walks up to the pole: the voice says a country ("Where is the flag of
     India?") and three flag pictures show along the bottom.
   - ◀ ▶ choose, SPACE = this one (or click a flag).
   - Not that one? A soft "boop", that card greys out and the voice says which
     country it was. The right one goes up the pole quickly (the old flag comes
     down first), the country's name is called out twice at full volume (the
     first time while the flag is going up), and she gets a star at the top.
     Until that's over the game can't start again (the bubble shows ⏳). It all
     takes about 2.5 seconds (5.6 before v3.3): she can play again as soon as
     the second call-out starts (flags.openDuringLastCall), and the next
     question is said when the name has finished. SPACE pressed meanwhile starts
     the next flag question straight away.
   - SPACE can't pick for a moment after the flags show (flags.chooseDelay), so a
     quick double press at the pole doesn't pick the middle flag by accident.
   The flag on the pole is a waving 3D cloth with the picture on it. The pictures
   are assets/FLAGS/<code>.jpg; tools/update_flags.bat packs them into
   js/flagpics.js (JP.FLAG_PICS). (Opened from the folder (file://), a picture
   file can't become part of the 3D world, but one written into a script can.)
   Country names: js/config.js -> flags.names. Settings: js/config.js -> flags.
   The pole itself is MODELS.flagPole (js/models.js); the activity that runs the
   game is KINDS.flags (js/activities.js); main.js makes this as def.flagGame.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M } = JP;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const ease = u => u * u * (3 - 2 * u);
  /** "Where is {name}?" -> "Where is India?" */
  const fill = (line, w) => cap(line.replace(/\{(\w+)\}/g, (m, k) => (w[k] !== undefined ? w[k] : m)));

  /** The countries we have a picture and a name for: [{ code, name ("United States"), say ("the United States"), pic }].
   *  A picture with no name in config (or the same picture twice, like Bouvet Island = Norway) is left out. */
  function countries(C) {
    const pics = JP.FLAG_PICS || {}, names = C.names || {}, seen = {};
    const out = [];
    Object.keys(pics).sort().forEach(code => {
      const say = names[code];
      if (!say || seen[pics[code]]) return;
      seen[pics[code]] = true;
      out.push({ code, name: say.replace(/^the\s+/i, ''), say, pic: pics[code] });
    });
    return out;
  }

  class FlagGame {
    /** env: { renderer, cfg (JP.CONFIG), def (the pole's activity), say(text, prio), announce(text) -> Promise,
     *         beep(note, dur, opts), confetti(x, y, n), playing() (is she at the pole?),
     *         lastFlag(), keepFlag(code) (the flag that stays up), onRight(country, flagCenter), onWrong(country, picked) } */
    constructor(env) {
      this.env = env;
      this.C = env.cfg.flags;
      this.def = env.def;
      this.list = countries(this.C);
      this.recent = [];       // countries asked lately (not asked again for a while)
      this.phase = 'idle';    // 'ask' -> 'right' -> 'lower' -> 'swap' -> 'raise' -> 'call' -> 'idle'
      this.t = 0;             // seconds in this phase
      this.time = 0;          // for the waving
      this.shown = null;      // the country on the pole
      this.ready = false;     // its picture is on the cloth
      this.h = 0;             // 0 = the flag at the bottom of the pole, 1 = at the top
      this.next = null;       // the country going up next
      this.round = null;      // { target, options: [country], wrong: [index] }
      this.sel = 0;
      this.idle = 0;
      this.imgs = {};
      // the waving cloth: the flag picture on a canvas, redrawn when the flag changes
      this.canvas = document.createElement('canvas');
      this.canvas.width = 512;
      this.canvas.height = 256;
      const g = this.canvas.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 512, 256);
      this.texture = env.renderer.texture(this.canvas);
      this.aspect = 1.5;
      this.cloth = env.renderer.mesh(new JP.Builder(), { texture: this.texture });
      this.cloth.visible = false;
      this.buildMenu();
      // the flag she raised last time is still up
      const last = env.lastFlag ? env.lastFlag() : null;
      const c = last && this.list.find(k => k.code === last);
      if (c) { this.h = 1; this.setFlag(c); }
    }

    /** True while a flag is going up and its name is being called (the game can't start again yet). */
    locked() { return this.phase !== 'idle' && this.phase !== 'ask'; }
    /** She cheers while it goes up. */
    get cheering() { return this.locked(); }

    /* ---------- the picture on the cloth ---------- */
    image(c) {
      let im = this.imgs[c.code];
      if (!im) { im = this.imgs[c.code] = new Image(); im.src = c.pic; }
      return im;
    }
    setFlag(c) {
      this.shown = c;
      this.ready = false;
      const im = this.image(c);
      const draw = () => {
        if (this.shown !== c) return;
        this.canvas.getContext('2d').drawImage(im, 0, 0, this.canvas.width, this.canvas.height);
        this.aspect = im.naturalWidth / im.naturalHeight || 1.5;
        this.env.renderer.updateTexture(this.texture, this.canvas);
        this.ready = true;
      };
      if (im.complete && im.naturalWidth) draw(); else im.addEventListener('load', draw, { once: true });
    }

    /* ---------- the three flags to choose from (DOM, along the bottom) ---------- */
    buildMenu() {
      const m = this.menuEl = document.createElement('div');
      m.className = 'flag-menu';
      m.innerHTML = '<div class="flag-title"></div><div class="flag-cards"></div><div class="flag-hint">◀ ▶ then SPACE, or click a flag</div>';
      ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'].forEach(t => m.addEventListener(t, e => e.stopPropagation()));
      document.body.appendChild(m);
      this.titleEl = m.children[0];
      this.cardsEl = m.children[1];
    }
    openMenu() {
      const r = this.round;
      this.cardsEl.innerHTML = '';
      r.options.forEach((c, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'flag-card';
        const im = document.createElement('img');
        im.alt = '';
        im.draggable = false;
        im.src = c.pic;
        b.appendChild(im);
        b.addEventListener('pointerdown', e => {
          e.preventDefault(); // don't keep focus (Space would press it)
          e.stopPropagation();
          if (e.button > 0 || (window.BG && BG.isPaused())) return;
          this.choose(i);
        });
        this.cardsEl.appendChild(b);
      });
      this.titleEl.textContent = fill(this.C.title || 'Where is the flag of {name}?', { name: r.target.say });
      this.menuEl.classList.remove('done');
      this.menuEl.classList.add('show');
      this.highlight();
    }
    closeMenu() { this.menuEl.classList.remove('show'); }
    highlight() { [...this.cardsEl.children].forEach((c, i) => c.classList.toggle('on', i === this.sel)); }

    /* ---------- a round ---------- */
    /** She came to the pole: a new country to find. False if there's nothing to play (yet). */
    begin() {
      if (this.locked() || !this.list.length) return false;
      const n = Math.max(1, Math.min(this.C.choices || 3, this.list.length));
      const fresh = this.list.filter(c => this.recent.indexOf(c.code) < 0 && c !== this.shown);
      const target = pick(fresh.length ? fresh : this.list);
      this.recent.push(target.code);
      while (this.recent.length > Math.min(this.C.noRepeat || 6, Math.max(0, this.list.length - n))) this.recent.shift();
      const options = shuffle([target].concat(shuffle(this.list.filter(c => c !== target)).slice(0, n - 1)));
      this.round = { target, options, wrong: [] };
      this.sel = Math.floor(options.length / 2);
      this.phase = 'ask';
      this.t = 0;
      this.openedAt = this.time; // SPACE waits a moment (chooseDelay) before it can pick
      this.image(target); // start decoding it now: it goes up the pole soon
      this.openMenu();
      this.ask();
      return true;
    }
    ask() {
      this.idle = 0;
      if (this.talking) { this.askWhenQuiet = true; return; } // the name is still being called out: right after it
      this.askWhenQuiet = false;
      this.env.say(fill(pick(this.C.askLines), { name: this.round.target.say }), 3);
    }
    /** A key while she's at the pole. True = the flag game used it. */
    key(code, repeat) {
      const go = code === 'Space' || code === 'Enter' || code === 'NumpadEnter';
      if (this.phase !== 'ask') { // the flag is going up: Space asks for the next one (straight after), the arrows walk away
        if (go && !repeat) { if (this.locked()) this.again = true; else this.begin(); } // (idle: she's still here, play on)
        return go;
      }
      const L = code === 'ArrowLeft' || code === 'KeyA', R = code === 'ArrowRight' || code === 'KeyD';
      if (L || R) { if (!repeat) this.move(L ? -1 : 1, true); return true; }
      if (go) { if (!repeat && this.time - (this.openedAt || 0) >= (this.C.chooseDelay || 0)) this.choose(this.sel); return true; }
      return false; // up / down walk away
    }
    /** The next card she hasn't tried yet, to the left or right. */
    move(d, sound) {
      const r = this.round, n = r.options.length;
      for (let k = 1; k <= n; k++) {
        const i = (((this.sel + d * k) % n) + n) % n;
        if (r.wrong.indexOf(i) < 0) { this.sel = i; break; }
      }
      this.highlight();
      this.idle = 0;
      if (sound) this.env.beep(560 + this.sel * 110, 0.06, { type: 'triangle', volume: 0.1 });
    }
    choose(i) {
      const r = this.round;
      if (this.phase !== 'ask' || !r || r.wrong.indexOf(i) >= 0) return;
      const C = this.C, card = this.cardsEl.children[i], c = r.options[i];
      this.sel = i;
      this.highlight();
      this.idle = 0;
      if (c !== r.target) { // a soft "boop", and which country that one was
        r.wrong.push(i);
        if (card) card.classList.add('wrong');
        this.env.beep(330, 0.13, { type: 'triangle', volume: 0.14 });
        this.env.beep(262, 0.22, { type: 'triangle', delay: 0.14, volume: 0.14 });
        this.env.say(fill(pick(C.wrongLines), { picked: c.say, name: r.target.say }), 3);
        if (this.env.onWrong) this.env.onWrong(r.target, c);
        this.move(1, false);
        return;
      }
      // the right one!
      if (card) {
        card.classList.add('right');
        const b = card.getBoundingClientRect();
        if (this.env.confetti) this.env.confetti(b.left + b.width / 2, b.top + b.height / 2, 40);
      }
      this.menuEl.classList.add('done');
      ['C6', 'E6', 'G6', 'C7'].forEach((note, k) => this.env.beep(note, 0.16, { type: 'sine', delay: k * 0.08, volume: 0.15 }));
      if (C.rightLines && C.rightLines.length) this.env.say(pick(C.rightLines), 3);
      this.next = r.target;
      this.phase = 'right';
      this.t = 0;
    }
    /** She walked away while choosing: the flags go away. (A flag already going up keeps going.) */
    leave() {
      if (this.phase !== 'ask') return;
      this.closeMenu();
      this.phase = 'idle';
      this.round = null;
    }
    /** The parent switched the spot to something else: stop at once (a flag on its way up is just up). */
    reset() {
      this.closeMenu();
      if (this.locked() && this.next) {
        if (this.shown !== this.next) this.setFlag(this.next);
        if (this.env.keepFlag) this.env.keepFlag(this.next.code);
      }
      this.h = this.shown ? 1 : 0;
      this.phase = 'idle';
      this.round = null;
      this.next = null;
      this.again = false;
      this.talking = false;
      this.askWhenQuiet = false;
    }
    /** The middle of the flag (world), for the stars to fly from. */
    flagCenter() {
      const P = this.def.pole, s = this.size();
      return M.point(P.T, [P.r + s.w / 2, this.topY() - s.h / 2, 0]);
    }
    size() {
      const C = this.C, h = C.flagHeight || 1.1;
      return { h, w: Math.max(h * 0.75, Math.min(C.maxWidth || 2, h * this.aspect)) };
    }
    topY() { const P = this.def.pole; return P.low + (P.high - P.low) * ease(this.h); }

    /* ---------- every frame ---------- */
    update(dt, night) {
      const C = this.C;
      this.time += dt;
      this.t += dt;
      if (this.phase === 'ask') {
        this.idle += dt;
        if (this.idle > (C.askAgainAfter || 9)) this.ask();
        if (this.env.playing && !this.env.playing()) this.leave(); // she walked off
      } else if (this.phase === 'right') {
        if (this.t > (C.rightTime !== undefined ? C.rightTime : 1.0)) { // the cards go, and the old flag comes down first
          this.closeMenu();
          this.phase = this.shown && this.h > 0.02 ? 'lower' : 'swap';
          this.t = 0;
        }
      } else if (this.phase === 'lower') {
        this.h = Math.max(0, this.h - dt / (C.lowerTime || 0.9));
        if (this.h <= 0) { this.phase = 'swap'; this.t = 0; }
      } else if (this.phase === 'swap') {
        this.setFlag(this.next);
        this.h = 0;
        this.phase = 'raise';
        this.t = 0;
        this.note = 0;
        this.waitPic = 0;
        this.calls = 0;
        this.talking = false;
        this.callAt = C.callWhileRaising === false ? Infinity : this.time + (C.firstCallAfter || 0);
      } else if (this.phase === 'raise') {
        if (!this.talking && this.calls === 0 && this.time >= this.callAt) this.callOut();
        if (!this.ready && (this.waitPic += dt) < 2) this.t = 0; // wait (2 s at most) for the picture
        this.h = Math.min(1, this.t / (C.raiseTime || 3.6));
        // a little tune that climbs with the flag
        const notes = C.raiseNotes || ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'];
        const k = Math.min(notes.length, Math.floor(this.h * notes.length + 0.5));
        while (this.note < k) { this.env.beep(notes[this.note], 0.16, { type: 'triangle', volume: 0.09 }); this.note++; }
        if (this.h >= 1) { // at the top: a star, and the name (again)
          this.phase = 'call';
          this.t = 0;
          if (this.calls === 0 && !this.talking) this.callAt = this.time + (C.firstCallAfter || 0);
          if (this.env.keepFlag) this.env.keepFlag(this.shown.code);
          if (this.env.onRight) this.env.onRight(this.shown, this.flagCenter());
        }
      } else if (this.phase === 'call') {
        const total = C.calls || 2;
        if (!this.talking && this.time >= this.callAt && this.calls < total) this.callOut();
        // over (or the last call-out has started and the game may open meanwhile): she can play again
        if (this.calls >= total && (!this.talking || C.openDuringLastCall !== false)) {
          this.phase = 'idle'; this.next = null; this.round = null;
          // SPACE was pressed meanwhile and she's still here: the next question at once
          if (this.again && (!this.env.playing || this.env.playing())) { this.again = false; this.begin(); }
          this.again = false;
        }
      }
      this.updateCloth(night || 0);
    }

    /** Call the country's name out loud (env.announce); the next one callGap seconds after it's said. */
    callOut() {
      const C = this.C, me = this.shown;
      this.talking = true;
      this.calls++;
      const done = () => {
        if (this.shown !== me || !this.talking) return; // (reset meanwhile)
        this.talking = false;
        this.callAt = this.time + (this.calls >= (C.calls || 2) ? 0 : (C.callGap || 0));
        if (this.askWhenQuiet && this.phase === 'ask' && this.round) this.ask(); // the next question waited for the name
      };
      Promise.resolve(this.env.announce(cap(me.name) + '!')).then(done, done);
    }

    /** The cloth waves from the pole: a grid rebuilt every frame (it's small). */
    updateCloth(night) {
      const mesh = this.cloth, P = this.def.pole;
      mesh.visible = !!(this.shown && this.ready);
      if (!mesh.visible) return;
      const w = this.C.wave || {}, amp = w.amp || 0.07, speed = w.speed || 4.2, waves = w.waves || 1.6;
      const s = this.size(), W = s.w, H = s.h, top = this.topY(), t = this.time;
      const NX = 14, NY = 5;
      const pos = (u, v) => {
        const ph = u * waves * Math.PI * 2 - t * speed + v * 0.5;
        const a = amp * Math.pow(u, 1.15) * (1 + 0.25 * Math.sin(t * 0.9));
        return [P.r + u * W * (1 - 0.04 * u), top - v * H - 0.05 * u * u, a * Math.sin(ph)];
      };
      const nrm = (u, v) => {
        const ph = u * waves * Math.PI * 2 - t * speed + v * 0.5;
        const a = amp * Math.pow(u, 1.15);
        const dz = (a * Math.cos(ph) * waves * Math.PI * 2) / W; // how fast the cloth bends along its width
        const l = Math.hypot(dz, 1);
        return [-dz / l, 0, 1 / l];
      };
      const b = new JP.Builder();
      b.push().transform(P.T);
      for (let i = 0; i < NX; i++) {
        for (let j = 0; j < NY; j++) {
          const u0 = i / NX, u1 = (i + 1) / NX, v0 = j / NY, v1 = (j + 1) / NY;
          const A = pos(u0, v0), B = pos(u1, v0), Cc = pos(u1, v1), D = pos(u0, v1);
          const nA = nrm(u0, v0), nB = nrm(u1, v0), nC = nrm(u1, v1), nD = nrm(u0, v1);
          b.triS(A, B, Cc, nA, nB, nC, '#ffffff', [u0, v0], [u1, v0], [u1, v1]);
          b.triS(A, Cc, D, nA, nC, nD, '#ffffff', [u0, v0], [u1, v1], [u0, v1]);
        }
      }
      b.pop();
      this.env.renderer.reshape(mesh, b);
      const glow = 0.3 * night; // lit up a little at night, so you can still see it
      mesh.emissive = [glow, glow, glow];
    }
    meshes() { return [this.cloth]; }
  }

  FlagGame.countries = countries;
  JP.FlagGame = FlagGame;
})(window.JP);
