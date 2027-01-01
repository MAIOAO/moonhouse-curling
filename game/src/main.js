// Moonhouse Curling — match flow, input and the game loop.
//
// Modes: quick match (Club / Pro / Champion AI) and a three-match
// championship ladder against named rivals, with bracket and trophy
// screens and a persistent career record. Every end has its own ice
// conditions; every shot is graded against its call, commentated on the
// ticker, and recorded for replay.

import { chooseShot } from './ai.js';
import { SoundKit } from './audio.js';
import {
  RIVALS, createChampionship, loadCareer, recordChampResult, saveCareer,
} from './championship.js';
import { commentaryFor } from './commentary.js';
import {
  shakeForImpact, spawnCollision, spawnConfetti, spawnFrost, updateParticles,
} from './effects.js';
import { draw, visibleButtons } from './render.js';
import { createStats, recordShot } from './stats.js';
import { planCall } from './tactics.js';
import {
  ICE, SHEET, clamp, collide, distanceToTee, inHouse, makeStone,
  setIce, speedOf, stepStone, weightFor,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundKit();
const params = new URLSearchParams(location.search);
const stagedShot = params.get('shot');

const PRESET_KEYS = { 1: 'draw', 2: 'guard', 3: 'takeout', 4: 'freeze', 5: 'raise', 6: 'double' };

const g = {
  phase: 'title',
  mode: 'quick',
  paused: false,
  help: false,
  muted: false,
  frozen: Boolean(stagedShot),
  time: 0,
  difficulty: 'club',
  rival: null,
  champ: createChampionship(),
  champOutcome: null,
  career: loadCareer(),
  stats: createStats(),
  ice: { ...ICE },
  stones: [],
  activeStone: null,
  currentTeam: 0,
  end: 1,
  endsTotal: 4,
  stonesPerEnd: 6,
  stonesLeft: [6, 6],
  score: [0, 0],
  endScores: [[], []],
  hammer: 0,
  aimAngle: 0,
  spin: 0.85,
  shotPreset: 'draw',
  presetTarget: null,
  callLabel: '',
  suggestedPower: weightFor(SHEET.hackX, SHEET.teeX),
  power: 170,
  chargeDir: 1,
  sweep: 0,
  brush: { active: false },
  particles: [],
  mouse: { x: -100, y: -100 },
  holding: false,
  aiPlan: null,
  aiTimer: 0,
  message: '',
  messageT: 0,
  banner: { title: '', sub: '' },
  hint: 'Pick a match to begin',
  tickerText: '',
  tickerX: 0,
  crowd: 0.25,
  shake: 0,
  slowmo: false,
  currentCall: 'draw',
  shotSnapshot: null,
  lastReplay: null,
  replayStones: [],
  replayTrail: [],
  replayProgress: 0,
  replayLabel: '',
  replayT: 0,
  recordTimer: 0,
  recording: null,
  matchRecorded: false,
  confettiTimer: 0,
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function showMessage(text, seconds = 2.6) {
  g.message = text;
  g.messageT = seconds;
  announce(text);
}

function setTicker(event, detail = '') {
  g.tickerText = `${commentaryFor(event, detail)}   ◆   `;
  g.tickerX = 0;
}

function backdropStones() {
  const list = [
    [0, SHEET.teeX - 12, SHEET.centreY - 8, 0.6],
    [1, SHEET.teeX + 58, SHEET.centreY + 44, 2.1],
    [0, SHEET.teeX - 96, SHEET.centreY + 62, 1.2],
    [1, SHEET.teeX - 212, SHEET.centreY - 26, 0.2],
    [0, SHEET.hackX, SHEET.centreY, 0],
  ];
  g.stones = list.map(([team, x, y, angle]) => {
    const s = makeStone(team, x, y);
    s.delivered = true;
    s.angle = angle;
    return s;
  });
  g.activeStone = g.stones[g.stones.length - 1];
}

// ---- match setup ----

function resetMatch() {
  g.score = [0, 0];
  g.endScores = [[], []];
  g.end = 1;
  g.endsTotal = 4;
  g.stats = createStats();
  g.lastReplay = null;
  g.matchRecorded = false;
  g.champOutcome = null;
  g.shake = 0;
  g.slowmo = false;
  setupEnd();
}

function newQuick(difficulty) {
  g.mode = 'quick';
  g.difficulty = difficulty;
  g.rival = null;
  g.hammer = 0;
  resetMatch();
  setTicker('welcome');
  showMessage(difficulty === 'champion' ? 'Champion AI — good luck. You will need it.'
    : difficulty === 'pro' ? 'Pro match — good curling!' : 'Good curling!');
}

function startChampionship() {
  g.mode = 'championship';
  g.champ = createChampionship();
  g.champ.active = true;
  g.career.championships += 1;
  saveCareer(g.career);
  g.rival = RIVALS[0];
  g.difficulty = g.rival.difficulty;
  g.score = [0, 0];
  g.end = 1;
  g.phase = 'bracket';
  g.hint = 'Win three matches';
  backdropStones();
  setTicker('championship');
  announce('Championship bracket. Quarter-final against Pippa Frost.');
}

function playChampMatch() {
  g.rival = RIVALS[g.champ.round];
  g.difficulty = g.rival.difficulty;
  g.hammer = g.champ.round === 1 ? 1 : 0; // semi-final: Vale starts with hammer
  resetMatch();
  setTicker('championship', `${g.rival.round}: you vs ${g.rival.name}.`);
  showMessage(`${g.rival.round} — vs ${g.rival.name}`, 3);
}

function toTitle() {
  g.phase = 'title';
  g.mode = 'quick';
  g.rival = null;
  g.paused = false;
  g.hint = 'Pick a match to begin';
  g.score = [0, 0];
  g.end = 1;
  g.stonesLeft = [6, 6];
  backdropStones();
  setTicker('welcome');
}

function chooseIce() {
  if (g.end === 1) return 'normal';
  const roll = Math.random();
  // The final is played on keen, fast ice more often than not.
  if (g.mode === 'championship' && g.champ.round === 2) {
    return roll < 0.55 ? 'fast' : roll < 0.8 ? 'normal' : 'heavy';
  }
  return roll < 0.34 ? 'fast' : roll < 0.67 ? 'normal' : 'heavy';
}

function setupEnd() {
  setIce(chooseIce());
  g.ice = { ...ICE };
  g.stones = [];
  g.particles = [];
  g.stonesLeft = [g.stonesPerEnd, g.stonesPerEnd];
  g.currentTeam = 1 - g.hammer; // hammer throws last
  setTicker(g.ice.kind === 'fast' ? 'iceFast' : g.ice.kind === 'heavy' ? 'iceHeavy' : 'iceTrue',
    `End ${g.end} of ${g.endsTotal}.`);
  startTurn();
}

function startTurn() {
  if (g.stonesLeft[0] === 0 && g.stonesLeft[1] === 0) {
    scoreEnd();
    return;
  }
  const stone = makeStone(g.currentTeam, SHEET.hackX, SHEET.centreY);
  g.stones.push(stone);
  g.activeStone = stone;
  g.sweep = 0;
  g.brush.active = false;
  g.slowmo = false;
  const lastStoneOfEnd = g.stonesLeft[0] + g.stonesLeft[1] === 1;
  if (lastStoneOfEnd) setTicker('lastStone');

  if (g.currentTeam === 0) {
    g.phase = 'aim';
    g.aimAngle = 0;
    applyPreset(g.shotPreset, true);
    g.hint = lastStoneOfEnd ? 'Last stone — make it count' : 'Hold to charge weight';
  } else {
    g.phase = 'aiAim';
    g.aiPlan = chooseShot(g, g.difficulty);
    g.aiTimer = 1.15;
    g.aimAngle = g.aiPlan.angle;
    g.spin = g.aiPlan.spin;
    g.suggestedPower = g.aiPlan.power;
    g.callLabel = g.aiPlan.label || '';
    g.hint = `${g.rival ? g.rival.name : 'Rival'} is reading the ice…`;
  }
}

function applyPreset(preset, keepAngle = false) {
  g.shotPreset = preset;
  const plan = planCall(preset, g.stones, 0, g.spin);
  g.suggestedPower = plan.power;
  g.presetTarget = plan.target;
  g.callLabel = plan.label;
  if (!keepAngle) g.aimAngle = plan.angle;
  return plan;
}

// ---- delivery, physics, settling ----

function snapshotStones() {
  return g.stones.map((s) => ({
    id: s.id, team: s.team, x: s.x, y: s.y, angle: s.angle, dead: s.dead,
  }));
}

function deliver(angle, power, spin, call) {
  const stone = g.activeStone;
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  g.currentCall = g.currentTeam === 0 ? g.shotPreset : (g.aiPlan ? g.aiPlan.call : 'draw');
  g.shotSnapshot = {
    rivalAlive: new Set(g.stones.filter((s) => !s.dead && s.team !== g.currentTeam).map((s) => s.id)),
    ownBefore: new Map(g.stones.filter((s) => s.team === g.currentTeam && s !== stone)
      .map((s) => [s.id, { inHouse: inHouse(s), dead: s.dead }])),
    targetId: g.currentTeam === 0 && g.presetTarget ? g.presetTarget.id : null,
  };
  g.recording = {
    frames: [snapshotStones()],
    activeId: stone.id,
    label: g.currentTeam === 0 ? `${g.shotPreset} call` : `${g.rival ? g.rival.short : 'rival'} shot`,
  };
  g.recordTimer = 0;
  g.stonesLeft[g.currentTeam]--;
  g.phase = 'moving';
  g.hint = g.currentTeam === 0 ? 'Hold to sweep!' : 'Sweeping…';
  sound.ensure();
  sound.release(power);
  if (call) showMessage(call, 1.8);
}

function updateMoving(dt) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let step = 0; step < steps; step++) {
    for (const stone of g.stones) {
      if (stone.dead || !stone.moving) continue;
      const sweep = stone === g.activeStone ? g.sweep : g.sweep * 0.4;
      stepStone(stone, h, sweep);
    }
    const live = g.stones.filter((s) => !s.dead);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const impact = collide(live[i], live[j]);
        if (impact > 42) {
          sound.clack(impact);
          spawnCollision(g.particles, (live[i].x + live[j].x) / 2, (live[i].y + live[j].y) / 2, impact);
          g.shake = Math.max(g.shake, shakeForImpact(impact));
          if (impact > 155) {
            g.crowd = 1;
            sound.cheer(impact > 230);
          } else if (impact > 110) {
            g.crowd = Math.max(g.crowd, 0.65);
          }
        }
      }
    }
  }

  const active = g.activeStone;
  if (active && active.moving) {
    active.trail.push({ x: active.x, y: active.y });
    if (active.trail.length > 26) active.trail.shift();
  }
  g.brush.active = Boolean(active && active.moving && g.sweep > 0.14 && active.x > SHEET.hackX + 60);
  if (g.brush.active) spawnFrost(g.particles, active.x + 52, active.y, g.sweep);
  sound.setSweep(g.brush.active ? g.sweep : 0);

  // Record the shot for replay at ~20 fps.
  if (g.recording) {
    g.recordTimer += dt;
    if (g.recordTimer >= 0.05) {
      g.recordTimer = 0;
      g.recording.frames.push(snapshotStones());
      if (g.recording.frames.length > 320) g.recording.frames.shift();
    }
  }

  if (!g.stones.some((s) => !s.dead && s.moving)) settleShot();
}

