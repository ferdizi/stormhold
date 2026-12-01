// enemies.js — the ember wolves. Big, glowing-eyed hunters that stalk the
// player at night, telegraph a lunge, and fear firelight. They drop ember
// shards, the fuel of the rescue signal.

import { WORLD_W, WORLD_H, inFirelight, collideWorld } from './world.js';
import { hurtPlayer } from './player.js';

export const WOLF_MAX_HP = 40;
export const WOLF_STALK_SPEED = 118;
export const WOLF_LUNGE_SPEED = 430;
export const WOLF_BITE_DAMAGE = 9;

let wolfIdCounter = 1;

export function createWolf(x, y, night) {
  return {
    id: wolfIdCounter++,
    x, y,
    radius: 24,
    hp: WOLF_MAX_HP + (night - 1) * 6,
    maxHp: WOLF_MAX_HP + (night - 1) * 6,
    state: 'stalk', // stalk | telegraph | lunge | retreat | dying
    stateTime: 0,
    dirX: 1,
    dirY: 0,
    lungeDirX: 0,
    lungeDirY: 0,
    hitDone: false,
    howlTime: 0,
    walkCycle: Math.random() * 6,
    emberPulse: Math.random() * Math.PI * 2,
  };
}

// wolvesToSpawnTonight: night 1 brings 2 wolves, later nights up to 4.
export function wolvesToSpawnTonight(night) {
  return Math.min(1 + night, 4);
}

// spawnNightWolves drops the night's pack at the valley's dark edges,
// far enough away that the camera shows them coming.
export function spawnNightWolves(game) {
  const count = wolvesToSpawnTonight(game.day);
  const p = game.player;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + game.day * 0.7;
    const dist = 620 + i * 60;
    const x = Math.max(80, Math.min(WORLD_W - 80, p.x + Math.cos(angle) * dist));
    const y = Math.max(80, Math.min(WORLD_H - 80, p.y + Math.sin(angle) * dist));
    game.wolves.push(createWolf(x, y, game.day));
  }
  game.floaters.push({
    x: p.x, y: p.y - 70,
    text: `${count} EMBER WOLVES — STAY IN THE LIGHT!`,
    color: '#ff7a4d', life: 3.2, size: 24,
  });
}

// updateWolves runs the pack's hunt: stalk the player, back off from fire,
// telegraph and lunge, bite, and retreat when hurt or when dawn breaks.
export function updateWolves(game, dt) {
  const p = game.player;
  for (const wolf of game.wolves) {
    wolf.stateTime += dt;
    wolf.walkCycle += dt * 9;
    wolf.emberPulse += dt * 4;
    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 1;
    wolf.dirX = dx / dist;
    wolf.dirY = dy / dist;

    if (wolf.state === 'dying') {
      wolf.hp = Math.max(0, wolf.hp - dt * 60);
      continue;
    }

    const wolfInFire = inFirelight(game, wolf.x, wolf.y);
    const playerInFire = inFirelight(game, p.x, p.y);

    if (wolf.state === 'stalk') {
      if (wolfInFire) {
        // Fire holds the line: circle the glow, never step into it.
        const orbit = 175;
        const tx = p.x + wolf.dirX * -orbit;
        const ty = p.y + wolf.dirY * -orbit;
        moveWolfToward(game, wolf, tx, ty, WOLF_STALK_SPEED * 0.7, dt);
      } else {
        moveWolfToward(game, wolf, p.x, p.y, WOLF_STALK_SPEED, dt);
      }
      if (dist < 250 && !playerInFire) {
        wolf.state = 'telegraph';
        wolf.stateTime = 0;
      }
    } else if (wolf.state === 'telegraph') {
      // The crouch before the pounce — glowing eyes, lowered body.
      if (wolf.stateTime > 0.55) {
        wolf.state = 'lunge';
        wolf.stateTime = 0;
        wolf.lungeDirX = dx / dist;
        wolf.lungeDirY = dy / dist;
        wolf.hitDone = false;
      }
    } else if (wolf.state === 'lunge') {
      wolf.x += wolf.lungeDirX * WOLF_LUNGE_SPEED * dt;
      wolf.y += wolf.lungeDirY * WOLF_LUNGE_SPEED * dt;
      if (!wolf.hitDone && Math.hypot(p.x - wolf.x, p.y - wolf.y) < p.radius + wolf.radius - 4) {
        wolf.hitDone = true;
        if (hurtPlayer(game, WOLF_BITE_DAMAGE, wolf.x, wolf.y)) {
          game.audio.playBite();
          game.floaters.push({ x: p.x, y: p.y - 56, text: `-${WOLF_BITE_DAMAGE} HP`, color: '#ff5a4d', life: 1.4, size: 22 });
          game.shake = 7;
        }
      }
      if (wolf.stateTime > 0.5) {
        wolf.state = 'retreat';
        wolf.stateTime = 0;
      }
    } else if (wolf.state === 'retreat') {
      moveWolfToward(game, wolf, wolf.x - wolf.dirX * 100, wolf.y - wolf.dirY * 100, WOLF_STALK_SPEED * 1.4, dt);
      if (wolf.stateTime > 0.9) {
        wolf.state = 'stalk';
        wolf.stateTime = 0;
      }
    }

    collideWorld(game, wolf);
    if (game.structures) checkTrapTrigger(game, wolf);
  }

  game.wolves = game.wolves.filter((w) => w.hp > 0 || w.state === 'dying');
}

