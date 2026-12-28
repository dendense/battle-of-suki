// Mesin adegan dan semua cinematic: pendaratan, pertemuan regu bom, runtuhnya turret, penutup.
import { WHO, sergeant } from './names.js';
import * as THREE from 'three';
import { G, U, clamp, lerp, smooth, rand, damp, yawTo, clearGlows } from './env.js';
import { W, FAR, groundY, strike, colliders, losClear, pushOut } from './world.js';
import { ships, mother, SLOTS, MYSLOT, MY, shipGain, plasma, dockPos } from './ships.js';
import { launch, recoil, descend, rampFall, LAND_ME } from './flight.js';
import { turrets, HEIGHT } from './turret.js';
import { army, squads, A, placeInShips, disembark, startCharge, killSoldier, aliveCount, goCover } from './army.js';
import { explode, smoke, sparks, FX, flash } from './fx.js';
import { startMega, tracer } from './combat.js';
import { applyShake, showGun } from './player.js';
import { SFX, setLoop, setMusic, muffle } from './audio.js';
import { battle } from './score.js';
import { PX } from './post.js';
import { HUD } from './hud.js';
import { waves, sendShip } from './waves.js';

const V = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Vector3(), look = new THREE.Vector3(); const M4 = new THREE.Matrix4();
export const cabin = { light: null };
export class Seq {
  constructor(shots, done) { this.s = shots; this.i = -1; this.done = done; this.next(); }
  next() { const c = this.s[this.i]; c && c.end && c.end(); this.i++; this.t = 0; this.k = 0; const n = this.s[this.i]; if (!n) { this.over = true; this.done(); return; } n.start && n.start(); n.update(0, 1e-4); } // kamera langsung pindah, tanpa satu gambar dari sudut lama
  update(dt) { if (this.over) return; const c = this.s[this.i]; this.t += dt; while (c.at && this.k < c.at.length && c.at[this.k][0] <= this.t) c.at[this.k++][1](); c.update(this.t, dt); if (this.t >= c.dur && !(HUD.voiced && !HUD.film && HUD.busy() && this.t < c.dur + 7)) this.next(); } // saat bermain, gambar menunggu dialognya selesai. Film mengaturnya sendiri di wire()
  skip() { if (this.over) return; this.over = true; HUD.clearSay(); this.done(true); }
}
export function aim(px, py, pz, tx, ty, tz, fov, dt, roll = 0) { const c = G.camera; c.position.set(px, py, pz); c.up.set(Math.sin(roll), Math.cos(roll), 0); c.lookAt(tx, ty, tz); c.up.set(0, 1, 0); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } applyShake(c, dt); }
const wob = (t, a, s = 0) => (Math.sin(t * 1.7 + s) + Math.sin(t * 2.9 + s * 2) * 0.6 + Math.sin(t * 7.3 + s) * 0.18) * a;

const FOGA = U.uFogA.value; // kepadatan kabut pantai
function weather(mode) {
  const a = { space: [0, 0.00045, 1, 0, 1], cloud: [FOGA, 0.016, 0, 0, 9], beach: [FOGA, 0, 0, 1, 0], cabin: [FOGA, 0, 0, 1, 7.5] }[mode];
  U.uFogA.value = a[0]; U.uFogC.value = a[1]; U.uAlt.value = a[2]; W.rain.value = a[3]; W.rainMin.value = a[4]; W.cloudDeck.visible = mode === 'space'; const g = mode !== 'space'; for (const m of [W.terrain, W.sea, W.fortress, W.mist]) m.visible = g; mother.visible = mode === 'space';
}
export { weather };
// Cari titik kamera di sekitar menara yang pandangannya ke kaki menara tidak tertutup batu. a0 = arah yang diinginkan, r0 = jarak
function vista(t, a0, r0, side = 0) {
  let best = null, bs = -1;
  for (let k = 0; k < 28; k++) for (const dr of [0, 8, -8, 16, 24, -16]) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.085, r = r0 + dr, s = Math.sin(a), c = Math.cos(a), x = t.x + s * r, z = t.z + c * r, y = groundY(x, z) + 1.2; if (Math.abs(x) > 158 || colliders.some((q) => q.on && q !== t.col && Math.hypot(q.x - x, q.z - z) < q.r + 3.2)) continue;
    let n = 0; for (const w of [-20, -11, 0, 11, 20]) for (const h of [3, 9]) { const o = Math.abs(w) > 9 ? 0 : 11, ex = t.x + s * o + c * w, ez = t.z + c * o - s * w; if (losClear(x, y, z, ex, t.baseY + h, ez)) n += Math.abs(w) < 1 ? 3 : 1; }
    n -= k * 0.12 + Math.abs(dr) * 0.02; if (n > bs) { bs = n; best = { x, z, ux: -s, uz: -c }; }
  }
  return best || { x: t.x + Math.sin(a0) * r0, z: t.z + Math.cos(a0) * r0, ux: -Math.sin(a0), uz: -Math.cos(a0) };
}
const eyeL = () => SLOTS[MYSLOT];
// Kamera di kabin, menempel pada pesawat
function cabinCam(t, dt, yaw, pitch, amp, fov = 70, dz = 0, dx = 0.3) { const s = ships[MY], [ex, ez] = eyeL(); s.toWorld(ex + dx + wob(t, 0.02 * amp), 1.7 + wob(t, 0.017 * amp, 3), ez + dz, V); s.toWorld(ex + dx - Math.sin(yaw) * 10, 1.7 + Math.tan(pitch) * 10, ez + dz - Math.cos(yaw) * 10, T); aim(V.x, V.y, V.z, T.x + wob(t, 0.12 * amp, 1), T.y + wob(t, 0.1 * amp, 5), T.z, fov, dt, wob(t, 0.008 * amp, 2) + s.g.rotation.z); cabin.light.position.copy(s.toWorld(0, 2.35, -2.4, T)); }

