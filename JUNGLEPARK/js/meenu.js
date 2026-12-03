/* ==========================================================================
   Jungle Park: CHILDREN. `JP.Kid` is any child in the park, built from
   simple 3D shapes. Meenu is a Kid whose face is her photo (an <img> laid
   over her head on screen, swapping to the "excited" or "sliding" photo when
   she's having fun). The other children get a drawn face, and their own
   skin, hair style, clothes and size (see `look` below and js/kids.js).

   look = {
     skinColor, hairColor, hairStyle: 'buns' | 'short' | 'ponytail' | 'curly' | 'bob' | 'cap',
     hairTieColor, capColor, outfit: 'pants' | 'shorts' | 'dress' | 'overalls',
     shirtColor, jeansColor (pants, shorts, skirt or overalls), shoeColor, shoeTrim,
     shirtStar (white star on the shirt), scale (1 = Meenu's size), turnSpeed,
     glasses (true or a colour), mustache (a colour): the whiteboard's teacher,
     faces + faceSize + facePosition (photo face only)
   }

   Body states (animations): idle, walk, run, climb, stairs, crawl, sit, slide,
   swing, ride, rider, bounce, jump, cheer, wave, eat, pet, point (the teacher's stick).
   ========================================================================== */
window.JP = window.JP || {};
(function (JP) {
  'use strict';
  const { M, V } = JP;

  const HIP = 0.46;        // hip height at scale 1 (leg length + shoe)
  const HEAD_R = 0.13;
  const POSE_KEYS = ['legL', 'legR', 'legLz', 'legRz', 'armL', 'armR', 'armLz', 'armRz', 'lean', 'headTilt', 'bob'];
  const emptyPose = () => Object.fromEntries(POSE_KEYS.map(k => [k, 0]));
  function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

  class Kid {
    /** faceEl: an <img> for a photo face (Meenu). Without it the child gets a drawn face. */
    constructor(renderer, look, faceEl) {
      this.cfg = look;
      this.scale = look.scale || 1;
      this.hip = HIP * this.scale;
      this.pos = [0, 0, 0];
      this.heading = 0;      // radians, 0 = facing south (+z)
      this.pitch = 0;        // tip forward / back (swings, rides)
      this.roll = 0;         // lean left / right
      this.held = null;      // a mesh held in the right hand (a treat from the shop)
      this.handR = [0, 0, 0]; // where the right hand is (world)
      this.handL = [0, 0, 0]; // ...and the left (a balloon string)
      this.extraY = 0;       // jumps and bounces
      this.state = 'idle';
      this.speed = 0;
      this.phase = Math.random() * 6;
      this.time = Math.random() * 10;
      this.pose = emptyPose();
      this.exprOverride = null;
      this.exprUntil = 0;
      this.faceEl = faceEl || null;
      this.faceShown = '';
      this.faceLight = 1;    // the photo is dimmed at night to match the body
      this.headCenter = [0, 1, 0];
      this.meshes = this._build(renderer);
      if (this.faceEl) {
        // preload the face photos so they swap without a flicker
        this.faceImgs = {};
        Object.entries(look.faces).forEach(([k, src]) => { const im = new Image(); im.src = src; this.faceImgs[k] = im; });
        this.faceEl.style.objectPosition = look.facePosition;
        this.setFace('normal');
      }
    }

    get list() { return Object.values(this.meshes); }

    _build(r) {
      const c = this.cfg;
      const outfit = c.outfit || 'pants';
      const pants = c.jeansColor;
      const legTop = outfit === 'shorts' ? pants : outfit === 'dress' ? c.skinColor : pants;
      const legColor = outfit === 'pants' || outfit === 'overalls' ? pants : c.skinColor;

      const torso = new JP.Builder();
      torso.push().scale(1, 1, 0.66);
      torso.push().translate(0, -0.07, 0).cylinder({ r: 0.132, r2: 0.136, h: 0.11, seg: 14, color: outfit === 'dress' ? c.shirtColor : pants }).pop();
      torso.cylinder({ r: 0.138, r2: 0.118, h: 0.3, seg: 14, color: c.shirtColor });
      if (outfit === 'overalls') torso.push().translate(0, 0.0, 0).cylinder({ r: 0.142, r2: 0.135, h: 0.13, seg: 14, color: pants }).pop();
      torso.pop();
      if (outfit === 'dress') torso.push().translate(0, -0.2, 0).scale(1, 1, 0.8).cylinder({ r: 0.22, r2: 0.14, h: 0.2, seg: 16, color: c.shirtColor, bottom: true }).pop();
      if (outfit === 'overalls') {
        torso.block(0, 0.06, 0.085, 0.13, 0.13, 0.02, pants);
        [-1, 1].forEach(s => torso.push().translate(s * 0.07, 0.19, 0.08).rotateX(0.1).block(0, -0.06, 0, 0.03, 0.15, 0.02, pants).pop());
      }
      [-1, 1].forEach(s => torso.push().translate(s * 0.125, 0.255, 0).sphere({ r: 0.052, seg: 10, rings: 8, color: c.shirtColor }).pop());
      torso.push().translate(0, 0.285, 0).cylinder({ r: 0.045, h: 0.07, seg: 8, color: c.skinColor }).pop();
      if (c.shirtStar) torso.push().translate(0, 0.16, 0.088).scale(0.045, 0.045, 0.045).extrude(JP.starShape(1, 0.5), 0.3, '#ffffff').pop();

      const head = new JP.Builder();
      head.push().translate(0, HEAD_R, 0).sphere({ r: HEAD_R, seg: 16, rings: 12, color: c.skinColor }).pop();
      [-1, 1].forEach(s => head.push().translate(s * 0.125, HEAD_R - 0.01, 0.01).sphere({ r: 0.028, seg: 8, rings: 6, color: c.skinColor }).pop());
      this._hair(head, c);
      if (!this.faceEl) this._face(head, c);

      const arm = () => {
        const a = new JP.Builder();
        a.push().rotateX(Math.PI);
        a.cylinder({ r: 0.046, r2: 0.04, h: 0.11, seg: 8, color: c.shirtColor });
        a.push().translate(0, 0.11, 0).cylinder({ r: 0.034, r2: 0.03, h: 0.17, seg: 8, color: c.skinColor }).pop();
        a.push().translate(0, 0.3, 0).sphere({ r: 0.037, seg: 8, rings: 6, color: c.skinColor }).pop();
        a.pop();
        return a;
      };
      const leg = () => {
        const l = new JP.Builder();
        l.push().rotateX(Math.PI);
        if (legTop !== legColor) {
          l.cylinder({ r: 0.06, r2: 0.056, h: 0.14, seg: 10, color: legTop });
          l.push().translate(0, 0.14, 0).cylinder({ r: 0.05, r2: 0.047, h: 0.25, seg: 10, color: legColor, bottom: true }).pop();
        } else l.cylinder({ r: 0.058, r2: 0.05, h: 0.39, seg: 10, color: legColor, bottom: true });
        l.pop();
        l.block(0, -HIP, 0.03, 0.105, 0.07, 0.18, c.shoeColor);
        l.block(0, -HIP, 0.03, 0.112, 0.022, 0.186, c.shoeTrim);
        return l;
      };
      const shadow = new JP.Builder();
      shadow.disc(0.3, '#000000', { seg: 20, y: 0 });
      return {
        torso: r.mesh(torso), head: r.mesh(head),
        armL: r.mesh(arm()), armR: r.mesh(arm()), legL: r.mesh(leg()), legR: r.mesh(leg()),
        shadow: r.mesh(shadow, { transparent: true, alpha: 0.3, unlit: true, depthWrite: false }),
      };
    }

    _hair(h, c) {
      const hair = c.hairColor;
      const style = c.hairStyle || 'buns';
      const cap = () => h.push().translate(0, HEAD_R + 0.018, -0.03).sphere({ r: 0.14, seg: 16, rings: 12, color: hair }).pop();
      if (style === 'buns') {
        cap();
        [-1, 1].forEach(s => {
          h.push().translate(s * 0.16, HEAD_R + 0.05, -0.06).sphere({ r: 0.06, seg: 10, rings: 8, color: hair }).pop();
          h.push().translate(s * 0.12, HEAD_R + 0.05, -0.05).rotateZ(Math.PI / 2).translate(0, -0.015, 0).cylinder({ r: 0.035, h: 0.03, seg: 10, color: c.hairTieColor, bottom: true }).pop();
        });
      } else if (style === 'short') {
        h.push().translate(0, HEAD_R + 0.025, -0.02).scale(1, 0.9, 1).sphere({ r: 0.137, seg: 16, rings: 12, color: hair, hemi: true }).pop();
        h.push().translate(0, HEAD_R + 0.0, -0.045).sphere({ r: 0.125, seg: 14, rings: 10, color: hair }).pop();
      } else if (style === 'ponytail') {
        cap();
        h.push().translate(0, HEAD_R + 0.07, -0.15).rotateZ(Math.PI / 2).translate(0, -0.015, 0).cylinder({ r: 0.03, h: 0.03, seg: 10, color: c.hairTieColor, bottom: true }).pop();
        h.tube([[0, HEAD_R + 0.07, -0.16], [0, HEAD_R - 0.02, -0.21], [0, HEAD_R - 0.13, -0.19]], t => 0.05 - t * 0.025, hair, 8);
      } else if (style === 'curly') {
        cap();
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * Math.PI * 2;
          const y = HEAD_R + 0.04 + Math.sin(a * 2) * 0.03;
          h.push().translate(Math.cos(a) * 0.12, y, Math.sin(a) * 0.1 - 0.03).sphere({ r: 0.055, seg: 8, rings: 6, color: hair }).pop();
        }
        h.push().translate(0, HEAD_R + 0.12, -0.02).sphere({ r: 0.07, seg: 8, rings: 6, color: hair }).pop();
      } else if (style === 'bob') {
        cap();
        h.push().translate(0, HEAD_R - 0.02, -0.04).scale(1.12, 1.05, 1).sphere({ r: 0.135, seg: 16, rings: 10, color: hair }).pop();
        h.block(0, HEAD_R + 0.07, 0.085, 0.2, 0.05, 0.05, hair); // fringe
      } else if (style === 'cap') {
        h.push().translate(0, HEAD_R + 0.0, -0.045).sphere({ r: 0.126, seg: 14, rings: 10, color: hair }).pop();
        h.push().translate(0, HEAD_R + 0.03, -0.005).sphere({ r: 0.142, seg: 16, rings: 10, color: c.capColor, hemi: true }).pop();
        h.push().translate(0, HEAD_R + 0.035, 0.13).scale(1, 0.18, 1).cylinder({ r: 0.1, h: 0.12, seg: 14, color: c.capColor }).pop();
      }
    }

    _face(h, c) {
      const z = HEAD_R * 0.93;
      [-1, 1].forEach(s => {
        h.push().translate(s * 0.045, HEAD_R + 0.02, z).scale(1, 1.25, 0.6).sphere({ r: 0.018, seg: 8, rings: 6, color: '#1d1d24' }).pop();
        h.push().translate(s * 0.04, HEAD_R + 0.028, z + 0.009).sphere({ r: 0.006, seg: 6, rings: 4, color: '#ffffff' }).pop();
        h.push().translate(s * 0.075, HEAD_R - 0.025, z - 0.022).scale(1, 0.6, 0.4).sphere({ r: 0.024, seg: 8, rings: 6, color: '#f39aa5' }).pop();
      });
      const mouth = [];
      for (let i = 0; i <= 8; i++) { const a = -0.9 + (i / 8) * 1.8; mouth.push([Math.sin(a) * 0.045, HEAD_R - 0.035 - Math.cos(a) * 0.022, z + 0.006 - (1 - Math.cos(a)) * 0.01]); }
      h.tube(mouth, 0.007, '#b8323c', 5);
      h.push().translate(0, HEAD_R - 0.005, z + 0.01).sphere({ r: 0.014, seg: 6, rings: 4, color: JP.shade(c.skinColor, -0.06) }).pop();
      if (c.glasses) { // round glasses (the whiteboard's teacher): glasses: true or a colour
        const gc = c.glasses === true ? '#2b2b2b' : c.glasses;
        [-1, 1].forEach(s => {
          const ring = [];
          for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2; ring.push([s * 0.047 + Math.cos(a) * 0.031, HEAD_R + 0.02 + Math.sin(a) * 0.029, z + 0.017]); }
          h.tube(ring, 0.0055, gc, 4);
          h.tube([[s * 0.078, HEAD_R + 0.024, z + 0.014], [s * 0.122, HEAD_R + 0.03, z - 0.06]], 0.005, gc, 4);
        });
        h.tube([[-0.016, HEAD_R + 0.026, z + 0.019], [0.016, HEAD_R + 0.026, z + 0.019]], 0.005, gc, 4);
      }
      if (c.mustache) h.push().translate(0, HEAD_R - 0.019, z + 0.01).scale(1, 0.36, 0.5).sphere({ r: 0.046, seg: 10, rings: 6, color: c.mustache }).pop();
    }

    /** Turn smoothly toward a heading. */
    turnTo(h, dt, rate) {
      const d = wrapAngle(h - this.heading);
      this.heading = wrapAngle(this.heading + d * Math.min(1, dt * (rate || this.cfg.turnSpeed || 10)));
    }

    /** Show a face for a while ('normal' | 'excited' | 'sliding'). */
    express(name, seconds) {
      this.exprOverride = name;
      this.exprUntil = this.time + (seconds || 2);
    }

    setFace(name) {
      if (!this.faceEl || this.faceShown === name) return;
      this.faceShown = name;
      this.faceEl.src = this.cfg.faces[name] || this.cfg.faces.normal;
    }

    update(dt, groundY) {
      this.time += dt;
      const t = this.time;
      const s = this.state;
      const P = emptyPose();
      // moving speed drives the step cycle (no speed = legs stay still, e.g. waiting on a ladder)
      const cycle = s === 'run' ? 2.3 : s === 'walk' ? 3.0 : s === 'stairs' || s === 'climb' || s === 'crawl' ? 5.5 : 0;
      this.phase += dt * (cycle && this.speed > 0 ? cycle * Math.max(0.6, this.speed) : 0);
      const sn = Math.sin(this.phase);
      switch (s) {
        case 'walk':
          P.legL = 0.55 * sn; P.legR = -0.55 * sn; P.armL = -0.5 * sn; P.armR = 0.5 * sn;
          P.armLz = P.armRz = 0.12; P.bob = Math.abs(Math.cos(this.phase)) * 0.03; break;
        case 'run':
          P.legL = 0.95 * sn; P.legR = -0.95 * sn; P.armL = -1.05 * sn; P.armR = 1.05 * sn;
          P.armLz = P.armRz = 0.2; P.lean = 0.18; P.bob = Math.abs(Math.cos(this.phase)) * 0.06; break;
        case 'stairs':
          P.legL = -0.35 + 0.45 * sn; P.legR = -0.35 - 0.45 * sn; P.armL = -0.4 * sn; P.armR = 0.4 * sn; P.armLz = P.armRz = 0.15; P.lean = 0.08; break;
        case 'climb':
          P.legL = -0.7 + 0.4 * sn; P.legR = -0.7 - 0.4 * sn; P.armL = -2.6 + 0.35 * sn; P.armR = -2.6 - 0.35 * sn; P.lean = -0.05; break;
        case 'crawl':
          P.lean = 0.6; P.armL = -1.5 + 0.35 * sn; P.armR = -1.5 - 0.35 * sn; P.legL = -0.4 + 0.3 * sn; P.legR = -0.4 - 0.3 * sn; break;
        case 'sit':
          P.legL = P.legR = -1.5; P.armL = P.armR = -0.5; P.armLz = P.armRz = 0.15; P.lean = -0.05; P.headTilt = Math.sin(t * 1.3) * 0.04; break;
        case 'slide':
          P.legL = P.legR = -1.45; P.armL = P.armR = -2.75; P.armLz = P.armRz = 0.45; P.lean = -0.32; break;
        case 'swing':
          P.legL = P.legR = -1.35 + 0.3 * Math.sin(t * 2.6); P.armL = P.armR = -2.45; P.armLz = P.armRz = 0.28; P.lean = -0.08; break;
        case 'ride':
          P.legL = P.legR = -1.2; P.legLz = -0.45; P.legRz = 0.45; P.armL = P.armR = -0.9; P.armLz = P.armRz = 0.2; break;
        case 'rider':
          P.legL = P.legR = -1.3; P.armL = P.armR = -1.25; P.armLz = P.armRz = 0.05; P.lean = 0.05; break;
        case 'bounce':
          P.armL = P.armR = this.extraY > 0.05 ? -2.7 : -0.6; P.armLz = P.armRz = 0.5; P.legL = P.legR = this.extraY > 0.05 ? -0.25 : 0; break;
        case 'jump':
          P.armL = P.armR = -2.3; P.armLz = P.armRz = 0.4; P.legL = P.legR = -0.35; break;
        case 'cheer':
          P.armL = -2.8 + 0.3 * Math.sin(t * 10); P.armR = -2.8 - 0.3 * Math.sin(t * 10); P.armLz = P.armRz = 0.5;
          P.bob = Math.abs(Math.sin(t * 7)) * 0.06; break;
        case 'drive': // sitting with both hands on the steering wheel
          P.legL = P.legR = -1.45; P.armL = P.armR = -1.25; P.armLz = 0.05 - (this.steer || 0) * 0.25; P.armRz = 0.05 + (this.steer || 0) * 0.25; P.lean = -0.04; break;
        case 'pet': // crouched down, stroking a cat
          P.bob = -0.17; P.legL = P.legR = -1.15; P.lean = 0.5; P.armR = -1.05 + 0.3 * Math.sin(t * 5); P.armRz = -0.15; P.armL = -0.7; P.armLz = 0.1; P.headTilt = 0.15; break;
        case 'eat': // hand up to the mouth, taking little bites
          P.armR = -2.25 + 0.22 * Math.sin(t * 7); P.armRz = -0.5; P.armL = -0.3; P.armLz = 0.12; P.headTilt = 0.08 + 0.04 * Math.sin(t * 7); break;
        case 'point': { // the whiteboard's teacher: the right arm holds the pointing stick at the board (pointAt
          // { armR, armRz, tap } comes from js/whiteboard.js); nothing else moves: no breathing, no nodding
          const q = this.pointAt || { armR: -1.6, armRz: 0.6, tap: 0 };
          P.armR = q.armR + (q.tap || 0); P.armRz = q.armRz; P.armL = -0.12; P.armLz = 0.08; break;
        }
        case 'give': // holding a hand out (paying, or taking a treat)
          P.armR = -1.35; P.armRz = -0.05; P.armL = -0.2; P.armLz = 0.1; P.lean = 0.05; P.headTilt = 0.1; break;
        case 'reach': // reaching for something on the counter
          P.armR = -1.85 + 0.1 * Math.sin(t * 6); P.armRz = 0.05; P.armL = -0.3; P.armLz = 0.1; P.lean = 0.18; P.headTilt = 0.2; break;
        case 'wave':
          P.armR = -2.7; P.armRz = 0.3 + 0.35 * Math.sin(t * 9); P.armLz = 0.1; P.headTilt = 0.05; break;
        default: // idle: gentle breathing
          P.armLz = P.armRz = 0.1 + Math.sin(t * 2) * 0.02; P.headTilt = Math.sin(t * 1.1) * 0.04; break;
      }
      if (this.carrying && (s === 'idle' || s === 'walk' || s === 'run' || s === 'jump')) { // holding a big block out in front
        P.armL = P.armR = -1.35; P.armLz = P.armRz = -0.18; P.lean = Math.min(P.lean, 0.05);
      }
      const k = Math.min(1, dt * 12);
      POSE_KEYS.forEach(key => { this.pose[key] += (P[key] - this.pose[key]) * k; });

      if (this.faceEl) {
        // face: a photo for each mood
        let expr = 'normal';
        if (s === 'slide') expr = 'sliding';
        else if (['swing', 'bounce', 'cheer', 'run', 'ride', 'rider', 'jump', 'wave', 'eat'].includes(s)) expr = 'excited';
        if (this.exprOverride && t < this.exprUntil) expr = this.exprOverride;
        this.setFace(expr);
      }
      this._matrices(groundY);
    }

    _matrices(groundY) {
      const p = this.pose;
      const m = this.meshes;
      const sc = this.scale;
      const root = M.mul(M.translate(this.pos[0], this.pos[1] + this.extraY + p.bob, this.pos[2]), M.mul(M.rotY(this.heading), M.mul(M.rotX(this.pitch), M.mul(M.rotZ(this.roll), M.scale(sc, sc, sc)))));
      const hips = M.mul(root, M.mul(M.translate(0, HIP, 0), M.rotX(p.lean)));
      const head = M.mul(hips, M.mul(M.translate(0, 0.32, 0), M.rotX(p.headTilt)));
      JP.setModel(m.torso, hips);
      JP.setModel(m.head, head);
      const armL = M.mul(hips, M.mul(M.translate(-0.165, 0.26, 0), M.mul(M.rotZ(-p.armLz), M.rotX(p.armL))));
      JP.setModel(m.armL, armL);
      this.handL = M.point(armL, [0, -0.34, 0.03]);
      const armR = M.mul(hips, M.mul(M.translate(0.165, 0.26, 0), M.mul(M.rotZ(p.armRz), M.rotX(p.armR))));
      JP.setModel(m.armR, armR);
      this.handR = M.point(armR, [0, -0.34, 0.03]);
      if (this.held) JP.setModel(this.held, M.mul(armR, M.translate(0, -0.37, 0.06)));
      JP.setModel(m.legL, M.mul(root, M.mul(M.translate(-0.075, HIP, 0), M.mul(M.rotZ(p.legLz), M.rotX(p.legL)))));
      JP.setModel(m.legR, M.mul(root, M.mul(M.translate(0.075, HIP, 0), M.mul(M.rotZ(p.legRz), M.rotX(p.legR)))));
      this.headCenter = M.point(head, [0, HEAD_R, 0.01]);
      // soft shadow on the ground, smaller when up in the air
      const gy = groundY === undefined ? 0 : groundY;
      const lift = Math.max(0, this.pos[1] + this.extraY - gy);
      const s2 = Math.max(0.35, 1 - lift * 0.5) * sc;
      JP.setModel(m.shadow, M.mul(M.translate(this.pos[0], gy + 0.025, this.pos[2]), M.scale(s2, 1, s2)));
      m.shadow.alpha = 0.3 * Math.min(1, s2 / sc) * (this.shadowFade ?? 1);
    }

    /** Place the face photo over the head on screen; fade it when facing away or something is in front. */
    placeFace(cam, blocked) {
      const el = this.faceEl;
      if (!el) return;
      const pr = cam.project(this.headCenter);
      if (!pr.inFront) { el.style.opacity = 0; return; }
      const focal = cam.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
      const size = (2 * HEAD_R * this.scale * this.cfg.faceSize * focal) / pr.depth;
      const fwd = [Math.sin(this.heading), 0, Math.cos(this.heading)];
      const toCam = V.norm([cam.eye[0] - this.headCenter[0], 0, cam.eye[2] - this.headCenter[2]]);
      const facing = V.dot(fwd, toCam);
      this.faceSeen = (this.faceSeen ?? 1) + ((blocked ? 0 : 1) - (this.faceSeen ?? 1)) * 0.3;
      const op = Math.max(0, Math.min(1, (facing + 0.15) / 0.45)) * this.faceSeen;
      const turn = Math.max(-1, Math.min(1, V.cross(toCam, fwd)[1])); // squish a little when turned sideways
      el.style.width = el.style.height = size + 'px';
      el.style.opacity = op.toFixed(3);
      el.style.transform = `translate(${(pr.x - size / 2).toFixed(1)}px, ${(pr.y - size / 2).toFixed(1)}px) rotate(${(-this.pose.headTilt * 40).toFixed(1)}deg) scaleX(${(1 - Math.abs(turn) * 0.25).toFixed(3)})`;
      const fl = this.faceLight.toFixed(2);
      if (el._fl !== fl) { el._fl = fl; el.style.filter = this.faceLight < 0.99 ? `brightness(${fl}) saturate(${(0.6 + this.faceLight * 0.4).toFixed(2)})` : ''; }
    }
  }

  /** Meenu: a Kid with her photo as the face. */
  JP.Kid = Kid;
  JP.Meenu = function (renderer, cfg, faceEl) { return new Kid(renderer, Object.assign({ hairStyle: 'buns', outfit: 'pants', shirtStar: true }, cfg), faceEl); };
  JP.MEENU_HIP = HIP;
  JP.HEAD_R = HEAD_R;
  JP.wrapAngle = wrapAngle;
})(window.JP);
