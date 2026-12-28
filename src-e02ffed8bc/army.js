// Prajurit penyerbu dan tiga regu bom "Hammer".
import * as THREE from 'three';
import { G, clamp, lerp, smooth, rand, pick, damp, angDamp, yawTo } from './env.js';
import { W, ROUTES, groundY, pushOut } from './world.js';
import { mkSoldier } from './soldiers.js';
import { ships, SLOTS, MYSLOT, MY } from './ships.js';
import { turrets } from './turret.js';
import { FX, addScorch, explode, smoke, sparks } from './fx.js';
import { mega, startMega, tracer } from './combat.js';
import { HAMMER } from './names.js';
import { SFX } from './audio.js';
import { ride, seat, board, stride, doorway } from './rail.js';

export const TOTAL = 296;
export const army = [], squads = [];
export const A = { front: 178, floor: 0, budget: 8, rate: 1.7, free: true, killed: 0, storm: null, defy: null, rail: null }; // rail: jalur tetap, hanya diisi di mode Director
export const player = { x: 0, y: 0, z: 0, eye: 1.68, vx: 0, vz: 0, hp: 100, alive: true, crouch: false, hurt: () => {}, solid: false };
const V = new THREE.Vector3(), Q = new THREE.Vector3();

export const aliveCount = () => { let n = 1; for (const s of army) if (s.alive) n++; for (const q of squads) for (const m of q.m) if (m.alive) n++; return n; };
export const danger = (x, z) => { let b = null, bd = 1e9; for (const t of turrets) if (t.alive) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; b = t; } } return b || { x: 0, z: -320 }; };

/* ---------- Tentara ---------- */
export function resetArmy() {
  army.length = squads.length = 0; Object.assign(A, { front: 178, floor: 0, budget: 8, free: true, killed: 0 });
  for (let i = 0; i < 12; i++) for (let k = 0; k < 24 && army.length < TOTAL - 13; k++) { if (i === MY && k === MYSLOT) continue; army.push(mkSoldier({ type: k === 15 ? 3 : 0, st: 'ship', ship: i, slot: k, look: rand(-0.05, 0.05) })); }
  for (let i = 0; i < 3; i++) squads.push(new Squad(i));
}
export function placeInShips() { for (const s of army) if (s.st === 'ship') { const sh = ships[s.ship], [lx, lz] = SLOTS[s.slot]; sh.toWorld(lx + (s.seed - 0.5) * 0.16, 0, lz + (s.seed * 7 % 1 - 0.5) * 0.3, V); s.x = V.x; s.y = V.y; s.z = V.z; s.yaw = sh.g.rotation.y + (s.seed - 0.5) * 0.25; s.hidden = false; } }
// Berjalan keluar lewat pintu depan: baris depan lebih dulu.
export function disembark() { for (const s of army) if (s.st === 'ship') { const sh = ships[s.ship], [lx, lz] = SLOTS[s.slot], row = (lz + 5.5) / 1.5; s.st = 'march'; s.t = row * 0.42 + rand(0.25) + (sh.late || 0); s.tx = sh.home.x + lx * rand(2.2, 5.2) + rand(-3, 3); s.tz = sh.home.z - 29 + row * 1.9 + rand(-2.5, 2.5); s.exitX = sh.home.x + lx * 0.8 - Math.sin(sh.yaw) * 10.5; s.exitZ = sh.home.z - 10.5; s.deck = sh.home.y; s.spd = rand(1.75, 2.2); } }
export function startCharge() { for (const s of army) if (s.alive && s.st !== 'charge') { if (s.st === 'ship' || (s.st === 'march' && s.z > 194)) { s.st = 'exit'; s.t = rand(1.5); s.spd = 4.5; s.exitX ??= ships[s.ship].home.x; s.exitZ ??= ships[s.ship].home.z - 10.5; } else goCover(s, rand(0.1, 1.1)); } }
export function goCover(s, delay = 0) {
  let best = null, bs = 1e9; for (let k = 0; k < 9; k++) { const r = pick(W.rocks), c = Math.abs(r.z - (A.front + (s.seed - 0.35) * 34)) + Math.abs(r.x - s.x) * 0.55 + (r.use || 0) * 4 + rand(10) + (A.rail && (r.node || r === A.rail[0].first) ? 90 : 0); if (c < bs) { bs = c; best = r; } }
  if (s.rock) s.rock.use--; s.rock = best; best.use = (best.use || 0) + 1; const d = danger(best.x, best.z); let dx = best.x - d.x, dz = best.z - d.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const o = rand(-1, 1) * best.r * 0.95, b = best.r + rand(0.7, 1.7);
  s.tx = best.x + dx * b - dz * o; s.tz = best.z + dz * b + dx * o; s.st = 'charge'; s.t = delay; s.spd = rand(4.6, 6.1);
}
export function killSoldier(s, fx, fz, force = 6) {
  if (!s.alive || s.st === 'medic' || s.st === 'sgt') return; s.alive = false; s.st = 'fly'; const a = fx === null ? rand(6.28) : Math.atan2(s.x - fx, s.z - fz) + rand(-0.5, 0.5); s.vx = Math.sin(a) * force * rand(0.4, 1); s.vz = Math.cos(a) * force * rand(0.4, 1); s.vy = force * rand(0.35, 1.05); s.y += 0.05; if (s.rock) { s.rock.use--; s.rock = null; } A.killed++;
}
/* ---------- Shield prajurit ----------
   Senjata kecil tidak mempan pada turret, jadi mereka hanya mengandalkan shield di lengan. Shield menahan peluru, tapi hanya
   menyala selama prajurit jongkok (saat berdiri kakinya terbuka), habis dalam beberapa detik, dan setiap selesai dipakai harus
   terisi penuh dulu. Sambaran laser besar menembusnya. */
