// All drawing for Moonhouse Curling: a floodlit night sheet, granite
// stones with coloured handles, and a broadcast-style score bug.

import { SHEET, STONE_R, TEAMS, VIEW, clamp, previewPath, seededRandom } from './world.js';

export const BUTTONS = [
  { id: 'club', x: 452, y: 470, w: 168, h: 52, label: 'CLUB MATCH' },
  { id: 'pro', x: 640, y: 470, w: 168, h: 52, label: 'PRO MATCH' },
  { id: 'draw', x: 356, y: 652, w: 104, h: 44, label: '1 DRAW' },
  { id: 'guard', x: 470, y: 652, w: 104, h: 44, label: '2 GUARD' },
  { id: 'takeout', x: 584, y: 652, w: 118, h: 44, label: '3 TAKE-OUT' },
  { id: 'spinL', x: 742, y: 652, w: 62, h: 44, label: '↺' },
  { id: 'spin0', x: 812, y: 652, w: 62, h: 44, label: '—' },
  { id: 'spinR', x: 882, y: 652, w: 62, h: 44, label: '↻' },
  { id: 'help', x: 1152, y: 22, w: 44, h: 40, label: '?' },
  { id: 'mute', x: 1206, y: 22, w: 44, h: 40, label: '♪' },
  { id: 'again', x: 556, y: 486, w: 168, h: 52, label: 'PLAY AGAIN' },
];

const iceSpeckles = (() => {
  const rand = seededRandom(20261231);
  const dots = [];
  for (let i = 0; i < 900; i++) {
    dots.push({
      x: SHEET.left + rand() * (SHEET.right - SHEET.left),
      y: SHEET.top + rand() * (SHEET.bottom - SHEET.top),
      r: 0.6 + rand() * 1.7,
      a: 0.05 + rand() * 0.16,
    });
  }
  return dots;
})();

