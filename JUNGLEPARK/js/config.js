/* ==========================================================================
   Jungle Park: SETTINGS. Everything you might want to tweak lives here.
   Distances are in meters, speeds in meters per second, times in seconds,
   angles in degrees. Where things stand in the park is in js/layout.js.
   (A grown-up can also change some of these in the parent panel: type "parent".)
   ========================================================================== */
window.JP = window.JP || {};

JP.CONFIG = {
  /* ---------------- Meenu ---------------- */
  meenu: {
    walkSpeed: 4.1,          // normal moving around (the parent panel can scale it 50%-200%)
    runSpeed: 8.0,           // on the running track
    runPoseAbove: 3.5,       // faster than this, her legs and arms do a run instead of a walk
    deckSpeed: 1.8,          // walking up on the green slide's deck and bridge (calmer up high)
    turnSpeed: 10,           // how quickly she turns to face where she walks
    jumpHeight: 0.6,         // Space jumps (when she isn't right next to something to play on)
    jumpTime: 0.55,
    climbSpeed: 0.75,        // up nets, stairs and ropes
    slideTopSpeed: 4.2,      // fastest speed going down a slide
    slideAccel: 6,           // how quickly she speeds up on a slide
    radius: 0.24,            // how much space she takes (for bumping into things)
    faceCameraAfter: 1.4,    // when standing still, she turns to look at you after this long
    shirtColor: '#2e9e5b',   // green shirt
    jeansColor: '#3d6fb5',   // blue jeans
    shoeColor: '#f5f5f5',
    shoeTrim: '#ff70a6',
    skinColor: '#d9a17e',
    hairColor: '#2a1c15',
    hairTieColor: '#ff70a6',
    // her face (photos). Swap these files to change her face.
    faces: {
      normal: 'assets/faces/normal.jpg',
      excited: 'assets/faces/excited.jpg',
      sliding: 'assets/faces/sliding.jpg',
    },
    faceSize: 1.3,           // face photo size compared with her head
    facePosition: '50% 42%', // which part of the photo is centered (CSS object-position)
  },

  /* ---------------- Camera ---------------- */
  // Two views: 'park' (behind and a little above her, always facing north) and
  // 'pov' ("Meenu's view": close behind her shoulders, turning with her).
  // Switch with the eyes button at the top right or the V key.
  camera: {
    startView: 'park',       // 'park' or 'pov' (the parent panel can change this too)
    switchTime: 0.6,         // seconds to glide from one view to the other
    distance: 7,             // park view: how far behind her
    minDistance: 4,          // mouse-wheel zoom limits (park view)
    maxDistance: 18,
    pitch: 10,               // park view: how much it looks down (lower = camera nearer the ground)
    yaw: 0,                  // 0 = looking north (the mosque side); try 30 or -30
    fov: 55,
    follow: 4,               // how quickly the camera catches up
    turnFollow: 3,           // how quickly it swings back to north after Meenu's view
    lookAhead: 2,            // looks a little ahead of her
    targetHeight: 1.7,       // looks at this height above her feet (higher = more sky and treetops)
    spinSpeed: 100,          // Ctrl + arrows: degrees per second the camera spins around her
    pitchLimits: [-6, 70],   // Ctrl + up / down: the camera's look-down angle stays between these (degrees)
    // driving the toy car, V flies the camera up high, looking down like an old top-down car game
    // (north at the top). The shade sails are taken away meanwhile, and come back when she gets out.
    top: {
      height: 15,            // metres above the car
      speedZoom: 1.1,        // goes up this much more per m/s of speed...
      maxZoom: 7,            // ...up to this much more
      tilt: 0.12,            // a little behind (0 = straight down)
      lead: 0.45,            // looks a little ahead of the car when it's moving (seconds of driving)
      fov: 55,
    },
    pov: {
      distance: 1.8,         // how far behind her head (mouse wheel: 0.8 to 4)
      minDistance: 0.8,
      maxDistance: 4,
      eyeHeight: 1.45,       // camera height above her feet (her head is about 1 m up)
      lookAhead: 10,         // looks at a point this far in front of her...
      lookHeight: 0.95,      // ...at this height
      fov: 60,
      follow: 9,             // how tightly it stays behind her
      turnFollow: 5,         // how quickly it turns when she turns
      turnSpeed: 140,        // degrees per second she turns with the left/right arrows
      backSpeed: 0.5,        // the down arrow walks backwards at this part of her speed
      spinPitchLimits: [-30, 35],
      petSide: 2.0,          // while petting a cat the camera swings this far to the side...
      petHeight: 1.1,        // ...at this height, so you see her and the cat
    },
    // a little tip under the camera button: "V change view" (the C key works too). For a few seconds
    // at the start and when she gets into the car it grows: "Press V for the view from up high".
    tip: {
      show: true,
      key: 'V',
      text: '{key} change view',            // the small tip
      nudgeText: 'Press {key} for {label}', // the big one ({label} = the view the next press goes to)
      labels: { pov: "Meenu's view", park: 'the park view', top: 'the view from up high' },
      nudgeTime: 8,          // seconds it stays big
      nudgeAtStart: true,
      nudgeInCar: true,
    },
  },

  /* ---------------- Activities ---------------- */
  activities: {
    swingTime: 7,            // seconds on the nest swing
    swingAngle: 28,          // how high the swing goes
    benchTime: 5,            // seconds sitting on a bench
    rideTime: 5,             // seconds on the crocodile or a spring rider
    bounces: 5,              // bounces on a trampoline before the stars come
    bounceHeight: 0.75,
    lapStars: 5,             // stars for running a whole lap of the track
    activityStars: 3,        // stars for finishing a slide, swing...
    approachDistance: 1.4,   // a click this close to an activity starts it
    // Space starts the nearest thing to play on (its bubble glows) when she is this close to where you
    // get on it (nearDistance) OR this close to the thing itself (nearEdge, from its edge); further away Space jumps
    nearDistance: 2.6,
    nearEdge: 1.3,
  },

  /* ---------------- Other children ----------------
     They play on the rides, take turns and walk around Meenu.
     Baby sounds: put babysound1.wav / babysound2.wav in assets/sounds
     (until then a little made-up giggle plays). */
  kids: {
    count: 5,                // children in the park (the parent panel can change it, 0 = none)
    arriveEvery: [12, 35],   // seconds between new children arriving (when there are too few)
    stay: [100, 260],        // seconds a child plays before going home
    walkSpeed: [1.1, 1.8],   // meters per second
    scale: [0.84, 1.06],     // sizes compared with Meenu
    personalSpace: 1.4,      // they start stepping around people this close
    meetDistance: 1.6,       // (for later) when they "meet" Meenu
    sounds: ['assets/sounds/babysound1.wav', 'assets/sounds/babysound2.wav'],
    soundEvery: [7, 20],     // seconds between sounds from each child
    soundDistance: 14,       // children further away than this are not heard
    soundVolume: 0.5,
    looks: {
      skin: ['#f6d2b8', '#eebf9c', '#d9a17e', '#c68863', '#a36a45', '#7d4f32', '#5c3a24'],
      hair: ['#2a1c15', '#3b2a20', '#6b4423', '#a0662b', '#d9b26a', '#141414', '#8a3b1e'],
      hairStyles: ['short', 'ponytail', 'curly', 'bob', 'cap', 'buns'],
      outfits: ['pants', 'shorts', 'dress', 'overalls'],
      clothes: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c', '#f15bb5', '#00bbf9', '#00f5d4', '#ffffff', '#9b5de5', '#fee440'],
      pants: ['#3d6fb5', '#2b3a55', '#6c757d', '#a0522d', '#e9c46a', '#264653', '#f4a261', '#ffffff'],
      shoes: ['#ffffff', '#222222', '#ff595e', '#1982c4', '#ffca3a'],
    },
  },

  /* ---------------- Button presses on the rides ----------------
     Rides wait for her: ⬆ to climb, Space to slide, push the swing, bounce,
     snap the crocodile, spin the merry-go-round and the wheel; ◀ ▶ to rock
     the spring rider. A pop-up shows which key to press. ⬇ climbs back down.
     The parent panel can turn this off (then the rides play by themselves). */
  interact: {
    on: true,
    climbPerPress: 0.5,      // seconds of climbing for each ⬆ press
    climbMaxStore: 1.2,      // fast pressing saves up at most this much climbing
    swingPush: 9,            // degrees each push adds
    swingMax: 34,            // highest the swing goes
    swingDamping: 0.12,      // how quickly the swing slows down without pushes
    swingPeriod: 2.6,        // seconds for one swing back and forth
    swingGoal: 3,            // pushes before the stars come
    bounceTime: 0.75,        // seconds in the air for one bounce
    bounceCombo: 0.7,        // pressing again this soon after landing bounces higher
    riderPush: 0.3,          // how much each ◀ / ▶ rocks the spring rider
    riderDamping: 0.45,
    riderGoal: 6,
    crocSnaps: 4,            // (old crocodile ride: snaps before the stars come)
    hopTime: 0.5,            // seconds for one hop from crocodile bump to bump
    hopHeight: 0.45,         // how high she hops
    merryPush: 1.1,          // spin speed each push adds (radians per second)
    merryMax: 3.4,
    merryDamping: 0.22,
    merryGoal: 4,
    spinGoal: 3,
    splashGoal: 5,           // splashes in the pool before the stars come
    doneAfter: 4,            // she hops off this many seconds after the last press
    leaveIfNoPress: 14,      // ...or after this long if she never pressed at all
    maxPlayTime: 90,
    hintAfter: 7,            // say which key to press again after this long
    autoPressEvery: [0.3, 0.7], // how often the automatic presser presses (other children)
  },

  /* ---------------- Stars to collect ---------------- */
  stars: {
    count: 10,               // floating stars around the park
    respawnTime: 8,
    height: 0.9,
    collectDistance: 0.75,
  },

  /* ---------------- Look and light ---------------- */
  world: {
    // the sun, sky and light here are the starting look; the times of day below change them
    sunAzimuth: 145,         // where the sun is (0 = north, 90 = east, 180 = south)
    sunElevation: 52,
    sunColor: '#fff1d6',
    sunStrength: 0.85,
    skyLight: '#bcdcff',
    skyStrength: 0.55,
    groundLight: '#a08c68',
    groundStrength: 0.32,
    skyTop: '#3d8fe0',
    skyHorizon: '#cfe7fb',
    fogStart: 45,
    fogEnd: 170,
    shadowStrength: 0.22,    // painted shadows on the ground
    sailGlow: 0.75,          // how much sunlight shines through the shade sails (0 = none, 1 = all)
    groundTexturePixelsPerMeter: 32,
    pixelRatioMax: 1.5,      // lower this if the game feels slow
  },

  /* ---------------- Cats ----------------
     A couple of park cats (random coats each time). Press Z near one to pet it. */
  cats: {
    count: 2,
    walkSpeed: 0.55,
    runSpeed: 3.2,           // zoomies!
    petDistance: 2.4,        // Z pets a cat this close
    petTime: 3.6,            // seconds of petting
    petMeows: 3,             // meows while being petted
    meowEvery: [9, 22],      // seconds between meows otherwise
    hearDistance: 15,        // cats further away than this aren't heard
    coats: [
      { name: 'Ginger', body: '#e9973f', marks: '#b8641c', style: 'stripes' },
      { name: 'Shadow', body: '#2b2b2e', eyes: '#c6e05a' },
      { name: 'Snowy', body: '#f4f4f2', eyes: '#5aa9e0', paws: '#f2c4cc' },
      { name: 'Smokey', body: '#8a8d93', marks: '#5d6066', style: 'stripes' },
      { name: 'Patches', body: '#f3ead8', marks: '#e0883a', marks2: '#3a3a3a', style: 'calico' },
      { name: 'Socks', body: '#2b2b2e', marks: '#f4f4f2', style: 'tuxedo', eyes: '#f2c94c' },
    ],
  },

  /* ---------------- The toy car ----------------
     Space next to it: get in. Arrows drive (park view: the car goes where you
     press; Meenu's view: up = go, left/right = steer). Space: get out.
     Any letter key while driving: beep beep! */
  car: {
    maxSpeed: 7.5,           // meters per second (Meenu walks 4.1)
    maxBack: 2.6,
    accel: 5.5,
    coast: 1.2,              // how quickly it slows down with no keys
    turnRate: 2.7,           // radians per second at full steer
    npcSpeed: 4.2,           // the other children drive slower than this
    radius: 0.7,             // for bumping into things
    colorEvery: 2.5,         // seconds per colour change
    colors: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c', '#f15bb5'],
    npcDrive: [15, 35],      // seconds another child drives before getting out
  },

  /* ---------------- Big letter & number blocks ----------------
     SHIFT picks one up, arrows carry it, SPACE puts it down. */
  blocks: {
    count: 5,
    size: 0.45,              // meters (each side)
    colors: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#9b5de5'],
    faces: [['A', '1', 'B', '2', 'C', '3'], ['D', '4', 'E', '5', 'F', '6'], ['G', '7', 'H', '8', 'I', '9'], ['J', '1', 'K', '2', 'L', '3'], ['M', '4', 'N', '5', 'O', '6']],
    reach: 1.3,              // SHIFT picks up a block this close
    carryAhead: 0.5,         // held this far in front of her...
    carryHeight: 0.45,       // ...this high
    easyHeight: 2,           // stacking up to this many is easy...
    easyOverlap: 0.15,       // ...it only needs to touch this much
    minOverlap: 0.5,
    knockReach: 0.42,        // how close (beyond touching) a jump has to get to a tower to knock it over
    knockTime: 0.6,          // seconds a knocked block takes to tumble down         // higher than that: at least half on top, or it falls
  },

  /* ---------------- The globe game ----------------
     Space starts; a country to find shows at the top (and is spoken);
     Z / X spin the globe; LEFT SHIFT = "this one!". */
  globe: {
    spinSpeed: 1.6,          // radians per second while Z / X is held
    tapNudge: 0.6,           // a quick tap spins it a little
    spinFriction: 2.5,
    tolerance: 28,           // degrees: how close to facing you the country must be
    pinAfter: 12,            // seconds before a pin shows where it is
    pinAfterWrong: 2,        // ...or after this many wrong tries
    celebrateTime: 2.6,      // seconds of YAY before the next country
    litColor: '#ffd23f',
    countryColors: ['#ff8fab', '#ffd166', '#f4a261', '#e76f51', '#c77dff', '#90e0ef', '#f72585', '#b5e48c', '#ffb4a2', '#a0c4ff'],
    only: null,              // a list of country names to limit the globe to (null = all 58)
    level: 'all',            // 'big' = only ask about the big, famous ones below; 'all' = every country (parent panel)
    bigOnes: ['USA', 'Canada', 'Brazil', 'Russia', 'China', 'India', 'Australia', 'Saudi Arabia', 'UAE', 'Egypt', 'Pakistan', 'Mexico', 'Argentina', 'United Kingdom', 'France', 'Italy', 'Japan', 'South Africa', 'Turkey', 'Spain', 'Greenland'],
  },

  /* ---------------- What stands at the globe spot ----------------
     'flags' = the flag game, 'globe' = the globe game, 'off' = nothing (an empty spot).
     The parent panel ("Where the globe stands") changes it, straight away. */
  gameSpot: 'flags',

  /* ---------------- What stands at the splash pool's spot ----------------
     'bigSlide' = the giant slide (a 6 m gray tower and stairs, a pink slide that spirals round and
     wiggles down; hold UP to climb fast, SPACE at the top to slide), 'pool' = the splash pool.
     The parent panel ("Where the splash pool stands") changes it, straight away ('off' = nothing). */
  poolSpot: 'bigSlide',

  /* ---------------- Switching things off (parent panel: "Show ...") ----------------
     Every group here has a tick box in the parent panel, so the park can be made less busy.
     A thing switched off is gone straight away: not drawn, not bumped into, not played on,
     no lamp, no shadow (the ground is painted again without it). Anyone on it gets off.
     types = the layout types it covers (js/layout.js); balls and cats have none (they move about).
     The track, paths, floor colours, fence and gate always stay. The flag pole / globe and the
     giant slide / pool have their own choices ("Where the globe stands", "Where the splash pool stands"). */
  toggles: [
    { key: 'greenPlayset', label: 'the green climbing frame and slide', types: ['greenPlayset'] },
    { key: 'grayTower', label: 'the gray slide tower', types: ['grayTower'] },
    { key: 'nestSwing', label: 'the nest swing', types: ['nestSwing'] },
    { key: 'springRider', label: 'the spring riders', types: ['springRider'] },
    { key: 'bouncy', label: 'the bouncy circles and little hills', types: ['trampoline', 'mound'] },
    { key: 'alligator', label: 'the crocodile', types: ['alligator'] },
    { key: 'merryGoRound', label: 'the merry-go-round', types: ['merryGoRound'] },
    { key: 'activityPanels', label: 'the activity panels (spinning wheel)', types: ['activityPanels'] },
    { key: 'toyCar', label: 'the little car', types: ['toyCar'] },
    { key: 'blocks', label: 'the big letter blocks', types: ['blockMat'] },
    { key: 'shop', label: 'the snack shop', types: ['shop'] },
    { key: 'whiteboard', label: 'the whiteboard and the teacher', types: ['whiteboard'] },
    { key: 'balls', label: 'the beach balls' },
    { key: 'cats', label: 'the cats' },
    { key: 'pergola', label: 'the pergola (seats under a roof)', types: ['pergola'] },
    { key: 'bench', label: 'the benches', types: ['bench'] },
    { key: 'bins', label: 'the bins', types: ['bins'] },
    { key: 'sail', label: 'the shade sails (and their white poles)', types: ['sail'] },
    { key: 'lightPole', label: 'the light poles', types: ['lightPole'] },
    { key: 'palm', label: 'the palm trees', types: ['palm'] },
    { key: 'tree', label: 'the trees', types: ['tree'] },
    { key: 'floorArt', label: 'the pictures painted on the floor', types: ['floorArt'] },
    { key: 'outside', label: 'the houses and the mosque outside the park', types: ['villa', 'mosque'] },
  ],

  /* ---------------- The flag game ("FlagGuessr", js/flags.js) ----------------
     A big flag pole where the globe was. The voice says a country, three flags
     show along the bottom: ◀ ▶ and SPACE (or click one). The right one goes up
     the pole, a star, and the country's name is called out twice. The pictures
     are assets/FLAGS/<code>.jpg: after adding one, double-click
     tools/update_flags.bat (it packs them into js/flagpics.js) and give it a
     name below. */
  flags: {
    poleHeight: 5.0,         // metres
    flagHeight: 1.1,         // the cloth's height (its width follows the picture)
    maxWidth: 2.0,
    choices: 3,              // flags to choose from
    noRepeat: 6,             // a country isn't asked again within this many rounds
    askAgainAfter: 9,        // seconds without a pick: the voice asks again
    chooseDelay: 0.8,        // seconds after the flags show before SPACE can pick one (a quick double press of
                             // SPACE at the pole used to pick the middle flag straight away)
    // From the right pick until she can play again took 5.6 s; since v3.3 about 2.5 s:
    rightTime: 0.2,          // seconds the right card stays up before the flag swap starts
    lowerTime: 0.25,         // seconds to bring the old flag down
    raiseTime: 0.8,          // seconds to raise the new one
    callWhileRaising: true,  // the first call-out starts as the flag starts going up (false = at the top)
    firstCallAfter: 0,       // seconds before the first call-out
    calls: 2,                // how many times the name is called out
    callGap: 0.15,           // seconds between the call-outs
    openDuringLastCall: true, // she can play again as soon as the last call-out STARTS (the next question is
                             // said when the name has finished); false = only when it's over
    // SPACE pressed while the name is being called: the next flag question comes straight after (no second press)
    callVoice: { rate: 0.95, pitch: 1.1, volume: 1 }, // calling out the name: clear and at full volume
                             // (other talk follows the parent's volume; the browser's voice can't go above 1)
    musicWhileCalling: 0,    // the music goes quiet while the name is called (0 = silent)
    stars: 1,                // stars for the right flag...
    firstStars: 2,           // ...the first time each country is found today
    camLift: 1.1,            // park view: the camera goes up this much at the pole...
    camPitch: 3,             // ...and looks down only this much (degrees), so the top of the pole shows
    wave: { amp: 0.07, speed: 4.2, waves: 1.6 }, // the cloth waving in the wind
    title: 'Where is the flag of {name}?',
    askLines: ['Where is the flag of {name}?', 'Find the flag of {name}!', 'Which flag is {name}?'],
    wrongLines: ['That is the flag of {picked}. Where is {name}?', 'That one is {picked}. Find {name}!'],
    rightLines: [],          // said when she picks the right one (empty = nothing: the name is called out at the top)
    // the name for each picture in assets/FLAGS (a picture without a name here is left out).
    // Say "the" where it's needed ("the United States"); it's dropped when the name is called out.
    names: {
      ae: 'the United Arab Emirates', ar: 'Argentina', bd: 'Bangladesh', br: 'Brazil', ca: 'Canada', ch: 'Switzerland',
      cn: 'China', de: 'Germany', do: 'the Dominican Republic', dz: 'Algeria', eg: 'Egypt', es: 'Spain', fr: 'France',
      ge: 'Georgia', gh: 'Ghana', gr: 'Greece', in: 'India', ir: 'Iran', it: 'Italy', jp: 'Japan', ke: 'Kenya',
      lk: 'Sri Lanka', mx: 'Mexico', my: 'Malaysia', no: 'Norway', np: 'Nepal', om: 'Oman', pe: 'Peru',
      ph: 'the Philippines', pk: 'Pakistan', sa: 'Saudi Arabia', th: 'Thailand', tr: 'Turkey', ua: 'Ukraine',
      us: 'the United States', uy: 'Uruguay', za: 'South Africa', zw: 'Zimbabwe',
      hm: 'Australia',       // hm.jpg (Heard Island) is the Australian flag
      // (bv.jpg, Bouvet Island, is the same picture as Norway: left out)
      // ready for pictures you might add later:
      au: 'Australia', gb: 'the United Kingdom', ie: 'Ireland', nl: 'the Netherlands', be: 'Belgium', pt: 'Portugal',
      se: 'Sweden', fi: 'Finland', dk: 'Denmark', is: 'Iceland', pl: 'Poland', at: 'Austria', hu: 'Hungary',
      ru: 'Russia', kr: 'South Korea', id: 'Indonesia', vn: 'Vietnam', sg: 'Singapore', nz: 'New Zealand',
      ng: 'Nigeria', et: 'Ethiopia', ma: 'Morocco', tn: 'Tunisia', ly: 'Libya', sd: 'Sudan', iq: 'Iraq', sy: 'Syria',
      jo: 'Jordan', lb: 'Lebanon', kw: 'Kuwait', qa: 'Qatar', bh: 'Bahrain', ye: 'Yemen', af: 'Afghanistan',
      kz: 'Kazakhstan', mn: 'Mongolia', mv: 'the Maldives', bt: 'Bhutan', cu: 'Cuba', co: 'Colombia', cl: 'Chile',
      ve: 'Venezuela', jm: 'Jamaica', tz: 'Tanzania', ug: 'Uganda', so: 'Somalia', cm: 'Cameroon', sn: 'Senegal',
      mg: 'Madagascar', ps: 'Palestine', bo: 'Bolivia', ec: 'Ecuador', py: 'Paraguay', cr: 'Costa Rica', pa: 'Panama',
    },
  },

  /* ---------------- The whiteboard game (js/whiteboard.js) ----------------
     A big whiteboard near the merry-go-round, with a teacher pointing at it with a stick.
     The voice asks for something ("Where is the bus?"), three pictures show along the bottom,
     she picks one (◀ ▶ then SPACE, or a click). The right one goes up on the board, big, with
     its name, and the name is called out loud; then the next question, until she walks away.
     Each question picks a random topic (never the same one twice in a row); the three pictures
     to choose from always come from that one topic. The parent panel can keep it to one topic,
     or make it take turns (perTopic pictures from a topic, then the next).
     The pictures are assets/Objects/<topic>/<name>.jpg; tools/update_objects.bat packs them
     into js/objectpics.js. A new topic folder needs a line in `topics` below. */
  board: {
    choices: 3,              // pictures to choose from (all from the same topic)
    topicOrder: 'random',    // 'random' = a random topic for every question | 'turns' = perTopic from one, then the next
                             // (the parent panel's "Whiteboard game topic" can also keep it to one topic)
    perTopic: 6,             // 'turns': right answers in a row from one topic, then the next topic
    chooseDelay: 0.8,        // seconds after the pictures show before SPACE can pick one
    askAgainAfter: 9,        // seconds without a pick: the voice asks again
    rightTime: 0.5,          // seconds the right card stays up before the name is called
    nextAfter: 1.4,          // seconds after the name before the next question
    callVoice: { rate: 0.8, pitch: 1.1, volume: 1 }, // the name: slow, clear and at full volume
    stars: 1,                // stars for a right answer...
    firstStars: 2,           // ...the first time each picture is found today
    stickLength: 0.95,       // metres: the teacher's pointing stick (its tip rests on the board)
    wrongLines: ['That is {picked}. Where is {name}?', 'That one is {picked}. Find {name}!'],
    newTopicLines: ['Now: {topic}!'], // 'turns' only (random: the topic is written on the board, not said)
    // the topics, in the order they take turns (the parent panel can also keep to one)
    order: ['vehicles', 'vegetables', 'home', 'jobs', 'weather', 'nature', 'places', 'planets'],
    // title: on the board. ask: the question ({name} = "the bus"). the: false = no "the" before the names.
    // titleCase: Every Word Big (names of places). noThe: names that never get "the".
    topics: {
      vehicles: { title: 'Vehicles', ask: ['Where is {name}?', 'Find {name}!', 'Which one is {name}?'] },
      vegetables: { title: 'Vegetables', ask: ['Where is {name}?', 'Find {name}!', 'Which one is {name}?'] },
      home: { title: 'Things at home', ask: ['Where is {name}?', 'Find {name}!', 'Which one is {name}?'] },
      jobs: { title: 'Jobs', ask: ['Where is {name}?', 'Find {name}!', 'Who is {name}?'] },
      weather: { title: 'Weather and seasons', the: false, ask: ['Which one is {name}?', 'Which picture is {name}?'] },
      nature: { title: 'Nature', ask: ['Where is {name}?', 'Find {name}!', 'Which one is {name}?'] },
      places: { title: 'Famous places', titleCase: true, ask: ['Where is {name}?', 'Find {name}!'],
        noThe: ['big ben', 'christ the redeemer', 'machu picchu', 'mount fuji', 'stonehenge', 'angkor wat'] },
      planets: { title: 'Planets', the: false, titleCase: true, ask: ['Where is {name}?', 'Find {name}!', 'Which one is {name}?'] },
    },
    // how some names are written (and said)
    names: { tv: 'TV' },
  },

  /* ---------------- The beach ball ----------------
     Push it by running into it (the other children push it too). */
  ball: {
    count: 5,                // beach balls in the park (they bump into each other too)
    radius: 0.3,
    colors: ['#ff595e', '#ffca3a', '#1982c4', '#8ac926', '#ff924c', '#6a4c93'],
    // each extra ball gets its own stripes (the first one uses `colors`)
    colorSets: [
      ['#f15bb5', '#ffffff', '#00bbf9', '#ffffff'],
      ['#8ac926', '#ffca3a', '#8ac926', '#ffca3a'],
      ['#9b5de5', '#fee440', '#00f5d4', '#ff924c'],
      ['#ff595e', '#ffffff', '#1982c4', '#ffffff', '#ffca3a', '#ffffff'],
    ],
    ballBounce: 0.85,        // how bouncy balls are off each other
    gravity: 9.8,
    bounce: 0.6,             // how bouncy on the ground
    wallBounce: 0.7,         // how bouncy off posts and walls
    rollFriction: 0.7,       // how quickly it slows down rolling
    airFriction: 0.05,
    kick: 1.35,              // ball speed = this x how fast she runs into it
    nudge: 0.6,              // even walking slowly into it moves it a little
    pop: 0.6,                // a good kick lifts it up a bit
    maxPop: 3.5,
  },

  /* ---------------- The shop (corner kiosk, js/shop.js) ----------------
     ◀ ▶ choose (or click a card), Space buys. She pays with her stars: they come
     off her ⭐ score at the top left (1 to 3 stars each, each one flies out of the
     score and is counted out loud). Not enough stars? A soft beep and the
     shopkeeper says so. The shopkeeper fetches the treat and hands it over, she
     eats it, and Space says thank you. A free balloon at the end of a visit. */
  shop: {
    pay: 'stars',            // 'stars' = pay with her stars | 'free' = pretend gold coins (the parent panel can change it)
    maxPerVisit: 3,          // treats per visit
    coinGap: 0.6,            // seconds between stars (or coins) when she pays
    fetchTime: 1.3,          // seconds for the shopkeeper to turn, take the treat and turn back
    handTime: 0.7,           // seconds for the shopkeeper to hand it over
    eatTime: 3,              // seconds she holds and eats it (then it's gone)
    thankTime: 12,           // the "say thank you" pop-up stays at least this long after the shopkeeper hands it over
    leaveAfter: 12,          // seconds without a key press before she says bye
    keeperVoice: { pitch: 0.8, rate: 0.95 }, // the shopkeeper's (grown-up) voice
    tillVolume: 0.05,        // the till's soft "ding-ding" when she has paid (0 = silent; it used to be a loud ka-ching)
    // while she buys something the camera comes in close, a little to the side, to see the shopkeeper hand it over
    // (side: metres to her right, back: metres back from between them, toward: where it looks, 0 = at her, 1 = at the shopkeeper)
    closeUp: { on: true, side: 1.4, back: 2.7, height: 1.55, lookHeight: 0.95, toward: 0.4, fov: 55, blendTime: 0.7, holdAfter: 1.4 },
    balloon: true,           // free balloons from the shopkeeper
    balloonEvery: 'treat',   // 'treat' = one with every treat she buys | 'visit' = one at the end of a visit
    balloonOnThanks: true,   // saying thank you also gets her a balloon (when she has none yet)
    balloonMax: 3,           // she can hold a bunch of up to this many
    balloonTime: 300,        // seconds she holds them (5 minutes) before they float away
    balloonString: 0.85,
    balloonColors: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff70a6'],
    menuTitle: 'What would you like?',
    hello: ['Hello {name}! What would you like?', 'Hi {name}! What can I get you?'],
    // {price} = "two stars" (or "two coins" when the shop is free), {have} = the stars she has
    helloNoStars: ['Hi {name}! Treats cost stars. Find some stars first!', 'Hello {name}! No stars yet? Go and find some!'],
    itemLines: ['{item}! {price}.', '{item}? {price}.'],
    notEnough: ['That is {price}. You have {have}.', '{price} for that one. Find more stars!'],
    cheaper: ['You have {have}. The {other} is {otherPrice}!', 'How about the {other}?'],
    noStars: ['No stars yet! Go and find some!'],
    byeNoStars: ['All your stars are spent! Bye bye!', 'Bye bye! Find more stars!'],
    giving: ['Here is your {item}!', 'Here you go!'],
    thanks: ['Thank you!', 'Thank you very much!'],
    welcome: ["You're welcome, {name}!", 'My pleasure!'],
    nudge: ['Press the space bar to say thank you!'],
    thankPrompt: 'Press the SPACE bar to thank the shopkeeper!',
    thankSpeak: 'Press the space bar to say thank you!',
    more: ['Something else?', 'Anything more?', 'What next?'],
    balloonLines: ['And a balloon for you!', 'Here is a balloon!'],
    treatBalloonLines: ['And a balloon too!', 'Here is a balloon for you!', 'A balloon, just for you!'],
    thanksBalloonLines: ['Such good manners! Here is a balloon!', 'You said thank you! A balloon for you!'],
    bye: ['Bye bye! Come again!', 'See you soon!', 'Have fun at the park!'],
    // left to right on the counter. type: candy | lolly | bar | can | cone | cookie;
    // price = stars (or coins when free), 1 to 3; stack = how many are piled up; line = what the shopkeeper says about it (optional)
    items: [
      { name: 'strawberry candy', emoji: '🍬', type: 'candy', color: '#ff70a6', stack: 4, price: 1 },
      { name: 'lollipop', emoji: '🍭', type: 'lolly', color: '#ffca3a', stack: 3, price: 2, line: 'A big lollipop! {price}.' },
      { name: 'chocolate', emoji: '🍫', type: 'bar', color: '#6d4c41', stack: 4, price: 2 },
      { name: 'ice cream', emoji: '🍦', type: 'cone', color: '#ffd1dc', stack: 3, price: 3, line: 'Ice cream! {price}.' },
      { name: 'cookie', emoji: '🍪', type: 'cookie', color: '#c98a4b', stack: 4, price: 1, line: 'A cookie! {price}.' },
      { name: 'blueberry candy', emoji: '🍬', type: 'candy', color: '#1982c4', stack: 3, price: 1 },
      { name: 'orange drink', emoji: '🥤', type: 'can', color: '#ff924c', stack: 3, price: 3 },
      { name: 'apple drink', emoji: '🧃', type: 'can', color: '#8ac926', stack: 3, price: 2 },
    ],
  },

  /* ---------------- The race on the track ---------------- */
  race: {
    rivalSpeed: 7.9,         // how fast the other child runs (Meenu runs meenu.runSpeed on the track)
    rubberBand: true,        // the other child eases off when far ahead (a fair race for a little one)
    shortcutSpeed: 0.8,      // on the dirt shortcuts she runs this part of her track speed (grass = walking speed)
    minTrackShare: 0.5,      // at least this much of her run must be on the track to win
    finishRadius: 3.5,       // how close to the flag counts as "back"
    countdown: 0.9,          // seconds per "3, 2, 1, GO!"
    maxTime: 120,
    winStars: 5,
    tryStars: 2,
  },

  /* ---------------- Times of day ----------------
     The sun/moon button (or the T key) goes morning -> day -> sunset -> night.
     At night the lamps, the fence lights, the sign and the windows light up,
     stars and the moon come out, and fewer children play.
     start: 'morning' | 'day' | 'sunset' | 'night' | 'cycle' (goes round by itself) | 'clock' (follows the real time)
     (the parent panel can change it too) */
  daytime: {
    start: 'day',
    order: ['morning', 'day', 'sunset', 'night'],
    changeAfterAzaan: true,  // each round of the music: azaan, then the next time of day (parent panel can switch it off)
    changeTime: 3,           // seconds to fade from one time of day to the next
    cycleMinutes: 12,        // 'cycle': minutes for a whole day and night
    clock: { morning: 6, day: 9, sunset: 17, night: 19 }, // 'clock': the hour each one starts
    lampColor: '#ffcf8a',
    windowColor: '#ffb347',
    lampBrightness: 1.2,     // live light from the 8 lamps nearest to her (on people and rides)
    poolBrightness: 0.4,     // the glow every lamp paints on the ground (0 = none, 1 = very bright)
    glowBrightness: 0.65,    // how bright the lamp bulbs and windows shine at night
    poolPixelsPerMeter: 8,   // detail of the light-pool picture (lower = lighter on memory)
    columnLampReach: 10,     // the ring lamps on the white sail columns
    times: {
      morning: {
        icon: '🌅', say: 'Good morning!',
        sunAzimuth: 95, sunElevation: 20, sunColor: '#ffd9a8', sunStrength: 0.75,
        skyLight: '#cfe0ff', skyStrength: 0.5, groundLight: '#b4a084', groundStrength: 0.3,
        skyTop: '#5e9fe6', skyHorizon: '#ffdcc0', clouds: '#fff0e2',
        lamps: 0, stars: 0, shadows: 0.75, face: 1, kids: 0.8,
      },
      day: {
        icon: '☀️', say: 'A sunny day!',
        sunAzimuth: 145, sunElevation: 52, sunColor: '#fff1d6', sunStrength: 0.85,
        skyLight: '#bcdcff', skyStrength: 0.55, groundLight: '#a08c68', groundStrength: 0.32,
        skyTop: '#3d8fe0', skyHorizon: '#cfe7fb', clouds: '#ffffff',
        lamps: 0, stars: 0, shadows: 1, face: 1, kids: 1,
      },
      sunset: {
        icon: '🌇', say: 'Look, the sun is going down!',
        sunAzimuth: 255, sunElevation: 9, sunColor: '#ff9c5e', sunStrength: 0.72,
        skyLight: '#ffc7a6', skyStrength: 0.45, groundLight: '#8a6a5a', groundStrength: 0.28,
        skyTop: '#46529c', skyHorizon: '#ff9f6e', clouds: '#ffb995',
        lamps: 0.55, stars: 0.12, shadows: 0.4, face: 0.92, kids: 0.7,
      },
      night: {
        icon: '🌙', say: 'Good night! Look at all the lights!',
        sunAzimuth: 210, sunElevation: 38, sunColor: '#a9bcff', sunStrength: 0.26,
        skyLight: '#5a6fb0', skyStrength: 0.4, groundLight: '#2c3350', groundStrength: 0.26,
        skyTop: '#060c26', skyHorizon: '#1f2e5c', clouds: '#39436a',
        lamps: 1, stars: 1, shadows: 0, face: 0.62, kids: 0.5,
      },
    },
  },

  /* ---------------- Sound ---------------- */
  sound: {
    // background music: these play one after another, then start again from the first
    music: ['assets/sounds/backgroundmusic.mp3', 'assets/sounds/backgroundmusic2.mp3'],
    roundsBeforeAzaan: 2,    // the whole playlist plays this many times, then the azaan (then the time of day moves on)
    musicVolume: 0.35,
    start: 'assets/sounds/start.wav',
    applause: 'assets/sounds/happyapplause.wav',
    effectsVolume: 0.8,
    footsteps: true,
    // the azaan from the mosque next door: after each round of the music playlist
    // (then the time of day moves on, see daytime.changeAfterAzaan, and the music starts again).
    // Louder near the mosque (the north side of the park).
    // Put the file at assets/sounds/azaan.mp3 (nothing plays until it's there).
    azaan: {
      src: 'assets/sounds/azaan.mp3',
      firstAfter: 60,        // only if no music file plays at all: first azaan after this many seconds...
      every: [480, 720],     // ...then every 8-12 minutes
      atSunset: false,       // also when someone switches to sunset (doesn't move the time on)
      volume: 0.55,          // at the mosque; further away it's quieter (down to farVolume of this)
      farVolume: 0.45,
      nearDistance: 25,      // meters from the mosque: full volume closer than this...
      farDistance: 75,       // ...quietest further than this
      musicWhilePlaying: 0.15, // the background music drops to this much while the azaan plays
    },
  },

  /* ---------------- How much the voice talks ----------------
     Lines that are only for fun ("Yay!", "Wheee!", "Yum yum!", "Hello crocodile!") are said only
     part of the time; questions, names, counting and what to press are always said.
     The parent panel's "How much the voice talks" changes it. */
  voice: {
    chatter: 0.7,            // 1 = every fun line, 0.7 = about 7 in 10 of them, 0 = none
  },

  /* ---------------- On-screen helpers ---------------- */
  markers: {
    show: true,              // floating bubbles above things she can do
    maxDistance: 26,         // hide bubbles further away than this
    size: 74,                // px
  },

  /* ---------------- Scorecard ---------------- */
  scoreStars: [10, 30, 60, 100, 160],   // stars needed for 1..5 stars on the scorecard
};
