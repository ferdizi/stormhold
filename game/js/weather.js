// weather.js — the sky over the valley: day/night palettes, rain, wind
// gusts that bend the trees, lightning, dawn fog, and the darkness overlay
// that makes firelight the only safe place after dark.

import { lightSources } from './world.js';

// palettesForPhase: each part of the day-night cycle gets its own ground,
// water and light colours, so day and night read as different worlds.
export function palettesForPhase(game) {
  const dayPalette = {
    groundA: '#5d7a3c', groundB: '#6d8a45', speckleDark: '#4a6330', speckleLight: '#7d9a52',
    path: '#8a6f45', clearing: '#9a7d52', pondDeep: '#2e6f8e', pondShallow: '#4a90b5',
    pondShimmer: 'rgba(220, 240, 255, 0.7)', reed: '#3f7a3a',
    pine: '#1e5230', pineLight: '#2c6b40', pineSnow: '#dfe9e4', trunk: '#5a3d22',
    rock: '#8a8d94', rockLight: '#b9bdc4', bush: '#2f6b2f', bushLight: '#4a8a3f',
    berry: '#e84a4a', grass: '#7fae4e', fiberDot: '#e8d27a', stoneRing: '#7d7a72',
    wallWood: '#7a5a34', wallBand: '#4a3820', trapWood: '#8a6f45',
    stumpTop: '#c9a86a', darkness: 0, fog: 0.10, sky: '#ffd76a',
  };
  const duskPalette = {
    groundA: '#5a5a38', groundB: '#6a6440', speckleDark: '#46452c', speckleLight: '#7a744e',
    path: '#8a6a48', clearing: '#96794f', pondDeep: '#2a556e', pondShallow: '#3f748f',
    pondShimmer: 'rgba(255, 200, 140, 0.6)', reed: '#4a6a34',
    pine: '#1d4a2c', pineLight: '#2a6038', pineSnow: '#cdd8ce', trunk: '#4e3520',
    rock: '#7a7d84', rockLight: '#a8adb4', bush: '#2c5c2c', bushLight: '#40763a',
    berry: '#d83e3e', grass: '#6f9a44', fiberDot: '#d8c26a', stoneRing: '#6d6a62',
    wallWood: '#6a4e2e', wallBand: '#40301c', trapWood: '#7a6240',
    stumpTop: '#b8985e', darkness: 0.28, fog: 0.16, sky: '#ff9a4d',
  };
  const nightPalette = {
    groundA: '#2b3e5c', groundB: '#34496e', speckleDark: '#223350', speckleLight: '#3e5578',
    path: '#4a4038', clearing: '#55483a', pondDeep: '#12283e', pondShallow: '#1d3d55',
    pondShimmer: 'rgba(160, 200, 255, 0.5)', reed: '#2a4a34',
    pine: '#142e22', pineLight: '#1e4a30', pineSnow: '#9fb4aa', trunk: '#33241a',
    rock: '#565a62', rockLight: '#7a7e86', bush: '#1d4023', bushLight: '#2a5a30',
    berry: '#b83232', grass: '#3f6a38', fiberDot: '#c9b25e', stoneRing: '#4d4a44',
    wallWood: '#4a3822', wallBand: '#2c2114', trapWood: '#54432e',
    stumpTop: '#8a7448', darkness: 0.55, fog: 0.08, sky: '#8a9fd0',
  };
  if (game.phase === 'night') {
    // Nights 3+ storm harder: darker ground, heavier rain, more lightning.
    const storm = game.day >= 3 ? 0.08 : 0;
    return { ...nightPalette, darkness: nightPalette.darkness + storm };
  }
  if (game.phase === 'dusk') return duskPalette;
  return dayPalette;
}

// phaseName is the HUD's weather label: DAY, DUSK, NIGHT or STORM.
export function phaseName(game) {
  if (game.phase === 'night' && game.day >= 3) return 'STORM';
  if (game.phase === 'night') return 'NIGHT';
  if (game.phase === 'dusk') return 'DUSK';
  return 'DAY';
}

