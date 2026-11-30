// Frostpine — Survive the Long Night. Game state, loop, gathering, building,
// wolves, hunger and the day/night cycle. Original game, written for this entry.
import { CONFIG } from './config.js';
import { makeRng, hashSeed } from './random.js';
import { makeWorld, nearestNode } from './world.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { Renderer, daylight, isNight, hourLabel } from './render.js';
import { shotFromUrl, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const input = new Input(canvas);
const sfx = new Sfx();
const renderer = new Renderer(canvas);

function newState(seed) {
  const rng = makeRng(seed);
  return {
    seed,
    rng,
    world: makeWorld(rng),
    player: { x: 1300, y: 900, faceRight: true, moving: false, swingT: 0, attackCd: 0 },
    camera: { x: 0, y: 0 },
    wolves: [],
    structures: [],
    inv: { wood: 0, stone: 0, berries: 0, meat: 0 },
    health: 100,
    hunger: 100,
    day: 1,
    time: 8.0, // 08:00 on day 1
    screen: 'title',
    paused: false,
    messages: [],
    nearNode: null,
    nearFire: false,
    nearShelter: false,
    objective: 'Gather wood & stone',
    stats: { wood: 0, stone: 0, berries: 0, wolves: 0 },
    elapsed: 0,
    wolfTimer: 0,
    howled: false,
  };
}

let state = newState(20261201);
let last = performance.now();

function say(text) {
  state.messages.push({ text, t: state.elapsed });
  if (state.messages.length > 8) state.messages.shift();
  statusEl.textContent = text;
}

function startGame() {
  sfx.ensure();
  state.screen = 'play';
  say('Day 1 — gather wood, stone and berries before dark.');
}

function restart() {
  const seed = state.seed;
  state = newState(seed + 1);
  state.screen = 'play';
  say('Day 1 — gather wood, stone and berries before dark.');
}

function spawnWolves(dt) {
  if (!isNight(state.time)) { state.wolfTimer = 0; state.howled = false; return; }
  if (!state.howled) {
    state.howled = true;
    sfx.howl();
    say(`Night ${state.day} — wolves hunt in the dark!`);
  }
  state.wolfTimer -= dt;
  const want = Math.min(1 + state.day, 4);
  if (state.wolfTimer <= 0 && state.wolves.length < want) {
    state.wolfTimer = 9;
    const a = state.rng.range(0, Math.PI * 2);
    const d = 700;
    state.wolves.push({
      x: state.player.x + Math.cos(a) * d,
      y: state.player.y + Math.sin(a) * d,
      hp: CONFIG.wolfHp, biteCd: 0, howled: true,
      phase: state.rng.range(0, 6), faceRight: true,
    });
  }
}

function updateWolves(dt) {
  const p = state.player;
  for (const w of state.wolves) {
    const dx = p.x - w.x, dy = p.y - w.y;
    const d = Math.hypot(dx, dy) || 1;
    // Wolves fear a lit campfire: they circle it at a distance instead of closing in.
    let fear = false;
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.lit && Math.hypot(s.x - w.x, s.y - w.y) < CONFIG.wolfFearRadius) fear = true;
    }
    w.faceRight = dx > 0;
    if (fear) {
      // Skulk sideways around the fire, never entering its light.
      const fx = state.structures.find((s) => s.kind === 'campfire' && s.lit);
      const ax = w.x - fx.x, ay = w.y - fx.y;
      const ad = Math.hypot(ax, ay) || 1;
      w.x += (-ay / ad) * CONFIG.wolfSpeed * 0.4 * dt;
      w.y += (ax / ad) * CONFIG.wolfSpeed * 0.4 * dt;
    } else {
      w.x += (dx / d) * CONFIG.wolfSpeed * dt;
      w.y += (dy / d) * CONFIG.wolfSpeed * dt;
    }
    w.biteCd -= dt;
    if (d < 40 && w.biteCd <= 0) {
      w.biteCd = CONFIG.wolfBiteCooldown;
      state.health -= CONFIG.wolfBite;
      sfx.hurt();
      renderer.burst(p.x, p.y, '#d94f3d', 10);
      say('A wolf bit you! (-12 health)');
      if (state.health <= 0) { state.health = 0; die(); }
    }
    // Clamp wolves inside the world.
    w.x = Math.max(40, Math.min(CONFIG.worldW - 40, w.x));
    w.y = Math.max(40, Math.min(CONFIG.worldH - 40, w.y));
  }
}

function die() {
  state.screen = 'dead';
  sfx.lose();
  say(`You fell on Day ${state.day}.`);
}

function win() {
  state.screen = 'win';
  sfx.win();
  say(`You survived all five nights!`);
}

