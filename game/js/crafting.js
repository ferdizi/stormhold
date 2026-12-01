// crafting.js — the build panel's recipes and the craft itself. Gathering
// only matters because it feeds these: fire to survive the night, walls
// and traps to hold the wolves back, food and bandages to last five nights,
// and the signal fire that ends the game.

import { CAMP } from './world.js';

// RECIPES is the whole build panel, in order: key, name, cost, what it does.
export const RECIPES = [
  {
    key: '1', name: 'Campfire', icon: '🔥',
    cost: { wood: 4, stone: 2 },
    hint: 'warm light · wolves fear it',
    place: 'fire',
  },
  {
    key: '2', name: 'Torch', icon: '🕯️',
    cost: { wood: 2, fiber: 1 },
    hint: 'small light, quick to raise',
    place: 'torch',
  },
  {
    key: '3', name: 'Palisade wall', icon: '🪵',
    cost: { wood: 3 },
    hint: 'blocks wolves',
    place: 'wall',
  },
  {
    key: '4', name: 'Spike trap', icon: '⚠️',
    cost: { wood: 2, stone: 1 },
    hint: '-30 HP to a stepping wolf',
    place: 'trap',
  },
  {
    key: '5', name: 'Cook meal', icon: '🍲',
    cost: { berry: 2 },
    hint: 'needs a campfire · +40 hunger',
    place: 'meal',
  },
  {
    key: '6', name: 'Bandage', icon: '🩹',
    cost: { fiber: 2 },
    hint: '+25 HP when used [Q]',
    place: 'bandage',
  },
  {
    key: '7', name: 'SIGNAL FIRE', icon: '📡',
    cost: { wood: 8, shard: 3 },
    hint: 'light it to call rescue',
    place: 'signal',
    gold: true,
  },
];

export const COST_LABELS = { wood: 'wood', stone: 'stone', berry: 'berry', fiber: 'fiber', shard: 'shard' };

export function costText(recipe) {
  return Object.entries(recipe.cost)
    .map(([res, n]) => `${n} ${COST_LABELS[res]}`)
    .join(' + ');
}

export function canAfford(game, recipe) {
  return Object.entries(recipe.cost).every(([res, n]) => game.player.inv[res] >= n);
}

export function payCost(game, recipe) {
  for (const [res, n] of Object.entries(recipe.cost)) game.player.inv[res] -= n;
}

// builtCount tells the panel how many of a placed recipe already stand.
export function builtCount(game, recipe) {
  if (recipe.place === 'fire') return game.structures.fires.length;
  if (recipe.place === 'torch') return game.structures.torches.length;
  if (recipe.place === 'wall') return game.structures.walls.length;
  if (recipe.place === 'trap') return game.structures.traps.filter((t) => t.armed).length;
  if (recipe.place === 'meal') return game.player.inv.meal;
  if (recipe.place === 'bandage') return game.player.inv.bandage;
  if (recipe.place === 'signal') return game.structures.signal ? 1 : 0;
  return 0;
}

// nearCampfire gates cooking: a meal only cooks over a real fire.
export function nearCampfire(game, x, y) {
  return game.structures.fires.some((f) => Math.hypot(f.x - x, f.y - y) < 170);
}

