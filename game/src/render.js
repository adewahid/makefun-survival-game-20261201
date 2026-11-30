// Frostpine — all drawing: valley terrain, pines, pond, camp, wolves, the
// ranger, day/night light, and the full HUD (health, hunger, clock, inventory).
import { CONFIG } from './config.js';

const TAU = Math.PI * 2;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

// Hour (6..30) -> sky tint + darkness 0 (noon) .. 1 (midnight).
export function daylight(hour) {
  const h = ((hour - 6) % 24 + 24) % 24; // 0 = 06:00
  if (h < 1) return { dark: lerp(0.85, 0.25, h), sky: '#2c3a5e' };
  if (h < 3) return { dark: lerp(0.25, 0, h - 1 > 1 ? 1 : h - 1), sky: '#f7c873' };
  if (h < 11) return { dark: 0, sky: '#8ec8ee' };
  if (h < 13) return { dark: lerp(0, 0.3, h - 11 > 1 ? 1 : h - 11), sky: '#f2a35e' };
  if (h < 14) return { dark: lerp(0.3, 0.85, h - 13), sky: '#3a2f5e' };
  return { dark: 0.85, sky: '#101a33' };
}

export function isNight(hour) {
  const h = ((hour - 6) % 24 + 24) % 24;
  return h >= 13 || h < 1;
}