function gather() {
  const n = state.nearNode;
  if (!n) return;
  const p = state.player;
  sfx.chop();
  if (n.kind === 'pine') {
    n.hp -= 1;
    renderer.burst(n.x, n.y - 20, '#c9a06a', 6);
    if (n.hp <= 0) {
      state.inv.wood += CONFIG.woodPerTree;
      state.stats.wood += CONFIG.woodPerTree;
      state.world.stumps.push({ x: n.x, y: n.y });
      say(`+${CONFIG.woodPerTree} Wood — pine felled`);
      sfx.pickup();
    } else say(`Chop… (${n.hp} swings left)`);
  } else if (n.kind === 'rock') {
    n.hp -= 1;
    renderer.burst(n.x, n.y - 10, '#b9bec6', 6);
    if (n.hp <= 0) {
      state.inv.stone += CONFIG.stonePerRock;
      state.stats.stone += CONFIG.stonePerRock;
      say(`+${CONFIG.stonePerRock} Stone — boulder cracked`);
      sfx.pickup();
    } else say(`Mine… (${n.hp} swings left)`);
  } else if (n.kind === 'bush') {
    state.inv.berries += CONFIG.berriesPerBush;
    state.stats.berries += CONFIG.berriesPerBush;
    n.berries = 0;
    n.regrow = CONFIG.bushRegrow;
    renderer.burst(n.x, n.y - 10, '#d63b4e', 8);
    say(`+${CONFIG.berriesPerBush} Berries — sweet and cold`);
    sfx.pickup();
  }
  state.objective = state.inv.wood >= 5 && state.inv.stone >= 2
    ? 'Build a campfire [3] before night'
    : 'Gather wood & stone';
}

function swingAxe() {
  const p = state.player;
  if (p.attackCd > 0) return;
  p.attackCd = CONFIG.playerAttackCooldown;
  p.swingT = CONFIG.playerAttackCooldown;
  sfx.chop();
  // Hit wolves in front of the player.
  const mx = input.mouse.x + state.camera.x;
  const my = input.mouse.y + state.camera.y;
  const ang = Math.atan2(my - p.y, mx - p.x);
  p.faceRight = Math.cos(ang) >= 0;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    const wa = Math.atan2(w.y - p.y, w.x - p.x);
    let diff = Math.abs(wa - ang);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (d < CONFIG.axeRange && diff < CONFIG.axeArc) {
      w.hp -= CONFIG.axeDamage;
      renderer.burst(w.x, w.y - 14, '#8a93a1', 8);
      if (w.hp <= 0) {
        state.inv.meat += CONFIG.meatDrop;
        state.stats.wolves += 1;
        say(`Wolf driven off! +${CONFIG.meatDrop} Meat`);
        sfx.wolfDie();
      }
    }
  }
  state.wolves = state.wolves.filter((w) => w.hp > 0);
  // Axe also gathers the node in front of you.
  if (state.nearNode) gather();
}

function eat(kind) {
  if (kind === 'berries' && state.inv.berries > 0) {
    state.inv.berries -= 1;
    state.hunger = Math.min(100, state.hunger + CONFIG.berryFood);
    sfx.eat();
    say(`Ate berries (+${CONFIG.berryFood} hunger)`);
  } else if (kind === 'meat' && state.inv.meat > 0) {
    state.inv.meat -= 1;
    state.hunger = Math.min(100, state.hunger + CONFIG.meatFood);
    sfx.eat();
    say(`Ate roast meat (+${CONFIG.meatFood} hunger)`);
  } else {
    say(kind === 'berries' ? 'No berries — pick a bush (E)' : 'No meat — drive off a wolf');
  }
}

function build(kind) {
  const p = state.player;
  const c = CONFIG.campfireCost;
  if (kind === 'campfire') {
    if (state.inv.wood < c.wood || state.inv.stone < c.stone) {
      say(`Campfire needs ${c.wood} wood + ${c.stone} stone`);
      return;
    }
    state.inv.wood -= c.wood; state.inv.stone -= c.stone;
    state.structures.push({ kind: 'campfire', x: p.x + 60, y: p.y + 30, lit: true, born: state.elapsed });
    sfx.fire();
    say('Campfire built — warmth and light. Wolves fear it.');
    state.objective = 'Build a shelter [4] to heal';
  } else if (kind === 'shelter') {
    if (state.inv.wood < CONFIG.shelterCost.wood) {
      say(`Shelter needs ${CONFIG.shelterCost.wood} wood`);
      return;
    }
    state.inv.wood -= CONFIG.shelterCost.wood;
    state.structures.push({ kind: 'shelter', x: p.x - 70, y: p.y - 50 });
    sfx.build();
    say('Shelter built — rest here at night to heal.');
    state.objective = 'Survive the night — stay near the fire';
  }
}

