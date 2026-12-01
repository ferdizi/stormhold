// world.js — the valley itself: seeded terrain, pines, rocks, berry bushes,
// grass, the pond, the camp clearing, and every query the rest of the game
// asks about the world (is this spot blocked? is this spot lit by fire?).

export const WORLD_W = 2400;
export const WORLD_H = 1600;
export const CAMP = { x: 1200, y: 800 };

// mulberry32 — a tiny deterministic RNG so the valley is the same valley
// every time the game loads, and so the screenshot scenes are reproducible.
export function makeSeededRandom(seed) {
  let a = seed >>> 0;
  return function seededRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInRange(rand, lo, hi) {
  return lo + rand() * (hi - lo);
}

function distanceToCamp(x, y) {
  return Math.hypot(x - CAMP.x, y - CAMP.y);
}

function overlapsPond(x, y, pond, pad) {
  const dx = (x - pond.x) / (pond.rx + pad);
  const dy = (y - pond.y) / (pond.ry + pad);
  return dx * dx + dy * dy < 1;
}

// generateWorld builds every gatherable and decoration in the valley.
// Pines ring the clearing and fill the forest edges; rocks, bushes and
// grass tufts scatter between them; the pond sits north-west of camp.
export function generateWorld(seed) {
  const rand = makeSeededRandom(seed);
  const pond = { x: 620, y: 420, rx: 230, ry: 150 };
  const pines = [];
  const rocks = [];
  const bushes = [];
  const grass = [];
  const speckles = [];

  let guard = 0;
  while (pines.length < 96 && guard < 3000) {
    guard++;
    const x = randomInRange(rand, 70, WORLD_W - 70);
    const y = randomInRange(rand, 70, WORLD_H - 70);
    if (distanceToCamp(x, y) < 210) continue;
    if (overlapsPond(x, y, pond, 60)) continue;
    if (pines.some((p) => Math.hypot(p.x - x, p.y - y) < 62)) continue;
    pines.push({
      x, y,
      size: randomInRange(rand, 0.85, 1.35),
      hitsLeft: 3,
      shake: 0,
      fallen: false,
      swaySeed: rand() * Math.PI * 2,
      ember: rand() < 0.35,
    });
  }

  guard = 0;
  while (rocks.length < 26 && guard < 2000) {
    guard++;
    const x = randomInRange(rand, 80, WORLD_W - 80);
    const y = randomInRange(rand, 80, WORLD_H - 80);
    if (distanceToCamp(x, y) < 190) continue;
    if (overlapsPond(x, y, pond, 40)) continue;
    if (rocks.some((r) => Math.hypot(r.x - x, r.y - y) < 90)) continue;
    rocks.push({
      x, y,
      size: randomInRange(rand, 0.8, 1.4),
      hitsLeft: 3,
      shake: 0,
      depleted: false,
    });
  }

  guard = 0;
  while (bushes.length < 30 && guard < 2000) {
    guard++;
    const x = randomInRange(rand, 90, WORLD_W - 90);
    const y = randomInRange(rand, 90, WORLD_H - 90);
    if (distanceToCamp(x, y) < 170) continue;
    if (overlapsPond(x, y, pond, 50)) continue;
    bushes.push({
      x, y,
      size: randomInRange(rand, 0.9, 1.3),
      berries: 3,
    });
  }

  for (let i = 0; i < 150; i++) {
    const x = randomInRange(rand, 40, WORLD_W - 40);
    const y = randomInRange(rand, 40, WORLD_H - 40);
    if (overlapsPond(x, y, pond, 10)) continue;
    grass.push({
      x, y,
      size: randomInRange(rand, 0.8, 1.3),
      swaySeed: rand() * Math.PI * 2,
      hasFiber: rand() < 0.7,
    });
  }

  for (let i = 0; i < 420; i++) {
    const x = randomInRange(rand, 20, WORLD_W - 20);
    const y = randomInRange(rand, 20, WORLD_H - 20);
    if (overlapsPond(x, y, pond, 0)) continue;
    speckles.push({ x, y, r: randomInRange(rand, 1, 3), tone: rand() });
  }

  return { seed, pond, pines, rocks, bushes, grass, speckles };
}

// ---- world queries -------------------------------------------------------

// collideWorld pushes a circle (the player or a wolf) out of every solid
// thing: pines, rocks, palisade walls, the pond's edge and the world border.
export function collideWorld(game, body) {
  const w = game.world;
  for (const pine of w.pines) {
    if (pine.fallen) continue;
    pushCircleOutOfCircle(body, pine.x, pine.y + 8, 16 * pine.size, body.radius);
  }
  for (const rock of w.rocks) {
    if (rock.depleted) continue;
    pushCircleOutOfCircle(body, rock.x, rock.y, 26 * rock.size, body.radius);
  }
  for (const wall of game.structures.walls) {
    pushCircleOutOfRect(body, wall.x - 26, wall.y - 12, 52, 24, body.radius);
  }
  // The pond is wadeable at its rim but deep in the middle: block the core.
  const pondDx = (body.x - w.pond.x) / (w.pond.rx * 0.62);
  const pondDy = (body.y - w.pond.y) / (w.pond.ry * 0.62);
  if (pondDx * pondDx + pondDy * pondDy < 1) {
    const angle = Math.atan2(body.y - w.pond.y, body.x - w.pond.x);
    body.x = w.pond.x + Math.cos(angle) * w.pond.rx * 0.62;
    body.y = w.pond.y + Math.sin(angle) * w.pond.ry * 0.62;
  }
  body.x = Math.max(30, Math.min(WORLD_W - 30, body.x));
  body.y = Math.max(30, Math.min(WORLD_H - 30, body.y));
}

function pushCircleOutOfCircle(body, cx, cy, solidRadius, bodyRadius) {
  const dx = body.x - cx;
  const dy = body.y - cy;
  const dist = Math.hypot(dx, dy);
  const min = solidRadius + bodyRadius;
  if (dist > 0 && dist < min) {
    body.x = cx + (dx / dist) * min;
    body.y = cy + (dy / dist) * min;
  }
}

function pushCircleOutOfRect(body, rx, ry, rw, rh, bodyRadius) {
  const nx = Math.max(rx, Math.min(body.x, rx + rw));
  const ny = Math.max(ry, Math.min(body.y, ry + rh));
  const dx = body.x - nx;
  const dy = body.y - ny;
  const dist = Math.hypot(dx, dy);
  if (dist < bodyRadius) {
    if (dist === 0) {
      body.y = ry - bodyRadius;
      return;
    }
    body.x = nx + (dx / dist) * bodyRadius;
    body.y = ny + (dy / dist) * bodyRadius;
  }
}

// lightSources lists every light that pushes back the dark: the warm
// fires plus the player's lantern, each with a radius.
export function lightSources(game) {
  const lights = warmSources(game).map((l) => ({ ...l, warmth: 1 }));
  lights.push({ x: game.player.x, y: game.player.y, radius: 135, warmth: 1 });
  return lights;
}

// warmSources are the fires that actually warm you: campfires, torches
// and the signal fire. The lantern lights the dark but does not warm —
// that distinction is the whole cold mechanic.
export function warmSources(game) {
  const lights = [];
  for (const fire of game.structures.fires) {
    lights.push({ x: fire.x, y: fire.y, radius: 230 });
  }
  for (const torch of game.structures.torches) {
    lights.push({ x: torch.x, y: torch.y, radius: 150 });
  }
  if (game.structures.signal && game.structures.signal.lit) {
    lights.push({ x: game.structures.signal.x, y: game.structures.signal.y, radius: 320 });
  }
  return lights;
}

// inFirelight answers whether a point sits inside any fire's warm glow —
// the cold cannot touch you there, and ember wolves will not enter it.
export function inFirelight(game, x, y) {
  for (const light of warmSources(game)) {
    if (Math.hypot(x - light.x, y - light.y) < light.radius) return true;
  }
  return false;
}

export function nearestFireDistance(game, x, y) {
  let best = Infinity;
  for (const light of warmSources(game)) {
    best = Math.min(best, Math.hypot(x - light.x, y - light.y) - light.radius);
  }
  return best;
}

// ---- drawing ------------------------------------------------------------

// drawValleyFloor paints the ground: a green-brown gradient, a worn dirt
// path ringing the camp, speckles, and the pond with its shimmer.
export function drawValleyFloor(ctx, game, palette) {
  const grad = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  grad.addColorStop(0, palette.groundA);
  grad.addColorStop(0.55, palette.groundB);
  grad.addColorStop(1, palette.groundA);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  for (const s of game.world.speckles) {
    ctx.fillStyle = s.tone < 0.5 ? palette.speckleDark : palette.speckleLight;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Worn dirt ring around the camp clearing.
  ctx.strokeStyle = palette.path;
  ctx.lineWidth = 34;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(CAMP.x, CAMP.y, 150, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Camp clearing: packed earth.
  ctx.fillStyle = palette.clearing;
  ctx.beginPath();
  ctx.arc(CAMP.x, CAMP.y, 118, 0, Math.PI * 2);
  ctx.fill();

  drawPond(ctx, game, palette);
}

function drawPond(ctx, game, palette) {
  const pond = game.world.pond;
  const t = game.time;
  ctx.fillStyle = palette.pondDeep;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.pondShallow;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx * 0.82, pond.ry * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shimmer arcs drifting across the water.
  ctx.strokeStyle = palette.pondShimmer;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.6;
  for (let i = 0; i < 3; i++) {
    const wobble = Math.sin(t * 0.7 + i * 2.1) * 12;
    ctx.beginPath();
    ctx.ellipse(pond.x - 40 + i * 40, pond.y - 30 + i * 26 + wobble * 0.3, 46 - i * 8, 12, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Reeds at the pond's edge.
  ctx.strokeStyle = palette.reed;
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4;
    const rx = pond.x + Math.cos(a) * pond.rx * 0.98;
    const ry = pond.y + Math.sin(a) * pond.ry * 0.98;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(rx + 4, ry - 16, rx + 8, ry - 26);
    ctx.stroke();
  }
}

export function drawGrassTuft(ctx, tuft, palette, wind, time) {
  const lean = Math.sin(time * 1.4 + tuft.swaySeed) * 3 * wind + Math.sin(tuft.swaySeed) * 1.5;
  ctx.strokeStyle = palette.grass;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let b = -1; b <= 1; b++) {
    ctx.beginPath();
    ctx.moveTo(tuft.x + b * 5, tuft.y);
    ctx.quadraticCurveTo(tuft.x + b * 6 + lean, tuft.y - 10 * tuft.size, tuft.x + b * 7 + lean * 1.6, tuft.y - 17 * tuft.size);
    ctx.stroke();
  }
  if (tuft.hasFiber) {
    ctx.fillStyle = palette.fiberDot;
    ctx.beginPath();
    ctx.arc(tuft.x, tuft.y - 18 * tuft.size, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// drawPine paints one pine: trunk, three stacked boughs, a wind lean, and
// a shake wobble while it is being chopped. Ember motes glow on some pines
// after dark, so the forest feels alive at night.
export function drawPine(ctx, pine, game, palette) {
  const windLean = Math.sin(game.time * 0.9 + pine.swaySeed) * game.weather.wind * 7;
  const shakeX = pine.shake > 0 ? Math.sin(game.time * 55) * pine.shake * 4 : 0;
  const s = pine.size;
  const topY = pine.y - 78 * s;
  ctx.save();
  ctx.translate(pine.x + shakeX, pine.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 26 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trunk.
  ctx.fillStyle = palette.trunk;
  ctx.fillRect(-5 * s, -26 * s, 10 * s, 30 * s);
  // Three boughs, leaning with the wind.
  const boughs = [
    { y: -22, w: 62, h: 34 },
    { y: -46, w: 48, h: 30 },
    { y: -66, w: 32, h: 26 },
  ];
  for (const b of boughs) {
    const lean = windLean * ((b.y + 78) / 78);
    ctx.fillStyle = palette.pine;
    ctx.beginPath();
    ctx.moveTo(-b.w / 2 * s + lean, b.y * s + 6);
    ctx.lineTo(lean, (b.y - b.h) * s);
    ctx.lineTo(b.w / 2 * s + lean, b.y * s + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = palette.pineLight;
    ctx.beginPath();
    ctx.moveTo(-b.w / 4 * s + lean, b.y * s + 4);
    ctx.lineTo(lean, (b.y - b.h) * s);
    ctx.lineTo(b.w / 4 * s + lean, b.y * s + 4);
    ctx.closePath();
    ctx.fill();
  }
  // Snow-dusted tip in the cold light, ember motes after dark.
  ctx.fillStyle = palette.pineSnow;
  ctx.beginPath();
  ctx.moveTo(-7 * s + windLean, topY + 16 * s);
  ctx.lineTo(windLean, topY);
  ctx.lineTo(7 * s + windLean, topY + 16 * s);
  ctx.closePath();
  ctx.fill();
  if (pine.ember && game.phase === 'night') {
    const glow = 0.5 + 0.5 * Math.sin(game.time * 3 + pine.swaySeed);
    ctx.fillStyle = `rgba(255, 120, 40, ${0.35 + glow * 0.5})`;
    ctx.beginPath();
    ctx.arc(windLean * 0.5, -40 * s, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Chop marks: the pine flashes pale where the hatchet bites.
  if (pine.hitsLeft < 3 && !pine.fallen) {
    ctx.fillStyle = 'rgba(255, 240, 200, 0.9)';
    ctx.font = `bold ${Math.round(13 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`${pine.hitsLeft}`, 0, -30 * s);
  }
  ctx.restore();
}

export function drawFallenPine(ctx, pine, palette) {
  const s = pine.size;
  ctx.save();
  ctx.translate(pine.x, pine.y);
  ctx.rotate(0.35);
  ctx.fillStyle = palette.trunk;
  ctx.fillRect(-40 * s, -5 * s, 80 * s, 10 * s);
  ctx.fillStyle = palette.pine;
  ctx.beginPath();
  ctx.ellipse(34 * s, 0, 26 * s, 14 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Stump left behind.
  ctx.fillStyle = palette.trunk;
  ctx.beginPath();
  ctx.ellipse(pine.x, pine.y + 2, 12 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.stumpTop;
  ctx.beginPath();
  ctx.ellipse(pine.x, pine.y, 10 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawRock(ctx, rock, palette) {
  const s = rock.size;
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 8 * s, 30 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.rock;
  ctx.beginPath();
  ctx.moveTo(-30 * s, 6 * s);
  ctx.lineTo(-20 * s, -20 * s);
  ctx.lineTo(4 * s, -28 * s);
  ctx.lineTo(28 * s, -12 * s);
  ctx.lineTo(26 * s, 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.rockLight;
  ctx.beginPath();
  ctx.moveTo(-20 * s, -20 * s);
  ctx.lineTo(4 * s, -28 * s);
  ctx.lineTo(14 * s, -8 * s);
  ctx.lineTo(-8 * s, -6 * s);
  ctx.closePath();
  ctx.fill();
  if (rock.depleted) {
    ctx.fillStyle = 'rgba(120, 120, 120, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, -6 * s, 22 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (rock.hitsLeft < 3) {
    ctx.fillStyle = 'rgba(255, 240, 200, 0.9)';
    ctx.font = `bold ${Math.round(13 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`${rock.hitsLeft}`, 0, -34 * s);
  }
  ctx.restore();
}

export function drawBush(ctx, bush, palette) {
  const s = bush.size;
  ctx.save();
  ctx.translate(bush.x, bush.y);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 24 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.bush;
  ctx.beginPath();
  ctx.arc(-10 * s, -6 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(8 * s, -10 * s, 15 * s, 0, Math.PI * 2);
  ctx.arc(12 * s, 2 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.bushLight;
  ctx.beginPath();
  ctx.arc(-4 * s, -12 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < bush.berries; i++) {
    const a = -0.6 + i * 0.9;
    ctx.fillStyle = palette.berry;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 13 * s, -8 * s + Math.sin(a) * 8 * s, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 13 * s - 1.5, -9.5 * s + Math.sin(a) * 8 * s, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// drawCampfire paints a stone-ring fire with layered, flickering flames.
// The same painter draws a torch flame (small=true) and the signal fire.
export function drawCampfire(ctx, fire, game, palette, small = false) {
  const flicker = 0.85 + 0.15 * Math.sin(game.time * 11 + fire.x) + 0.08 * Math.sin(game.time * 23 + fire.y);
  const s = small ? 0.55 : 1;
  const baseR = 34 * s;
  // Stone ring.
  ctx.fillStyle = palette.stoneRing;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(fire.x + Math.cos(a) * baseR, fire.y + Math.sin(a) * baseR * 0.45, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crossed logs.
  ctx.strokeStyle = palette.trunk;
  ctx.lineWidth = 6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fire.x - 14 * s, fire.y + 4 * s);
  ctx.lineTo(fire.x + 14 * s, fire.y - 4 * s);
  ctx.moveTo(fire.x + 14 * s, fire.y + 4 * s);
  ctx.lineTo(fire.x - 14 * s, fire.y - 4 * s);
  ctx.stroke();
  // Flame: three layered teardrops that breathe with the flicker.
  const flameH = (46 * s) * flicker;
  const layers = [
    { color: 'rgba(255, 122, 26, 0.95)', w: 26 * s, h: flameH },
    { color: 'rgba(255, 190, 60, 0.95)', w: 18 * s, h: flameH * 0.72 },
    { color: 'rgba(255, 240, 160, 0.95)', w: 10 * s, h: flameH * 0.45 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(fire.x - layer.w / 2, fire.y);
    ctx.quadraticCurveTo(fire.x - layer.w * 0.7, fire.y - layer.h * 0.6, fire.x + Math.sin(game.time * 7 + fire.x) * 3, fire.y - layer.h);
    ctx.quadraticCurveTo(fire.x + layer.w * 0.7, fire.y - layer.h * 0.6, fire.x + layer.w / 2, fire.y);
    ctx.closePath();
    ctx.fill();
  }
  // Rising embers.
  for (let i = 0; i < 4; i++) {
    const rise = ((game.time * 0.6 + i * 0.37 + fire.x * 0.01) % 1);
    ctx.fillStyle = `rgba(255, ${140 + Math.floor(rise * 60)}, 40, ${0.9 - rise * 0.7})`;
    ctx.beginPath();
    ctx.arc(fire.x + Math.sin(i * 5 + game.time * 2) * 10 * s, fire.y - rise * 60 * s, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTorch(ctx, torch, game, palette) {
  ctx.save();
  ctx.translate(torch.x, torch.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.trunk;
  ctx.fillRect(-3, -26, 6, 28);
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(-5, -32, 10, 8);
  ctx.restore();
  drawCampfire(ctx, { x: torch.x, y: torch.y - 30 }, game, palette, true);
}

export function drawWall(ctx, wall, palette) {
  ctx.save();
  ctx.translate(wall.x, wall.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 28, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.wallWood;
  for (let i = -2; i <= 2; i++) {
    const h = 34 + (i % 2 === 0 ? 6 : 0);
    ctx.beginPath();
    ctx.moveTo(i * 11 - 5, 10);
    ctx.lineTo(i * 11 - 5, 10 - h);
    ctx.lineTo(i * 11 + 5, 10 - h - 4);
    ctx.lineTo(i * 11 + 5, 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = palette.wallBand;
  ctx.fillRect(-28, -8, 56, 5);
  ctx.restore();
}

export function drawTrap(ctx, trap, palette, armed) {
  ctx.save();
  ctx.translate(trap.x, trap.y);
  ctx.fillStyle = armed ? palette.trapWood : '#6b5a44';
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  if (armed) {
    ctx.strokeStyle = '#e8e2d0';
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 9, 8);
      ctx.lineTo(i * 9 + 3, -10);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 80, 40, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSignalFire(ctx, signal, game, palette) {
  const s = 1.5;
  // Tall pyre of crossed logs.
  ctx.save();
  ctx.translate(signal.x, signal.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 46, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.trunk;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -30, Math.sin(a) * -8 + 4);
    ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 8 + 4);
    ctx.stroke();
  }
  ctx.restore();
  if (signal.lit) {
    drawCampfire(ctx, { x: signal.x, y: signal.y }, game, palette, false);
    // Smoke column rising into the storm.
    for (let i = 0; i < 5; i++) {
      const rise = ((game.time * 0.25 + i * 0.2) % 1);
      ctx.fillStyle = `rgba(200, 200, 210, ${0.35 - rise * 0.25})`;
      ctx.beginPath();
      ctx.arc(signal.x + Math.sin(i * 3 + game.time) * 14 + rise * 22, signal.y - 60 - rise * 130, 12 + rise * 22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Unlit pyre: a gold beacon ring shows where the rescue fire goes.
    ctx.strokeStyle = 'rgba(255, 200, 80, 0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(signal.x, signal.y, 52 + Math.sin(game.time * 3) * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SIGNAL FIRE — BUILD [7]', signal.x, signal.y - 66);
  }
}