export function finishIntro() { // keadaan akhir yang sama, baik ditonton maupun dilewati
  weather('beach'); W.power.value = 1; plasma.value = 0; shipGain.value = 1; cabin.light.intensity = 0; PX.uBlur.value = 0; PX.uDesat.value = 0; G.slow = 1; HUD.fade(0, '#000', 0.6); clearGlows();
  ships.forEach((s) => { s.rest(); s.setRamp(1); s.jet.value = 0; for (const c of s.col) c.on = true; }); turrets.forEach((t) => { t.setUp(1); t.fire = true; });
  for (const s of army) { s.hidden = false; s.halt = false; s.lookT = 0; if (!s.alive) continue; if (s.st === 'ship' || (s.st === 'march' && !s.out)) { const sh = ships[s.ship]; s.x = sh.home.x + rand(-9, 9); s.z = sh.home.z - rand(12, 34); s.y = groundY(s.x, s.z); s.out = true; } }
  waves.on = true; let left = aliveCount() - 192; for (let k = 0; k < army.length && left > 0; k++) { const s = army[(k * 7) % army.length]; if (!s.alive || Math.hypot(s.x + 12, s.z - 174) < 7) continue; s.alive = false; s.st = 'dead'; s.dead = 1; s.y = groundY(s.x, s.z); A.killed++; left--; }
  startCharge(); setLoop('engine', 0); setLoop('rain', 0.2); setLoop('rainlow', 0.14); setLoop('wind', 0.35); setLoop('sea', 0.3); setLoop('hum', 0.05); setMusic(0.5);
}

// Turret menyapu prajurit yang terlihat kamera, supaya pembantaiannya benar-benar tampak di layar.
let mowT = 0; function mow(dt, rate, near = 5, far = 48) {
  if ((mowT -= dt) > 0) return; mowT = rand(0.5, 1.5) / rate; const c = G.camera, L = []; c.getWorldDirection(T); for (const s of army) { if (!s.alive || s.hidden || s.st === 'ship' || s.st === 'sgt') continue; const dx = s.x - c.position.x, dz = s.z - c.position.z, d = Math.hypot(dx, dz); if (d > near && d < far && (dx * T.x + dz * T.z) / d / Math.hypot(T.x, T.z) > 0.78) L.push(s); }
  if (!L.length) return; const s = L[Math.random() * L.length | 0], t = turrets[Math.random() * 3 | 0]; t.muzzle(t.bat[Math.random() * t.bat.length | 0], V); for (let k = 0; k < 3; k++) tracer(V.x, V.y, V.z, s.x + rand(-1.2, 1.2), s.y + rand(0, 1), s.z + rand(-1.2, 1.2), [7, 0.6, 0.35], 0.07, 520, false); const x = s.x, z = s.z, y = s.y; explode(x + rand(-0.6, 0.6), y, z + rand(-0.6, 0.6), rand(0.9, 1.5)); SFX.impact(x, y, z, 0.8); for (const m of L) if (Math.hypot(m.x - x, m.z - z) < 2.6 && !(m.sh > 0.5 && m.crouch > 0.55 && Math.random() < 0.6 && (m.hit = 1))) killSoldier(m, t.x, t.z, rand(5, 9)); t.flick = 1;
}
// Hamparan korban di sepanjang jalur kamera
function strew(n, x0, x1, z0, z1) { let k = 0; for (let i = 0; i < army.length && k < n; i++) { const s = army[(i * 11 + 3) % army.length]; if (s.st === 'sgt' || s.st === 'fly' || s.strewn || Math.hypot(s.x - introCam.x, s.z - introCam.z) < 12) continue; if (s.alive) A.killed++; if (s.rock) { s.rock.use--; s.rock = null; } const x = rand(x0, x1), z = rand(z0, z1), y = groundY(x, z); Object.assign(s, { alive: false, st: 'dead', dead: 1, hidden: false, strewn: true, x, z, y, yaw: rand(6.28), run: 0, crouch: 0, aim: 0 }); k++; } }

// Jalur kamera halus lewat titik-titik [detik, nilai...], tanpa berhenti di tiap titik
function along(K, t) {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h), m = (k, j) => { const p = K[k - 1], n = K[k + 1]; return p && n ? (n[j] - p[j]) / (n[0] - p[0]) : 0; };
  return a.slice(1).map((v, j) => { j++; const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * m(i, j) + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * m(i + 1, j); });
}
// Pelepasan Garuda: mendekat ke dudukan sebelum lontaran pertama, lalu jatuh bersama mereka. Kamera x, y, z; titik pandang x, y, z; lensa
const DROPCAM = [[0, 62, 14, -66, 0, 0, 4, 46], [2.9, 36, -5, -76, 5, -2, -40, 52], [5.2, 37, -17, -84, 5, -16, -30, 58], [8, 42, -38, -92, 4, -48, -40, 58], [11, 44, -52, -100, 2, -84, -52, 58], [14, 45, -64, -107, 1, -116, -62, 58]];

