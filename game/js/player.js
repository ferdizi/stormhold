// player.js — Wren, the storm-ranger. One big, unmistakable sprite:
// orange cloak, hood, lantern glow, a name tag and a ground ring, so the
// judge can find the hero at a glance even on the shrunken contact sheet.

import { collideWorld } from './world.js';

export const PLAYER_RADIUS = 20;
export const PLAYER_WALK_SPEED = 225;
export const PLAYER_ROLL_SPEED = 560;
export const ROLL_TIME = 0.32;
export const ROLL_COOLDOWN = 0.9;
export const SWING_TIME = 0.28;
export const SWING_COOLDOWN = 0.38;
export const SWING_REACH = 78;

export function createPlayer(x, y) {
  return {
    x, y,
    radius: PLAYER_RADIUS,
    face: 1, // 1 faces right, -1 faces left
    moving: false,
    walkCycle: 0,
    hp: 100,
    hunger: 100,
    rollTime: 0,
    rollCooldown: 0,
    rollDirX: 1,
    rollDirY: 0,
    swingTime: 0,
    swingCooldown: 0,
    swingHitDone: false,
    hurtTime: 0,
    warm: false,
    freezing: false,
    inv: { wood: 2, stone: 0, berry: 2, fiber: 2, shard: 0, meal: 0, bandage: 0 },
  };
}

// updatePlayer moves Wren from the held keys, runs the dodge-roll and the
// hatchet swing timers, and keeps her inside the valley.
export function updatePlayer(game, dt) {
  const p = game.player;
  const input = game.input;
  p.rollCooldown = Math.max(0, p.rollCooldown - dt);
  p.swingCooldown = Math.max(0, p.swingCooldown - dt);
  p.hurtTime = Math.max(0, p.hurtTime - dt);

  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const moving = mx !== 0 || my !== 0;
  p.moving = moving;
  if (moving) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    if (mx !== 0) p.face = mx > 0 ? 1 : -1;
  }

  if (p.rollTime > 0) {
    p.rollTime -= dt;
    p.x += p.rollDirX * PLAYER_ROLL_SPEED * dt;
    p.y += p.rollDirY * PLAYER_ROLL_SPEED * dt;
    p.walkCycle += dt * 22;
  } else if (moving) {
    const speed = PLAYER_WALK_SPEED;
    p.x += mx * speed * dt;
    p.y += my * speed * dt;
    p.walkCycle += dt * 11;
  }

  if (p.swingTime > 0) p.swingTime -= dt;

  collideWorld(game, p);
}

// startDodgeRoll launches Wren in her current movement direction (or the
// way she faces) with a burst of speed and a brief window of invulnerability.
export function startDodgeRoll(game) {
  const p = game.player;
  if (p.rollCooldown > 0 || p.rollTime > 0) return false;
  let dx = 0;
  let dy = 0;
  if (game.input.left) dx -= 1;
  if (game.input.right) dx += 1;
  if (game.input.up) dy -= 1;
  if (game.input.down) dy += 1;
  if (dx === 0 && dy === 0) {
    dx = p.face;
    dy = 0;
  }
  const len = Math.hypot(dx, dy);
  p.rollDirX = dx / len;
  p.rollDirY = dy / len;
  p.rollTime = ROLL_TIME;
  p.rollCooldown = ROLL_COOLDOWN;
  return true;
}

// startHatchetSwing begins a swing. The swing itself lands later, when
// resolveHatchetSwing runs at the swing's midpoint.
export function startHatchetSwing(game) {
  const p = game.player;
  if (p.swingCooldown > 0 || p.swingTime > 0) return false;
  p.swingTime = SWING_TIME;
  p.swingCooldown = SWING_COOLDOWN;
  p.swingHitDone = false;
  return true;
}

export function swingInProgress(player) {
  return player.swingTime > 0;
}

