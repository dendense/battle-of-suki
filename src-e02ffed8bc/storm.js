// Penyerbuan ke dalam benteng setelah menara terakhir roboh menimpa gerbang. Dipakai permainan biasa dan mode Director.
// Baru di sini senapan dipakai: sepanjang malam ia tersandang di punggung karena tidak mempan pada menara.
import * as THREE from 'three';
import { WHO } from './names.js';
import { G, U, clamp, lerp, smooth, rand, pick, damp, angDamp, yawTo, burstGlow } from './env.js';
import { W, FAR, YARD, groundY, strike } from './world.js';
import { army, squads, A, moveTo, flyBody, killSoldier } from './army.js';
import { mkSoldier } from './soldiers.js';
import { relief } from './ships.js';
import { waves } from './waves.js';
import { tracer } from './combat.js';
import { explode, smoke, sparks, flash, FX } from './fx.js';
import { SFX, setLoop, setMusic } from './audio.js';
import { aim } from './cine.js';
import { showGun } from './player.js';
import { HUD } from './hud.js';

const Z = -296 - FAR, V = new THREE.Vector3(), M = new THREE.Vector3();
export const storm = { on: false, foes: [], guys: [], lead: [], line: -24, draw: false, hot: false, t: 0, air: [] };
const LANE = () => rand(-3.8, 3.6); // lebar lubang di gerbang

