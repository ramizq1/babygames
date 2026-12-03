/* ==========================================================================
   Jungle Park: THE PARK LAYOUT. Move, add or remove things here.
   Every object is { type, x, z, rot, ...options }.
     x   = meters east (+) / west (-)
     z   = meters south (+, toward the camera) / north (-, toward the mosque)
     rot = turn in degrees (0 = its front faces south, toward the camera)
   The builders for each type are in js/models.js.
   Things drawn on the ground (floor colors, paths, track) are painted onto
   the ground picture, so they can be any shape.
   ========================================================================== */
window.JP = window.JP || {};

JP.LAYOUT = {
  // inside the fence
  park: { minX: -30, maxX: 30, minZ: -26, maxZ: 14 },
  // where Meenu can walk at all (a little outside the fence too)
  walkBounds: { minX: -44, maxX: 44, minZ: -32, maxZ: 28 },
  // Meenu starts outside the entrance, looking into the park (180 = facing north)
  start: { x: 0, z: 20.5, heading: 180 },
  // other children walk in and out through the gate along these points [x, z]
  gate: { street: [0, 26], outside: [0, 17.5], inside: [0, 10] },
  // where other children like to wander (the rubber playground floor)
  playArea: { minX: -18, maxX: 16, minZ: -16, maxZ: 6 },
  // where the beach balls start [x, z] (config ball.count says how many; the first one is ballStart)
  ballStart: [2, 5],
  ballStarts: [[2, 5], [-3.5, 6.8], [9.5, 3.2], [-9.5, -1.2], [12, -8.5]],
  // where the big letter & number blocks start [x, z]
  blocksAt: [6.5, 7],

  objects: [
    /* ---------------- ground paint (drawn in this order) ---------------- */
    { type: 'track', x: 0, z: -6, halfW: 26, halfD: 18, corner: 7, width: 2.6, color: '#c8603f', lines: '#fff4ea' },
    { type: 'path', points: [[0, 28], [0, 13], [-1, 8], [0, 4]], width: 2.6 },
    { type: 'path', points: [[0, 6], [8, 6.5], [16, 3.5], [18.5, -1]], width: 2.2 },
    { type: 'path', points: [[0, 6], [-10, 5], [-17, 6.5]], width: 2.0 },
    { type: 'floorBlob', x: -1, z: -5, rx: 20, rz: 13.5, color: '#e9d4a6', wobble: 0.07, seed: 2 },
    { type: 'floorBand', points: [[-18, -1], [-10, 1.5], [-2, -0.5], [7, 2], [17, -2]], width: 2.4, color: '#93b9a6' },
    { type: 'floorBand', points: [[-17, -13], [-8, -16], [2, -14], [10, -16.5], [17, -13]], width: 2.0, color: '#8aa3b8' },
    { type: 'floorBand', points: [[-14, -5], [-6, -8], [2, -6.5], [9, -9], [16, -7]], width: 1.3, color: '#f0cf6a' },
    { type: 'floorBand', points: [[-16, -9], [-11, -6.5], [-9, -3]], width: 1.0, color: '#b79b8f' },
    { type: 'floorBlob', x: 3.4, z: -3.2, rx: 4.6, rz: 3.0, color: '#9fb6a9', wobble: 0.12, seed: 7 },
    { type: 'floorBlob', x: -9, z: -8.4, rx: 3.2, rz: 1.6, color: '#c58f86', wobble: 0.05, seed: 4 },
    { type: 'floorArt', art: 'lizard', x: 10, z: 1.5, size: 3.2, rot: 15, color: '#8c727c' },
    { type: 'floorArt', art: 'lizard', x: -13, z: -14.5, size: 2.4, rot: -35, color: '#5f8f7a' },
    { type: 'floorArt', art: 'waves', x: -5, z: -0.5, size: 5, color: '#78a892' },
    { type: 'floorArt', art: 'waves', x: 13, z: -12, size: 4, color: '#78a892' },

    /* ---------------- entrance and fence ---------------- */
    { type: 'arch', x: 0, z: 14.4, rot: 0 },
    { type: 'fence', minX: -30, maxX: 30, minZ: -26, maxZ: 14, gaps: [{ side: 'south', from: -3.2, to: 3.2 }], height: 1.35, pillarEvery: 4 },

    /* ---------------- shade sails (each corner gets a white column; corners are [x, height, z]) ---------------- */
    { type: 'sail', color: '#f1c232', corners: [[-16, 6.75, -15], [-3, 5, -17], [-2, 7, -5], [-15, 5, -3]] },
    { type: 'sail', color: '#efe3c4', corners: [[-4, 7.25, -16], [9, 5.25, -18], [10, 7.5, -6], [-3, 5.38, -4]], logo: true },
    { type: 'sail', color: '#d93a3a', corners: [[7, 6.88, -14], [17, 5.5, -12.5], [16, 7.25, -2], [6, 5.25, -3.5]] },
    { type: 'sail', color: '#5a2330', corners: [[-6, 5.75, -6.5], [5, 7.62, -7.5], [4.5, 5.62, 3], [-7, 7.25, 2.5]] },

    /* ---------------- play equipment ---------------- */
    { type: 'greenPlayset', x: -11, z: -12, rot: 0 },
    { type: 'nestSwing', x: -2.2, z: -10.5, rot: 0 },
    { type: 'grayTower', x: 9.5, z: -15, rot: 0 },
    { type: 'gameSpot', x: 12.5, z: 0.5, rot: 0, r: 1.0 },       // the flag game or the globe game (parent panel; where the red rope slide was)
    { type: 'springRider', x: -5.2, z: -4.2, rot: 10, color: '#8fcf5a' },
    { type: 'springRider', x: 3.5, z: -15.5, rot: -15, color: '#ff9f1c' },
    { type: 'trampoline', x: 2.3, z: -2.4, rx: 0.8, rz: 0.58, rot: 10 },
    { type: 'trampoline', x: 4.4, z: -2.0, rx: 0.68, rz: 0.5, rot: -8 },
    { type: 'mound', x: 1.0, z: -4.6, r: 0.75, h: 0.4 },
    { type: 'mound', x: 3.0, z: -5.4, r: 0.85, h: 0.45 },
    { type: 'mound', x: 5.6, z: -4.4, r: 0.7, h: 0.38 },
    { type: 'alligator', x: -5.5, z: 1.0, rot: 90 },
    { type: 'merryGoRound', x: -12.5, z: 2.2, rot: 0, r: 1.15 },
    { type: 'toyCar', x: -7.5, z: 7, rot: 90 },                  // the little car (it drives off from here)
    { type: 'blockMat', x: 6.5, z: 7, w: 4.2, d: 2.8 },           // play mat for the big letter blocks
    { type: 'poolSpot', x: 20.5, z: -4, rot: 0, r: 1.7 },        // the giant slide or the splash pool (parent panel; js/models.js bigSlide / pool)
    { type: 'shop', x: -19.8, z: -15.8, rot: 0 },                // the snack shop, west side next to the green slide (faces south)

    /* ---------------- the race: start line on the track + dirt shortcuts across the corners ---------------- */
    { type: 'raceStart', x: 6 },
    { type: 'shortcut', points: [[14, 12], [20, 6.5], [26, 0]] },
    { type: 'shortcut', points: [[-15, -24], [-21, -19.5], [-26, -14]] },
    { type: 'shortcut', points: [[15, -24], [22, -20.5], [26, -15]] },
    { type: 'activityPanels', x: -14.5, z: -3.0, rot: 20 },
    { type: 'bins', x: 16.5, z: 5.5, rot: -10 },

    /* ---------------- seating ---------------- */
    { type: 'pergola', x: 19.5, z: -15.5, rot: -35 },
    { type: 'whiteboard', x: -17, z: 7.9, rot: 0 },             // the whiteboard game (where a bench was, near the merry-go-round)
    { type: 'bench', x: 14, z: 8.4, rot: -10 },
    { type: 'bench', x: -22, z: -8, rot: 90 },

    /* ---------------- lights and plants ---------------- */
    { type: 'lightPole', x: -18, z: 3 }, { type: 'lightPole', x: 18.5, z: 1 }, { type: 'lightPole', x: -18, z: -19 },
    { type: 'lightPole', x: 13, z: -21 }, { type: 'lightPole', x: 5, z: 9 }, { type: 'lightPole', x: -9, z: 9.5 },
    // light poles among the rides (they light the playground at night)
    { type: 'lightPole', x: -3, z: 3.8 }, { type: 'lightPole', x: -16, z: -9.5 }, { type: 'lightPole', x: 16, z: -7 },
    { type: 'palm', x: -26, z: 10, h: 6.5 }, { type: 'palm', x: 26, z: 9.5, h: 7 }, { type: 'palm', x: -25, z: -21, h: 7.5 },
    { type: 'palm', x: 25.5, z: -22, h: 6 },
    // (no palms at the gate, x ±6 z 17.5: the camera sat inside them while she ran along the front of the track)
    { type: 'palm', x: 34, z: -30, h: 8 }, { type: 'palm', x: 22, z: -31, h: 7 }, { type: 'palm', x: -34, z: -12, h: 7 },
    // these two stand by the fence, off the track, so the camera doesn't fly through their leaves on the sides of the track
    { type: 'tree', x: -29.2, z: 2, r: 2.0 }, { type: 'tree', x: 29.2, z: 6, r: 1.9 }, { type: 'tree', x: -13, z: 19, r: 1.8 },
    { type: 'tree', x: 13, z: 19, r: 1.8 }, { type: 'tree', x: 8, z: -31, r: 2.6 }, { type: 'tree', x: -14, z: -31, r: 2.4 },

    /* ---------------- outside the park ---------------- */
    { type: 'mosque', x: 25, z: -44, rot: 0 },
    { type: 'villa', x: -40, z: -6, w: 10, d: 12, h: 7, rot: 90 },
    { type: 'villa', x: -40, z: 14, w: 11, d: 12, h: 6.5, rot: 90 },
    { type: 'villa', x: -14, z: -42, w: 14, d: 10, h: 7.5, rot: 0 },
    { type: 'villa', x: 3, z: -40, w: 10, d: 9, h: 6, rot: 0 },
    { type: 'villa', x: 42, z: 2, w: 10, d: 14, h: 7, rot: -90 },
    { type: 'villa', x: 42, z: 20, w: 9, d: 10, h: 6, rot: -90 },
  ],
};
