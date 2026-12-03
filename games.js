/* ==========================================================================
   BABYGAMES: list of games shown on the landing page (index.html).
   Order here = order on screen. Game ideas and build status: game_Prompts.md

   id     : short lowercase name
   folder : the game's folder, so the game opens at BABYGAMES\<folder>\index.html
   title  : spoken aloud when she picks the game
   image  : thumbnail in gameimages\ (lowercase folder name + .png)
   skill  : what it practises: 'mouse', 'keyboard', 'letters', 'numbers', 'colors', 'shapes', 'animals'
   emoji, color : the picture shown instead if the image file is missing
   ready  : false hides a planned game that isn't built yet. Change it to true once its folder exists.
   ========================================================================== */
const GAMES = [
  { id: 'sharkgame',         folder: 'SHARKGAME',         title: 'Shark Maze',         image: 'gameimages/sharkgame.png',         skill: 'keyboard', emoji: '🦈', color: '#4cc3f5', ready: true },
  { id: 'junglepark',        folder: 'JUNGLEPARK',        title: 'Jungle Park',        image: 'gameimages/junglepark.png',        skill: 'keyboard', emoji: '🌴', color: '#2e9e5b', ready: true },
  { id: 'keyboardfireworks', folder: 'KEYBOARDFIREWORKS', title: 'Keyboard Fireworks', image: 'gameimages/keyboardfireworks.png', skill: 'keyboard', emoji: '🎆', color: '#8338ec', ready: true },
  { id: 'bubblepop',         folder: 'BUBBLEPOP',         title: 'Bubble Pop',         image: 'gameimages/bubblepop.png',         skill: 'mouse',    emoji: '🫧', color: '#3a86ff', ready: true },
  { id: 'letterhunt',        folder: 'LETTERHUNT',        title: 'Letter Hunt',        image: 'gameimages/letterhunt.png',        skill: 'letters',  emoji: '🐰', color: '#ff70a6', ready: true },
  { id: 'bunnyhop',          folder: 'BUNNYHOP',          title: 'Bunny Hop',          image: 'gameimages/bunnyhop.png',          skill: 'keyboard', emoji: '🥕', color: '#06d6a0', ready: true },
  { id: 'nametrain',         folder: 'NAMETRAIN',         title: 'My Name Train',      image: 'gameimages/nametrain.png',         skill: 'letters',  emoji: '🚂', color: '#fb5607', ready: true },

  { id: 'countandpress',     folder: 'COUNTANDPRESS',     title: 'Count and Press',    image: 'gameimages/countandpress.png',     skill: 'numbers',  emoji: '🍎', color: '#ffb703', ready: true },
  { id: 'paintsplash',       folder: 'PAINTSPLASH',       title: 'Paint Splash',       image: 'gameimages/paintsplash.png',       skill: 'colors',   emoji: '🎨', color: '#ff4d6d', ready: true },

  { id: 'animalhomes',       folder: 'ANIMALHOMES',       title: 'Animal Homes',       image: 'gameimages/animalhomes.png',       skill: 'animals',  emoji: '🐮', color: '#06d6a0', ready: true },
  { id: 'peekaboo',          folder: 'PEEKABOO',          title: 'Peekaboo Cards',     image: 'gameimages/peekaboo.png',          skill: 'animals',  emoji: '🙈', color: '#9b5de5', ready: true },
  { id: 'animalpiano',       folder: 'ANIMALPIANO',       title: 'Animal Piano',       image: 'gameimages/animalpiano.png',       skill: 'keyboard', emoji: '🎹', color: '#3a86ff', ready: true },

  // New games go here. Use ready: false while a game is still being built.
];