export function hourLabel(hour) {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = CONFIG.viewW * dpr;
    this.cv.height = CONFIG.viewH * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  burst(x, y, color, n = 8, speed = 90) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      this.particles.push({ x, y, vx: Math.cos(a) * speed * Math.random(), vy: Math.sin(a) * speed * Math.random() - 30, life: 0.6, max: 0.6, color, r: 2 + Math.random() * 2 });
    }
  }

  draw(state, time) {
    const ctx = this.ctx;
    const { viewW, viewH } = CONFIG;
    const cam = state.camera;
    const sun = daylight(state.time);
    ctx.clearRect(0, 0, viewW, viewH);

    // --- sky wash behind the world edges ---
    ctx.fillStyle = sun.sky;
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    this.drawGround(ctx, state, sun);
    this.drawPond(ctx, state);
    // Draw order: bushes/rocks/stumps, structures, trees sorted by y, wolves, player.
    for (const b of state.world.bushes) this.drawBush(ctx, b, time);
    for (const s of state.world.stumps) this.drawStump(ctx, s);
    for (const r of state.world.rocks) this.drawRock(ctx, r);
    for (const s of state.structures) this.drawStructure(ctx, s, time, sun);
    const drawables = [];
    for (const t of state.world.trees) if (t.hp > 0) drawables.push({ y: t.y, f: () => this.drawTree(ctx, t, time) });
    for (const w of state.wolves) drawables.push({ y: w.y, f: () => this.drawWolf(ctx, w, time) });
    drawables.push({ y: state.player.y, f: () => this.drawPlayer(ctx, state, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.f();

    // Fireflies + embers at night, drifting leaves by day.
    this.drawParticles(ctx, time, sun);
    ctx.restore();

    // --- night darkness + firelight, drawn in screen space ---
    if (sun.dark > 0.02) {
      ctx.fillStyle = `rgba(8, 12, 34, ${sun.dark * 0.72})`;
      ctx.fillRect(0, 0, viewW, viewH);
      // Warm pools of light around every lit campfire.
      for (const s of state.structures) {
        if (s.kind !== 'campfire' || !s.lit) continue;
        const sx = s.x - cam.x, sy = s.y - cam.y;
        const flick = 1 + Math.sin(time * 7 + s.x) * 0.06 + Math.sin(time * 13) * 0.04;
        const R = CONFIG.campfireLight * flick;
        const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, R);
        g.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
        g.addColorStop(0.5, 'rgba(255, 140, 50, 0.18)');
        g.addColorStop(1, 'rgba(255, 120, 40, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - R, sy - R, R * 2, R * 2);
      }
      // Moon glow top-right, only once the night is truly dark.
      if (sun.dark > 0.5) {
        const mx = viewW - 130, my = 92;
        const mg = ctx.createRadialGradient(mx, my, 8, mx, my, 90);
        mg.addColorStop(0, 'rgba(240, 240, 210, 0.5)');
        mg.addColorStop(1, 'rgba(240, 240, 210, 0)');
        ctx.fillStyle = mg; ctx.fillRect(mx - 90, my - 90, 180, 180);
        ctx.fillStyle = '#f2f0d0';
        ctx.beginPath(); ctx.arc(mx, my, 26, 0, TAU); ctx.fill();
        ctx.fillStyle = '#d9d6b4';
        ctx.beginPath(); ctx.arc(mx - 8, my - 5, 6, 0, TAU); ctx.arc(mx + 9, my + 8, 4, 0, TAU); ctx.fill();
      }
      // Stars.
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 60; i++) {
        const sx = (i * 173.3) % viewW, sy = (i * 97.7) % 260;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
        ctx.globalAlpha = tw * sun.dark;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    if (state.screen === 'play') this.drawHud(ctx, state, sun, time);
    else if (state.screen === 'title') this.drawTitle(ctx, state, time);
    else if (state.screen === 'dead') this.drawEnd(ctx, state, false);
    else if (state.screen === 'win') this.drawEnd(ctx, state, true);
  }

  drawGround(ctx, state, sun) {
    const { worldW, worldH } = CONFIG;
    // Meadow gradient: deep green north forest fading to warm meadow south.
    const g = ctx.createLinearGradient(0, 0, 0, worldH);
    g.addColorStop(0, '#3f7a3a');
    g.addColorStop(0.55, '#5d9440');
    g.addColorStop(1, '#7fae4e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, worldW, worldH);
    // Soft terrain patches.
    for (let i = 0; i < 46; i++) {
      const px = (i * 397.7) % worldW, py = (i * 251.3) % worldH;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,200,0.05)' : 'rgba(0,40,0,0.06)';
      ctx.beginPath(); ctx.ellipse(px, py, 120 + (i % 5) * 22, 70 + (i % 3) * 18, 0, 0, TAU); ctx.fill();
    }
    // Wildflowers.
    for (const f of state.world.flowers) {
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, TAU); ctx.fill();
    }
    // World border: dark pine wall.
    ctx.strokeStyle = '#1c3d1e'; ctx.lineWidth = 26;
    ctx.strokeRect(13, 13, worldW - 26, worldH - 26);
  }

  drawPond(ctx, state) {
    const p = state.world.pond;
    const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.rx);
    g.addColorStop(0, '#5fb2d9');
    g.addColorStop(1, '#2f7ba6');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c9b078'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx + 4, p.ry + 4, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(p.x - 30, p.y - 10, 60, 16, -0.2, 0, TAU); ctx.stroke();
  }

  drawTree(ctx, t, time) {
    const sway = Math.sin(time * 0.9 + t.sway) * 2;
    const s = t.size;
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(t.x - 4 * s + sway * 0.3, t.y - 6 * s, 8 * s, 22 * s);
    const tiers = [[46, -6], [38, -34], [28, -60]];
    ctx.fillStyle = t.tint;
    for (const [w, dy] of tiers) {
      ctx.beginPath();
      ctx.moveTo(t.x - w * s + sway, t.y + dy * s + 18 * s);
      ctx.lineTo(t.x + sway, t.y + (dy - 34) * s + 18 * s);
      ctx.lineTo(t.x + w * s + sway, t.y + dy * s + 18 * s);
      ctx.closePath(); ctx.fill();
    }
    // Snow dusting on the top tier (Frostpine is a cold valley).
    ctx.fillStyle = 'rgba(240,246,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(t.x - 14 * s + sway, t.y - 62 * s);
    ctx.lineTo(t.x + sway, t.y - 76 * s);
    ctx.lineTo(t.x + 14 * s + sway, t.y - 62 * s);
    ctx.closePath(); ctx.fill();
    if (t.hp < t.maxHp) this.hpPips(ctx, t.x, t.y - 92 * s, t.hp, t.maxHp);
  }

  drawStump(ctx, s) {
    ctx.fillStyle = '#6b4a2c';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 16, 10, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath(); ctx.ellipse(s.x, s.y - 4, 13, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(s.x, s.y - 4, 6, 0, TAU); ctx.stroke();
  }

  drawRock(ctx, r) {
    ctx.save();
    ctx.translate(r.x, r.y); ctx.rotate(r.rot);
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.moveTo(-26 * r.size, 8); ctx.lineTo(-14 * r.size, -20 * r.size);
    ctx.lineTo(12 * r.size, -24 * r.size); ctx.lineTo(28 * r.size, -2);
    ctx.lineTo(18 * r.size, 12); ctx.lineTo(-18 * r.size, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.moveTo(-14 * r.size, -20 * r.size); ctx.lineTo(12 * r.size, -24 * r.size); ctx.lineTo(4 * r.size, -6); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (r.hp < r.maxHp) this.hpPips(ctx, r.x, r.y - 34 * r.size, r.hp, r.maxHp);
  }

  drawBush(ctx, b, time) {
    if (b.berries <= 0) {
      ctx.fillStyle = '#2c5a2a';
      ctx.beginPath(); ctx.arc(b.x, b.y, 20 * b.size, 0, TAU); ctx.fill();
      return;
    }
    const wob = Math.sin(time * 1.3 + b.x) * 1.5;
    ctx.fillStyle = '#2f6b2e';
    ctx.beginPath(); ctx.arc(b.x + wob, b.y - 4, 24 * b.size, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3f8a37';
    ctx.beginPath(); ctx.arc(b.x - 8 + wob, b.y - 12, 15 * b.size, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d63b4e';
    for (let i = 0; i < Math.min(b.berries, 6); i++) {
      const a = (i / 6) * TAU + 0.5;
      ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 15 * b.size, b.y - 6 + Math.sin(a) * 10 * b.size, 4.5, 0, TAU); ctx.fill();
    }
  }

  drawStructure(ctx, s, time, sun) {
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#7d7f84';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 12, 6, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#3a2a1a';
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(0.5);
      ctx.fillRect(-16, -3, 32, 6); ctx.rotate(-1); ctx.fillRect(-16, -3, 32, 6);
      ctx.restore();
      if (s.lit) {
        const fl = 1 + Math.sin(time * 9 + s.x) * 0.15;
        ctx.fillStyle = '#ff9a2e';
        ctx.beginPath();
        ctx.moveTo(s.x - 12, s.y + 2);
        ctx.quadraticCurveTo(s.x - 8, s.y - 30 * fl, s.x, s.y - 38 * fl);
        ctx.quadraticCurveTo(s.x + 8, s.y - 30 * fl, s.x + 12, s.y + 2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath();
        ctx.moveTo(s.x - 6, s.y + 2);
        ctx.quadraticCurveTo(s.x - 3, s.y - 16 * fl, s.x, s.y - 20 * fl);
        ctx.quadraticCurveTo(s.x + 3, s.y - 16 * fl, s.x + 6, s.y + 2);
        ctx.closePath(); ctx.fill();
      }
    } else if (s.kind === 'shelter') {
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.moveTo(s.x - 46, s.y + 14); ctx.lineTo(s.x, s.y - 42); ctx.lineTo(s.x + 46, s.y + 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a8875a';
      ctx.beginPath();
      ctx.moveTo(s.x - 30, s.y + 14); ctx.lineTo(s.x, s.y - 28); ctx.lineTo(s.x + 30, s.y + 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2c2016';
      ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 14); ctx.lineTo(s.x, s.y - 12); ctx.lineTo(s.x + 14, s.y + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(240,246,255,0.8)';
      ctx.beginPath(); ctx.moveTo(s.x - 46, s.y + 14); ctx.lineTo(s.x, s.y - 42); ctx.lineTo(s.x + 20, s.y - 16); ctx.lineTo(s.x - 8, s.y + 14); ctx.closePath(); ctx.fill();
    }
  }

  drawWolf(ctx, w, time) {
    const run = Math.sin(time * 10 + w.phase) * 3;
    ctx.fillStyle = '#5d6673';
    ctx.beginPath(); ctx.ellipse(w.x, w.y - 14, 26, 13, 0, 0, TAU); ctx.fill(); // body
    ctx.beginPath(); ctx.arc(w.x + (w.faceRight ? 26 : -26), w.y - 22, 11, 0, TAU); ctx.fill(); // head
    ctx.beginPath(); // ears
    ctx.moveTo(w.x + (w.faceRight ? 20 : -20), w.y - 30);
    ctx.lineTo(w.x + (w.faceRight ? 24 : -24), w.y - 42);
    ctx.lineTo(w.x + (w.faceRight ? 30 : -30), w.y - 29);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a525e';
    ctx.beginPath(); ctx.ellipse(w.x - 20, w.y - 16, 12, 6, -0.5, 0, TAU); ctx.fill(); // tail
    ctx.strokeStyle = '#4a525e'; ctx.lineWidth = 4;
    for (const lx of [-14, 14]) {
      ctx.beginPath(); ctx.moveTo(w.x + lx, w.y - 6); ctx.lineTo(w.x + lx + run, w.y + 6); ctx.stroke();
    }
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(w.x + (w.faceRight ? 30 : -30), w.y - 24, 2.5, 0, TAU); ctx.fill();
    if (w.hp < CONFIG.wolfHp) this.hpPips(ctx, w.x, w.y - 48, w.hp, CONFIG.wolfHp);
  }

  drawPlayer(ctx, state, time) {
    const p = state.player;
    const bob = (p.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1);
    const swing = p.swingT > 0 ? Math.sin((1 - p.swingT / 0.38) * Math.PI) * -0.9 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 14, 18, 7, 0, 0, TAU); ctx.fill();
    // Cloak body.
    ctx.fillStyle = '#7a2e2e';
    ctx.beginPath();
    ctx.moveTo(p.x - 14, p.y + 14);
    ctx.quadraticCurveTo(p.x - 16, p.y - 8, p.x, p.y - 12);
    ctx.quadraticCurveTo(p.x + 16, p.y - 8, p.x + 14, p.y + 14);
    ctx.closePath(); ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#8f3a3a';
    ctx.beginPath(); ctx.arc(p.x, p.y - 16 + bob * 0.4, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(p.x + (p.faceRight ? 3 : -3), p.y - 15 + bob * 0.4, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(p.x + (p.faceRight ? 5 : -5), p.y - 16 + bob * 0.4, 1.4, 0, TAU); ctx.fill();
    // Axe arm, swings on attack.
    ctx.save();
    ctx.translate(p.x + (p.faceRight ? 12 : -12), p.y - 4);
    ctx.rotate((p.faceRight ? -0.7 : 0.7) + swing * (p.faceRight ? 1 : -1));
    ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -20); ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(10, -14); ctx.lineTo(0, -10); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Backpack.
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(p.x - (p.faceRight ? 18 : -4), p.y - 8, 8, 12);
  }

  hpPips(ctx, x, y, hp, max) {
    const w = 34;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
    ctx.fillStyle = hp / max > 0.5 ? '#58d158' : '#e8b93b';
    ctx.fillRect(x - w / 2, y, w * (hp / max), 5);
  }

  drawParticles(ctx, time, sun) {
    for (const pt of this.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 40 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ---------------- HUD ----------------
  bar(ctx, x, y, w, h, frac, color, label, text) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(x + 3, y + 3, (w - 6) * clamp(frac, 0, 1), h - 6, 6); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 10, y + h / 2 + 0.5);
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  drawHud(ctx, state, sun, time) {
    const { viewW, viewH } = CONFIG;
    // Top-left vitals panel.
    ctx.fillStyle = 'rgba(10, 16, 12, 0.62)';
    ctx.beginPath(); ctx.roundRect(14, 12, 268, 96, 12); ctx.fill();
    this.bar(ctx, 26, 22, 244, 22, state.health / 100, state.health > 30 ? '#d94f3d' : '#ff2222', '♥ HEALTH', `${Math.ceil(state.health)}`);
    this.bar(ctx, 26, 50, 244, 22, state.hunger / 100, '#e8a33d', '🍖 HUNGER', `${Math.ceil(state.hunger)}`);
    ctx.fillStyle = state.health <= 0 ? '#ff6b5e' : '#cfe8c0';
    ctx.font = '12px system-ui, sans-serif';
    const nearFire = state.nearFire ? ' • Warm by the fire' : '';
    const nearShelter = state.nearShelter ? ' • Sheltered' : '';
    ctx.fillText(`Day ${state.day} — survive to dawn of Day ${CONFIG.winDay}${nearFire}${nearShelter}`, 26, 92);

    // Top-centre day/night clock.
    ctx.fillStyle = 'rgba(10, 16, 12, 0.62)';
    ctx.beginPath(); ctx.roundRect(viewW / 2 - 110, 12, 220, 56, 12); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${isNight(state.time) ? '🌙' : '☀️'} ${hourLabel(state.time)}`, viewW / 2, 34);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#cfe8c0';
    ctx.fillText(isNight(state.time) ? 'NIGHT — wolves are hunting' : 'DAY — gather & build', viewW / 2, 54);
    ctx.textAlign = 'left';

    // Top-right objective.
    ctx.fillStyle = 'rgba(10, 16, 12, 0.62)';
    ctx.beginPath(); ctx.roundRect(viewW - 294, 12, 280, 56, 12); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('★ SURVIVE 5 NIGHTS', viewW - 282, 32);
    ctx.fillStyle = '#fff';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(state.objective, viewW - 282, 52);

    // Bottom inventory bar.
    const slots = [
      { key: '🪵', name: 'Wood', n: state.inv.wood, hint: '' },
      { key: '🪨', name: 'Stone', n: state.inv.stone, hint: '' },
      { key: '🫐', name: 'Berries', n: state.inv.berries, hint: '[1] Eat' },
      { key: '🍖', name: 'Meat', n: state.inv.meat, hint: '[2] Eat' },
    ];
    const bw = 700, bx = (viewW - bw) / 2, by = viewH - 72;
    ctx.fillStyle = 'rgba(10, 16, 12, 0.66)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 60, 12); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('INVENTORY', bx + 14, by + 18);
    slots.forEach((s, i) => {
      const x = bx + 110 + i * 146;
      ctx.fillStyle = '#fff';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`${s.key} ${s.name} ×${s.n}`, x, by + 24);
    });
    ctx.fillStyle = '#bcd8ae';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('[1] Eat berries    [2] Eat meat    [3] Campfire 5🪵 2🪨    [4] Shelter 8🪵    [E] Gather    Click: swing axe', bx + 14, by + 46);

    // Message log, bottom-left above inventory.
    ctx.font = '13px system-ui, sans-serif';
    state.messages.slice(-4).forEach((m, i) => {
      ctx.globalAlpha = clamp(1.3 - (time - m.t) / 10, 0.55, 1);
      ctx.fillStyle = '#fff';
      ctx.fillText(m.text, 16, viewH - 84 - (3 - i) * 20);
    });
    ctx.globalAlpha = 1;

    // Gather prompt near the player when a node is in range.
    if (state.nearNode) {
      const p = state.player;
      const sx = p.x - state.camera.x, sy = p.y - state.camera.y;
      const label = state.nearNode.kind === 'bush' ? 'Press E — pick berries' : state.nearNode.kind === 'pine' ? 'Press E — chop pine' : 'Press E — mine stone';
      ctx.font = 'bold 14px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 20;
      ctx.fillStyle = 'rgba(10,16,12,0.75)';
      ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 78, w, 26, 8); ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.textAlign = 'center';
      ctx.fillText(label, sx, sy - 60);
      ctx.textAlign = 'left';
    }

    // Low-health vignette.
    if (state.health < 30 && state.screen === 'play') {
      const pulse = 0.12 + 0.08 * Math.sin(time * 5);
      const g = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.35, viewW / 2, viewH / 2, viewH * 0.75);
      g.addColorStop(0, 'rgba(200,0,0,0)');
      g.addColorStop(1, `rgba(200,0,0,${pulse + 0.15})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  drawTitle(ctx, state, time) {
    const { viewW, viewH } = CONFIG;
    ctx.fillStyle = 'rgba(6, 12, 9, 0.55)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f0d0';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('FROSTPINE', viewW / 2, 190);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'italic 26px Georgia, serif';
    ctx.fillText('— Survive the Long Night —', viewW / 2, 232);
    ctx.fillStyle = '#e8f0e0';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('A lone ranger. A cold pine valley. Five nights of wolves.', viewW / 2, 288);
    ctx.fillText('Gather wood, stone and berries. Build a campfire and a shelter.', viewW / 2, 314);
    ctx.fillText('Eat to stay alive. Keep the fire lit. Do not let the dark take you.', viewW / 2, 340);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 16px system-ui, sans-serif';
    const blink = 0.6 + 0.4 * Math.sin(time * 3);
    ctx.globalAlpha = blink;
    ctx.fillText('Press ENTER or click to begin', viewW / 2, 420);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#cfe8c0';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('WASD / Arrows — move      E — gather      Click — swing axe', viewW / 2, 480);
    ctx.fillText('[1] Eat berries   [2] Eat meat   [3] Build campfire   [4] Build shelter', viewW / 2, 504);
    ctx.fillText('M — mute      P — pause      R — restart', viewW / 2, 528);
    ctx.textAlign = 'left';
  }

  drawEnd(ctx, state, won) {
    const { viewW, viewH } = CONFIG;
    ctx.fillStyle = won ? 'rgba(20, 40, 16, 0.72)' : 'rgba(20, 6, 6, 0.72)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd94d' : '#ff6b5e';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText(won ? 'YOU SURVIVED!' : 'THE NIGHT TOOK YOU', viewW / 2, 280);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(
      won ? `Dawn of Day ${CONFIG.winDay} breaks over Frostpine. The valley is yours.` : `You fell on Day ${state.day} at ${hourLabel(state.time)}. The valley keeps its silence.`,
      viewW / 2, 330,
    );
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfe8c0';
    ctx.fillText(`Wood gathered: ${state.stats.wood}   Stone: ${state.stats.stone}   Berries: ${state.stats.berries}   Wolves driven off: ${state.stats.wolves}`, viewW / 2, 380);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Press R to play again', viewW / 2, 440);
    ctx.textAlign = 'left';
  }
}