const DRAIN = 1 / 4.4, CHARGE = 1 / 9;
export const raise = (s, sec) => { if (!s.flat) s.up = Math.max(s.up, sec); };
const kneel = (s, dt) => { s.crouch = damp(s.crouch, 1, 10, dt); s.run = damp(s.run, 0, 10, dt); s.aim = damp(s.aim, 0, 6, dt); const d = danger(s.x, s.z); s.yaw = angDamp(s.yaw, yawTo(d.x - s.x, d.z - s.z), 6, dt); };
function shards(s, n) { const y = s.y + 1.2 - s.crouch * 0.4, si = Math.sin(s.yaw), co = Math.cos(s.yaw); for (let k = 0; k < n; k++) { const o = rand(-0.55, 0.55); FX.add.add(s.x - si * 0.7 + co * o, y + rand(-0.6, 0.6) + s.tilt * 0.9, s.z - co * 0.7 - si * o, rand(-3, 3) - si * 2, rand(0, 4), rand(-3, 3) - co * 2, rand(0.25, 0.6), 0.8, 3.4, 5, 1, 0.07, 0.02, 9, 0.6, 2); } }
// Peluru mengenai shield: true kalau tertahan
function absorb(s, cost) { if (s.sh < 0.5 || s.se <= 0 || s.crouch < 0.55) return false; s.se -= cost; s.hit = 1; SFX.shieldHit(s.x, s.y + 1.2, s.z); shards(s, 3); if (s.se <= 0) { s.se = 0; s.up = 0; s.flat = true; shards(s, 14); SFX.shieldBreak(s.x, s.y + 1.2, s.z); } return true; }
// Satu-satunya tempat shield prajurit menyala. lit: menyala pada frame sebelumnya, flat: sedang isi ulang
function guard(s, dt) {
  const on = s.up > 0 && !s.flat && s.se > 0 && s.crouch > 0.55; s.up = Math.max(0, s.up - dt);
  if (on) { s.lit = true; if ((s.se -= dt * DRAIN) <= 0) { s.se = 0; shards(s, 6); } } else { if (s.lit) { s.lit = false; s.flat = true; s.up = 0; } if ((s.se += dt * CHARGE) >= 1) { s.se = 1; s.flat = false; } }
  s.sh = damp(s.sh, on ? 1 : 0, on ? 13 : 20, dt); s.hit = Math.max(0, s.hit - dt * 4);
}
const canKill = () => A.free || (A.budget >= 1 && aliveCount() > A.floor);
export function blastArmy(x, y, z, r, dmg, kind) {
  for (const s of army) { if (!s.alive || s.st === 'ship') continue; const d = Math.hypot(s.x - x, s.z - z);
    if (kind !== 'mega' && d < r + 7 && s.up <= 0 && s.se >= 1 && s.st !== 'medic' && s.st !== 'wall' && Math.random() < 0.18) raise(s, rand(1.5, 3.5));
    if (d < r && Math.abs(s.y - y) < 4 && (kind === 'mega' || Math.random() < 0.9)) { if (kind !== 'mega' && absorb(s, s.st === 'wall' ? 0.2 : 0.7)) continue; if (s.st === 'wall' && s.sq.rail) { if (kind === 'mega' || G.time < (A.gap || 0)) continue; A.gap = G.time + 3.5; } else if (s.st === 'wall' && kind !== 'mega' && Math.random() < 0.72) continue; if (canKill() || (kind === 'mega' && aliveCount() > A.floor)) { if (!A.free) A.budget = Math.max(0, A.budget - 1); killSoldier(s, x, z, kind === 'mega' ? 11 : 7); } else s.run = 0; } }
  if (G.mode !== 'play' || A.rail) return; // di film, yang terjadi pada HAMMER hanya yang tertulis di naskah
  // Shield pemain yang terangkat di dekat koper ikut menutupi regu. Setelah satu anggota gugur, sisanya dapat jeda.
  for (const q of squads) if (q.spawned && kind !== 'mega' && Math.hypot(q.c.x - x, q.c.z - z) < r + 5) q.takeCover();
  for (const q of squads) if (q.spawned && q.safe <= 0 && q.i === 1) for (const m of q.m) if (m.alive && !m.hidden && !m.off && !(m.hitT > 0)) { const d = Math.hypot(m.x - x, m.z - z); if (d < r + 0.4) { const w = kind !== 'mega' && ((m.sh > 0.5 && m.crouch > 0.55) || q.cover); if (w) { m.hit = 1; SFX.shieldHit(m.x, m.y + 1.2, m.z); shards(m, 4); } m.hp -= dmg * 0.36 * (1 - 0.5 * d / (r + 0.4)) * (w ? (q.cover ? 0.12 : 0.4) : 1); m.hitT = 0.3; if (m.hp <= 0) { killSoldier(m, x, z, 7); q.safe = 5; break; } } }
}