function update(dt) {
  state.elapsed += dt;
  renderer.updateParticles(dt);
  const p = state.player;
  p.swingT = Math.max(0, p.swingT - dt);
  p.attackCd = Math.max(0, p.attackCd - dt);

  // Day/night clock: 24h per dayLength seconds.
  const prevHour = state.time;
  state.time += (24 / CONFIG.dayLength) * dt;
  if (state.time >= 30) { // 06:00 next day
    state.time -= 24;
    state.day += 1;
    if (state.day >= CONFIG.winDay) { win(); return; }
    say(`Dawn of Day ${state.day} — you survived the night.`);
    sfx.pickup();
  }
  if (prevHour < 20 && state.time >= 20) say('Dusk — night is coming. Get to your fire.');

  // Hunger drains; faster at night. Starving drains health.
  const night = isNight(state.time);
  state.hunger -= CONFIG.hungerDrain * (night ? CONFIG.hungerNightMult : 1) * dt;
  if (state.hunger <= 0) {
    state.hunger = 0;
    state.health -= CONFIG.starveDrain * dt;
    if (state.health <= 0) { state.health = 0; die(); return; }
  }

  // Proximity to camp structures.
  state.nearFire = false; state.nearShelter = false;
  for (const s of state.structures) {
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (s.kind === 'campfire' && s.lit && d < 220) state.nearFire = true;
    if (s.kind === 'shelter' && d < 170) state.nearShelter = true;
  }
  if (state.nearFire && state.hunger > 0) state.health = Math.min(100, state.health + CONFIG.fireHeal * dt);
  if (state.nearShelter && state.hunger > 0) state.health = Math.min(100, state.health + CONFIG.shelterHeal * dt);

  // Movement.
  const ax = input.axis();
  p.moving = ax.x !== 0 || ax.y !== 0;
  p.x += ax.x * CONFIG.playerSpeed * dt;
  p.y += ax.y * CONFIG.playerSpeed * dt;
  p.x = Math.max(30, Math.min(CONFIG.worldW - 30, p.x));
  p.y = Math.max(30, Math.min(CONFIG.worldH - 30, p.y));
  if (ax.x !== 0) p.faceRight = ax.x > 0;

  // Bushes regrow.
  for (const b of state.world.bushes) {
    if (b.berries <= 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = CONFIG.berriesPerBush;
    }
  }

  state.nearNode = nearestNode(state.world, p.x, p.y, CONFIG.gatherRange);

  // Actions.
  if (input.wasPressed('e')) gather();
  if (input.mouse.clicked) swingAxe();
  if (input.wasPressed('1')) eat('berries');
  if (input.wasPressed('2')) eat('meat');
  if (input.wasPressed('3')) build('campfire');
  if (input.wasPressed('4')) build('shelter');

  spawnWolves(dt);
  updateWolves(dt);

  // Camera follows the player, clamped to the world.
  state.camera.x = Math.max(0, Math.min(CONFIG.worldW - CONFIG.viewW, p.x - CONFIG.viewW / 2));
  state.camera.y = Math.max(0, Math.min(CONFIG.worldH - CONFIG.viewH, p.y - CONFIG.viewH / 2));
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (input.wasPressed('m')) { sfx.muted = !sfx.muted; say(sfx.muted ? 'Sound muted' : 'Sound on'); }
  if (input.wasPressed('p') && state.screen === 'play') {
    state.paused = !state.paused;
    say(state.paused ? 'Paused — press P to resume' : 'Back to the wild.');
  }
  if (input.wasPressed('r') && state.screen !== 'title') restart();

  if (state.screen === 'title') {
    if (input.wasPressed('enter') || input.wasPressed(' ') || input.mouse.clicked) startGame();
    state.elapsed += dt;
    state.time += (24 / CONFIG.dayLength) * dt * 0.2; // slow drift behind the title
  } else if (state.screen === 'play' && !state.paused) {
    update(dt);
  } else if (state.screen === 'play' && state.paused) {
    // Frozen world, HUD still draws.
  } else {
    state.elapsed += dt;
  }

  renderer.draw(state, state.elapsed);
  input.endFrame();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => renderer.resize());
renderer.resize();

// Screenshot scenes: ?shot=day|night|build|start stages a real game state.
const { shot, seed } = shotFromUrl();
if (shot) {
  state = newState(seed);
  const screen = applyShot(state, shot, state.rng);
  state.screen = screen;
  state.camera.x = Math.max(0, Math.min(CONFIG.worldW - CONFIG.viewW, state.player.x - CONFIG.viewW / 2));
  state.camera.y = Math.max(0, Math.min(CONFIG.worldH - CONFIG.viewH, state.player.y - CONFIG.viewH / 2));
  // Stage the scene a few seconds in so flames, particles and messages settle.
  state.elapsed = 2.5;
}
say('Frostpine — survive five nights in the pine valley.');
requestAnimationFrame(frame);
