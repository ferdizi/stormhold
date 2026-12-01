// main.js — STORMHOLD boot and game loop. Owns the game state, the clock
// that turns day into night, input, gathering, combat resolution and the
// draw order. The world, the player, the wolves, the crafting, the weather,
// the HUD and the audio each live in their own module; this file wires them.

import { WORLD_W, WORLD_H, CAMP, generateWorld, inFirelight, drawValleyFloor, drawGrassTuft, drawPine, drawFallenPine, drawRock, drawBush, drawCampfire, drawTorch, drawWall, drawTrap, drawSignalFire } from './world.js';
import { createPlayer, updatePlayer, drawPlayer, startDodgeRoll, startHatchetSwing, swingInProgress, SWING_TIME, SWING_REACH } from './player.js';
import { spawnNightWolves, updateWolves, hurtWolf, wolvesFleeAtDawn, drawWolf, drawWolfHealthBars, spawnBurst, spawnNightWisps, updateWisps, hurtWisp, wispsFadeAtDawn, drawWisp } from './enemies.js';
import { RECIPES, craft, lightSignalFire } from './crafting.js';
import { palettesForPhase, updateWeather, drawRain, drawLightningFlash, drawFog, drawDarkness, drawStars } from './weather.js';
import { drawHUD, drawFloaters, drawTitleScreen, drawPausedScreen, drawEndScreen, objectiveText } from './hud.js';
import { createAudio, initAudio, setMuted, playChop, playPickup, playEat, updateAmbience } from './audio.js';
import { sceneFromQuery, applyShot } from './scenes.js';

export const DAY_LEN = 65;
export const DUSK_LEN = 10;
export const NIGHT_LEN = 60;
export const TOTAL_NIGHTS = 5;

// createGame builds the whole state: world, player, structures, weather,
// inventory, stats and the camera. Nothing here reads the network.
export function createGame(canvas) {
  const game = {
    canvas,
    ctx: canvas.getContext('2d'),
    W: 1280,
    H: 720,
    mode: 'title', // title | play | paused | won | lost
    time: 0,
    day: 1,
    phase: 'day', // day | dusk | night
    phaseTime: 0,
    dayLen: DAY_LEN,
    duskLen: DUSK_LEN,
    nightLen: NIGHT_LEN,
    world: generateWorld(20261201),
    player: createPlayer(CAMP.x, CAMP.y + 60),
    structures: { fires: [], torches: [], walls: [], traps: [], signal: null },
    wolves: [],
    wisps: [],
    particles: [],
    floaters: [],
    weather: {
      rain: 0.06, wind: 0.3, windTarget: 0.3, windGust: 0,
      lightningTimer: 12, flash: 0, fog: 0.1, drops: [],
    },
    camera: { x: 0, y: 0 },
    input: { left: false, right: false, up: false, down: false },
    audio: createAudio(),
    stats: { woodGathered: 0, stoneGathered: 0, wolvesSlain: 0, crafted: 0, mealsCooked: 0, nightsSurvived: 0, winTime: 0 },
    shake: 0,
    craftFlash: 0,
    shot: null,
    shotMode: false,
    banner: null,
  };
  return game;
}

// ---- gathering ------------------------------------------------------------

// nearestGatherable finds the closest thing Wren can work on: a standing
// pine, a rock, a berry bush or a tuft of fiber grass.
function nearestGatherable(game) {
  const p = game.player;
  let best = null;
  let bestDist = 86;
  for (const pine of game.world.pines) {
    if (pine.fallen) continue;
    const d = Math.hypot(pine.x - p.x, pine.y - p.y);
    if (d < bestDist) { best = { kind: 'pine', obj: pine, dist: d }; bestDist = d; }
  }
  for (const rock of game.world.rocks) {
    if (rock.depleted) continue;
    const d = Math.hypot(rock.x - p.x, rock.y - p.y);
    if (d < bestDist) { best = { kind: 'rock', obj: rock, dist: d }; bestDist = d; }
  }
  for (const bush of game.world.bushes) {
    if (bush.berries <= 0) continue;
    const d = Math.hypot(bush.x - p.x, bush.y - p.y);
    if (d < bestDist) { best = { kind: 'bush', obj: bush, dist: d }; bestDist = d; }
  }
  for (const tuft of game.world.grass) {
    if (!tuft.hasFiber) continue;
    const d = Math.hypot(tuft.x - p.x, tuft.y - p.y);
    if (d < bestDist) { best = { kind: 'grass', obj: tuft, dist: d }; bestDist = d; }
  }
  return best;
}