export function moveTo(s, dt, spd, rad = 0.35, low = 0) {
  const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz); if (d < 0.35) { s.v = 0; s.run = damp(s.run, 0, 8, dt); return true; }
  // Kecepatan dan arah punya percepatan: mulai pelan, melambat menjelang tujuan, dan berbelok dalam lengkungan
  if (G.time - (s.mt || 0) > 0.2) s.v = Math.min(s.v || 0, 0.8); s.mt = G.time; if (s.side > 0) s.side -= dt; s.sk = damp(s.sk || 0, s.side > 0 ? s.turn || 1 : 0, 6, dt);
  s.yaw = angDamp(s.yaw, yawTo(dx, dz) + 1.35 * s.sk, d < 2 ? 10 : 6.5, dt); s.v = damp(s.v || 0, spd * (s.thru ? 1 : Math.min(1, d / 1.7 + 0.2)), 4.2, dt); const v = s.v, ox = s.x, oz = s.z;
  s.x -= Math.sin(s.yaw) * v * dt; s.z -= Math.cos(s.yaw) * v * dt; pushOut(s, rad, s.y); const mv = Math.hypot(s.x - ox, s.z - oz); if (v > 0.8 && mv < v * dt * 0.4 && !(s.side > 0)) { s.side = rand(0.5, 1.2); s.turn = Math.random() < 0.8 && s.turn ? s.turn : (Math.random() < 0.5 ? 1 : -1); }
  s.run = damp(s.run, clamp(v / 5.2, 0.3, 1), 7, dt); s.phase += v * dt * lerp(2.75, 1.9, smooth(1.8, 5.2, v)); s.crouch = damp(s.crouch, low, 8, dt); s.aim = damp(s.aim, 0, 8, dt); return false;
}
export function flyBody(s, dt) {
  s.up = 0; s.sh = damp(s.sh, 0, 12, dt); s.carry = damp(s.carry, 0, 6, dt); s.aim = damp(s.aim, 0, 6, dt);
  if (s.st === 'fly') { s.vy -= 15 * dt; s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt; s.dead = Math.min(1, s.dead + dt * 2.3); s.yaw += dt * (s.seed - 0.5) * 3; s.crouch = damp(s.crouch, 0, 6, dt); s.run = damp(s.run, 0.35, 4, dt); s.phase += dt * 9; const g = groundY(s.x, s.z); if (s.y <= g) { s.y = g; if (s.vy < -4) { s.vy *= -0.18; s.vx *= 0.4; s.vz *= 0.4; } else if (s.dead >= 1) { s.st = 'dead'; addScorch(s.x, s.z, 1.9); } else { s.vy = 0; s.vx *= 0.85; s.vz *= 0.85; } } }
  else { s.run = damp(s.run, 0, 5, dt); s.y = damp(s.y, groundY(s.x, s.z), 8, dt); }
}
function updateSoldier(s, dt) {
  s.look = damp(s.look, s.lookT || 0, 2.5, dt); if (s.gun && s.alive && s.st !== 'defy' && s.st !== 'storm') s.gun = 0; // selain yang nekat, senapan tetap di punggung
  switch (G.hush && (s.st === 'cover' || s.st === 'charge') ? 'watch' : s.st) {
    case 'ship': case 'medic': return;
    case 'storm': A.storm && A.storm(s, dt); return;
    case 'defy': A.defy(s, dt); return; // menembaki menara, lihat defy.js
    case 'march': if ((s.t -= dt) > 0) return;
      if (!s.out) { const tx = s.tx, tz = s.tz; s.tx = s.exitX; s.tz = s.exitZ; const ok = moveTo(s, dt, s.spd); s.tx = tx; s.tz = tz; if (ok || s.z < s.exitZ + 0.4) s.out = true; } else if (!s.halt || s.z > s.exitZ - 2 - s.seed * 7) moveTo(s, dt, s.spd); else s.run = damp(s.run, 0, 6, dt); break;
    case 'exit': if ((s.t -= dt) > 0) return; { const tx = s.tx, tz = s.tz; s.tx = s.exitX + (s.seed - 0.5) * 2; s.tz = s.exitZ; const ok = moveTo(s, dt, s.spd); s.tx = tx; s.tz = tz; if (ok || s.z < s.exitZ + 0.6) { s.out = true; goCover(s); } } break;
    case 'drop': if ((s.t -= dt) > 0) return; s.hidden = false; goCover(s); return;
    case 'charge': if ((s.t -= dt) > 0) return; if (s.up <= 0 && s.se >= 1 && Math.random() < dt * 0.13) raise(s, rand(1.6, 3.4)); if (s.up > 0 && !s.flat) { kneel(s, dt); guard(s, dt); break; } guard(s, dt); if (moveTo(s, dt, s.spd)) { s.st = 'cover'; s.t = rand(1.8, 6); s.n = 0; } break;
    case 'cover': s.t -= dt; s.crouch = damp(s.crouch, 1, 7, dt); s.aim = damp(s.aim, 0, 6, dt); guard(s, dt); s.run = damp(s.run, 0, 9, dt); { const d = danger(s.x, s.z); s.yaw = angDamp(s.yaw, yawTo(d.x - s.x, d.z - s.z), 4, dt); }
      if (s.t <= 0) { if (s.z > A.front + 8 || Math.random() < 0.3) goCover(s); else s.t = rand(2, 6); } break;
    case 'cheer': s.crouch = damp(s.crouch, 0, 5, dt); s.aim = damp(s.aim, 0, 4, dt); s.wave = damp(s.wave, s.seed > 0.5 ? 1 : 0, 3, dt); guard(s, dt); s.lookT = 0.5; s.run = damp(s.run, 0, 5, dt); break;
    case 'watch': s.crouch = damp(s.crouch, s.seed > 0.7 || G.flinch > s.seed ? 1 : 0, G.flinch ? 9 : 3, dt); s.aim = damp(s.aim, 0, 3, dt); s.up = G.flinch > s.seed * 0.8 ? 0.4 : 0; guard(s, dt); s.lookT = 0.32; s.run = damp(s.run, 0, 5, dt); s.yaw = angDamp(s.yaw, yawTo(turrets[0].x - s.x, turrets[0].z - s.z), 3, dt); break;
    // Dinding shield di depan koper pada lari terakhir: tiga baris yang maju jongkok dan bergantian di depan selagi baris lain mengisi daya
    case 'wall': if (s.sq.rail) { s.sq.escort(s, dt); break; } { const q = s.sq, c = q.c, wait = q.st === 'cover', still = q.st === 'plant', row = (((s.wk / 3 | 0) - q.rot) % 3 + 3) % 3, [wx, wz] = WALL[row][s.wk % 3], ox = wait ? wx * 1.1 : wx, oz = wait ? 2.4 - wz * 0.5 : wz, co = Math.cos(c.yaw), si = Math.sin(c.yaw);
      s.tx = c.x + co * ox + si * oz; s.tz = c.z - si * ox + co * oz; const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz), back = si * dx + co * dz;
      if (!wait && d < 7 && back > 0.7) { const v = Math.min(d, 1.5 * dt); s.x += dx / d * v; s.z += dz / d * v; s.yaw = angDamp(s.yaw, c.yaw, 7, dt); s.run = damp(s.run, 0.4, 8, dt); s.phase -= v * 2.7; s.crouch = damp(s.crouch, 1, 7, dt); }
      else if (d > 0.9) moveTo(s, dt, clamp(2.9 + d * 1.6, 4, wait ? 6.4 : 8.8), 0.35, d < 4 && !wait ? 1 : 0);
      else { s.x = damp(s.x, s.tx, 10, dt); s.z = damp(s.z, s.tz, 10, dt); s.run = damp(s.run, c.run, 12, dt); s.phase += dt * c.run * 14; s.crouch = damp(s.crouch, 1, 7, dt); s.yaw = angDamp(s.yaw, still ? yawTo(ox * co + oz * si, oz * co - ox * si) : c.yaw, 7, dt); }
      s.up = !wait && row === 0 ? 0.3 : 0; guard(s, dt); s.tilt = damp(s.tilt, still ? 1 : 0, 4, dt); if (!wait && !still && q.st !== 'toplant') { s.tilt = 0; s.sq = null; goCover(s, rand(0.3)); s.spd = 6.6; } break; }
    default: flyBody(s, dt); return;
  }
  const g = groundY(s.x, s.z); if (s.deck && !(s.out)) { const zr = ships[s.ship].home.z - 7; s.y = s.z > zr ? s.deck : Math.max(g, s.deck - (zr - s.z) * 0.3); } else s.y = damp(s.y, g, 14, dt);
}

/* ---------- Regu bom: satu koper berat yang digotong empat orang ----------
   Menara 1 tanpa cela. Menara 2: tangan kiri Rusdi terluka, koper berkali-kali turun. Menara 3: tangan kanannya tertembak, Private Hendra
   Alas Daun menggantikannya, dua orang belakang terpental oleh sinar besar, lalu Gatot dan Hendra menyeret koper berdua. Pelatuknya
   tidak mau mengunci, jadi Hendra tinggal untuk menahannya. */
