// Frostpine — world generation: a pine valley with a pond, scattered pines,
// boulders and berry bushes, all placed from a seed. Resources are nodes with
// hit points; gathering depletes them (trees become stumps, bushes regrow).
import { CONFIG } from './config.js';

export function makeWorld(rng) {
  const { worldW, worldH } = CONFIG;
  const world = { trees: [], rocks: [], bushes: [], pond: null, stumps: [], flowers: [] };

  // A still pond in the north-west, ringed by reeds.
  world.pond = { x: rng.range(300, 620), y: rng.range(240, 420), rx: 190, ry: 120 };

  const clearOfPond = (x, y, pad) => {
    const dx = (x - world.pond.x) / (world.pond.rx + pad);
    const dy = (y - world.pond.y) / (world.pond.ry + pad);
    return dx * dx + dy * dy > 1;
  };

  // Pines: denser in the north forest, sparser near the southern meadow.
  for (let i = 0; i < 90; i++) {
    const x = rng.range(70, worldW - 70);
    const y = rng.range(70, worldH - 70);
    if (!clearOfPond(x, y, 60)) continue;
    const north = 1 - y / worldH; // 1 at the top
    if (rng.next() > 0.35 + north * 0.6) continue;
    world.trees.push({
      x, y, kind: 'pine', hp: CONFIG.chopHitsTree, maxHp: CONFIG.chopHitsTree,
      size: rng.range(0.85, 1.35), sway: rng.range(0, Math.PI * 2),
      tint: rng.pick(['#1d4d2b', '#256b35', '#17401f', '#2c7a3f']),
    });
  }
  // Boulders.
  for (let i = 0; i < 26; i++) {
    const x = rng.range(80, worldW - 80);
    const y = rng.range(80, worldH - 80);
    if (!clearOfPond(x, y, 70)) continue;
    world.rocks.push({
      x, y, kind: 'rock', hp: CONFIG.chopHitsRock, maxHp: CONFIG.chopHitsRock,
      size: rng.range(0.8, 1.5), rot: rng.range(0, Math.PI * 2),
    });
  }
  // Berry bushes, mostly along the meadow edge.
  for (let i = 0; i < 22; i++) {
    const x = rng.range(80, worldW - 80);
    const y = rng.range(80, worldH - 80);
    if (!clearOfPond(x, y, 60)) continue;
    world.bushes.push({
      x, y, kind: 'bush', berries: CONFIG.berriesPerBush,
      regrow: 0, size: rng.range(0.9, 1.3),
    });
  }
  // Wildflowers for colour in the meadow.
  for (let i = 0; i < 70; i++) {
    world.flowers.push({
      x: rng.range(60, worldW - 60), y: rng.range(worldH * 0.55, worldH - 60),
      color: rng.pick(['#e8e06a', '#d97b9c', '#f2f2f2', '#c98ad9']),
    });
  }
  return world;
}

// Nearest gatherable node within range of a point, or null.
export function nearestNode(world, x, y, range) {
  let best = null, bestD = range;
  const consider = (n) => {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { bestD = d; best = n; }
  };
  for (const t of world.trees) if (t.hp > 0) consider(t);
  for (const r of world.rocks) if (r.hp > 0) consider(r);
  for (const b of world.bushes) if (b.berries > 0) consider(b);
  return best;
}