function settleShot() {
  const stone = g.activeStone;
  g.brush.active = false;
  g.slowmo = false;
  sound.setSweep(0);
  const snap = g.shotSnapshot || { rivalAlive: new Set(), ownBefore: new Map(), targetId: null };
  let hogged = false;
  if (stone && !stone.dead && !stone.crossedHog && !stone.touchedStone) {
    stone.dead = true;
    hogged = true;
  }
  const rivalRemoved = g.stones.filter(
    (s) => s.team !== g.currentTeam && s.dead && snap.rivalAlive.has(s.id),
  ).length;
  const ownPromoted = g.stones.some((s) => {
    const before = snap.ownBefore.get(s.id);
    return before && !before.inHouse && !s.dead && inHouse(s);
  });
  const target = snap.targetId ? g.stones.find((s) => s.id === snap.targetId) : null;
  const frozen = Boolean(stone && target && !stone.dead && !target.dead
    && Math.hypot(stone.x - target.x, stone.y - target.y) < 52);
  const guardZone = Boolean(stone && !stone.dead && stone.x > SHEET.hogX
    && stone.x < SHEET.teeX - SHEET.houseR + 30 && Math.abs(stone.y - SHEET.centreY) < 150);
  const dist = stone ? distanceToTee(stone) : 999;
  const inH = Boolean(stone && !stone.dead && inHouse(stone));

  if (g.currentTeam === 0) {
    recordShot(g.stats, {
      call: g.currentCall, inHouse: inH, guardZone, distToTee: dist,
      rivalRemoved, ownPromoted, frozen, hogged, dead: Boolean(stone && stone.dead),
    });
  }

  // Message, commentary and crowd reaction, graded like a broadcast.
  let note = '';
  let event = 'drawMade';
  if (hogged) {
    note = 'Short of the hog line — stone removed.';
    event = 'hogged';
  } else if (rivalRemoved >= 2) {
    note = g.currentTeam === 0 ? 'DOUBLE TAKE-OUT!' : 'Rival clears two!';
    event = 'double';
    g.crowd = 1;
    sound.cheer(true);
  } else if (inH && dist < 34) {
    note = g.currentTeam === 0 ? 'On the button. Beautiful.' : `${g.rival ? g.rival.name : 'Rival'} sits on the button.`;
    event = g.currentTeam === 0 ? 'button' : 'rivalGood';
    g.crowd = Math.max(g.crowd, 0.9);
  } else if (rivalRemoved === 1) {
    note = g.currentTeam === 0 ? (inH ? 'Take-out, and it stays!' : 'Take-out!') : 'Rival takes one out.';
    event = g.currentTeam === 0 ? 'takeout' : 'rivalGood';
    g.crowd = Math.max(g.crowd, 0.8);
  } else if (ownPromoted) {
    note = g.currentTeam === 0 ? 'Raised into the house!' : 'Rival raises the guard in.';
    event = 'raise';
    g.crowd = Math.max(g.crowd, 0.75);
  } else if (frozen) {
    note = 'Frozen right onto it.';
    event = 'freeze';
  } else if (inH) {
    note = g.currentTeam === 0 ? 'Drawn into the house.' : 'Rival draws in.';
    event = g.currentTeam === 0 ? 'drawMade' : 'rivalGood';
  } else if (stone && stone.dead) {
    note = g.currentTeam === 0 ? 'Through the house — too much weight.' : 'Rival slides through.';
    event = g.currentTeam === 0 ? 'through' : 'rivalMiss';
  } else {
    note = g.currentTeam === 0 ? 'Guard is up.' : 'Rival guards the house.';
    event = 'guard';
  }
  showMessage(note);
  setTicker(event, `Score ${g.score[0]}–${g.score[1]}, end ${g.end}.`);
  if (g.currentTeam === 0) sound.chime(rivalRemoved > 0 || inH);

  if (g.recording && g.recording.frames.length > 8) {
    g.recording.frames.push(snapshotStones());
    g.lastReplay = g.recording;
  }
  g.recording = null;
  g.activeStone = null;
  if (g.stonesLeft[0] === 0 && g.stonesLeft[1] === 0) {
    scoreEnd();
  } else {
    g.currentTeam = 1 - g.currentTeam;
    startTurn();
  }
}