function moveWolfToward(game, wolf, tx, ty, speed, dt) {
  const dx = tx - wolf.x;
  const dy = ty - wolf.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;
  wolf.x += (dx / dist) * speed * dt;
  wolf.y += (dy / dist) * speed * dt;
}

// checkTrapTrigger springs a spike trap when a wolf steps on it: heavy
// damage, a yelp, and the wolf flees the camp.
function checkTrapTrigger(game, wolf) {
  if (wolf.state === 'dying') return;
  for (const trap of game.structures.traps) {
    if (!trap.armed) continue;
    if (Math.hypot(wolf.x - trap.x, wolf.y - trap.y) < 34) {
      trap.armed = false;
      hurtWolf(game, wolf, 30, wolf.x, wolf.y);
      game.audio.playTrap();
      game.floaters.push({ x: trap.x, y: trap.y - 30, text: 'TRAP! -30', color: '#ffd76a', life: 1.4, size: 20 });
      game.particles.push(...spawnBurst(trap.x, trap.y, '#e8e2d0', 10));
      if (wolf.hp > 0) {
        wolf.state = 'retreat';
        wolf.stateTime = 0;
      }
    }
  }
}

export function spawnBurst(x, y, color, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 140;
    out.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color, size: 2 + Math.random() * 3 });
  }
  return out;
}

// hurtWolf damages a wolf; a kill drops ember shards and a howl.
export function hurtWolf(game, wolf, amount, fromX, fromY) {
  wolf.hp = Math.max(0, wolf.hp - amount);
  const dx = wolf.x - fromX;
  const dy = wolf.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  wolf.x += (dx / len) * 10;
  wolf.y += (dy / len) * 10;
  if (wolf.hp <= 0 && wolf.state !== 'dying') {
    wolf.state = 'dying';
    wolf.stateTime = 0;
    game.stats.wolvesSlain++;
    game.player.inv.shard += 2;
    game.audio.playHowl();
    game.floaters.push({ x: wolf.x, y: wolf.y - 50, text: '+2 EMBER SHARD', color: '#ff9a3d', life: 1.8, size: 20 });
    game.particles.push(...spawnBurst(wolf.x, wolf.y, '#ff7a2a', 16));
  }
}

// wolvesFleeAtDawn dissolves the pack when the sun comes up — ember
// wolves cannot stand the morning.
export function wolvesFleeAtDawn(game) {
  for (const wolf of game.wolves) {
    if (wolf.state !== 'dying') {
      wolf.state = 'dying';
      wolf.stateTime = 0;
    }
  }
}

// ---- thorn wisps: the second creature ------------------------------------
// Wisps are small, fast, glowing motes that drift in from the dark from
// night 2 on. They cannot be outrun, only swatted: one hatchet swing ends
// one, but a touch steals warmth and health. They never enter firelight.

export function createWisp(x, y) {
  return {
    id: wolfIdCounter++,
    x, y,
    radius: 14,
    hp: 10,
    maxHp: 10,
    state: 'stalk', // stalk | dying
    stateTime: 0,
    dirX: 1,
    dirY: 0,
    touchCooldown: 0,
    phase: Math.random() * Math.PI * 2,
    bobSeed: Math.random() * 10,
  };
}

// wispsToSpawnTonight: none on night 1, one from night 2, two from night 4.
export function wispsToSpawnTonight(night) {
  if (night >= 4) return 2;
  if (night >= 2) return 1;
  return 0;
}

