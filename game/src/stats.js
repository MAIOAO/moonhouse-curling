// Match statistics: what was called, and whether it came off.
//
// A shot is judged against its call, the way a skip would grade it:
// a draw succeeds in the house, a guard in front of it, a take-out when
// a rival stone leaves play, a freeze touching the target, a raise when
// your own guard is promoted into the house, a double when two go.

export function createStats() {
  return {
    shots: 0,
    made: 0,
    draws: 0,
    drawsMade: 0,
    takeouts: 0,
    takeoutsMade: 0,
    guards: 0,
    guardsMade: 0,
    freezes: 0,
    raises: 0,
    doubles: 0,
    button: 0,
    hogged: 0,
  };
}

// outcome: { call, inHouse, guardZone, distToTee, rivalRemoved,
//            ownPromoted, frozen, hogged, dead }
export function recordShot(stats, outcome) {
  stats.shots += 1;
  if (outcome.hogged) stats.hogged += 1;
  if (outcome.inHouse && outcome.distToTee < 34) stats.button += 1;

  let made = false;
  switch (outcome.call) {
    case 'takeout':
      stats.takeouts += 1;
      made = outcome.rivalRemoved >= 1;
      if (made) stats.takeoutsMade += 1;
      if (outcome.rivalRemoved >= 2) stats.doubles += 1;
      break;
    case 'double':
      stats.takeouts += 1;
      made = outcome.rivalRemoved >= 2;
      if (outcome.rivalRemoved >= 1) stats.takeoutsMade += 1;
      if (made) stats.doubles += 1;
      break;
    case 'guard':
      stats.guards += 1;
      made = Boolean(outcome.guardZone) && !outcome.dead;
      if (made) stats.guardsMade += 1;
      break;
    case 'freeze':
      stats.freezes += 1;
      made = Boolean(outcome.frozen) || (outcome.inHouse && outcome.distToTee < 90);
      break;
    case 'raise':
      stats.raises += 1;
      made = Boolean(outcome.ownPromoted) || outcome.rivalRemoved >= 1;
      break;
    case 'draw':
    default:
      stats.draws += 1;
      made = Boolean(outcome.inHouse) && !outcome.dead;
      if (made) stats.drawsMade += 1;
      break;
  }
  if (made) stats.made += 1;
  return made;
}

export function accuracy(stats) {
  return stats.shots === 0 ? null : Math.round((stats.made / stats.shots) * 100);
}

export function statsRows(stats) {
  const acc = accuracy(stats);
  return [
    ['Accuracy', acc === null ? '—' : `${acc}%`],
    ['Draws in', `${stats.drawsMade}/${stats.draws}`],
    ['Take-outs', `${stats.takeoutsMade}/${stats.takeouts}`],
    ['Guards up', `${stats.guardsMade}/${stats.guards}`],
    ['On button', String(stats.button)],
    ['Doubles', String(stats.doubles)],
  ];
}
