/* ==========================================================================
   Jungle Park: THE SHOP SHOW. Everything that happens when a child buys a
   treat at the corner shop. The 'shop' activity in js/activities.js decides
   WHAT happens (choose, buy, say thank you, leave); this file makes it happen:
   - a door chime and a menu of cards along the bottom (picture, name, price in stars)
   - the shopkeeper's speech bubble and grown-up voice
   - paying with her stars (JP.Stars: the ⭐ score at the top left is her money):
     each star comes off her score, flies to her hand and onto the counter, counted
     out loud, ka-ching! Not enough stars? A soft "uh-oh" beep and the shopkeeper says so.
     (Parent panel "Shop" = free: pretend gold coins instead, nothing is taken.)
   - the shopkeeper turns, reaches for the treat on the counter and hands it over
   - she holds it and eats it, bite by bite (and can press Space to say thank you)
   - a free balloon at the end of a visit, which she holds for a while
   Other children buy treats too (quietly: no voices, no menu).
   Settings in js/config.js -> shop.
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M, V } = JP;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  const ease = u => u * u * (3 - 2 * u);
  /** "one star", "three coins" */
  const priceWords = (n, stars) => `${(JP.NUMBER_WORDS[n] || String(n)).toLowerCase()} ${stars ? 'star' : 'coin'}${n === 1 ? '' : 's'}`;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  /** Fill in {item}, {price} (or the older {coins}), {have}: capitals where a sentence starts. */
  function fill(line, words) {
    let s = line;
    Object.keys(words).forEach(k => {
      const w = String(words[k]);
      s = s.replace(new RegExp(`(^|[.!?]\\s+)\\{${k}\\}`, 'g'), (m0, pre) => pre + cap(w)).split(`{${k}}`).join(w);
    });
    return cap(s);
  }

  /** A little 3D treat: candy, lollipop, chocolate bar, drink can, ice cream cone or cookie. */
  function treatBuilder(it) {
    const b = new JP.Builder();
    if (it.type === 'can') {
      b.push().translate(0, -0.07, 0).cylinder({ r: 0.05, h: 0.14, seg: 12, color: it.color, topColor: '#cfd8dc' }).pop();
      b.block(0, -0.03, 0.049, 0.06, 0.05, 0.005, '#ffffff');
    } else if (it.type === 'bar') {
      b.block(0, -0.02, 0, 0.05, 0.16, 0.025, it.color);
      b.block(0, -0.08, 0, 0.055, 0.07, 0.03, '#ffd23f');
    } else if (it.type === 'lolly') {
      b.push().translate(0, -0.12, 0).cylinder({ r: 0.008, h: 0.16, seg: 5, color: '#ffffff' }).pop();
      b.push().translate(0, 0.08, 0).rotateX(Math.PI / 2).translate(0, -0.015, 0).cylinder({ r: 0.065, h: 0.03, seg: 16, color: it.color, topColor: '#ffffff' }).pop();
    } else if (it.type === 'cone') {
      b.push().translate(0, -0.14, 0).cylinder({ r: 0.006, r2: 0.045, h: 0.13, seg: 10, color: '#d9a066', topColor: '#d9a066' }).pop();
      b.push().translate(0, 0.0, 0).sphere({ r: 0.052, seg: 10, rings: 7, color: it.color }).pop();
      b.push().translate(0, 0.055, 0).sphere({ r: 0.013, seg: 6, rings: 4, color: '#e53935' }).pop();
    } else if (it.type === 'cookie') {
      b.push().rotateX(Math.PI / 2).translate(0, -0.009, 0).cylinder({ r: 0.06, h: 0.018, seg: 14, color: it.color, bottom: true }).pop();
      [[0.02, 0.015], [-0.025, 0.02], [0.005, -0.025], [-0.02, -0.01], [0.03, -0.015]].forEach(([x, y]) => b.push().translate(x, y, 0.01).sphere({ r: 0.008, seg: 5, rings: 3, color: '#4e342e' }).pop());
    } else { // a wrapped round candy
      b.push().scale(1, 0.8, 1).sphere({ r: 0.055, seg: 10, rings: 6, color: it.color }).pop();
      [-1, 1].forEach(s => b.push().translate(s * 0.075, 0, 0).rotateZ(s * Math.PI / 2).cylinder({ r: 0.03, r2: 0.005, h: 0.045, seg: 6, color: JP.shade(it.color, 0.2) }).pop());
    }
    return b;
  }

  /**
   * Her stars: the ⭐ score at the top left IS her money at the shop, and paying takes stars off it.
   * The shared score can only go up (BG.score.add), so paying lowers today's score (and the all-time
   * count) on the live record BG.score.today() / data() hands back, and BG.score.stat() saves it.
   * The pill's number then counts down one star at a time as they fly out (take()).
   * opts: { on(): pay with stars? }
   */
  class Stars {
    constructor(opts) {
      this.opts = opts;
      this.out = 0;       // paid, but still on their way out of the score pill (they leave one at a time)
    }
    get on() { return !!this.opts.on(); }
    /** Stars she has right now (the number on her score). */
    get stars() { return Math.max(0, Math.floor(BG.score.today().score || 0)); }
    can(n) { return !this.on || this.stars >= n; }
    get pill() { return document.querySelector('.bg-score'); }
    /** Write the pill's number (what she still sees: the stars not flown out yet are still there). */
    show() {
      const num = document.querySelector('.bg-score-num');
      if (num) num.textContent = Number(this.stars + this.out).toLocaleString();
    }
    /** She pays n stars: they come off her score now (and are saved), they fly out one by one (take()). */
    pay(n) {
      n = Math.min(n, this.stars);
      if (n <= 0) return;
      const t = BG.score.today(), d = BG.score.data();
      t.score = Math.max(0, (t.score || 0) - n);
      d.total = Math.max(0, (d.total || 0) - n);
      BG.score.stat('starsSpent', n); // counts it and saves the lower score
      this.out += n;
      this.show();
    }
    /** One star leaves the score pill: returns where it is on screen, to fly it from there. */
    take() {
      if (this.out > 0) this.out--;
      this.show();
      this.bump('jp-spend');
      const el = this.pill, icon = el && el.querySelector('.bg-score-icon');
      const r = (icon || el) ? (icon || el).getBoundingClientRect() : { left: 40, top: 40, width: 0, height: 0 };
      return [r.left + r.width / 2, r.top + r.height / 2];
    }
    bump(kind) {
      const el = this.pill;
      if (!el) return;
      el.classList.remove('bump', 'jp-spend', 'jp-no');
      void el.offsetWidth;
      el.classList.add(kind);
    }
    /** Not enough stars: her score wiggles. */
    shake() { this.bump('jp-no'); }
  }

  class Shop {
    /** env: { renderer, cfg, cam, meenu, money (a JP.Stars: her stars, or null: always free), say(text, prio, voice),
     *         confetti(x, y, n), pop(emoji), onCard(i): a menu card was clicked, onThank(kid),
     *         onEaten(kid, item), onBalloonGone(kid) } */
    constructor(env) {
      this.env = env;
      this.cfg = env.cfg.shop;
      this.money = env.money || null;
      this.lastNo = -1e9;
      const r = env.renderer;
      this.bases = {};     // one mesh per treat, copied for each one handed out
      this.treats = [];    // { mesh, kid, item, phase: 'grab' | 'keeper' | 'fly' | 'eat', t, from, bite }
      this.coins = [];     // { mesh, from, to, t, phase: 'fly' | 'rest' | 'scoop', spin }
      this.buys = [];      // buying in progress, one timeline each
      this.balloons = [];  // { kid, mesh, string, pos, vel, t, phase: 'give' | 'held' | 'away' }
      const cb = new JP.Builder();
      cb.push().translate(0, -0.009, 0).cylinder({ r: 0.07, h: 0.018, seg: 18, color: '#f5b700', topColor: '#ffd84d', bottom: true }).pop();
      cb.push().translate(0, 0.0095, 0).cylinder({ r: 0.042, h: 0.002, seg: 14, color: '#ffe680' }).pop();
      this.coinBase = r.mesh(cb, { emissive: [0.18, 0.13, 0] });
      const tb = new JP.Builder(); // a little gold star, standing up, for paying with stars
      tb.push().scale(0.42, 0.42, 0.42).extrude(JP.starShape(0.25, 0.48), 0.08, '#ffd23f', { sides: '#f4b400' }).pop();
      this.starBase = r.mesh(tb, { emissive: [0.32, 0.26, 0.0] });
      const bb = new JP.Builder();
      bb.push().scale(1, 1.18, 1).sphere({ r: 0.2, seg: 14, rings: 10, color: '#ffffff' }).pop();
      bb.push().translate(0, -0.25, 0).cylinder({ r: 0.012, r2: 0.03, h: 0.04, seg: 6, color: '#ffffff' }).pop(); // the knot
      bb.push().translate(-0.07, 0.09, 0.15).scale(0.6, 1, 0.4).sphere({ r: 0.04, seg: 6, rings: 4, color: '#ffffff' }).pop();
      this.balloonBase = r.mesh(bb, { emissive: [0.12, 0.12, 0.12] });
      const sb = new JP.Builder();
      sb.rod([0, 0, 0], [0, 1, 0], 0.008, '#fafafa', 5);
      this.stringBase = r.mesh(sb);
      this.menuDef = null;
      this.buildDom();
    }

    /* ---------- the menu cards and the shopkeeper's speech bubble ---------- */
    buildDom() {
      const menu = this.menuEl = document.createElement('div');
      menu.className = 'shop-menu';
      menu.innerHTML = '<div class="shop-menu-title"></div><div class="shop-cards"></div>';
      document.body.appendChild(menu);
      this.titleEl = menu.firstChild;
      this.cardsEl = menu.lastChild;
      const bubble = this.bubbleEl = document.createElement('div');
      bubble.className = 'keeper-bubble';
      document.body.appendChild(bubble);
      this.bubbleUntil = 0;
      this.bubbleDef = null;
    }
    /* ---------- money: her stars (or pretend coins when the parent made the shop free) ---------- */
    /** True when treats cost her stars. */
    get paysStars() { return !!(this.money && this.money.on); }
    price(it) { return it.price || 1; }
    /** Can she pay for this one? (Always, when the shop is free.) */
    canBuy(it) { return !this.paysStars || this.money.can(this.price(it)); }
    canBuyAny(def) { return def.shop.items.some(it => this.canBuy(it)); }
    cheapest(def) { return def.shop.items.reduce((a, it) => (!a || this.price(it) < this.price(a) ? it : a), null); }
    /** Dim the cards she can't pay for yet (they light up again when she has more stars). */
    markPoor() {
      const def = this.menuDef;
      if (!def) return;
      this.poorFor = this.paysStars ? this.money.stars : -1;
      [...this.cardsEl.children].forEach((c, i) => c.classList.toggle('poor', !this.canBuy(def.shop.items[i])));
      // she found stars while the menu said to go and find some
      if (this.brokeTitle && this.canBuyAny(def) && !this.menuEl.classList.contains('busy')) this.title(this.cfg.menuTitle || 'What would you like?');
    }
    /** She tried to buy something she doesn't have enough stars for: a soft "uh-oh" and the shopkeeper says so. */
    cantPay(def, i) {
      const C = this.cfg, it = def.shop.items[i], have = this.money ? this.money.stars : 0;
      BG.beep(330, 0.13, { type: 'triangle', volume: 0.16 });
      BG.beep(247, 0.24, { type: 'triangle', delay: 0.15, volume: 0.16 });
      if (this.money) this.money.shake();
      const card = this.cardsEl.children[i];
      if (card) { card.classList.remove('no'); void card.offsetWidth; card.classList.add('no'); }
      if (performance.now() - this.lastNo < 2500) return; // pressed again straight away: just the beep
      this.lastNo = performance.now();
      const cheap = def.shop.items.filter(o => this.canBuy(o));
      const words = { item: it.say || it.name, price: priceWords(this.price(it), true), have: have ? priceWords(have, true) : 'no stars' };
      let line;
      if (!have) line = pick(C.noStars || ['Oh! You have no stars yet. Find stars in the park, then come back!']);
      else if (cheap.length) { const o = pick(cheap); line = pick(C.cheaper || C.notEnough).replace('{other}', o.say || o.name).replace('{otherPrice}', priceWords(this.price(o), true)); }
      else line = pick(C.notEnough || ['That is {price}. You have {have}. Find more stars in the park!']);
      this.keeperSay(def, fill(line, words));
      this.title(have ? `${it.emoji} ${this.price(it)} ⭐  ·  You have ${have} ⭐` : '⭐ Find stars in the park!', true);
    }

    /** Show the menu for a shop (Meenu's turn). */
    open(def) {
      const S = def.shop;
      this.menuDef = def;
      this.cardsEl.innerHTML = '';
      const stars = this.paysStars;
      S.items.forEach((it, i) => {
        const c = document.createElement('button');
        c.className = 'shop-card';
        c.style.setProperty('--card', it.color);
        const price = (stars ? '<i class="pstar">⭐</i>' : '<i class="coin"></i>').repeat(this.price(it));
        c.innerHTML = `<span class="sc-emoji">${it.emoji}</span><span class="sc-name">${it.name}</span><span class="sc-price">${price}</span>`;
        c.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (this.env.onCard) this.env.onCard(i); });
        this.cardsEl.appendChild(c);
      });
      this.title(this.cfg.menuTitle || 'What would you like?');
      this.menuEl.classList.add('show');
      this.menuEl.classList.remove('busy');
      this.markPoor();
      this.chime();
      const C = this.cfg;
      if (S.keeper) S.keeper.wave = 1.6;
      const broke = stars && !this.canBuyAny(def);
      const hello = broke ? pick(C.helloNoStars || C.hello) : pick(C.hello);
      this.keeperSay(def, fill(hello, { name: BG.name() || 'Meenu', price: priceWords(this.price(this.cheapest(def)), true) }));
      if (broke) this.title('⭐ Find stars in the park!', true);
      this.highlight(S.selected);
    }
    /** broke = a "not enough stars" title (goes back to the menu title when she can buy something). */
    title(text, broke) { this.titleEl.textContent = text; this.brokeTitle = !!broke; }
    highlight(i) {
      [...this.cardsEl.children].forEach((c, k) => c.classList.toggle('on', k === i));
    }
    /** She looks at another treat: light up its card, the shopkeeper says what it is and what it costs. */
    select(def, i) {
      const it = def.shop.items[i];
      this.highlight(i);
      const card = this.cardsEl.children[i];
      if (card) { card.classList.remove('pick'); void card.offsetWidth; card.classList.add('pick'); }
      const price = priceWords(this.price(it), this.paysStars);
      this.keeperSay(def, fill(it.line || pick(this.cfg.itemLines), { item: it.say || it.name, price, coins: price }));
      if (this.brokeTitle && this.canBuyAny(def) && !this.menuEl.classList.contains('busy')) this.title(this.cfg.menuTitle || 'What would you like?');
    }
    /** Her visit is over. empty = she spent all her stars (the goodbye says to find more). */
    close(def, bought, empty) {
      this.menuEl.classList.remove('show');
      this.menuDef = null;
      const C = this.cfg, S = def.shop;
      if (S.keeper) S.keeper.wave = 1.4;
      const kid = this.env.meenu;
      const bye = pick((empty && C.byeNoStars) || C.bye);
      if (bought > 0 && C.balloon && S.keeper && C.balloonEvery === 'visit') {
        this.keeperSay(def, pick(C.balloonLines));
        setTimeout(() => { this.giveBalloon(S.keeper, kid); }, 700);
        setTimeout(() => this.keeperSay(def, bye), 2600);
      } else this.keeperSay(def, bye);
    }
    /** The shopkeeper talks: a speech bubble over their head (and their voice, unless quiet). */
    keeperSay(def, text, quiet) {
      this.bubbleDef = def;
      this.bubbleEl.textContent = text;
      this.bubbleEl.classList.add('show');
      this.bubbleUntil = performance.now() + 1800 + text.split(/\s+/).length * 330;
      if (!quiet) this.env.say(text, 2, this.cfg.keeperVoice);
    }

    /* ---------- sounds ---------- */
    chime() { BG.beep('E6', 0.55, { type: 'sine', volume: 0.16 }); BG.beep('C6', 0.8, { type: 'sine', delay: 0.32, volume: 0.16 }); }
    clink(quiet) {
      const v = quiet ? 0.03 : 0.11;
      BG.beep(2300 + Math.random() * 500, 0.08, { type: 'sine', volume: v });
      BG.beep(3300 + Math.random() * 300, 0.06, { type: 'sine', delay: 0.035, volume: v * 0.7 });
    }
    /** The till: a soft little "ding-ding" (it used to be a loud ka-ching with a hiss). shop.tillVolume, 0 = silent. */
    kaching(quiet) {
      const v = (this.cfg.tillVolume !== undefined ? this.cfg.tillVolume : 0.05) * (quiet ? 0.3 : 1);
      if (v <= 0) return;
      BG.beep('E6', 0.22, { type: 'sine', volume: v });
      BG.beep('A6', 0.35, { type: 'sine', delay: 0.1, volume: v * 0.8 });
    }

    /* ---------- buying: one timeline per treat ---------- */
    /** A child buys a treat. Returns { handAt, eatAt, done }: seconds until the shopkeeper hands it
     *  over, until it's in her hand, and until it's all eaten. quiet = another child (no voices). */
    buy(def, it, kid, quiet) {
      const S = def.shop, C = this.cfg, keeper = S.keeper;
      const price = this.price(it), gap = C.coinGap || 0.6, fly = 0.38;
      const stars = this.paysStars;
      // her stars come off her score (top left) into her hand first, then onto the counter
      const fromScore = stars && !quiet && kid === this.env.meenu;
      const lead = fromScore ? 0.4 : 0;
      if (fromScore) this.money.pay(price);
      const b = { def, it, kid, keeper, quiet, t: 0, price, treat: null, stars, fromScore };
      b.scoreAt = k => k * gap;
      b.coinAt = k => lead + k * gap;
      b.chingAt = lead + (price - 1) * gap + fly + 0.25;
      b.fetchAt = b.chingAt + 0.35;
      b.grabAt = b.fetchAt + (C.fetchTime || 1.2) * 0.5;
      b.handAt = b.fetchAt + (C.fetchTime || 1.2);
      b.eatAt = b.handAt + C.handTime;
      b.done = b.eatAt + C.eatTime + 0.3;
      if (!keeper) { b.chingAt = 0.1; b.fetchAt = b.grabAt = b.handAt = 0.2; b.eatAt = b.handAt + C.handTime; b.done = b.eatAt + C.eatTime + 0.3; }
      if (keeper && keeper.home === undefined) keeper.home = keeper.heading;
      // where the coins go: on the counter between her and the shopkeeper
      const gy = kid.pos[1];
      const c = keeper ? lerp(kid.pos, keeper.pos, 0.5) : kid.pos.slice();
      b.pile = [c[0], S.counterTop !== undefined ? S.counterTop : gy + 0.86, c[2]];
      if (!quiet) {
        this.menuEl.classList.add('busy');
        this.title(`${cap(priceWords(price, stars))}, please!`);
        this.markPoor();
      }
      this.buys.push(b);
      return { handAt: b.handAt, eatAt: b.eatAt, done: b.done };
    }

    /** While she buys something (Meenu only): where she and the shopkeeper are, for the camera's close-up
     *  (main.js updateCamera). From paying until a moment after the treat is in her hand (shop.closeUp). */
    closeUp(kid) {
      const C = this.cfg.closeUp || {};
      if (C.on === false) return null;
      const b = this.buys.find(o => o.kid === kid && !o.quiet && o.keeper);
      if (!b || b.t > b.eatAt + (C.holdAfter !== undefined ? C.holdAfter : 1.2)) return null;
      return { kid: b.kid.pos, keeper: b.keeper.pos, pile: b.pile };
    }

    /** The pose a child should take right now at the counter (or null). */
    pose(kid) {
      const b = this.buys.find(o => o.kid === kid);
      if (!b) return null;
      if (b.t < b.chingAt - 0.2) return 'give';                // holding out a coin
      if (b.t > b.handAt - 0.1 && b.t < b.eatAt) return 'give'; // hand out for the treat
      return null;
    }

    /** She said thank you: the shopkeeper says you're welcome, with hearts. */
    thank(def, kid) {
      const C = this.cfg;
      this.env.say(pick(C.thanks), 3);
      kid.express('excited', 2);
      [0, 250, 500].forEach(d => setTimeout(() => this.env.pop('💖'), d));
      const p = this.env.cam.project(kid.headCenter);
      if (p.inFront) this.env.confetti(p.x, p.y, 25);
      if (def.shop.keeper) def.shop.keeper.wave = 1.2;
      // after her "Thank you!" has had its turn (say() holds the voice for 1.6 s for a more important line)
      setTimeout(() => this.keeperSay(def, pick(C.welcome).replace('{name}', BG.name() || 'Meenu')), 1700);
      if (C.balloon && C.balloonOnThanks && def.shop.keeper) {
        setTimeout(() => {
          this.keeperSay(def, pick(C.thanksBalloonLines || C.balloonLines), true); // (the bubble only: the voice is busy)
          this.giveBalloon(def.shop.keeper, kid);
        }, 3600);
      }
      if (this.env.onThank) this.env.onThank(kid);
    }

    treatMesh(it) {
      if (!this.bases[it.name]) this.bases[it.name] = this.env.renderer.mesh(treatBuilder(it));
      return Object.assign({}, this.bases[it.name], { model: M.ident(), tint: [1, 1, 1], visible: true });
    }

    /** Every frame (after the children have moved). */
    update(dt) {
      const C = this.cfg;
      // the buying timelines
      for (let i = this.buys.length - 1; i >= 0; i--) {
        const b = this.buys[i], t0 = b.t;
        b.t += dt;
        const at = x => (t0 < x || (t0 === 0 && x === 0)) && b.t >= x;
        const K = b.keeper;
        for (let k = 0; k < b.price; k++) {
          if (b.fromScore && at(b.scoreAt(k))) this.fromScore(b);
          if (at(b.coinAt(k))) this.launchCoin(b, k);
        }
        if (at(b.chingAt)) {
          this.kaching(b.quiet);
          this.coins.filter(c => c.buy === b).forEach(c => { c.phase = 'scoop'; c.t = 0; c.from = c.pos.slice(); });
          if (!b.quiet) this.title('Ka-ching!');
        }
        if (K) {
          // the shopkeeper turns to the treat, reaches for it, turns back and hands it over
          const spot = b.def.shop.spots[b.def.shop.items.indexOf(b.it)] || K.handR;
          const item = [spot[0], spot[1] - 0.62, spot[2]];
          if (b.t >= b.fetchAt && b.t < b.handAt + 0.6) {
            const toItem = Math.atan2(item[0] - K.pos[0], item[2] - K.pos[2]);
            const toKid = Math.atan2(b.kid.pos[0] - K.pos[0], b.kid.pos[2] - K.pos[2]);
            K.turnTo(b.t < b.grabAt + 0.1 ? toItem : toKid, dt, 7);
            K.keeperPose = b.t < b.grabAt + 0.15 && b.t > b.fetchAt + 0.25 ? 'reach' : b.t > b.handAt - 0.35 ? 'give' : null;
          }
          if (at(b.handAt + 0.6)) { K.keeperPose = null; }
          if (at(b.grabAt)) { // the treat comes off the counter into the shopkeeper's hand
            const mesh = this.treatMesh(b.it);
            b.treat = { mesh, kid: b.kid, item: b.it, phase: 'grab', t: 0, from: item, bite: 0, quiet: b.quiet };
            this.treats.push(b.treat);
            if (!b.quiet) this.title('Here you go!');
          }
        } else if (at(b.grabAt)) {
          b.treat = { mesh: this.treatMesh(b.it), kid: b.kid, item: b.it, phase: 'fly', t: 0, from: b.kid.handR.slice(), bite: 0, quiet: b.quiet };
          this.treats.push(b.treat);
        }
        if (K && !b.quiet && C.balloon && C.balloonEvery !== 'visit' && at(b.handAt + 1.3)) {
          this.keeperSay(b.def, pick(C.treatBalloonLines || C.balloonLines), true); // the bubble only: the voice says "thank you" next
          this.giveBalloon(K, b.kid);
        }
        if (at(b.handAt) && b.treat) {
          if (K && K.held === b.treat.mesh) K.held = null;
          b.treat.phase = 'fly'; b.treat.t = 0; b.treat.from = K ? K.handR.slice() : b.kid.handR.slice();
          if (K) this.keeperSay(b.def, pick(C.giving).replace('{item}', b.it.say || b.it.name), b.quiet);
        }
        if (b.t >= b.done) {
          if (K) { K.keeperPose = null; }
          this.buys.splice(i, 1);
        } else if (K && b.t > b.handAt + 0.6 && Math.abs(JP.wrapAngle(K.home - K.heading)) > 0.01) K.turnTo(K.home, dt, 4);
      }
      // the shopkeeper turns back to the counter when nobody's buying
      this.coinsUpdate(dt);
      this.treatsUpdate(dt);
      this.balloonsUpdate(dt);
      // while she buys something the camera comes in close: the menu slides down out of the way
      this.menuEl.classList.toggle('closeup', !!this.closeUp(this.env.meenu));
      // the menu goes away when her turn ends (e.g. she walked off)
      if (this.menuDef && this.menuDef.shop.selected < 0) { this.menuEl.classList.remove('show'); this.menuDef = null; }
      if (this.menuDef && !this.buys.some(b => b.kid === this.env.meenu)) {
        if (this.menuEl.classList.contains('busy')) { this.menuEl.classList.remove('busy'); this.title(this.cfg.menuTitle || 'What would you like?'); }
      }
      // a visit cut short with stars still to fly out: show her real number
      if (this.money && this.money.out && !this.buys.some(b => b.fromScore)) { this.money.out = 0; this.money.show(); }
      // more stars (or the parent switched the shop to free): light the cards up again
      if (this.menuDef && (this.paysStars ? this.money.stars : -1) !== this.poorFor) this.markPoor();
    }

    /** A star leaves her score (top left of the screen) and flies down into her hand. */
    fromScore(b) {
      const from = this.money.take();
      BG.beep(1200 + Math.random() * 200, 0.07, { type: 'sine', slideTo: 900, volume: 0.07 });
      const p = this.env.cam.project(b.kid.handR);
      if (!p.inFront) return;
      const f = document.createElement('div');
      f.className = 'star-fly';
      f.textContent = '⭐';
      f.style.left = from[0] + 'px';
      f.style.top = from[1] + 'px';
      document.body.appendChild(f);
      const dx = p.x - from[0], dy = p.y - from[1];
      if (f.animate) {
        f.animate([
          { transform: 'translate(-50%, -50%) scale(1.1)' },
          { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 60}px)) scale(1)`, offset: 0.5 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.45)` },
        ], { duration: 400, easing: 'ease-in', fill: 'forwards' });
      }
      setTimeout(() => f.remove(), 420);
    }
    launchCoin(b, k) {
      const mesh = Object.assign({}, b.stars ? this.starBase : this.coinBase, { model: M.ident(), visible: true });
      let to;
      if (b.stars) { // stars stand up in a row on the counter, side by side
        const K = b.keeper, d = K ? V.sub(K.pos, b.kid.pos) : [0, 0, 1];
        const side = V.norm([-d[2], 0, d[0]]), o = (k - (b.price - 1) / 2) * 0.13;
        to = [b.pile[0] + side[0] * o, b.pile[1] + 0.115, b.pile[2] + side[2] * o];
      } else to = [b.pile[0] + rand(-0.05, 0.05), b.pile[1] + 0.01 + k * 0.02, b.pile[2] + rand(-0.04, 0.04)];
      this.coins.push({ mesh, buy: b, star: b.stars, n: k + 1, from: b.kid.handR.slice(), to, pos: b.kid.handR.slice(), t: 0, phase: 'fly', spin: rand(0, 6) });
    }
    coinsUpdate(dt) {
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        c.t += dt;
        if (c.phase === 'fly') { // a little arc from her hand onto the counter, flipping over
          const u = Math.min(1, c.t / 0.38);
          c.pos = lerp(c.from, c.to, u);
          c.pos[1] += Math.sin(u * Math.PI) * 0.22;
          c.spin += dt * 18;
          JP.setModel(c.mesh, M.mul(M.translate(c.pos[0], c.pos[1], c.pos[2]), c.star ? M.rotY(c.spin) : M.rotX(u < 1 ? c.spin : 0)));
          if (u >= 1) {
            c.phase = 'rest';
            this.clink(c.buy.quiet);
            if (!c.buy.quiet) { // count them out loud: "One! Two!"
              this.env.say((JP.NUMBER_WORDS[c.n] || c.n) + '!', 3);
              this.countPop(c.n, c.to);
              this.title((c.star ? '⭐ ' : '🪙 ') + c.n);
            }
          }
        } else if (c.phase === 'rest') { // a star on the counter turns slowly to face her
          if (c.star) {
            const want = Math.atan2(c.buy.kid.pos[0] - c.pos[0], c.buy.kid.pos[2] - c.pos[2]);
            c.spin += JP.wrapAngle(want - c.spin) * (1 - Math.exp(-6 * dt));
            JP.setModel(c.mesh, M.mul(M.translate(c.pos[0], c.pos[1], c.pos[2]), M.rotY(c.spin)));
          }
        } else if (c.phase === 'scoop') { // the shopkeeper sweeps them into the till
          const K = c.buy.keeper;
          const u = Math.min(1, c.t / 0.35);
          const to = K ? [K.pos[0], c.from[1] + 0.05, K.pos[2]] : c.from;
          c.pos = lerp(c.from, to, ease(u));
          const s = 1 - u * 0.8;
          JP.setModel(c.mesh, M.mul(M.translate(c.pos[0], c.pos[1], c.pos[2]), M.mul(M.rotY(c.star ? c.spin : 0), M.scale(s, s, s))));
          if (u >= 1) this.coins.splice(i, 1);
        }
      }
    }
    /** A big gold number pops up over a coin as it lands. */
    countPop(n, p3) {
      const p = this.env.cam.project(p3);
      if (!p.inFront) return;
      const el = document.createElement('div');
      el.className = 'coin-count';
      el.textContent = n;
      el.style.left = p.x + 'px';
      el.style.top = (p.y - 30) + 'px';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1300);
    }

    treatsUpdate(dt) {
      const C = this.cfg;
      for (let i = this.treats.length - 1; i >= 0; i--) {
        const tr = this.treats[i];
        tr.t += dt;
        const b = this.buys.find(o => o.treat === tr);
        const K = b && b.keeper;
        if (tr.phase === 'grab') { // off the counter into the shopkeeper's hand
          const u = Math.min(1, tr.t / 0.25);
          const p = lerp(tr.from, K ? K.handR : tr.from, ease(u));
          JP.setModel(tr.mesh, M.translate(p[0], p[1], p[2]));
          if (u >= 1) { tr.phase = 'keeper'; if (K) K.held = tr.mesh; }
        } else if (tr.phase === 'keeper') {
          // the shopkeeper holds it (Kid puts it in their hand)
        } else if (tr.phase === 'fly') { // from the shopkeeper's hand to hers, in a little arc
          const u = Math.min(1, tr.t / C.handTime);
          const p = V.lerp(tr.from, tr.kid.handR, u);
          JP.setModel(tr.mesh, M.translate(p[0], p[1] + Math.sin(u * Math.PI) * 0.25, p[2]));
          if (u >= 1) {
            tr.phase = 'eat'; tr.t = 0;
            tr.kid.held = tr.mesh;
            tr.kid.express('excited', C.eatTime);
            if (!tr.quiet) { BG.sfx.pop(); this.env.pop(tr.item.emoji); }
          }
        } else { // she holds it and eats it, bite by bite
          if (tr.t - tr.bite > 0.75) {
            tr.bite = tr.t;
            const drink = tr.item.type === 'can';
            const v = tr.quiet ? 0.02 : 0.08;
            BG.beep(drink ? 260 : 520, 0.06, { type: drink ? 'sine' : 'triangle', slideTo: drink ? 200 : 380, volume: v });
          }
          const left = Math.max(0, 1 - tr.t / C.eatTime); // it gets smaller as she eats
          const s = 0.5 + 0.5 * left;
          if (tr.kid.held === tr.mesh) JP.setModel(tr.mesh, M.mul(tr.mesh.model, M.scale(s, s, s)));
          if (tr.t >= C.eatTime) {
            if (tr.kid.held === tr.mesh) tr.kid.held = null;
            this.treats.splice(i, 1);
            if (this.env.onEaten) this.env.onEaten(tr.kid, tr.item);
          }
        }
      }
    }

    /* ---------- the free balloon ---------- */
    giveBalloon(from, kid) {
      const C = this.cfg;
      const held = this.balloons.filter(o => o.kid === kid && o.phase !== 'away');
      held.forEach(o => { if (o.phase === 'held') o.t = 0; }); // the ones she has stay longer too
      if (held.length >= (C.balloonMax || 1)) { BG.sfx.boing(); return; }
      // a colour she isn't holding yet
      const have = held.map(o => o.color);
      const cols = (C.balloonColors || ['#ff595e']).filter(c => have.indexOf(c) < 0);
      const color = pick(cols.length ? cols : C.balloonColors || ['#ff595e']);
      const col = JP.rgb(color);
      const mesh = Object.assign({}, this.balloonBase, { model: M.ident(), tint: col, visible: true });
      const string = Object.assign({}, this.stringBase, { model: M.ident(), visible: true });
      const start = V.add(from.handR, [0, 0.45, 0]);
      // each balloon in the bunch has its own place (slot 0 straight up, then one to each side)
      const used = held.map(o => o.slot);
      let slot = 0;
      while (used.indexOf(slot) >= 0) slot++;
      this.balloons.push({ kid, mesh, string, color, slot, pos: start, from: start, vel: [0, 0, 0], t: 0, phase: 'give', sway: rand(0, 6) });
      BG.sfx.boing();
      if (kid === this.env.meenu) setTimeout(() => this.env.pop('🎈'), 500);
    }
    balloonsUpdate(dt) {
      const C = this.cfg, L = C.balloonString || 0.85;
      for (let i = this.balloons.length - 1; i >= 0; i--) {
        const B = this.balloons[i];
        B.t += dt;
        B.sway += dt;
        const hand = B.kid.handL || B.kid.handR;
        // it floats up a little out to her left and behind her, so it doesn't hide what she's looking at
        // (a bunch fans out: slot 1 further out to her left, slot 2 behind her)
        const side = 0.3 + (B.slot === 1 ? 0.28 : B.slot === 2 ? -0.05 : 0), back = 0.18 + (B.slot === 2 ? 0.3 : B.slot === 1 ? 0.06 : 0);
        const h = B.kid.heading, ox = -Math.cos(h) * side - Math.sin(h) * back, oz = Math.sin(h) * side - Math.cos(h) * back;
        const lift = B.slot ? -0.08 * B.slot : 0;
        const top = [hand[0] + ox + Math.sin(B.sway * 1.3) * 0.1, hand[1] + lift + Math.sqrt(Math.max(0.1, L * L - ox * ox - oz * oz)), hand[2] + oz + Math.cos(B.sway * 0.9) * 0.08];
        if (B.phase === 'give') { // floats over from the shopkeeper's hand to hers
          const u = Math.min(1, B.t / 0.9);
          B.pos = lerp(B.from, top, ease(u));
          if (u >= 1) { B.phase = 'held'; B.t = 0; }
        } else if (B.phase === 'held') { // bobbing on its string, following her around
          for (let k = 0; k < 3; k++) B.vel[k] += (top[k] - B.pos[k]) * 14 * dt;
          B.vel = B.vel.map(v => v * Math.exp(-3.5 * dt));
          B.pos = V.add(B.pos, V.mul(B.vel, dt));
          const d = V.sub(B.pos, hand), len = V.len(d);
          if (len > L) B.pos = V.add(hand, V.mul(d, L / len)); // the string holds it
          if (B.t > (C.balloonTime || 45)) {
            B.phase = 'away'; B.t = 0;
            if (this.env.onBalloonGone) this.env.onBalloonGone(B.kid);
          }
        } else { // she let go: up, up and away
          B.pos = [B.pos[0] + Math.sin(B.sway) * 0.3 * dt, B.pos[1] + (0.8 + B.t * 0.3) * dt, B.pos[2] + 0.2 * dt];
          B.mesh.alpha = B.string.alpha = 1;
          if (B.t > 9) { this.balloons.splice(i, 1); continue; }
        }
        JP.setModel(B.mesh, M.mul(M.translate(B.pos[0], B.pos[1], B.pos[2]), M.rotZ(Math.sin(B.sway * 1.1) * 0.12)));
        // the string: from her hand to the bottom of the balloon (or dangling under it once let go)
        const bottom = V.add(B.pos, [0, -0.27, 0]);
        const a = B.phase === 'away' ? V.add(bottom, [Math.sin(B.sway * 2) * 0.1, -L * 0.8, 0]) : (B.phase === 'give' ? V.add(bottom, [0, -L * 0.6, 0]) : hand);
        B.string.model = Shop.alongY(a, bottom);
      }
    }
    /** A matrix that stretches the unit string (0..1 up the y axis) from a to b. */
    static alongY(a, b) {
      const d = V.sub(b, a), len = Math.max(1e-4, V.len(d));
      const y = V.mul(d, 1 / len);
      let x = V.cross(y, [0, 0, 1]);
      if (V.len(x) < 1e-3) x = V.cross(y, [1, 0, 0]);
      x = V.norm(x);
      const z = V.cross(x, y);
      const m = M.ident();
      m[0] = x[0]; m[1] = x[1]; m[2] = x[2];
      m[4] = d[0]; m[5] = d[1]; m[6] = d[2];
      m[8] = z[0]; m[9] = z[1]; m[10] = z[2];
      m[12] = a[0]; m[13] = a[1]; m[14] = a[2];
      return m;
    }

    /** Put the speech bubble over the shopkeeper's head (after the camera moved). */
    placeDom() {
      const el = this.bubbleEl;
      if (!el.classList.contains('show')) return;
      const K = this.bubbleDef && this.bubbleDef.shop.keeper;
      if (!K || performance.now() > this.bubbleUntil) { el.classList.remove('show'); return; }
      const p = this.env.cam.project(V.add(K.headCenter, [0, 0.45, 0]));
      if (!p.inFront || p.x < -50 || p.x > innerWidth + 50 || p.y < -50 || p.y > innerHeight + 50) { el.style.visibility = 'hidden'; return; }
      el.style.visibility = '';
      el.style.left = Math.max(120, Math.min(innerWidth - 120, p.x)) + 'px';
      el.style.top = Math.max(90, p.y) + 'px';
    }

    meshes() {
      const out = this.treats.map(t => t.mesh).concat(this.coins.map(c => c.mesh));
      this.balloons.forEach(B => { out.push(B.mesh); out.push(B.string); });
      return out;
    }
  }

  JP.Shop = Shop;
  JP.Stars = Stars;
  JP.treatBuilder = treatBuilder;
})(window.JP);
