/* ==========================================================================
   Jungle Park: ACTIVITIES (what a child does at each thing).
   The same code drives Meenu and the other children: `g` is the child's
   "game" (see below), and `g.kid` is the child.

   Each activity is a list of small steps run one after another:
     walkTo  - walk there (around things)
     claim   - wait for a turn if someone else is using it
     path    - follow a line exactly (sliding, sitting down). With `press`
               it only moves while the child keeps pressing a key (climbing).
     gate    - wait for one key press ("Press SPACE to slide down!")
     wait    - stay in a pose for a while
     call    - do something once (a sound, a cheer)
   Steps can ask for a key with `prompt: { key, text, speak, auto }`:
     key  'up' | 'action' (Space/Enter) | 'leftright' | 'wait'
     auto [min, max] presses the automatic presser makes (other children,
          or Meenu when the parent turns button presses off)
   Kinds: slide, swing, sit, ride (crocodile), rider (spring rider), bounce, board (the whiteboard game)
   (trampoline), run (a lap of the track), spin (the spinning wheel),
   merry (merry-go-round), pool (climb in, splash, slide out), shop (choose
   and buy a treat), race (walk to the start line; js/race.js runs the race).
   Numbers (timings, pushes, speeds) come from js/config.js.

   The child's game `g`:
     { cfg, kid, meenu (same as kid), npc, groundY, walkToward(xz, dt, run),
       speedScale(), say(text, prio), finish(def, stat, stars, big),
       input: { want(prompt), take(kind), update(dt) }, fx: { beep, sfx, animal },
       onWait(def) }
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { V, M } = JP;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ------------------------------------------------------------------------
   * Taking turns: who is using what
   * ---------------------------------------------------------------------- */
  const turns = {
    /** The thing that is "used" (each trampoline is its own, the rest is the activity). */
    of: def => def.tramp || def,
    /** Seat number for this child, or -1 if it's full. */
    claim(def, kid) {
      const t = turns.of(def);
      const cap = def.capacity || 1;
      if (!t._slots) t._slots = new Array(cap === Infinity ? 0 : cap).fill(null);
      if (cap === Infinity) return 0;
      let i = t._slots.indexOf(kid);
      if (i >= 0) return i;
      i = t._slots.indexOf(null);
      if (i < 0) return -1;
      t._slots[i] = kid;
      return i;
    },
    release(def, kid) {
      const t = def && turns.of(def);
      if (!t || !t._slots) return;
      const i = t._slots.indexOf(kid);
      if (i >= 0) t._slots[i] = null;
    },
    /** Is somebody else using it right now? */
    busyFor(def, kid) {
      const t = turns.of(def);
      if (!t._slots || (def.capacity || 1) === Infinity) return false;
      return t._slots.indexOf(kid) < 0 && t._slots.indexOf(null) < 0;
    },
    users(def) { const t = turns.of(def); return t._slots ? t._slots.filter(Boolean) : []; },
  };

  /* ------------------------------------------------------------------------
   * Steps
   * ---------------------------------------------------------------------- */
  const step = {
    /** Walk (with bumping) to [x, z]. Pops there if stuck. */
    walkTo(g, xz, opts) {
      let best = Infinity;
      let stuckFor = 0;
      return {
        update(dt) {
          const d = g.walkToward(xz, dt, opts && opts.run);
          if (d < best - 0.03) { best = d; stuckFor = 0; } else stuckFor += dt;
          if (stuckFor > 1.6) {
            g.kid.pos = [xz[0], g.groundY(xz[0], xz[1]), xz[1]];
            return true;
          }
          return d < 0.14;
        },
      };
    },
    /** Wait here until there's a free turn (or seat). */
    claim(g, def, onSeat) {
      let told = false;
      return {
        interruptible: true,
        prompt: null,
        update() {
          const seat = turns.claim(def, g.kid);
          if (seat >= 0) { if (onSeat) onSeat(seat); g.input.want(null); return true; }
          if (!told) { told = true; if (g.onWait) g.onWait(def); g.input.want({ key: 'wait', text: 'Wait for your turn', speak: '' }); }
          g.kid.state = 'idle';
          const a = def.marker || def.approach;
          if (a) g.kid.turnTo(Math.atan2(a[0] - g.kid.pos[0], (a.length === 3 ? a[2] : a[1]) - g.kid.pos[2]), 1 / 30, 6);
          return false;
        },
      };
    },
    /** Follow points exactly. pts may be a function (worked out when the step starts).
        o.press = { kind, per, max, also, hold }: only moves while the child keeps pressing (each press = `per` seconds of moving);
        `also` = another key that counts too; `hold` = holding the key down keeps her going. */
    path(g, pts, o) {
      let P;
      let seg = 0;
      let f = 0;
      let v = o.speed || 1;
      let budget = 0;
      return {
        interruptible: o.interruptible,
        prompt: o.prompt || null,
        exitOnDown: !!o.press,
        start() {
          P = typeof pts === 'function' ? pts() : pts;
          g.kid.pos = P[0].slice();
          g.kid.state = o.pose;
          if (o.onStart) o.onStart();
        },
        update(dt) {
          if (o.press) {
            const n = g.input.take(o.press.kind) + (o.press.also ? g.input.take(o.press.also) : 0);
            if (n) budget = Math.min(o.press.max, budget + n * o.press.per);
            if (o.press.hold && g.input.held && (g.input.held(o.press.kind) || (o.press.also && g.input.held(o.press.also)))) budget = Math.max(budget, 0.12);
            if (budget <= 0) { g.kid.state = o.pose; g.kid.speed = 0; return false; }
            budget -= dt;
          }
          if (o.accel) v = Math.min(o.maxSpeed, v + o.accel * dt);
          let move = v * dt;
          while (move > 0 && seg < P.length - 1) {
            const L = V.len(V.sub(P[seg + 1], P[seg])) || 1e-6;
            const remain = (1 - f) * L;
            if (move < remain) { f += move / L; move = 0; } else { move -= remain; seg++; f = 0; if (o.onPoint) o.onPoint(seg); }
          }
          const a = P[Math.min(seg, P.length - 1)];
          const b = P[Math.min(seg + 1, P.length - 1)];
          g.kid.pos = V.lerp(a, b, f);
          if (o.heading !== undefined) g.kid.turnTo(o.heading, dt, 14);
          else {
            const d = V.sub(b, a);
            if (Math.hypot(d[0], d[2]) > 1e-3) g.kid.turnTo(Math.atan2(d[0], d[2]), dt, 14);
          }
          g.kid.state = o.pose;
          g.kid.speed = v;
          return seg >= P.length - 1;
        },
      };
    },
    /** Wait for one press of a key. */
    gate(g, prompt, pose, onGo) {
      return {
        prompt,
        exitOnDown: true,
        update() {
          g.kid.state = pose;
          if (g.input.take(prompt.key)) { if (onGo) onGo(); return true; }
          return false;
        },
      };
    },
    wait(g, sec, pose, o) {
      o = o || {};
      let t = 0;
      return {
        interruptible: o.interruptible,
        start() { t = 0; if (pose) g.kid.state = pose; if (o.start) o.start(); },
        update(dt) { t += dt; if (pose) g.kid.state = pose; if (o.tick) o.tick(t, dt); return t >= sec; },
      };
    },
    call(fn) { return { update() { fn(); return true; } }; },
    /**
     * Up on a big deck (the green slide): she walks around herself with the arrows
     * (g.deckMove keeps her on def.deckArea). At the top of the slide: Space slides.
     * At the top of the net: DOWN climbs back down (then the activity ends there).
     */
    deckFree(g, def) {
      const P_WALK = { key: 'arrows', text: 'Walk around! Find the slide!', speak: 'Walk around up here! Find the slide, the bell and the telescope!' };
      const spots = def.spots || [
        { kind: 'slide', at: def.slideTop, r: 0.7, key: 'action', text: 'Press SPACE to slide down!', speak: 'Press the space bar to slide down!' },
        { kind: 'down', at: def.netTop, r: 0.55, key: 'down', text: 'Press DOWN to climb down', speak: '' },
      ];
      spots.forEach(sp => { if (!sp.prompt) sp.prompt = { key: sp.key, text: sp.text, speak: sp.speak }; });
      const dist = p => Math.hypot(g.kid.pos[0] - p[0], g.kid.pos[2] - p[2]);
      const LOOKS = ['I can see the mosque!', 'I can see the swings!', 'Wow, I can see the whole park!', 'I see a bird! Tweet tweet!', 'I can see the merry-go-round!'];
      let zone = null;
      let down = null;
      let seg = 0;
      let f = 0;
      let speed = 1;
      return {
        free: true,
        prompt: P_WALK,
        start() { zone = null; down = null; g.kid.pos[1] = def.deckArea.y; },
        update(dt) {
          if (down) { // going down the net or the pole by herself
            let move = speed * dt;
            while (move > 0 && seg < down.length - 1) {
              const L = V.len(V.sub(down[seg + 1], down[seg])) || 1e-6;
              const remain = (1 - f) * L;
              if (move < remain) { f += move / L; move = 0; } else { move -= remain; seg++; f = 0; }
            }
            g.kid.pos = V.lerp(down[seg], down[Math.min(seg + 1, down.length - 1)], f);
            g.kid.state = 'climb';
            g.kid.speed = 1;
            return seg >= down.length - 1 ? 'stop' : false;
          }
          g.deckMove(dt, def.deckArea);
          // the spot she's standing at (a little sticky, so the pop-up doesn't flicker)
          let best = null;
          spots.forEach(sp => { const d = dist(sp.at); if (d < sp.r + (sp === zone ? 0.3 : 0) && (!best || d < dist(best.at))) best = sp; });
          if (best !== zone) { zone = best; g.input.want(zone ? zone.prompt : P_WALK); }
          if (!zone || !g.input.take(zone.key)) return false;
          if (zone.kind === 'slide') return true;
          if (zone.kind === 'down') {
            down = [here(g)].concat(def.climb.slice().reverse());
            speed = g.cfg.meenu.climbSpeed * 1.4;
            seg = 0; f = 0;
            g.input.want(null);
            g.say('Down we go!', 1);
          } else if (zone.kind === 'pole') {
            down = [here(g), zone.top, [zone.top[0], 0.3, zone.top[2]], zone.bottom];
            speed = 2.6;
            seg = 0; f = 0;
            g.input.want(null);
            g.fx.sfx('whoosh');
            g.say('Wheee! Down the pole!', 2);
            if (g.onFun) g.onFun('pole');
          } else if (zone.kind === 'bell') {
            [0, 260].forEach(t => setTimeout(() => g.fx.beep(1320, 0.5, { type: 'sine', volume: 0.12 }), t));
            g.say(pick(['Ding dong!', 'Ding ding ding!', 'Ring ring!']), 1);
            if (g.onFun) g.onFun('bell');
          } else if (zone.kind === 'look') {
            g.fx.sfx('twinkle');
            g.say(pick(LOOKS), 1);
            if (g.onFun) g.onFun('telescope');
          }
          return false;
        },
      };
    },
  };

  /** Is the point [x, z] on the deck? area = { y, rects: [{ cx, cz, hw, hd, rot }] } */
  JP.onDeck = (area, x, z) => area.rects.some(q => {
    const dx = x - q.cx, dz = z - q.cz;
    const lx = Math.cos(q.rot) * dx - Math.sin(q.rot) * dz, lz = Math.sin(q.rot) * dx + Math.cos(q.rot) * dz;
    return Math.abs(lx) <= q.hw && Math.abs(lz) <= q.hd;
  });

  /** Where the feet go so that the hips sit on a seat point. */
  const seatFeet = (g, p, lift) => [p[0], p[1] - g.kid.hip + (lift === undefined ? 0.04 : lift), p[2]];
  const here = g => g.kid.pos.slice();
  const ground = (g, p) => [p[0], g.groundY(p[0], p[2]), p[2]];
  const deg = d => (d * Math.PI) / 180;

  /**
   * A "keep pressing" play step: each press does something (push, bounce,
   * snap...). The step ends a few seconds after the last press, or when the
   * child walks away (arrows). `award` is called once after `goal` presses.
   */
  function playStep(g, o) {
    const I = g.cfg.interact;
    let t = 0;
    let idle = 0;
    let presses = 0;
    let awarded = false;
    return {
      interruptible: true,
      prompt: o.prompt,
      start() { t = 0; idle = 0; presses = 0; awarded = false; if (o.start) o.start(); },
      update(dt) {
        t += dt;
        idle += dt;
        let n = 0;
        [].concat(o.kinds || [o.prompt.key]).forEach(k => { n += g.input.take(k); });
        for (let i = 0; i < n; i++) {
          presses++;
          idle = 0;
          o.press(presses);
          if (!awarded && presses >= o.goal) { awarded = true; if (o.award) o.award(); }
        }
        if (o.tick) o.tick(dt, t);
        const still = o.still ? o.still() : true;
        if (presses > 0 && idle > (o.doneAfter || I.doneAfter) && still) return true;
        if (presses > 0 && idle > (o.doneAfter || I.doneAfter) * 3) return true; // others keep it going: hop off anyway
        if (presses === 0 && idle > I.leaveIfNoPress) return true; // never started: hop off and look for something else
        return t > I.maxPlayTime && still;
      },
    };
  }

  /* ------------------------------------------------------------------------
   * Activity kinds
   * ---------------------------------------------------------------------- */
  const KINDS = {
    slide(def, g) {
      const cfg = g.cfg;
      const I = cfg.interact;
      const top = def.slide[0];
      const slideHeading = Math.atan2(def.slide[4][0] - top[0], def.slide[4][2] - top[2]);
      const nums = JP.NUMBER_WORDS;
      const climbText = def.climbText || (def.climbPose === 'stairs' ? 'Press UP to climb the stairs!' : def.climbPose === 'crawl' ? 'Press UP to pull up the ropes!' : 'Press UP to climb up!');
      const climbSpeak = def.climbSpeak || (def.climbPose === 'stairs' ? 'Press the up arrow to climb the stairs!' : def.climbPose === 'crawl' ? 'Press the up arrow to pull up the ropes!' : 'Press the up arrow to climb!');
      // a slide with a walkable deck (the green one): Meenu walks up there herself
      const free = !!def.deckArea && !g.npc && !g.input.auto && !!g.deckMove;
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => g.say(def.climbPose === 'stairs' ? 'Up the stairs!' : 'Up we go!', 2)),
        step.path(g, () => [here(g)].concat(def.climb), { // starts where she stands: no jump
          // (the giant slide climbs much faster, and holding the key keeps her going: def.climbSpeed, climbPer, climbMax, climbHold, climbAlso)
          speed: def.climbSpeed || cfg.meenu.climbSpeed, pose: def.climbPose,
          press: { kind: 'up', per: def.climbPer || I.climbPerPress, max: def.climbMax || I.climbMaxStore, hold: !!def.climbHold, also: def.climbAlso },
          prompt: { key: 'up', text: climbText, speak: climbSpeak, also: def.climbAlso },
          onPoint: i => {
            if (def.countSteps && i >= 1 && i <= def.countSteps) g.say(nums[i] + '!', 1);
            g.fx.beep(def.climbPose === 'stairs' ? 520 + i * 40 : 300 + i * 25, 0.06, { type: 'triangle', volume: 0.12 });
          },
        }),
      ].concat(free ? [
        // up top she walks around herself; Space at the top of the slide, or DOWN at the net to climb back down
        step.call(() => g.say(pick(['We made it to the top! Walk to the slide!', 'So high! Walk over the bridge to the slide!']), 2)),
        step.deckFree(g, def),
        step.path(g, () => [here(g), seatFeet(g, top, 0.0)], { speed: 0.9, pose: 'sit', heading: slideHeading }),
        step.call(() => { g.kid.heading = slideHeading; g.say('Ready, steady, go!', 2); }),
        step.wait(g, 0.45, 'sit'),
      ] : [
        step.path(g, () => [here(g)].concat(def.deck), { speed: 1.2, pose: 'walk' }),
        step.path(g, () => [here(g), seatFeet(g, top, 0.0)], { speed: 0.8, pose: 'sit', heading: slideHeading }),
        step.call(() => { g.kid.heading = slideHeading; g.say(pick(['We made it to the top!', 'So high!', 'Look how high!']), 2); }),
        step.gate(g, { key: 'action', text: 'Press SPACE to slide down!', speak: 'Press the space bar to slide down!', auto: [1, 1] }, 'sit',
          () => g.say('Ready, steady, go!', 2)),
        step.wait(g, 0.45, 'sit'),
      ], [
        step.path(g, def.slide.map(p => seatFeet(g, p, 0.0)), {
          speed: 0.6, accel: def.slideAccel || cfg.meenu.slideAccel, maxSpeed: def.slideMax || cfg.meenu.slideTopSpeed, pose: 'slide',
          onStart: () => { g.fx.sfx('whoosh'); g.say('Wheee!', 3); },
        }),
        step.call(() => turns.release(def, g.kid)),
        step.path(g, () => [here(g), ground(g, def.exit)], { speed: 1.6, pose: 'walk' }),
        step.call(() => g.finish(def, 'slides', def.stars || cfg.activities.activityStars, true)),
        step.wait(g, 1.4, 'cheer'),
      ]);
    },

    swing(def, g) {
      const I = g.cfg.interact;
      const sw = def.swing;
      const max = deg(I.swingMax);
      const period = I.swingPeriod;
      let amp = 0;
      let phase = 0;
      let lastSign = 0;
      const seatWorld = () => M.point(sw.model(), def.seat);
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => { sw.busy = true; g.say('Swing time!', 2); }),
        step.path(g, () => [here(g), seatFeet(g, seatWorld(), 0.06)], { speed: 0.9, pose: 'sit', heading: def.heading }),
        playStep(g, {
          prompt: { key: 'action', text: 'Press SPACE to push the swing!', speak: 'Press the space bar to push the swing!', auto: [4, 8] },
          goal: I.swingGoal,
          start() { amp = 0; phase = 0; },
          press(n) {
            amp = Math.min(max, amp + deg(I.swingPush));
            g.fx.sfx('whoosh');
            if (n <= 3) g.say(n === 1 ? 'Push!' : n === 2 ? 'Higher!' : 'Wheee!', 1);
          },
          award: () => g.finish(def, 'swings', g.cfg.activities.activityStars),
          tick(dt) {
            amp *= Math.exp(-I.swingDamping * dt);
            phase += (dt * 2 * Math.PI) / period;
            sw.angle = amp * Math.sin(phase);
            g.kid.pos = seatFeet(g, seatWorld(), 0.06);
            g.kid.heading = def.heading;
            g.kid.pitch = sw.angle;
            g.kid.state = 'swing';
            const sign = Math.sign(Math.cos(phase));
            if (sign !== lastSign && sign < 0 && amp > max * 0.55) { g.fx.beep(600, 0.2, { type: 'sine', slideTo: 900, volume: 0.07 }); if (Math.random() < 0.5) g.say('Wheee!', 1); }
            lastSign = sign;
          },
          still: () => amp < deg(3),
        }),
        step.call(() => { sw.busy = false; g.kid.pitch = 0; turns.release(def, g.kid); }),
        step.path(g, () => [here(g), ground(g, def.exit)], { speed: 1.2, pose: 'walk' }),
        step.wait(g, 1.0, 'cheer'),
      ];
    },

    sit(def, g) {
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.path(g, () => [here(g), seatFeet(g, def.seat)], { speed: 0.8, pose: 'sit', heading: def.heading }),
        step.wait(g, g.cfg.activities.benchTime * (g.npc ? rand(1, 2.5) : 1), 'sit', {
          interruptible: true,
          start: () => { g.kid.heading = def.heading; g.say(pick(["Ahh, let's sit and rest.", 'What a nice bench!', 'Sitting down. Ahh.']), 2); },
          tick: (t, dt) => { if (!g.npc && Math.random() < dt * 0.35) g.fx.animal('bird'); },
        }),
        step.call(() => turns.release(def, g.kid)),
        step.path(g, () => [here(g), ground(g, def.exit)], { speed: 1.0, pose: 'walk' }),
        step.call(() => g.finish(def, 'benches', 1)),
      ];
    },

    ride(def, g) {
      const I = g.cfg.interact;
      let wob = 0;
      let t = 0;
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.path(g, () => [here(g), seatFeet(g, def.seat, 0.02)], { speed: 0.9, pose: 'ride', heading: def.heading }),
        step.call(() => { g.fx.animal(def.sound || 'alligator'); g.say('Hello crocodile!', 2); }),
        playStep(g, {
          prompt: { key: 'action', text: 'Press SPACE: snap, snap!', speak: 'Press the space bar to make the crocodile snap!', auto: [3, 6] },
          goal: I.crocSnaps,
          press(n) {
            wob = 1;
            g.fx.animal(def.sound || 'alligator');
            if (n <= I.crocSnaps) g.say(n === I.crocSnaps ? 'Snap snap snap!' : 'Snap!', 1);
          },
          award: () => g.finish(def, 'crocRides', g.cfg.activities.activityStars),
          tick(dt) {
            t += dt;
            wob = Math.max(0, wob - dt * 1.6);
            g.kid.state = 'ride';
            g.kid.heading = def.heading;
            g.kid.pitch = Math.sin(t * 9) * 0.12 * wob;
            g.kid.extraY = Math.abs(Math.sin(t * 9)) * 0.06 * wob;
          },
        }),
        step.call(() => { g.kid.pitch = 0; g.kid.extraY = 0; turns.release(def, g.kid); }),
        step.path(g, () => [here(g), ground(g, def.exit)], { speed: 1.0, pose: 'walk' }),
        step.wait(g, 1.0, 'cheer'),
      ];
    },

    /** The crocodile: Space hops her onto the first hump, then from hump to hump, then off the tail. */
    hop(def, g) {
      const I = g.cfg.interact;
      const H = def.humps;
      let at = -1;         // which hump she's on (-1 = still on the ground)
      let from = null, to = null, t = 0, flying = false, queued = 0, hops = 0, idle = 0;
      const P_HOP = { key: 'action', text: 'Press SPACE to hop on the crocodile!', speak: 'Press the space bar to hop onto the crocodile!', auto: [H.length + 1, H.length + 1] };
      const P_MORE = { key: 'action', text: 'SPACE to hop to the next bump!', speak: '' };
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => { g.kid.heading = def.along; g.fx.animal(def.sound || 'alligator'); g.say('Hello crocodile! Let\'s hop on his bumps!', 2); }),
        {
          interruptible: true,
          prompt: P_HOP,
          start() { at = -1; flying = false; queued = 0; hops = 0; idle = 0; },
          update(dt) {
            idle += dt;
            queued = Math.min(2, queued + g.input.take('action'));
            if (!flying && queued > 0) { // start the next hop
              queued--;
              idle = 0;
              from = g.kid.pos.slice();
              to = at + 1 < H.length ? H[at + 1] : ground(g, def.tailOff);
              t = 0;
              flying = true;
              g.fx.sfx('boing');
              if (at === -1) g.input.want(P_MORE);
            }
            if (flying) {
              t += dt / I.hopTime;
              const u = Math.min(1, t);
              const p = V.lerp(from, to, u);
              g.kid.pos = [p[0], p[1] + 4 * I.hopHeight * u * (1 - u), p[2]];
              g.kid.state = 'jump';
              g.kid.turnTo(def.along, dt, 10);
              if (u >= 1) {
                flying = false;
                at++;
                hops++;
                g.kid.pos = to.slice();
                if (at >= H.length) return true; // hopped off the tail
                g.fx.animal(def.sound || 'alligator');
                g.say(at === H.length - 1 ? 'Last bump! One more hop!' : JP.NUMBER_WORDS[at + 1] + '!', 1);
              }
              return false;
            }
            g.kid.state = at >= 0 ? 'bounce' : 'idle'; // standing on a hump, ready to hop
            g.kid.heading = def.along;
            return idle > (at >= 0 ? I.leaveIfNoPress * 0.6 : I.leaveIfNoPress) && at < 0;
          },
        },
        step.call(() => { if (g.kid.pos[1] > 0.05) g.kid.pos = ground(g, def.tailOff); turns.release(def, g.kid); }),
        step.call(() => g.finish(def, 'crocRides', g.cfg.activities.activityStars)),
        step.wait(g, 1.0, 'cheer'),
      ];
    },

    /** Petting a cat (Z near one): walk up, crouch and stroke it; it sits and meows. */
    pet(def, g) {
      const c = def.cat;
      const C = g.cfg.cats;
      let t = 0, meows = 0, target = null, stuck = 0;
      const look = () => { g.kid.turnTo(Math.atan2(c.pos[0] - g.kid.pos[0], c.pos[2] - g.kid.pos[2]), 1 / 30, 10); };
      return [
        step.call(() => { c.petting = true; }),
        {
          start() {
            const m = g.kid.pos, dd = Math.hypot(m[0] - c.pos[0], m[2] - c.pos[2]) || 1;
            target = [c.pos[0] + ((m[0] - c.pos[0]) / dd) * 0.5, c.pos[2] + ((m[2] - c.pos[2]) / dd) * 0.5];
            stuck = 0;
          },
          update(dt) { stuck += dt; return g.walkToward(target, dt) < 0.12 || stuck > 2; },
        },
        step.call(() => { look(); g.say(pick(['Nice kitty!', 'Soft kitty!', `Hello, ${c.name}!`, 'Pat pat, kitty!']), 2); }),
        {
          start() { t = 0; meows = 0; },
          update(dt) {
            t += dt;
            g.kid.state = 'pet';
            look();
            if (meows < C.petMeows && t > 0.5 + meows * (C.petTime - 0.8) / C.petMeows) { meows++; if (def.meow) def.meow(); }
            return t >= C.petTime;
          },
        },
        step.call(() => { c.petting = false; c.state = 'idle'; c.timer = 1.5; g.finish(def, 'catPets', 1); }),
      ];
    },

    /** The toy car: get in (Space), drive with the arrows, Space gets out. Other children drive it about too. */
    drive(def, g) {
      const car = def.car;
      const C = g.cfg.car;
      let t = 0, exit = false, target = null, npcTime = 0, stuck = 0, brr = 0;
      const P_DRIVE = { key: 'drive', text: 'Arrows to drive!  SPACE to get out', speak: 'Use the arrows to drive! Press the space bar to get out.' };
      return [
        step.claim(g, def),
        { // walk up to the car door (the car may have been driven somewhere)
          start() { stuck = 0; },
          update(dt) { stuck += dt; const p = car.doorPoint(); return g.walkToward([p[0], p[2]], dt) < 0.25 || stuck > 5; },
        },
        step.path(g, () => [here(g), seatFeet(g, car.seatPoint(), 0)], { speed: 1.2, pose: 'sit', heading: car.heading }),
        step.call(() => { car.driver = g.kid; g.say(pick(['Vroom vroom! Let\'s drive!', 'Beep beep! Here we go!']), 2); g.fx.beep(220, 0.25, { type: 'sawtooth', slideTo: 330, volume: 0.05 }); }),
        {
          free: true, drive: true, interruptible: false,
          prompt: g.npc ? null : P_DRIVE,
          onKey(code, down, repeat) {
            if (!down || repeat) return false;
            if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') { exit = true; return true; }
            if (/^(Key|Digit)/.test(code) && code !== 'KeyV' && code !== 'KeyT') { car.honk(); return true; } // beep beep!
            return false;
          },
          start() { t = 0; exit = false; target = null; stuck = 0; npcTime = g.npc ? rand(C.npcDrive[0], C.npcDrive[1]) : Infinity; },
          update(dt) {
            t += dt;
            let thr = 0, st = 0;
            if (g.npc) { // drive about the park, then park and get out
              if (!target || Math.hypot(target[0] - car.pos[0], target[1] - car.pos[2]) < 1.6) target = g.randomSpot ? g.randomSpot() : [car.pos[0] + rand(-8, 8), car.pos[2] + rand(-8, 8)];
              const diff = JP.wrapAngle(Math.atan2(target[0] - car.pos[0], target[1] - car.pos[2]) - car.heading);
              st = Math.max(-1, Math.min(1, diff * 2));
              thr = Math.abs(diff) > 1.3 ? 0.45 : 0.7;
              if (Math.abs(car.speed) < 0.15 && t > 1.5) { stuck += dt; if (stuck > 1.2) { target = null; stuck = 0; } } else stuck = 0;
              if (stuck > 0.6) thr = -0.8;
              if (C.npcSpeed && car.speed > C.npcSpeed && thr > 0) thr = 0; // the other children drive slower than Meenu can
              if (t > npcTime) exit = true;
            } else if (g.driveInput) {
              const k = g.driveInput(car);
              thr = k.throttle; st = k.steer;
              brr += dt;
              if (Math.abs(car.speed) > 0.4 && brr > 0.32) { brr = 0; g.fx.beep(80 + Math.abs(car.speed) * 22, 0.3, { type: 'sawtooth', volume: 0.022 }); }
            }
            car.drive(dt, exit ? 0 : thr, st);
            g.kid.pos = seatFeet(g, car.seatPoint(), 0);
            g.kid.heading = car.heading;
            g.kid.state = 'drive';
            g.kid.steer = car.steer;
            if (exit) { car.speed *= Math.exp(-6 * dt); if (Math.abs(car.speed) < 0.25) return true; }
            return false;
          },
        },
        step.call(() => {
          car.driver = null;
          car.speed = 0;
          const p = car.doorPoint();
          g.kid.pos = ground(g, p);
          g.kid.heading = car.heading - Math.PI / 2;
          turns.release(def, g.kid);
          g.finish(def, 'drives', 1);
        }),
        step.wait(g, 0.6, 'wave'),
      ];
    },

    /** The flag game: the voice says a country, three flags show; ◀ ▶ + SPACE (or a click) picks one.
     *  The right one goes up the pole and its name is called out twice (js/flags.js does all that).
     *  Up / down walk away. While a flag is still going up, it can't start again. */
    flags(def, g) {
      const F = def.flagGame;
      const walk = step.walkTo(g, def.approach);
      const play = {
        interruptible: true, // up / down walk away (a flag already going up keeps going)
        prompt: null,        // the three flags have their own title
        onKey(code, down, repeat) { return down ? F.key(code, repeat) : false; },
        start() { if (!F.begin()) g.say('No flags yet!', 1); },
        update() {
          g.kid.heading = def.heading;
          g.kid.state = F.cheering ? 'cheer' : 'idle';
          return F.phase === 'idle';
        },
      };
      return [
        { // the flag is still going up (or its name is being called): not yet!
          update(dt) {
            if (!F) return 'stop';
            if (F.locked()) { g.say(pick(g.cfg.flags.waitLines), 2); return 'stop'; }
            return walk.update(dt);
          },
        },
        step.claim(g, def),
        step.call(() => { g.kid.heading = def.heading; }),
        play,
      ];
    },

    /** The whiteboard game (js/whiteboard.js): find the picture! ◀ ▶ choose, SPACE = this one.
        It goes on asking (one topic at a time) until she walks away (▲ ▼). */
    board(def, g) {
      const B = def.boardGame;
      const play = {
        interruptible: true, // up / down walk away
        prompt: null,        // the three pictures have their own title
        onKey(code, down, repeat) { return down ? B.key(code, repeat) : false; },
        start() { if (!B.begin()) g.say('No pictures yet!', 1); },
        update() {
          g.kid.heading = def.heading;
          g.kid.state = B.cheering ? 'cheer' : 'idle';
          return B.phase === 'idle';
        },
      };
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => { g.kid.heading = def.heading; }),
        play,
      ];
    },

    /** The globe game: find the country! Z / X spin, LEFT SHIFT = "this one". Walk away to stop. */
    globe(def, g) {
      const G = def.globe;
      const C = g.cfg.globe;
      let target = null, last = null, t = 0, streak = 0, wrong = 0, celebrate = 0;
      const viewerDir = () => {
        const e = g.viewer ? g.viewer() : g.kid.pos;
        const v = [e[0] - def.center[0], 0, e[2] - def.center[2]];
        const l = Math.hypot(v[0], v[2]) || 1;
        return [v[0] / l, 0, v[2] / l];
      };
      const newRound = () => {
        let c;
        const list = G.pool(g.globeLevel ? g.globeLevel() : 'all');
        do { c = pick(list); } while (list.length > 1 && c === last);
        target = c; last = c; t = 0; wrong = 0; def.pin = null;
        G.light(null);
        g.input.want({ key: 'globe', text: `Find ${c.name}!   Streak: ${streak}`, speak: `Find ${c.say}!` });
      };
      const play = {
        interruptible: true, // arrows walk away from the game
        prompt: null,
        onKey(code, down, repeat) {
          if (code === 'KeyZ' || code === 'KeyX') { G.spinKey(code === 'KeyZ' ? -1 : 1, down, repeat); return true; }
          if ((code === 'ShiftLeft' || code === 'ShiftRight') && down && !repeat) { play.confirm(); return true; }
          if ((code === 'Space' || code === 'Enter') && down && !repeat) { g.say('Spin with Z and X. Then press shift!', 1); return true; }
          return false;
        },
        confirm() {
          if (!target || celebrate > 0) return;
          if (G.offFront(target, def.rot, viewerDir()) <= C.tolerance) {
            streak++;
            celebrate = C.celebrateTime;
            def.pin = null;
            G.light(target);
            g.input.want({ key: 'globe', text: `Yay! ${target.name}!   Streak: ${streak}`, speak: '' });
            if (g.onGlobe) g.onGlobe('right', target, streak);
          } else {
            wrong++;
            streak = 0;
            g.input.want({ key: 'globe', text: `Find ${target.name}!   Streak: ${streak}`, speak: '' });
            if (wrong >= C.pinAfterWrong) def.pin = target;
            if (g.onGlobe) g.onGlobe('wrong', target, streak);
          }
        },
        start() { streak = 0; celebrate = 0; newRound(); },
        update(dt) {
          t += dt;
          g.kid.heading = def.heading;
          if (celebrate > 0) {
            celebrate -= dt;
            g.kid.state = 'cheer';
            if (celebrate <= 0) newRound();
          } else {
            g.kid.state = 'idle';
            if (t > C.pinAfter) def.pin = target; // a helping pin shows where it is
          }
          return false;
        },
      };
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => { g.kid.heading = def.heading; }),
        step.gate(g, { key: 'action', text: 'Press SPACE to play the globe game!', speak: 'A big globe! Press the space bar to play!' }, 'idle'),
        play,
      ];
    },

    rider(def, g) {
      const I = g.cfg.interact;
      const r = def.rider;
      let e = 0;
      let t = 0;
      let lastBoing = 0;
      const seatWorld = () => M.point(r.model(), def.seat);
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => { r.busy = true; }),
        step.path(g, () => [here(g), seatFeet(g, seatWorld(), 0.02)], { speed: 0.9, pose: 'rider', heading: def.heading }),
        step.call(() => g.say('Rock and roll!', 2)),
        playStep(g, {
          kinds: ['left', 'right'],
          prompt: { key: 'leftright', text: 'Press LEFT and RIGHT to rock!', speak: 'Press left and right to rock!', auto: [6, 10] },
          goal: I.riderGoal,
          press() { e = Math.min(1, e + I.riderPush); },
          award: () => g.finish(def, 'riders', 2),
          tick(dt) {
            t += dt;
            e *= Math.exp(-I.riderDamping * dt);
            r.tilt = 0.32 * e * Math.sin(t * 4.4);
            r.roll = 0.1 * e * Math.sin(t * 3.1);
            g.kid.pos = seatFeet(g, seatWorld(), 0.02);
            g.kid.heading = def.heading;
            g.kid.pitch = r.tilt;
            g.kid.state = 'rider';
            if (e > 0.35 && t - lastBoing > 0.7 && Math.abs(Math.sin(t * 4.4)) > 0.97) { lastBoing = t; g.fx.sfx('boing'); }
          },
          still: () => e < 0.08,
        }),
        step.call(() => { r.busy = false; r.tilt = r.roll = 0; g.kid.pitch = 0; turns.release(def, g.kid); }),
        step.path(g, () => [here(g), ground(g, def.exit)], { speed: 1.0, pose: 'walk' }),
      ];
    },

    bounce(def, g) {
      const tr = def.tramp;
      const A = g.cfg.activities, I = g.cfg.interact;
      let air = -1;          // time in the air, -1 = standing on the mat
      let queued = 0;
      let combo = 0;
      let landed = 0;        // time since landing
      let count = 0;
      let h = 0;
      return [
        step.walkTo(g, [tr.x, tr.z]),
        step.claim(g, def),
        step.call(() => g.say('Bouncy bouncy!', 1)),
        playStep(g, {
          prompt: { key: 'action', text: 'Press SPACE to bounce!', speak: 'Press the space bar to bounce!', auto: [5, 9] },
          goal: A.bounces,
          start() { air = -1; queued = 0; combo = 0; count = 0; },
          press() { queued = Math.min(2, queued + 1); },
          award: () => {}, // stars come when the bounce lands (see below)
          tick(dt) {
            if (air < 0) {
              landed += dt;
              g.kid.extraY = 0;
              g.kid.state = 'bounce';
              if (queued > 0) {
                queued--;
                combo = landed < I.bounceCombo ? Math.min(4, combo + 1) : 0;
                h = A.bounceHeight * (0.7 + 0.2 * combo);
                air = 0;
                count++;
                g.fx.sfx('boing');
                if (count <= 10) g.say(JP.NUMBER_WORDS[count] + '!', 1);
                if (count === A.bounces) g.finish(def, 'bounces', 2);
              }
            } else {
              air += dt;
              const D = I.bounceTime * (0.85 + 0.1 * combo);
              const u = Math.min(1, air / D);
              g.kid.extraY = 4 * h * u * (1 - u);
              g.kid.state = 'bounce';
              if (u >= 1) { air = -1; landed = 0; g.kid.extraY = 0; }
            }
          },
          still: () => air < 0,
        }),
        step.call(() => { g.kid.extraY = 0; turns.release(def, g.kid); }),
        step.wait(g, 0.6, 'cheer'),
      ];
    },

    run(def, g) {
      const loop = def.loop;
      let i0 = 0;
      let best = Infinity;
      loop.forEach((p, i) => { const d = Math.hypot(p[0] - g.kid.pos[0], p[2] - g.kid.pos[2]); if (d < best) { best = d; i0 = i; } });
      const lap = [];
      for (let k = 0; k <= loop.length; k++) lap.push(loop[(i0 + k) % loop.length].slice());
      return [
        step.walkTo(g, [lap[0][0], lap[0][2]]),
        step.call(() => g.say('Run run run!', 2)),
        step.path(g, lap.map(p => ground(g, p)), {
          speed: g.cfg.meenu.runSpeed * g.speedScale() * (g.npc ? rand(0.45, 0.7) : 1), pose: 'run', interruptible: true, // arrows take over mid-lap
          onPoint: i => { if (i === Math.round(lap.length / 2)) g.say('Halfway! Keep going!', 1); },
        }),
        step.call(() => g.finish(def, 'laps', g.cfg.activities.lapStars, true)),
        step.wait(g, 1.4, 'cheer'),
      ];
    },

    spin(def, g) {
      const I = g.cfg.interact;
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => { g.kid.heading = def.heading; }),
        playStep(g, {
          prompt: { key: 'action', text: 'Press SPACE to spin the wheel!', speak: 'Press the space bar to spin the wheel!', auto: [2, 5] },
          goal: I.spinGoal,
          doneAfter: 2.5,
          press(n) { def.spinner.speed = Math.min(22, def.spinner.speed + 8); g.fx.sfx('twinkle'); if (n === 1) g.say('Round and round!', 1); },
          award: () => g.finish(def, 'spins', 1),
          tick() { g.kid.state = 'wave'; g.kid.heading = def.heading; },
        }),
        step.call(() => turns.release(def, g.kid)),
      ];
    },

    pool(def, g) {
      const I = g.cfg.interact;
      let slot = 0;
      let t = 0, idle = 0, splashes = 0, awarded = false;
      const P_PLAY = { key: 'splash', text: 'SPACE to splash!  DOWN to get out', speak: 'Press the space bar to splash! Press down to get out.', auto: [3, 7], autoKey: 'action' };
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def, s => { slot = s; }),
        step.call(() => g.say('Into the pool!', 2)),
        step.path(g, () => [here(g)].concat(def.climb), {
          speed: g.cfg.meenu.climbSpeed, pose: 'climb',
          press: { kind: 'up', per: I.climbPerPress, max: I.climbMaxStore },
          prompt: { key: 'up', text: 'Press UP to climb into the pool!', speak: 'Press the up arrow to climb into the pool!' },
        }),
        step.path(g, () => [here(g), def.slots[slot]], { speed: 1.2, pose: 'jump', onStart: () => g.fx.sfx('pop') }),
        {
          interruptible: false, // only DOWN gets her out (other arrows would leave her standing in the water)
          prompt: P_PLAY,
          start() { t = 0; idle = 0; splashes = 0; awarded = false; g.kid.heading = Math.atan2(def.marker[0] - g.kid.pos[0], def.marker[2] - g.kid.pos[2]); },
          update(dt) {
            t += dt; idle += dt;
            g.kid.state = t < 0.4 ? 'cheer' : 'idle';
            g.kid.pos[1] = def.slots[slot][1];
            const n = g.input.take('action');
            for (let i = 0; i < n; i++) {
              splashes++; idle = 0; t = 0;
              def.splash.t = 0;
              def.splash.at = [g.kid.pos[0] + Math.sin(g.kid.heading) * 0.35, def.waterY, g.kid.pos[2] + Math.cos(g.kid.heading) * 0.35];
              g.fx.sfx('whoosh');
              g.fx.beep(420, 0.14, { type: 'sine', slideTo: 140, volume: 0.12 });
              if (splashes <= 3 || Math.random() < 0.3) g.say(pick(['Splash!', 'Splish splash!', 'Wheee, water!', 'Splashy splash!']), 1);
              if (!awarded && splashes >= I.splashGoal) { awarded = true; g.finish(def, 'splashes', g.cfg.activities.activityStars); }
            }
            if (g.input.take('down')) return true;
            return (splashes > 0 && idle > I.doneAfter * 2) || idle > I.leaveIfNoPress;
          },
        },
        // out she pops, right next to the pool
        step.call(() => {
          turns.release(def, g.kid);
          g.kid.pos = ground(g, def.exits[slot % def.exits.length]);
          g.kid.heading = Math.atan2(g.kid.pos[0] - def.marker[0], g.kid.pos[2] - def.marker[2]);
          g.fx.sfx('pop');
          g.say(pick(['Out we pop!', 'Bye bye, pool!', 'All wet! Hee hee!']), 2);
        }),
        step.wait(g, 0.8, 'cheer'),
      ];
    },

    shop(def, g) {
      const S = def.shop;
      const C = g.cfg.shop;
      let sel = 0, bought = 0, idle = 0, t = 0, busy = 0, buyT = 0, thankFrom = 0, asking = false, nudged = false, npcLeave = 0, empty = false;
      const P_SHOP = { key: 'shop', text: 'LEFT / RIGHT to choose,  SPACE to buy', speak: '', auto: [1, 1], autoKey: 'action' }; // presses off: buys one thing
      // the "thank you" pop-up stays up a good while (C.thankTime), also after she has eaten the treat
      const P_THANKS = { key: 'thanks', text: C.thankPrompt || 'Press the SPACE bar to thank the shopkeeper!', speak: '', auto: [1, 1], autoKey: 'action' };
      const thankLeft = () => asking && buyT < thankFrom + (C.thankTime || 12);
      const sayThanks = () => { asking = false; thankFrom = Infinity; if (show) show.thank(def, g.kid); };
      const show = g.npc ? null : g.shopShow; // the menu, the shopkeeper's voice, the coins (js/shop.js)
      const keeperSay = text => { if (g.npc) return; if (show) show.keeperSay(def, text); else g.say(text, 2); };
      const pickItem = (i, quiet) => {
        sel = (i + S.items.length) % S.items.length;
        S.selected = sel;
        const it = S.items[sel];
        if (g.npc) return;
        if (show) show.highlight(sel);
        if (quiet) return;
        g.fx.beep(700 + sel * 60, 0.06, { type: 'triangle', volume: 0.1 });
        if (show) show.select(def, sel); else g.say(it.say || it.name, 1);
      };
      const buy = () => {
        const it = S.items[sel];
        // not enough stars: a soft "uh-oh" beep, and the shopkeeper says how many it costs
        if (show && !show.canBuy(it)) { show.cantPay(def, sel); return false; }
        idle = 0;
        bought++;
        // pay, the shopkeeper fetches it and hands it over, she eats it (g.shopBuy says how long all that takes)
        const r = g.shopBuy ? g.shopBuy(def, it) : null;
        if (r) { busy = r.done; buyT = 0; thankFrom = r.handAt; asking = false; nudged = false; }
        else { // the simple way (no shop show): a coin beep and straight into her hand
          g.fx.beep(1500, 0.08, { type: 'sine', volume: 0.12 });
          if (S.keeper) S.keeper.wave = 1.2;
          keeperSay(pick(C.giving).replace('{item}', it.name));
          busy = g.onBuy ? g.onBuy(def, it) || 0 : 0;
          thankFrom = Infinity;
        }
        g.input.want(null);
        return busy <= 0 && bought >= C.maxPerVisit;
      };
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def),
        step.call(() => {
          g.kid.heading = def.heading;
          // start on something she can pay for (when the shop takes her stars)
          const ok = S.items.map((it, i) => i).filter(i => !show || show.canBuy(S.items[i]));
          pickItem(ok.length ? pick(ok) : Math.floor(Math.random() * S.items.length), true);
          if (show) show.open(def); // ding-dong, the menu, "Hello!"
          else if (!g.npc) { if (S.keeper) S.keeper.wave = 1.6; keeperSay(pick(C.hello).replace('{name}', BG.name() || 'Meenu')); }
        }),
        step.wait(g, g.npc ? 0.5 : 1.6, 'idle'),
        {
          interruptible: true,
          prompt: g.npc ? null : P_SHOP,
          start() { t = 0; idle = 0; bought = 0; busy = 0; npcLeave = 0; empty = false; },
          update(dt) {
            t += dt; idle += dt;
            g.kid.heading = def.heading;
            g.kid.state = (g.shopPose && g.shopPose(g.kid)) || (g.kid.held ? 'eat' : 'idle');
            if (g.npc) { // other children: choose, buy one thing, go (eating it on the way)
              if (t > 1.2 && !bought) {
                bought = 1;
                const r = g.shopBuy ? g.shopBuy(def, S.items[sel]) : null;
                npcLeave = r ? t + r.eatAt + 0.2 : 2.4;
                if (!r) { if (S.keeper) S.keeper.wave = 1; g.fx.beep(1500, 0.08, { type: 'sine', volume: 0.06 }); }
              }
              return bought > 0 && t > npcLeave;
            }
            if (busy > 0) { // paying, the shopkeeper fetching it, eating it
              busy -= dt; buyT += dt; idle = 0;
              if (buyT >= thankFrom && !asking) { asking = true; g.input.want(P_THANKS); }
              if (asking && g.input.take('action')) { sayThanks(); g.input.want(null); }
              g.input.take('left'); g.input.take('right'); // (◀ ▶ while she gets it: nothing)
              // after the shopkeeper's "Here is your ...!", the voice says which key to press
              if (asking && !nudged && buyT > thankFrom + C.handTime + 2.2) { nudged = true; g.say(C.thankSpeak || pick(C.nudge), 2); }
              if (busy <= 0) {
                if (thankLeft()) return false; // she can still say thank you (below)
                asking = false;
                if (bought >= C.maxPerVisit) return true;
                if (show && !show.canBuyAny(def)) { empty = true; return true; } // all her stars are spent: bye for now
                g.input.want(P_SHOP);
                if (show) show.title(pick(C.more));
              }
              return false;
            }
            if (asking) { // eaten, but the "thank you" pop-up is still up for a while
              buyT += dt; idle = 0;
              const done = () => {
                asking = false;
                if (bought >= C.maxPerVisit) return true;
                if (show && !show.canBuyAny(def)) { empty = true; return true; }
                g.input.want(P_SHOP);
                if (show) show.title(pick(C.more));
                return false;
              };
              if (g.input.take('action')) { sayThanks(); return done(); }
              const moved = g.input.take('left') + g.input.take('right');
              if (moved || !thankLeft()) { thankFrom = Infinity; return done(); } // she chose on, or time's up: back to the menu (or bye)
              return false;
            }
            const l = g.input.take('left'), r = g.input.take('right');
            if (l || r) { idle = 0; pickItem(sel + r - l); }
            if (g.input.take('action') && buy()) return true;
            return idle > C.leaveAfter;
          },
          /** A menu card was clicked: choose it (click it again to buy it). */
          shopPick(i) {
            if (g.npc || busy > 0) return;
            if (asking) { asking = false; thankFrom = Infinity; g.input.want(P_SHOP); }
            idle = 0;
            if (i === sel) buy(); else pickItem(i);
          },
        },
        step.call(() => {
          S.selected = -1;
          if (show) show.close(def, bought, empty); // bye bye (and a free balloon)
          else if (!g.npc) { if (S.keeper) S.keeper.wave = 1.2; keeperSay(pick(C.bye)); }
        }),
        step.call(() => turns.release(def, g.kid)),
        step.wait(g, 0.8, 'wave'),
      ];
    },

    race(def, g) {
      return [
        step.walkTo(g, def.approach),
        step.call(() => { if (g.startRace) g.startRace(def); }),
      ];
    },

    merry(def, g) {
      const I = g.cfg.interact;
      const mg = def.merry;
      let seat = 0;
      let turned = 0;
      const seatWorld = () => M.point(mg.model(), def.seats[seat]);
      const seatHeading = () => mg.angle + def.seatHeadings[seat];
      return [
        step.walkTo(g, def.approach),
        step.claim(g, def, s => { seat = s; }),
        step.path(g, () => [here(g), seatFeet(g, seatWorld(), 0.03)], { speed: 0.9, pose: 'sit' }),
        step.call(() => g.say('All aboard!', 2)),
        playStep(g, {
          prompt: { key: 'action', text: 'Press SPACE to spin!', speak: 'Press the space bar to spin the merry-go-round!', auto: [3, 6] },
          goal: I.merryGoal,
          start() { turned = 0; },
          press(n) {
            mg.speed = Math.min(I.merryMax, mg.speed + I.merryPush);
            g.fx.sfx('whoosh');
            if (n === 1) g.say('Round and round we go!', 1);
          },
          award: () => g.finish(def, 'merry', g.cfg.activities.activityStars),
          tick(dt) {
            turned += Math.abs(mg.speed) * dt;
            g.kid.pos = seatFeet(g, seatWorld(), 0.03);
            g.kid.heading = seatHeading();
            g.kid.state = mg.speed > 1.6 ? 'cheer' : 'sit';
          },
          still: () => mg.speed < 0.4,
        }),
        step.call(() => turns.release(def, g.kid)),
        step.path(g, () => [here(g), ground(g, M.point(mg.model(), def.exits[seat]))], { speed: 1.0, pose: 'walk' }),
      ];
    },
  };

  /* ------------------------------------------------------------------------
   * Automatic presser: plays for the other children (and for Meenu when the
   * parent turns button presses off). Same shape as Meenu's keyboard input.
   * ---------------------------------------------------------------------- */
  class AutoInput {
    constructor(cfg) { this.cfg = cfg; this.wanted = null; this.counts = {}; this.timer = 0; this.left = 0; this.side = 0; }
    want(prompt) {
      if (prompt === this.wanted) return;
      this.wanted = prompt;
      this.counts = {};
      this.timer = rand(0.5, 1.2);
      const a = prompt && prompt.auto;
      this.left = a ? Math.round(rand(a[0], a[1])) : Infinity;
    }
    take(kind) { const n = this.counts[kind] || 0; this.counts[kind] = 0; return n; }
    update(dt) {
      const w = this.wanted;
      if (!w || w.key === 'wait' || this.left <= 0) return;
      this.timer -= dt;
      if (this.timer > 0) return;
      const e = this.cfg.interact.autoPressEvery;
      this.timer = rand(e[0], e[1]);
      this.left--;
      let kind = w.autoKey || w.key;
      if (kind === 'leftright') { this.side = 1 - this.side; kind = this.side ? 'right' : 'left'; }
      this.counts[kind] = (this.counts[kind] || 0) + 1;
    }
  }

  /* ------------------------------------------------------------------------
   * The runner: plays one activity at a time for one child
   * ---------------------------------------------------------------------- */
  class ActivityRunner {
    constructor(game) {
      this.game = game;
      this.steps = null;
      this.def = null;
      this.i = 0;
    }
    get busy() { return !!this.steps; }
    get current() { return this.steps ? this.steps[this.i] : null; }
    get interruptible() { const s = this.current; return !!(s && s.interruptible) || (this.i === 0 && this.busy); }
    start(def) {
      const kind = KINDS[def.kind];
      if (!kind) return false;
      if (this.steps) this.cancel();
      this.def = def;
      this.steps = kind(def, this.game);
      this.i = 0;
      return true;
    }
    _cleanup() {
      const def = this.def;
      const kid = this.game.kid;
      if (def) {
        turns.release(def, kid);
        if (def.swing && !turns.users(def).length) def.swing.busy = false;
        if (def.rider && !turns.users(def).length) { def.rider.busy = false; def.rider.tilt = def.rider.roll = 0; }
        if (def.shop && !turns.users(def).length) def.shop.selected = -1;
        if (def.cat) def.cat.petting = false;
        if (def.globe) { def.pin = null; def.globe.keys = { left: false, right: false }; def.globe.light(null); }
        if (def.flagGame) def.flagGame.leave(); // the three flags go away (a flag going up keeps going)
        if (def.boardGame) def.boardGame.leave(); // the three pictures go away (an answer being shown finishes)
        if (def.car && def.car.driver === kid) { def.car.driver = null; def.car.speed = 0; }
      }
      this.game.input.want(null);
      this.steps = null;
      this.def = null;
    }
    cancel() {
      this._cleanup();
      const m = this.game.kid;
      m.pitch = 0;
      m.extraY = 0;
      m.pos[1] = this.game.groundY(m.pos[0], m.pos[2]);
      m.state = 'idle';
    }
    /** Climb back down / get off (the ↓ key on a ladder or at the top of a slide). */
    leave() {
      const def = this.def;
      this.cancel();
      if (def && def.approach) {
        const m = this.game.kid;
        m.pos = [def.approach[0], this.game.groundY(def.approach[0], def.approach[1]), def.approach[1]];
      }
    }
    update(dt) {
      if (!this.steps) return;
      if (this.game.input.update) this.game.input.update(dt);
      const s = this.steps[this.i];
      if (!s._started) {
        s._started = true;
        if (s.prompt !== undefined) this.game.input.want(s.prompt);
        if (s.start) s.start();
      }
      if (!this.steps) return; // a start() may have cancelled
      const r = s.update(dt);
      if (r === 'stop') { // the step ended the whole activity (e.g. she climbed back down)
        this._cleanup();
        const m = this.game.kid;
        m.pitch = 0;
        m.extraY = 0;
        m.pos[1] = this.game.groundY(m.pos[0], m.pos[2]);
        m.state = 'idle';
        return;
      }
      if (r) {
        if (s.prompt) this.game.input.want(null);
        this.i++;
        if (this.i >= this.steps.length) this._cleanup();
      }
    }
  }

  JP.NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  JP.ACTIVITY_KINDS = KINDS;
  JP.ActivityRunner = ActivityRunner;
  JP.AutoInput = AutoInput;
  JP.turns = turns;
})(window.JP);