// gatherAt uses E on the nearest gatherable: a chop, a pick or a pluck,
// each with its own yield, sound, particles and floating text.
function gatherAt(game, target) {
  const p = game.player;
  if (!target) return;
  if (target.kind === 'pine') {
    chopPine(game, target.obj);
  } else if (target.kind === 'rock') {
    mineRock(game, target.obj);
  } else if (target.kind === 'bush') {
    target.obj.berries = 0;
    p.inv.berry += 2;
    game.audio.playPickup();
    game.floaters.push({ x: target.obj.x, y: target.obj.y - 40, text: '+2 BERRY', color: '#ff8a9a', life: 1.5, size: 20 });
    game.particles.push(...spawnBurst(target.obj.x, target.obj.y - 10, '#e84a4a', 8));
  } else if (target.kind === 'grass') {
    target.obj.hasFiber = false;
    p.inv.fiber += 2;
    game.audio.playPickup();
    game.floaters.push({ x: target.obj.x, y: target.obj.y - 40, text: '+2 FIBER', color: '#e8d27a', life: 1.5, size: 20 });
    game.particles.push(...spawnBurst(target.obj.x, target.obj.y - 10, '#e8d27a', 8));
  }
}

function chopPine(game, pine) {
  const p = game.player;
  pine.hitsLeft--;
  pine.shake = 1;
  p.inv.wood += 2;
  game.stats.woodGathered += 2;
  game.audio.playChop();
  game.floaters.push({ x: pine.x, y: pine.y - 90, text: '+2 WOOD', color: '#ffd76a', life: 1.5, size: 22 });
  game.particles.push(...spawnBurst(pine.x, pine.y - 40, '#c9a86a', 10));
  if (pine.hitsLeft <= 0) {
    pine.fallen = true;
    p.inv.wood += 2;
    game.stats.woodGathered += 2;
    game.floaters.push({ x: pine.x, y: pine.y - 110, text: 'TREE DOWN! +2 WOOD', color: '#ffd76a', life: 1.8, size: 20 });
  }
}

function mineRock(game, rock) {
  const p = game.player;
  rock.hitsLeft--;
  rock.shake = 1;
  p.inv.stone += 2;
  game.stats.stoneGathered += 2;
  game.audio.playChop();
  game.floaters.push({ x: rock.x, y: rock.y - 50, text: '+2 STONE', color: '#cfd6dd', life: 1.5, size: 22 });
  game.particles.push(...spawnBurst(rock.x, rock.y - 10, '#9aa0a8', 10));
  if (rock.hitsLeft <= 0) {
    rock.depleted = true;
    game.floaters.push({ x: rock.x, y: rock.y - 70, text: 'ROCK MINED OUT', color: '#cfd6dd', life: 1.6, size: 18 });
  }
}

// resolveHatchetSwing lands the swing at its midpoint: wolves in the arc
// take damage, and a pine or rock in reach takes a chop.
function resolveHatchetSwing(game) {
  const p = game.player;
  let hitSomething = false;
  for (const wolf of game.wolves) {
    if (wolf.state === 'dying') continue;
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d < SWING_REACH + wolf.radius) {
      hurtWolf(game, wolf, 15, p.x, p.y);
      game.floaters.push({ x: wolf.x, y: wolf.y - 56, text: '-15', color: '#ffd76a', life: 1.2, size: 22 });
      game.particles.push(...spawnBurst(wolf.x, wolf.y - 10, '#ff7a2a', 8));
      hitSomething = true;
    }
  }
  for (const wisp of game.wisps) {
    if (wisp.state === 'dying') continue;
    const d = Math.hypot(wisp.x - p.x, wisp.y - p.y);
    if (d < SWING_REACH + wisp.radius) {
      hurtWisp(game, wisp, 15);
      hitSomething = true;
    }
  }
  const target = nearestGatherable(game);
  if (target && (target.kind === 'pine' || target.kind === 'rock') && target.dist < SWING_REACH + 10) {
    if (target.kind === 'pine') chopPine(game, target.obj);
    else mineRock(game, target.obj);
    hitSomething = true;
  }
  if (hitSomething) game.audio.playChop();
}

