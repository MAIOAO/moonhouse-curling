// Moonhouse Curling — match flow, input and the game loop.

import { chooseShot, expectedDrift } from './ai.js';
import { SoundKit } from './audio.js';
import { BUTTONS, draw } from './render.js';
import {
  SHEET, TEAMS, clamp, collide, distanceToTee, inHouse, makeStone,
  speedOf, stepStone, weightFor,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundKit();
const params = new URLSearchParams(location.search);
const stagedShot = params.get('shot');

const g = {
  phase: 'title',
  paused: false,
  help: false,
  muted: false,
  frozen: Boolean(stagedShot),
  time: 0,
  difficulty: 'club',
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
  hint: '',
  deadBeforeShot: 0,
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function showMessage(text, seconds = 2.6) {
  g.message = text;
  g.messageT = seconds;
  announce(text);
}

function newMatch(difficulty) {
  g.difficulty = difficulty;
  g.score = [0, 0];
  g.endScores = [[], []];
  g.end = 1;
  g.endsTotal = 4;
  g.hammer = 0;
  setupEnd();
  showMessage(difficulty === 'pro' ? 'Pro match — good curling!' : 'Good curling!');
}

function setupEnd() {
  g.stones = [];
  g.particles = [];
  g.stonesLeft = [g.stonesPerEnd, g.stonesPerEnd];
  g.currentTeam = 1 - g.hammer; // hammer throws last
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
  g.deadBeforeShot = g.stones.filter((s) => s.dead).length;

  if (g.currentTeam === 0) {
    g.phase = 'aim';
    g.aimAngle = 0;
    applyPreset(g.shotPreset, true);
    g.hint = 'Hold to charge weight';
  } else {
    g.phase = 'aiAim';
    g.aiPlan = chooseShot(g, g.difficulty);
    g.aiTimer = 1.15;
    g.aimAngle = g.aiPlan.angle;
    g.spin = g.aiPlan.spin;
    g.suggestedPower = g.aiPlan.power;
    g.hint = 'Rival is reading the ice…';
  }
}

function bestStone(team) {
  return g.stones
    .filter((s) => !s.dead && s.team === team && s !== g.activeStone && inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
}

function applyPreset(preset, keepAngle = false) {
  g.shotPreset = preset;
  if (preset === 'guard') {
    const tx = SHEET.teeX - SHEET.houseR - 82;
    g.suggestedPower = weightFor(SHEET.hackX, tx);
    if (!keepAngle) g.aimAngle = Math.atan2(-expectedDrift(g.suggestedPower, g.spin), tx - SHEET.hackX);
  } else if (preset === 'takeout') {
    const target = bestStone(1);
    const tx = target ? target.x : SHEET.teeX;
    const ty = target ? target.y : SHEET.centreY;
    g.suggestedPower = weightFor(SHEET.hackX, tx, 185);
    if (!keepAngle) {
      g.aimAngle = Math.atan2(ty - expectedDrift(g.suggestedPower, g.spin) - SHEET.centreY, tx - SHEET.hackX);
    }
  } else {
    g.suggestedPower = weightFor(SHEET.hackX, SHEET.teeX);
    if (!keepAngle) g.aimAngle = Math.atan2(-expectedDrift(g.suggestedPower, g.spin), SHEET.teeX - SHEET.hackX);
  }
}

function deliver(angle, power, spin, call) {
  const stone = g.activeStone;
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  g.stonesLeft[g.currentTeam]--;
  g.phase = 'moving';
  g.hint = g.currentTeam === 0 ? 'Hold to sweep!' : 'Sweeping…';
  sound.ensure();
  sound.release(power);
  if (call) showMessage(call, 1.8);
}

function spawnSparks(x, y, strength) {
  const n = Math.min(22, 6 + Math.floor(strength / 16));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * strength * 0.45;
    g.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 24,
      r: 1.4 + Math.random() * 2.6,
      life: 0.55,
      maxLife: 0.55,
      colour: Math.random() < 0.4 ? '#f2b33d' : '#ffffff',
    });
  }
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
          spawnSparks((live[i].x + live[j].x) / 2, (live[i].y + live[j].y) / 2, impact);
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
  sound.setSweep(g.brush.active ? g.sweep : 0);

  if (!g.stones.some((s) => !s.dead && s.moving)) settleShot();
}

