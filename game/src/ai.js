// Rival shot selection across three difficulty tiers.
//
// The AI reads the house and the scoreboard the way a skip would:
//  - Club: honest draws and take-outs, guards when ahead, loose execution.
//  - Pro: peels guards, freezes to buried stones, raises its own guard.
//  - Champion: score-aware endgame — protects a lead with centre guards,
//    steals without the hammer, chases multiples when trailing late,
//    and executes with a much steadier hand.

import { SHEET, distanceToTee, expectedDrift } from './world.js';
import {
  bestOf, findDouble, guardInFrontOf, guardsOf, planCall, shotStone,
} from './tactics.js';

export { expectedDrift };

export const DIFFICULTIES = {
  club: { id: 'club', label: 'CLUB', err: 1, smart: 0 },
  pro: { id: 'pro', label: 'PRO', err: 0.55, smart: 1 },
  champion: { id: 'champion', label: 'CHAMPION', err: 0.3, smart: 2 },
};

function gaussian(rand) {
  return (rand() + rand() + rand() - 1.5) / 1.5; // -1..1, centre-weighted
}

// state: { stones, end, endsTotal, score:[a,b], stonesLeft:[a,b], hammer }
// Returns { angle, power, spin, call, label } for the rival (team 1).
export function chooseShot(state, difficulty = 'club', rand = Math.random) {
  const tier = DIFFICULTIES[difficulty] || DIFFICULTIES.club;
  const stones = state.stones;
  const shot = shotStone(stones);
  const myBest = bestOf(stones, 1);
  const theirBest = bestOf(stones, 0);
  const lastStone = state.stonesLeft[1] === 1;
  const diff = state.score[1] - state.score[0]; // +ve: rival leads
  const endsLeft = Math.max(1, state.endsTotal - state.end + 1);
  const lastEnd = endsLeft === 1;
  const iHaveHammer = state.hammer === 1;
  const chasing = diff < 0 && (lastEnd || endsLeft <= 2);
  const protecting = diff > 0 && (lastEnd || endsLeft <= 2);
  const needSteal = lastEnd && !iHaveHammer && diff <= 0;

  let spin = rand() < 0.5 ? -0.8 : 0.8;
  let plan = null;
  const call = (name, label) => {
    plan = { ...planCall(name, stones, 1, spin), label };
  };

  // 1) A double is on and the moment wants it.
  const dbl = findDouble(stones, 1);
  if (dbl && (tier.smart >= 2 || chasing || (tier.smart >= 1 && rand() < 0.7))) {
    call('double', 'Double take-out!');
  }

  // 2) You sit shot behind your own guard: peel it, or freeze for a steal.
  if (!plan && shot && shot.team === 0) {
    const guard = guardInFrontOf(stones, shot);
    if (guard && guard.team === 0 && tier.smart >= 1) {
      if (!lastStone && (protecting || iHaveHammer || rand() < 0.55)) {
        plan = { ...planCall('takeout', stones, 1, spin), label: 'Peel the guard!' };
        plan.angle = Math.atan2(
          guard.y - expectedDrift(plan.power, spin, guard.x) - SHEET.centreY,
          guard.x - SHEET.hackX,
        );
        plan.target = guard;
      } else if (needSteal || chasing) {
        call('freeze', 'Freeze to it — steal the end.');
      }
    }
  }

  // 3) You sit shot and reachable: take it out. Hit-and-roll when a
  //    multiple is needed, firm and clean when protecting a lead.
  if (!plan && shot && shot.team === 0 && distanceToTee(shot) < 158) {
    if (chasing && diff <= -2 && !lastStone && tier.smart >= 1) {
      call('takeout', 'Hit and roll — need two.');
      plan.power *= 0.94;
    } else if (protecting || lastEnd) {
      call('takeout', 'Take-out. No heroics needed.');
      plan.power *= 1.03;
    } else {
      call('takeout', 'Take-out!');
    }
  }

  // 4) Rival sits shot: guard it, centre guard when protecting late.
  if (!plan && shot && shot.team === 1 && !lastStone) {
    const wantGuard = protecting || (tier.smart >= 2 ? rand() < 0.9 : rand() < 0.7);
    if (wantGuard) {
      const label = protecting ? 'Centre guard — protect the lead.' : 'Guard up.';
      if (tier.smart >= 1) spin = shot.y >= SHEET.centreY ? 0.8 : -0.8;
      plan = { ...planCall('guard', stones, 1, spin), label };
    }
  }

  // 5) Own guard in front and you hold shot: raise it in (pro+).
  if (!plan && tier.smart >= 1 && shot && shot.team === 0 && guardsOf(stones, 1).length > 0 && rand() < 0.65) {
    call('raise', 'Raise the guard in.');
  }

  // 6) Buried stone / steal needed: freeze onto it.
  if (!plan && theirBest && !myBest && (needSteal || chasing || rand() < 0.45)) {
    call('freeze', needSteal ? 'Freeze — playing for the steal.' : 'Freeze to it.');
  }

  // 7) Last stone, last end, hammer in hand: draw for the result.
  if (!plan && lastEnd && lastStone && iHaveHammer) {
    call('draw', diff >= 0 ? 'Draw for the win.' : 'Draw — needs to sit shot.');
  }

  // 8) Default draw; a champion curls in behind your guard.
  if (!plan) {
    const yourGuard = guardsOf(stones, 0)[0];
    if (yourGuard && tier.smart >= 2) {
      spin = yourGuard.y >= SHEET.centreY ? -0.85 : 0.85;
      call('draw', 'Draws in behind your guard.');
    } else {
      call('draw', chasing ? 'Draw — chasing the game.' : 'Draw to the house.');
    }
  }

  // Execution error: angle and weight wobble, steadier up the tiers.
  plan.angle += gaussian(rand) * 0.011 * tier.err;
  plan.power *= 1 + gaussian(rand) * 0.035 * tier.err;
  plan.spin = spin + gaussian(rand) * 0.12 * tier.err;
  return plan;
}