const SPOT = [[-0.83, -0.72], [0.83, -0.72], [-0.83, 0.72], [0.83, 0.72]]; // posisi pemegang relatif ke koper, depan = -z
const HAUL = [[-0.52, -1.42], [0.52, -1.42]]; // dua orang di depan koper yang diseret
const PACE = [0, 0.42, 0.66, 0.85, 1]; // makin sedikit tangan, makin lambat
const WALL = [[[-1.45, -3.2], [0, -3.6], [1.45, -3.2]], [[-2.4, -1.9], [0, -2.35], [2.4, -1.9]], [[-2.9, -0.2], [-3.4, 1.2], [2.9, -0.2]]]; // baris depan (shield menyala), berikutnya, dan yang mengisi daya; relatif ke koper
// Khusus mode Director. Setiap pengawal punya lajur sendiri (0,5 m), jadi saat bertukar baris mereka hanya maju atau mundur dan tidak
// pernah bertabrakan. WAIT: dua barisan di kiri dan kanan koper saat menunggu. POST: tempat saat bom dipasang, urut dari kiri ke kanan
const LANE = (k) => (k % 3) * 3 + (k / 3 | 0), DEPTH = [4.8, 3.7, 2.6], WAIT = [[-2, 1.6], [-2, 0.6], [2, 0.4], [-2, 2.7], [2, 1.5], [2, 2.6], [-2, 3.8], [2, 3.7], [2, 4.8]], POST = [[-3.3, 1.6], [-3.1, -0.8], [-2.4, 0.4], [-1.5, 1.5], [0, 1.7], [1.5, 1.5], [2.4, 0.4], [3.1, -0.8], [3.3, 1.6]];
// Tempat berkumpul saat mundur, terhadap batu tujuan: Gatot, Rusdi, Aimar, Amba. DUCK: bagian jalan tempat regu berlutut
const HOME = [[-0.65, 2.5], [0.65, 1.4], [-2, 1.3], [2, 1.3]];
const DUCK = { '0-1': 0.72, '0-3': 0.45, '0-5': 0.5, '0-6': 0.42, '1-3': 0.2, '2-2': 0.4, '2-3': 0.45 }
export class Squad {
  constructor(i) { this.i = i; this.name = 'HAMMER'; this.t = turrets[i]; this.route = ROUTES[i]; this.node = 0; this.st = 'hidden'; this.spawned = false; this.plant = 0; this.lost = 0; this.safe = 0; this.duck = 0; this.duckCd = 0; this.rot = 0; this.rotT = 0; this.fill = 0; this.cover = false; this.path = []; this.ev = () => {}; this.c = mkSoldier({ seed: 0.3, lift: 0 }); Object.assign(this, { who: [...HAMMER], extra: [], busy: () => false, tale: 0, stall: 0, stallT: 0, why: '', leg: 0, slipT: 0, out: -1, lock: false, lockT: 0, beam: 0, drag: 0, jam: 0, long: 9, over: 0 }); this.m = [0, 1, 2, 3].map((k) => mkSoldier({ type: 1, hidden: true, k, st: 'sq', seed: 0.5 + k * 0.11 })); }
  get rail() { return A.rail && A.rail[this.i]; }
  // Tempat berhenti di balik batu ke-n, di sisi yang jauh dari turret
  park(n) { if (this.rail) { const p = this.rail.at(this.rail.stops[n]); return [p.x, p.z]; } const [rx, rz] = this.route[n], L = Math.hypot(rx - this.t.x, rz - this.t.z); return [rx + (rx - this.t.x) / L * 5.2, rz + (rz - this.t.z) / L * 5.2]; }
  // Titik di samping batu ke-n supaya koper tidak menabrak batu saat berangkat
  around(n, to) { const [rx, rz] = this.route[n], dx = to[0] - rx, dz = to[1] - rz, L = Math.hypot(dx, dz) || 1, s = (this.c.x - rx) * -dz + (this.c.z - rz) * dx > 0 ? 1 : -1; return [rx - dz / L * s * 5.8, rz + dx / L * s * 5.8]; }
  // Tempat mundur sebelum meledak. Ledakan menara terakhir jauh lebih besar, jadi mereka mundur sampai batu kedua
  get home() { return this.i === 2 ? 1 : Math.max(0, this.route.length - 2); }
  fallTo() { return this.park(this.home); }
  // Orang HAMMER menurut namanya, termasuk yang sudah tidak memegang koper
  mate(w) { const k = this.who.indexOf(w); if (k >= 0) return this.m[k]; const e = this.extra.find((o) => o.who === w); return e ? e.s : null; }
  bombSpot() { const [rx, rz] = this.route[this.route.length - 1], a = Math.atan2(rx - this.t.x, rz - this.t.z); return [this.t.x + Math.sin(a) * 11.6, this.t.z + Math.cos(a) * 11.6]; }
  at([x, z]) { const c = this.c, co = Math.cos(c.yaw), si = Math.sin(c.yaw); return [c.x + co * x + si * z, c.z - si * x + co * z]; }
  // Kecepatan koper: menara 1 mulus, menara 2 tertahan tangan yang sakit, dan saat diseret majunya tersendat-sendat
  pace(run, hands) { if (this.drag) return 1.75 * (0.6 + 0.4 * Math.sin(this.c.phase * 1.5)); return (run ? 2.95 : 4.9) * PACE[hands] * [1.06, this.tale ? 0.74 : 1, this.tale > 2 ? 0.95 : 0.88][this.i]; }
  hold(k, out = 1) { const c = this.c, co = Math.cos(c.yaw), si = Math.sin(c.yaw), x = SPOT[k][0] * out, z = SPOT[k][1] * out; return [c.x + co * x + si * z, c.z - si * x + co * z]; }
  spawn() { this.spawned = true; this.st = 'cover'; this.node = 0; const [x, z] = this.park(0), c = this.c; Object.assign(c, { x, z, y: groundY(x, z), yaw: yawTo(this.t.x - x, this.t.z - z), lift: 0, low: 0, run: 0 }); if (this.rail) { seat(this.rail, c, this.rail.stops[0], 0); this.goal = c.rs; } this.m.forEach((m, k) => { const [mx, mz] = this.hold(k); Object.assign(m, { x: mx, z: mz, y: groundY(mx, mz), hidden: false, crouch: 1, hp: 100, alive: true, st: 'sq', yaw: c.yaw, sh: 0, se: 1, up: 0, flat: false, carry: 0 }); }); if (this.i === 2) this.m[1].bandL = 1; this.showCase(0); }
  get pos() { return { x: this.c.x, z: this.c.z, n: this.alive }; }
  get alive() { return this.m.reduce((n, m) => n + (m.alive ? 1 : 0), 0); }
  get canOrder() { return this.st === 'cover' && this.alive > 0 && !this.lock; }
  order() {
    if (!this.canOrder) return false; const R = this.rail; if (R) { const n = this.node + 1; this.goal = n < this.route.length ? R.stops[n] : R.len; this.form = n < this.route.length ? 0 : 4; const f = DUCK[`${this.i}-${n}`]; this.duckAt = f ? this.c.rs + (this.goal - this.c.rs) * f : 1e9; } const last = this.node === this.route.length - 1, to = last ? this.bombSpot() : this.park(this.node + 1); this.path = [this.around(this.node, last ? [this.t.x, this.t.z] : this.route[this.node + 1]), to]; if (last) { this.st = 'toplant'; this.rot = this.rotT = 0; this.fill = 1; } else { this.node++; this.st = 'move'; } this.leg = 0; this.slipT = R ? 3.6 : rand(3, 4.5); this.ev('order', this); return true;
  }
  // Peluru jatuh dekat koper: regu berlutut dan mengangkat shield sebentar, lalu lari lagi selagi dayanya terisi
  takeCover() { if (this.st !== 'move' || this.duckCd > 0 || this.c.lift < 0.85) return; this.duck = 2.8; this.duckCd = 12.5; this.ev('duck', this); }
  // Prajurit terdekat mengisi tempat kosong di dinding shield; yang terlalu jauh muncul dari kabut di belakang
  wall(max = 9) {
    if (this.drag) return;
    const c = this.c, used = new Set(); for (const s of army) if (s.alive && s.st === 'wall' && s.sq === this) used.add(s.wk); const free = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((k) => !used.has(k)).slice(0, max); if (!free.length) return;
    const L = army.filter((s) => s.alive && s.type === 0 && !s.hidden && (s.st === 'cover' || s.st === 'charge')).map((s) => [Math.hypot(s.x - c.x, s.z - c.z), s]).sort((a, b) => a[0] - b[0]).slice(0, free.length);
    L.forEach(([d, s], n) => { const k = free[n]; if (s.rock) { s.rock.use--; s.rock = null; } const R = this.rail; if (R) { s.rail = null; s.door = d < 27 ? doorway(R, s, c.rs, WAIT[k][0] * 0.95) : null; if (!s.door) seat(R, s, c.rs - 20 - n * 1.7, WAIT[k][0] * 0.95); } else if (d > 26) { const a = Math.atan2(c.x - this.t.x, c.z - this.t.z) + (k - 4) * 0.16; s.x = c.x + Math.sin(a) * 22; s.z = c.z + Math.cos(a) * 22; s.y = groundY(s.x, s.z); } Object.assign(s, { st: 'wall', sq: this, wk: k, se: 1, flat: false, side: 0, up: 0, lit: false }); });
  }
  /* ---------- Mode Director: semua orang di jalur tetap, lihat rail.js ---------- */
  // Koper: dipercepat pelan dan melambat menjelang tempat berhenti. true kalau sampai
  roll(dt, spd) { const c = this.c, R = this.rail; c.rv += clamp(Math.min(spd, (this.goal - c.rs) * 1.5 + 0.35) - c.rv, -9 * dt, 4.5 * dt); c.rs = Math.min(this.goal, c.rs + c.rv * dt); R.at(c.rs, 0, c); c.yaw = angDamp(c.yaw, R.yaw(c.rs), 10, dt); c.run = damp(c.run, clamp(c.rv / 5.2, 0.3, 1), 7, dt); c.phase += c.rv * dt * lerp(2.75, 1.9, smooth(1.8, 5.2, c.rv)); if (this.goal - c.rs > 0.04) return false; c.rv = 0; return true; }
  // Memindahkan koper dan pembawanya langsung ke jarak s
  snap(s, v = 0) { const c = this.c, R = this.rail; seat(R, c, s, 0); c.rv = v; this.m.forEach((m, k) => { if (!m.alive || m.off) return; if (k === this.out) return seat(R, m, s - 2.4, 0.4); [m.x, m.z] = this.hold(k); m.y = groundY(m.x, m.z); m.yaw = c.yaw; }); }
  // Tempat menunggu, dihitung dari jarak nyata 1 m antarorang: di tikungan dalam, jarak di jalur lebih rapat daripada jarak sebenarnya
  waits() {
    if (this.wn === this.node) return this.wf; this.wn = this.node; const R = this.rail, S = R.stops[this.node], f = this.wf = [], put = (u, l) => R.at(u, R.fit(u, l), {});
    for (const g of [-1, 1]) { let u = S - 0.4, last = null; WAIT.map((w, k) => [w[1], k]).filter(([, k]) => WAIT[k][0] * g > 0).sort((a, b) => a[0] - b[0]).forEach(([d, k]) => { u = Math.min(u, S - d); let q = put(u, WAIT[k][0]); for (let n = 0; last && n < 80 && Math.hypot(q.x - last.x, q.z - last.z) < 1; n++) { u -= 0.05; q = put(u, WAIT[k][0]); } f[k] = u - S; last = q; }); } return f;
  }
  // Satu pengawal dinding shield
  escort(s, dt) {
    const R = this.rail, c = this.c, wait = this.st === 'cover', still = this.st === 'plant', k = s.wk, row = (((k / 3 | 0) - this.rot) % 3 + 3) % 3; if (!wait && !still && this.st !== 'toplant') { s.tilt = 0; s.sq = s.rail = s.door = null; goCover(s, rand(0.3)); s.spd = 6.6; return; }
    if (s.door) { s.up = 0; guard(s, dt); s.crouch = damp(s.crouch, 0, 7, dt); if (stride(s, s.door.x, s.door.z, dt, 6.6)) { seat(R, s, s.door.s, s.door.l, s.yaw); s.door = null; } return; }
    const n = LANE(k), e = still ? 1 : smooth(9, 2.5, R.len - c.rs), x = wait ? WAIT[k][0] : lerp((n - 4) * 0.5, POST[n][0], e), f = wait ? this.waits()[k] : lerp(DEPTH[row], POST[n][1], e); ride(R, s, c.rs + f, x, dt, { c, v: c.rv, back: wait, max: wait ? 6.4 : 7.2, lane: 2, low: wait ? 0 : 1, sit: 1, yaw: still ? yawTo(s.x - c.x, s.z - c.z) : yawTo(this.t.x - s.x, this.t.z - s.z) }); s.up = !wait && row === 0 ? 0.3 : 0; guard(s, dt); s.tilt = damp(s.tilt, still ? 1 : 0, 4, dt);
  }
  // Koper baru diangkat setelah dinding shield lewat dan berdiri di depan, paling lama 4 detik
  formed(dt) { if (!(this.form > 0)) return true; this.form -= dt; if (!army.some((s) => s.alive && s.sq === this && s.st === 'wall' && !s.door && (s.rs || 0) < this.c.rs + 1.9)) this.form = 0; return false; }
  // Peluru yang sudah diatur jatuh di depan regu, lalu mereka berlutut
  shell() { const R = this.rail, s = this.c.rs + 6, sd = R.room(s, 1) > R.room(s, -1) ? 1 : -1, p = R.at(s, sd * 4.4), y = groundY(p.x, p.z), e = this.t.eye(V); for (let k = 0; k < 3; k++) tracer(e.x, e.y, e.z, p.x + (k - 1) * 0.6, y, p.z + (k - 1) * 0.5, [9, 1.4, 0.6], 0.3, 1900, false); explode(p.x, y, p.z, 1, { red: false }); sparks(p.x, y + 0.3, p.z, 18, 6, 7, 3, 1); SFX.impact(p.x, y, p.z, 1.2); G.shake = Math.max(G.shake, 0.7); }
  retreat() { this.st = 'retreat'; this.timer = this.long = this.i === 2 ? 17 : 9; this.over = 0; const R = this.rail; if (R) { this.m.forEach((m, k) => { if (m.alive && !(this.i === 2 && k === 1)) { board(R, m); m.gs = R.stops[this.home] + HOME[k][1]; m.gl = HOME[k][0]; } }); return; } const [x, z] = this.fallTo(); this.m.forEach((m, k) => { m.tx = x + (k - 1.5) * 1.3; m.tz = z + (k % 2) * 1.1; }); }
  /* ---------- Cerita ---------- */
  // Tembakan mengenai tangan: koper jatuh, semua berhenti sampai mereka siap lagi
  halt(sec, why) { this.stall = sec; this.stallT = 0; this.why = why; this.ev(why, this); }
  wound(m, side, why) {
    const e = this.t.eye(V), s = side === 'L' ? -1 : 1, x = m.x + Math.cos(m.yaw) * 0.4 * s, z = m.z - Math.sin(m.yaw) * 0.4 * s; for (let k = 0; k < 3; k++) tracer(e.x, e.y, e.z, x + rand(-0.5, 0.5) * k, m.y + 0.8 - 0.4 * k, z + rand(-0.5, 0.5) * k, [9, 1.4, 0.6], 0.3, 1900, false);
    explode(x + Math.sin(m.yaw) * 1.6 + s * 0.8, m.y, z + Math.cos(m.yaw) * 1.6, 0.5, { red: false }); sparks(x, m.y + 0.95, z, 26, 6, 7, 3, 1); SFX.impact(x, m.y, z, 1.2); SFX.hurt(); SFX.thud(this.c.x, this.c.y, this.c.z); G.shake = Math.max(G.shake, 0.9); m['fold' + side] = 1; m.hit = 1; this.halt(1.6, why);
  }
  // Seorang prajurit dari dinding shield datang, bersama Bunda Rahma untuk Rusdi
  recruit() {
    this.lock = true; this.lockT = 0; if (this.rail) { const come = (o, who, l, b, back) => { const s = mkSoldier(o); s.st = 'sq'; seat(this.rail, s, this.c.rs - back, 0.4); this.extra.push({ s, who, l, b }); }; come({ seed: 0.34, k: 1 }, 'HENDRA', 2.2, 0.7, 16); come({ type: 3, seed: 0.62 }, 'MED', 1.9, 3.3, 18.5); return; } const a = Math.atan2(this.c.x - this.t.x, this.c.z - this.t.z); const come = (o, who, spot, n) => { const s = mkSoldier(o), g = a + n * 0.5; s.x = this.c.x + Math.sin(g) * 15; s.z = this.c.z + Math.cos(g) * 15; pushOut(s, 0.5, -50); s.y = groundY(s.x, s.z); s.yaw = g; s.st = 'sq'; this.extra.push({ s, who, spot }); };
    come({ seed: 0.34, k: 1 }, 'HENDRA', [2.35, 0.7], 1); come({ type: 3, seed: 0.62 }, 'MED', [2.2, 3.9], -1);
  }
  // Hendra mengambil pegangan Rusdi; lampunya berubah menjadi jingga seperti anggota HAMMER lainnya
  swap() {
    const e = this.extra.find((o) => o.who === 'HENDRA'), R = this.m[1], c = this.c, co = Math.cos(c.yaw), si = Math.sin(c.yaw), at = (x, z) => [c.x + co * x + si * z, c.z - si * x + co * z]; this.extra.splice(this.extra.indexOf(e), 1); this.m[1] = e.s; Object.assign(e.s, { type: 1, k: 1, hp: 100, tx: 0, tz: 0 }); this.who[1] = 'HENDRA'; this.out = -1; Object.assign(R, { up: 0, bandR: 1 }); this.extra.push({ s: R, who: 'RUSDI', at: at(2.7, 2.5) }); const M = this.extra.find((o) => o.who === 'MED'); M.at = at(3.4, 3.6); if (this.rail) { Object.assign(this.extra[this.extra.length - 1], { s0: c.rs - 2.4, l: 0.4 }); Object.assign(M, { s0: c.rs - 2.9, l: 1.4 }); } this.tale = 3; this.lock = true; this.lockT = -1; this.ev('swap', this, e.s);
  }
  // Lompat ke keadaan cerita yang benar kalau adegan dilewati
  catchUp() {
    const R = this.m[1]; this.stall = 0; if (this.i === 1 && !this.tale) { this.tale = 1; R.foldL = 0; R.bandL = 1; } if (this.i !== 2 || this.tale > 2) return; if (!this.extra.length) this.recruit(); R.foldL = R.foldR = 1; this.swap(); this.lock = false;
    if (this.rail) { for (const e of this.extra) if (e.s0) seat(this.rail, e.s, e.s0, e.l); return; }
    for (const e of this.extra) if (e.at) { [e.s.x, e.s.z] = e.at; e.s.y = groundY(e.s.x, e.s.z); }
  }
  // Sinar besar menyapu tepat di belakang koper dan melempar dua orang belakang beserta dinding shield
  sweep() {
    const c = this.c, L = Math.hypot(c.x - this.t.x, c.z - this.t.z), ux = (c.x - this.t.x) / L, uz = (c.z - this.t.z) / L, px = c.x + ux * 3.4, pz = c.z + uz * 3.4; this.bx = px; this.bz = pz; this.ux = ux; this.uz = uz; const p = [px - uz * 24, pz + ux * 24, px + uz * 24, pz - ux * 24]; if (this.beam === 1) { for (let k = 0; k < 4; k++) mega.path[k] = p[k]; return; }
    mega.st = 'idle'; if (startMega(this.t, p, 1.5, 1.5)) { this.beam = 1; this.ev('beam', this); } else this.beam = 1;
  }
  thrown() {
    this.beam = 2; this.drag = 1; const c = this.c, x = this.bx, z = this.bz, y = groundY(x, z), a = Math.atan2(this.ux, this.uz); explode(x + this.ux * 3.4, y, z + this.uz * 3.4, 1.9, { red: false }); for (let k = 0; k < 4; k++) explode(x + this.ux * 4 + rand(-6, 6), y, z + this.uz * 4 + rand(-2, 2), 0.9); smoke(x, y, z, 12, 5, [0.1, 0.09, 0.08], 5, 4, 0.6, 0.7); SFX.boom(x, y, z, 2.6); G.shake = Math.max(G.shake, 1.7);
    const R = this.rail; for (const k of [2, 3]) { const m = this.m[k]; if (R) { const s = c.rs - 6.6 - (k - 2) * 1.3, p = R.at(s, R.fit(s, (k - 2.5) * 4.4)); Object.assign(m, { alive: false, off: true, st: 'fly', dead: 0, downT: 0, y: m.y + 0.1, vx: (p.x - m.x) / 0.95, vz: (p.z - m.z) / 0.95, vy: 7.1 }); continue; } const g = a + (k - 2.5) * 1.1, f = rand(6.4, 7.8); Object.assign(m, { alive: false, off: true, st: 'fly', dead: 0, downT: 0, y: m.y + 0.1, vx: Math.sin(g) * f, vz: Math.cos(g) * f, vy: rand(6, 7.4) }); }
    for (const s of army) if (s.alive && s.sq === this && s.st === 'wall') { s.sq = null; if (Math.random() < 0.62) killSoldier(s, x, z, 10); else { s.tilt = 0; goCover(s, rand(0.6)); s.spd = 6.4; } } this.halt(1.8, 'thrown');
  }
  // Untuk melewati adegan: langsung ke keadaan setelah dua orang terpental
  scatter() {
    const c = this.c, a = Math.atan2(c.x - this.t.x, c.z - this.t.z); this.beam = 2; this.drag = 2; mega.st = 'idle'; for (const s of army) if (s.sq === this) { s.sq = null; if (s.alive && s.st === 'wall') { s.tilt = 0; goCover(s, 0); } }
    for (const k of [2, 3]) { const m = this.m[k], g = a + (k - 2.5) * 0.7; Object.assign(m, { off: true, alive: true, st: 'sq', dead: 0, hp: 100, x: c.x + Math.sin(g) * 17, z: c.z + Math.cos(g) * 17 }); if (this.rail) this.rail.at(c.rs - 26 - k, (k - 2.5) * 4.4, m); else pushOut(m, 0.5, -50); m.y = groundY(m.x, m.z); }
  }
  story(dt) {
    const c = this.c, M = this.m, R = M[1], going = (this.st === 'move' || this.st === 'toplant') && c.lift > (this.drag ? 0.3 : 0.85) && this.stall <= 0 && this.duck <= 0; if (this.st === 'cover') this.lockT += dt;
    if (this.stall > 0) { this.stallT += dt; if (this.stallT > 16 || !this.busy()) this.stall -= dt; if (this.stall <= 0) { this.stall = 0; const w = this.why; this.why = ''; this.ev('up', this, w); } }
    if (this.i === 1) {
      if (!this.tale && going && this.node === 1 && this.leg > 9) { this.tale = 1; this.wound(R, 'L', 'hurt'); } if (this.tale && this.stall <= 0) R.foldL = 0; if (this.tale && this.st === 'cover' && this.lockT > 2) R.bandL = 1;
      if (this.tale && going && (this.slipT -= dt) <= 0) { this.slipT = this.rail ? 5.4 : rand(4.6, 6.4); this.stall = 0.75; this.stallT = 99; this.why = 'slip'; SFX.thud(c.x, c.y, c.z); this.ev('slip', this); }
    }
    if (this.i !== 2) return;
    if (!this.tale && going && this.node === 1 && this.leg > 8) { this.tale = 1; this.out = 1; this.wound(R, 'R', 'shot'); R.foldL = 1; if (this.rail) board(this.rail, R); }
    if (this.tale === 1 && this.st === 'cover') { this.tale = 2; this.recruit(); } const H = this.extra[0]; if (this.tale === 2 && this.lockT > 3 && H.rest && !this.busy()) this.swap(); if (this.tale === 3 && this.lock && this.lockT > 1.6) this.lock = false;
    if (this.st === 'toplant') { const [bx, bz] = this.bombSpot(), left = Math.hypot(bx - c.x, bz - c.z); if (!this.beam && left < 24 && (mega.st === 'idle' || left < 19)) this.sweep(); else if (this.beam === 1) { if (mega.st === 'aim') this.sweep(); else if (mega.st === 'idle' || mega.time > mega.dur * 0.5) this.thrown(); } else if (this.drag === 1 && left < 8.5) { this.drag = 2; SFX.thud(c.x, c.y, c.z); this.halt(1.4, 'stumble'); } }
  }
  // Orang yang tidak memegang koper: Hendra yang baru datang, Bunda Rahma, dan Rusdi yang ditinggal
  others(dt) {
    const c = this.c, R = this.rail; if (R) { for (const e of this.extra) { const s = e.s, ts = e.s0 || c.rs - e.b, o = e.who === 'MED' ? this.mate('RUSDI') : c; ride(R, s, ts, e.l, dt, { c: e.s0 ? null : c, max: 6.2, sit: 1, yaw: yawTo(o.x - s.x, o.z - s.z) }); s.y = damp(s.y, groundY(s.x, s.z), 14, dt); e.rest = s.rest && Math.abs(s.rs - ts) < 2.6; if (!e.rest) continue; s.aim = damp(s.aim, e.who === 'MED' && this.st === 'cover' ? 0.7 + 0.2 * Math.sin(G.time * 6) : 0, 5, dt); s.look = damp(s.look, e.who === 'RUSDI' ? -0.25 : 0, 4, dt); } return; }
    for (const e of this.extra) { const s = e.s, co = Math.cos(c.yaw), si = Math.sin(c.yaw); [s.tx, s.tz] = e.at || [c.x + co * e.spot[0] + si * e.spot[1], c.z - si * e.spot[0] + co * e.spot[1]]; const d = Math.hypot(s.tx - s.x, s.tz - s.z), o = e.who === 'MED' ? this.mate('RUSDI') : c; s.y = damp(s.y, groundY(s.x, s.z), 14, dt); e.rest = d < (e.rest ? 1.2 : 0.5);
      if (!e.rest) { moveTo(s, dt, 6.2); continue; } s.run = damp(s.run, 0, 8, dt); s.crouch = damp(s.crouch, 1, 6, dt); s.yaw = angDamp(s.yaw, yawTo(o.x - s.x, o.z - s.z), 5, dt); s.aim = damp(s.aim, e.who === 'MED' && this.st === 'cover' ? 0.7 + 0.2 * Math.sin(G.time * 6) : 0, 5, dt); s.look = damp(s.look, e.who === 'RUSDI' ? -0.25 : 0, 4, dt); }
  }
// Keempat orang HAMMER tidak pernah gugur: yang terpental bangkit lagi di tempatnya jatuh
  rise(m) { Object.assign(m, { alive: true, hp: 100, st: 'sq', vx: 0, vy: 0, vz: 0, run: 0, downT: 0, sh: 0, se: 1, up: 0, flat: false }); }
  showCase(dt) { const c = this.c, b = this.t.bomb, g = groundY(c.x, c.z), e = 0.9, si = Math.sin(c.yaw), co = Math.cos(c.yaw); c.y = g; const pull = this.drag ? clamp(c.lift / 0.35) : 0, pitch = 0.3 * pull + Math.atan2(groundY(c.x - si * e, c.z - co * e) - groundY(c.x + si * e, c.z + co * e), 2 * e); b.visible = this.st !== 'done'; b.position.set(c.x, g + 0.36 + 0.42 * c.lift * (1 - 0.7 * (c.low || 0)) + Math.abs(Math.sin(c.phase)) * 0.045 * c.run * c.lift, c.z); b.rotation.set(pitch, c.yaw, Math.sin(c.phase) * 0.035 * c.run * c.lift, 'YXZ'); this.t.armed = this.st === 'retreat' ? (this.i === 2 ? 4 : 2) : this.st === 'jam' ? 3 : this.st === 'plant' ? 1 : 0; }
  update(dt) {
    if (!this.spawned) return; if (this.st === 'done') { for (const m of this.m) if (m.alive) { m.run = damp(m.run, 0, 8, dt); m.crouch = damp(m.crouch, 0, 5, dt); m.aim = damp(m.aim, 0, 5, dt); m.carry = damp(m.carry, 0, 6, dt); guard(m, dt); } else flyBody(m, dt); return; }
    const c = this.c, run = this.st === 'toplant', work = this.st === 'plant' || this.st === 'jam', top = this.drag ? 0.35 : 1; this.story(dt); this.others(dt); this.safe = Math.max(0, this.safe - dt); this.duckCd -= dt; this.duck = this.st === 'move' ? Math.max(0, this.duck - dt) : 0; c.low = damp(c.low || 0, (run && !this.drag) || this.duck > 0 ? 1 : 0, 6, dt);
    // Pergantian baris: setelah 4 detik, atau begitu semua shield di baris depan habis
    if ((run || work) && !this.drag) { if ((this.fill -= dt) <= 0) { this.fill = 1.1; this.wall(1); } this.rotT += dt; if (this.rotT > 4.1 || (this.rotT > 1.4 && !army.some((s) => s.sq === this && s.alive && (s.wk / 3 | 0) === this.rot % 3 && s.sh > 0.3))) { this.rot++; this.rotT = 0; this.ev('rotate', this); } }
    let hands = 0, n = 0;
    this.m.forEach((m, k) => {
      if (!m.alive) { flyBody(m, dt); m.downT = (m.downT || 0) + dt; if (m.off) { if (m.downT > 3.6) this.rise(m); } else if (m.downT > 6 && this.alive > 0 && this.st !== 'retreat') { this.rise(m); this.ev('replace', this, m); } return; }
      // Baru bangkit: berdiri dulu, baru kembali ke koper
      if (m.dead > 0) { m.dead = Math.max(0, m.dead - dt * 1.1); m.crouch = damp(m.crouch, 1, 5, dt); m.run = damp(m.run, 0, 8, dt); m.y = damp(m.y, groundY(m.x, m.z), 14, dt); if (m.dead > 0.02) { n++; return; } }
      // Dua orang yang terpental: selamat, tapi tidak bisa kembali ke koper. Hendra tinggal di samping bom untuk menahan pelatuknya
      if (m.off && this.st !== 'retreat') { m.up = (G.time + k * 2) % 6 < 2.4 ? 0.3 : 0; guard(m, dt); m.run = damp(m.run, 0, 8, dt); m.carry = damp(m.carry, 0, 8, dt); m.crouch = damp(m.crouch, 1, 5, dt); m.yaw = angDamp(m.yaw, yawTo(c.x - m.x, c.z - m.z), 3, dt); m.y = damp(m.y, groundY(m.x, m.z), 14, dt); return; }
      if (this.st === 'retreat' && this.i === 2 && k === 1) { m.crouch = damp(m.crouch, 1, 7, dt); m.run = damp(m.run, 0, 8, dt); m.aim = damp(m.aim, 1, 6, dt); m.yaw = angDamp(m.yaw, yawTo(c.x - m.x, c.z - m.z), 6, dt); m.up = 0; guard(m, dt); return; }
      if (k === this.out && this.st !== 'retreat') { n++; const co = Math.cos(c.yaw), si = Math.sin(c.yaw); m.tx = c.x + co * 1.7 + si * 2.1; m.tz = c.z - si * 1.7 + co * 2.1; m.carry = damp(m.carry, 0, 8, dt); m.up = 0; guard(m, dt); if (this.rail) ride(this.rail, m, c.rs - 2.4, 0.4, dt, { c, v: c.rv, max: 5.6, sit: 1, yaw: yawTo(this.t.x - m.x, this.t.z - m.z) }); else if (this.stall > 0 || moveTo(m, dt, 5.6)) { m.run = damp(m.run, 0, 8, dt); m.crouch = damp(m.crouch, 1, 7, dt); } m.look = damp(m.look, -0.3, 4, dt); m.y = damp(m.y, groundY(m.x, m.z), 14, dt); return; }
      n++; m.hitT = Math.max(0, (m.hitT || 0) - dt); if (m.hp < 100) m.hp = Math.min(100, m.hp + dt * 6);
      // Satu tangan di pegangan koper, tangan luar mengangkat shield bergantian, dan hanya saat jongkok
      const turn = (k === 0 || k === 3 ? 0 : 1) === this.rot % 2; if (this.duck > 0 || (run && turn && c.lift > 0.4) || (work && k > 1 && turn)) m.up = 0.3; const haul = this.drag && run; if (haul) { m.up = 0.3; m.flat = false; m.se = Math.max(m.se, 0.5 + 0.3 * Math.sin(G.time * 1.3 + k * 2)); } m.drag = damp(m.drag, haul && c.lift > 0.1 ? 1 : 0, 6, dt); m.limp = haul ? 1 : 0; guard(m, dt); m.tilt = damp(m.tilt, work ? 1 : 0, 4, dt);
      if (this.st === 'retreat') { if (this.rail ? ride(this.rail, m, m.gs, m.gl, dt, { max: 6.4, back: true, sit: 1 }) : moveTo(m, dt, 6.4)) m.crouch = damp(m.crouch, 1, 7, dt); m.aim = damp(m.aim, 0, 6, dt); m.carry = damp(m.carry, 0, 8, dt); }
      else {
        const [hx, hz] = haul ? this.at(HAUL[k]) : this.hold(k, c.lift > 0.3 ? 1 : 1.12), d = Math.hypot(hx - m.x, hz - m.z);
        if (d > 1.3) { m.tx = hx; m.tz = hz; m.carry = damp(m.carry, 0, 8, dt); if (this.rail) stride(m, hx, hz, dt, 6.4); else moveTo(m, dt, 6.4); } else {
          hands++; m.x = damp(m.x, hx, 13, dt); m.z = damp(m.z, hz, 13, dt); m.run = haul ? Math.min(0.62, c.run * 1.7) : c.run; m.phase = c.phase * (haul ? 1.5 : 1) + k * 1.45; m.crouch = damp(m.crouch, haul ? (this.stall > 0 ? 1 : 0.62) : c.lift < 0.5 || run || this.duck > 0 ? 1 : 0.12, 9, dt);
          m.aim = damp(m.aim, work && k < 2 && (k === 1 || this.st !== 'jam') ? 1 : 0, 8, dt); m.carry = damp(m.carry, work ? 0 : k % 2 ? -1 : 1, 8, dt); m.yaw = angDamp(m.yaw, work ? (k < 2 ? yawTo(c.x - m.x, c.z - m.z) : c.yaw + Math.PI + (k - 2.5) * 0.9) : c.yaw, 8, dt); m.lookT = work && k < 2 ? -0.5 : 0; m.look = damp(m.look, m.lookT, 4, dt);
        }
      }
      m.y = damp(m.y, groundY(m.x, m.z), 14, dt);
    });
    const go = (this.st === 'move' || run) && hands > 0 && this.stall <= 0 && (!this.rail || this.formed(dt)), x0 = c.x, z0 = c.z; c.lift = clamp(c.lift + (go ? dt * 1.8 : -dt * (n && !this.why ? 2.4 : 5)), 0, Math.max(top, c.lift - dt * 4));
    if (go && c.lift > (this.drag ? 0.3 : 0.85) && this.duck <= 0) { if (!this.path.length) { this.st = this.st === 'move' ? 'cover' : 'plant'; if (this.st === 'cover' && this.node === this.route.length - 1) { this.rot = 0; this.wall(); } this.ev(this.st === 'cover' ? 'arrive' : 'plant', this); } else if (this.rail) { if (this.st === 'move' && c.rs > this.duckAt) { this.duckAt = 1e9; this.shell(); this.takeCover(); } if (this.roll(dt, this.pace(run, hands))) this.path.length = 0; } else { [c.tx, c.tz] = this.path[0]; c.thru = this.path.length > 1; if (moveTo(c, dt, this.pace(run, hands), 1.05) || (this.path.length > 1 && Math.hypot(c.tx - c.x, c.tz - c.z) < 1.4)) this.path.shift(); } } else { c.run = damp(c.run, 0, 10, dt); c.rv = 0; } const mv = Math.hypot(c.x - x0, c.z - z0); this.leg += mv; if (this.drag && run && mv > 0 && (this.scr = (this.scr || 0) + mv) > 0.42) { this.scr = 0; const si = Math.sin(c.yaw), co = Math.cos(c.yaw), bx = c.x + si * 0.8, bz = c.z + co * 0.8, by = groundY(bx, bz); SFX.drag(bx, by, bz); sparks(bx, by + 0.05, bz, 3, 2.2, 7, 3, 1); smoke(bx, by + 0.05, bz, 1, 0.7, [0.09, 0.085, 0.08], 1.1, 0.4, 0, 0.45); }
    if ((this.st === 'cover' || work) && !this.rail) c.yaw = angDamp(c.yaw, yawTo(this.t.x - c.x, this.t.z - c.z), 2, dt); this.showCase(dt);
    if (n === 0 && this.st !== 'retreat') { if (this.lost === 0) this.ev('wiped', this); if ((this.lost += dt) > 3.6) { this.lost = 0; this.safe = 6; this.m.forEach((m) => this.rise(m)); this.ev('team', this); } return; }
    this.lost = 0;
    if (this.st === 'plant') { this.near = Math.hypot(player.x - c.x, player.z - c.z) < 42; if (this.near && hands) this.plant = Math.min(1, this.plant + dt / 15 * (0.5 + 0.125 * hands)); if (this.i === 2 && this.plant > 0.84) { this.st = 'jam'; this.jam = 0; SFX.trigger(); this.ev('jam', this); } else if (this.plant >= 1) { this.retreat(); this.ev('retreat', this); } }
    else if (this.st === 'jam') { const j = this.jam; this.jam += dt; if ((j % 3.1) > (this.jam % 3.1) && this.jam < 7) SFX.trigger(); if (this.jam > 4 && (!this.busy() || this.jam > 48)) { this.retreat(); this.ev('retreat', this); } }
    else if (this.st === 'retreat') { const a = Math.ceil(this.timer), wait = this.i === 2 && this.timer < 3.2 && this.over < 16 && this.busy(); if (wait) this.over += dt; else this.timer -= dt; if (this.i === 2 && a !== this.said) { this.said = a; this.ev('count', this, a); } if (Math.ceil(this.timer) !== a && this.timer > 0) SFX.beep(this.timer < 3); if (this.timer <= 0) { this.st = 'done'; this.t.bomb.visible = false; if (this.i === 2) Object.assign(this.m[1], { alive: false, hidden: true, st: 'gone' }); this.ev('boom', this); } }
  }
}
export function updateArmy(dt) { A.budget = Math.min(14, A.budget + dt * A.rate); for (const s of army) updateSoldier(s, dt); for (const q of squads) q.update(dt); }