function settleShot() {
  const stone = g.activeStone;
  g.brush.active = false;
  sound.setSweep(0);
  let note = '';

  if (stone && !stone.dead && !stone.crossedHog && !stone.touchedStone) {
    stone.dead = true;
    note = 'Short of the hog line — stone removed.';
  }
  const removed = g.stones.filter((s) => s.dead).length - g.deadBeforeShot;
  const rivalRemoved = removed > 0 && g.currentTeam === 0;

  if (!note && stone && !stone.dead && inHouse(stone)) {
    const d = distanceToTee(stone);
    if (d < 34) note = g.currentTeam === 0 ? 'On the button. Beautiful.' : 'Rival sits on the button.';
    else if (removed > 0) note = g.currentTeam === 0 ? 'Take-out, and it stays!' : 'Rival clears the house.';
    else note = g.currentTeam === 0 ? 'Drawn into the house.' : 'Rival draws in.';
  } else if (!note && removed > 0) {
    note = g.currentTeam === 0 ? 'Take-out!' : 'Rival takes one out.';
  } else if (!note && stone && stone.dead) {
    note = g.currentTeam === 0 ? 'Through the house — too much weight.' : 'Rival slides through.';
  } else if (!note) {
    note = g.currentTeam === 0 ? 'Guard is up.' : 'Rival guards the house.';
  }
  showMessage(note);
  if (g.currentTeam === 0) sound.chime(rivalRemoved || (stone && !stone.dead && inHouse(stone)));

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

  const tied = g.score[0] === g.score[1];
  const matchDone = g.end >= g.endsTotal && !tied;
  if (g.end >= g.endsTotal && tied) g.endsTotal++; // extra end

  if (matchDone) {
    const winner = g.score[0] > g.score[1] ? 0 : 1;
    g.banner = {
      title: winner === 0 ? 'MOON WINS' : 'EMBER WINS',
      sub: winner === 0
        ? `You take the match ${g.score[0]}–${g.score[1]}. The house is yours.`
        : `Rival takes it ${g.score[1]}–${g.score[0]}. Run it back?`,
    };
    g.phase = 'matchEnd';
    sound.chime(winner === 0);
  } else {
    g.banner = {
      title: scorer === -1 ? `END ${g.end} — BLANK` : `END ${g.end} — ${TEAMS[scorer].name} +${points}`,
      sub: scorer === -1
        ? 'No score. The hammer stays where it is.'
        : `${TEAMS[g.hammer].name} holds the hammer for end ${g.end + 1}.`,
    };
    g.phase = 'endBanner';
  }
  g.hint = '';
  announce(`${g.banner.title}. ${g.banner.sub}`);
}

function advanceEnd() {
  g.end++;
  setupEnd();
}