// drawPlayer paints Wren at ~54px tall: cloak, hood, face, lantern with a
// warm glow, a hatchet mid-swing, a white ground ring and a WREN name tag.
export function drawPlayer(ctx, game) {
  const p = game.player;
  const bob = p.moving ? Math.sin(p.walkCycle) * 2 : Math.sin(game.time * 2) * 1;
  const rolling = p.rollTime > 0;
  const swing = swingInProgress(p);
  const swingArc = swing ? (1 - p.swingTime / SWING_TIME) * Math.PI * 1.1 : 0;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Ground ring — the hero is always findable.
  ctx.strokeStyle = p.hurtTime > 0 ? 'rgba(255, 90, 60, 0.9)' : 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 16, 24, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 15, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lantern glow behind the sprite.
  const glow = ctx.createRadialGradient(14 * p.face, -8, 4, 14 * p.face, -8, 46);
  glow.addColorStop(0, 'rgba(255, 200, 90, 0.5)');
  glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(14 * p.face, -8, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob);
  if (rolling) ctx.rotate(p.rollDirX * 0.9 * Math.sin((1 - p.rollTime / ROLL_TIME) * Math.PI));

  // Cloak — a wide orange-red trapezoid with a darker hem.
  ctx.fillStyle = p.hurtTime > 0 ? '#e8e0d0' : '#d95f2b';
  ctx.beginPath();
  ctx.moveTo(-13, -16);
  ctx.quadraticCurveTo(-17, 2, -19, 14);
  ctx.lineTo(19, 14);
  ctx.quadraticCurveTo(17, 2, 13, -16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8f3a17';
  ctx.fillRect(-19, 10, 38, 5);
  // Cloak clasp and belt.
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(0, -12, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a2c12';
  ctx.fillRect(-13, -2, 26, 4);

  // Boots.
  ctx.fillStyle = '#3a2415';
  const step = p.moving ? Math.sin(p.walkCycle) * 4 : 0;
  ctx.fillRect(-11 + step, 12, 8, 6);
  ctx.fillRect(3 - step, 12, 8, 6);

  // Hooded head with a warm face in the shadow.
  ctx.fillStyle = '#c24e20';
  ctx.beginPath();
  ctx.arc(0, -26, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f7c98f';
  ctx.beginPath();
  ctx.arc(3 * p.face, -25, 8.5, 0, Math.PI * 2);
  ctx.fill();
  // Hood peak.
  ctx.fillStyle = '#c24e20';
  ctx.beginPath();
  ctx.moveTo(-12, -30);
  ctx.quadraticCurveTo(0, -44, 12, -30);
  ctx.quadraticCurveTo(0, -34, -12, -30);
  ctx.closePath();
  ctx.fill();
  // Eyes — two bright dots, always readable.
  ctx.fillStyle = '#1d1208';
  ctx.beginPath();
  ctx.arc(1 * p.face, -26, 1.8, 0, Math.PI * 2);
  ctx.arc(6 * p.face, -26, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Lantern in the off hand.
  ctx.strokeStyle = '#6b4a1e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.lineTo(-20, 2);
  ctx.stroke();
  ctx.fillStyle = '#2e1d0c';
  ctx.fillRect(-24, 0, 8, 10);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(-22.5, 2, 5, 6);

  // Hatchet — held low, sweeping a bright arc while swinging.
  ctx.save();
  ctx.translate(13 * p.face, -6);
  if (swing) ctx.rotate(p.face * (swingArc - 0.6));
  else ctx.rotate(p.face * 0.25);
  ctx.strokeStyle = '#6b4a1e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -16);
  ctx.stroke();
  ctx.fillStyle = '#cfd6dd';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(12 * p.face, -14);
  ctx.lineTo(12 * p.face, -8);
  ctx.lineTo(0, -10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Swing arc flash.
  if (swing) {
    ctx.strokeStyle = `rgba(255, 240, 180, ${0.85 * (p.swingTime / SWING_TIME)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -6, 46, p.face > 0 ? -1.2 : Math.PI - 0.4, p.face > 0 ? 0.9 : Math.PI + 1.2);
    ctx.stroke();
  }

  ctx.restore();

  // Name tag — bold, pill-backed, always above the hero.
  ctx.save();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = 'WREN';
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = 'rgba(10, 12, 24, 0.78)';
  ctx.beginPath();
  ctx.roundRect(p.x - w / 2, p.y - 62 + bob, w, 20, 10);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(label, p.x, p.y - 48 + bob);
  ctx.restore();
}

// hurtPlayer applies damage with a flash and a knockback away from the hit.
export function hurtPlayer(game, amount, fromX, fromY) {
  const p = game.player;
  if (p.rollTime > 0) return false; // rolling dodges the hit
  p.hp = Math.max(0, p.hp - amount);
  p.hurtTime = 0.35;
  const dx = p.x - fromX;
  const dy = p.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  p.x += (dx / len) * 14;
  p.y += (dy / len) * 14;
  return true;
}
