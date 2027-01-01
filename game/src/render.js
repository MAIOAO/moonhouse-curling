// All drawing for Moonhouse Curling: a floodlit night arena with animated
// crowd tiers, textured ice, granite stones, a broadcast score bug,
// commentary ticker, live stats panel, championship bracket and trophy.

import { SHEET, STONE_R, TEAMS, VIEW, clamp, previewPath, seededRandom } from './world.js';
import { RIVALS, careerLine } from './championship.js';
import { statsRows } from './stats.js';

const B = (id, x, y, w, h, label) => ({ id, x, y, w, h, label });

export const BUTTONS = [
  B('championship', 412, 440, 456, 58, '🏆  CHAMPIONSHIP'),
  B('club', 412, 522, 144, 48, 'CLUB'),
  B('pro', 568, 522, 144, 48, 'PRO'),
  B('championTier', 724, 522, 144, 48, 'CHAMPION'),
  B('playMatch', 470, 548, 340, 56, 'PLAY'),
  B('draw', 308, 652, 76, 44, '1 DRAW'),
  B('guard', 390, 652, 82, 44, '2 GUARD'),
  B('takeout', 478, 652, 98, 44, '3 TAKE-OUT'),
  B('freeze', 582, 652, 86, 44, '4 FREEZE'),
  B('raise', 674, 652, 80, 44, '5 RAISE'),
  B('double', 760, 652, 88, 44, '6 DOUBLE'),
  B('spinL', 856, 652, 42, 44, '↺'),
  B('spin0', 904, 652, 42, 44, '—'),
  B('spinR', 952, 652, 42, 44, '↻'),
  B('replay', 58, 296, 172, 32, '▶ REPLAY LAST SHOT'),
  B('menu', 1092, 22, 52, 40, 'MENU'),
  B('help', 1152, 22, 44, 40, '?'),
  B('mute', 1206, 22, 44, 40, '♪'),
  B('again', 438, 486, 216, 52, 'PLAY AGAIN'),
  B('continue', 438, 486, 216, 52, 'CONTINUE'),
  B('toTitle', 668, 486, 164, 52, 'TITLE'),
];

export function buttonById(id) {
  return BUTTONS.find((b) => b.id === id);
}

// Which buttons are live in each phase (hit-testing uses the same list).
export function visibleButtons(g) {
  const top = [buttonById('help'), buttonById('mute')];
  if (g.phase !== 'title') top.push(buttonById('menu'));
  switch (g.phase) {
    case 'title':
      return [...top, buttonById('championship'), buttonById('club'), buttonById('pro'), buttonById('championTier')];
    case 'bracket':
      return [...top, buttonById('playMatch')];
    case 'aim':
    case 'charge':
      return [...top, ...['draw', 'guard', 'takeout', 'freeze', 'raise', 'double', 'spinL', 'spin0', 'spinR', 'replay'].map(buttonById)];
    case 'matchEnd':
      return [...top, buttonById(g.mode === 'championship' ? 'continue' : 'again'), buttonById('toTitle')];
    case 'trophy':
    case 'champOut':
      return [...top, buttonById('again'), buttonById('toTitle')];
    default:
      return top;
  }
}

function teamStyle(g, team) {
  if (team === 1 && g.rival) {
    return { name: g.rival.short, label: g.rival.name, handle: g.rival.colour, handleDark: g.rival.colourDark, glow: 'rgba(255,176,46,0.55)' };
  }
  return TEAMS[team];
}

// ---- seeded decoration: ice pebble, scratches, crowd, stars ----

const iceSpeckles = (() => {
  const rand = seededRandom(20261231);
  return Array.from({ length: 1500 }, () => ({
    x: SHEET.left + rand() * (SHEET.right - SHEET.left),
    y: SHEET.top + rand() * (SHEET.bottom - SHEET.top),
    r: 0.6 + rand() * 1.9,
    a: 0.05 + rand() * 0.17,
    light: rand() < 0.55,
  }));
})();

const iceScratches = (() => {
  const rand = seededRandom(424242);
  return Array.from({ length: 110 }, () => {
    const x = SHEET.left + 30 + rand() * (SHEET.right - SHEET.left - 60);
    const y = SHEET.top + 16 + rand() * (SHEET.bottom - SHEET.top - 32);
    const len = 26 + rand() * 130;
    const bend = (rand() - 0.5) * 26;
    return { x, y, len, bend, a: 0.05 + rand() * 0.13 };
  });
})();

const stars = (() => {
  const rand = seededRandom(777);
  return Array.from({ length: 110 }, () => ({
    x: rand() * VIEW.w, y: rand() * 70, r: 0.6 + rand() * 1.4, a: 0.25 + rand() * 0.7,
  }));
})();

const CROWD_COLOURS = ['#37507a', '#7a3b4d', '#2e6b63', '#8a6a2f', '#4d3b7a', '#93503a', '#31597f', '#6b7a35'];
const SKIN = ['#e8c39a', '#c98d5e', '#8a5a3b', '#f2d7b8', '#6e4530'];