function update(dt) {
  g.time += dt;
  if (g.messageT > 0) g.messageT -= dt;
  for (const p of g.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt;
    p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  if (g.paused || g.help || g.frozen) return;

  if (g.phase === 'charge') {
    g.power += g.chargeDir * 300 * dt;
    if (g.power >= 600) { g.power = 600; g.chargeDir = -1; }
    if (g.power <= 170) { g.power = 170; g.chargeDir = 1; }
  } else if (g.phase === 'aiAim') {
    g.aiTimer -= dt;
    if (g.aiTimer <= 0 && g.aiPlan) {
      deliver(g.aiPlan.angle, g.aiPlan.power, g.aiPlan.spin, g.aiPlan.call);
    }
  } else if (g.phase === 'moving') {
    const wantsSweep = g.currentTeam === 0
      ? g.holding
      : g.activeStone && speedOf(g.activeStone) < 240 && g.activeStone.x < SHEET.teeX;
    g.sweep = clamp(g.sweep + (wantsSweep ? dt * 2.6 : -dt * 3.4), 0, 1);
    updateMoving(dt);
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

function stageShot(name) {
  g.score = [3, 2];
  g.end = 3;
  g.hammer = 0;
  g.stonesLeft = [2, 3];
  g.endScores = [[2, 1], [0, 2]];
  if (name === 'cover') {
    g.phase = 'title';
    stageStones([
      [0, SHEET.teeX - 12, SHEET.centreY - 8, 0.6],
      [1, SHEET.teeX + 58, SHEET.centreY + 44, 2.1],
      [0, SHEET.teeX - 96, SHEET.centreY + 62, 1.2],
      [1, SHEET.teeX - 210, SHEET.centreY - 26, 0.2],
      [0, SHEET.hackX, SHEET.centreY, 0],
    ]);
    g.activeStone = g.stones[g.stones.length - 1];
  } else if (name === 'aim') {
    g.phase = 'aim';
    g.currentTeam = 0;
    g.spin = 0.85;
    stageStones([
      [1, SHEET.teeX - 18, SHEET.centreY + 20, 1.4],
      [0, SHEET.teeX + 74, SHEET.centreY - 52, 0.4],
      [1, SHEET.teeX - 196, SHEET.centreY - 18, 2.6],
      [0, SHEET.hackX, SHEET.centreY, 0],
    ]);
    g.activeStone = g.stones[g.stones.length - 1];
    applyPreset('takeout');
    g.hint = 'Hold to charge weight';
    showMessage('Take-out called — clear the red stone', 99);
  } else if (name === 'sweep') {
    g.phase = 'moving';
    g.currentTeam = 0;
    stageStones([
      [1, SHEET.teeX - 10, SHEET.centreY - 30, 1.1],
      [0, SHEET.teeX + 66, SHEET.centreY + 58, 2.4],
      [1, SHEET.teeX - 188, SHEET.centreY + 14, 0.8],
      [0, 612, SHEET.centreY - 34, 0.9],
    ]);
    const active = g.stones[g.stones.length - 1];
    active.moving = true;
    active.vx = 255;
    active.spin = 0.85;
    active.trail = Array.from({ length: 22 }, (_, i) => ({
      x: 612 - (22 - i) * 17,
      y: SHEET.centreY - 34 + (22 - i) * 1.15,
    }));
    g.activeStone = active;
    g.sweep = 0.96;
    g.brush.active = true;
    g.hint = 'Hold to sweep!';
    showMessage('Sweep! Sweep! Hold the line…', 99);
  } else if (name === 'score') {
    stageStones([
      [0, SHEET.teeX - 14, SHEET.centreY - 6, 0.7],
      [0, SHEET.teeX + 52, SHEET.centreY + 40, 1.9],
      [1, SHEET.teeX - 88, SHEET.centreY + 66, 2.8],
    ]);
    g.score = [5, 2];
    g.endScores = [[2, 1, 2], [0, 2, 0]];
    g.banner = { title: 'END 3 — MOON +2', sub: 'EMBER holds the hammer for end 4.' };
    g.phase = 'endBanner';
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
  return BUTTONS.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}

function pressButton(id) {
  sound.ensure();
  sound.click();
  if (id === 'club' || id === 'pro') newMatch(id);
  else if (id === 'again') newMatch(g.difficulty);
  else if (id === 'help') g.help = !g.help;
  else if (id === 'mute') g.muted = sound.toggleMute();
  else if (['draw', 'guard', 'takeout'].includes(id) && g.phase === 'aim') applyPreset(id);
  else if (id === 'spinL') { g.spin = -0.85; applyPreset(g.shotPreset, true); }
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
  const btn = buttonAt(p.x, p.y);
  const usable =
    btn && (
      ((btn.id === 'club' || btn.id === 'pro') && g.phase === 'title') ||
      (btn.id === 'again' && g.phase === 'matchEnd') ||
      ['help', 'mute'].includes(btn.id) ||
      (['draw', 'guard', 'takeout', 'spinL', 'spin0', 'spinR'].includes(btn.id) && g.phase === 'aim')
    );
  if (usable) { pressButton(btn.id); return; }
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
  if (wasHolding && g.phase === 'charge') {
    deliver(g.aimAngle, g.power, g.spin, null);
  }
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') event.preventDefault();
  sound.ensure();
  if (key === 'h') g.help = !g.help;
  else if (key === 'm') g.muted = sound.toggleMute();
  else if (key === 'p' || key === 'escape') g.paused = !g.paused;
  else if (key === 'r' && g.phase !== 'title') newMatch(g.difficulty);
  else if (key === 'enter') {
    if (g.phase === 'title') newMatch('club');
    else if (g.phase === 'endBanner') advanceEnd();
    else if (g.phase === 'matchEnd') newMatch(g.difficulty);
  } else if (g.phase === 'aim') {
    if (key === '1') applyPreset('draw');
    else if (key === '2') applyPreset('guard');
    else if (key === '3') applyPreset('takeout');
    else if (key === 'q') { g.spin = -0.85; applyPreset(g.shotPreset, true); }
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

if (stagedShot) stageShot(stagedShot);
g.hint = g.phase === 'title' ? 'Pick a match to begin' : g.hint;

// Small hook for headless verification; harmless in normal play.
window.__moonhouse = {
  state: () => ({
    phase: g.phase,
    score: [...g.score],
    stones: g.stones.filter((s) => !s.dead).length,
    end: g.end,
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
