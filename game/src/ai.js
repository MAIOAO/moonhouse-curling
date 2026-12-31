// Rival shot selection. The AI reads the house the way a skip would:
// take out the shot stone when it can, guard a lead, otherwise draw.

import { SHEET, STONE_R, distanceToTee, inHouse, weightFor } from './world.js';

// Rough lateral drift a spinning stone picks up on the way to the house;
// the AI (and the aim assist) aim off by this much to compensate.
export function expectedDrift(power, spin) {
  const travel = power / 54; // seconds, roughly, until it stops
  return spin * Math.min(88, 13 * travel);
}

function aimAt(targetX, targetY, power, spin) {
  const drift = expectedDrift(power, spin);
  const dx = targetX - SHEET.hackX;
  const dy = targetY - drift - SHEET.centreY;
  return Math.atan2(dy, dx);
}

function gaussian(rand) {
  return (rand() + rand() + rand() - 1.5) / 1.5; // -1..1, centre-weighted
}

// state: { stones, end, endsTotal, score:[a,b], stonesLeft:[a,b], hammer }
// Returns { angle, power, spin, call } for the rival (team 1).
export function chooseShot(state, difficulty = 'club', rand = Math.random) {
  const err = difficulty === 'pro' ? 0.45 : 1;
  const live = state.stones.filter((s) => !s.dead);
  const mine = live.filter((s) => s.team === 1);
  const theirs = live.filter((s) => s.team === 0);
  const inPlay = live.filter(inHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  const shotStone = inPlay[0] || null;
  const myBest = mine.filter(inHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const theirBest = theirs.filter(inHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const lastStone = state.stonesLeft[1] === 1;
  const spin = rand() < 0.5 ? -0.8 : 0.8;

  let plan = null;

  // 1) Opponent sits shot and the stone is reachable: take it out.
  //    Prefer a hit that also rolls our stone toward the button.
  if (shotStone && shotStone.team === 0 && distanceToTee(shotStone) < 150) {
    const arrival = lastStone ? 150 : 185;
    const power = weightFor(SHEET.hackX, shotStone.x, arrival);
    plan = {
      angle: aimAt(shotStone.x - STONE_R * 0.4, shotStone.y, power, spin),
      power,
      spin,
      call: 'Take-out!',
    };
  }

  // 2) We are shot with stones to spare: put a guard in front of the house.
  if (!plan && shotStone && shotStone.team === 1 && !lastStone && rand() < 0.75) {
    const guardX = SHEET.teeX - SHEET.houseR - 78;
    const guardY = SHEET.centreY + (shotStone.y - SHEET.centreY) * 0.55;
    const power = weightFor(SHEET.hackX, guardX, 0);
    plan = { angle: aimAt(guardX, guardY, power, spin), power, spin, call: 'Guard up.' };
  }

  // 3) Their stone is buried behind a guard: draw around it, freeze on it.
  if (!plan && theirBest && myBest === undefined && rand() < 0.5) {
    const tx = theirBest.x - STONE_R * 2.05;
    const ty = theirBest.y;
    const power = weightFor(SHEET.hackX, tx, 26);
    plan = { angle: aimAt(tx, ty, power, spin), power, spin, call: 'Freeze to it.' };
  }

  // 4) Default: draw to the button, favouring the open side of the house.
  if (!plan) {
    const crowdedTop = inPlay.filter((s) => s.y < SHEET.centreY).length;
    const crowdedBottom = inPlay.length - crowdedTop;
    const side = crowdedTop <= crowdedBottom ? -1 : 1;
    const tx = SHEET.teeX + (rand() - 0.5) * 36;
    const ty = SHEET.centreY + side * (26 + rand() * 44);
    const power = weightFor(SHEET.hackX, tx, 0);
    plan = { angle: aimAt(tx, ty, power, spin), power, spin, call: 'Draw to the house.' };
  }

  // Execution error: angle and weight wobble, smaller on Pro.
  plan.angle += gaussian(rand) * 0.011 * err;
  plan.power *= 1 + gaussian(rand) * 0.035 * err;
  plan.spin += gaussian(rand) * 0.12 * err;
  return plan;
}
