// Beberapa prajurit acak yang nekat menembaki menara. Senapan tidak mempan: pelurunya memantul dari baja di kaki menara atau pecah di
// shield, dan menara membalas ke arah mereka. Paling banyak MAX orang sekaligus, dipilih dari yang sedang terlihat di sekitar kamera.
import * as THREE from 'three';
import { WHO } from './names.js';
import { G, clamp, lerp, rand, pick, damp, angDamp, yawTo, burstGlow } from './env.js';
import { groundY, losClear, pushOut } from './world.js';
import { army, squads, player, A, danger, goCover, moveTo } from './army.js';
import { turrets, SH_R, SH_H, SH_GAP } from './turret.js';
import { tracer } from './combat.js';
import { sparks, FX } from './fx.js';
import { SFX } from './audio.js';
import { HUD } from './hud.js';

const MAX = 5, D = new THREE.Vector3(), V = new THREE.Vector3();
export const defy = { on: [], next: 3, talk: 6, line: 0 };
export function resetDefy() { Object.assign(defy, { on: [], next: 3, talk: 6, line: 0 }); }
// Teguran di mode biasa, berurutan dan jarang. Di film kalimatnya ada di filmscript.js
const SAY = [
  [['CAPT', 'Put that rifle away! It cannot feel you, it can only find you!', 3.4, 'loud']],
  [['CPL', 'Captain, they are shooting at it again.', 2.4], ['CAPT', 'I know. Leave them. Eyes on the case.', 2.8]],
  [['CAPT', 'Rifles on your backs! You are lighting yourselves up!', 3, 'loud']],
];

const free = (s) => s.alive && !s.hidden && s.type === 0 && !s.sq && s.sh < 0.2 && (s.st === 'cover' || (s.st === 'charge' && s.t <= 0));
// Tempat berdiri di samping batunya dengan pandangan bersih ke menara
function stand(s, t) {
  const dx = t.x - s.x, dz = t.z - s.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; if (L < 70) return null;
  for (const o of [0, 1.8, -1.8, 3, -3, 4.4, -4.4]) { const x = s.x - uz * o, z = s.z + ux * o, p = { x, z }, y = groundY(x, z) + 1.4; pushOut(p, 0.45, -50); if (Math.hypot(p.x - x, p.z - z) < 0.05 && losClear(x, y, z, t.x - ux * 45, lerp(y, t.baseY + 26, 1 - 45 / L), t.z - uz * 45)) return [x, z]; } return null;
}
function begin(s, t, [x, z], sec) { if (s.rock) { s.rock.use--; s.rock = null; } Object.assign(s, { st: 'defy', ph: 'out', tw: t, tx: x, tz: z, t: 0, up: 0, low: Math.random() < 0.3 ? 1 : 0, left: sec || rand(3.2, 6.5), heat: 0, burst: 0, high: rand(24, 60) }); defy.on.push(s); }
function stop(s) { s.lookT = 0; s.gun = 0; if (G.hush) { s.st = 'cover'; s.t = rand(1, 4); } else goCover(s, 0); }
// Menyuruh n prajurit di sekitar kamera menembak. Yang di depan kamera didahulukan
export function rouse(n = 1, { near = 8, far = 70, sec = 0 } = {}) {
  const c = G.camera.position, L = []; G.camera.getWorldDirection(D); const f = Math.hypot(D.x, D.z) || 1;
  for (const s of army) { if (!free(s)) continue; const dx = s.x - c.x, dz = s.z - c.z, d = Math.hypot(dx, dz); if (d < near || d > far || Math.hypot(s.x - player.x, s.z - player.z) < 6 || squads.some((q) => q.spawned && q.st !== 'done' && Math.hypot(s.x - q.c.x, s.z - q.c.z) < 8)) continue; L.push([d + ((dx * D.x + dz * D.z) / (f * d) < 0.5 ? 70 : 0) + rand(22), s]); }
  L.sort((a, b) => a[0] - b[0]); let k = 0; for (const [, s] of L.slice(0, 16)) { if (k >= n) break; const t = danger(s.x, s.z); if (!t.active) continue; const p = stand(s, t); if (p) { begin(s, t, p, sec); k++; } } return k;
}