/* ---------- Tentara di dalam benteng ---------- */
const put = (s, x, z, yaw = 0) => Object.assign(s, { x, z, y: groundY(x, z), yaw, hidden: false, alive: true, dead: 0, vx: 0, vy: 0, vz: 0, r: null, v: 0, side: 0, up: 0, sh: 0, sq: null, st: 'storm', wave: 0, aim: 0, carry: 0, tilt: 0, lookT: 0 });
const face = (s, x, z, k, dt) => { s.yaw = angDamp(s.yaw, yawTo(x - s.x, z - s.z), k, dt); };
// Tempat berlindung di dekat barikade pada garis `line`, atau tempat terbuka di antaranya
function slot(line) {
  const L = YARD.wall.filter(([, z]) => Math.abs(z - line) < 7); if (L.length && Math.random() < 0.62) { const [x, z] = pick(L); return [x + rand(-1.7, 1.7), Z + z + rand(1, 1.5)]; } return [rand(-24, 24), Z + line + rand(-3, 6)];
}
const run = (s, path, spd = rand(5.4, 6.6)) => { s.ph = 'run'; s.path = path; s.spd = spd; s.side = 0; };
const enter = (s, line) => { const x = LANE(), p = []; if (s.z > Z + 14) p.push([x * 1.5 - 2, Z + 12]); if (s.z > Z) p.push([x, Z - 1]); if (s.z > Z - 18) p.push([x * 1.1, Z - 20]); p.push(slot(line)); return p; };
function choose(s) { // salah satu dari beberapa musuh terdekat
  const L = s.type === 4 ? storm.live : storm.foes, best = []; for (const o of L) { if (!o.alive || o.hidden || (s.type === 4 && o.z > Z + 6)) continue; const d = Math.hypot(o.x - s.x, o.z - s.z); if (d > 70) continue; let k = best.length; while (k && best[k - 1][0] > d) k--; if (k < 5) { best.splice(k, 0, [d, o]); best.length = Math.min(5, best.length); } } return best.length ? pick(best)[1] : null;
}
function fire(s, t) {
  const foe = s.type === 4, si = Math.sin(s.yaw), co = Math.cos(s.yaw), x = s.x - si * 1.05 + co * 0.08, z = s.z - co * 1.05 - si * 0.08, y = s.y + 1.4 - 0.46 * s.crouch, hit = !t.lead && Math.random() < (foe ? 0.035 : 0.06), w = hit ? 0.15 : 0.75, ty = t.y + 1.15 - 0.45 * t.crouch;
  tracer(x, y, z, t.x + rand(-w, w), ty + rand(-w, w), t.z + rand(-w, w), foe ? [9, 1.1, 0.4] : [1.1, 4.4, 8], 0.03, 210, Math.random() < 0.6); FX.add.add(x, y, z, 0, 0, 0, 0.05, foe ? 9 : 2, foe ? 2 : 5, foe ? 0.8 : 8, 1, 0.42, 0.2, 0, 0, 3); if (Math.random() < 0.3) burstGlow(V.set(x, y, z), foe ? 0xff3a14 : 0x4ab4ff, 0.22, 2, 0.1); SFX.rifle(x, y, z, foe);
  if (hit) { sparks(t.x, ty, t.z, 6, 3, 6, 2.4, 0.8); killSoldier(t, x, z, 3.4); }
}
function step(s, dt) {
  if (!s.alive) return flyBody(s, dt); s.y = damp(s.y, groundY(s.x, s.z), 14, dt); s.wait = (s.wait || 0) - dt; s.aim = 0; s.look = damp(s.look, s.lookT || 0, 3, dt);
  if (s.ph === 'run') {
    const p = s.path[0]; s.gun = 0.76; if (!p) { s.ph = 'fight'; return; } s.tx = p[0]; s.tz = p[1]; s.thru = s.path.length > 1; if (moveTo(s, dt, s.spd, 0.35, s.type === 4 ? 0.3 : 0) || (s.thru && Math.hypot(p[0] - s.x, p[1] - s.z) < 2.2)) { s.path.shift(); if (!s.path.length) { if (s.gone) { s.hidden = true; s.ph = 'in'; } else { s.ph = 'fight'; s.wait = rand(1.6, 4.4); s.low = Math.random() < 0.7 ? 1 : 0; s.cd = rand(0.1, 0.5); } } } return;
  }
  s.run = damp(s.run, 0, 9, dt);
  if (s.ph === 'form') { s.crouch = damp(s.crouch, 0, 5, dt); if (storm.draw && s.wait < 0) s.gun = 0.76; return; }
  if (s.ph !== 'fight') return; s.crouch = damp(s.crouch, s.low, 7, dt); if ((s.re = (s.re || 0) - dt) < 0 || !s.tgt || !s.tgt.alive || s.tgt.hidden) { s.re = rand(1.2, 3); s.tgt = storm.hot ? choose(s) : null; } const t = s.tgt; s.gun = t ? 1 : 0.76;
  if (t) { face(s, t.x, t.z, 8, dt); if ((s.cd -= dt) < 0) { if ((s.burst = (s.burst || 0) - 1) > 0) { s.cd = 0.1; if (s.r && s.r.gun > 0.93) fire(s, t); } else { s.burst = 2 + (Math.random() * 4 | 0); s.cd = rand(0.35, 1.5); } } }
  if (s.type === 4) { if (s.wait < 0) { s.wait = rand(0.8, 2.2); s.low = s.low ? 0 : 1; } if (storm.line < s.post - 5 && !s.gone && Math.random() < dt * 1.4) { s.gone = true; run(s, [[rand(-3, 3), Z - 72], [rand(-1.6, 1.6), Z - 79]], 5.6); } }
  else if (s.wait < 0 && !s.stay) { s.wait = rand(2, 4.5); if (s.z > Z + storm.line + 5) run(s, enter(s, storm.line)); }
}