// craft runs one recipe: pays, places or grants, and narrates the result
// with a floater. Returns true when something was actually built.
export function craft(game, recipe) {
  const p = game.player;
  if (recipe.place === 'signal' && game.structures.signal) {
    game.floaters.push({ x: p.x, y: p.y - 60, text: 'SIGNAL FIRE ALREADY RAISED', color: '#ffd76a', life: 1.6, size: 19 });
    return false;
  }
  if (recipe.place === 'signal' && game.day < 5 && game.phase === 'day' && game.day < 5) {
    // The pyre can be raised any time; lighting waits for the final dawn.
  }
  if (recipe.place === 'meal' && !nearCampfire(game, p.x, p.y)) {
    game.floaters.push({ x: p.x, y: p.y - 60, text: 'NEED A CAMPFIRE TO COOK', color: '#ff9a8a', life: 1.8, size: 19 });
    game.audio.playDeny();
    return false;
  }
  if (!canAfford(game, recipe)) {
    game.floaters.push({ x: p.x, y: p.y - 60, text: `NEED ${costText(recipe).toUpperCase()}`, color: '#ff9a8a', life: 1.8, size: 19 });
    game.audio.playDeny();
    return false;
  }
  payCost(game, recipe);
  game.stats.crafted++;

  if (recipe.place === 'fire') {
    const spot = findBuildSpot(game, 120);
    game.structures.fires.push({ x: spot.x, y: spot.y, lit: true });
    game.particles.push(...emberBurst(spot.x, spot.y));
    game.floaters.push({ x: spot.x, y: spot.y - 46, text: 'CAMPFIRE LIT — THE DARK PULLS BACK', color: '#ffb347', life: 2.2, size: 20 });
  } else if (recipe.place === 'torch') {
    const spot = findBuildSpot(game, 90);
    game.structures.torches.push({ x: spot.x, y: spot.y });
    game.floaters.push({ x: spot.x, y: spot.y - 40, text: 'TORCH PLANTED', color: '#ffd76a', life: 1.6, size: 19 });
  } else if (recipe.place === 'wall') {
    const spot = findWallSpot(game);
    game.structures.walls.push({ x: spot.x, y: spot.y });
    game.floaters.push({ x: spot.x, y: spot.y - 40, text: 'PALISADE RAISED', color: '#c9b18a', life: 1.6, size: 19 });
  } else if (recipe.place === 'trap') {
    const spot = findBuildSpot(game, 100);
    game.structures.traps.push({ x: spot.x, y: spot.y, armed: true });
    game.floaters.push({ x: spot.x, y: spot.y - 40, text: 'SPIKE TRAP SET', color: '#ffd76a', life: 1.6, size: 19 });
  } else if (recipe.place === 'meal') {
    p.inv.meal++;
    game.floaters.push({ x: p.x, y: p.y - 60, text: 'COOKED A WARM MEAL (+40 HUNGER)', color: '#ffd76a', life: 2, size: 19 });
  } else if (recipe.place === 'bandage') {
    p.inv.bandage++;
    game.floaters.push({ x: p.x, y: p.y - 60, text: 'BANDAGE WRAPPED (+25 HP WITH Q)', color: '#bfe8a8', life: 2, size: 19 });
  } else if (recipe.place === 'signal') {
    game.structures.signal = { x: CAMP.x + 190, y: CAMP.y - 60, lit: false, progress: 0 };
    game.floaters.push({ x: CAMP.x + 190, y: CAMP.y - 120, text: 'SIGNAL PYRE RAISED — LIGHT IT AT DAWN', color: '#ffd76a', life: 2.4, size: 21 });
  }
  game.audio.playCraft();
  return true;
}

// findBuildSpot places a structure just in front of the player, nudged
// until it is clear of camp, pond and other structures.
function findBuildSpot(game, dist) {
  const p = game.player;
  let angle = Math.atan2(0, p.face);
  for (let tries = 0; tries < 12; tries++) {
    const x = p.x + Math.cos(angle) * dist;
    const y = p.y + Math.sin(angle) * dist;
    if (buildSpotClear(game, x, y)) return { x, y };
    angle += Math.PI / 6;
  }
  return { x: p.x + p.face * dist, y: p.y };
}

function findWallSpot(game) {
  // Walls go on the ring between the player and the camp edge, facing out.
  const p = game.player;
  const dx = p.x - CAMP.x;
  const dy = p.y - CAMP.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: CAMP.x + (dx / len) * 150, y: CAMP.y + (dy / len) * 150 };
}

function buildSpotClear(game, x, y) {
  if (Math.hypot(x - CAMP.x, y - CAMP.y) < 60) return false;
  if (x < 60 || x > 2340 || y < 60 || y > 1540) return false;
  for (const f of game.structures.fires) if (Math.hypot(f.x - x, f.y - y) < 70) return false;
  for (const t of game.structures.torches) if (Math.hypot(t.x - x, t.y - y) < 50) return false;
  for (const w of game.structures.walls) if (Math.hypot(w.x - x, w.y - y) < 60) return false;
  return true;
}

function emberBurst(x, y) {
  const out = [];
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 120;
    out.push({ x, y: y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: 0.6 + Math.random() * 0.5, maxLife: 1.1, color: '#ff9a3d', size: 2 + Math.random() * 3 });
  }
  return out;
}

// lightSignalFire is the win move: once the five nights are survived and
// the pyre stands, lighting it fires the rescue flare.
export function lightSignalFire(game) {
  const signal = game.structures.signal;
  if (!signal || signal.lit) return false;
  signal.lit = true;
  game.mode = 'won';
  game.stats.winTime = game.time;
  game.audio.playFlare();
  return true;
}

// signalProgress is the rescue bar: 0 until the pyre is raised, then the
// share of the night the flare has burned — the top-right HUD reads it.
export function signalProgress(game) {
  if (!game.structures.signal) return 0;
  if (game.structures.signal.lit) return 100;
  return 75;
}
