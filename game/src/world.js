// Moonhouse Curling — sheet geometry and stone physics.
// The sheet is drawn left-to-right: stones are delivered from the hack on
// the left toward the house on the right. All units are canvas pixels and
// seconds; the numbers are tuned for feel rather than real-world scale.

export const VIEW = { w: 1280, h: 720 };

export const SHEET = {
  left: 36,
  right: 1244,
  top: 104,
  bottom: 616,
  centreY: 360,
  hackX: 168,
  hogX: 742,
  backX: 1218,
  teeX: 1052,
  houseR: 152,
};

export const STONE_R = 22;
export const FRICTION = 54; // px/s^2 of deceleration on unswept, normal ice
export const CURL_ACCEL = 13; // peak lateral acceleration from rotation
export const RESTITUTION = 0.93;

// Per-end ice conditions. Fast ice runs long and holds a straighter line;
// heavy ice grabs early and curls more. `weightFor`, the preview and the
// AI all read this, so a called weight stays honest on any sheet.
export const ICE_KINDS = {
  fast: { kind: 'fast', label: 'FAST ICE', frictionMul: 0.86, curlMul: 0.88, note: 'stones run long — ease off the weight' },
  normal: { kind: 'normal', label: 'TRUE ICE', frictionMul: 1, curlMul: 1, note: 'honest ice, called weights run true' },
  heavy: { kind: 'heavy', label: 'HEAVY ICE', frictionMul: 1.16, curlMul: 1.18, note: 'the sheet grabs early and curls late' },
};
export const ICE = { ...ICE_KINDS.normal };

export function setIce(kind) {
  Object.assign(ICE, ICE_KINDS[kind] || ICE_KINDS.normal);
  return ICE;
}

// Lateral drift a spinning stone picks up on the way to `untilX`, found
// by simulating the delivery — so a called freeze, raise or double is
// aimed where the stone will actually arrive, on any ice.
export function expectedDrift(power, spin, untilX = SHEET.teeX) {
  const ghost = makeStone(0, SHEET.hackX, SHEET.centreY);
  ghost.vx = power;
  ghost.spin = spin;
  ghost.moving = true;
  for (let i = 0; i < 2400 && ghost.moving && !ghost.dead && ghost.x < untilX; i++) {
    stepStone(ghost, 1 / 120, 0);
  }
  return ghost.y - SHEET.centreY;
}

export const TEAMS = [
  {
    id: 0,
    name: 'MOON',
    label: 'You',
    handle: '#19c2b8',
    handleDark: '#0b7d78',
    glow: 'rgba(25,194,184,0.55)',
  },
  {
    id: 1,
    name: 'EMBER',
    label: 'Rival',
    handle: '#ff6a4d',
    handleDark: '#b53a22',
    glow: 'rgba(255,106,77,0.55)',
  },
];

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1 curls up-screen, +1 curls down-screen, 0 is straight
    angle: Math.random() * Math.PI * 2,
    moving: false,
    delivered: false,
    touchedStone: false,
    crossedHog: false,
    dead: false,
    trail: [],
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToTee(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY);
}

export function inHouse(stone) {
  return distanceToTee(stone) <= SHEET.houseR + STONE_R;
}

// Speed needed for a stone released at `fromX` to just reach `toX`
// (and arrive with `arrivalSpeed` left over, for take-outs).
export function weightFor(fromX, toX, arrivalSpeed = 0) {
  const dist = Math.max(0, toX - fromX);
  return Math.sqrt(2 * FRICTION * ICE.frictionMul * dist + arrivalSpeed * arrivalSpeed);
}

// Advance one stone. `sweep` is 0..1: sweeping warms the ice, so the stone
// runs farther and holds a straighter line.
export function stepStone(stone, dt, sweep = 0) {
  const speed = speedOf(stone);
  if (speed <= 0) {
    stone.moving = false;
    return;
  }
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl grows as the stone slows: a slow stone bites and bends more.
  const bite = Math.min(1, 190 / (speed + 60));
  const curl = CURL_ACCEL * ICE.curlMul * stone.spin * bite * (1 - 0.55 * sweep);
  stone.vx += -uy * curl * dt;
  stone.vy += ux * curl * dt;

  const friction = FRICTION * ICE.frictionMul * (1 - 0.22 * sweep);
  const newSpeed = Math.max(0, speedOf(stone) - friction * dt);
  if (newSpeed <= 2.2) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
  } else {
    const s = speedOf(stone);
    stone.vx = (stone.vx / s) * newSpeed;
    stone.vy = (stone.vy / s) * newSpeed;
    stone.moving = true;
  }

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.7;

  if (stone.x - STONE_R > SHEET.hogX) stone.crossedHog = true;

  // Out of play: past the back line, or off either side of the sheet.
  if (
    stone.x - STONE_R > SHEET.backX ||
    stone.y - STONE_R < SHEET.top + 6 ||
    stone.y + STONE_R > SHEET.bottom - 6
  ) {
    stone.dead = true;
    stone.moving = false;
    stone.vx = 0;
    stone.vy = 0;
  }
}

// Elastic collision between two equal-mass stones. Returns the impact
// strength (closing speed) so the caller can play sound and sparks.
export function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = STONE_R * 2;
  if (dist === 0 || dist >= minDist) return 0;

  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;
  a.x -= (nx * overlap) / 2;
  a.y -= (ny * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.y += (ny * overlap) / 2;

  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return 0;

  const impulse = ((1 + RESTITUTION) / 2) * closing;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;

  // A glancing hit hands some rotation to the struck stone.
  const tangent = (a.vx - b.vx) * -ny + (a.vy - b.vy) * nx;
  b.spin = clamp(b.spin + tangent * 0.0016 + a.spin * 0.25, -1, 1);
  a.spin *= 0.55;

  a.moving = speedOf(a) > 2.2;
  b.moving = speedOf(b) > 2.2;
  if (b.moving) b.delivered = true;
  a.touchedStone = true;
  b.touchedStone = true;
  return closing;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Deterministic pseudo-random generator for ice texture and staged scenes,
// so screenshots and decoration never change between loads.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Simulate a delivery without collisions; used for the aim preview dots.
export function previewPath(angle, power, spin) {
  const ghost = makeStone(0, SHEET.hackX, SHEET.centreY);
  ghost.vx = Math.cos(angle) * power;
  ghost.vy = Math.sin(angle) * power;
  ghost.spin = spin;
  ghost.moving = true;
  const points = [];
  for (let i = 0; i < 900 && ghost.moving && !ghost.dead; i++) {
    stepStone(ghost, 1 / 60, 0);
    if (i % 14 === 0) points.push({ x: ghost.x, y: ghost.y });
  }
  points.push({ x: ghost.x, y: ghost.y, end: true });
  return points;
}