/* ---------- Menyiapkan penyerbuan ---------- */
function muster(cast) {
  storm.on = true; storm.t = 0; storm.draw = storm.hot = false; storm.line = -30; storm.foes = []; storm.air = []; A.storm = step; A.front = Z + 60; waves.on = false; W.setBreach(true); const L = army.filter((s) => s.alive && !s.hidden && s.st !== 'fly' && s.type === 0); while (L.length < 130) { const s = mkSoldier({}); army.push(s); L.push(s); waves.deployed++; } const pack = L.slice(0, 168);
  for (const s of army) if (s.alive && !pack.includes(s)) { s.hidden = true; s.st = 'idle'; } for (const s of army) if (s.rock) { s.rock.use--; s.rock = null; } for (const q of squads) for (const m of [...q.m, ...q.extra.map((e) => e.s)]) m.hidden = true;
  storm.lead = cast.length ? ['CAPT', 'SGT', 'CPL'].map((w) => cast.find((s) => s.who === w)) : pack.splice(0, 2); storm.guys = pack; storm.live = [...pack, ...storm.lead]; storm.lead.forEach((s) => { s.lead = true; s.gun = 0; }); for (const s of cast) if (s.who === 'MED') s.hidden = true;
  let n = 0; for (const [x, z] of YARD.wall) for (let k = 0; k < 3; k++) { const s = mkSoldier({ type: 4, gun: 1, low: k % 2 }); put(s, x + (k - 1) * 1.25, Z + z - 1.1 - rand(0.3), Math.PI); s.ph = 'fight'; s.post = z; s.cd = rand(0.2, 1); s.wait = rand(1, 3); storm.foes.push(s); n++; }
  for (let k = 0; k < 12; k++) { const s = mkSoldier({ type: 4, gun: 1, low: k % 2 }); put(s, (k - 5.5) * 3.4, Z - 71 - rand(1.5), Math.PI); s.ph = 'fight'; s.post = -71; s.cd = rand(0.2, 1); s.wait = rand(1, 3); storm.foes.push(s); }
}
// Barisan di depan gerbang, menunggu
function form() { storm.lead.forEach((s, k) => { put(s, -17 + [0, 2.1, -2.3][k], Z + 47 + [0, 1, 1.4][k], [0.05, -0.1, 0.12][k]); s.ph = 'form'; s.wait = [0.2, 0.7, 1][k]; }); storm.guys.forEach((s, k) => { const c = k % 16, r = (k / 16) | 0; put(s, -40 + c * 3 + rand(-0.6, 0.6) + (r % 2) * 1.3, Z + 50.6 + r * 2.5 + rand(-0.5, 0.5), rand(-0.12, 0.12)); s.ph = 'form'; s.gun = 0; s.wait = rand(0.3, 1.6); s.look = 0.05; }); }
// Arus prajurit di sepanjang jalan masuk, orang terdepan di garis `head` relatif ke tembok
function stream(head, line, gap = 0.62) { let k = 0; for (const s of storm.guys) { if (!s.alive) continue; const z = Z + head + k * gap, d = Math.max(0, z - Z - 6), x = LANE() * (z > Z - 18 ? 1 + d * 0.06 : 3.4) - Math.min(16, d * 0.32); put(s, x, z, 0); s.gun = 0.76; s.stay = false; s.gone = false; run(s, enter(s, line)); s.v = s.spd; s.run = 1; k++; } }
function hold(a, b, n) { let k = 0; for (const s of storm.guys) { if (!s.alive || k++ >= n) continue; const [x, z] = slot(rand(a, b)); put(s, x, z, 0); s.gun = 1; s.ph = 'fight'; s.low = Math.random() < 0.6 ? 1 : 0; s.crouch = s.low; s.wait = rand(0.6, 3); s.cd = rand(0, 0.8); } }