function scoreEnd() {
  const inPlay = g.stones
    .filter((s) => !s.dead && inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b));
  let scorer = -1;
  let points = 0;
  if (inPlay.length > 0) {
    scorer = inPlay[0].team;
    const rivalBest = inPlay.find((s) => s.team !== scorer);
    const limit = rivalBest ? distanceToTee(rivalBest) : Infinity;
    points = inPlay.filter((s) => s.team === scorer && distanceToTee(s) < limit).length;
  }
  g.endScores[0].push(scorer === 0 ? points : 0);
  g.endScores[1].push(scorer === 1 ? points : 0);
  if (scorer >= 0) {
    g.score[scorer] += points;
    g.hammer = 1 - scorer;
  }
  g.crowd = Math.max(g.crowd, scorer === 0 ? 0.95 : 0.55);
  if (scorer === 0) sound.cheer(points >= 2);

  const tied = g.score[0] === g.score[1];
  const matchDone = g.end >= g.endsTotal && !tied;
  if (g.end >= g.endsTotal && tied) g.endsTotal++; // extra end

  if (matchDone) {
    const winner = g.score[0] > g.score[1] ? 0 : 1;
    if (!g.matchRecorded) {
      g.matchRecorded = true;
      if (winner === 0) g.career.wins += 1;
      else g.career.losses += 1;
      if (g.mode === 'championship') {
        if (g.champ.round === RIVALS.length - 1) g.career.finals += 1;
        g.champOutcome = recordChampResult(g.champ, winner === 0, g.score);
        if (g.champOutcome === 'champion') g.career.trophies += 1;
      }
      saveCareer(g.career);
    }
    const rivalName = g.rival ? g.rival.name : 'EMBER';
    g.banner = {
      title: winner === 0 ? 'MOON WINS' : `${(g.rival ? g.rival.short : 'EMBER')} WINS`,
      sub: g.mode === 'championship'
        ? (winner === 0
          ? `You beat ${rivalName} ${g.score[0]}–${g.score[1]} in the ${g.rival.round.toLowerCase()}.`
          : `${rivalName} takes it ${g.score[1]}–${g.score[0]}. The run ends in the ${g.rival.round.toLowerCase()}.`)
        : (winner === 0
          ? `You take the match ${g.score[0]}–${g.score[1]}. The house is yours.`
          : `Rival takes it ${g.score[1]}–${g.score[0]}. Run it back?`),
    };
    g.phase = 'matchEnd';
    sound.chime(winner === 0);
    setTicker(winner === 0 ? 'drawMade' : 'rivalGood',
      `Final score ${g.score[0]}–${g.score[1]}.`);
  } else {
    g.banner = {
      title: scorer === -1 ? `END ${g.end} — BLANK` : `END ${g.end} — ${scorer === 0 ? 'MOON' : (g.rival ? g.rival.short : 'EMBER')} +${points}`,
      sub: scorer === -1
        ? 'No score. The hammer stays where it is.'
        : `${g.hammer === 0 ? 'MOON' : (g.rival ? g.rival.short : 'EMBER')} holds the hammer for end ${g.end + 1}.`,
    };
    g.phase = 'endBanner';
    setTicker(scorer === -1 ? 'blank' : 'endScore',
      `Moon ${g.score[0]}, ${g.rival ? g.rival.short : 'Ember'} ${g.score[1]}.`);
  }
  g.hint = '';
  g.callLabel = '';
  announce(`${g.banner.title}. ${g.banner.sub}`);
}