const crowd = (() => {
  const rand = seededRandom(90210);
  const people = [];
  // Top tiers: three stepped rows behind the sheet.
  for (let row = 0; row < 3; row++) {
    for (let x = 18 + (row % 2) * 13; x < VIEW.w - 10; x += 27) {
      people.push({ x: x + rand() * 7, y: 84 + row * 11, row, phase: rand() * 6.28, colour: CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)], skin: SKIN[Math.floor(rand() * SKIN.length)] });
    }
  }
  // Bottom tier, between sheet and control bar.
  for (let x = 24; x < VIEW.w - 10; x += 27) {
    people.push({ x: x + rand() * 7, y: 626, row: 3, phase: rand() * 6.28, colour: CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)], skin: SKIN[Math.floor(rand() * SKIN.length)] });
  }
  // Side columns.
  for (let y = 140; y < 600; y += 34) {
    people.push({ x: 17, y: y + rand() * 6, row: 1, phase: rand() * 6.28, colour: CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)], skin: SKIN[Math.floor(rand() * SKIN.length)] });
    people.push({ x: VIEW.w - 17, y: y + 14 + rand() * 6, row: 1, phase: rand() * 6.28, colour: CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)], skin: SKIN[Math.floor(rand() * SKIN.length)] });
  }
  return people;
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

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let row = '';
  let yy = y;
  for (const word of words) {
    const test = row ? `${row} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && row) {
      ctx.fillText(row, x, yy);
      row = word;
      yy += lineHeight;
    } else row = test;
  }
  if (row) ctx.fillText(row, x, yy);
  return yy;
}

const MATCH_PHASES = ['aim', 'charge', 'aiAim', 'moving', 'replay', 'endBanner', 'matchEnd'];

export function draw(ctx, g) {
  ctx.save();
  if (g.shake > 0.2) {
    ctx.translate(Math.sin(g.time * 91) * g.shake, Math.cos(g.time * 113) * g.shake * 0.7);
  }
  drawArena(ctx, g);
  drawCrowd(ctx, g);
  drawSheet(ctx, g);
  drawFloodlights(ctx, g);
  if (g.phase === 'aim' || g.phase === 'charge') drawPreview(ctx, g);
  if (g.phase === 'replay') {
    drawReplay(ctx, g);
  } else {
    for (const stone of g.stones) if (!stone.dead) drawTrail(ctx, stone, g);
    const sorted = [...g.stones].filter((s) => !s.dead).sort((a, b) => a.y - b.y);
    for (const stone of sorted) drawStone(ctx, stone, g);
  }
  drawBrush(ctx, g);
  drawParticles(ctx, g);
  ctx.restore();

  drawVignette(ctx, g);
  drawHud(ctx, g);
  if (MATCH_PHASES.includes(g.phase)) drawTicker(ctx, g);
  if (['aim', 'charge', 'aiAim', 'moving'].includes(g.phase)) drawStatsPanel(ctx, g);
  drawBottomBar(ctx, g);
  if (g.slowmo && g.phase === 'moving') drawSlowmoChip(ctx, g);
  if (g.message && g.messageT > 0 && g.phase !== 'title' && g.phase !== 'bracket') drawMessage(ctx, g);
  if (g.phase === 'title') drawTitle(ctx, g);
  if (g.phase === 'bracket') drawBracket(ctx, g);
  if (g.phase === 'endBanner' || g.phase === 'matchEnd') drawBanner(ctx, g);
  if (g.phase === 'trophy') drawTrophy(ctx, g);
  if (g.phase === 'champOut') drawChampOut(ctx, g);
  if (g.help) drawHelp(ctx);
  if (g.paused && !g.help) drawPaused(ctx);
}

function drawArena(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0a1026');
  grad.addColorStop(0.55, '#101a3d');
  grad.addColorStop(1, '#0a0f22');
  ctx.fillStyle = grad;
  ctx.fillRect(-20, -20, VIEW.w + 40, VIEW.h + 40);

  for (const star of stars) {
    ctx.globalAlpha = star.a * (0.75 + 0.25 * Math.sin(g.time * 2 + star.x));
    ctx.fillStyle = '#dfe9ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Crescent moon, top-left, the house mark of the club.
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.arc(58, 42, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1230';
  ctx.beginPath();
  ctx.arc(69, 34, 20, 0, Math.PI * 2);
  ctx.fill();

  // Stand tiers behind the sheet (stepped bands the crowd sits on).
  ctx.fillStyle = '#131f42';
  ctx.fillRect(0, 74, VIEW.w, 34);
  ctx.fillStyle = '#0f1936';
  ctx.fillRect(0, 612, VIEW.w, 24);
  ctx.fillRect(0, 104, 34, 512);
  ctx.fillRect(VIEW.w - 34, 104, 34, 512);
  ctx.strokeStyle = 'rgba(150,190,230,0.28)';
  ctx.lineWidth = 1.5;
  line(ctx, 0, 74, VIEW.w, 74);
  line(ctx, 0, 612, VIEW.w, 612);
}

function drawCrowd(ctx, g) {
  const excitement = g.crowd || 0;
  ctx.save();
  for (const person of crowd) {
    const bob = Math.sin(g.time * (2.6 + excitement * 5) + person.phase) * (1.1 + excitement * 3.6);
    const y = person.y + bob;
    // Body then head; arms go up when the crowd is roaring.
    ctx.fillStyle = person.colour;
    roundRect(ctx, person.x - 6, y + 3, 12, 11, 4);
    ctx.fill();
    if (excitement > 0.35) {
      ctx.strokeStyle = person.colour;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const wave = Math.sin(g.time * 9 + person.phase) * 3;
      line(ctx, person.x - 5, y + 5, person.x - 10, y - 6 + wave);
      line(ctx, person.x + 5, y + 5, person.x + 10, y - 6 - wave);
    }
    ctx.fillStyle = person.skin;
    ctx.beginPath();
    ctx.arc(person.x, y, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloodlights(ctx, g) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rigs = [
    { x: 92, y: 66, tx: 430, ty: 330 },
    { x: 1188, y: 66, tx: 950, ty: 330 },
    { x: 92, y: 640, tx: 430, ty: 400 },
    { x: 1188, y: 640, tx: 980, ty: 400 },
  ];
  for (const rig of rigs) {
    const cone = ctx.createRadialGradient(rig.x, rig.y, 6, rig.tx, rig.ty, 560);
    cone.addColorStop(0, 'rgba(255,244,205,0.13)');
    cone.addColorStop(0.5, 'rgba(255,244,205,0.045)');
    cone.addColorStop(1, 'rgba(255,244,205,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(rig.x, rig.y);
    const dx = rig.tx - rig.x;
    const dy = rig.ty - rig.y;
    const len = Math.hypot(dx, dy);
    const px = (-dy / len) * 190;
    const py = (dx / len) * 190;
    ctx.lineTo(rig.tx + px, rig.ty + py);
    ctx.lineTo(rig.tx - px, rig.ty - py);
    ctx.closePath();
    ctx.fill();
    // Lamp head.
    ctx.fillStyle = 'rgba(255,250,225,0.95)';
    ctx.beginPath();
    ctx.arc(rig.x, rig.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVignette(ctx, g) {
  const v = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.w * 0.72);
  v.addColorStop(0, 'rgba(2,4,14,0)');
  v.addColorStop(1, `rgba(2,4,14,${g.slowmo && g.phase === 'moving' ? 0.52 : 0.38})`);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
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

  // Brushed lanes.
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(140,190,220,0.07)' : 'rgba(255,255,255,0.10)';
    ctx.fillRect(left, top + i * ((bottom - top) / 9), right - left, (bottom - top) / 9);
  }
  // Pebble texture: light and shadow grains.
  for (const dot of iceSpeckles) {
    ctx.globalAlpha = dot.a;
    ctx.fillStyle = dot.light ? '#ffffff' : '#7fb2cf';
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Skate scratches and old sweep arcs worn into the surface.
  ctx.lineCap = 'round';
  for (const s of iceScratches) {
    ctx.strokeStyle = `rgba(255,255,255,${s.a})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.quadraticCurveTo(s.x + s.len / 2, s.y + s.bend, s.x + s.len, s.y + s.bend * 0.4);
    ctx.stroke();
  }
  // Floodlight reflections: long glossy streaks down the sheet.
  for (const [rx, rw, ra] of [[300, 130, 0.10], [640, 170, 0.08], [1010, 150, 0.11]]) {
    const streak = ctx.createLinearGradient(rx - rw, top, rx + rw, top);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.5, `rgba(255,252,240,${ra})`);
    streak.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(rx - rw, top, rw * 2, bottom - top);
  }

  // House glow: a warm halo that breathes, brighter when shot is close.
  const shotClose = g.stones.some((s) => !s.dead && Math.hypot(s.x - teeX, s.y - centreY) < 60);
  const pulse = 0.16 + 0.05 * Math.sin(g.time * 2.2) + (shotClose ? 0.12 : 0);
  const glow = ctx.createRadialGradient(teeX, centreY, 10, teeX, centreY, houseR + 92);
  glow.addColorStop(0, `rgba(255,214,140,${pulse})`);
  glow.addColorStop(0.65, `rgba(255,190,110,${pulse * 0.45})`);
  glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(teeX, centreY, houseR + 92, 0, Math.PI * 2);
  ctx.fill();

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
  // Gloss sweep across the rings so they read as painted under ice.
  const gloss = ctx.createLinearGradient(teeX - houseR, centreY - houseR, teeX + houseR, centreY + houseR);
  gloss.addColorStop(0, 'rgba(255,255,255,0.20)');
  gloss.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  gloss.addColorStop(1, 'rgba(20,50,90,0.10)');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.arc(teeX, centreY, houseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,50,80,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(teeX, centreY, houseR, 0, Math.PI * 2);
  ctx.stroke();
  // Button sparkle.
  ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.3 * Math.sin(g.time * 3)})`;
  ctx.beginPath();
  ctx.arc(teeX - 6, centreY - 6, 3.2, 0, Math.PI * 2);
  ctx.fill();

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
  ctx.fillText('HOG LINE', hogX, top + 52);
  ctx.fillText('BACK LINE', backX - 34, top + 52);
  ctx.fillText('THE HOUSE', teeX, centreY + houseR + 30);

  // The hack.
  ctx.fillStyle = '#33475e';
  roundRect(ctx, hackX - 52, centreY - 34, 16, 26, 5);
  ctx.fill();
  roundRect(ctx, hackX - 52, centreY + 8, 16, 26, 5);
  ctx.fill();

  // Sweep sheen ahead of a moving stone.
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
  // Target ring on the called stone for freeze / raise / double / take-out.
  if (g.presetTarget && !g.presetTarget.dead) {
    const t = g.presetTarget;
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#f2b33d';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -g.time * 30;
    ctx.beginPath();
    ctx.arc(t.x, t.y, STONE_R + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawTrail(ctx, stone, g) {
  if (stone.trail.length < 2) return;
  ctx.save();
  ctx.strokeStyle = teamStyle(g, stone.team).glow;
  ctx.lineCap = 'round';
  for (let i = 1; i < stone.trail.length; i++) {
    const t = i / stone.trail.length;
    ctx.globalAlpha = t * 0.4;
    ctx.lineWidth = 3 + t * 9;
    line(ctx, stone.trail[i - 1].x, stone.trail[i - 1].y, stone.trail[i].x, stone.trail[i].y);
  }
  ctx.restore();
}

function drawStone(ctx, stone, g, ghost = false) {
  const team = teamStyle(g, stone.team);
  const isActive = g.activeStone === stone;
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.92;

  // Reflection on the polished ice, then the contact shadow.
  ctx.fillStyle = 'rgba(120,170,210,0.20)';
  ctx.beginPath();
  ctx.ellipse(stone.x, stone.y + STONE_R + 7, STONE_R * 0.92, STONE_R * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.handle;
  ctx.globalAlpha *= 0.16;
  ctx.beginPath();
  ctx.ellipse(stone.x, stone.y + STONE_R + 6, STONE_R * 0.6, STONE_R * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = ghost ? 0.92 : 1;
  ctx.fillStyle = 'rgba(18,40,66,0.32)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 5, stone.y + 9, STONE_R * 1.04, STONE_R * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isActive && ['aim', 'charge', 'aiAim'].includes(g.phase)) {
    ctx.strokeStyle = team.glow;
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -g.time * 26;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_R + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const body = ctx.createRadialGradient(stone.x - 8, stone.y - 10, 4, stone.x, stone.y, STONE_R + 4);
  body.addColorStop(0, '#f4f6f8');
  body.addColorStop(0.55, '#c3ccd4');
  body.addColorStop(0.85, '#7e8b98');
  body.addColorStop(1, '#4e5c68');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,58,76,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Granite speckle in three tones, rotating with the stone so curl reads.
  ctx.save();
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  const rand = seededRandom(stone.id * 7919);
  const tones = ['rgba(58,72,88,0.55)', 'rgba(255,255,255,0.65)', 'rgba(120,96,70,0.45)'];
  for (let i = 0; i < 44; i++) {
    const a = rand() * Math.PI * 2;
    const r = 3 + rand() * (STONE_R - 6);
    ctx.fillStyle = tones[i % 3];
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 0.8 + rand() * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Running band, handle with gradient, and a top highlight.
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
  const handleGrad = ctx.createLinearGradient(0, -8, 0, 4);
  handleGrad.addColorStop(0, team.handle);
  handleGrad.addColorStop(1, team.handleDark);
  ctx.fillStyle = handleGrad;
  roundRect(ctx, -13, -8, 26, 11, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  roundRect(ctx, -9, -6.5, 12, 3.4, 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(stone.x - 8, stone.y - 12, 6, 3.4, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawReplay(ctx, g) {
  // Current sheet dimmed, recorded stones played back as ghosts.
  ctx.save();
  ctx.globalAlpha = 0.22;
  for (const stone of g.stones) if (!stone.dead) drawStone(ctx, stone, g);
  ctx.restore();
  if (g.replayTrail && g.replayTrail.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(242,179,61,0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(g.replayTrail[0].x, g.replayTrail[0].y);
    for (const p of g.replayTrail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
  }
  const frame = g.replayStones || [];
  for (const s of [...frame].sort((a, b) => a.y - b.y)) {
    if (!s.dead) drawStone(ctx, s, g, true);
  }
  // Replay chrome: label and progress.
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,34,0.88)';
  roundRect(ctx, 470, 138, 340, 44, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.7)';
  ctx.stroke();
  ctx.fillStyle = '#f7ecd2';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`▶ REPLAY — ${g.replayLabel || 'last shot'}`, VIEW.w / 2, 166);
  ctx.fillStyle = 'rgba(10,18,40,0.8)';
  roundRect(ctx, 390, 586, 500, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#f2b33d';
  roundRect(ctx, 390, 586, 500 * clamp(g.replayProgress || 0, 0, 1), 12, 6);
  ctx.fill();
  ctx.fillStyle = '#cfe0f4';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Click or press V to return to your shot', VIEW.w / 2, 574);
  ctx.restore();
}

function drawBrush(ctx, g) {
  if (!g.brush.active || !g.activeStone) return;
  const s = g.activeStone;
  const wag = Math.sin(g.time * 26) * 26;
  const bx = s.x + 52;
  const by = s.y + wag;
  ctx.save();
  // Frosty swept streaks.
  ctx.strokeStyle = `rgba(255,255,255,${0.25 + g.sweep * 0.5})`;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) line(ctx, bx - 58, by + i * 7, bx + 16, by + i * 7);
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
    const fade = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'ring') {
      ctx.globalAlpha = fade * 0.8;
      ctx.strokeStyle = p.colour;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'frost') {
      ctx.globalAlpha = fade * 0.52;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1.6 - fade * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'chip' || p.kind === 'confetti') {
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.colour;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * 0.66);
      ctx.restore();
    } else {
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawHud(ctx, g) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 27px Georgia, serif';
  ctx.fillText('MOONHOUSE', 102, 40);
  ctx.fillStyle = '#9fb8d8';
  ctx.font = '700 13px system-ui, sans-serif';
  const modeLine = g.mode === 'championship' && g.rival
    ? `CHAMPIONSHIP · ${g.rival.round}`
    : `C U R L I N G   C L U B${g.difficulty ? ` · ${g.difficulty.toUpperCase()}` : ''}`;
  ctx.fillText(modeLine, 104, 62);

  // Score bug, centre top.
  const bx = 392;
  const bw = 496;
  ctx.fillStyle = 'rgba(10,18,40,0.86)';
  roundRect(ctx, bx, 12, bw, 80, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,230,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  [0, 1].forEach((i) => {
    const team = teamStyle(g, i);
    const x = bx + 26 + i * 252;
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.arc(x + 10, 40, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef4ff';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(team.name, x + 28, 47);
    if (g.hammer === i) {
      ctx.fillStyle = '#f2b33d';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText('🔨 HAMMER', x + 28, 70);
    } else {
      ctx.fillStyle = '#8fa8c8';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(team.label, x + 28, 70);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(g.score[i]), x + 198, 56);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = '#cfe0f4';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const iceLabel = g.ice ? ` · ${g.ice.label}` : '';
  ctx.fillText(`END ${Math.min(g.end, g.endsTotal)} / ${g.endsTotal}${iceLabel}`, bx + bw / 2, 86);
  ctx.textAlign = 'left';

  for (const btn of visibleButtons(g)) {
    if (['help', 'mute', 'menu'].includes(btn.id)) {
      drawButton(ctx, btn, g, btn.id === 'mute' ? (g.muted ? '✕' : '♪') : null);
    }
  }
  ctx.restore();
}

// Scrolling broadcast commentary along the top of the sheet.
function drawTicker(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,34,0.88)';
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, 24);
  ctx.fillStyle = '#c62f3b';
  ctx.fillRect(SHEET.left, SHEET.top, 64, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('● LIVE', SHEET.left + 32, SHEET.top + 17);
  ctx.beginPath();
  ctx.rect(SHEET.left + 64, SHEET.top, SHEET.right - SHEET.left - 64, 24);
  ctx.clip();
  ctx.fillStyle = '#f7ecd2';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const text = g.tickerText || '';
  const w = Math.max(600, ctx.measureText(text).width + 120);
  const offset = ((g.tickerX || 0) % w + w) % w;
  ctx.fillText(text, SHEET.left + 76 - offset, SHEET.top + 17);
  ctx.fillText(text, SHEET.left + 76 - offset + w, SHEET.top + 17);
  ctx.restore();
}

function drawStatsPanel(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,34,0.82)';
  roundRect(ctx, 44, 138, 196, 198, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,230,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2b33d';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('YOUR MATCH', 58, 162);
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(g.ice ? `${g.ice.label} · ${g.ice.kind === 'fast' ? 'runs long' : g.ice.kind === 'heavy' ? 'grabs early' : 'runs true'}` : '', 58, 180);
  const rows = statsRows(g.stats);
  rows.forEach(([label, value], i) => {
    const y = 202 + i * 17.5;
    ctx.fillStyle = '#a9c2e0';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(label, 58, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, 226, y);
    ctx.textAlign = 'left';
  });
  if (g.phase === 'aim' || g.phase === 'charge') {
    const btn = buttonById('replay');
    drawButton(ctx, btn, g, g.lastReplay ? '▶ REPLAY LAST SHOT (V)' : 'REPLAY — NO SHOT YET', false, !g.lastReplay);
  }
  ctx.restore();
}

function drawSlowmoChip(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,34,0.85)';
  roundRect(ctx, 992, 138, 234, 36, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.8)';
  ctx.stroke();
  ctx.fillStyle = '#f7ecd2';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('◐ SLOW-MO · LAST STONE', 1109, 161);
  ctx.restore();
}

function drawBottomBar(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,18,40,0.88)';
  roundRect(ctx, 36, 632, 1208, 76, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,230,0.30)';
  ctx.stroke();

  [0, 1].forEach((i) => {
    const team = teamStyle(g, i);
    const y = 656 + i * 30;
    ctx.fillStyle = team.handle;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(team.name.slice(0, 7), 52, y + 5);
    for (let s = 0; s < g.stonesPerEnd; s++) {
      const x = 124 + s * 29;
      ctx.globalAlpha = s < g.stonesLeft[i] ? 1 : 0.18;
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
    for (const id of ['draw', 'guard', 'takeout', 'freeze', 'raise', 'double', 'spinL', 'spin0', 'spinR']) {
      const btn = buttonById(id);
      const active =
        (id === 'spinL' && g.spin < -0.2) ||
        (id === 'spin0' && Math.abs(g.spin) <= 0.2) ||
        (id === 'spinR' && g.spin > 0.2) ||
        id === g.shotPreset;
      drawButton(ctx, btn, g, null, active);
    }
    ctx.fillStyle = '#8fa8c8';
    ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT CALL — 1..6', 578, 646);
    ctx.fillText('CURL Q/E', 925, 646);
  } else if (g.callLabel) {
    ctx.fillStyle = '#f7ecd2';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(g.callLabel, 600, 676);
  }

  // Power meter with weight zones.
  const mx = 1012;
  const mw = 212;
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(g.phase === 'charge' ? 'WEIGHT — RELEASE!' : 'WEIGHT', mx, 646);
  const zones = [
    [0, 0.27, '#3d7ea6', 'GUARD'],
    [0.27, 0.42, '#19c2b8', 'DRAW'],
    [0.42, 1, '#ff6a4d', 'TAKE-OUT'],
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

function drawButton(ctx, btn, g, labelOverride = null, active = false, disabled = false) {
  if (!btn) return;
  const hover = !disabled && g.mouse && g.mouse.x >= btn.x && g.mouse.x <= btn.x + btn.w &&
    g.mouse.y >= btn.y && g.mouse.y <= btn.y + btn.h;
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.45;
  const isChamp = btn.id === 'championship';
  ctx.fillStyle = active ? '#f2b33d' : isChamp ? (hover ? '#c98a1d' : '#a87414') : hover ? '#274b78' : '#16294d';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.strokeStyle = active || isChamp ? '#ffe1a1' : 'rgba(150,190,230,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = active ? '#241a04' : '#eef4ff';
  const label = labelOverride || btn.label;
  ctx.font = `800 ${btn.w < 60 ? 17 : label.length > 18 ? 13.5 : btn.h > 54 ? 21 : 15}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
  ctx.restore();
}