// updateWeather advances rain, wind, lightning and fog from the phase and
// the night number; the storm thickens as the five nights wear on.
export function updateWeather(game, dt) {
  const w = game.weather;
  const stormStrength = game.phase === 'night' ? Math.min(0.35 + game.day * 0.13, 0.95) : 0.12;
  const targetRain = game.phase === 'night' ? stormStrength : (game.phase === 'dusk' ? 0.25 : 0.08);
  w.rain += (targetRain - w.rain) * dt * 0.4;
  w.windTarget = game.phase === 'night' ? 0.55 + game.day * 0.09 : 0.3;
  w.wind += (w.windTarget - w.wind) * dt * 0.3;
  w.windGust = Math.sin(game.time * 0.6) * 0.25 + Math.sin(game.time * 1.7) * 0.12;

  // Lightning: rare on calm nights, frequent in the storm.
  w.lightningTimer -= dt;
  if (w.lightningTimer <= 0) {
    const gap = game.phase === 'night' ? Math.max(14 - game.day * 2.5, 4) : 26;
    w.lightningTimer = gap + Math.random() * gap;
    w.flash = 1;
    game.audio.playThunder();
  }
  w.flash = Math.max(0, w.flash - dt * 2.2);

  // Dawn fog rolls in for the first seconds of each day.
  const dawnFog = game.phase === 'day' && game.phaseTime < 8 ? 0.35 : 0.08;
  w.fog += (dawnFog - w.fog) * dt * 0.5;

  // Rain streaks recycle through the screen.
  if (!w.drops) w.drops = [];
  const want = Math.floor(w.rain * 260);
  while (w.drops.length < want) {
    w.drops.push({
      x: Math.random() * 1280, y: Math.random() * 720,
      len: 12 + Math.random() * 14, speed: 520 + Math.random() * 260,
    });
  }
  if (w.drops.length > want) w.drops.length = want;
  for (const drop of w.drops) {
    drop.y += drop.speed * dt;
    drop.x += (w.wind * 160 + w.windGust * 120) * dt;
    if (drop.y > 730) {
      drop.y = -20;
      drop.x = Math.random() * 1280;
    }
    if (drop.x > 1300) drop.x = -20;
    if (drop.x < -20) drop.x = 1300;
  }
}

// drawRain paints the storm's streaks over the screen, slanted by wind.
export function drawRain(ctx, game) {
  const w = game.weather;
  if (!w.drops || w.drops.length === 0) return;
  ctx.save();
  ctx.strokeStyle = `rgba(170, 200, 235, ${0.25 + w.rain * 0.3})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const slant = w.wind * 0.35 + w.windGust * 0.2;
  for (const drop of w.drops) {
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - slant * drop.len, drop.y + drop.len);
  }
  ctx.stroke();
  ctx.restore();
}

// drawLightningFlash whites the screen for a beat when lightning strikes.
export function drawLightningFlash(ctx, game) {
  const flash = game.weather.flash;
  if (flash <= 0) return;
  ctx.fillStyle = `rgba(220, 230, 255, ${flash * 0.28})`;
  ctx.fillRect(0, 0, 1280, 720);
}

// drawFog drifts pale banks across the screen at dawn.
export function drawFog(ctx, game) {
  const fog = game.weather.fog;
  if (fog <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = fog;
  for (let i = 0; i < 5; i++) {
    const fx = ((game.time * 12 + i * 320) % 1600) - 160;
    const fy = 120 + i * 130;
    const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, 260);
    grad.addColorStop(0, 'rgba(230, 235, 245, 0.5)');
    grad.addColorStop(1, 'rgba(230, 235, 245, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(fx - 260, fy - 160, 520, 320);
  }
  ctx.restore();
}

// drawDarkness lays the night over the world, then punches warm holes
// where the fires, torches and lantern burn — the light is the safety.
let darknessCanvas = null;

export function drawDarkness(ctx, game, palette, camera) {
  const dark = palette.darkness;
  if (dark <= 0.01) return;
  if (!darknessCanvas) {
    darknessCanvas = document.createElement('canvas');
    darknessCanvas.width = 1280;
    darknessCanvas.height = 720;
  }
  const dctx = darknessCanvas.getContext('2d');
  dctx.clearRect(0, 0, 1280, 720);
  dctx.globalCompositeOperation = 'source-over';
  dctx.fillStyle = `rgba(6, 10, 28, ${dark})`;
  dctx.fillRect(0, 0, 1280, 720);
  dctx.globalCompositeOperation = 'destination-out';
  for (const light of lightSources(game)) {
    const sx = light.x - camera.x;
    const sy = light.y - camera.y;
    const grad = dctx.createRadialGradient(sx, sy, 10, sx, sy, light.radius);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.85)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = grad;
    dctx.beginPath();
    dctx.arc(sx, sy, light.radius, 0, Math.PI * 2);
    dctx.fill();
  }
  dctx.globalCompositeOperation = 'source-over';
  // Warm tint inside the light: drawn additively over the dark.
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darknessCanvas, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  for (const light of lightSources(game)) {
    const sx = light.x - camera.x;
    const sy = light.y - camera.y;
    const flicker = 0.9 + 0.1 * Math.sin(game.time * 9 + light.x);
    const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, light.radius * 0.9);
    grad.addColorStop(0, `rgba(255, 170, 60, ${0.16 * flicker})`);
    grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, light.radius * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// drawStars scatters cold stars across the night sky of the world —
// visible in the clearing and above the trees.
export function drawStars(ctx, game, camera) {
  if (game.phase !== 'night') return;
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 173.3) % 2400) - camera.x;
    const sy = ((i * 97.7) % 1600) - camera.y;
    if (sx < 0 || sx > 1280 || sy < 0 || sy > 720) continue;
    const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(game.time * 2 + i));
    ctx.fillStyle = `rgba(230, 235, 255, ${twinkle * 0.8})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.restore();
}