function advanceEnd() {
  g.end++;
  setupEnd();
}

function continueAfterMatch() {
  g.hint = '';
  if (g.champOutcome === 'champion') {
    g.phase = 'trophy';
    g.hint = '';
    g.crowd = 1;
    g.banner.sub = `You beat ${g.rival.name} ${g.score[0]}–${g.score[1]} in the final.`;
    spawnConfetti(g.particles, 1280, 150);
    sound.fanfare();
    setTicker('trophy');
    announce('Champions of the Moonhouse.');
  } else if (g.champOutcome === 'eliminated') {
    g.phase = 'champOut';
    setTicker('eliminated');
  } else {
    g.rival = RIVALS[g.champ.round];
    g.difficulty = g.rival.difficulty;
    g.phase = 'bracket';
    g.hint = 'Win to advance';
    backdropStones();
    setTicker('championship', `Next: ${g.rival.round} vs ${g.rival.name}.`);
  }
}

// ---- replay ----

function startReplay() {
  if (g.phase !== 'aim' || !g.lastReplay) return;
  g.phase = 'replay';
  g.replayT = 0;
  g.replayLabel = g.lastReplay.label;
  g.replayProgress = 0;
  g.replayStones = g.lastReplay.frames[0];
  g.replayTrail = [];
  announce('Replaying the last shot. Click to return.');
}

