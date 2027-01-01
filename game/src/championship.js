// Championship ladder and career record.
//
// Three matches, three named rivals, each a step up in difficulty. The
// career record (match wins, losses, trophies) persists in localStorage;
// every access is guarded so the game still runs where storage is blocked
// (some file:// setups, private windows, the headless screenshot rig).

export const RIVALS = [
  {
    round: 'QUARTER-FINAL',
    short: 'PIPPA',
    name: 'Pippa Frost',
    club: 'Frostbite CC',
    difficulty: 'club',
    colour: '#ff6a4d',
    colourDark: '#b53a22',
    blurb: 'Cheerful, streaky, loves a guard she can hide behind.',
    quote: '“Mind the frost, love. It bites.”',
  },
  {
    round: 'SEMI-FINAL',
    short: 'VALE',
    name: 'Marcus Vale',
    club: 'Vale Royal',
    difficulty: 'pro',
    colour: '#c86bff',
    colourDark: '#7d35b8',
    blurb: 'Patient. Freezes to your shot stone and waits you out.',
    quote: '“I never chase. I let the house come to me.”',
  },
  {
    round: 'THE FINAL',
    short: 'EMBER',
    name: 'The Ember Skip',
    club: 'Reigning champion',
    difficulty: 'champion',
    colour: '#ffb02e',
    colourDark: '#b56a00',
    blurb: 'Reads the scoreboard like a script. Protects a lead, steals without the hammer.',
    quote: '“Last stone, last word. That is the whole game.”',
  },
];

export function createChampionship() {
  return { active: false, round: 0, results: [null, null, null], champion: false, eliminated: false };
}

// Record a finished championship match. Returns what happens next:
// 'advance' (next round), 'champion' (won the final) or 'eliminated'.
export function recordChampResult(champ, playerWon, score) {
  champ.results[champ.round] = { won: playerWon, score: [...score] };
  if (!playerWon) {
    champ.eliminated = true;
    champ.active = false;
    return 'eliminated';
  }
  if (champ.round >= RIVALS.length - 1) {
    champ.champion = true;
    champ.active = false;
    return 'champion';
  }
  champ.round += 1;
  return 'advance';
}

const CAREER_KEY = 'moonhouse-career-v1';

export function emptyCareer() {
  return { wins: 0, losses: 0, trophies: 0, championships: 0, finals: 0 };
}

export function loadCareer(storage) {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return emptyCareer();
    const raw = store.getItem(CAREER_KEY);
    if (!raw) return emptyCareer();
    const parsed = JSON.parse(raw);
    const career = emptyCareer();
    for (const key of Object.keys(career)) {
      const v = Number(parsed[key]);
      career[key] = Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    }
    return career;
  } catch {
    return emptyCareer();
  }
}

export function saveCareer(career, storage) {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (store) store.setItem(CAREER_KEY, JSON.stringify(career));
  } catch {
    // Storage blocked: the career simply lives for this session.
  }
  return career;
}

export function careerLine(career) {
  const parts = [`${career.wins} career win${career.wins === 1 ? '' : 's'}`];
  if (career.trophies > 0) parts.push(`${career.trophies} ${career.trophies === 1 ? 'trophy' : 'trophies'}`);
  if (career.losses > 0) parts.push(`${career.losses} lost`);
  return parts.join(' · ');
}
