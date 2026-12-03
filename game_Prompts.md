# BABYGAMES: game ideas, build status and teaching order

These are the prompts for each game. The rules every game must follow are in parent_Prompt.md.
Build one game at a time: paste the template below with one game prompt, then iterate with small asks.

## Build status

| # | Game | Folder | Skill | Status |
|---|------|--------|-------|--------|
| - | Shark Maze (Meenu's own game) | SHARKGAME | keyboard | Built. Kept exactly as it is, not refactored to the rules |
| 1 | Keyboard Fireworks | KEYBOARDFIREWORKS | keyboard | Built, rich version + scorecard (no thumbnail yet: emoji shown) |
| 2 | Letter Hunt | LETTERHUNT | letters | Built (no thumbnail yet: emoji shown) |
| 3 | Bubble Pop | BUBBLEPOP | mouse | Built, rich version + scorecard, 5 levels (no thumbnail yet: emoji shown) |
| 4 | Bunny Hop | BUNNYHOP | keyboard | Built (no thumbnail yet: emoji shown) |
| 5 | My Name Train | NAMETRAIN | letters | Built (no thumbnail yet: emoji shown) |
| 6 | Count and Press | COUNTANDPRESS | numbers | Built (no thumbnail yet: emoji shown) |
| 7 | Paint Splash | PAINTSPLASH | colors | Built (no thumbnail yet: emoji shown) |
| 8 | Animal Homes | ANIMALHOMES | animals | Built (no thumbnail yet: emoji shown) |
| 9 | Peekaboo Cards | PEEKABOO | animals | Built (no thumbnail yet: emoji shown) |
| 10 | Animal Piano | ANIMALPIANO | keyboard | Built (no thumbnail yet: emoji shown) |
| 11 | The Launcher | (index.html) | - | Built as the landing page |
| 12 | Jungle Park (Meenu's favourite real park, in 3D) | JUNGLEPARK | keyboard + mouse | Built: 3D explorer with her face, slides, swing, croc, spring riders, trampolines, track, benches, stars + scorecard; park view and "Meenu's view" (V key / eyes button); v2: rides need key presses (pop-up shows the key), merry-go-round, other children taking turns, morning/day/sunset/night with lights. Master prompt: JUNGLEPARK/JUNGLEPARK_Prompt.md. Thumbnail: gameimages/junglepark.png |

Every built game is listed in games.js with `ready: true`. A new game can be added with `ready: false` (hidden from the landing page) while it is being built; change it to `ready: true` when it is done and update this table.

## Template for building a game

```
Read parent_Prompt.md first. Build the game in the folder BABYGAMES\<FOLDERNAME>\ with index.html, style.css, js\main.js and assets\ as needed. Use ../_shared/shared.js and shared.css, and add the Home button via BG.homeButton() (or BG.init). The thumbnail will be gameimages\<foldername>.png. Then set ready: true for it in games.js.

Game: <paste a game prompt from below>
```

## Game prompts

### 1. Keyboard Fireworks (day 1: "any key works")

```
Game: "Keyboard Fireworks". Goal: she learns that pressing keys makes things happen and gets comfortable with the whole keyboard.
Any key press launches a firework or fun effect at a random spot (or a spot that depends on the key's position on the keyboard: left keys on the left, right keys on the right, top row high, bottom row low). Each letter makes a different color and musical note. Pressing a letter also shows that big letter and says its name and sound ("B! buh!"). Space makes a huge rainbow burst. Enter makes a star shower. Mouse click makes a small sparkle where she clicks. Add a faint on-screen keyboard at the bottom that lights up the key she just pressed, so she builds a mental map of the keys. No goals and no levels, just joyful cause and effect.
```

### 2. Letter Hunt (key recognition)

```
Game: "Letter Hunt". A friendly animal character (a bunny) says "Can you find the letter B? B for Bear!" and shows a giant B with a picture of the word. She must press that key. Start with only 5 letters (the letters of her name first), then unlock letters 2-3 at a time. If she presses a wrong key, say gently "that's an M! Let's find B" and glow the target on the on-screen keyboard. Correct press: the letter turns into the animal or object and does a happy dance. Use big emoji or hand-drawn SVG illustrations. Track which letters she struggles with and repeat them more often. Show uppercase letters only, since the physical keyboard is uppercase.
```

### 3. Bubble Pop (mouse control basics)

```
Game: "Bubble Pop". Big, slow, colorful bubbles float up from the bottom. She moves the mouse and clicks to pop them. Level 1: giant slow bubbles that pop when she merely hovers over them (no clicking needed). Level 2: she must click. Level 3: smaller, faster bubbles. Level 4: only pop a certain color the narrator asks for ("pop the red ones!"). Each pop makes a satisfying sound, with a number counted aloud on every 5th pop. Sometimes an animal or surprise drops out of a bubble.
```

### 4. Bunny Hop (Space bar and arrow keys)

```
Game: "Bunny Hop". A bunny sits on a path made of lily pads or stepping stones with a carrot at the end. Stage 1: every Space press makes the bunny hop forward one step with a "boing" sound. Stage 2: arrow keys move the bunny one step in that direction toward the carrot, and a big animated arrow shows which key to press. Stage 3: the bunny moves to collect 3 carrots in a small garden using all four arrows. No enemies, no timer. When she reaches the carrot the bunny celebrates and the next garden is slightly bigger.
```

### 5. My Name Train (spelling her name)

```
Game: "My Name Train". A train with empty cars, one for each letter of her name (make the name editable in the parent panel). The narrator says each letter, shows it big, and she presses the matching key to load it into the train car. When all cars are full, the train toots and rolls across the screen while the narrator spells and says her name. Later levels: Mom, Dad, and pet or family names, then simple words like CAT or DOG with a picture.
```

### 6. Count and Press (numbers 1-5, then 1-10)

```
Game: "Count and Press". Show 1-5 cute objects (apples, ducks, balloons) that bounce one by one while the narrator counts aloud. She presses the matching number key. Correct: the objects jump into a basket and a big number sparkles. Wrong: the objects re-count slowly so she hears the number again. Start with 1-3 only, then unlock up to 10. Optionally she clicks each object with the mouse to count it herself on level 2.
```

### 7. Paint Splash (mouse creativity and colors)

```
Game: "Paint Splash". A large blank canvas. The mouse is a fat paintbrush. Moving while holding the button paints (add a "just move to paint" mode for easy start). A palette of 6 big color blobs on the side. Clicking a color speaks its name. Pressing number keys 1-6 also changes color, and Space clears with a funny whoosh. Add stamps (star, heart, animal footprint), and rainbow brush mode on the R key. Add a "save" with S that downloads the picture, so I can print it. Play soft calm music.
```

### 8. Animal Homes (drag and drop)

```
Game: "Animal Homes". Three animals appear at the top (cow, fish, bird) and their homes at the bottom (barn, pond, nest). The narrator says "Help the cow go home!" She drags the animal to its home (offer click-click as an alternative: click the animal, then click the home). The animal makes its real-sounding noise (synthesized) when it arrives. Start with 2 animals and no wrong choices, then add distractors. Later levels cover shapes and colors ("put the red things in the red box").
```

### 9. Peekaboo Cards (matching with clicks)

```
Game: "Peekaboo Cards". 2, then 3, then 4 pairs of big face-down cards. Click a card and it flips with a "pop," showing an animal. Find the matching pair and they dance together and say their name. Mismatches flip back gently with no penalty. Start with the cards face up for the first level (only matching, no memory), then face down.
```

### 10. Animal Piano (key-to-sound explorer)

```
Game: "Animal Piano". Each of the letter keys is assigned an animal sound or musical note, laid out on screen like the keyboard. The matching animal pops up and makes its noise. Simple melody mode: the narrator shows 3 lit-up keys in order ("Twinkle twinkle") and she repeats them, with no failures if she doesn't.
```

### 11. The Launcher (done: this is BABYGAMES\index.html)

```
Build a "home screen" index.html that links to all my game files (listed in an array at the top). It shows big picture buttons only, no text. Fullscreen, same parent-exit rules, and a "next game" suggestion that rotates daily. Also remember what she played using localStorage and show a sticker for each game she finished.
```

### 12. Jungle Park (open-world explorer, done: BABYGAMES\JUNGLEPARK)

**Master prompt for this game: `JUNGLEPARK\JUNGLEPARK_Prompt.md`** (architecture, controls, settings, history and roadmap). Read it first to continue work on Jungle Park.

```
Game: "Jungle Park". A 3D (or semi-3D) open-world explorer of Meenu's favourite real park, Jungle Park, which is right next to a mosque. We control Meenu: a 4-year-old girl in a green shirt and blue jeans, with her face photo as the avatar (3 photos: normal, excited, sliding). She can explore the park and do everything shown in the photos: slides, swing, sit, bounce, ride. Recreate the park from the photos in ASSETSFORJUNGLEPARK\PARKIMAGES, as life-like and fun as possible:
1. Three slide sets: green (climbing wall/net, next to the swing), gray (small stairs to the top), red (only ropes on an incline to the top).
2. A faux crocodile on the floor. 3. Bouncy springy circles in the floor. 4. Seating benches. 5. A running track. 6. A nice entry arch with the logo. 7. The (nest) swing. 8. Colourful fabric shade sails.
Use the background music, happyapplause.wav and start.wav from ASSETSFORJUNGLEPARK. Make it modular and customizable: no hard-coded positions or speeds (layout and settings live in their own files).
```
Built as: `js/layout.js` (where everything stands), `js/config.js` (speeds, camera, sounds, colours, face photos), a small WebGL engine (`js/engine.js`), the park models (`js/models.js`), Meenu (`js/meenu.js`), activities (`js/activities.js`) and the game loop (`js/main.js`). It uses the provided music and wav files (an exception to the "no audio files" rule, because they were supplied for this game).

## Suggested teaching order

1. Week 1: Keyboard Fireworks and Bubble Pop with hover only
2. Week 2: Bubble Pop with clicks and Letter Hunt with her name's letters
3. Week 3: Bunny Hop and My Name Train
4. Then Count and Press, Paint Splash, Animal Homes and Peekaboo

## Tips

- Build one game per chat, then iterate with small asks ("make bubbles 30% bigger").
- Test each game yourself with random key mashing, since a 3-year-old will find every bug.
- Sit with her for the first few sessions. Co-playing matters more than the game.
- Keep sessions to 10-15 minutes, and use a physical sticker chart alongside the stickers on screen.