// eatFood spends the best food in the pack: a cooked meal first, then a
// bandage for healing, then a raw berry.
function eatFood(game) {
  const p = game.player;
  if (p.inv.meal > 0) {
    p.inv.meal--;
    p.hunger = Math.min(100, p.hunger + 40);
    p.hp = Math.min(100, p.hp + 10);
    game.audio.playEat();
    game.floaters.push({ x: p.x, y: p.y - 60, text: '+40 HUNGER · +10 HP', color: '#ffd76a', life: 1.6, size: 19 });
  } else if (p.inv.bandage > 0) {
    p.inv.bandage--;
    p.hp = Math.min(100, p.hp + 25);
    game.audio.playEat();
    game.floaters.push({ x: p.x, y: p.y - 60, text: '+25 HP', color: '#bfe8a8', life: 1.6, size: 19 });
  } else if (p.inv.berry > 0) {
    p.inv.berry--;
    p.hunger = Math.min(100, p.hunger + 12);
    game.audio.playEat();
    game.floaters.push({ x: p.x, y: p.y - 60, text: '+12 HUNGER', color: '#ff8a9a', life: 1.6, size: 19 });
  } else {
    game.floaters.push({ x: p.x, y: p.y - 60, text: 'NOTHING TO EAT — GATHER BERRIES', color: '#ff9a8a', life: 1.8, size: 18 });
  }
}

// ---- the day-night clock --------------------------------------------------

// updateClock turns the phase wheel: day, a short dusk, night, then dawn.
// Nightfall spawns the wolves; dawn burns them away and regrows the food.
function updateClock(game, dt) {
  game.phaseTime += dt;
  if (game.phase === 'day' && game.phaseTime >= game.dayLen) {
    game.phase = 'dusk';
    game.phaseTime = 0;
    game.banner = { text: objectiveText(game), t: 3 };
  } else if (game.phase === 'dusk' && game.phaseTime >= game.duskLen) {
    game.phase = 'night';
    game.phaseTime = 0;
    spawnNightWolves(game);
    spawnNightWisps(game);
    game.audio.playHowl();
    game.banner = { text: objectiveText(game), t: 3 };
  } else if (game.phase === 'night' && game.phaseTime >= game.nightLen) {
    game.day++;
    game.stats.nightsSurvived++;
    wolvesFleeAtDawn(game);
    wispsFadeAtDawn(game);
    for (const bush of game.world.bushes) bush.berries = 3;
    for (const tuft of game.world.grass) tuft.hasFiber = true;
    if (game.day > TOTAL_NIGHTS) {
      game.phase = 'day';
      game.phaseTime = 0;
      game.floaters.push({ x: game.player.x, y: game.player.y - 70, text: 'FINAL DAWN — LIGHT THE SIGNAL FIRE [7]', color: '#ffd76a', life: 3.5, size: 22 });
    } else {
      game.phase = 'day';
      game.phaseTime = 0;
      game.floaters.push({ x: game.player.x, y: game.player.y - 70, text: `DAWN OF DAY ${game.day} — YOU SURVIVED THE NIGHT`, color: '#ffd76a', life: 3, size: 22 });
    }
    game.banner = { text: objectiveText(game), t: 3 };
  }
}

// updateSurvival drains hunger, freezes Wren outside the firelight at
// night, and warms her back up beside a fire.
function updateSurvival(game, dt) {
  const p = game.player;
  p.hunger = Math.max(0, p.hunger - dt * 0.32);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - dt * 2);
  }
  const warm = inFirelight(game, p.x, p.y);
  p.warm = warm;
  if (game.phase === 'night' && !warm) {
    const coldRate = 1 + (game.day - 1) * 0.25;
    p.hp = Math.max(0, p.hp - dt * coldRate);
    p.freezing = true;
    if (Math.random() < dt * 0.25) {
      game.floaters.push({ x: p.x, y: p.y - 60, text: 'FREEZING…', color: '#aed4ff', life: 1.4, size: 18 });
    }
  } else {
    p.freezing = false;
    if (warm && p.hp < 100) p.hp = Math.min(100, p.hp + dt * 0.6);
  }
  if (p.hp <= 0) {
    game.mode = 'lost';
    game.audio.playThunder();
  }
}