/* ---------- Pesawat Garuda di atas tembok ---------- */
function fly(k, a, b, dur, delay = 0) { const s = relief[k]; if (!s) return; Object.assign(s, { st: 'storm', t: 0 }); s.g.visible = true; s.setRamp(0); s.jet.value = 1.4; storm.air.push({ s, a, b, dur, t: -delay }); }
function updateAir(dt) {
  for (const f of storm.air) { f.t += dt; const g = f.s.g, k = clamp(f.t / f.dur); f.s.g.visible = f.t > 0 && k < 1; if (f.land) continue; g.position.set(lerp(f.a[0], f.b[0], k), lerp(f.a[1], f.b[1], k) + Math.sin(f.t * 1.3 + f.s.i) * 0.6, lerp(f.a[2], f.b[2], k)); g.rotation.set(-0.12, 0, (f.b[0] - f.a[0]) * -0.004 + Math.sin(f.t * 0.9 + f.s.i) * 0.05, 'YXZ'); f.s.jet.value = 1.4 + 0.2 * Math.sin(f.t * 19); }
}
// Satu pesawat turun di halaman dan menurunkan pasukannya
function land(x, z) { fly(6, [x, 0, z], [x, 0, z], 60); const f = storm.air[storm.air.length - 1]; f.land = true; f.x = x; f.z = z; f.y = groundY(x, z) + 0.85; f.n = 0; }
function updateLand(dt) {
  const f = storm.air.find((q) => q.land); if (!f) return; const k = smooth(0, 2.6, f.t), g = f.s.g; g.position.set(f.x, f.y + 30 * (1 - k) ** 1.6, f.z + 26 * (1 - k)); g.rotation.set(0.1 * (1 - k), 0, 0); f.s.jet.value = lerp(1.6, 0.4, smooth(2.6, 3.4, f.t)); f.s.setRamp(smooth(2.3, 3.1, f.t)); if (k < 1 && Math.random() < dt * 30) smoke(f.x + rand(-6, 6), f.y - 0.7, f.z + rand(-6, 6), 1, 5, [0.1, 0.095, 0.09], 2, 1, 0, 0.4);
  if (f.t > 3 && f.n < 16 && f.t > 3 + f.n * 0.16) { const s = storm.guys.filter((o) => o.alive && o.z > Z + 4).pop(); f.n++; if (s) { put(s, f.x + ((f.n % 3) - 1) * 1.1, f.z - 7.6, 0); s.gun = 0.76; run(s, [[s.x + rand(-2, 2), f.z - 13], slot(-60)]); s.run = 1; } }
}
export function updateStorm(dt) {
  if (!storm.on) return; storm.t += dt; for (const s of storm.foes) step(s, dt); for (const s of storm.lead) if (s.st === 'storm' && !army.includes(s)) step(s, dt); updateAir(dt); updateLand(dt);
  const Y = W.yard, f = 0.86 + 0.14 * Math.sin(storm.t * 23) * Math.sin(storm.t * 7.1); Y.light[0].intensity = 300 * f; Y.light[1].intensity = 240;
  if (storm.hot && Math.random() < dt * 0.9) { const x = rand(-26, 26), z = Z - rand(24, 66), y = groundY(x, z); explode(x, y, z, 1.3, { red: false }); SFX.impact(x, y, z, 1.2); } if (Math.random() < dt * 7) { const s = Math.random() < 0.5 ? -1 : 1; smoke(s * rand(5, 9), groundY(0, Z) + rand(1, 4), Z - rand(0, 14), 1, 4.4, [0.06, 0.058, 0.055], 4.5, 2, 0.35, 0.5); }
}
export function endStorm() { if (!storm.on) return; storm.on = false; storm.hot = storm.draw = false; storm.foes = []; storm.guys = []; storm.lead = []; storm.live = []; storm.air = []; A.storm = null; for (const s of relief) if (s.st === 'storm') { s.st = 'off'; s.g.visible = false; s.jet.value = 0; s.setRamp(0); } for (const s of army) { s.gun = 0; if (s.st === 'storm' || s.st === 'idle') s.st = s.alive ? 'watch' : 'dead'; if (s.alive) s.hidden = false; } if (W.yard) for (const l of W.yard.light) l.intensity = 0; }