function drawMessage(ctx, g) {
  ctx.save();
  ctx.globalAlpha = clamp(g.messageT, 0, 1);
  ctx.font = '800 28px Georgia, serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(g.message).width + 56;
  ctx.fillStyle = 'rgba(8,14,34,0.85)';
  roundRect(ctx, VIEW.w / 2 - w / 2, 136, w, 50, 25);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.65)';
  ctx.stroke();
  ctx.fillStyle = '#f7ecd2';
  ctx.textBaseline = 'middle';
  ctx.fillText(g.message, VIEW.w / 2, 162);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(8,14,34,0.93)');
  grad.addColorStop(1, 'rgba(8,14,34,0.85)');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawTitle(ctx, g) {
  ctx.save();
  panel(ctx, 292, 118, 696, 478);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 62px Georgia, serif';
  ctx.fillText('MOONHOUSE', VIEW.w / 2, 196);
  ctx.fillStyle = '#19c2b8';
  ctx.font = '800 29px system-ui, sans-serif';
  ctx.fillText('C U R L I N G', VIEW.w / 2, 238);
  ctx.fillStyle = '#d7e5f6';
  ctx.font = '600 18.5px system-ui, sans-serif';
  ctx.fillText('Four ends. Six stones a side. Guards, freezes, doubles —', VIEW.w / 2, 282);
  ctx.fillText('and a championship bracket with your name on it.', VIEW.w / 2, 310);
  ctx.fillStyle = '#f2b33d';
  ctx.font = '700 15.5px system-ui, sans-serif';
  ctx.fillText('QUARTER-FINAL  →  SEMI-FINAL  →  THE FINAL', VIEW.w / 2, 346);
  ctx.fillStyle = '#a9c2e0';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Aim with the mouse · hold to charge · release · hold again to sweep', VIEW.w / 2, 378);
  ctx.fillText('Calls 1–6: draw, guard, take-out, freeze, raise, double · V replays', VIEW.w / 2, 402);

  drawButton(ctx, buttonById('championship'), g);
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('QUICK MATCH', VIEW.w / 2, 516);
  drawButton(ctx, buttonById('club'), g);
  drawButton(ctx, buttonById('pro'), g);
  drawButton(ctx, buttonById('championTier'), g);
  ctx.fillStyle = '#cfe0f4';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(careerLine(g.career), VIEW.w / 2, 578);
  ctx.restore();
}