// ---- input ----------------------------------------------------------------

const KEY_MAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

function bindInput(game) {
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    const dir = KEY_MAP[e.code];
    if (dir) game.input[dir] = true;

    if (game.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      startGame(game);
      return;
    }
    if ((game.mode === 'won' || game.mode === 'lost') && e.code === 'KeyR') {
      restartGame(game);
      return;
    }
    if (game.mode !== 'play') return;
    if (e.code === 'KeyP') {
      game.mode = 'paused';
      return;
    }
    if (e.code === 'KeyM') {
      setMuted(game.audio, !game.audio.muted);
      return;
    }
    if (e.code === 'KeyE') gatherAt(game, nearestGatherable(game));
    if (e.code === 'KeyQ') eatFood(game);
    if (e.code === 'Space') {
      const wolfNear = game.wolves.some((w) => w.state !== 'dying' && Math.hypot(w.x - game.player.x, w.y - game.player.y) < 120);
      const target = nearestGatherable(game);
      const chopNear = target && (target.kind === 'pine' || target.kind === 'rock') && target.dist < SWING_REACH + 10;
      if (wolfNear || chopNear) startHatchetSwing(game);
      else startDodgeRoll(game);
    }
    if (/^Digit[1-7]$/.test(e.code)) {
      const recipe = RECIPES[Number(e.code.slice(5)) - 1];
      if (recipe) tryCraftKey(game, recipe);
    }
  });
  window.addEventListener('keyup', (e) => {
    const dir = KEY_MAP[e.code];
    if (dir) game.input[dir] = false;
  });
  window.addEventListener('blur', () => {
    game.input.left = game.input.right = game.input.up = game.input.down = false;
  });
}

// tryCraftKey runs a build key, with the signal fire's lighting as a
// special case: once the five nights are done, [7] lights the pyre.
function tryCraftKey(game, recipe) {
  if (recipe.place === 'signal' && game.structures.signal && !game.structures.signal.lit) {
    if (game.day > TOTAL_NIGHTS) {
      lightSignalFire(game);
    } else {
      game.floaters.push({ x: game.player.x, y: game.player.y - 60, text: 'LIGHT IT AT DAWN AFTER NIGHT 5', color: '#ffd76a', life: 2, size: 19 });
    }
    return;
  }
  if (craft(game, recipe)) {
    game.craftFlash = 1.5;
    if (recipe.place === 'meal') game.stats.mealsCooked++;
  }
}

function startGame(game) {
  initAudio(game.audio);
  game.mode = 'play';
}

function restartGame(game) {
  const fresh = createGame(game.canvas);
  fresh.mode = 'play';
  fresh.audio = game.audio;
  Object.keys(game).forEach((k) => { delete game[k]; });
  Object.assign(game, fresh);
}

// ---- update ---------------------------------------------------------------

function update(game, dt) {
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt * 22);
  game.craftFlash = Math.max(0, game.craftFlash - dt);
  if (game.banner) {
    game.banner.t -= dt;
    if (game.banner.t <= 0) game.banner = null;
  }

  if (game.mode !== 'play') {
    // The title screen still breathes: weather drifts behind the overlay.
    if (game.mode === 'title') updateWeather(game, dt);
    return;
  }

  if (game.shotMode) {
    // Screenshot mode: flames flicker and rain falls, but the staged
    // moment never moves — floaters, wolves and the clock are frozen.
    updateWeather(game, dt);
    updateAmbience(game.audio, game);
    updateCamera(game, dt);
    return;
  }

  updateClock(game, dt);
  updateWeather(game, dt);
  updatePlayer(game, dt);

  // The swing lands at its midpoint.
  const p = game.player;
  if (swingInProgress(p) && !p.swingHitDone && p.swingTime <= SWING_TIME / 2) {
    p.swingHitDone = true;
    resolveHatchetSwing(game);
  }

  updateWolves(game, dt);
  updateWisps(game, dt);
  updateSurvival(game, dt);
  updateParticles(game, dt);
  updateFloaters(game, dt);
  updateAmbience(game.audio, game);
  updateCamera(game, dt);

  for (const pine of game.world.pines) pine.shake = Math.max(0, pine.shake - dt * 3);
  for (const rock of game.world.rocks) rock.shake = Math.max(0, rock.shake - dt * 3);
}

