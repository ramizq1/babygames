# BABYGAMES: reusable parts (code, pictures, sounds, content, patterns)

Read this together with parent_Prompt.md (the rules) and game_Prompts.md (the game ideas) before building or changing a game.
Everything below already exists and is tested. Reuse it instead of writing it again. If two games need the same new thing, move it into `_shared/shared.js` / `_shared/shared.css` (and add it here).

## Upcoming: a scorecard for every game
We are adding a scorecard to ALL games. Keyboard Fireworks, Bubble Pop and Jungle Park already have one. Every other game should get one the same way, through `BG.score` (see "Scorecard" below):
- a big score pill at the top-left (an icon and a number that only goes up: no score ever goes down),
- a scorecard screen she can open by clicking the pill, which also appears on the bye-bye screen when the session ends,
- per-game stats and collections (letters found, animals found, colors popped...),
- today / best day / all-time totals saved in localStorage.
Later: an overview of every game's scorecard (for example on the landing page or in the parent panel).

## Files and where things live
| What | Where |
|------|-------|
| Rules for every game | parent_Prompt.md |
| Game ideas, folders, build status | game_Prompts.md |
| This reference | reusable_Prompt.md |
| Landing page (picture buttons, stickers, daily suggestion) | index.html |
| Game list (add one line per game; `ready: false` hides it) | games.js |
| Shared library (global `BG`) | _shared/shared.js |
| Shared styles (cursor, buddy, panel, keyboard, bunny, scorecard...) | _shared/shared.css |
| Game thumbnails (lowercase folder name + .png, about 500x440) | gameimages/ |
| Meenu's original game, never edit | SHARKGAME/ |
| Jungle Park photos, face photos, music and sounds (originals) | ASSETSFORJUNGLEPARK/ (copies in JUNGLEPARK/assets/) |

Every game folder: `index.html`, `style.css`, `js/main.js`. Load order: `../_shared/shared.css`, `style.css`, `../_shared/shared.js`, `js/main.js`. Plain scripts only (no modules, no fetch) because pages open from file://.