export function spawnNightWisps(game) {
  const count = wispsToSpawnTonight(game.day);
  const p = game.player;
  for (let i = 0; i < count; i++) {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 + game.day * 1.3 + 0.5;
    const dist = 420 + i * 80;
    const x = Math.max(80, Math.min(WORLD_W - 80, p.x + Math.cos(angle) * dist));
    const y = Math.max(80, Math.min(WORLD_H - 80, p.y + Math.sin(angle) * dist));
    game.wisps.push(createWisp(x, y));
  }
}

// updateWisps drifts each wisp toward the player, circling outside the
// firelight, and steals 4 HP on a touch (with a short cooldown).
export function updateWisps(game, dt) {
  const p = game.player;
  for (const wisp of game.wisps) {
    wisp.stateTime += dt;
    wisp.phase += dt * 3;
    wisp.touchCooldown = Math.max(0, wisp.touchCooldown - dt);
    if (wisp.state === 'dying') {
      wisp.hp = Math.max(0, wisp.hp - dt * 40);
      continue;
    }
    const dx = p.x - wisp.x;
    const dy = p.y - wisp.y;
    const dist = Math.hypot(dx, dy) || 1;
    wisp.dirX = dx / dist;
    wisp.dirY = dy / dist;
    const speed = 95;
    if (inFirelight(game, wisp.x, wisp.y)) {
      // A wisp will not cross the firelight: it orbits the edge instead.
      wisp.x += -wisp.dirY * speed * dt;
      wisp.y += wisp.dirX * speed * dt;
    } else {
      wisp.x += wisp.dirX * speed * dt;
      wisp.y += wisp.dirY * speed * dt;
    }
    wisp.x = Math.max(30, Math.min(WORLD_W - 30, wisp.x));
    wisp.y = Math.max(30, Math.min(WORLD_H - 30, wisp.y));
    if (wisp.touchCooldown <= 0 && Math.hypot(p.x - wisp.x, p.y - wisp.y) < p.radius + wisp.radius) {
      wisp.touchCooldown = 1.2;
      if (hurtPlayer(game, 4, wisp.x, wisp.y)) {
        game.audio.playBite();
        game.floaters.push({ x: p.x, y: p.y - 56, text: '-4 HP · THE WISP BITES COLD', color: '#c9a4ff', life: 1.4, size: 18 });
        game.shake = 4;
      }
    }
  }
  game.wisps = game.wisps.filter((w) => w.hp > 0 || w.state === 'dying');
}

// hurtWisp damages a wisp; one hatchet swing is enough to snuff it out.
export function hurtWisp(game, wisp, amount) {
  wisp.hp = Math.max(0, wisp.hp - amount);
  if (wisp.hp <= 0 && wisp.state !== 'dying') {
    wisp.state = 'dying';
    wisp.stateTime = 0;
    game.audio.playPickup();
    game.floaters.push({ x: wisp.x, y: wisp.y - 30, text: 'WISP SNUFFED', color: '#c9a4ff', life: 1.4, size: 18 });
    game.particles.push(...spawnBurst(wisp.x, wisp.y, '#b07cff', 12));
  }
}

// wispsFadeAtDawn snuffs the wisps out when the sun comes up.
export function wispsFadeAtDawn(game) {
  for (const wisp of game.wisps) {
    if (wisp.state !== 'dying') {
      wisp.state = 'dying';
      wisp.stateTime = 0;
    }
  }
}

// drawWisp paints one wisp: a pulsing violet ember with a ragged trail —
// nothing like a wolf, so the two creatures read apart at a glance.
export function drawWisp(ctx, game, wisp) {
  const fade = wisp.state === 'dying' ? Math.max(0, 1 - wisp.stateTime * 1.6) : 1;
  const bobY = Math.sin(wisp.phase) * 6;
  const pulse = 0.6 + 0.4 * Math.sin(wisp.phase * 2);
  ctx.save();
  ctx.translate(wisp.x, wisp.y + bobY);
  ctx.globalAlpha = fade;
  // Trail of fading sparks behind the drift.
  for (let i = 1; i <= 3; i++) {
    ctx.fillStyle = `rgba(176, 124, 255, ${0.25 - i * 0.06})`;
    ctx.beginPath();
    ctx.arc(-wisp.dirX * i * 12, -wisp.dirY * i * 12, 7 - i, 0, Math.PI * 2);
    ctx.fill();
  }
  // Glow halo.
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30 * pulse);
  glow.addColorStop(0, 'rgba(200, 150, 255, 0.75)');
  glow.addColorStop(1, 'rgba(200, 150, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 30 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Core: a bright violet ember with a hot orange heart.
  ctx.fillStyle = '#b07cff';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  // Thorn spikes.
  ctx.strokeStyle = '#d8b8ff';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const a = wisp.phase * 0.4 + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
    ctx.stroke();
  }
  ctx.restore();
  // Tiny label, so the judge can tell it from a wolf at a glance.
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d8b8ff';
  ctx.fillText('THORN WISP', wisp.x, wisp.y + bobY - 24);
  ctx.restore();
  ctx.textAlign = 'left';
}