function updateParticles(game, dt) {
  for (const pt of game.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 160 * dt;
    pt.life -= dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
}

function updateFloaters(game, dt) {
  for (const f of game.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);
}

function updateCamera(game, dt) {
  const p = game.player;
  const tx = Math.max(0, Math.min(WORLD_W - 1280, p.x - 640));
  const ty = Math.max(0, Math.min(WORLD_H - 720, p.y - 360));
  const snap = game.shotMode ? 1 : 1 - Math.pow(0.001, dt);
  game.camera.x += (tx - game.camera.x) * snap;
  game.camera.y += (ty - game.camera.y) * snap;
}

// ---- draw -----------------------------------------------------------------

function draw(game) {
  const ctx = game.ctx;
  const palette = palettesForPhase(game);
  ctx.clearRect(0, 0, 1280, 720);

  drawStars(ctx, game, game.camera);

  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;

  ctx.save();
  ctx.translate(-Math.round(game.camera.x + shakeX), -Math.round(game.camera.y + shakeY));

  drawValleyFloor(ctx, game, palette);

  for (const tuft of game.world.grass) {
    drawGrassTuft(ctx, tuft, palette, game.weather.wind + game.weather.windGust, game.time);
  }

  // One y-sorted pass for everything that stands on the ground, so Wren
  // walks behind pines and in front of the campfire exactly as she should.
  const drawables = [];
  for (const pine of game.world.pines) drawables.push({ y: pine.y, draw: () => (pine.fallen ? drawFallenPine(ctx, pine, palette) : drawPine(ctx, pine, game, palette)) });
  for (const rock of game.world.rocks) drawables.push({ y: rock.y, draw: () => drawRock(ctx, rock, palette) });
  for (const bush of game.world.bushes) drawables.push({ y: bush.y, draw: () => drawBush(ctx, bush, palette) });
  for (const wall of game.structures.walls) drawables.push({ y: wall.y, draw: () => drawWall(ctx, wall, palette) });
  for (const trap of game.structures.traps) drawables.push({ y: trap.y, draw: () => drawTrap(ctx, trap, palette, trap.armed) });
  for (const torch of game.structures.torches) drawables.push({ y: torch.y, draw: () => drawTorch(ctx, torch, game, palette) });
  for (const fire of game.structures.fires) drawables.push({ y: fire.y, draw: () => drawCampfire(ctx, fire, game, palette) });
  if (game.structures.signal) {
    const s = game.structures.signal;
    drawables.push({ y: s.y, draw: () => drawSignalFire(ctx, s, game, palette) });
  }
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game) });
  for (const wolf of game.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, game, wolf) });
  for (const wisp of game.wisps) drawables.push({ y: wisp.y, draw: () => drawWisp(ctx, game, wisp) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  drawParticles(ctx, game);
  drawFloaters(ctx, game);

  ctx.restore();

  // Night, rain, lightning and fog lie over the world, under the HUD.
  drawDarkness(ctx, game, palette, game.camera);
  drawWolfHealthBars(ctx, game, game.camera);
  drawRain(ctx, game);
  drawLightningFlash(ctx, game);
  drawFog(ctx, game);

  if (game.mode !== 'title') drawHUD(ctx, game);
  if (game.mode === 'title') drawTitleScreen(ctx, game);
  if (game.mode === 'paused') drawPausedScreen(ctx, game);
  if (game.mode === 'won' || game.mode === 'lost') drawEndScreen(ctx, game);
}

function drawParticles(ctx, game) {
  for (const pt of game.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

// ---- boot -----------------------------------------------------------------

function boot() {
  const canvas = document.getElementById('game');
  if (!canvas || !canvas.getContext) {
    const fallback = document.getElementById('fallback');
    if (fallback) fallback.hidden = false;
    return;
  }
  const game = createGame(canvas);
  bindInput(game);

  // Deterministic screenshot states: ?shot=cover|day|night|storm.
  const shot = sceneFromQuery();
  if (shot) {
    applyShot(game, shot);
    updateCamera(game, 1);
  }

  let last = performance.now();
  function frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    update(game, dt);
    draw(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