/* ---------- Tembakan ---------- */
// Peluru berhenti: kilat kecil, percikan, dan kadang pecahannya terpental. Kilatnya diperbesar dari jauh supaya tetap terbaca
function bounce(x, y, z, dx, dy, dz, t, steel) {
  const c = G.camera.position.distanceTo(V.set(x, y, z)), nx = (x - t.x) / (Math.hypot(x - t.x, z - t.z) || 1), nz = (z - t.z) / (Math.hypot(x - t.x, z - t.z) || 1), w = 2 * (dx * nx + dz * nz);
  FX.add.add(x, y, z, 0, 0, 0, 0.1, steel ? 12 : 4, steel ? 8 : 6, steel ? 4 : 9, 1, 0.5 + c * 0.0065, 0.2, 0, 0, 3); if (c < 170) sparks(x, y, z, steel ? 8 : 4, 9, 9, 4, 1.2, 1);
  if (Math.random() < 0.45) { const L = rand(16, 46), rx = dx - w * nx + rand(-0.3, 0.3), ry = dy + rand(0, 0.5), rz = dz - w * nz + rand(-0.3, 0.3), q = Math.hypot(rx, ry, rz) || 1; tracer(x, y, z, x + rx / q * L, y + ry / q * L, z + rz / q * L, [5, 3.4, 1.6], 0.03, 190, false); }
  if (c < 170 && Math.random() < 0.6) (steel ? SFX.ricochet : SFX.shieldHit)(x, y, z);
}
function fire(s, t) {
  const p = s.gun - 1, h = 1.05 * Math.cos(p), x = s.x - Math.sin(s.yaw) * h + Math.cos(s.yaw) * 0.08, z = s.z - Math.cos(s.yaw) * h - Math.sin(s.yaw) * 0.08, y = s.y + 1.4 - 0.46 * s.crouch + 1.05 * Math.sin(p);
  D.set(t.x + rand(-2.5, 2.5) - x, t.baseY + s.high + rand(-2, 2) - y, t.z + rand(-2.5, 2.5) - z); const far = D.length(), flat = Math.hypot(D.x, D.z); D.divideScalar(far); let e = far * (1 - 7.4 / flat), steel = true;
  // Shield menutup menara dari SH_GAP ke atas, jadi hanya tembakan rendah yang sampai ke bajanya
  const ox = (x - t.x) / SH_R, oy = (y - t.baseY) / SH_H, oz = (z - t.z) / SH_R, dx = D.x / SH_R, dy = D.y / SH_H, dz = D.z / SH_R, a = dx * dx + dy * dy + dz * dz, b = ox * dx + oy * dy + oz * dz, q = b * b - a * (ox * ox + oy * oy + oz * oz - 1);
  if (q > 0) { const k = (-b - Math.sqrt(q)) / a; if (k > 0 && k < e && y + D.y * k - t.baseY > SH_GAP) { e = k; steel = false; } }
  tracer(x, y, z, x + D.x * e, y + D.y * e, z + D.z * e, [1.3, 5.2, 9.5], 0.035, 330, (X, Y, Z, vx, vy, vz) => bounce(X, Y, Z, vx, vy, vz, t, steel));
  FX.add.add(x, y, z, 0, 0, 0, 0.05, 2, 5, 8, 1, 0.42, 0.2, 0, 0, 3); if (Math.random() < 0.35) burstGlow(V.set(x, y, z), 0x4ab4ff, 0.22, 2, 0.1); SFX.rifle(x, y, z);
}
A.defy = (s, dt) => {
  const t = s.tw; s.y = damp(s.y, groundY(s.x, s.z), 14, dt); s.up = 0; s.sh = damp(s.sh, 0, 20, dt); s.se = Math.min(1, s.se + dt / 9); if (!t.active || G.hush) return stop(s);
  if (s.ph === 'out') { if ((s.t += dt) > 3.5) return stop(s); if (moveTo(s, dt, 4.4)) { s.ph = 'fire'; s.cd = rand(0.7, 0.95); } return; }
  s.run = damp(s.run, 0, 9, dt); s.aim = damp(s.aim, 0, 6, dt); s.crouch = damp(s.crouch, s.low, 7, dt); s.yaw = angDamp(s.yaw, yawTo(t.x - s.x, t.z - s.z), 8, dt);
  if (s.ph === 'slump') { s.gun = 0.76; if ((s.t -= dt) < 0) stop(s); return; } // senapan turun, menatap menara yang tidak tergores
  const p = clamp(Math.atan2(t.baseY + s.high - s.y - 1.4, Math.hypot(t.x - s.x, t.z - s.z)), 0, 0.75); s.gun = 1 + p; s.lookT = p * 0.7; s.heat += dt; s.left -= dt; s.cd -= dt;
  if (s.cd < 0) { if (s.burst > 0) { s.burst--; s.cd = 0.105; if (s.r && s.r.gun > 0.93) fire(s, t); } else if (s.left < 0) { s.ph = 'slump'; s.t = rand(0.9, 1.9); s.lookT = Math.max(0.16, p); } else { s.burst = 3 + (Math.random() * 5 | 0); s.cd = rand(0.3, 0.95); s.high = Math.random() < 0.35 ? rand(6, 15) : rand(22, 62); } }
};
// Sasaran balasan untuk menara t: orang yang sudah cukup lama menembak
export function defier(t) { const L = defy.on.filter((s) => s.tw === t && s.alive && s.heat > 1.3); return L.length ? pick(L) : null; }
export function updateDefy(dt) {
  if (defy.on.length) defy.on = defy.on.filter((s) => s.alive && s.st === 'defy'); if ((G.mode !== 'play' && G.mode !== 'cine') || G.hush || !turrets.some((t) => t.active && t.fire)) return;
  if ((defy.next -= dt) < 0) { defy.next = rand(0.5, 2.4); if (defy.on.length < MAX) rouse(1); }
  if (HUD.film || G.mode !== 'play' || defy.line >= SAY.length || (defy.talk -= dt) > 0 || HUD.busy()) return;
  if (defy.on.some((s) => s.heat > 0.8 && Math.hypot(s.x - player.x, s.z - player.z) < 34)) { for (const [w, text, sec, kind] of SAY[defy.line++]) HUD.say(WHO[w], text, sec, kind); defy.talk = 75; }
}
