// Frostpine — screenshot scenes. ?shot=day|night|build|start (+ &seed=N) presets
// a fully staged, already-playing game state so every screenshot is a real
// render of the game's own code at a distinct, legible moment.
import { CONFIG } from './config.js';
import { hashSeed } from './random.js';

export function shotFromUrl() {
  const q = new URLSearchParams(window.location.search);
  return { shot: q.get('shot') || null, seed: Number(q.get('seed') || hashSeed(q.get('shot') || 'frostpine')) };
}

// Apply a preset onto a fresh state object. Returns 'title' | 'play'.
export function applyShot(state, shot, rng) {
  const P = state.player;
  const put = (x, y) => { P.x = x; P.y = y; };
  const camp = (x, y) => state.structures.push({ kind: 'campfire', x, y, lit: true, born: 0 });
  const shelter = (x, y) => state.structures.push({ kind: 'shelter', x, y });
  const wolf = (x, y) => state.wolves.push({ x, y, hp: CONFIG.wolfHp, biteCd: 0, howled: true, phase: rng.next() * 6 });
  const centre = () => {
    // Find a clearing near the middle of the world for staging.
    let x = 1300, y = 900;
    for (const t of state.world.trees) {
      if (Math.hypot(t.x - 1300, t.y - 900) < 200) { x = 1500; y = 1050; }
    }
    return { x, y };
  };

  if (shot === 'start') return 'title';

  if (shot === 'day') {
    state.day = 1; state.time = 10.2; // bright mid-morning
    const c = centre(); put(c.x, c.y);
    state.inv = { wood: 6, stone: 4, berries: 5, meat: 0 };
    state.health = 100; state.hunger = 78;
    state.world.stumps.push({ x: c.x - 70, y: c.y + 46 });
    state.messages.push({ text: '+3 Wood — pine felled', t: 0 });
    state.messages.push({ text: 'Gather more wood, then build a campfire (3)', t: 0 });
    return 'play';
  }

  if (shot === 'night') {
    state.day = 2; state.time = 23.4; // deep night, moon high
    const c = centre(); put(c.x, c.y + 30);
    camp(c.x - 60, c.y - 40);
    state.inv = { wood: 11, stone: 6, berries: 8, meat: 2 };
    state.health = 82; state.hunger = 64;
    state.objective = 'Stay near the fire — survive the night';
    state.howled = true; // the night's howl already sounded; don't repeat it
    wolf(c.x + 190, c.y - 90);
    wolf(c.x + 260, c.y + 120);
    state.messages.push({ text: 'Night 2 — wolves hunt in the dark!', t: 0 });
    state.messages.push({ text: 'Stay near the fire: wolves fear its light', t: 0 });
    return 'play';
  }

  if (shot === 'build') {
    state.day = 3; state.time = 17.6; // golden dusk, fire just lit
    const c = centre(); put(c.x + 40, c.y + 60);
    camp(c.x - 90, c.y - 20);
    shelter(c.x + 130, c.y - 60);
    state.inv = { wood: 12, stone: 6, berries: 8, meat: 2 };
    state.health = 96; state.hunger = 71;
    state.objective = 'Survive the night — stay near the fire';
    state.world.stumps.push({ x: c.x - 190, y: c.y + 80 });
    state.messages.push({ text: 'Campfire built — warmth and light', t: 0 });
    state.messages.push({ text: 'Shelter built — rest here to heal', t: 0 });
    return 'play';
  }

  return 'title';
}