function exitReplay() {
  if (g.phase !== 'replay') return;
  g.phase = 'aim';
  g.hint = 'Hold to charge weight';
}

function updateReplay(dt) {
  const frames = g.lastReplay.frames;
  g.replayT += dt * 1.15;
  const idx = Math.min(frames.length - 1, Math.floor(g.replayT / 0.05));
  g.replayProgress = frames.length <= 1 ? 1 : idx / (frames.length - 1);
  g.replayStones = frames[idx];
  g.replayTrail = frames.slice(0, idx + 1)
    .map((f) => f.find((s) => s.id === g.lastReplay.activeId))
    .filter(Boolean)
    .map((s) => ({ x: s.x, y: s.y }));
  if (idx >= frames.length - 1 && g.replayT > frames.length * 0.05 + 0.7) exitReplay();
}

// ---- main update ----

function update(dt) {
  g.time += dt;
  if (!g.frozen) {
    g.tickerX += dt * 74;
    g.crowd = Math.max(0.22, g.crowd - dt * 0.16);
    g.shake = Math.max(0, g.shake - dt * 26);
  }
  if (g.messageT > 0 && !g.frozen) g.messageT -= dt;
  if (!g.frozen || g.phase === 'trophy') g.particles = updateParticles(g.particles, dt);
  if (g.phase === 'trophy') {
    g.confettiTimer -= dt;
    if (g.confettiTimer <= 0) {
      g.confettiTimer = 0.32;
      spawnConfetti(g.particles, 1280, 42);
    }
  }
  if (g.paused || g.help || g.frozen) return;

  if (g.phase === 'charge') {
    g.power += g.chargeDir * 300 * dt;
    if (g.power >= 600) { g.power = 600; g.chargeDir = -1; }
    if (g.power <= 170) { g.power = 170; g.chargeDir = 1; }
  } else if (g.phase === 'aiAim') {
    g.aiTimer -= dt;
    if (g.aiTimer <= 0 && g.aiPlan) {
      deliver(g.aiPlan.angle, g.aiPlan.power, g.aiPlan.spin, g.aiPlan.label);
    }
  } else if (g.phase === 'replay') {
    updateReplay(dt);
  } else if (g.phase === 'moving') {
    const wantsSweep = g.currentTeam === 0
      ? g.holding
      : g.activeStone && speedOf(g.activeStone) < 240 && g.activeStone.x < SHEET.teeX;
    g.sweep = clamp(g.sweep + (wantsSweep ? dt * 2.6 : -dt * 3.4), 0, 1);
    // Slow motion for the final stone of the end as it reaches the house.
    const lastStone = g.stonesLeft[0] + g.stonesLeft[1] === 0;
    const active = g.activeStone;
    g.slowmo = Boolean(lastStone && active && !active.dead
      && active.x > SHEET.hogX - 60 && speedOf(active) > 24 && speedOf(active) < 300);
    updateMoving(dt * (g.slowmo ? 0.38 : 1));
  }
}

