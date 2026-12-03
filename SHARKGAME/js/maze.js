/*
 * Meenu's Shark Maze — random maze builder.
 *
 * The grid is crossed from the bottom row (the START lane) to the top row (the FINISH lane).
 * A small shark tank (an open room with one gated door) sits near the middle of the maze.
 * Every maze is checked to have at least two completely separate routes (no shared corridor)
 * from START to FINISH, so there is always more than one way out.
 *
 * Works in the browser (window.MazeGen) and in Node (module.exports) for testing.
 */
(function (root) {
  'use strict';

  var UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  var BIT = [1, 2, 4, 8];
  var DX = [0, 1, 0, -1];
  var DY = [-1, 0, 1, 0];
  var OPP = [2, 3, 0, 1];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function shuffle(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // ------------------------------------------------------------------ Maze object

  function Maze(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.walls = new Uint8Array(cols * rows);
    for (var i = 0; i < this.walls.length; i++) this.walls[i] = 15; // every cell starts boxed in
    this.tankMask = new Uint8Array(cols * rows);
    this.tank = null;      // { x, y, w, h, door: { c, r, d, oc, or } }
    this.start = null;     // { c, r }  where Meenu starts (middle of the START lane)
    this.entrances = [];   // columns where the START lane opens into the maze
    this.exits = [];       // columns where the maze opens into the FINISH lane
    this.mazeTop = 1;
    this.mazeBottom = rows - 2;
  }

  Maze.prototype.idx = function (c, r) { return r * this.cols + c; };
  Maze.prototype.inBounds = function (c, r) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; };
  Maze.prototype.hasWall = function (c, r, d) { return (this.walls[r * this.cols + c] & BIT[d]) !== 0; };
  Maze.prototype.isTank = function (c, r) { return this.inBounds(c, r) && this.tankMask[r * this.cols + c] === 1; };

  Maze.prototype.openWall = function (c, r, d) {
    var nc = c + DX[d], nr = r + DY[d];
    if (!this.inBounds(c, r) || !this.inBounds(nc, nr)) return false;
    this.walls[this.idx(c, r)] &= ~BIT[d];
    this.walls[this.idx(nc, nr)] &= ~BIT[OPP[d]];
    return true;
  };

  Maze.prototype.openSides = function (c, r) {
    var n = 0;
    for (var d = 0; d < 4; d++) if (!this.hasWall(c, r, d)) n++;
    return n;
  };

  /** Can a swimmer go from (c, r) one cell in direction d? (The shark-tank door counts as a wall.) */
  Maze.prototype.canMove = function (c, r, d) {
    return this.inBounds(c + DX[d], r + DY[d]) && !this.hasWall(c, r, d);
  };

  /** Breadth-first distance (in cells) from (c, r) to every cell. Tank cells and, optionally, the FINISH row are skipped. */
  Maze.prototype.distancesFrom = function (c, r, skipFinishRow) {
    var n = this.cols * this.rows;
    var dist = new Int16Array(n);
    for (var i = 0; i < n; i++) dist[i] = -1;
    if (!this.inBounds(c, r)) return dist;
    var queue = new Int32Array(n), head = 0, tail = 0;
    var s = this.idx(c, r);
    dist[s] = 0;
    queue[tail++] = s;
    while (head < tail) {
      var u = queue[head++];
      var uc = u % this.cols, ur = (u - uc) / this.cols;
      for (var d = 0; d < 4; d++) {
        if (this.hasWall(uc, ur, d)) continue;
        var vc = uc + DX[d], vr = ur + DY[d];
        if (!this.inBounds(vc, vr)) continue;
        var v = this.idx(vc, vr);
        if (dist[v] !== -1 || this.tankMask[v]) continue;
        if (skipFinishRow && vr === 0) continue;
        dist[v] = dist[u] + 1;
        queue[tail++] = v;
      }
    }
    return dist;
  };

  // ------------------------------------------------------------------ route checking

  /**
   * How many routes from the START lane to the FINISH lane share no corridor at all?
   * (Max-flow with unit capacities; stops counting at `limit`.)
   */
  function countRoutes(m, limit) {
    limit = limit || 2;
    var cols = m.cols, rows = m.rows, n = cols * rows;
    var flow = new Int8Array(n * 4);
    var prevCell = new Int32Array(n), prevDir = new Int8Array(n), seen = new Uint8Array(n);
    var queue = new Int32Array(n);
    var found = 0;

    while (found < limit) {
      for (var i = 0; i < n; i++) seen[i] = 0;
      var head = 0, tail = 0;
      for (var c = 0; c < cols; c++) {
        var s = m.idx(c, rows - 1);
        seen[s] = 1; prevCell[s] = -1; queue[tail++] = s;
      }
      var sink = -1;
      while (head < tail && sink < 0) {
        var u = queue[head++];
        var uc = u % cols, ur = (u - uc) / cols;
        for (var d = 0; d < 4; d++) {
          if (m.hasWall(uc, ur, d)) continue;
          var vc = uc + DX[d], vr = ur + DY[d];
          if (!m.inBounds(vc, vr)) continue;
          var v = m.idx(vc, vr);
          if (seen[v] || m.tankMask[v]) continue;
          if (1 - flow[u * 4 + d] <= 0) continue; // corridor already used in this direction
          seen[v] = 1; prevCell[v] = u; prevDir[v] = d;
          if (vr === 0) { sink = v; break; }
          queue[tail++] = v;
        }
      }
      if (sink < 0) break;
      for (var w = sink; prevCell[w] >= 0; w = prevCell[w]) {
        var pu = prevCell[w], pd = prevDir[w];
        flow[pu * 4 + pd] += 1;
        flow[w * 4 + OPP[pd]] -= 1;
      }
      found++;
    }
    return found;
  }

  // ------------------------------------------------------------------ building

  /** Pick `k` columns spread across the width (one per equal slice). */
  function pickSpread(rng, cols, k, ok) {
    var out = [];
    for (var i = 0; i < k; i++) {
      var a = Math.floor(i * cols / k), b = Math.floor((i + 1) * cols / k) - 1;
      var options = [];
      for (var c = a; c <= b; c++) {
        if (!ok(c)) continue;
        if (out.length && Math.abs(out[out.length - 1] - c) < 2) continue; // keep openings apart
        options.push(c);
      }
      if (options.length) out.push(pick(rng, options));
    }
    return out;
  }

  function knockRandomWall(m, rng, isMaze) {
    var options = [];
    for (var r = m.mazeTop; r <= m.mazeBottom; r++) {
      for (var c = 0; c < m.cols; c++) {
        if (!isMaze(c, r)) continue;
        if (isMaze(c + 1, r) && m.hasWall(c, r, RIGHT)) options.push([c, r, RIGHT]);
        if (isMaze(c, r + 1) && m.hasWall(c, r, DOWN)) options.push([c, r, DOWN]);
      }
    }
    if (!options.length) return false;
    var o = pick(rng, options);
    m.openWall(o[0], o[1], o[2]);
    return true;
  }

  function build(cols, rows, rng, o) {
    var m = new Maze(cols, rows);
    var top = m.mazeTop, bottom = m.mazeBottom, mazeRows = bottom - top + 1;

    // 1) The shark tank: a small open room near the middle, with a ring of maze around it.
    var tw = o.tankW || (cols >= 10 ? 4 : 3);
    var th = o.tankH || 2;
    var tx = clamp(Math.floor((cols - tw) / 2) + randInt(rng, -1, 1), 1, cols - tw - 1);
    var ty = clamp(top + Math.floor((mazeRows - th) / 2) + randInt(rng, -1, 1), top + 1, bottom - th);
    var r, c;
    for (r = ty; r < ty + th; r++) {
      for (c = tx; c < tx + tw; c++) m.tankMask[m.idx(c, r)] = 1;
    }
    for (r = ty; r < ty + th; r++) {
      for (c = tx; c < tx + tw; c++) {
        if (c + 1 < tx + tw) m.openWall(c, r, RIGHT);
        if (r + 1 < ty + th) m.openWall(c, r, DOWN);
      }
    }
    m.tank = { x: tx, y: ty, w: tw, h: th, door: null };

    function isMaze(cc, rr) {
      return rr >= top && rr <= bottom && cc >= 0 && cc < cols && !m.tankMask[rr * cols + cc];
    }

    // 2) Carve a maze through every other cell ("growing tree": a mix of long and short corridors).
    var corridor = o.corridor == null ? 0.6 : o.corridor;
    var visited = new Uint8Array(cols * rows);
    var sc = randInt(rng, 0, cols - 1);
    var active = [[sc, bottom]];
    visited[m.idx(sc, bottom)] = 1;
    var dirs = [0, 1, 2, 3];
    while (active.length) {
      var ai = rng() < corridor ? active.length - 1 : Math.floor(rng() * active.length);
      var cell = active[ai];
      shuffle(rng, dirs);
      var carved = false;
      for (var k = 0; k < 4; k++) {
        var d = dirs[k], nc = cell[0] + DX[d], nr = cell[1] + DY[d];
        if (isMaze(nc, nr) && !visited[m.idx(nc, nr)]) {
          m.openWall(cell[0], cell[1], d);
          visited[m.idx(nc, nr)] = 1;
          active.push([nc, nr]);
          carved = true;
          break;
        }
      }
      if (!carved) active.splice(ai, 1);
    }

    // 3) START lane (bottom row) and FINISH lane (top row) are open corridors.
    for (c = 0; c < cols - 1; c++) {
      m.openWall(c, rows - 1, RIGHT);
      m.openWall(c, 0, RIGHT);
    }

    // 4) Several ways in from the START lane, several ways out into the FINISH lane.
    m.entrances = pickSpread(rng, cols, o.entrances || 2, function (cc) { return isMaze(cc, bottom); });
    m.entrances.forEach(function (cc) { m.openWall(cc, rows - 1, UP); });
    m.exits = pickSpread(rng, cols, o.exits || 2, function (cc) { return isMaze(cc, top); });
    m.exits.forEach(function (cc) { m.openWall(cc, top, UP); });

    // 5) Braid: knock through some dead ends so the maze has loops (and fewer traps).
    var braid = o.braid == null ? 0.4 : o.braid;
    var cells = [];
    for (r = top; r <= bottom; r++) {
      for (c = 0; c < cols; c++) if (isMaze(c, r)) cells.push([c, r]);
    }
    shuffle(rng, cells);
    cells.forEach(function (p) {
      var pc = p[0], pr = p[1];
      if (m.openSides(pc, pr) !== 1 || rng() >= braid) return;
      var best = [], other = [];
      for (var dd = 0; dd < 4; dd++) {
        if (!m.hasWall(pc, pr, dd)) continue;
        var qc = pc + DX[dd], qr = pr + DY[dd];
        if (!isMaze(qc, qr)) continue;
        (m.openSides(qc, qr) === 1 ? best : other).push(dd);
      }
      var pool = best.length ? best : other;
      if (pool.length) m.openWall(pc, pr, pick(rng, pool));
    });

    // 6) Four tank doors, one on each side: each shark leaves through its own door.
    //    Meenu can never get in (doors stay walls for her).
    var doors = [UP, RIGHT, DOWN, LEFT].map(function (side) {
      var door;
      if (side === UP || side === DOWN) {
        var mid = tx + Math.floor((tw - 1) / 2) + (tw % 2 === 0 ? randInt(rng, 0, 1) : 0);
        door = { c: mid, r: side === UP ? ty : ty + th - 1, d: side };
      } else {
        door = { c: side === LEFT ? tx : tx + tw - 1, r: randInt(rng, ty, ty + th - 1), d: side };
      }
      door.oc = door.c + DX[door.d];
      door.or = door.r + DY[door.d];
      return door;
    });
    m.tank.doors = doors;
    m.tank.door = doors[0];

    // 7) Meenu starts in the middle of the START lane.
    m.start = { c: Math.floor(cols / 2), r: rows - 1 };

    // 8) Make sure there are at least two separate routes to the FINISH.
    var guard = 0;
    while (countRoutes(m, 2) < 2) {
      if (++guard > 300 || !knockRandomWall(m, rng, isMaze)) return null;
    }
    m.routes = countRoutes(m, 4);
    return m;
  }

  /**
   * generate({ cols, rows, braid, corridor, exits, entrances, seed | rng })
   *   cols, rows : grid size including the START (bottom) and FINISH (top) lanes; min 7 x 9
   *   braid      : 0..1 chance of opening each dead end (more = easier, more loops)
   *   corridor   : 0..1 preference for long winding corridors
   *   exits      : openings from the maze into the FINISH lane
   *   entrances  : openings from the START lane into the maze
   */
  function generate(opts) {
    opts = opts || {};
    var cols = Math.max(7, Math.floor(opts.cols || 9));
    var rows = Math.max(9, Math.floor(opts.rows || 13));
    var rng = opts.rng || (opts.seed != null ? mulberry32(opts.seed) : Math.random);
    for (var attempt = 0; attempt < 25; attempt++) {
      var m = build(cols, rows, rng, opts);
      if (m) return m;
    }
    throw new Error('Could not build a maze');
  }

  var api = {
    generate: generate,
    countRoutes: countRoutes,
    mulberry32: mulberry32,
    UP: UP, RIGHT: RIGHT, DOWN: DOWN, LEFT: LEFT,
    DX: DX, DY: DY, OPP: OPP
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MazeGen = api;
})(typeof window !== 'undefined' ? window : this);