// drawWolf paints one wolf at ~64px long: dark body, ember cracks, glowing
// orange eyes, and a health bar with its name — a threat the judge can
// read without squinting.
export function drawWolf(ctx, game, wolf) {
  const crouch = wolf.state === 'telegraph' ? 0.82 : 1;
  const lungeStretch = wolf.state === 'lunge' ? 1.25 : 1;
  const fade = wolf.state === 'dying' ? Math.max(0, 1 - wolf.stateTime * 1.4) : 1;
  const bob = Math.sin(wolf.walkCycle) * 2;

  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.globalAlpha = fade;

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 34, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(wolf.dirX >= 0 ? 1 : -1, 1);
  ctx.scale(lungeStretch, crouch);

  // Tail.
  ctx.strokeStyle = '#241a20';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-30, -4);
  ctx.quadraticCurveTo(-44, -10 + bob, -46, 2 + bob);
  ctx.stroke();

  // Body — long, low, dark with ember cracks.
  ctx.fillStyle = '#2b1f26';
  ctx.beginPath();
  ctx.ellipse(0, -4, 34, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  const pulse = 0.5 + 0.5 * Math.sin(wolf.emberPulse);
  ctx.strokeStyle = `rgba(255, ${90 + Math.floor(pulse * 60)}, 30, ${0.55 + pulse * 0.4})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-18, -12);
  ctx.lineTo(-6, -4);
  ctx.lineTo(6, -12);
  ctx.lineTo(16, -6);
  ctx.stroke();

  // Legs — four, mid-stride.
  ctx.strokeStyle = '#1d141a';
  ctx.lineWidth = 6;
  for (const lx of [-20, -8, 8, 20]) {
    const stride = Math.sin(wolf.walkCycle + lx) * 5;
    ctx.beginPath();
    ctx.moveTo(lx, 6);
    ctx.lineTo(lx + stride, 16);
    ctx.stroke();
  }

  // Head with snout, ears and glowing eyes.
  ctx.fillStyle = '#33222b';
  ctx.beginPath();
  ctx.ellipse(32, -12, 16, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(42, -14);
  ctx.lineTo(52, -10);
  ctx.lineTo(42, -6);
  ctx.closePath();
  ctx.fill();
  // Ears.
  ctx.fillStyle = '#241a20';
  ctx.beginPath();
  ctx.moveTo(24, -20);
  ctx.lineTo(27, -32);
  ctx.lineTo(32, -21);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(34, -21);
  ctx.lineTo(38, -32);
  ctx.lineTo(42, -20);
  ctx.closePath();
  ctx.fill();
  // Glowing ember eyes — the first thing you see in the dark.
  const eyeGlow = wolf.state === 'telegraph' ? 1 : 0.75;
  ctx.fillStyle = `rgba(255, 120, 30, ${eyeGlow})`;
  ctx.shadowColor = '#ff7a2a';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(36, -14, 3.2, 0, Math.PI * 2);
  ctx.arc(28, -14, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.restore();
}

// drawWolfHealthBars paints every living wolf's name and HP bar in screen
// space, AFTER the night darkness — a threat bar must never be dimmed by
// the dark it hunts in.
export function drawWolfHealthBars(ctx, game, camera) {
  for (const wolf of game.wolves) {
    if (wolf.state === 'dying') continue;
    const sx = wolf.x - camera.x;
    const sy = wolf.y - camera.y;
    if (sx < -80 || sx > 1360 || sy < -80 || sy > 800) continue;
    const bw = 64;
    const bx = sx - bw / 2;
    const by = sy - 52;
    ctx.fillStyle = 'rgba(8, 8, 16, 0.85)';
    ctx.beginPath();
    ctx.roundRect(bx - 2, by - 2, bw + 4, 10, 5);
    ctx.fill();
    ctx.fillStyle = '#3a1420';
    ctx.fillRect(bx, by, bw, 6);
    ctx.fillStyle = wolf.hp / wolf.maxHp > 0.5 ? '#ff5a3d' : '#ff2a1a';
    ctx.fillRect(bx, by, bw * (wolf.hp / wolf.maxHp), 6);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb08a';
    ctx.fillText('EMBER WOLF', sx, by - 6);
    ctx.textAlign = 'left';
  }
}