export function introShots() {
  const me = ships[MY], hx = me.home.x, hz = me.home.z; let sgt;
  const cabinSoldiers = () => { placeInShips(); for (const s of army) if (s.ship !== MY) s.hidden = true; };
  return [
    { dur: 13.6, start() { weather('space'); G.mode = 'cine'; W.power.value = 0; showGun(false); ships.forEach((s) => { s.setRamp(0); s.g.visible = s.i === MY; for (const c of s.col) c.on = false; }); mother.visible = false; me.g.position.set(0, 2700, 0); turrets.forEach((t) => t.reset()); plasma.value = 1; cabin.light.intensity = 13; cabin.light.color.set(0xff2a14); HUD.fade(1, '#000', 0); setTimeout(() => HUD.fade(0, '#000', 2.2), 60); setLoop('engine', 1.3, 0.8); setLoop('rain', 0); setLoop('rainlow', 0); setLoop('sea', 0); setLoop('wind', 0.9); setMusic(0.12); cabinSoldiers(); },
      at: [[0.5, () => HUD.card('THE YEAR 6969', 'East, West, South, and North Ngawi have broken apart')], [6.6, () => HUD.card('LOW ORBIT, 03:12', 'Carrier AMBATROUS, Garuda Fleet of the Ngawi Empire')], [1.6, () => HUD.say(WHO.KING, 'Soldiers of Ngawi. Emperor Reza Auditore and his deputy, Ladesh Gimank, gave us one order: end the dictators of Suki.', 5.2)], [7, () => HUD.say(WHO.FUAD, 'General Fuad, aboard AMBATROUS. Garuda Fleet is entering the atmosphere.', 3.1)], [10.4, () => HUD.say(WHO.CAPT, `Three hundred of us tonight. Stay close to me, ${sergeant()}.`, 2.7)], [11.4, () => HUD.card()]],
      update(t, dt) { const k = smooth(0, 11.5, t); me.g.position.y = 2700 - t * 6; me.g.rotation.z = wob(t, 0.012); plasma.value = lerp(1.15, 0.45, smooth(6, 11, t)) * (0.8 + 0.2 * Math.random()); G.shake = Math.max(G.shake, 0.22 + 0.1 * Math.sin(t * 2)); shipGain.value = 0.85 + 0.15 * Math.sin(t * 9) * (Math.random() < 0.1 ? 2 : 1); cabin.light.intensity = 12 * shipGain.value; placeInShips(); cabinCam(t, dt, lerp(-1.12, 0.05, smooth(3.2, 7, t)) + 0.6 * smooth(8, 11.5, t), lerp(-0.02, 0.0, k), 1, lerp(58, 68, k)); } },
    { dur: 11, start() { weather('space'); mother.position.set(0, 2640, 0); ships.forEach((s) => { s.g.visible = true; s.pop = 0; }); plasma.value = 0; cabin.light.intensity = 0; shipGain.value = 1; for (const s of army) s.hidden = true; setLoop('engine', 0.9); setLoop('wind', 1.1); G.shake = 0.3; },
      at: [[0.4, () => HUD.say(WHO.FUAD, 'Separation in three... two... one.', 2.6)], [3.3, () => HUD.say(WHO.FUAD, 'Release! All dropships away!', 2.8)], [7.6, () => HUD.say(WHO.PILOT, 'Garuda Six is clear of the carrier. Dropping through the clouds.', 3)]],
      update(t, dt) {
        const z = -t * 9, up = recoil(t); mother.position.set(0, 2640 + up, z); ships.forEach((s) => { dockPos(s.i, V); launch(s, t, dt, V.x, 2640 + up + V.y, z + V.z, -9); });
        const [x, y, d, lx, ly, ld, f] = along(DROPCAM, t); aim(x, 2640 + y, z + d, lx, 2640 + ly, z + ld, f, dt, 0.06 - 0.1 * smooth(0, 11, t)); }, end() { ships.forEach((s) => { s.pop = 0; s.jet.value = 1; }); } },
    { dur: 12.5, start() { weather('cloud'); W.rainMin.value = 7.5; for (const s of army) s.hidden = s.ship !== MY; cabin.light.intensity = 13; setLoop('engine', 1.5); setLoop('rain', 0.14); setMusic(0.3); },
      at: [[0.5, () => HUD.say(WHO.PILOT, 'Heavy rain, visibility near zero. Thirty seconds!', 3.2)], [1.2, () => SFX.alarm()], [3.6, () => { SFX.boom(hx + 40, 300, hz, 1); G.shake = 0.7; }], [4.2, () => HUD.say(WHO.CAPT, 'Rifles stay on your backs. They will not scratch a tower. Get down before you raise your shield, or it takes your legs.', 4.4)], [6.4, () => { SFX.boom(hx - 30, 200, hz, 1.2); G.shake = 0.8; }], [8.6, () => HUD.say(WHO.PILOT, 'Ten seconds. Good luck out there.', 2.6)], [LAND_ME, () => { SFX.clamp(); SFX.boom(hx, 0, hz, 0.8); G.shake = Math.max(G.shake, 0.42); }]],
      update(t, dt) {
        U.uFogC.value = lerp(0.016, 0.0, smooth(6.5, 10.5, t)); if (Math.random() < dt * 1.5) { U.uFlash.value = 0.5; flash(hx + (Math.random() < 0.5 ? -9 : 9), me.g.position.y + 4, me.g.position.z + rand(-6, 6), 0xffb070, 900, 40, 0.16); } if (!W.flashT) U.uFlash.value *= Math.exp(-dt * 7);
        ships.forEach((s) => descend(s, t));
        G.shake = Math.max(G.shake, 0.2 * (1 - smooth(LAND_ME - 1.2, LAND_ME, t))); shipGain.value = Math.random() < 0.06 ? 0.2 : 1; cabin.light.intensity = 12 * shipGain.value; placeInShips(); cabinCam(t, dt, 0.55 * Math.sin(t * 0.42) * (1 - smooth(8, 10, t)) + 0.9 * smooth(1.8, 3, t) * smooth(6, 4.6, t), 0, 1.5 * smooth(12.4, 11, t), 70); } }, // goyangan reda sebelum gambar berikutnya, supaya kamera tidak melompat
    { dur: 13.5, start() { weather('cabin'); setLoop('engine', 0.5, 1); setLoop('wind', 0.4); setMusic(0.02); ships.forEach((s) => { s.rest(); s.jet.value = 0; s.late = s.i === MY ? 0 : (s.i * 0.37) % 1 * 1.1; }); placeInShips(); this.c = { x: hx + 0.3, z: hz + eyeL()[1], out: 0 }; },
      at: [[0.5, () => { SFX.ramp(); }], [2.9, () => { G.shake = 0.34; }], [2.7, () => { disembark(); setLoop('rain', 0.22); setLoop('rainlow', 0.15); setLoop('sea', 0.38); setLoop('engine', 0.12, 1.5); }], [3.3, () => HUD.say(WHO.CAPT, 'Out. Slow and steady. Thumbs on your shields.', 2.8)], [7.6, () => HUD.say(WHO.CPL, 'Why is it so quiet? Where are they?', 2.8)], [11, () => HUD.say(WHO.CAPT, 'Hold. Nobody move.', 2.4)]].sort((a, b) => a[0] - b[0]),
      update(t, dt) {
        ships.forEach((s) => s.setRamp(rampFall(t - 0.5 - s.late))); cabin.light.intensity = 12 * (1 - smooth(5, 8, t));
        const w = smooth(4.4, 5.6, t) * (1 - smooth(11.2, 12.6, t)); this.c.z -= w * 2.75 * dt; this.b = (this.b || 0) + w * dt * 6.4; W.rainMin.value = this.c.z < hz - 6.5 ? damp(W.rainMin.value, 0, 3, dt) : 7.5 - Math.max(0, 3 - (this.c.z - hz + 7)) * 0.6; const inside = this.c.z > hz - 7, zr = hz - 7, g = groundY(this.c.x, this.c.z), fy = inside ? me.home.y : Math.max(g, me.home.y - (zr - this.c.z) * 0.3); this.y = this.y === undefined ? fy : damp(this.y, fy, 12, dt);
        const y = this.y + 1.7 + Math.abs(Math.sin(this.b)) * 0.05, yaw = Math.sin(t * 0.45) * 0.16 + 0.34 * smooth(6.5, 8.4, t) * smooth(11, 9.2, t); aim(this.c.x + Math.sin(this.b) * 0.035, y, this.c.z, this.c.x - Math.sin(yaw) * 10, y + 0.15 * smooth(0, 2, t) + wob(t, 0.05), this.c.z - Math.cos(yaw) * 10, 70, dt); introCam.x = this.c.x; introCam.z = this.c.z; } },
    { dur: 15, start() { weather('beach'); cabin.light.intensity = 0; for (const s of army) { s.halt = true; } SFX.rumble(12); this.s0 = 0; setLoop('hum', 0.22, 4); },
      at: [[0.6, () => HUD.say(WHO.CPL, 'The ground... the ground is moving!', 2.4)], [3.6, () => strike(1.2)], [3.9, () => SFX.thunder(1)], [4, () => HUD.say(WHO.FUAD, 'Energy spike under the sand! It is right under the dunes, it is...', 3)], [7.4, () => { strike(1.3); SFX.thunder(1.2); }], [10.4, () => { SFX.horn(1); }], [11.7, () => HUD.say(WHO.CAPT, 'God. They were under us the whole time.', 2.6)], [13.3, () => { SFX.horn(1); }]],
      update(t, dt) {
        const st = [0.9, 1.9, 2.8]; turrets.forEach((T0, k) => { const u = clamp((t - st[k]) / 9.3); if (T0.up < 1) T0.setUp(Math.min(u, 0.9999)); T0.gain.value = t < 10.3 ? 0.18 + 0.1 * Math.sin(t * 3) : lerp(0.2, 1.25, smooth(10.3, 10.9, t)); T0.headYaw = Math.PI + (k - 1) * -0.4; if (u > 0 && u < 1 && Math.random() < dt * 22) { const a = rand(6.28), x = T0.x + Math.sin(a) * 13, z = T0.z + Math.cos(a) * 13, y = groundY(x, z); smoke(x, y, z, 2, 9, [0.13, 0.12, 0.105], 4.5, 5, 0, 0.55); FX.alpha.add(x, y, z, Math.sin(a) * 6, rand(9, 18), Math.cos(a) * 6, 1.8, 0.07, 0.06, 0.05, 1, 0.5, 1.4, 14, 0.3, 0); } });
        W.power.value = t < 10.35 ? 0 : (t < 11.2 && Math.random() < 0.4 ? 0.15 : 1); G.shake = Math.max(G.shake, 0.55 * smooth(0.2, 3, t) * (1 - smooth(9.5, 10.6, t)) + 0.05); if (t > 2) for (const s of army) s.lookT = 0.18 + 0.45 * smooth(2, 9, t);
        if (t > 3.2 && t < 11.3) { const T0 = turrets[0], q = smooth(3.2, 11.3, t), up = Math.max(T0.baseY + 4, T0.root.position.y + HEIGHT * 0.72), C = this.cam ||= vista(T0, 0.5, 96), x = C.x + C.ux * 9 * q, z = C.z + C.uz * 9 * q; U.uFogA.value = 0.0085; G.shake = Math.max(G.shake, 0.6 * (1 - smooth(9.5, 10.6, t))); aim(x, groundY(x, z) + lerp(1.2, 1.9, q), z, T0.x + 8, up, T0.z, lerp(56, 66, q), dt, wob(t, 0.012)); return; } U.uFogA.value = FOGA;
        const T0 = turrets[0], top = T0.root.position.y + HEIGHT + 4, e = smooth(1, 2.6, t), ty = lerp(3.2, Math.max(4, top * 0.86), e), x = introCam.x, z = introCam.z - 0.4 * Math.min(1, t), y = groundY(x, z) + 1.7 - 0.12 * smooth(8, 11, t); aim(x + wob(t, 0.02), y, z, lerp(x, T0.x + 26 * smooth(9, 13, t), smooth(0.8, 2.6, t)), ty * (1 - 0.32 * smooth(11, 14, t)), lerp(z - 10, T0.z, smooth(0.8, 2.6, t)), lerp(70, 30, e) + 14 * smooth(11.3, 15, t), dt, wob(t, 0.01)); }, end() { turrets.forEach((t) => t.setUp(1)); } },
    { dur: 4.6, start() { A.free = true; turrets.forEach((t) => { t.fire = true; for (const b of t.bat) b.t = rand(0.1, 0.7); }); for (const s of army) { s.halt = false; s.lookT = 0; } setMusic(0.6); battle('M06', 0.8); setLoop('hum', 0.06); G.massacre = true; },
      at: [[0.5, () => HUD.say(WHO.CAPT, 'TOWERS! GET TO THE ROCKS! RUN!', 2.4, 'loud')], [0.75, () => startCharge()], [1.2, () => sendShip([-52, 128], true)], [1.6, () => sendShip([8, 132], false)], [2.6, () => sendShip([-20, 120], true)]],
      update(t, dt) { const x = introCam.x, z = introCam.z - 0.4; G.shake = Math.max(G.shake, 0.3); const sw = Math.sin(t * 1.5) * 0.7; aim(x + sw * 0.4, groundY(x, z) + lerp(1.7, 1.25, smooth(0, 0.6, t)), z + t * 0.3, x - 26 + sw * 24, 10 - 5 * smooth(1, 3, t), z - 42, 74, dt, wob(t * 2, 0.02)); if (t > 0.5) mow(dt, 6); } },
    { dur: 7.4, start() { const t = turrets[0]; sendShip([-70, 178], true); sendShip([40, 188], true); strew(20, -62, -22, 160, 190); startMega(t, [-92, 176, 26, 189], 0.9, 4.2); this.x = -34; },
      at: [[1.5, () => HUD.say(WHO.PILOT, 'Garuda Three is hit! Garuda Three...', 2.2, 'loud')], [2.5, () => { const s = ships[3], p = s.home; for (let k = 0; k < 4; k++) explode(p.x + rand(-4, 4), p.y + rand(1, 4), p.z + rand(-6, 5), 3.2, { red: false }); smoke(p.x, p.y + 3, p.z, 12, 10, [0.05, 0.05, 0.05], 8, 5, 0.6, 0.8); s.g.rotation.z = 0.32; s.g.position.y -= 0.9; s.g.rotation.x = -0.08; SFX.boom(p.x, p.y, p.z, 2.4); G.shake = 1.4; s.dead = true; }]],
      update(t, dt) { const k = smooth(0, 7.4, t), x = lerp(-37, -29, k), z = lerp(156, 152.5, k), y = groundY(x, z) + lerp(0.75, 1.5, k); G.slow = lerp(0.8, 0.45, smooth(1.6, 2.6, t)) + 0.55 * smooth(4.4, 5.4, t); G.shake = Math.max(G.shake, 0.18); aim(x, y, z, lerp(-46, -30, k), lerp(5, 7.5, k), 202, lerp(50, 60, k), dt, 0.03 * Math.sin(t)); mow(dt, 5, 4, 40); }, end() { G.slow = 1; } },
    { dur: 7, start() { strew(20, 38, 64, 116, 136); strew(38, 24, 84, 82, 116); sendShip([74, 60], true); sendShip([34, 56], false); sendShip([98, 80], false); this.f = 0; },
      at: [[0.5, () => HUD.say(WHO.CPL, 'They are cutting us to pieces!', 2, 'loud')], [3.4, () => HUD.say(WHO.FUAD, 'Second wave is inbound. Do not stop. Get off that beach!', 3.2)], [2.2, () => strike(0.9)]].sort((a, b) => a[0] - b[0]),
      update(t, dt) { const k = smooth(0, 7, t), x = lerp(38, 54, k), z = lerp(146, 137, k), y = groundY(x, z) + lerp(3.1, 1.5, k); G.shake = Math.max(G.shake, 0.16); mow(dt, 4, 14, 70); aim(x, y, z, lerp(52, 56, k), lerp(-1.5, 10, smooth(2.2, 6.6, t)), lerp(114, 80, smooth(1, 6, t)), lerp(52, 64, k), dt, wob(t, 0.012)); } },
    { dur: 9.6, start() { introCam.x = -11.5; introCam.z = 178; strew(34, -44, 18, 138, 170); let b = null, d = 1e9; for (const s of army) if (s.alive && !s.hidden) { const q = Math.hypot(s.x + 13, s.z - 176); if (q < d) { d = q; b = s; } } sgt = b; sgt.st = 'sgt'; if (sgt.rock) { sgt.rock.use--; sgt.rock = null; } sgt.x = -14.5; sgt.z = 170; sgt.yaw = Math.PI; sgt.crouch = 0; },
      at: [[0.7, () => { explode(-9.6, groundY(-9.6, 175.6), 175.6, 2.2); SFX.boom(-10, 1, 175, 2); muffle(5.5); SFX.ring(); G.shake = 1.6; PX.uBlur.value = 1; HUD.fade(0.95, '#fff', 0.03); setTimeout(() => HUD.fade(0, '#fff', 1.4), 90); setMusic(0.15); }], [5.4, () => HUD.say(WHO.CAPT, `On your feet, ${sergeant()}! Stay here and you die! GET TO THE ROCKS!`, 3.6, 'loud')], [7.6, () => setMusic(0.5)]],
      update(t, dt) { const x = introCam.x, z = introCam.z, g = groundY(x, z), dn = smooth(0.72, 1.15, t), up = smooth(7.2, 9.2, t), h = lerp(lerp(1.5, 0.24, dn), 1.68, up); PX.uBlur.value = dn * (0.95 - 0.8 * smooth(1.6, 6, t)) * (1 - up); PX.uDesat.value = 0.75 * dn * (1 - smooth(5, 9, t)); G.slow = lerp(1, 0.55, dn) + 0.45 * smooth(4.6, 6, t);
        sgt.y = groundY(sgt.x, sgt.z); if (t > 2.6) { sgt.tx = x - 0.9; sgt.tz = z - 1.75; if (Math.hypot(sgt.tx - sgt.x, sgt.tz - sgt.z) > 0.4) { const a = Math.atan2(-(sgt.tx - sgt.x), -(sgt.tz - sgt.z)); sgt.yaw = a; const v = Math.min(5, 1.2 + 3 * Math.hypot(sgt.tx - sgt.x, sgt.tz - sgt.z)); sgt.x -= Math.sin(a) * v * dt; sgt.z -= Math.cos(a) * v * dt; sgt.run = damp(sgt.run, 0.9, 8, dt); sgt.phase += dt * v * 1.9; } else { sgt.run = damp(sgt.run, 0, 8, dt); sgt.crouch = damp(sgt.crouch, 1, 6, dt); sgt.yaw = Math.PI - 0.45; sgt.look = -0.35; sgt.aim = damp(sgt.aim, t < 7 ? 0.7 : 0, 5, dt); } }
        const ly = lerp(lerp(3, 0.9, dn), 6, up), lx = lerp(x - 6, x - 1.1, smooth(2.6, 4, t) * (1 - up)) - 9 * up; aim(x + wob(t, 0.03) * dn, g + h + wob(t * 0.8, 0.02), z, lx + Math.sin(t * 0.6) * 0.9 * dn * (1 - up), g + ly, z - lerp(20, 6, dn * (1 - up)), 74, dt, 0.34 * dn * (1 - up)); mow(dt, t < 0.7 ? 5 : 2.4, 7, 50); }, end() { goCover(sgt, 0.2); } },
  ];
}
export const introCam = { x: -14, z: 178 };