function drawBracket(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 150, 104, 980, 512);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 42px Georgia, serif';
  ctx.fillText('MOONHOUSE CHAMPIONSHIP', VIEW.w / 2, 162);
  ctx.fillStyle = '#a9c2e0';
  ctx.font = '600 16.5px system-ui, sans-serif';
  ctx.fillText('Three rivals. Three matches. One trophy under the floodlights.', VIEW.w / 2, 192);

  RIVALS.forEach((rival, i) => {
    const x = 186 + i * 316;
    const y = 220;
    const w = 292;
    const h = 292;
    const result = g.champ.results[i];
    const isNext = !result && g.champ.round === i && !g.champ.champion && !g.champ.eliminated;
    const locked = !result && !isNext;
    ctx.save();
    if (locked) ctx.globalAlpha = 0.55;
    ctx.fillStyle = 'rgba(16,28,58,0.95)';
    roundRect(ctx, x, y, w, h, 20);
    ctx.fill();
    ctx.strokeStyle = isNext ? '#f2b33d' : 'rgba(150,190,230,0.4)';
    ctx.lineWidth = isNext ? 3 : 1.5;
    ctx.stroke();
    // Rival colour band and stone.
    ctx.fillStyle = rival.colour;
    roundRect(ctx, x, y, w, 54, 20);
    ctx.fill();
    ctx.fillRect(x, y + 34, w, 20);
    ctx.fillStyle = '#101a33';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(rival.round, x + w / 2, y + 35);
    const stone = { id: 900 + i, team: 1, x: x + w / 2, y: y + 102, angle: 0.6 + i };
    drawStone(ctx, stone, { ...g, rival, activeStone: null, phase: 'bracket' });
    ctx.fillStyle = '#f4ead2';
    ctx.font = '800 25px Georgia, serif';
    ctx.fillText(rival.name, x + w / 2, y + 156);
    ctx.fillStyle = '#9fb8d8';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(`${rival.club} · ${rival.difficulty.toUpperCase()}`, x + w / 2, y + 180);
    ctx.fillStyle = '#d7e5f6';
    ctx.font = '600 14.5px system-ui, sans-serif';
    wrapText(ctx, rival.blurb, x + w / 2, y + 206, w - 40, 19);
    if (!result) {
      ctx.fillStyle = '#8fa8c8';
      ctx.font = 'italic 600 13.5px Georgia, serif';
      wrapText(ctx, rival.quote, x + w / 2, y + 248, w - 44, 17);
    }
    if (result) {
      ctx.save();
      ctx.translate(x + w / 2, y + h - 34);
      ctx.rotate(-0.06);
      ctx.fillStyle = result.won ? '#19c2b8' : '#c62f3b';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(result.won ? `WON ${result.score[0]}–${result.score[1]}` : `LOST ${result.score[0]}–${result.score[1]}`, 0, 0);
      ctx.restore();
    } else if (isNext) {
      ctx.fillStyle = '#f2b33d';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText('▶ YOU ARE HERE', x + w / 2, y + h - 14);
    }
    ctx.restore();
    if (i < 2) {
      ctx.fillStyle = '#f2b33d';
      ctx.font = '800 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('›', x + w + 12, y + h / 2);
    }
  });

  ctx.fillStyle = '#cfe0f4';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${careerLine(g.career)} · MENU returns to title`, VIEW.w / 2, 536);
  const next = RIVALS[g.champ.round];
  drawButton(ctx, buttonById('playMatch'), g, `PLAY ${next ? next.round : 'MATCH'} — vs ${next ? next.name.toUpperCase() : ''}`);
  ctx.restore();
}

function drawScorecard(ctx, g, centreY) {
  ctx.save();
  ctx.font = '700 17px system-ui, sans-serif';
  const startX = VIEW.w / 2 - (g.endsTotal * 62) / 2;
  [0, 1].forEach((i) => {
    const team = teamStyle(g, i);
    const y = centreY + i * 42;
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
  ctx.restore();
}

function drawBanner(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 320, 172, 640, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 44px Georgia, serif';
  ctx.fillText(g.banner.title, VIEW.w / 2, 252);
  ctx.fillStyle = '#d7e5f6';
  ctx.font = '600 20px system-ui, sans-serif';
  wrapText(ctx, g.banner.sub, VIEW.w / 2, 292, 560, 26);
  drawScorecard(ctx, g, 356);
  const rows = statsRows(g.stats);
  ctx.fillStyle = '#a9c2e0';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(`Accuracy ${rows[0][1]} · Take-outs ${rows[2][1]} · Guards ${rows[3][1]} · Doubles ${rows[5][1]}`, VIEW.w / 2, 452);
  if (g.phase === 'matchEnd') {
    drawButton(ctx, buttonById(g.mode === 'championship' ? 'continue' : 'again'), g,
      g.mode === 'championship' ? 'CONTINUE' : 'PLAY AGAIN');
    drawButton(ctx, buttonById('toTitle'), g);
  } else {
    ctx.fillStyle = '#8fa8c8';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Click or press Enter for the next end', VIEW.w / 2, 492);
  }
  ctx.restore();
}

function drawTrophyCup(ctx, cx, cy, scale, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const gold = ctx.createLinearGradient(-70, -90, 70, 90);
  gold.addColorStop(0, '#ffe9a8');
  gold.addColorStop(0.45, '#f2b33d');
  gold.addColorStop(1, '#b56a00');
  // Handles.
  ctx.strokeStyle = gold;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(-72, -38, 34, Math.PI * 0.55, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(72, -38, 34, -Math.PI * 0.5, Math.PI * 0.45);
  ctx.stroke();
  // Cup bowl.
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(-68, -88);
  ctx.lineTo(68, -88);
  ctx.quadraticCurveTo(64, 6, 22, 34);
  ctx.lineTo(-22, 34);
  ctx.quadraticCurveTo(-64, 6, -68, -88);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-30, -48, 13, 34, 0.18, 0, Math.PI * 2);
  ctx.fill();
  // Moon emblem on the bowl.
  ctx.fillStyle = '#8a5200';
  ctx.beginPath();
  ctx.arc(0, -34, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f7d774';
  ctx.beginPath();
  ctx.arc(8, -40, 16, 0, Math.PI * 2);
  ctx.fill();
  // Stem and base.
  ctx.fillStyle = gold;
  ctx.fillRect(-11, 34, 22, 34);
  roundRect(ctx, -46, 68, 92, 18, 6);
  ctx.fill();
  ctx.fillStyle = '#5e3c00';
  roundRect(ctx, -56, 86, 112, 16, 6);
  ctx.fill();
  // Sparkles.
  ctx.fillStyle = `rgba(255,244,200,${0.65 + 0.35 * Math.sin(time * 4)})`;
  for (const [sx, sy] of [[-86, -96], [82, -78], [58, -118], [-58, -122]]) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - 9);
    ctx.lineTo(sx + 3, sy - 3);
    ctx.lineTo(sx + 9, sy);
    ctx.lineTo(sx + 3, sy + 3);
    ctx.lineTo(sx, sy + 9);
    ctx.lineTo(sx - 3, sy + 3);
    ctx.lineTo(sx - 9, sy);
    ctx.lineTo(sx - 3, sy - 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTrophy(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.5)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 300, 96, 680, 500);
  drawTrophyCup(ctx, VIEW.w / 2, 252, 1.12, g.time);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 46px Georgia, serif';
  ctx.fillText('CHAMPIONS', VIEW.w / 2, 408);
  ctx.fillStyle = '#d7e5f6';
  ctx.font = '600 19px system-ui, sans-serif';
  wrapText(ctx, g.banner.sub || 'The Moonhouse trophy is yours.', VIEW.w / 2, 438, 600, 24);
  const rows = statsRows(g.stats);
  ctx.fillStyle = '#a9c2e0';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillText(`Final accuracy ${rows[0][1]} · Take-outs ${rows[2][1]} · ${careerLine(g.career)}`, VIEW.w / 2, 472);
  drawButton(ctx, buttonById('again'), g, 'NEW CHAMPIONSHIP');
  drawButton(ctx, buttonById('toTitle'), g);
  ctx.restore();
  // Confetti falls in front of the panel.
  drawParticles(ctx, g);
}

function drawChampOut(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 320, 172, 640, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 42px Georgia, serif';
  ctx.fillText('RUN ENDED', VIEW.w / 2, 252);
  ctx.fillStyle = '#d7e5f6';
  ctx.font = '600 20px system-ui, sans-serif';
  wrapText(ctx, g.banner.sub, VIEW.w / 2, 292, 560, 26);
  if (g.rival) {
    ctx.fillStyle = '#8fa8c8';
    ctx.font = 'italic 600 17px Georgia, serif';
    ctx.fillText(`${g.rival.name}: ${g.rival.quote}`, VIEW.w / 2, 352);
  }
  ctx.fillStyle = '#a9c2e0';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillText(careerLine(g.career), VIEW.w / 2, 392);
  ctx.fillText('The bracket remembers. So does the crowd.', VIEW.w / 2, 420);
  drawButton(ctx, buttonById('again'), g, 'RETRY CHAMPIONSHIP');
  drawButton(ctx, buttonById('toTitle'), g);
  ctx.restore();
}

function drawHelp(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 262, 78, 756, 564);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4ead2';
  ctx.font = '800 34px Georgia, serif';
  ctx.fillText('How to play', 322, 138);
  const rows = [
    ['Aim', 'Move the mouse. Dotted line = unswept path on this ice.'],
    ['Curl', 'Q / E or ↺ ↻ — rotation bends the stone late.'],
    ['Weight', 'Hold mouse or Space to charge, release to deliver.'],
    ['Calls', '1 Draw · 2 Guard · 3 Take-out · 4 Freeze · 5 Raise · 6 Double'],
    ['', 'Freeze touches their shot stone; raise promotes your guard;'],
    ['', 'double drives one rival stone into another.'],
    ['Sweep', 'Hold while your stone slides: farther, straighter, frost flying.'],
    ['Ice', 'Each end is FAST, TRUE or HEAVY — check the score bug.'],
    ['Replay', 'V (or the stats-panel button) replays your last shot.'],
    ['Scoring', 'Closest to the button scores; nearer stones add points.'],
    ['Hammer', 'Last stone. Passes to the team that did not score.'],
    ['Modes', 'Championship: 3 named rivals, bracket, trophy, career record.'],
    ['Keys', 'P pause · H help · M mute · R restart · MENU for title'],
  ];
  ctx.font = '600 18px system-ui, sans-serif';
  rows.forEach(([k, v], i) => {
    const y = 182 + i * 33;
    ctx.fillStyle = '#f2b33d';
    ctx.fillText(k, 322, y);
    ctx.fillStyle = '#d7e5f6';
    ctx.fillText(v, 442, y);
  });
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillText('Brisk house rules: 4 ends, 6 stones each. Stones short of the hog line', 322, 606);
  ctx.fillText('that touch nothing are removed. Press H or click to close.', 322, 628);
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
