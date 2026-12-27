// Bala bantuan: pesawat pendarat datang bergelombang, sebagian tertembak jatuh sebelum mendarat.
import * as THREE from 'three';
import { G, clamp, lerp, rand, pick, smooth, damp, burstGlow } from './env.js';
import { FAR, groundY, colliders, routeD } from './world.js';
import { relief } from './ships.js';
import { turrets } from './turret.js';
import { army, squads, player, A, aliveCount } from './army.js';
import { mkSoldier } from './soldiers.js';
import { bolts } from './combat.js';
import { explode, smoke, sparks, FX } from './fx.js';
import { SFX } from './audio.js';
import { planApproach, approachPos, approach, landed, depart } from './flight.js';

export const waves = { cd: 3, on: false, deployed: 296, limit: 215, down: 0 };
const V = new THREE.Vector3(), M = new THREE.Vector3(), LOAD = 20;
export function resetWaves() { Object.assign(waves, { cd: 5, on: false, deployed: 296, down: 0 }); for (const s of relief) { s.st = 'off'; s.g.visible = false; s.jet.value = 0; } }

// Khusus mode Director: pesawat tidak boleh mendarat atau jatuh di jalur film. Digeser ke titik kosong terdekat, 11 m dari jalur
const KEEP = 11;
function railD(x, z) { let d = 1e9; for (const R of A.rail) { const c = R.at(R.project(x, z).s, 0); d = Math.min(d, Math.hypot(c.x - x, c.z - z)); } return d; }
function offRail(p) { const x = p.x, z = p.z; for (let r = 0; r < 60; r += 2) for (let k = 0; k < (r ? 16 : 1); k++) { const a = k * 0.3927, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (railD(u, v) >= KEEP) { p.x = u; p.z = v; return; } } }
// Geser ke samping sampai jalur lari dan jalur regu bebas dari bangkai pesawat
function offPath(p) { if (A.rail) return offRail(p); for (let o = 0; o < 60; o += 2) for (const g of [1, -1]) if (routeD(p.x + g * o, p.z) >= 14) { p.x += g * o; return; } }
function site() {
  const q = squads.find((k) => k.spawned && k.st !== 'done');
  for (let k = 0; k < 40; k++) {
    const x = clamp(player.x + rand(-62, 62), -140, 140), z = clamp(A.front + rand(-6, 52), -25 - FAR, 206); if (Math.hypot(x - player.x, z - player.z) < 17 || (q && Math.hypot(x - q.pos.x, z - q.pos.z) < 17)) continue;
    if (turrets.some((t) => Math.hypot(x - t.x, z - t.z) < 42) || relief.some((r) => r.st !== 'off' && Math.hypot(r.x - x, r.z - z) < 20) || colliders.some((c) => c.on && Math.hypot(c.x - x, c.z - z) < c.r + 5) || (A.rail && railD(x, z) < KEEP)) continue; return [x, z];
  } return null;
}
export function sendShip(at, doom) {
  const s = relief.find((r) => r.st === 'off') || relief.find((r) => r.st === 'wreck' && r.t > 9 && Math.hypot(r.x - G.camera.position.x, r.z - G.camera.position.z) > 40); if (!s) return false; let p = at || site(); if (!p) return false; if (A.rail && at) { const o = { x: p[0], z: p[1] }; offRail(o); p = [o.x, o.z]; }
  const armed = turrets.filter((t) => t.active && t.fire); Object.assign(s, { st: 'in', t: 0, x: p[0], z: p[1], y: groundY(p[0], p[1]) + 0.85, dur: rand(5.8, 8.4), doomAt: armed.length && (doom ?? Math.random() < 0.36) ? rand(0.42, 0.78) : 9, shot: false, out: false }); planApproach(s); approach(s, 0); s.g.visible = true; s.setRamp(0); s.jet.value = 1.2; waves.deployed += LOAD; return true;
}
function hitShip(s) { s.st = 'hit'; s.t = 0; const p = s.g.position; explode(p.x, p.y + 1, p.z, 3.4, { red: false }); smoke(p.x, p.y, p.z, 8, 9, [0.05, 0.05, 0.05], 6, 1, 1.2, 0.8); SFX.boom(p.x, p.y, p.z, 2); s.sp = [rand(-0.5, 0.5), rand(-0.9, 0.9), rand(0.7, 1.7) * (Math.random() < 0.5 ? -1 : 1)]; waves.down++; }
function crash(s) {
  s.st = 'wreck'; s.t = 0; s.jet.value = 0; const p = s.g.position; offPath(p); for (const k of [player, { x: -11.5, z: 179 }, ...squads.filter((q) => q.st !== 'done').flatMap((q) => [q.pos, { x: q.route[0][0], z: q.route[0][1] }])]) { const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz); if (d < 15) { p.x = k.x + (d > 0.1 ? dx / d : 1) * 15; p.z = k.z + (d > 0.1 ? dz / d : 0) * 15; } } if (A.rail) offRail(p); s.x = p.x; s.z = p.z; const y = groundY(p.x, p.z); p.y = y + 0.4; s.g.rotation.set(rand(-0.25, 0.1), s.g.rotation.y, rand(0.25, 0.6) * Math.sign(s.sp[2]), 'YXZ'); for (let k = 0; k < 4; k++) explode(p.x + rand(-5, 5), y + rand(0, 2), p.z + rand(-6, 6), 3.2, { red: false }); SFX.boom(p.x, y, p.z, 3); G.shake = Math.max(G.shake, clamp(1.5 - Math.hypot(p.x - G.camera.position.x, p.z - G.camera.position.z) / 80));
  for (let k = 0; k < 13; k++) { const a = rand(6.28), f = rand(3, 9); army.push(mkSoldier({ x: p.x + Math.sin(a) * 3, z: p.z + Math.cos(a) * 3, y: y + rand(1, 3), yaw: a, alive: false, st: 'fly', vx: Math.sin(a) * f, vz: Math.cos(a) * f, vy: rand(4, 10) })); }
}
export function updateWaves(dt) {
  if (waves.on && !G.hush && (waves.cd -= dt) <= 0) { waves.cd = rand(4.5, 8); if (aliveCount() < waves.limit || Math.random() < 0.4) sendShip(); }
  for (const s of relief) {
    if (s.st === 'off') continue; s.t += dt; const g = s.g;
    if (s.st === 'in') {
      const k = clamp(s.t / s.dur); approach(s, k); s.jet.value = 1 + smooth(0.6, 0.95, k) * 0.6;
      if (k > s.doomAt - 0.1 && !s.shot) { s.shot = true; const L = turrets.filter((t) => t.active); if (L.length) { const t = pick(L); for (let n = 0; n < 9; n++) { t.muzzle(t.bat[n % 3], M); approachPos(s, clamp(k + 0.1 + n * 0.006), V); V.x += rand(-4, 4); V.y += rand(-3, 4); V.z += rand(-5, 5); V.sub(M); V.multiplyScalar(1 / (0.1 * s.dur)); bolts.push({ x: M.x, y: M.y, z: M.z, vx: V.x, vy: V.y, vz: V.z, life: 0.1 * s.dur + n * 0.02, src: t.i, air: true }); } t.flick = 1.5; SFX.laser(M.x, M.y, M.z); } }
      if (k >= s.doomAt) { approachPos(s, k + 0.01, V).sub(g.position).multiplyScalar(100 / s.dur); s.vx = V.x; s.vz = V.z; hitShip(s); s.vy = -4; } else if (k >= 1) { s.st = 'down'; s.t = 0; const y = s.y - 0.8; for (let n = 0; n < 6; n++) smoke(s.x + rand(-6, 6), y, s.z + rand(-6, 6), 1, 6, [0.1, 0.095, 0.09], 2.4, 1, 0, 0.5); SFX.clamp(); }
    } else if (s.st === 'hit') {
      s.vy -= 11 * dt; g.position.x += clamp(s.vx, -30, 30) * dt; g.position.y += s.vy * dt; g.position.z += s.vz * dt; g.rotation.x += s.sp[0] * dt * 0.5; g.rotation.y += s.sp[1] * dt; g.rotation.z += s.sp[2] * dt; s.jet.value = Math.random(); smoke(g.position.x, g.position.y + 2, g.position.z, 1, 6, [0.045, 0.045, 0.045], 6, 1, 1.5, 0.85); sparks(g.position.x, g.position.y + 1, g.position.z, 3, 8, 9, 4, 1); if (Math.random() < 0.3) burstGlow(V.copy(g.position), 0xff7a28, 0.7, 3, 0.4);
      if (g.position.y < groundY(g.position.x, g.position.z) + 1.2) crash(s);
    } else if (s.st === 'down') {
      landed(s, s.t); s.jet.value = damp(s.jet.value, 0.25, 3, dt); s.setRamp(smooth(0.1, 0.9, s.t) * (1 - smooth(5, 5.8, s.t)));
      if (!s.out && s.t > 0.8) { s.out = true; for (let n = 0; n < LOAD; n++) { s.toWorld(((n % 3) - 1) * 1.1, 0, -7.4, V); army.push(mkSoldier({ type: n === 7 ? 3 : 0, st: 'drop', t: 0.1 + n * 0.17, x: V.x, z: V.z, y: groundY(V.x, V.z), hidden: true, yaw: s.yw + rand(-0.2, 0.2), run: 0.8, spd: 5 })); } }
      if (s.t > 6) { s.st = 'out'; s.t = 0; }
      const d = Math.hypot(player.x - s.x, player.z - s.z); if (d < 5 && G.mode === 'play' && !A.rail) { const m = Math.min(5 - d, 7 * dt) / (d || 1); player.x += (player.x - s.x) * m; player.z += (player.z - s.z) * m; } // didorong pelan, bukan dilempar
    } else if (s.st === 'out') {
      depart(s, s.t, dt); s.jet.value = damp(s.jet.value, 1.5, 4, dt); if (s.t > 7) { s.st = 'off'; g.visible = false; s.jet.value = 0; }
    } else if (s.st === 'wreck' && G.mode === 'play' && !A.rail && Math.hypot(player.x - s.x, player.z - s.z) < 4.8) { const d = Math.hypot(player.x - s.x, player.z - s.z) || 1; player.x = s.x + (player.x - s.x) / d * 4.8; player.z = s.z + (player.z - s.z) / d * 4.8;
    } else if (s.st === 'wreck' && s.t < 45 && Math.random() < dt * 6) { const x = s.x + rand(-3, 3), z = s.z + rand(-5, 5), y = groundY(x, z) + rand(1, 3); FX.add.add(x, y, z, 0, rand(1.5, 3.4), 0, rand(0.5, 1), 5, 1.5, 0.3, 1, 0.8, 1.6, 0, 0.6, 1); if (Math.random() < 0.4) smoke(x, y + 2, z, 1, 4, [0.045, 0.045, 0.045], 6, 3, 0.4, 0.6); if (Math.random() < 0.2) burstGlow(V.set(x, y + 1, z), 0xff6a20, 0.25, 3, 0.7); }
  }
  // Buang jenazah terjauh kalau sudah terlalu banyak untuk digambar
  if (army.length > 640) { let w = -1, wd = 0; for (let k = 0; k < army.length; k++) { const a = army[k]; if (a.alive || a.st === 'fly') continue; const d = (a.x - player.x) ** 2 + (a.z - player.z) ** 2 + (a.hidden ? 1e8 : 0); if (d > wd) { wd = d; w = k; } } if (w >= 0) army.splice(w, 1); }
}