/* ---------- Gambar ---------- */
const wob = (t, a, s = 0) => (Math.sin(t * 1.9 + s) + Math.sin(t * 3.3 + s * 2) * 0.55 + Math.sin(t * 8.1 + s) * 0.16) * a;
export function stormShots(cast = []) {
  const FA = U.uFogA.value, C = U.uFogCol.value, sky = (k) => { U.uFogA.value = lerp(FA, 0.0088, smooth(0, 0.35, k)); C.setRGB(lerp(0.02, 0.062, k), lerp(0.034, 0.052, k), lerp(0.046, 0.056, k)); W.rain.value = lerp(1, 0.55, k); }, y0 = () => groundY(0, Z - 40);
  const say = (w, t, d, k) => () => HUD.say(w, t, d, k);
  return [
    // Senapan dilepas dari punggung
    { dur: 10.5, start() { HUD.bars(true); HUD.show(false); showGun(false); muster(cast); form(); setMusic(0.15); strike(0.8); }, at: [[0.5, say(WHO.FUAD, 'The last tower took the gate down with it. The wall is open, Captain.', 3.4)], [4.3, say(WHO.CAPT, 'All night I told you to leave those rifles on your backs.', 2.8)], [7.4, say(WHO.CAPT, 'Take them off.', 1.8)], [7.9, () => { storm.draw = true; SFX.rifles(); }]],
      update(t, dt) { sky(0.12 * t / 10.5); const k = smooth(0, 10.5, t), x = lerp(-13.4, -14.6, k), z = Z + lerp(42.2, 43.7, k); aim(x, groundY(x, z) + lerp(1.35, 1.5, k), z, lerp(-20, -18, k), groundY(-17, Z + 47) + 1.42, Z + 49, lerp(48, 40, k), dt, wob(t, 0.003)); } },
    // Semua pesawat melewati tembok, pasukan berlari ke gerbang yang jebol
    { dur: 9.5, start() { storm.hot = false; [[-34, 40, 0], [14, 52, 0.7], [-8, 46, 1.9], [42, 44, 2.5], [-52, 56, 3.2], [26, 60, 4.1]].forEach(([x, h, d], k) => fly(k, [x * 0.7, y0() + h * 0.62, Z + 190], [x, y0() + h * 0.8, Z - 90], 6.2, d)); setLoop('engine', 0.5, 0.6); setMusic(0.9); for (const s of storm.live) { s.gun = 0.76; run(s, enter(s, -30), rand(4.8, 6.4)); s.wait = 0; } },
      at: [[0.2, say(WHO.KING, 'Soldiers of Ngawi. Go in.', 2.2)], [2.6, say(WHO.CAPT, 'FOR HENDRA! FOR NGAWI!', 2.2, 'loud')], [2.8, () => SFX.horn(0.5)], [5, () => strike(1.1)]],
      update(t, dt) { sky(0.12 + 0.13 * t / 9.5); const k = smooth(0, 9.5, t), x = lerp(-34, -25, k), z = Z + lerp(80, 60, k); aim(x, groundY(x, z) + lerp(5.6, 10, k), z, lerp(-14, -2, k), y0() + lerp(12, 8, k), Z, lerp(60, 52, k), dt, wob(t, 0.004)); }, end() { setLoop('engine', 0.12, 1); } },
    // Di antara puing gerbang
    { dur: 5.6, start() { stream(-8, -30, 0.7); storm.lead.forEach((s, k) => { put(s, -2.4 + k * 2.2, Z + 9 + k * 2.4, 0); s.gun = 0.76; run(s, [[-1.6 + k * 1.6, Z - 20], [-8 + k * 3.4, Z - 27]], 6); s.v = 6; s.run = 1; }); storm.hot = true; explode(3, y0(), Z - 24, 2.4, { red: false }); SFX.boom(3, 1, Z - 24, 1.6); },
      update(t, dt) { sky(0.25 + 0.07 * t / 5.6); G.shake = Math.max(G.shake, 0.14); const k = smooth(0, 5.6, t), x = lerp(-3.5, -3.1, k), z = Z - 16.4 + 0.8 * k; aim(x, groundY(x, z) + 0.62 + 0.2 * k, z, lerp(3.4, 2.4, k), groundY(0, Z) + 2.1, Z + 6, 60, dt, 0.04 + wob(t, 0.01)); } },
    // Dari balik barikade garnisun, menghadap gerbang
    { dur: 7, start() { stream(-23, -34, 0.55); storm.line = -34; }, at: [[1, say(WHO.CPL, 'LEFT SIDE! LEFT SIDE!', 1.6, 'loud')], [2.4, () => { explode(-3, y0(), Z - 33, 1.8, { red: false }); SFX.impact(-3, 1, Z - 33, 1.4); G.shake = 0.8; }]],
      update(t, dt) { sky(0.32 + 0.1 * t / 7); G.shake = Math.max(G.shake, 0.16); const k = smooth(0, 7, t), x = lerp(7.4, 5.8, k), z = Z - lerp(52.6, 51.4, k); aim(x, y0() + lerp(1.75, 1.55, k), z, lerp(-1, -3, k), y0() + 2.6, Z - 16, 50, dt, wob(t, 0.008)); } },
    // Bersama Captain, Sergeant, dan Corporal
    { dur: 7.6, start() { hold(-42, -28, 46); storm.line = -46; storm.lead.forEach((s, k) => { put(s, -11 + [0, 2.4, -1.8][k], Z - [31, 29.4, 28.8][k], 0); s.gun = 0.76; run(s, [[-9.6 + [0, 1.5, -1.4][k], Z - 41.8]], 4.6); s.v = 4.4; s.run = 0.9; }); }, at: [[1.2, say(WHO.CPL, 'Say when, Sergeant!', 1.4, 'loud')], [2.9, say(WHO.CAPT, 'They are breaking! PUSH!', 1.8, 'loud')], [5.2, () => { storm.line = -56; }]],
      update(t, dt) { sky(0.42 + 0.12 * t / 7.6); G.shake = Math.max(G.shake, 0.14); const s = storm.lead[0], e = this.e ||= { x: s.x, z: s.z }; e.x = damp(e.x, s.x, 5, dt); e.z = damp(e.z, s.z, 5, dt); const k = smooth(0, 7.6, t), x = e.x + lerp(4.6, 3.7, k), z = e.z - lerp(2.6, 1.4, k); aim(x, y0() + lerp(1.1, 1.3, k), z, e.x - 0.6, y0() + 1.15, e.z + 0.1 - 0.4 * k, 48, dt, wob(t, 0.009)); }, end() { this.e = null; } },
    // Pesawat turun di halaman, pintu gedung utama diledakkan
    { dur: 8.2, start() { hold(-58, -40, 60); storm.line = -64; land(23, Z - 38); storm.lead.forEach((s, k) => { put(s, -4 + k * 2, Z - 47, 0); s.gun = 1; s.ph = 'fight'; s.low = 1; }); }, at: [[4.4, say(WHO.FUAD, 'The keep, Captain. That is the last door.', 2.6)], [6.1, () => { const y = y0(), Y = W.yard; Y.door.visible = false; for (let k = 0; k < 4; k++) explode(rand(-3, 3), y + rand(2, 7), Z - 78, 3, { red: false }); flash(0, y + 5, Z - 74, 0xffc890, 4200, 90, 0.5); SFX.boom(0, y, Z - 78, 2.6); G.shake = 1.3; smoke(0, y + 3, Z - 76, 16, 6, [0.09, 0.085, 0.08], 5, 3, 0.6, 0.7); for (const f of storm.foes) if (f.alive && f.z < Z - 60) killSoldier(f, 0, Z - 80, 8); storm.line = -70; for (const s of storm.guys) if (s.alive && s.z < Z - 34 && Math.random() < 0.6) { s.gone = true; run(s, [[rand(-3, 3), Z - 70], [rand(-1.6, 1.6), Z - 81]]); } }]],
      update(t, dt) { sky(0.54 + 0.16 * t / 8.2); const k = smooth(0, 8.2, t), x = lerp(-33, -26, k), z = Z - lerp(28, 31, k); aim(x, y0() + lerp(8.5, 11.5, k), z, lerp(10, 0, smooth(2, 6.4, t)), y0() + lerp(4, 6, k), Z - lerp(46, 78, smooth(2, 6.4, t)), lerp(62, 52, k), dt, wob(t, 0.004)); } },
    // Bendera musuh turun
    { dur: 7.4, start() { const Y = W.yard; this.b = Y.flag.position.clone(); storm.hot = false; for (const f of storm.foes) if (f.alive) f.hidden = true; for (const q of Y.hang) q.visible = false; }, at: [[0.6, say(WHO.FUAD, 'All ships, this is Fuad. The fortress is ours.', 3)], [6.6, () => HUD.fade(1, '#000', 0.8)]],
      update(t, dt) { sky(0.7 + 0.3 * t / 7.4); const F = W.yard.flag, b = this.b, d = Math.max(0, t - 1.5), k = smooth(0, 7.4, t); F.position.set(b.x + 0.5 * d * d * 0.35, b.y - Math.min(30, 0.5 * d * d * 1.9), b.z + d * 0.5); F.rotation.set(-0.25 * Math.min(4, d), -0.3 + d * 0.25, -0.16 * Math.min(6, d)); if (d < 4 && Math.random() < dt * 34) { const x = F.position.x + rand(0, 12), y = F.position.y + rand(-4, 4); FX.add.add(x, y, F.position.z, rand(-0.6, 0.6), rand(0.6, 2.4), 0.2, rand(0.6, 1.4), 6, 1.8, 0.35, 1, 0.8, 0.2, 0, 0.5, 1); smoke(x, y + 0.6, F.position.z, 1, 1.8, [0.05, 0.048, 0.045], 2.2, 2, 0.3, 0.4); } aim(lerp(-17, -14, k), y0() + 23, Z - 38, lerp(5, 3, k), y0() + lerp(43, 37, smooth(1.6, 6, t)), Z - 84, lerp(36, 40, k), dt, wob(t, 0.003)); }, end() { HUD.fade(0, '#000', 1.2); endStorm(); } },
  ];
}