## Shared library: BG (\_shared/shared.js)
### Setup
`BG.init({ game: 'FOLDER', maxLevel, extraSettings, onDifficulty, onIdle, idleSeconds, onSessionEnd, sessionLength, starCursor, fullscreenFilter, home, muteButton })` turns on everything:
key lock, fullscreen on first input, star cursor, Home + mute buttons, idle helper, session timer, parent panel.
- `maxLevel: 0` hides the difficulty option (games without levels).
- `starCursor: false` when the game draws its own cursor (Paint Splash's brush).
- `extraSettings: [{ key, label, type: 'checkbox'|'range'|'number'|'text'|'select', value, min, max, step, options, onChange }]`, read back with `BG.setting(key, default)`.
- `BG.difficulty()` = the parent's level override or null (automatic).
- `BG.isPaused()` = true while the parent panel, scorecard or bye-bye screen is up: games ignore input then.

### Voice
- `BG.speak(text, { rate, pitch, onstart, onend })` returns a Promise. Speech before her first click/key is held and played on that input; the Promise still resolves after a few seconds so nothing waits forever.
- `BG.stopSpeaking()`, `BG.cheer(text?)` (tada + praise, sometimes with her name), `BG.tryAgain(el, hintEl, text?)`, `BG.celebrate(x, y, text?)`.
- `BG.name()` = her name from the parent panel.
- Mashing pattern: wait a moment and only say the newest thing (see `say()` in KEYBOARDFIREWORKS/js/main.js).

### Sounds (all Web Audio, no files)
- `BG.beep(note, seconds, { type, volume, delay, slideTo, attack })`; note = 'C5' or Hz.
- `BG.sfx`: `pop() boing() whoosh() twinkle() tada() oops() lullaby() note(i)` (note(i) walks a happy pentatonic scale).
- `BG.animalSound(name)`: cow, yak, duck, bird, cat, dog, fox, pig, sheep, goat, horse, zebra, unicorn, frog, fish, lion, tiger, bear, owl, bee, chicken, rooster, elephant, monkey, mouse, snake, whale, alligator, worm, rabbit.
- `BG.synth({ type | noise, dur, vol, delay, attack, release, freqs: [[t, hz]...], filter: { type, q, freqs }, vibrato: { rate, depth }, tremolo: { rate, depth } })` for new sounds.
- Game sound ideas you can copy: fireworks whistle/boom/crackle (KEYBOARDFIREWORKS), bubble pop + climbing notes (BUBBLEPOP), carrot crunch (BUNNYHOP), train toot + chug (NAMETRAIN), camera click + calm generative music (PAINTSPLASH), card flip up/down (PEEKABOO), piano notes (ANIMALPIANO).

### Visuals and helpers
- `BG.confetti(x, y, count)`; `BG.wiggle(el)` (added on top of the element's own animations); `BG.glow(el, on)` (a pulsing ring drawn on top; works on any object with getBoundingClientRect(), e.g. a bubble on a canvas).
- `BG.pointAt(el, ms)` = big bouncing hand + glow; `BG.hidePointer()`.
- `BG.buddySay(text, el)` = Peep the chick pops up, talks and points.
- `BG.nearest(x, y, elements, radius)` = the magnet: near-misses count.
- `BG.keyboard(container, { labels, classes, heightShare, maxKey })` = laptop-style on-screen keyboard: `{ keys, layout(), light(code, color), hint(code, on), clearHints(), position(code), keyChar(code) }`. Re-theme with CSS variables `--kb-bg --key-bg --key-fg --key-border` (see KEYBOARDFIREWORKS/style.css for a dark theme).
- `BG.bunny(container)` = the bunny host: `{ say(text), act('hop' | 'think') }` (set `--hops` on the container for how many hops).

### Storage, stickers, sessions
- `BG.load(id?)`, `BG.save(id?, data)` (merge) under `babygames_<FOLDER>`. Global keys: `babygames_name`, `babygames_settings`, `babygames_session`.
- `BG.awardSticker()` = a star sticker on the landing page card (max 3 shown). Give one for real achievements (level up, a finished goal).
- Session: one time budget across all games (10 min default), only counts while she is active, resets after a 30 minute break or from the parent panel. Ends with the sleepy bye-bye screen.

### Scorecard (BG.score)
- `BG.score.setup({ icon: '🎆', unit: 'fireworks', stars: [10, 30, 60, 120, 200], say: n => text, card: () => ({ rows: [{ icon, value, label }], collections: [{ label, items: [{ text, color }] }] }) })`. Call it right after `BG.init`.
  - `stars`: the score needed for 1..5 stars on the scorecard. `say`: what the voice says when it opens.
  - `card()` runs each time the scorecard opens. Rows are big icon + number + a small label for parents (a value can also be text, like a favorite letter). Collections are rows of colored tiles (letters, numbers, emoji friends, color dots).
- `BG.score.add(n, x?, y?)`: adds to today's score; with x, y a little icon flies from there into the pill. Returns today's score.
- `BG.score.stat(key, n = 1)`, `BG.score.max(key, value)`, `BG.score.collect(key, item)` (unique; returns true when new), `BG.score.today()` (= `{ date, score, stats, collections }`), `BG.score.data()`, `BG.score.show()`, `BG.score.hide()`.
- Saved in the game's object as `scorecard: { total, best, stats, collections, today: { date, score, stats, collections } }`. "Today" resets each day; total and best day are kept.
- The scorecard opens when she clicks the pill (any key or click closes it) and shows in small form on the bye-bye screen. While it's open, `BG.isPaused()` is true.
- The pill sits at the top-left beside the Home button. Keep that spot free in new games.
- Examples: KEYBOARDFIREWORKS (fireworks, letters found, favorite letter, rainbows, comets) and BUBBLEPOP (bubbles, golden stars, best combo, colors popped, animal friends found, treasure chests).

### Scorecard rollout plan (to do)
1. Add `BG.score.setup` to every game: one point per success, with stats for what that game teaches (letters found, numbers counted, animals sent home, pairs matched, songs played, pictures painted...).
2. Then a landing-page / parent-panel overview of all games' scorecards (today, best day, all time).

## Pictures (all drawn in code: SVG, CSS or emoji; no image files needed)
| Picture | Where to copy it from |
|---------|-----------------------|
| Star cursor with a face, house (Home) icon, speaker icons | shared.js (STAR_SVG, HOUSE_SVG, ICON_SOUND/ICON_MUTED) |
| Peep the chick (blinks, talks, waves, sleeps) | shared.js BUDDY_SVG + shared.css .bg-buddy |
| Bunny (talks, hops, thinks) | shared.js BUNNY_SVG / BG.bunny |
| Train engine with a face, cars with wheels, smoke puffs | NAMETRAIN/index.html + style.css |
| Barn, pond, nest, doghouse, beehive, mud puddle, burrow, basket | ANIMALHOMES/js/main.js HOMES |
| Shapes (circle, square, triangle, star, heart) and colored/shape boxes | ANIMALHOMES/js/main.js SHAPES, boxSvg() |
| Stepping stones on a pond, checkered garden tiles, big arrow keys | BUNNYHOP/style.css |
| Flip cards (3D) | PEEKABOO/style.css |
| Bubbles with shine, splash, surprises inside; golden / rainbow / giant / letter bubbles; combo "x3" text | BUBBLEPOP/js/main.js drawBubble(), pop() |
| Underwater scene: light rays, swimming fish, swaying seaweed, treasure chest that fills with pearls and opens | BUBBLEPOP/index.html + style.css |
| Fireworks engine: rockets, bursts (peony, ring, willow, crossette, glitter), sparks that form any text or shape (textPoints, heart, star, smiley), comets, fountains, wind | KEYBOARDFIREWORKS/js/main.js |
| Night scenes: city skyline with lit windows, mountains with moon, beach with palm, outer space with planets | KEYBOARDFIREWORKS/js/main.js SCENES |
| Paint stamps (star, heart, paw), splats, rainbow brush | PAINTSPLASH/js/main.js |
| Backgrounds: sky + drifting clouds + hills, night sky + stars, underwater rays | index.html, LETTERHUNT/style.css, KEYBOARDFIREWORKS/style.css, BUBBLEPOP/style.css |
| Sleepy night bye-bye screen (moon, stars, Zzz) | shared.css .bg-bye |

## 3D kit (from JUNGLEPARK): reuse for any 3D game
No libraries: a small WebGL1 engine and model builders, all plain scripts that work from file://.
| Piece | Where | What it gives you |
|-------|-------|-------------------|
| Engine: matrices (`JP.M`), vectors (`JP.V`), `JP.Renderer`, `JP.Camera` | JUNGLEPARK/js/engine.js | Sun + sky lighting, fog, flat-shaded low-poly look, both sides of thin parts drawn, canvas textures, transparent and alpha-tested meshes, `through` option so sunlight shines through fabric (shade sails), camera `project()` (3D point to screen px) and `ray()` (click to 3D) |
| Mesh builder `JP.Builder` | engine.js | push/pop/translate/rotate/scale stack; box, block, cylinder, rod (between two points), sphere/dome, tube along a path, sweep, extrude any 2D outline (ear-clipping), disc, plane, sail (curved fabric between 4 corners) |
| Face-photo occlusion check `renderer.blocked()` | engine.js | Draws one pixel offscreen to see if anything stands in front of a mesh (about 1-2 ms, run every 3rd frame) |
| A 3D girl (`JP.Meenu`) with walk/run/climb/crawl/stairs/sit/slide/swing/ride/bounce/jump/cheer/wave poses and a face photo placed over her head | JUNGLEPARK/js/meenu.js | Colours, speeds and photos come from config.js `meenu` |
| Playground models: slide sets (net, stairs, rope ramps), nest swing, spring rider, ground trampoline, cone mounds, crocodile, bench with swan sides, pergola, shade sails on columns, light pole, fence with lamps, entry arch with sign, recycling bins, palm, tree, mosque, villa | JUNGLEPARK/js/models.js | Each builder reads its options from a layout entry `{ type, x, z, rot, ... }` |
| Ground painted on a canvas (track, paths, coloured rubber floor blobs/bands, lizard and wave art, soft sun shadows) | JUNGLEPARK/js/main.js paintGround() + models.js | Any shape on the floor without extra geometry |
| Activities as step lists (`walkTo`, `path`, `wait`, `call`, custom `{start, update}`) run by `JP.ActivityRunner` | JUNGLEPARK/js/activities.js | Slide, swing, sit, ride, spring rider, bounce, run a lap, spin; the first step (and a lap) can be interrupted by the arrow keys |
| Floating bubbles over things to play on (click to go there) | main.js markers + style.css .marker | DOM elements placed with `cam.project()` |
| Key pop-up that teaches which key to press (animated keycaps for UP, SPACE, LEFT/RIGHT, a wait timer), wrong-key hints, click-to-press | JUNGLEPARK/js/main.js (showPrompt, meenuInput, hint) + style.css .key-prompt | Any game that asks for a specific key |
| Activity steps that wait for key presses (`path` with `press`, `gate`, `playStep`), taking turns (`JP.turns`), automatic presser (`JP.AutoInput`) | JUNGLEPARK/js/activities.js | Same code drives the player and computer children |
| `JP.Kid`: a child of any look (skin, 6 hair styles, 4 outfits, size, drawn face or photo face, round glasses, a moustache) with 21 poses (incl. eat, pet, drive, give, reach, point), `handR` / `handL` world positions and a `held` mesh in the right hand | JUNGLEPARK/js/meenu.js | Crowds, friends, NPCs, grown-ups (scale 1.5) |
| Shop show (`JP.Shop`): menu cards with star (or coin) prices along the bottom (click to choose / buy), a speech bubble over a 3D character's head with a lower "grown-up" voice (`BG.speak(text, { pitch, rate })`), paying with coins that fly to a counter and are counted out loud with number pops, ka-ching, a character who turns, reaches for an item and hands it over, a "say thank you" key moment, `JP.treatBuilder` (candy, lollipop, chocolate, can, ice cream, cookie) | JUNGLEPARK/js/shop.js + style.css `.shop-menu`, `.keeper-bubble`, `.coin`, `.coin-count` | Any game with buying, giving or a talking character |
| A balloon on a string (spring follows the hand, string = one unit rod stretched with `Shop.alongY(a, b)`); a bunch of up to 3 (each its own colour and `slot` place round her hand), held for a set time (5 minutes in Jungle Park), then floats away | JUNGLEPARK/js/shop.js (`giveBalloon`, `balloonsUpdate`) | Rewards, parties |
| Spending her stars (`JP.Stars`): paying takes stars straight off the shared ⭐ score (no separate purse: the parent wanted one number). The shared score only adds, so it lowers `BG.score.today().score` and `data().total` on the live record and saves with `BG.score.stat('starsSpent', n)`; the pill's number counts down as each star flies out of it (`.star-fly`), the pill dips (`.bg-score.jp-spend`) and wiggles when she can't pay (`.bg-score.jp-no`); plain DOM, no 3D needed. (A `BG.score.spend(n)` in shared.js would be the cleaner way, if the shared code is ever changed.) | JUNGLEPARK/js/shop.js + style.css `.star-fly`, `.bg-score.jp-spend`, `.bg-score.jp-no`, `.shop-card.poor` | Any game where stars buy something (stickers, outfits, toys) |
| Flag game (`JP.FlagGame`): a voice asks "Where is the flag of X?", 3 flag pictures as big DOM cards (◀ ▶ + Space or click; a wrong one goes grey and the voice says whose it is), the right one goes up a 3D pole as a waving cloth (a small grid rebuilt each frame from the picture texture; the old flag comes down first, rising notes), then the name is called out loudly twice with a gap and the game stays locked until that's done; `countries()` skips pictures without a name and doubles (same picture), `noRepeat` keeps recent ones out | JUNGLEPARK/js/flags.js + models.js `flagPole` + style.css `.flag-menu` | Any "find the picture" game: flags, animals, letters, family photos |
| Picture folder packer: a double-click `.bat` (runs a `.ps1`) turns every picture in a folder into one script of data URIs (`JP.FLAG_PICS = { name: 'data:image/jpeg;base64,...' }`); data-URI images can be WebGL textures and canvas pictures even on file://, where pictures loaded by path can't. A second one packs a folder OF folders (one per topic; the file name is the picture's name, `_` = a space): `JP.OBJECT_PICS = { topic: { name: 'data:...' } }` | JUNGLEPARK/tools/update_flags.bat + update_flags.ps1 → js/flagpics.js; JUNGLEPARK/tools/update_objects.bat + update_objects.ps1 → js/objectpics.js | Any game that needs the parent's own pictures on a 3D surface or a canvas (copy the two files, change the folder and the variable name) |
| A switchable spot: two (or more) models built for the same place into their own meshes, bumps (circles and boxes with an `off` flag), moving parts (only shown while chosen) and activities, so a parent setting can swap them or leave the place blank while the game runs (`setSpotOf(S, v)`: take off whoever is on it, swap the activities, rebuild the bubbles). Jungle Park has two: flag pole / globe / nothing, and giant slide / splash pool | JUNGLEPARK/js/main.js `SPOTS` / `setSpotOf` + layout types `gameSpot`, `poolSpot` | Seasonal decorations, a parent choosing which ride or mini-game stands somewhere |
| Giant spiral slide: a tall tower with long stairs and a trough swept along a line that spirals (helix) and then wiggles (`catmull` = a smooth line through points) down to the ground; climbing that is fast and forgiving (hold the key, or press it or Space; each press goes a long way) | JUNGLEPARK/js/models.js `bigSlide` + activities.js `slide` def options (`climbSpeed`, `climbHold`, `climbAlso`, `slideMax`) | Any big climb or ride for a toddler |
| Many balls that bump into each other: `JP.Ball.collideAll(balls, onHit)` pushes overlapping balls apart and bounces them (equal weight); each ball can have its own stripes (`env.colors`) | JUNGLEPARK/js/ball.js | Ball pits, marbles, bowling, pool-table games |
| Key tip for a button: a small keycap + words under a corner button ("V change view") that grows for a few seconds at the start and when it matters most (getting into the car), saying what the next press does ("Press V for the view from up high"); clickable too | JUNGLEPARK/js/main.js `updateViewTip` + config `camera.tip` + style.css `.view-tip` | Any game where a parent should learn a shortcut |
| View from above for a vehicle: high over it, north up, higher when it goes fast, looking a little ahead; the roofs (shade sails) aren't drawn while it's on and come back when it ends (getting out ends it) | JUNGLEPARK/js/main.js (`topView`, `setTop`, `camera.top`) | Driving, flying, boats |
| `announce(text, voice)`: a loud, slow call-out that wins over other talk, with the background music silent while it speaks. `BG.speak` always uses the panel volume (0.8 by default), so the call-out uses `speakLoud(text, { rate, pitch, volume })`: its own utterance at volume 1 (the most a browser voice can do) with the same voice BG picks (`loudVoice()`), falling back to `BG.speak` when muted or before her first key | JUNGLEPARK/js/main.js (`announce`, `speakLoud`, `loudVoice`) + config `flags.callVoice`, `musicWhileCalling` | Big moments: a name, a winner |
| Whiteboard game (`JP.BoardGame`): a big 3D whiteboard whose face is a canvas texture (a topic title, progress dots, a big ? while asking, then the picture with its name and a tick); a voice asks "Which one is the carrot?", 3 picture cards from the SAME topic (◀ ▶ + Space or click; a wrong one goes grey and the voice says what it is), the right one shows big on the board, the name is called out, and the next question comes by itself; a few per topic, then the next topic, or one topic only (parent setting); recent ones aren't asked again | JUNGLEPARK/js/whiteboard.js + models.js `whiteboard` + config `board` + style.css `.board-card` | Any picture-vocabulary game: animals, fruits, family photos, letters |
| Pointing teacher: a grown-up `JP.Kid` (scale 1.5, glasses, moustache) holding a stick (`kid.held`) in the 'point' pose; only the arm moves, tapping the stick's tip on the board. `fit(target)` searches the arm's two angles so the tip lands where it can reach on the board (the reach circle on the board's plane), so the stick never pokes through | JUNGLEPARK/js/whiteboard.js `fit`, `updateTeacher` + meenu.js 'point' | A teacher, a tour guide, a shopkeeper pointing at something |
| Picture collage splitter: cuts a sheet of picture cards (white cards with a coloured border, a picture and its printed name) into one picture per card: white card insides found with `scipy.ndimage.label`, sorted into reading order, the printed name cut off at the bottom, trimmed to the ink, padded, 320 px JPEG; a wrong card can be left out by name. Run once with Python (numpy, scipy, Pillow), not part of any game | JUNGLEPARK/tools/split_collages.py (list the collage, topic and card names in `COLLAGES`) | Turning a parent's collage into single pictures for any picture game |
| Switch anything off (parent panel "Show ..." tick boxes): each group of layout types gets its own build ctx whose static parts go into their own builders, merged with the always-on parts into the world meshes (`parkPart`, `rebuildPark` reshapes them and repaints the ground, shadows and light pools); its bumps, lamps, roofs, shadows, triggers, people, moving parts and activities are tagged with the group and skipped while off; moving things (cats, balls, blocks) swap in an empty update / meshes (`switchable`); `setGroup(key, on)` takes anyone off it first | JUNGLEPARK/js/main.js `GROUPS`, `setGroup`, `syncGroup`, `rebuildPark`, `switchable` + config `toggles` | Letting the parent make a busy scene calmer; seasonal things |
| Close-up while something is handed over: the camera blends to a spot beside and behind the two people (side, back, height, aim between them, a narrower fov) while it happens, the menu slides away, and blends back after | JUNGLEPARK/js/main.js `updateCamera` (`buyBlend`) + shop.js `closeUp(kid)` + config `shop.closeUp` + style.css `.shop-menu.show.closeup` | Any moment worth seeing up close: a gift, a hand-over, a door opening |
| Stack and knock down: blocks with stacking rules, tumbling quarter turns, `knock(base, dx, dz)` spreads a tower's blocks to free spots on the ground | JUNGLEPARK/js/blocks.js | Building games |
| Other children (`JP.KidsPark`): arrive, wander, pick rides, queue, step around people, baby sounds with a made-up giggle fallback, leave | JUNGLEPARK/js/kids.js | Any 3D scene with characters |
| Times of day (`JP.DayTime`): morning/day/sunset/night blends, cycle or real clock; night lamps (8 point lights in the shader), glowing bulbs/windows, stars + moon, fading ground shadows | JUNGLEPARK/js/daytime.js + main.js applyDaytime + engine.js uLamps | Any 3D scene |
| Music playlist (tracks one after another, skips missing files) | JUNGLEPARK/js/main.js | Games with supplied music |
| Two camera views that glide into each other: park view (behind and above, fixed direction, arrows move relative to the screen) and "Meenu's view" (close over-the-shoulder, turns with her; up = forward, left/right = turn, down = step back) | main.js updateCamera(), povMove(), setView() + config.js `camera` / `camera.pov` | Eyes button (top right) or V; parent panel picks the view at the start |

Patterns from it:
- Layout and settings in their own files (`js/layout.js`, `js/config.js`): nothing is placed or timed in code. Parent panel `extraSettings` override a few (walk speed, camera distance, music).
- Photos (face, logo) can't go into WebGL textures from file:// (the browser blocks it), so they stay as DOM `<img>` elements placed over the 3D view each frame. Textures (signs, fence bars, ground) are drawn on canvases instead. Pictures that must be on a 3D surface (the flags) are packed into a script as data URIs by a double-click tool (see "Picture folder packer" above).
- Supplied audio files (music loop, applause, start chime) play with `new Audio()` after the first click/key; the music fades in and follows the mute button and parent volume. Only use audio files when the parent supplies them.
- A big jump in position (teleport after getting stuck) snaps the camera instead of a long glide.
- Jungle Park has its own master prompt (architecture, controls, history, roadmap): `JUNGLEPARK/JUNGLEPARK_Prompt.md`.
- `JP.debug` in the browser console: `goDo(def)`, `step(n)` (fast-forward), `world`, `stars()`: handy for testing.

## Content lists (ready to reuse)
- Letter names for the voice (Ay, Bee, See... avoids "a" being read as "uh"), letter sounds, a word + emoji for every letter: `BG.data` in shared.js. (LETTERHUNT and NAMETRAIN still carry their own copies in their CONFIG blocks.)
- Number words, things to count (apples, ducks...): COUNTANDPRESS CONFIG.
- Colors with names: BUBBLEPOP and PAINTSPLASH CONFIG. Simple words with pictures (CAT, DOG, BUS...) and family pictures: NAMETRAIN CONFIG.
- Animals with emoji + sound name + "says" text: PEEKABOO, ANIMALHOMES, ANIMALPIANO CONFIG.
- A letter's color (same in every game): hue = (index * 137.508) % 360.
- 120 single pictures in 8 topics (weather and seasons, jobs, things at home, nature, vegetables, famous places, the 8 planets, vehicles), 320 px on white: JUNGLEPARK/assets/Objects/<topic>/<name>.jpg (packed in JUNGLEPARK/js/objectpics.js; how to say each name: config.js `board.topics` / `names`).
- Country names for 2-letter flag codes (about 95, with "the" where it's needed: "the United States"): JUNGLEPARK config.js `flags.names`; 40 flag pictures in JUNGLEPARK/assets/FLAGS (bv is Norway's flag, so it's left out).

## Patterns that work
- Hints fade with skill: glow the answer at once, then after 5 s, then only after a mistake. Step back if she misses 3 in a row (LETTERHUNT, NAMETRAIN, COUNTANDPRESS).
- Automatic levels with a parent override (`maxLevel`, `BG.difficulty()`, `onDifficulty`).
- Wrong answers: wiggle, a soft beep, say what she pressed and what to find ("That is the tomato. Where is the carrot?"; the parent didn't want "oops" said in Jungle Park), glow + point at the right one. Never a failure.
- Every input does something (other keys: a note, a bounce, a sparkle).
- Click-click alternative to dragging (ANIMALHOMES).
- A big "start" bubble when a game needs sound before her first click (BUBBLEPOP).
- Faded number/letter keys for things she hasn't unlocked yet (COUNTANDPRESS).
- Throttle speech when she mashes keys; throttle downloads (PAINTSPLASH S key).
- Money teaches counting: prices of 1-3, each star counted out loud as it lands (Jungle Park shop). Since v2.8 (asked by the parent) treats cost the stars she collected, taken straight off her score (v2.9: no separate purse): "not enough" is a soft two-note beep plus a kind explanation ("That is three stars. You have one star. How about the cookie?"), never a buzzer; cards she can't afford are greyed but still choosable, the visit starts on one she can afford, and a parent switch makes the shop free (pretend coins).
- Manners as play: after a gift, a key prompt to say "thank you" with hearts and a "You're welcome" reply; one gentle nudge, never required (Jungle Park shop).
- Say it twice, without a long wait: a name she should learn is called out loudly twice with the music silent. Since Jungle Park v3.3 the first call starts while the flag is still going up and the game opens again as soon as the second call STARTS; a new question that comes meanwhile shows its cards at once and is spoken when the name has finished, so nothing is cut off. A Space press during the call-out queues the next round (it starts by itself). Back in the game after about 2.5 s instead of 5.6 s (Jungle Park flag game).
- Less talk: split lines into must-say (questions, names, counting, which key) and fun-only ("Yay!", "Wheee!", "Yum yum!"). Fun-only lines go through a `chat()` that says them only part of the time (0.7 by default), with a parent setting (a lot / less / a little / only what she needs); keep every line short (Jungle Park v3.3 `chat`, config `voice.chatter`).
- Mixed topics, not runs: a picture game that asks from a random topic each time (never the same topic twice in a row) feels livelier than six in a row from one topic; the choices of one question still come from that one topic (Jungle Park whiteboard v3.3).
- Keep a round short and quiet: no applause file after every right answer (it was too loud and slow to wait through), no filler lines while an animation plays, animations of a second or two. A quick double press must not pick an answer: ignore Space / Enter for a moment (0.8 s) after the choices appear (Jungle Park v3.2: that double press was why the flag game said "oops").
- One topic at a time: choices come from the same group (all vegetables, all vehicles), a few questions per topic, then say the new topic out loud ("Now: Vegetables!") (Jungle Park whiteboard).
- Reach for toddlers: "next to it" should mean near the thing itself (the edge of its click area), not only one exact entry point, and it should work while an arrow key is still held (swallow that key's repeats until it's let go so she doesn't walk off). A fixed 1.5 m from one point made Space jump instead of starting the flag pole and slides (Jungle Park v3.1, `reachOf`).
- A key prompt she can't miss: show the full words ("Press the SPACE bar to thank the shopkeeper!"), keep it up for a good while (12 s, not just while something is happening), and say it once after the other voice has finished (Jungle Park shop).
- Big actions need intent: knocking a tower down needs moving AT it while jumping, so a toddler mashing Space next to her own tower doesn't wreck it (Jungle Park blocks).

## Gotchas
- Browsers block speech and sound until the first click/key. Use BG.speak / BG.beep and they handle it.
- Never name anything `synth` at the top of shared.js (the speech object already uses it); one duplicate name breaks every game.
- Don't put CSS animations on an element by swapping classes that use `animation: ... !important`: it restarts the element's own entrance animation. Use BG.wiggle / BG.glow.
- Don't wait on a CSS/Web animation's `finished` for game flow. Use setTimeout (animations pause when the window isn't drawing).
- A fixed element at `left: 50%` + `translateX(-50%)` sizes itself in half the screen (rows wrap): add `width: max-content`.
- 3D games: `.nogl { display: grid }` overrides the `hidden` attribute; add `.nogl[hidden] { display: none; }`. Reading pixels from the anti-aliased screen is slow (12 ms); read from a tiny offscreen framebuffer instead.
- Testing in the app's browser pane: serve with the "babygames" launch config (http://localhost:8643), refresh cached files with `fetch(url, {cache: 'reload'})`, and syntax-check all .js files after shared.js edits.
