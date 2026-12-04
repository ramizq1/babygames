/* ==========================================================================
   Jungle Park: THE WHITEBOARD GAME. A big whiteboard near the merry-go-round,
   with a teacher beside it pointing at it with a long stick.
   - Meenu walks up to the board: the voice says the topic and asks for a
     picture ("Vehicles! Where is the bus?"), and three pictures from that
     topic show along the bottom.
   - ◀ ▶ choose, SPACE = this one (or click a picture). SPACE can't pick for a
     moment after the pictures show (board.chooseDelay).
   - Not that one? A soft "boop", that card greys out and the voice says what
     it was. The right one goes up on the board, big, with its name written
     under it, she gets a star, and the name is called out loud. Then the next
     question, until she walks away (▲ / ▼).
   - Every question picks a random topic (board.topicOrder 'random', never the
     same topic twice in a row); the three pictures always come from that one
     topic, never mixed. The parent can keep it to one topic, or make it take
     turns (board.perTopic from a topic, then the next one in board.order).
   The teacher only moves his stick arm: it rests on the board and taps.
   The pictures are assets/Objects/<topic>/<name>.jpg; tools/update_objects.bat
   packs them into js/objectpics.js (JP.OBJECT_PICS): opened from the folder
   (file://), a picture file can't go on the 3D board, but one written into a
   script can. Topic titles and questions: js/config.js -> board.
   The board itself is MODELS.whiteboard (js/models.js); the activity that runs
   the game is KINDS.board (js/activities.js); main.js makes this as def.boardGame.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M, V } = JP;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const SMALL = ['of', 'the', 'and'];
  const titleCase = s => s.split(' ').map((w, i) => (i && SMALL.indexOf(w) >= 0 ? w : cap(w))).join(' ');
  /** "Where is {name}?" -> "Where is the bus?" */
  const fill = (line, w) => cap(line.replace(/\{(\w+)\}/g, (m, k) => (w[k] !== undefined ? w[k] : m)));
  const FONT = '"Comic Sans MS", "Segoe Print", "Chalkboard SE", "Marker Felt", sans-serif';
  const CW = 1024, CH = 600; // the board's picture (canvas pixels)

  /** The topics we have pictures for, in board.order:
   *  [{ key, title, ask: [lines], items: [{ key ('bell pepper'), show ('Bell pepper'), say ('the bell pepper'), pic, topic }] }] */
  function topics(C) {
    const pics = JP.OBJECT_PICS || {}, T = C.topics || {}, order = C.order || [], names = C.names || {};
    const keys = order.filter(k => pics[k]).concat(Object.keys(pics).filter(k => order.indexOf(k) < 0).sort());
    const out = [];
    keys.forEach(key => {
      const t = T[key] || {};
      const items = Object.keys(pics[key]).sort().map(name => {
        const show = names[name] || (t.titleCase ? titleCase(name) : cap(name));
        const the = t.the !== false && (t.noThe || []).indexOf(name) < 0;
        return { key: name, show, say: (the ? 'the ' : '') + (t.titleCase || names[name] ? show : name), pic: pics[key][name], topic: key };
      });
      if (items.length >= 2) out.push({ key, title: t.title || cap(key), ask: t.ask || ['Where is {name}?', 'Find {name}!'], items });
    });
    return out;
  }

  class BoardGame {
    /** env: { renderer, cfg (JP.CONFIG), def (the board's activity), say(text, prio), announce(text, voice) -> Promise,
     *         beep(note, dur, opts), confetti(x, y, n), playing() (is she at the board?), topicSetting() ('all' or a topic),
     *         loadState(), saveState(o) (which topic it's on), onRight(item, boardPoint), onWrong(item, picked) } */
    constructor(env) {
      this.env = env;
      this.C = env.cfg.board;
      this.def = env.def;
      this.list = topics(this.C);
      const st = (env.loadState && env.loadState()) || {};
      this.topicIdx = Math.max(0, this.list.findIndex(t => t.key === st.topic));
      this.inTopic = Math.max(0, Math.min(st.inTopic || 0, this.C.perTopic || 6));
      this.recent = {};       // topic -> names asked lately (not asked again until the others have been)
      this.phase = 'idle';    // 'ask' -> 'right' -> 'call' -> 'next' -> 'ask' ... ; 'idle' when nobody's playing
      this.t = 0;             // seconds in this phase
      this.time = 0;
      this.round = null;      // { topic, target, options: [item], wrong: [index] }
      this.shown = null;      // the picture on the board
      this.sel = 0;
      this.idle = 0;
      this.imgs = {};
      this.mode = 'idle';
      // the board's picture: a canvas on the board's face
      this.canvas = document.createElement('canvas');
      this.canvas.width = CW;
      this.canvas.height = CH;
      this.texture = env.renderer.texture(this.canvas);
      this.face = env.renderer.mesh(this.faceBuilder(), { texture: this.texture, emissive: [0.3, 0.3, 0.3] });
      // the teacher's stick: he holds it in his right hand (Kid.held puts it there)
      this.teacher = this.def.teacher || null;
      const sc = this.teacher ? this.teacher.scale : 1.5;
      this.stickLen = (this.C.stickLength || 1.1) / sc; // (his arm is drawn at his size: the stick too)
      const sb = new JP.Builder();
      sb.rod([0, 0.07, 0], [0, -this.stickLen, 0], 0.013, '#8d5524', 6);
      sb.push().translate(0, -this.stickLen, 0).sphere({ r: 0.02, seg: 8, rings: 6, color: '#e53935' }).pop();
      this.stick = env.renderer.mesh(sb);
      if (this.teacher) this.teacher.held = this.stick;
      this.aims = null;       // how he holds his arm to point at each part of the board (worked out once)
      this.buildMenu();
      this.draw('idle');
    }

    /** True while the last answer is still being shown and called out. */
    get busy() { return this.phase === 'right' || this.phase === 'call' || this.phase === 'next'; }
    /** She cheers while the right picture goes up. */
    get cheering() { return this.phase === 'right' || this.phase === 'call'; }
    get topic() { return (this.round && this.round.topic) || this.list[this.topicIdx] || null; }

    /* ---------- the board's face ---------- */
    faceBuilder() {
      const F = this.def.face, b = new JP.Builder();
      const x0 = -F.w / 2, x1 = F.w / 2, y0 = F.y, y1 = F.y + F.h, z = F.z;
      b.push().transform(F.T);
      b.tri([x0, y1, z], [x0, y0, z], [x1, y0, z], '#ffffff', [0, 0], [0, 1], [1, 1]);
      b.tri([x0, y1, z], [x1, y0, z], [x1, y1, z], '#ffffff', [0, 0], [1, 1], [1, 0]);
      b.pop();
      return b;
    }
    /** A point on the board (world) from canvas pixels. */
    boardPoint(cx, cy, out) {
      const F = this.def.face;
      return M.point(F.T, [(cx / CW - 0.5) * F.w, F.y + (1 - cy / CH) * F.h, F.z + (out || 0)]);
    }
    image(item) {
      let im = this.imgs[item.topic + '/' + item.key];
      if (!im) { im = this.imgs[item.topic + '/' + item.key] = new Image(); im.src = item.pic; }
      return im;
    }
    /** Draw the board: 'idle' (the topic and a few of its pictures), 'ask' (a big ?), 'show' (the answer, big). */
    draw(mode) {
      this.mode = mode;
      const g = this.canvas.getContext('2d');
      const topic = this.topic;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#ffffff'; // (the same white as the pictures' own background)
      g.fillRect(0, 0, CW, CH);
      // a few faint marks left from wiping it
      g.strokeStyle = 'rgba(120, 140, 160, 0.06)';
      g.lineWidth = 26;
      g.lineCap = 'round';
      [[90, 520, 300, 470], [700, 110, 930, 160], [620, 540, 860, 500]].forEach(([a, b2, c, d]) => { g.beginPath(); g.moveTo(a, b2); g.lineTo(c, d); g.stroke(); });
      if (!topic) { this.upload(); return; }
      const wait = [];
      const fit = (im, cx, cy, bw, bh) => {
        if (!im.complete || !im.naturalWidth) { wait.push(im); return; }
        const k = Math.min(bw / im.naturalWidth, bh / im.naturalHeight);
        const w = im.naturalWidth * k, h = im.naturalHeight * k;
        g.drawImage(im, cx - w / 2, cy - h / 2, w, h);
      };
      // the topic, top left, in blue marker, underlined
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.fillStyle = '#1565c0';
      g.font = `bold 50px ${FONT}`;
      g.fillText(topic.title, 40, 72);
      const tw = Math.min(CW - 300, g.measureText(topic.title).width);
      g.strokeStyle = '#1565c0'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(40, 88); g.quadraticCurveTo(40 + tw / 2, 97, 40 + tw, 86); g.stroke();
      // how many she has found (in this topic, or in a row when the topics are mixed): green dots, top right
      const n = this.C.perTopic || 6, done = Math.min(n, this.inTopic);
      for (let i = 0; i < n; i++) {
        const x = CW - 40 - (n - 1 - i) * 36, y = 56;
        g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2);
        if (i < done) { g.fillStyle = '#43a047'; g.fill(); } else { g.strokeStyle = '#9ccc9c'; g.lineWidth = 4; g.stroke(); }
      }
      g.textAlign = 'center';
      if (mode === 'ask' && this.round) {
        g.fillStyle = '#ef6c00';
        g.font = `bold 250px ${FONT}`;
        g.fillText('?', CW / 2, 370);
        g.fillStyle = '#263238';
        g.font = `bold 54px ${FONT}`;
        g.fillText(fill(this.round.line, { name: this.round.target.say }), CW / 2, 520, CW - 80);
      } else if (mode === 'show' && this.shown) {
        fit(this.image(this.shown), CW / 2, 285, 560, 330);
        g.fillStyle = '#c62828';
        g.font = `bold 78px ${FONT}`;
        g.fillText(this.shown.show, CW / 2, 548, CW - 80);
        // a big green tick
        g.strokeStyle = '#43a047'; g.lineWidth = 16; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(830, 270); g.lineTo(868, 312); g.lineTo(940, 210); g.stroke();
      } else { // nobody playing: the topic and three of its pictures
        g.fillStyle = '#2e7d32';
        g.font = `bold 64px ${FONT}`;
        g.fillText("Let's learn!", CW / 2, 175);
        const some = topic.items.slice(0, 3);
        some.forEach((it, i) => fit(this.image(it), CW / 2 + (i - 1) * 300, 350, 250, 200));
        g.fillStyle = '#607d8b';
        g.font = `bold 34px ${FONT}`;
        g.fillText('Come and play!', CW / 2, 545);
      }
      this.upload();
      // a picture still loading: draw again when it's ready (if the board still shows the same thing)
      const m = this.mode, r = this.round, s = this.shown;
      wait.forEach(im => im.addEventListener('load', () => { if (this.mode === m && this.round === r && this.shown === s) this.draw(m); }, { once: true }));
    }
    upload() { this.env.renderer.updateTexture(this.texture, this.canvas); }

    /* ---------- the three pictures to choose from (DOM, along the bottom; the flag game's look) ---------- */
    buildMenu() {
      const m = this.menuEl = document.createElement('div');
      m.className = 'flag-menu board-menu';
      m.innerHTML = '<div class="flag-title"></div><div class="flag-cards"></div><div class="flag-hint">◀ ▶ then SPACE, or click a picture</div>';
      ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'].forEach(t => m.addEventListener(t, e => e.stopPropagation()));
      document.body.appendChild(m);
      this.titleEl = m.children[0];
      this.cardsEl = m.children[1];
    }
    openMenu() {
      const r = this.round;
      this.cardsEl.innerHTML = '';
      r.options.forEach((it, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'flag-card board-card';
        const im = document.createElement('img');
        im.alt = '';
        im.draggable = false;
        im.src = it.pic;
        b.appendChild(im);
        b.addEventListener('pointerdown', e => {
          e.preventDefault(); // don't keep focus (Space would press it)
          e.stopPropagation();
          if (e.button > 0 || (window.BG && BG.isPaused())) return;
          this.choose(i);
        });
        this.cardsEl.appendChild(b);
      });
      this.titleEl.textContent = fill(r.line, { name: r.target.say });
      this.menuEl.classList.remove('done');
      this.menuEl.classList.add('show');
      this.highlight();
    }
    closeMenu() { this.menuEl.classList.remove('show'); }
    highlight() { [...this.cardsEl.children].forEach((c, i) => c.classList.toggle('on', i === this.sel)); }

    /* ---------- a round ---------- */
    /** She came to the board. False if there's nothing to play. */
    begin() {
      if (!this.list.length) return false;
      if (this.busy) return true; // the last answer is still showing: the next question follows
      return this.nextQuestion(true);
    }
    /** The next picture to find: from a random topic (never the same one twice in a row), or
        taking turns (perTopic from one topic, then the next), or always the parent's topic.
        The three choices always come from that one topic. */
    nextQuestion(fresh) {
      const C = this.C;
      const want = this.env.topicSetting ? this.env.topicSetting() : 'all';
      const fixed = this.list.findIndex(t => t.key === want);
      const turns = want === 'turns' || (want === 'all' && C.topicOrder === 'turns');
      let changed = !!fresh;
      if (fixed >= 0) { if (fixed !== this.topicIdx) { this.topicIdx = fixed; this.inTopic = 0; changed = true; } }
      if (fixed < 0 && !turns) { // random: the topic is written on the board, not said
        const others = this.list.map((t, i) => i).filter(i => i !== this.topicIdx);
        this.topicIdx = others.length ? pick(others) : 0;
        changed = false;
        if (this.inTopic >= (C.perTopic || 6)) this.inTopic = 0; // (the green dots fill up, then start again)
      } else if (this.inTopic >= (C.perTopic || 6)) {
        if (fixed < 0) this.topicIdx = (this.topicIdx + 1) % this.list.length;
        this.inTopic = 0;
        changed = true;
      }
      const topic = this.list[this.topicIdx];
      const n = Math.max(2, Math.min(C.choices || 3, topic.items.length));
      const recent = this.recent[topic.key] || (this.recent[topic.key] = []);
      const fresh2 = topic.items.filter(it => recent.indexOf(it.key) < 0 && it !== this.shown);
      const target = pick(fresh2.length ? fresh2 : topic.items.filter(it => it !== this.shown));
      recent.push(target.key);
      while (recent.length > Math.max(0, topic.items.length - n)) recent.shift();
      const options = shuffle([target].concat(shuffle(topic.items.filter(it => it !== target)).slice(0, n - 1)));
      this.round = { topic, target, options, wrong: [], line: pick(topic.ask) };
      this.sel = Math.floor(options.length / 2);
      this.phase = 'ask';
      this.t = 0;
      this.openedAt = this.time;
      this.saveState();
      this.image(target);
      this.draw('ask');
      this.openMenu();
      this.ask(changed ? fill(pick(C.newTopicLines || ['{topic}!']), { topic: topic.title }) : '');
      return true;
    }
    ask(before) {
      this.idle = 0;
      const r = this.round;
      this.env.say((before ? before + ' ' : '') + fill(r.line, { name: r.target.say }), 3);
    }
    saveState() { if (this.env.saveState && this.list[this.topicIdx]) this.env.saveState({ topic: this.list[this.topicIdx].key, inTopic: this.inTopic }); }
    /** A key while she's at the board. True = the game used it. */
    key(code, repeat) {
      const go = code === 'Space' || code === 'Enter' || code === 'NumpadEnter';
      if (this.phase !== 'ask') return go; // the answer is showing: Space does nothing, the arrows walk away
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
      const C = this.C, card = this.cardsEl.children[i], it = r.options[i];
      this.sel = i;
      this.highlight();
      this.idle = 0;
      if (it !== r.target) { // a soft "boop", and what that one was
        r.wrong.push(i);
        if (card) card.classList.add('wrong');
        this.env.beep(330, 0.13, { type: 'triangle', volume: 0.14 });
        this.env.beep(262, 0.22, { type: 'triangle', delay: 0.14, volume: 0.14 });
        this.env.say(fill(pick(C.wrongLines), { picked: it.say, name: r.target.say }), 3);
        if (this.env.onWrong) this.env.onWrong(r.target, it);
        this.move(1, false);
        return;
      }
      // the right one! It goes up on the board
      if (card) {
        card.classList.add('right');
        const b = card.getBoundingClientRect();
        if (this.env.confetti) this.env.confetti(b.left + b.width / 2, b.top + b.height / 2, 40);
      }
      this.menuEl.classList.add('done');
      ['C6', 'E6', 'G6', 'C7'].forEach((note, k) => this.env.beep(note, 0.16, { type: 'sine', delay: k * 0.08, volume: 0.15 }));
      this.shown = r.target;
      this.inTopic++;
      this.saveState();
      this.draw('show');
      this.phase = 'right';
      this.t = 0;
      if (this.env.onRight) this.env.onRight(r.target, this.boardPoint(CW / 2, 285));
    }
    /** She walked away while choosing: the pictures go away. (An answer being shown finishes first.) */
    leave() {
      if (this.phase !== 'ask') return;
      this.closeMenu();
      this.phase = 'idle';
      this.round = null;
      this.draw('idle');
    }
    /** The parent took the board away: stop at once. */
    reset() {
      this.closeMenu();
      this.phase = 'idle';
      this.round = null;
      this.draw('idle');
    }

    /* ---------- every frame ---------- */
    update(dt, night) {
      const C = this.C;
      this.time += dt;
      this.t += dt;
      const here = !this.env.playing || this.env.playing();
      if (this.phase === 'ask') {
        this.idle += dt;
        if (this.idle > (C.askAgainAfter || 9)) this.ask();
        if (!here) this.leave(); // she walked off
      } else if (this.phase === 'right') {
        if (this.t > (C.rightTime !== undefined ? C.rightTime : 0.5)) { // the cards go, and the name is called out loud
          this.closeMenu();
          this.phase = 'call';
          this.t = 0;
          this.calling = true;
          const done = () => { this.calling = false; };
          Promise.resolve(this.env.announce(this.shown.show + '!', C.callVoice)).then(done, done);
        }
      } else if (this.phase === 'call') {
        if (!this.calling) { this.phase = 'next'; this.t = 0; }
      } else if (this.phase === 'next') {
        if (this.t >= (C.nextAfter !== undefined ? C.nextAfter : 1.4)) {
          if (here) this.nextQuestion(false);
          else { this.phase = 'idle'; this.round = null; } // (the answer stays on the board)
        }
      }
      this.updateTeacher();
      const glow = 0.3 + 0.3 * (night || 0); // a bright white board (and still readable at night)
      this.face.emissive = [glow, glow, glow];
    }

    /** His stick arm: resting on the board, tapping at the picture (a bit faster while she plays). */
    updateTeacher() {
      const k = this.teacher;
      if (!k) return;
      if (!this.aims) this.aims = {
        idle: this.fit(this.boardPoint(300, 330, 0.03)),
        ask: this.fit(this.boardPoint(330, 280, 0.03)),
        show: this.fit(this.boardPoint(250, 320, 0.03)),
      };
      const key = this.phase === 'ask' ? 'ask' : this.busy && this.shown ? 'show' : this.mode === 'show' ? 'show' : 'idle';
      const a = this.aims[key] || this.aims.idle;
      const lively = this.phase === 'ask' || this.cheering;
      const amp = this.cheering ? 0.09 : lively ? 0.05 : 0.035, speed = lively ? 6 : 2.2;
      k.pointAt = { armR: a.armR, armRz: a.armRz, tap: -Math.abs(Math.sin(this.time * speed)) * amp };
    }
    /** How he holds his arm so the stick's tip rests on the board, as near `target` (a point on the board) as
     *  it reaches (searched once: his arm is one straight piece, and the stick is as long as it is). */
    fit(target) {
      const k = this.teacher;
      const saved = Object.assign({}, k.pose);
      Object.keys(k.pose).forEach(key => { k.pose[key] = 0; });
      k.pose.armL = -0.12; k.pose.armLz = 0.08;
      let best = null;
      const T = this.def.face.T;
      const n = V.norm(V.sub(M.point(T, [0, 0, 1]), M.point(T, [0, 0, 0]))); // the board's front
      const tip = () => M.point(M.mul(k.meshes.armR.model, M.translate(0, -0.37, 0.06)), [0, -this.stickLen, 0]);
      // the stick's tip is always the same distance R from his shoulder, so it can only rest on the board on a
      // circle round the spot in front of his shoulder: aim at the point of that circle on the way to the target
      k._matrices(k.pos[1]);
      const S = M.point(k.meshes.armR.model, [0, 0, 0]);
      const R = V.len(V.sub(tip(), S));
      const h = V.dot(V.sub(S, target), n);
      const foot = V.sub(S, V.mul(n, h));
      const toT = V.sub(target, foot), L = V.len(toT) || 1;
      const P = V.add(foot, V.mul(toT, Math.sqrt(Math.max(0, R * R - h * h)) / L));
      const scan = (a0, a1, z0, z1, step) => {
        for (let a = a0; a <= a1 + 1e-9; a += step) {
          for (let z = z0; z <= z1 + 1e-9; z += step) {
            k.pose.armR = a; k.pose.armRz = z;
            k._matrices(k.pos[1]);
            const d = V.len(V.sub(tip(), P));
            if (!best || d < best.d) best = { d, along: V.len(V.sub(P, target)), armR: a, armRz: z };
          }
        }
      };
      // (the arm swings out sideways past straight out, so the stick can point up at the board)
      scan(-3.0, 0.6, -0.4, 3.0, 0.1);           // roughly...
      const b0 = best;
      scan(b0.armR - 0.12, b0.armR + 0.12, b0.armRz - 0.12, b0.armRz + 0.12, 0.01); // ...then closely
      Object.assign(k.pose, saved);
      k._matrices(k.pos[1]);
      return best;
    }
    meshes() { return this.teacher ? [this.face, this.stick] : [this.face]; }
  }

  BoardGame.topics = topics;
  JP.BoardGame = BoardGame;
})(window.JP);
