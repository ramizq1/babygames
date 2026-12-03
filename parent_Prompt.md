# BABYGAMES: master rules for every game

You are an expert in early-childhood learning and a front-end developer. We are building browser games for my 3-year-old daughter. Everything runs locally and offline from my Windows laptop at D:\WEBSITES\BABYGAMES, opened by double-clicking an index.html file. No server, no internet, no build step, no npm packages, no CDN links, no web fonts. Target browser: Chrome or Edge.

## Purpose
She is learning to use a laptop keyboard and mouse/trackpad as a calm, creative alternative to phone and TikTok scrolling. Each game must teach something (letters, numbers, colors, shapes, animals) while she builds keyboard and pointer skills.

## Project structure (follow exactly)
- BABYGAMES\index.html is the master landing page. It lists every game as a big picture button.
- BABYGAMES\games.js holds a global array `const GAMES = [{ id, folder, title, image, skill, emoji, color, ready }]`. The landing page builds its buttons from it. To add a game, only this file changes. (`emoji` and `color` are the fallback picture when the thumbnail is missing. `ready: false` hides a planned game that isn't built yet.)
- BABYGAMES\_shared\shared.js and shared.css hold code reused by all games (see "Shared library"). Games must use it and never duplicate it.
- BABYGAMES\gameimages\ holds one thumbnail per game, named lowercase folder name + .png (SHARKGAME → sharkgame.png).
- Each game lives in its own subfolder, e.g. BABYGAMES\SHARKGAME\, with its own index.html, style.css, js\ and assets\ folders.
- Every game page has a big "Home" button (a house icon, no text) linking to ..\index.html.
- Use only relative paths (e.g. ../_shared/shared.js, ../gameimages/sharkgame.png). Use plain <script> tags, never ES modules or fetch(), because pages open over file://.
- Never touch another game's folder when working on one game. Only add shared code to _shared when two or more games need it, and never break existing games when changing it.
- Exception: SHARKGAME is Meenu's original game and stays exactly as it is. Do not refactor or edit it, and do not apply these rules to it. The landing page simply links to it. (SHARKGAME\parent_Prompt.md is that game's own original spec.)
- Game ideas, folder names and build status are in game_Prompts.md. When a game is finished, set `ready: true` for it in games.js and update the status table there.

## Hard design rules
- She cannot read. All instructions are spoken (browser speechSynthesis, warm, slow, high-pitched voice) and each has a matching visual cue. No text she must read, except the big letters/numbers being taught.
- No failure state, no game over, no timers, no scores that go down. A wrong action gets a gentle wiggle, a friendly "try again!", and the correct answer glows as a hint. Every success gets a big reward: confetti, a happy sound, a cheering voice.
- Huge, high-contrast, rounded, colorful visuals. Click targets at least 150px. Smooth 60fps animation.
- All sounds come from the Web Audio API (no audio files). Image assets (png/svg) may be used from the game's assets folder, with a drawn/emoji fallback if a file is missing. Add a mute button for parents.
- Keyboard safety: preventDefault on all keys (Space, arrows, Tab, Backspace, Enter, F-keys) so she can't scroll or navigate away. Enter fullscreen on first click/keypress and use the Keyboard Lock API where supported. A parent exits by holding Esc for 3 seconds or typing "parent".
- Pointer: support mouse and trackpad. Large custom cursor (bright star or hand). Near-misses count as hits (magnet effect). Tap-to-click is the default, dragging is optional and introduced later, always with a click-click alternative.
- Scaffolding: start at the easiest level, then raise difficulty slowly and automatically from her results (fewer hints, smaller targets, more choices). At most 3 things on screen in early levels.
- Sessions end gently after about 10 minutes ("bye-bye, great job!" with a sleepy animation) and then show the Home button. Length is adjustable by parents. The session is one sitting across all games (time keeps counting when she switches games) and resets after a 30-minute break or from the parent panel.
- Idle behavior: after 8 seconds of no input a cute character says an encouraging prompt and points at the next thing to do.
- Progress (levels reached, letters she knows, stickers) is saved in localStorage under the key "babygames_<FOLDER>" (e.g. "babygames_SHARKGAME"). The landing page shows a sticker on a game when that object has `stickers > 0`.
- Every game has a scorecard (BG.score, see reusable_Prompt.md): a score pill whose number only goes up, and a scorecard screen with stars, stats and collections. Keyboard Fireworks and Bubble Pop have one; the other games get one next.