// ---- staged scenes for screenshots (real renders, frozen state) ----

function stageStones(list) {
  g.stones = list.map(([team, x, y, angle]) => {
    const s = makeStone(team, x, y);
    s.delivered = true;
    s.angle = angle || 0;
    return s;
  });
}

function stageCommon() {
  g.career = { wins: 7, losses: 3, trophies: 1, championships: 3, finals: 1 };
  g.stats = {
    shots: 11, made: 8, draws: 5, drawsMade: 4, takeouts: 3, takeoutsMade: 3,
    guards: 3, guardsMade: 2, freezes: 1, raises: 0, doubles: 1, button: 2, hogged: 0,
  };
  g.crowd = 0.7;
}

function stageShot(name) {
  stageCommon();
  if (name === 'cover' || name === 'bracket') {
    g.mode = 'championship';
    g.champ = createChampionship();
    g.champ.active = true;
    g.champ.round = 1;
    g.champ.results = [{ won: true, score: [5, 3] }, null, null];
    g.rival = RIVALS[1];
    g.difficulty = 'pro';
    g.score = [0, 0];
    g.end = 1;
    g.phase = 'bracket';
    backdropStones();
    g.hint = 'Win to advance';
    setTicker('championship', 'Semi-final: you vs Marcus Vale.');
  } else if (name === 'aim') {
    g.mode = 'championship';
    g.champ.round = 1;
    g.champ.results = [{ won: true, score: [5, 3] }, null, null];
    g.rival = RIVALS[1];
    g.difficulty = 'pro';
    g.score = [3, 2];
    g.end = 3;
    g.hammer = 0;
    g.stonesLeft = [2, 3];
    g.endScores = [[2, 1], [0, 2]];
    setIce('fast');
    g.ice = { ...ICE };
    g.phase = 'aim';
    g.currentTeam = 0;
    g.spin = 0.85;
    stageStones([
      [1, SHEET.teeX - 70, SHEET.centreY - 10, 1.4],
      [1, SHEET.teeX + 36, SHEET.centreY + 18, 0.4],
      [0, SHEET.teeX + 78, SHEET.centreY - 58, 2.6],
      [0, 820, SHEET.centreY - 34, 0.9],
      [0, SHEET.hackX, SHEET.centreY, 0],
    ]);
    g.activeStone = g.stones[g.stones.length - 1];
    g.lastReplay = { frames: [snapshotStones()], activeId: g.activeStone.id, label: 'take-out call' };
    applyPreset('double');
    g.hint = 'Hold to charge weight';
    setTicker('double', 'Moon leads Vale 3–2 in the semi-final, fast ice this end.');
    g.tickerX = 0;
    showMessage('Double called — drive one into the other', 99);
  } else if (name === 'sweep') {
    g.mode = 'championship';
    g.champ.round = 2;
    g.rival = RIVALS[2];
    g.difficulty = 'champion';
    g.score = [4, 4];
    g.end = 4;
    g.hammer = 0;
    g.stonesLeft = [0, 0];
    g.endScores = [[2, 0, 2], [0, 3, 1]];
    setIce('fast');
    g.ice = { ...ICE };
    g.phase = 'moving';
    g.currentTeam = 0;
    stageStones([
      [1, SHEET.teeX - 10, SHEET.centreY - 30, 1.1],
      [0, SHEET.teeX + 66, SHEET.centreY + 58, 2.4],
      [1, 852, SHEET.centreY - 18, 0.8],
      [0, 806, SHEET.centreY - 22, 0.9],
    ]);
    const active = g.stones[g.stones.length - 1];
    active.moving = true;
    active.vx = 255;
    active.spin = 0.85;
    active.trail = Array.from({ length: 22 }, (_, i) => ({
      x: 806 - (22 - i) * 17,
      y: SHEET.centreY - 22 + (22 - i) * 1.15,
    }));
    g.activeStone = active;
    g.sweep = 0.96;
    g.brush.active = true;
    g.slowmo = true;
    g.shake = 4.5;
    g.crowd = 1;
    g.hint = 'Hold to sweep!';
    g.callLabel = 'Last stone — sweep! Sweep!';
    spawnCollision(g.particles, 884, SHEET.centreY - 38, 260, () => 0.42);
    for (let i = 0; i < 30; i++) {
      spawnFrost(g.particles, 796 - i * 8, SHEET.centreY - 24 + Math.sin(i * 1.7) * 16, 1, () => (i % 7) / 7);
    }
    setTicker('lastStone', 'Tied 4–4 in the final. The trophy rides on this stone.');
    g.tickerX = 0;
    showMessage('Sweep! Sweep! Hold the line…', 99);
  } else if (name === 'score' || name === 'trophy') {
    g.mode = 'championship';
    g.champ.round = 2;
    g.champ.champion = true;
    g.champ.results = [
      { won: true, score: [5, 3] },
      { won: true, score: [4, 3] },
      { won: true, score: [6, 4] },
    ];
    g.rival = RIVALS[2];
    g.difficulty = 'champion';
    g.score = [6, 4];
    g.end = 4;
    g.endScores = [[2, 0, 2, 2], [0, 3, 1, 0]];
    g.stonesLeft = [0, 0];
    g.career = { wins: 9, losses: 3, trophies: 2, championships: 3, finals: 2 };
    g.banner = {
      title: 'CHAMPIONS',
      sub: 'You beat The Ember Skip 6–4 in the final.',
    };
    g.phase = 'trophy';
    g.hint = '';
    g.crowd = 1;
    stageStones([
      [0, SHEET.teeX - 14, SHEET.centreY - 6, 0.7],
      [0, SHEET.teeX + 52, SHEET.centreY + 40, 1.9],
      [1, SHEET.teeX - 88, SHEET.centreY + 66, 2.8],
    ]);
    g.activeStone = null;
    spawnConfetti(g.particles, 1280, 170, () => 0.37);
    setTicker('trophy');
  }
}

