// Shot calls and house reading, shared by the player's preset buttons
// and the rival AI. A "plan" is { call, angle, power, target, feasible,
// label } — the delivery that a skip would call for that shot.

import {
  SHEET, STONE_R, distanceToTee, expectedDrift, inHouse, weightFor,
} from './world.js';

export const CALLS = ['draw', 'guard', 'takeout', 'freeze', 'raise', 'double'];

export function liveStones(stones) {
  return stones.filter((s) => !s.dead);
}

export function bestOf(stones, team) {
  return liveStones(stones)
    .filter((s) => s.team === team && inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))[0] || null;
}

export function shotStone(stones) {
  return liveStones(stones)
    .filter(inHouse)
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))[0] || null;
}

// Stones sitting in front of the house, between hog line and rings.
export function guardsOf(stones, team) {
  return liveStones(stones).filter(
    (s) => s.team === team && s.x > SHEET.hogX && s.x < SHEET.teeX - SHEET.houseR + 26
      && Math.abs(s.y - SHEET.centreY) < 150,
  );
}

// The guard (if any) standing in the path to `target`.
export function guardInFrontOf(stones, target) {
  if (!target) return null;
  return liveStones(stones)
    .filter((s) => s !== target && s.x < target.x - STONE_R
      && s.x > SHEET.hogX && Math.abs(s.y - target.y) < 52)
    .sort((a, b) => b.x - a.x)[0] || null;
}

// Two rival stones in the house roughly on one line from the hack: the
// front one can be driven into the back one for a double take-out.
export function findDouble(stones, team) {
  const rivals = liveStones(stones)
    .filter((s) => s.team !== team && inHouse(s))
    .sort((a, b) => a.x - b.x);
  let best = null;
  for (let i = 0; i < rivals.length; i++) {
    for (let j = i + 1; j < rivals.length; j++) {
      const front = rivals[i];
      const back = rivals[j];
      const dx = back.x - front.x;
      const dy = back.y - front.y;
      if (dx < 18) continue;
      // Line from hack through front stone, extended to back stone's x.
      const slope = (front.y - SHEET.centreY) / Math.max(1, front.x - SHEET.hackX);
      const predictedY = front.y + slope * dx;
      const miss = Math.abs(predictedY - back.y);
      if (miss < 40 && (!best || miss < best.miss)) best = { front, back, miss };
    }
  }
  return best;
}

function aimAt(targetX, targetY, power, spin) {
  const dy = targetY - expectedDrift(power, spin, targetX) - SHEET.centreY;
  return Math.atan2(dy, targetX - SHEET.hackX);
}

// Plan one called shot for `team`. `spin` is the delivery rotation the
// thrower has chosen; the angle compensates for the expected curl.
export function planCall(call, stones, team, spin) {
  const rivalBest = bestOf(stones, 1 - team);
  const ownBest = bestOf(stones, team);

  if (call === 'guard') {
    // Centre guard aligned with your shot stone if you hold it, else a
    // sentry on the centre line in front of the rings.
    const anchor = ownBest && (!rivalBest || distanceToTee(ownBest) < distanceToTee(rivalBest))
      ? ownBest : null;
    const tx = SHEET.teeX - SHEET.houseR - 80;
    const ty = anchor
      ? SHEET.centreY + (anchor.y - SHEET.centreY) * 0.72
      : SHEET.centreY;
    const power = weightFor(SHEET.hackX, tx);
    return { call, angle: aimAt(tx, ty, power, spin), power, target: anchor, feasible: true, label: anchor ? 'Centre guard, protecting shot' : 'Guard up' };
  }

  if (call === 'takeout') {
    const target = rivalBest || shotStone(stones);
    const tx = target ? target.x : SHEET.teeX;
    const ty = target ? target.y : SHEET.centreY;
    const power = weightFor(SHEET.hackX, tx, 188);
    return { call, angle: aimAt(tx - STONE_R * 0.35, ty, power, spin), power, target, feasible: Boolean(target && target.team !== team), label: target ? 'Take-out weight' : 'Take-out weight (no target yet)' };
  }

  if (call === 'freeze') {
    const target = rivalBest;
    if (!target) {
      const power = weightFor(SHEET.hackX, SHEET.teeX - STONE_R * 2.1, 22);
      return { call, angle: aimAt(SHEET.teeX - STONE_R * 2.1, SHEET.centreY, power, spin), power, target: null, feasible: false, label: 'Freeze weight (nothing to freeze to)' };
    }
    const tx = target.x - STONE_R * 2.02;
    const power = weightFor(SHEET.hackX, tx, 20);
    return { call, angle: aimAt(tx, target.y, power, spin), power, target, feasible: true, label: 'Freeze to the shot stone' };
  }

  if (call === 'raise') {
    const guards = guardsOf(stones, team)
      .sort((a, b) => Math.abs(a.y - SHEET.centreY) - Math.abs(b.y - SHEET.centreY));
    const target = guards[0] || null;
    if (!target) {
      const power = weightFor(SHEET.hackX, SHEET.teeX - 120, 130);
      return { call, angle: aimAt(SHEET.teeX - 120, SHEET.centreY, power, spin), power, target: null, feasible: false, label: 'Raise weight (no guard of yours to raise)' };
    }
    // Firm enough to promote the guard into the rings, soft enough to stay.
    const power = weightFor(SHEET.hackX, target.x, 132);
    return { call, angle: aimAt(target.x - STONE_R * 0.3, target.y, power, spin), power, target, feasible: true, label: 'Raise your guard into the house' };
  }

  if (call === 'double') {
    const dbl = findDouble(stones, team);
    if (!dbl) {
      const target = rivalBest;
      const tx = target ? target.x : SHEET.teeX;
      const ty = target ? target.y : SHEET.centreY;
      const power = weightFor(SHEET.hackX, tx, 238);
      return { call, angle: aimAt(tx - STONE_R * 0.3, ty, power, spin), power, target, feasible: false, label: 'Double weight (no double on — firm take-out)' };
    }
    const power = weightFor(SHEET.hackX, dbl.front.x, 242);
    // Aim through the front stone toward the back one.
    const throughY = dbl.front.y + (dbl.back.y - dbl.front.y) * 0.35;
    return { call, angle: aimAt(dbl.front.x - STONE_R * 0.3, throughY, power, spin), power, target: dbl.front, feasible: true, label: 'Double take-out — drive one into the other' };
  }

  // Draw: to the button, favouring the emptier side of the house.
  const inPlay = liveStones(stones).filter(inHouse);
  const top = inPlay.filter((s) => s.y < SHEET.centreY).length;
  const side = top <= inPlay.length - top ? -1 : 1;
  const tx = SHEET.teeX + 6;
  const ty = SHEET.centreY + side * 30;
  const power = weightFor(SHEET.hackX, tx);
  return { call: 'draw', angle: aimAt(tx, ty, power, spin), power, target: null, feasible: true, label: 'Draw to the button' };
}
