// Particles and impact feel: collision ice-chips and sparks, sweep
// frost, trophy confetti, and the screen-shake budget for big take-outs.
//
// Particle kinds: 'spark' (bright, fast), 'chip' (ice fragments that
// tumble and settle), 'frost' (slow sweep mist), 'confetti' (trophy
// rain), 'ring' (expanding shockwave on a heavy hit).

export function spawnCollision(particles, x, y, strength, rand = Math.random) {
  const sparks = Math.min(26, 7 + Math.floor(strength / 13));
  for (let i = 0; i < sparks; i++) {
    const a = rand() * Math.PI * 2;
    const v = 40 + rand() * strength * 0.55;
    particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      r: 1.3 + rand() * 2.6, life: 0.55, maxLife: 0.55,
      colour: rand() < 0.45 ? '#f2b33d' : '#ffffff', rot: 0, vr: 0,
    });
  }
  const chips = Math.min(18, 4 + Math.floor(strength / 22));
  for (let i = 0; i < chips; i++) {
    const a = rand() * Math.PI * 2;
    const v = 26 + rand() * strength * 0.34;
    particles.push({
      kind: 'chip', x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 46,
      r: 1.8 + rand() * 3.4, life: 0.85, maxLife: 0.85,
      colour: rand() < 0.5 ? '#cfe9f7' : '#9fcbe8',
      rot: rand() * Math.PI, vr: (rand() - 0.5) * 14,
    });
  }
  if (strength > 150) {
    particles.push({
      kind: 'ring', x, y, vx: 0, vy: 0,
      r: 12, life: 0.42, maxLife: 0.42, colour: '#ffe1a1', rot: 0, vr: 0,
    });
  }
}

// Frost kicked up by the brush while sweeping.
export function spawnFrost(particles, x, y, sweep, rand = Math.random) {
  const n = sweep > 0.55 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    particles.push({
      kind: 'frost',
      x: x + (rand() - 0.5) * 56,
      y: y + (rand() - 0.5) * 30,
      vx: -26 - rand() * 46,
      vy: (rand() - 0.5) * 44 - 12,
      r: 4 + rand() * 7,
      life: 0.7 + rand() * 0.5, maxLife: 1.1,
      colour: '#a8d4f0', rot: 0, vr: 0,
    });
  }
}

const CONFETTI = ['#19c2b8', '#f2b33d', '#ff6a4d', '#f4ead2', '#7fd4ff'];

export function spawnConfetti(particles, width, count, rand = Math.random) {
  for (let i = 0; i < count; i++) {
    particles.push({
      kind: 'confetti',
      x: rand() * width,
      y: -16 - rand() * 220,
      vx: (rand() - 0.5) * 46,
      vy: 62 + rand() * 96,
      r: 3.4 + rand() * 3.6,
      life: 3.4 + rand() * 1.6, maxLife: 4.6,
      colour: CONFETTI[Math.floor(rand() * CONFETTI.length)],
      rot: rand() * Math.PI, vr: (rand() - 0.5) * 11,
    });
  }
}

export function updateParticles(particles, dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'spark' || p.kind === 'chip') p.vy += 210 * dt;
    else if (p.kind === 'frost') { p.vx *= 1 - 1.7 * dt; p.vy -= 14 * dt; }
    else if (p.kind === 'confetti') { p.vx += Math.sin(p.rot * 3) * 26 * dt; }
    else if (p.kind === 'ring') p.r += 210 * dt;
    p.rot += (p.vr || 0) * dt;
    p.life -= dt;
  }
  return particles.filter((p) => p.life > 0);
}

// Shake budget for an impact: nothing for a tap, a real jolt for the
// kind of take-out the crowd feels in its teeth.
export function shakeForImpact(strength) {
  if (strength < 140) return 0;
  return Math.min(13, (strength - 120) / 17);
}