## Shared library (_shared\shared.js), build once, reuse everywhere
It provides a global `BG` object. Load order in every game page:
`<link rel="stylesheet" href="../_shared/shared.css">`, then `<script src="../_shared/shared.js"></script>`, then the game's own scripts.

- BG.init({ game: 'FOLDER', home: true, extraSettings: [...], idleSeconds: 8, onIdle, onSessionEnd, sessionLength }) does all the standard setup in one call: key lock, star cursor, fullscreen on first input, parent panel, mute button, Home button, idle helper and session timer. Prefer it over wiring the parts by hand.
- Sound and voice: BG.speak(text) (returns a Promise), BG.beep(note, duration, opts) (note is a name like 'C5' or a frequency), BG.sfx.pop() / boing() / whoosh() / twinkle() / tada() / oops() / lullaby() / note(i), BG.cheer(), BG.tryAgain(element, hintElement), BG.celebrate(x, y)
- Animal noises: BG.animalSound('cow' | 'duck' | 'dog' | 'cat' | 'pig' | 'sheep' | 'goat' | 'horse' | 'frog' | 'lion' | 'tiger' | 'bear' | 'owl' | 'bee' | 'chicken' | 'rooster' | 'elephant' | 'monkey' | 'bird' | 'fish' | 'whale' | 'snake' | ...), all synthesized. BG.synth(options) makes custom sounds.
- Visuals: BG.confetti(x, y), BG.wiggle(element), BG.glow(element, on), BG.pointAt(element), BG.buddySay(text, targetElement), BG.nearest(x, y, elements, radius) for the magnet effect. Wiggle and glow never replace an element's own CSS animations (glow is a ring drawn on top), so they are safe on anything.
- Safety: BG.enterFullscreen(), BG.lockKeys()
- Parent: BG.parentPanel({ extraSettings }) opened by typing "parent": name, session length, voice, volume/mute, difficulty override, reset progress, new session, exit fullscreen. extraSettings items: { key, label, type: 'range'|'number'|'text'|'checkbox'|'select', min, max, step, options, value }. Read them back with BG.setting(key, default). BG.difficulty() returns the parent's override level or null for automatic.
- Timing: BG.idle(seconds, callback), BG.sessionTimer(minutes, onEnd)
- Storage: BG.save(gameId, data) (merges), BG.load(gameId), BG.awardSticker(gameId), BG.name()
- Navigation: BG.homeButton() adds the Home button linking to ../index.html
- On-screen keyboard: BG.keyboard(containerEl, { labels, classes, heightShare }) builds a staggered laptop-style keyboard and returns { keys, layout(), light(code, color), hint(code, on), clearHints(), position(code), keyChar(code) }. Use it in every game that teaches keys.
- Characters: BG.bunny(containerEl) draws the friendly bunny (220 x 320 drawing) and returns { say(text), act('hop' | 'think') }. Peep the chick is the idle helper used by BG.buddySay.

## Parent-friendliness
- Code is clean and commented. Settings (colors, letters, her name, word lists) sit in a config block at the top of each game's main js file so I can edit them.
- Her name is stored once in localStorage ("babygames_name") and set in the parent panel.

## How to respond
1. First confirm your plan in 5 bullets.
2. Then output every file with its full relative path as a heading (e.g. SHARKGAME\index.html), complete and ready to save.
3. List any new image I must supply in gameimages\ or the game's assets\ folder, with exact filenames and sizes.
4. If a change is needed in games.js, show the one line to add.
