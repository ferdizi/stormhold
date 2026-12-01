// scenes.js — deterministic staged states for the four screenshots.
// ?shot=cover|day|night|storm sets the whole game (time, weather, player,
// wolves, structures, inventory, floaters) to one composed moment, so the
// screenshots are real renders of the game's own code, frozen mid-action.
// These states are staged, never edited or composited afterwards.

import { CAMP } from './world.js';
import { createWolf, createWisp } from './enemies.js';

const SCENE_NAMES = ['cover', 'day', 'night', 'storm'];

export function sceneFromQuery() {
  try {
    const shot = new URLSearchParams(window.location.search).get('shot');
    return SCENE_NAMES.includes(shot) ? shot : null;
  } catch {
    return null;
  }
}

function resetShotState(game) {
  game.wolves = [];
  game.wisps = [];
  game.particles = [];
  game.floaters = [];
  game.structures = { fires: [], torches: [], walls: [], traps: [], signal: null };
  game.shake = 0;
  game.craftFlash = 0;
  game.weather = {
    rain: 0, wind: 0.3, windTarget: 0.3, windGust: 0,
    lightningTimer: 8, flash: 0, fog: 0.1, drops: [],
  };
}

function placePlayerAtCamp(game, dx, dy, face = 1) {
  game.player.x = CAMP.x + dx;
  game.player.y = CAMP.y + dy;
  game.player.face = face;
  game.player.rollTime = 0;
  game.player.swingTime = 0;
}

function commonCamp(game) {
  // The lived-in camp every scene shares: a lit campfire, torches on the
  // ring, a palisade wall and a set spike trap.
  game.structures.fires.push({ x: CAMP.x, y: CAMP.y + 30, lit: true });
  game.structures.torches.push({ x: CAMP.x - 150, y: CAMP.y - 60 });
  game.structures.torches.push({ x: CAMP.x + 150, y: CAMP.y - 60 });
  game.structures.walls.push({ x: CAMP.x - 40, y: CAMP.y + 150 });
  game.structures.walls.push({ x: CAMP.x + 60, y: CAMP.y + 150 });
  game.structures.traps.push({ x: CAMP.x + 130, y: CAMP.y + 90, armed: true });
}

function applyCover(game) {
  // Dusk of night 2: Wren at the lit campfire, a wolf mid-lunge at her,
  // walls and traps standing, full HUD, the rescue half-built.
  game.day = 2;
  game.phase = 'night';
  game.phaseTime = 6;
  game.time = 81;
  game.weather.rain = 0.35;
  game.weather.wind = 0.6;
  game.weather.lightningTimer = 6;
  placePlayerAtCamp(game, -40, -50, -1);
  game.player.hp = 82;
  game.player.hunger = 64;
  game.player.inv = { wood: 14, stone: 8, berry: 6, fiber: 5, shard: 2, meal: 1, bandage: 1 };
  commonCamp(game);
  const wolf = createWolf(CAMP.x - 230, CAMP.y - 20, 2);
  wolf.state = 'lunge';
  wolf.stateTime = 0.2;
  wolf.lungeDirX = 1;
  wolf.lungeDirY = 0.1;
  wolf.hp = 26;
  game.wolves.push(wolf);
  const stalker = createWolf(CAMP.x + 280, CAMP.y - 170, 2);
  stalker.state = 'stalk';
  game.wolves.push(stalker);
  game.wisps.push(createWisp(CAMP.x + 200, CAMP.y - 230));
  game.floaters.push({ x: CAMP.x - 70, y: CAMP.y - 110, text: '+2 WOOD', color: '#ffd76a', life: 2, size: 22 });
  game.floaters.push({ x: CAMP.x + 280, y: CAMP.y - 100, text: 'CRITICAL!', color: '#ff9a3d', life: 2, size: 22 });
}

function applyDay(game) {
  // Bright day 2: Wren mid-swing at a pine, chips flying, floaters rising,
  // a felled stump nearby, berries on the bush, pond in view.
  game.day = 2;
  game.phase = 'day';
  game.phaseTime = 30;
  game.time = 105;
  game.weather.rain = 0.06;
  game.weather.wind = 0.3;
  game.weather.fog = 0.05;
  // Pick a pine near camp that stands clear of any rock, so Wren is
  // visibly chopping wood — never swinging at a boulder by mistake.
  const nearCamp = game.world.pines
    .filter((p) => !p.fallen)
    .sort((a, b) => Math.hypot(a.x - (CAMP.x - 90), a.y - (CAMP.y - 60)) - Math.hypot(b.x - (CAMP.x - 90), b.y - (CAMP.y - 60)));
  const pine = nearCamp.find((p) => game.world.rocks.every((r) => Math.hypot(r.x - p.x, r.y - p.y) > 110)) || nearCamp[0];
  const chopX = pine ? pine.x : CAMP.x - 90;
  const chopY = pine ? pine.y : CAMP.y - 60;
  if (pine) pine.hitsLeft = 1;
  placePlayerAtCamp(game, chopX - CAMP.x - 64, chopY - CAMP.y + 24, 1);
  game.player.swingTime = 0.14;
  game.player.swingCooldown = 0.2;
  game.player.hp = 94;
  game.player.hunger = 78;
  game.player.inv = { wood: 9, stone: 4, berry: 3, fiber: 4, shard: 0, meal: 0, bandage: 0 };
  game.structures.fires.push({ x: CAMP.x, y: CAMP.y + 30, lit: true });
  game.structures.torches.push({ x: CAMP.x - 150, y: CAMP.y - 60 });
  game.floaters.push({ x: chopX, y: chopY - 90, text: '+2 WOOD', color: '#ffd76a', life: 2, size: 24 });
  game.floaters.push({ x: chopX + 40, y: chopY - 60, text: '+2 WOOD', color: '#ffd76a', life: 1.6, size: 20 });
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    game.particles.push({
      x: chopX, y: chopY - 30, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 - 60,
      life: 0.5, maxLife: 0.9, color: '#c9a86a', size: 3,
    });
  }
}