// ---- input ----

function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

function buttonAt(x, y) {
  return visibleButtons(g).find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}

function pressButton(id) {
  sound.ensure();
  sound.click();
  if (id === 'championship') startChampionship();
  else if (id === 'club' || id === 'pro') newQuick(id);
  else if (id === 'championTier') newQuick('champion');
  else if (id === 'playMatch') playChampMatch();
  else if (id === 'continue') continueAfterMatch();
  else if (id === 'again') {
    if (g.phase === 'trophy' || g.phase === 'champOut') startChampionship();
    else newQuick(g.difficulty);
  } else if (id === 'toTitle' || id === 'menu') toTitle();
  else if (id === 'help') g.help = !g.help;
  else if (id === 'mute') g.muted = sound.toggleMute();
  else if (id === 'replay') startReplay();
  else if (['draw', 'guard', 'takeout', 'freeze', 'raise', 'double'].includes(id) && g.phase === 'aim') {
    const plan = applyPreset(id);
    showMessage(plan.label, 1.6);
  } else if (id === 'spinL') { g.spin = -0.85; applyPreset(g.shotPreset, true); }
  else if (id === 'spin0') { g.spin = 0; applyPreset(g.shotPreset, true); }
  else if (id === 'spinR') { g.spin = 0.85; applyPreset(g.shotPreset, true); }
}