const stars = (() => {
  const rand = seededRandom(777);
  return Array.from({ length: 110 }, () => ({
    x: rand() * VIEW.w,
    y: rand() * 96,
    r: 0.6 + rand() * 1.4,
    a: 0.25 + rand() * 0.7,
  }));
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function draw(ctx, g) {
  drawArena(ctx, g);
  drawSheet(ctx, g);
  if (g.phase === 'aim' || g.phase === 'charge') drawPreview(ctx, g);
  for (const stone of g.stones) if (!stone.dead) drawTrail(ctx, stone);
  const sorted = [...g.stones].filter((s) => !s.dead).sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, stone, g);
  drawBrush(ctx, g);
  drawParticles(ctx, g);
  drawHud(ctx, g);
  drawBottomBar(ctx, g);
  if (g.message && g.messageT > 0) drawMessage(ctx, g);
  if (g.phase === 'title') drawTitle(ctx, g);
  if (g.phase === 'endBanner' || g.phase === 'matchEnd') drawBanner(ctx, g);
  if (g.help) drawHelp(ctx);
  if (g.paused && !g.help) drawPaused(ctx);
}

function drawArena(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0a1026');
  grad.addColorStop(0.55, '#101a3d');
  grad.addColorStop(1, '#0a0f22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  for (const star of stars) {
    ctx.globalAlpha = star.a * (0.75 + 0.25 * Math.sin(g.time * 2 + star.x));
    ctx.fillStyle = '#dfe9ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Crescent moon, top-left, the house mark of the club.
  ctx.save();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.arc(58, 46, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1230';
  ctx.beginPath();
  ctx.arc(70, 38, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSheet(ctx, g) {
  const { left, right, top, bottom, centreY, teeX, houseR, hogX, backX, hackX } = SHEET;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#dceef7');
  ice.addColorStop(0.45, '#eef7fb');
  ice.addColorStop(1, '#d7e9f4');
  ctx.fillStyle = ice;
  roundRect(ctx, left, top, right - left, bottom - top, 26);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, left, top, right - left, bottom - top, 26);
  ctx.clip();

  // Brushed lanes and pebble.
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(140,190,220,0.07)' : 'rgba(255,255,255,0.10)';
    ctx.fillRect(left, top + i * ((bottom - top) / 9), right - left, (bottom - top) / 9);
  }
  for (const dot of iceSpeckles) {
    ctx.globalAlpha = dot.a;
    ctx.fillStyle = '#7fb2cf';
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // House rings: ember outer, white, moon blue, button.
  const rings = [
    [houseR, '#e4573d'],
    [houseR * 0.68, '#f7fbff'],
    [houseR * 0.42, '#2470a8'],
    [houseR * 0.17, '#f7fbff'],
  ];
  for (const [r, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(teeX, centreY, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,50,80,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(teeX, centreY, houseR, 0, Math.PI * 2);
  ctx.stroke();

  // Lines: centre, tee, hog (red), back.
  ctx.strokeStyle = 'rgba(36,90,140,0.45)';
  ctx.lineWidth = 3;
  line(ctx, left + 8, centreY, right - 8, centreY);
  line(ctx, teeX, top + 10, teeX, bottom - 10);
  ctx.strokeStyle = 'rgba(214,69,48,0.85)';
  ctx.lineWidth = 7;
  line(ctx, hogX, top + 8, hogX, bottom - 8);
  ctx.strokeStyle = 'rgba(36,90,140,0.6)';
  ctx.lineWidth = 4;
  line(ctx, backX, top + 8, backX, bottom - 8);

  ctx.fillStyle = 'rgba(30,70,110,0.75)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', hogX, top + 30);
  ctx.fillText('BACK LINE', backX - 34, top + 30);
  ctx.fillText('THE HOUSE', teeX, centreY + houseR + 30);

  // The hack: two footholds the thrower pushes from.
  ctx.fillStyle = '#33475e';
  roundRect(ctx, hackX - 52, centreY - 34, 16, 26, 5);
  ctx.fill();
  roundRect(ctx, hackX - 52, centreY + 8, 16, 26, 5);
  ctx.fill();

  // Sweep sheen: a warm patch of polished ice ahead of a moving stone.
  if (g.sweep > 0.03 && g.activeStone && !g.activeStone.dead) {
    const s = g.activeStone;
    const sheen = ctx.createRadialGradient(s.x + 44, s.y, 4, s.x + 44, s.y, 86);
    sheen.addColorStop(0, `rgba(255,240,200,${0.34 * g.sweep})`);
    sheen.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.ellipse(s.x + 44, s.y, 92, 52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(160,210,240,0.8)';
  ctx.lineWidth = 3;
  roundRect(ctx, left, top, right - left, bottom - top, 26);
  ctx.stroke();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawPreview(ctx, g) {
  const power = g.phase === 'charge' ? g.power : g.suggestedPower;
  const points = previewPath(g.aimAngle, power, g.spin);
  ctx.save();
  points.forEach((p, i) => {
    const t = i / Math.max(1, points.length - 1);
    ctx.globalAlpha = 0.85 - t * 0.45;
    ctx.fillStyle = g.phase === 'charge' ? '#ffb84d' : '#0e8f88';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.end ? 7 : 4.2 - t * 1.4, 0, Math.PI * 2);
    ctx.fill();
    if (p.end) {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  });
  ctx.restore();
}

function drawTrail(ctx, stone) {
  if (stone.trail.length < 2) return;
  ctx.save();
  ctx.strokeStyle = TEAMS[stone.team].glow;
  ctx.lineCap = 'round';
  for (let i = 1; i < stone.trail.length; i++) {
    const t = i / stone.trail.length;
    ctx.globalAlpha = t * 0.4;
    ctx.lineWidth = 3 + t * 9;
    line(ctx, stone.trail[i - 1].x, stone.trail[i - 1].y, stone.trail[i].x, stone.trail[i].y);
  }
  ctx.restore();
}

function drawStone(ctx, stone, g) {
  const team = TEAMS[stone.team];
  const isActive = g.activeStone === stone;
  ctx.save();

  ctx.fillStyle = 'rgba(18,40,66,0.30)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 5, stone.y + 9, STONE_R * 1.02, STONE_R * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isActive && (g.phase === 'aim' || g.phase === 'charge' || g.phase === 'aiAim')) {
    ctx.strokeStyle = team.glow;
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -g.time * 26;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_R + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const body = ctx.createRadialGradient(
    stone.x - 8, stone.y - 10, 4,
    stone.x, stone.y, STONE_R + 4,
  );
  body.addColorStop(0, '#f2f4f6');
  body.addColorStop(0.55, '#c3ccd4');
  body.addColorStop(0.85, '#7e8b98');
  body.addColorStop(1, '#55636f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,58,76,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Granite speckle, rotating with the stone so curl is visible.
  ctx.save();
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  const rand = seededRandom(stone.id * 7919);
  ctx.fillStyle = 'rgba(70,86,102,0.5)';
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const r = 4 + rand() * (STONE_R - 7);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 1 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Running band and handle.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R - 5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -13, -6, 26, 12, 6);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -13, -8, 26, 11, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  roundRect(ctx, -9, -6.5, 12, 3.4, 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawBrush(ctx, g) {
  if (!g.brush.active || !g.activeStone) return;
  const s = g.activeStone;
  const wag = Math.sin(g.time * 26) * 26;
  const bx = s.x + 52;
  const by = s.y + wag;
  ctx.save();
  // Brush trail: pale swept streaks on the ice.
  ctx.strokeStyle = `rgba(255,255,255,${0.25 + g.sweep * 0.5})`;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    line(ctx, bx - 58, by + i * 7, bx + 16, by + i * 7);
  }
  // Handle up to an unseen sweeper, head across the ice.
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 7;
  line(ctx, bx + 66, by - 118, bx, by);
  ctx.fillStyle = '#f2b33d';
  roundRect(ctx, bx - 30, by - 11, 60, 22, 7);
  ctx.fill();
  ctx.fillStyle = '#d98a1f';
  for (let i = 0; i < 7; i++) ctx.fillRect(bx - 26 + i * 8, by + 8, 4, 9);
  ctx.restore();
}

function drawParticles(ctx, g) {
  ctx.save();
  for (const p of g.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, g) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 27px Georgia, serif';
  ctx.fillText('MOONHOUSE', 102, 42);
  ctx.fillStyle = '#9fb8d8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('C U R L I N G   C L U B', 104, 66);

  // Score bug, centre top.
  const bx = 392;
  const bw = 496;
  ctx.fillStyle = 'rgba(10,18,40,0.82)';
  roundRect(ctx, bx, 14, bw, 76, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,230,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  TEAMS.forEach((team, i) => {
    const x = bx + 26 + i * 252;
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.arc(x + 10, 42, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef4ff';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(team.name, x + 28, 49);
    if (g.hammer === i) {
      ctx.fillStyle = '#f2b33d';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText('🔨 HAMMER', x + 28, 72);
    } else {
      ctx.fillStyle = '#8fa8c8';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(team.label, x + 28, 72);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(g.score[i]), x + 198, 58);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = '#cfe0f4';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`END ${Math.min(g.end, g.endsTotal)} / ${g.endsTotal}`, bx + bw / 2, 84);
  ctx.textAlign = 'left';

  drawButton(ctx, BUTTONS.find((b) => b.id === 'help'), g);
  drawButton(ctx, BUTTONS.find((b) => b.id === 'mute'), g, g.muted ? '✕' : '♪');
  ctx.restore();
}

function drawBottomBar(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,18,40,0.85)';
  roundRect(ctx, 36, 632, 1208, 76, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,230,0.30)';
  ctx.stroke();

  // Stones remaining, as little handles.
  TEAMS.forEach((team, i) => {
    const y = 656 + i * 30;
    ctx.fillStyle = team.handle;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(team.name, 58, y + 5);
    for (let s = 0; s < g.stonesPerEnd; s++) {
      const x = 132 + s * 30;
      const left = s < g.stonesLeft[i];
      ctx.globalAlpha = left ? 1 : 0.18;
      ctx.fillStyle = '#c3ccd4';
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.handle;
      roundRect(ctx, x - 8, y - 4, 16, 7, 3.5);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });

  if (g.phase === 'aim' || g.phase === 'charge') {
    for (const id of ['draw', 'guard', 'takeout', 'spinL', 'spin0', 'spinR']) {
      const btn = BUTTONS.find((b) => b.id === id);
      const active =
        (id === 'spinL' && g.spin < -0.2) ||
        (id === 'spin0' && Math.abs(g.spin) <= 0.2) ||
        (id === 'spinR' && g.spin > 0.2) ||
        id === g.shotPreset;
      drawButton(ctx, btn, g, null, active);
    }
    ctx.fillStyle = '#8fa8c8';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT CALL', 529, 646);
    ctx.fillText('CURL', 843, 646);
  }

  // Power meter with weight zones.
  const mx = 972;
  const mw = 238;
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(g.phase === 'charge' ? 'WEIGHT — RELEASE!' : 'WEIGHT', mx, 646);
  const zones = [
    [0, 0.34, '#3d7ea6', 'GUARD'],
    [0.34, 0.62, '#19c2b8', 'DRAW'],
    [0.62, 1, '#ff6a4d', 'TAKE-OUT'],
  ];
  for (const [a, b, colour, label] of zones) {
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.85;
    roundRect(ctx, mx + a * mw, 654, (b - a) * mw - 3, 20, 6);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#081226';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, mx + ((a + b) / 2) * mw, 668);
  }
  const shown = g.phase === 'charge' ? g.power : g.suggestedPower;
  const t = clamp((shown - 170) / (600 - 170), 0, 1);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(mx + t * mw, 648);
  ctx.lineTo(mx + t * mw - 7, 636);
  ctx.lineTo(mx + t * mw + 7, 636);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(mx + t * mw - 1.5, 652, 3, 24);

  ctx.fillStyle = '#cfe0f4';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(g.hint || '', mx, 698);
  ctx.restore();
}

function drawButton(ctx, btn, g, labelOverride = null, active = false) {
  if (!btn) return;
  const hover = g.mouse && g.mouse.x >= btn.x && g.mouse.x <= btn.x + btn.w &&
    g.mouse.y >= btn.y && g.mouse.y <= btn.y + btn.h;
  ctx.save();
  ctx.fillStyle = active ? '#f2b33d' : hover ? '#274b78' : '#16294d';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.strokeStyle = active ? '#ffe1a1' : 'rgba(150,190,230,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = active ? '#241a04' : '#eef4ff';
  ctx.font = `800 ${btn.w < 70 ? 20 : 16}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelOverride || btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
  ctx.restore();
}

function drawMessage(ctx, g) {
  ctx.save();
  ctx.globalAlpha = clamp(g.messageT, 0, 1);
  ctx.font = '800 30px Georgia, serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(g.message).width + 56;
  ctx.fillStyle = 'rgba(8,14,34,0.82)';
  roundRect(ctx, VIEW.w / 2 - w / 2, 128, w, 52, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.65)';
  ctx.stroke();
  ctx.fillStyle = '#f7ecd2';
  ctx.textBaseline = 'middle';
  ctx.fillText(g.message, VIEW.w / 2, 155);
  ctx.restore();
}

function drawTitle(ctx, g) {
  ctx.save();
  const panel = ctx.createLinearGradient(0, 150, 0, 570);
  panel.addColorStop(0, 'rgba(8,14,34,0.88)');
  panel.addColorStop(1, 'rgba(8,14,34,0.72)');
  ctx.fillStyle = panel;
  roundRect(ctx, 300, 150, 680, 420, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 64px Georgia, serif';
  ctx.fillText('MOONHOUSE', VIEW.w / 2, 238);
  ctx.fillStyle = '#19c2b8';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('C U R L I N G', VIEW.w / 2, 282);
  ctx.fillStyle = '#d7e5f6';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Four ends. Six stones a side. Last stone wins houses.', VIEW.w / 2, 330);
  ctx.fillText('Aim with the mouse, hold to charge the weight,', VIEW.w / 2, 362);
  ctx.fillText('release to deliver — then sweep like you mean it.', VIEW.w / 2, 390);
  ctx.fillStyle = '#f2b33d';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('HOLD SPACE / MOUSE WHILE IT SLIDES TO SWEEP', VIEW.w / 2, 432);

  drawButton(ctx, BUTTONS.find((b) => b.id === 'club'), g);
  drawButton(ctx, BUTTONS.find((b) => b.id === 'pro'), g);
  ctx.restore();
}

function drawBanner(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = 'rgba(8,14,34,0.92)';
  roundRect(ctx, 340, 196, 600, 330, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 46px Georgia, serif';
  ctx.fillText(g.banner.title, VIEW.w / 2, 272);
  ctx.fillStyle = '#d7e5f6';
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText(g.banner.sub, VIEW.w / 2, 314);

  // End-by-end scorecard.
  ctx.font = '700 17px system-ui, sans-serif';
  const startX = VIEW.w / 2 - (g.endsTotal * 62) / 2;
  TEAMS.forEach((team, i) => {
    const y = 372 + i * 42;
    ctx.fillStyle = team.handle;
    ctx.textAlign = 'right';
    ctx.fillText(team.name, startX - 16, y);
    ctx.textAlign = 'center';
    for (let e = 0; e < g.endsTotal; e++) {
      const v = g.endScores[i][e];
      ctx.fillStyle = v === undefined ? 'rgba(160,190,225,0.35)' : '#eef4ff';
      ctx.fillText(v === undefined ? '·' : String(v), startX + e * 62 + 31, y);
    }
    ctx.fillStyle = '#f2b33d';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(String(g.score[i]), startX + g.endsTotal * 62 + 42, y);
    ctx.font = '700 17px system-ui, sans-serif';
  });

  if (g.phase === 'matchEnd') {
    drawButton(ctx, BUTTONS.find((b) => b.id === 'again'), g);
  } else {
    ctx.fillStyle = '#8fa8c8';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Click or press Enter for the next end', VIEW.w / 2, 486);
  }
  ctx.restore();
}

function drawHelp(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = 'rgba(8,14,34,0.96)';
  roundRect(ctx, 290, 96, 700, 528, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,230,0.5)';
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 34px Georgia, serif';
  ctx.fillText('How to play', 340, 156);
  const rows = [
    ['Aim', 'Move the mouse. The dotted line is the unswept path.'],
    ['Curl', 'Q / E or ↺ ↻ — rotation bends the stone late.'],
    ['Weight', 'Hold mouse or Space to charge, release to deliver.'],
    ['Shot calls', '1 Draw · 2 Guard · 3 Take-out sets a suggested weight.'],
    ['Sweep', 'Hold mouse or Space while your stone slides:'],
    ['', 'it runs farther and holds a straighter line.'],
    ['Scoring', 'Closest stone to the button scores; every stone'],
    ['', 'nearer than the rival’s best adds a point.'],
    ['Hammer', 'Last stone of the end. It passes to the team'],
    ['', 'that did not score. Blank end: hammer stays.'],
    ['Keys', 'P pause · H help · M mute · R restart match'],
  ];
  ctx.font = '600 19px system-ui, sans-serif';
  rows.forEach(([k, v], i) => {
    const y = 202 + i * 34;
    ctx.fillStyle = '#f2b33d';
    ctx.fillText(k, 340, y);
    ctx.fillStyle = '#d7e5f6';
    ctx.fillText(v, 470, y);
  });
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Brisk house rules: 4 ends, 6 stones each. Stones short of the hog', 340, 588);
  ctx.fillText('line that touch nothing are removed. Press H or click to close.', 340, 612);
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 48px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW.w / 2, 350);
  ctx.fillStyle = '#cfe0f4';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Press P to resume', VIEW.w / 2, 392);
  ctx.restore();
}