export function meetShots(q) {
  const c = q.route[0], y = groundY(c[0], c[1] + 4), m = q.m;
  return [{ dur: 8.8, start() { HUD.bars(true); showGun(false); for (const s of m) { s.crouch = 1; } }, at: [[0.3, () => HUD.say(WHO.GATOT, 'One case. No shield will help it if this goes off right at its feet.', 3.7)], [4.1, () => HUD.say(WHO.AMBA, `Gatot, Rusdi, Aimar and me. We drop when it finds us, and we get back up. Say when, ${sergeant()}.`, 4.4)]],
    update(t, dt) { const k = smooth(0, 8.4, t), p = q.pos; G.shake = Math.max(G.shake, 0.08); if (t < 4.3) { const b = q.c, r = lerp(3.5, 2.5, k * 1.8), si = Math.sin(b.yaw), co = Math.cos(b.yaw), o = lerp(-0.3, 0.12, k * 1.8); aim(b.x + si * r + co * o, b.y + lerp(1.95, 1.5, k * 1.8), b.z + co * r - si * o, b.x - si * 0.35, b.y + 0.45, b.z - co * 0.35, 46, dt); } else { const z = p.z + 4.4 - 0.5 * k; aim(p.x + 2.6 - k, y + 1.0, z, lerp(p.x, q.t.x, 0.35), lerp(6, 40, smooth(4.3, 8, t)), lerp(p.z, q.t.z, 0.35), 62, dt, 0.03); } }, end() { } }];
}
// Tempat terbuka di dekat (x, z)
export function clearing(x, z, r) { for (let q = 0; q < 60; q += 2) for (let n = 0; n < 12; n++) { const a = n * 0.524, px = x + Math.sin(a) * q, pz = z + Math.cos(a) * q; let ok = true; for (let m = 0; m < 8 && ok; m++) { const p = { x: px + Math.sin(m * 0.785) * r * 0.7, z: pz + Math.cos(m * 0.785) * r * 0.7 }, ox = p.x, oz = p.z; pushOut(p, r * 0.4, -50); ok = Math.hypot(p.x - ox, p.z - oz) < 0.01; } if (ok) return [px, pz]; } return [x, z]; }
// Arah jatuh menara terakhir: ke gerbang benteng, sedikit ke kanan supaya jalan masuk di sisi kirinya terbuka
export const FALL3 = Math.PI - 0.17;
// Bom terakhir ikut meledakkan inti menara: kilat putih, gelombang debu, lalu ledakan yang merambat naik
function bigBlast(t, b) {
  const y = groundY(b.x, b.z); explode(b.x, b.y, b.z, 12, { red: false, glow: 2.4 }); flash(b.x, b.y + 6, b.z, 0xfff0d8, 16000, 420, 1.1); SFX.boom(b.x, b.y, b.z, 5); SFX.rumble(9); G.shake = 3; HUD.fade(0.96, '#fff', 0.03); setTimeout(() => HUD.fade(0, '#fff', 1.5), 110);
  for (let k = 0; k < 64; k++) { const a = k / 64 * 6.283, r = rand(8, 15), v = rand(20, 34), x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; FX.alpha.add(x, groundY(x, z) + rand(0.6, 3), z, Math.sin(a) * v, rand(0.6, 4), Math.cos(a) * v, rand(4, 6.5), 0.13, 0.12, 0.11, 0.75, rand(3, 6), rand(13, 20), 0, 1.1, 0); }
  for (let k = 0; k < 11; k++) setTimeout(() => { const a = rand(6.283), h = t.baseY + 3 + k * 5.6; explode(t.x + Math.sin(a) * 6, h, t.z + Math.cos(a) * 6, rand(3.4, 5.6), { red: false }); SFX.boom(t.x, h, t.z, 2); G.shake = Math.max(G.shake, 1.5); }, 420 + k * 150);
  // Bola api raksasa yang membumbung, dan hujan bara
  for (let k = 0; k < 44; k++) { const a = rand(6.283), v = rand(3, 20); FX.add.add(b.x + Math.sin(a) * 4, y + rand(1, 8), b.z + Math.cos(a) * 4, Math.sin(a) * v, rand(5, 30), Math.cos(a) * v, rand(1, 2.4), 5.2, rand(1.5, 2.4), 0.45, 1, rand(4, 7), rand(12, 19), -1.5, 1.5, 1); } sparks(b.x, y + 4, b.z, 150, 46, 9, 3.6, 0.9, 1.1); setTimeout(() => sparks(t.x, t.baseY + 30, t.z, 90, 30, 9, 3, 0.7, 0.8), 900);
  for (let k = 0; k < 26; k++) smoke(b.x + rand(-7, 7), y + rand(0, 10), b.z + rand(-7, 7), 1, rand(7, 11), [0.1, 0.092, 0.085], 9, rand(4, 9), 0.7, 0.8);
}
// Seluruh kabut ikut menyala oleh ledakan itu, lalu meredup pelan
const glowFog = (h) => U.uFogCol.value.setRGB(0.019 + 0.17 * h, 0.034 + 0.062 * h, 0.046 + 0.01 * h);
// Api yang menempel di badan menara selama ia roboh
const FV = new THREE.Vector3();
function burn(t, dt) { for (let k = 0; k < 7; k++) { if (Math.random() > dt * 24) continue; const o = t.segs[(Math.random() * t.segs.length) | 0]; o.localToWorld(FV.set(rand(-4.5, 4.5), rand(0, 9), rand(-4.5, 4.5))); FX.add.add(FV.x, FV.y, FV.z, rand(-1, 1), rand(1.5, 5), rand(-1, 1), rand(0.5, 1.2), 5, 1.6, 0.3, 1, rand(1.6, 2.6), rand(3.5, 6), -1, 0.8, 1); if (Math.random() < 0.25) smoke(FV.x, FV.y + 2, FV.z, 1, 6, [0.05, 0.046, 0.042], 5, 3, 0.9, 0.6); } }
// Menara menghantam gerbang
function smash(t) { const Z = -296 - FAR, y = groundY(0, Z + 8); W.setBreach(true); for (let k = 0; k < 9; k++) explode(rand(-9, 13), y + rand(0, 14), Z + rand(-6, 5), rand(3, 5.5), { red: false }); smoke(2, y + 5, Z, 34, 10, [0.12, 0.112, 0.1], 7, 6, 0.4, 0.8, 9); sparks(0, y + 8, Z + 3, 90, 22, 9, 4, 1); SFX.boom(0, y, Z, 4); SFX.rumble(5); G.shake = 2.4; flash(0, y + 10, Z + 8, 0xffc890, 5200, 150, 0.5); }
export function collapseShots(t, last) {
  // Kamera dari sisi pantai, menjauh dari arah jatuh
  const fd = last ? FALL3 : t.x < 0 ? -Math.PI / 2 - 0.35 : Math.PI / 2 + 0.35, C = vista(t, Math.atan2(-Math.sin(fd) * 40 + (last ? 46 : 0), 72), last ? 84 : 102), cx = C.x, cz = C.z, y = groundY(cx, cz);
  const fall = { dur: last ? 4.7 : 6.4, start() { HUD.bars(true); showGun(false); HUD.show(false); setMusic(0.1); }, at: [[0.5, () => { const b = t.bomb.position.clone(); t.collapse(fd); SFX.powerDown(); if (last) return bigBlast(t, b); explode(b.x, b.y, b.z, 6.5, { red: false, glow: 1.6 }); flash(b.x, b.y + 3, b.z, 0xffd9a0, 5200, 160, 0.5); SFX.boom(b.x, b.y, b.z, 3); G.shake = 1.8; for (let k = 0; k < 5; k++) setTimeout(() => { const a = Math.atan2(b.x - t.x, b.z - t.z) + (k % 2 ? 1 : -1) * (k + 1) * 0.42, x = t.x + Math.sin(a) * 11, z = t.z + Math.cos(a) * 11; explode(x, groundY(x, z) + rand(0, 6), z, 3, { red: false }); SFX.boom(x, 4, z, 1.6); G.shake = 1.4; }, 260 + k * 190); }], [2.6, () => SFX.rumble(6)], ...(last ? [] : [[4.7, () => HUD.say(WHO.CAPT, pick3(t.i), 3.4, 'loud')]])],
    update(q, dt) { if (last && q > 0.5) { glowFog(0.45 + 0.75 * Math.exp((0.5 - q) * 0.45)); burn(t, dt); } G.slow = q > 0.5 ? lerp(0.35, 1, smooth(0.9, last ? 2.8 : 2.2, q)) : 1; const k = smooth(0, 6.4, q), a = smooth(1.6, 6.2, q); aim(cx, y + (last ? lerp(8, 15, k) : lerp(1.2, 2.2, k)), cz + 6 * k, t.x + Math.sin(fd) * 30 * a, lerp(last ? 9 : 14, 46, smooth(0.8, 2.6, q)) * (1 - 0.6 * a), t.z + Math.cos(fd) * 22 * a, lerp(last ? 60 : 54, 68, k), dt, 0.02); } };
  if (!last) return [fall, { dur: 4.6, start() { }, at: [[1.2, () => strike(1.2)]], update(q, dt) { const k = smooth(0, 4.6, q); G.shake = Math.max(G.shake, 0.12); aim(cx + 24 - 10 * k, y + 13 + 3 * k, cz + 24, t.x + Math.sin(fd) * 32, 8, t.z + Math.cos(fd) * 26, 56, dt, -0.02); }, end() { G.slow = 1; } }];
  const Z = -296 - FAR, S = squads[2]; let G0;
  return [fall,
    // Dilihat dari depan tembok: menara roboh menimpa gerbang
    { dur: 5.4, start() { G.slow = 1; this.x = -27; this.z = Z + 47; }, update(q, dt) { glowFog(lerp(0.55, 0.22, smooth(0, 5.4, q))); if (q < 4) burn(t, dt); if (!W.yard.open && t.fall > 4.35) smash(t); const k = smooth(0, 5.4, q), x = this.x, z = this.z + 3 * k; G.shake = Math.max(G.shake, 0.16); aim(x, groundY(x, z) + 2.6 + 0.8 * k, z, lerp(6, 3, k), groundY(0, Z + 8) + lerp(24, 10, smooth(0, 1.6, q)), Z + lerp(12, 0, smooth(0, 1.6, q)), 60, dt, 0.015); }, end() { if (!W.yard.open) smash(t); if (t.fall < 6) t.fall = 6; } },
    // Yang selamat menatap asapnya. Hanya empat orang yang kembali
    { dur: 9.5, start() { const [x, z] = S.fallTo(); G0 = clearing(x + 3, z + 7, 6); for (const s of army) if (!s.hidden && Math.hypot(s.x - G0[0], s.z - G0[1]) < 8) s.hidden = true; setMusic(0); W.rain.value = 0.7; }, at: [[1.4, () => HUD.say(WHO.GATOT, 'He said he would not let go.', 2.8)], [5.2, () => HUD.say(WHO.CAPT, 'Private Hendra Alas Daun. Say it, all of you. So nobody forgets.', 3.8)]],
      update(q, dt) { glowFog(lerp(0.22, 0.08, smooth(0, 9.5, q))); const [x, z] = G0, yaw = yawTo(t.x - x, t.z - z), co = Math.cos(yaw), si = Math.sin(yaw), at = (r, f) => [x + co * r - si * f, z - si * r - co * f], stand = (s, r, f, c, l, a = 0) => { if (!s) return; const [px, pz] = at(r, f); Object.assign(s, { x: px, z: pz, y: groundY(px, pz), yaw: yaw + a, crouch: c, run: 0, dead: 0, hidden: false, alive: true, st: 'sq', carry: 0, aim: 0, up: 0, sh: 0, look: l }); };
        stand(S.mate('GATOT'), 0, 0, 1, -0.3 + 0.3 * smooth(1, 3.4, q)); stand(S.mate('RUSDI'), -1.35, -1.2, 0, 0.02); stand(S.mate('AIMAR'), 1.3, -1.35, 0, -0.12, 0.12); stand(S.mate('AMBA'), 2.7, -0.6, 1, -0.2, 0.2); stand(S.mate('MED'), -2.9, -0.9, 0, -0.08, -0.3); const k = smooth(0, 9.5, q), [px, pz] = at(lerp(1.35, 0.7, k), lerp(3.9, 2.7, k)), [lx, lz] = at(0.1, -0.5), g = S.mate('GATOT'); G.shake = Math.min(G.shake, 0.08); aim(px, groundY(px, pz) + lerp(1.25, 1.15, k), pz, lx, g.y + lerp(1.3, 1.24, k), lz, lerp(44, 38, k), dt, wob(q, 0.003)); if (Math.random() < dt * 9) { const [ex, ez] = at(rand(-4, 4), rand(-3, 3)); FX.add.add(ex, g.y + rand(2.5, 4.5), ez, rand(-0.3, 0.3), rand(-0.7, -0.3), rand(-0.3, 0.3), rand(2, 4), 4, 1.1, 0.2, 1, 0.045, 0.02, 0, 0, 2); } }, end() { for (const m of [...S.m, ...S.extra.map((e) => e.s)]) m.hidden = true; G.slow = 1; glowFog(0); } }];
}
const pick3 = (i) => ['WOTAN is down! Keep moving, do not stop!', 'FAFNIR is falling! One more to go!', 'They are all down... THEY ARE ALL DOWN!'][i];
// Titik awal kamera penutup: paling lapang dari batu di sepanjang gerak kamera, dan sedekat mungkin dengan tengah
function endSpot() {
  let bx = -20, bs = -1e9; for (let x = -52; x <= 52; x += 3) { let m = 9; for (let k = 0; k <= 6; k++) { const px = x + k * 1.4, pz = -158 - k * 1.4 - FAR; for (const q of colliders) if (q.on) m = Math.min(m, Math.hypot(q.x - px, q.z - pz) - q.r); } for (let k = 2; k <= 9; k++) { const u = k / 12, px = lerp(x, 4, u), pz = lerp(-160, -290, u) - FAR; for (const q of colliders) if (q.on && Math.hypot(q.x - px, q.z - pz) < q.r + 1) m -= 2; } m -= Math.abs(x + 16) * 0.05; if (m > bs) { bs = m; bx = x; } } return bx;
}
export function endShots(stats) {
  const X = endSpot(); G.highMoon = true; // bulan dinaikkan supaya pantulannya di genangan tidak menyilaukan kamera tinggi
  return [
    { dur: 9, start() { const c = U.uFogCol.value; this.f = [c.r, c.g, c.b, U.uFogA.value, W.rain.value]; for (const b of W.banners) b.visible = false; HUD.bars(true); showGun(false); HUD.show(false); setMusic(0); SFX.win(); waves.on = false; A.front = -270 - FAR; for (const s of army) if (s.alive && s.st !== 'fly') { s.st = 'cheer'; const k = Math.random(); s.x = rand(-62, 62); s.z = rand(-262, -178) - FAR + k; if (Math.hypot(s.x, s.z + 215 + FAR) < 14) s.x += 24; if (s.z > -186 - FAR && Math.abs(s.x - X) < 7) s.x += s.x < X ? -9 : 9; s.y = groundY(s.x, s.z); s.yaw = rand(-0.4, 0.4); } }, at: [[1.2, () => HUD.say(WHO.KING, `Stand tall, ${sergeant()}. I have told Emperor Reza Auditore that Suki has fallen, and who did it.`, 4.2)]],
      update(t, dt) { const k = smooth(0, 9, t); const f = this.f; W.rain.value = lerp(f[4], 0.3, k); U.uFogA.value = lerp(f[3], 0.0085, k); U.uFogCol.value.setRGB(lerp(f[0], 0.12, k), lerp(f[1], 0.072, k), lerp(f[2], 0.062, k)); aim(lerp(X, X + 8, k), groundY(X + 4, -160 - FAR) + lerp(1.6, 7, k), lerp(-158, -166, k) - FAR, 4, lerp(9, 14, k), -290 - FAR, lerp(58, 50, k), dt); } },
    { dur: 9, start() { HUD.card('SUKI HAS FALLEN', `${stats.alive} of ${waves.deployed} soldiers still standing`); HUD.say(WHO.CAPT, 'Count who is still with us. Then we carry the others home.', 3.8); }, update(t, dt) { const k = smooth(0, 9, t); aim(lerp(60, 74, k), lerp(34, 52, k), lerp(-150, -120, k) - FAR, 0, 8, -285 - FAR, 46, dt); if (t > 7) HUD.fade(1, '#000', 1.8); }, end() { HUD.card(); } }];
}