canvas.addEventListener('pointermove', (event) => {
  g.mouse = toGameCoords(event);
  if (g.phase === 'aim' && !g.paused && !g.help) {
    const dx = Math.max(120, g.mouse.x - SHEET.hackX);
    g.aimAngle = clamp(Math.atan2(g.mouse.y - SHEET.centreY, dx), -0.24, 0.24);
  }
});

canvas.addEventListener('pointerdown', (event) => {
  sound.ensure();
  const p = toGameCoords(event);
  g.mouse = p;
  if (g.help) { g.help = false; return; }
  if (g.phase === 'replay') { exitReplay(); return; }
  const btn = buttonAt(p.x, p.y);
  if (btn) { pressButton(btn.id); return; }
  if (g.phase === 'endBanner') { advanceEnd(); return; }
  g.holding = true;
  if (g.phase === 'aim' && !g.paused) {
    g.phase = 'charge';
    g.power = 170;
    g.chargeDir = 1;
  }
});

window.addEventListener('pointerup', () => {
  const wasHolding = g.holding;
  g.holding = false;
  if (wasHolding && g.phase === 'charge') deliver(g.aimAngle, g.power, g.spin, null);
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') event.preventDefault();
  sound.ensure();
  if (key === 'h') g.help = !g.help;
  else if (key === 'm') g.muted = sound.toggleMute();
  else if (key === 'v') {
    if (g.phase === 'replay') exitReplay();
    else startReplay();
  } else if (key === 'p' || (key === 'escape' && g.phase !== 'replay')) g.paused = !g.paused;
  else if (key === 'escape' && g.phase === 'replay') exitReplay();
  else if (key === 'r' && !['title', 'bracket'].includes(g.phase)) {
    if (g.mode === 'championship') playChampMatch();
    else newQuick(g.difficulty);
  } else if (key === 'enter') {
    if (g.phase === 'title') startChampionship();
    else if (g.phase === 'bracket') playChampMatch();
    else if (g.phase === 'endBanner') advanceEnd();
    else if (g.phase === 'matchEnd') {
      if (g.mode === 'championship') continueAfterMatch();
      else newQuick(g.difficulty);
    } else if (g.phase === 'trophy' || g.phase === 'champOut') startChampionship();
  } else if (g.phase === 'aim') {
    if (PRESET_KEYS[key]) {
      const plan = applyPreset(PRESET_KEYS[key]);
      showMessage(plan.label, 1.6);
    } else if (key === 'q') { g.spin = -0.85; applyPreset(g.shotPreset, true); }
    else if (key === 'e') { g.spin = 0.85; applyPreset(g.shotPreset, true); }
    else if (key === 'arrowleft') g.aimAngle = clamp(g.aimAngle - 0.0035, -0.24, 0.24);
    else if (key === 'arrowright') g.aimAngle = clamp(g.aimAngle + 0.0035, -0.24, 0.24);
    else if (key === 'arrowup') g.suggestedPower = clamp(g.suggestedPower + 8, 170, 600);
    else if (key === 'arrowdown') g.suggestedPower = clamp(g.suggestedPower - 8, 170, 600);
    else if (key === ' ' && !event.repeat) {
      g.holding = true;
      g.phase = 'charge';
      g.power = 170;
      g.chargeDir = 1;
    }
  } else if (key === ' ' && !event.repeat) {
    g.holding = true;
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key !== ' ') return;
  const wasHolding = g.holding;
  g.holding = false;
  if (wasHolding && g.phase === 'charge') deliver(g.aimAngle, g.power, g.spin, null);
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(720 * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

backdropStones();
setTicker('welcome');
if (stagedShot) stageShot(stagedShot);
g.hint = g.phase === 'title' ? 'Pick a match to begin' : g.hint;

// Small hook for headless verification; harmless in normal play.
window.__moonhouse = {
  state: () => ({
    phase: g.phase,
    mode: g.mode,
    difficulty: g.difficulty,
    score: [...g.score],
    stones: g.stones.filter((s) => !s.dead).length,
    end: g.end,
    ice: g.ice.kind,
    champRound: g.champ.round,
    champResults: g.champ.results.map((r) => (r ? (r.won ? 'won' : 'lost') : null)),
    career: { ...g.career },
    statsShots: g.stats.shots,
    hasReplay: Boolean(g.lastReplay),
    slowmo: g.slowmo,
  }),
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(ctx, g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