function applyNight(game) {
  // Night 4: three wolves attacking at once, torches burning, lightning
  // flashing, Wren hurt and cold — the survival pressure, visible.
  game.day = 4;
  game.phase = 'night';
  game.phaseTime = 32;
  game.time = 267;
  game.weather.rain = 0.55;
  game.weather.wind = 0.85;
  game.weather.flash = 0.55;
  game.weather.lightningTimer = 5;
  // Wren is caught OUTSIDE the firelight here — that is why she is
  // freezing, and why the fire glow at camp (right) is her only safety.
  placePlayerAtCamp(game, -280, 40, 1);
  game.player.hp = 41;
  game.player.hunger = 38;
  game.player.inv = { wood: 11, stone: 6, berry: 2, fiber: 3, shard: 2, meal: 1, bandage: 0 };
  game.player.freezing = true;
  commonCamp(game);
  const lunger = createWolf(CAMP.x - 430, CAMP.y + 60, 4);
  lunger.state = 'lunge';
  lunger.stateTime = 0.15;
  lunger.lungeDirX = 1;
  lunger.lungeDirY = -0.1;
  lunger.hp = 18;
  game.wolves.push(lunger);
  const tele = createWolf(CAMP.x - 160, CAMP.y + 180, 4);
  tele.state = 'telegraph';
  tele.stateTime = 0.3;
  tele.hp = 40;
  game.wolves.push(tele);
  const stalker = createWolf(CAMP.x + 230, CAMP.y - 120, 4);
  stalker.state = 'stalk';
  stalker.hp = 31;
  game.wolves.push(stalker);
  game.wisps.push(createWisp(CAMP.x - 100, CAMP.y + 260));
  game.floaters.push({ x: CAMP.x - 280, y: CAMP.y - 40, text: '-9 HP', color: '#ff5a4d', life: 2, size: 24 });
}

function applyStorm(game) {
  // Night 5, the storm peak: heavy rain, the signal pyre raised at 75%,
  // the build panel glowing on the signal row, Wren feeding the pyre.
  game.day = 5;
  game.phase = 'night';
  game.phaseTime = 40;
  game.time = 335;
  game.weather.rain = 0.9;
  game.weather.wind = 1.1;
  game.weather.lightningTimer = 3;
  game.weather.flash = 0.25;
  // Wren stands by the campfire, clear of the pyre, facing the signal
  // she is about to light.
  placePlayerAtCamp(game, 60, 90, 1);
  game.player.hp = 68;
  game.player.hunger = 52;
  game.player.inv = { wood: 2, stone: 3, berry: 4, fiber: 6, shard: 1, meal: 2, bandage: 1 };
  game.craftFlash = 2;
  commonCamp(game);
  game.structures.signal = { x: CAMP.x + 190, y: CAMP.y - 60, lit: false, progress: 75 };
  const dead = createWolf(CAMP.x - 220, CAMP.y + 90, 5);
  dead.state = 'dying';
  dead.stateTime = 0.4;
  dead.hp = 0;
  game.wolves.push(dead);
  const stalker = createWolf(CAMP.x - 320, CAMP.y + 220, 5);
  stalker.state = 'stalk';
  stalker.hp = 46;
  game.wolves.push(stalker);
  game.wisps.push(createWisp(CAMP.x - 180, CAMP.y - 200));
  game.floaters.push({ x: CAMP.x - 220, y: CAMP.y + 130, text: '+2 EMBER SHARD', color: '#ff9a3d', life: 2, size: 20 });
}

// applyShot stages one of the four scenes. In shot mode the main loop
// keeps rendering (flames flicker, rain falls) but the clock and the
// wolves' AI are frozen, so any frame is the composed moment.
export function applyShot(game, name) {
  resetShotState(game);
  game.shot = name;
  game.shotMode = true;
  game.mode = 'play';
  if (name === 'cover') applyCover(game);
  else if (name === 'day') applyDay(game);
  else if (name === 'night') applyNight(game);
  else if (name === 'storm') applyStorm(game);
}
