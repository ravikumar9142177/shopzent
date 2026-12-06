// Games hub list.
// kind: 'prize'        = Tap Rush (game.html)
//       'arcade_prize' = Weekly Top-3 coin prize arcade game (30 / 20 / 10 coins + winner photo; play.html?g=<id>)
//       'free'         = score-only practice mini game (play.html?g=<id>)
//       'soon'         = placeholder tile, not clickable
export const GAMES = [
  { id: 'tap-rush', kind: 'prize', title: 'Tap Rush', line: 'Neon tap game. Har hafte pehle 3 winners ko 30 / 20 / 10 coins.', href: 'game.html', icon: 'assets/games/tap-rush.svg', tone: ['#7C3AED', '#06B6D4'], tag: '🏆 Weekly Coins' },
  { id: 'memory', kind: 'arcade_prize', title: 'Memory Match', line: 'Score 600+ lao! Har hafte Top 3 winners ko 30 / 20 / 10 coins + photo.', target: 600, icon_emoji: '🧠', tone: ['#EC4899', '#7C3AED'], tag: '🏆 Weekly Coins' },
  { id: 'snake', kind: 'arcade_prize', title: 'Neon Snake', line: 'Score 12+ lao! Har hafte Top 3 winners ko 30 / 20 / 10 coins + photo.', target: 12, icon_emoji: '🐍', tone: ['#22C55E', '#06B6D4'], tag: '🏆 Weekly Coins' },
  { id: 'whack', kind: 'arcade_prize', title: 'Whack-a-Mole', line: '30s me 22+ moles maaro! Har hafte Top 3 winners ko 30 / 20 / 10 coins + photo.', target: 22, icon_emoji: '🔨', tone: ['#A855F7', '#F43F5E'], tag: '🏆 Weekly Coins' },
  { id: '2048', kind: 'free', title: '2048', line: 'Tiles merge karo, 2048 tak pahuncho.', icon_emoji: '🔢', tone: ['#F97316', '#EAB308'], tag: 'Free' },
  { id: 'sky-hop', kind: 'free', title: 'Sky Hop', line: 'Tap karke udo, pipes ke beech se nikalo.', icon_emoji: '🪽', tone: ['#0EA5E9', '#6366F1'], tag: 'Free' },
];
