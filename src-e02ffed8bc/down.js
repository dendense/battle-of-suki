// Pemain tidak bisa gugur. Saat nyawa habis ia terpental, tergeletak, lalu dibangunkan prajurit medis.
import { WHO, sergeant } from './names.js';
import * as THREE from 'three';
import { G, clamp, lerp, rand, pick, smooth, damp, angDamp, yawTo } from './env.js';
import { BOUNDS, groundY, pushOut } from './world.js';
import { army, player, goCover, killSoldier, moveTo } from './army.js';
import { mkSoldier } from './soldiers.js';
import { turrets } from './turret.js';
import { waves } from './waves.js';
import { explode, smoke } from './fx.js';
import { SFX, muffle, setMusic } from './audio.js';
import { P, revive, showGun, applyShake, keys } from './player.js';
import { PX } from './post.js';
import { HUD } from './hud.js';

const CALL = [() => `${sergeant()} is down! BUNDA RAHMA!`, () => `We need Bunda Rahma over here! ${sergeant()} is hit!`, () => 'They are hit! MEDIC!'];
const HELP = [[() => `${sergeant()}! Look at me. Bunda is here. Stay with me!`, () => 'Your pulse is good. You are getting back up.'], [() => 'Easy, child. I have got you. Keep breathing.', () => `Not today, ${sergeant()}. On your feet!`], [() => 'Eyes open! Do not fall asleep on me!', () => 'That shot will kick in fast. Ready? Up!'], [() => 'You again? Hold still.', () => `Patched and good to go. MOVE, ${sergeant()}!`]];
let D = null; const V = new THREE.Vector3();
export const isDown = () => !!D;

export function knockDown(fx, fz, i, n) {
  let a = Math.atan2(player.x - fx, player.z - fz); if (!isFinite(a) || Math.hypot(player.x - fx, player.z - fz) < 0.2) a = rand(6.28); const f = rand(6.5, 9), t = turrets[i], first = n === 1;
  D = { i, t: 0, st: 'fly', vx: Math.sin(a) * f, vz: Math.cos(a) * f, vy: rand(5.2, 6.4), spin: Math.random() < 0.5 ? -1 : 1, first, talk: first ? 0 : 1 + ((n - 2) % (HELP.length - 1)), med: null, arr: false, tt: 0, face: yawTo(t.x - player.x, t.z - player.z) };
  G.mode = 'down'; G.slow = 0.5; for (const k in keys) keys[k] = false; player.crouch = false; explode(player.x - D.vx * 0.12, player.y + 0.3, player.z - D.vz * 0.12, 1.5, { red: false }); SFX.ring(); muffle(first ? 13 : 9); setMusic(0.12); G.shake = 1.3; showGun(false); HUD.prompt(''); HUD.show(false); HUD.bars(true); HUD.progress(null); HUD.lock(false);
  let k = 0; for (const s of army) if (k < 4 && s.alive && (s.st === 'cover' || s.st === 'charge') && Math.hypot(s.x - player.x, s.z - player.z) < 9) { killSoldier(s, fx, fz, 9); k++; }
}
// Medis terdekat; kalau terlalu jauh ia muncul dari kabut di jarak yang pas.
function callMedic() {
  let m = null, bd = 1e9; for (const s of army) if (s.type === 3 && s.alive && !s.hidden && (s.st === 'cover' || s.st === 'charge')) { const d = Math.hypot(s.x - player.x, s.z - player.z); if (d < bd) { bd = d; m = s; } }
  if (!m) { m = mkSoldier({ type: 3, seed: 0.62 }); army.push(m); waves.deployed++; bd = 1e9; } if (m.rock) { m.rock.use--; m.rock = null; }
  const far = D.first ? 23 : 17; if (bd > far + 6 || bd < 7) { let best = null, bs = -1; for (let k = 0; k < 14; k++) { const a = D.face + D.side * rand(0.25, 0.8), x = clamp(player.x - Math.sin(a) * far, BOUNDS.x0, BOUNDS.x1), z = clamp(player.z - Math.cos(a) * far, BOUNDS.z0, 205), p = { x, z }; pushOut(p, 0.6, groundY(x, z)); const c = Math.min(30, ...turrets.map((t) => Math.hypot(t.x - p.x, t.z - p.z))) + rand(3); if (c > bs) { bs = c; best = p; } } m.x = best.x; m.z = best.z; }
  m.y = groundY(m.x, m.z); Object.assign(m, { st: 'medic', hidden: false, dead: 0, hp: 100, crouch: 0, aim: 0, look: 0, t: 0, side: 0, out: true, yaw: yawTo(player.x - m.x, player.z - m.z) }); D.med = m; const L = Math.hypot(m.x - player.x, m.z - player.z) || 1; m.tx = player.x + (m.x - player.x) / L * 1.22; m.tz = player.z + (m.z - player.z) / L * 1.22;
}
export function endDown(quiet) {
  if (!D) return; const m = D.med; D = null; G.slow = 1; PX.uLid.value = 0; PX.uBlur.value = 0; PX.uDesat.value = 0; revive(); player.eye = Math.max(player.eye, 0.9); if (m && m.alive) { m.crouch = 0.6; goCover(m, 0.8); } if (quiet) return;
  G.mode = 'play'; G.grace = 3; showGun(true); HUD.bars(false); HUD.show(true); setMusic(0.5); player.crouch = true; G.onAid && G.onAid(3);
}
export function updateDown(dt) {
  const c = G.camera; D.t += G.rdt; const t = D.t; HUD.pain = 0;
  if (D.st === 'fly') {
    D.vy -= 13 * dt; player.y += D.vy * dt; player.x = clamp(player.x + D.vx * dt, BOUNDS.x0, BOUNDS.x1); player.z = clamp(player.z + D.vz * dt, BOUNDS.z0, BOUNDS.z1); pushOut(player, 0.6, player.y); const g = groundY(player.x, player.z); player.eye = damp(player.eye, 0.75, 5, dt); D.roll = (D.roll || 0) + dt * 2.1 * D.spin; c.position.set(player.x, player.y + player.eye, player.z); c.rotation.set(lerp(P.pitch, 0.75, smooth(0, 0.8, t)), P.yaw, D.roll, 'YXZ'); PX.uPain.value = 0.9; PX.uBlur.value = 0.5;
    if (player.y <= g && D.vy < 0) { player.y = g; D.st = 'lie'; D.t = 0; G.slow = 1; D.side = Math.random() < 0.5 ? -1 : 1; D.yaw = P.yaw; D.pitch = 0.75; D.face = yawTo(turrets[D.i].x - player.x, turrets[D.i].z - player.z); G.shake = 1.1; PX.uLid.value = 1; for (let k = 0; k < 5; k++) smoke(player.x + rand(-1, 1), g + 0.1, player.z + rand(-1, 1), 1, 1.4, [0.09, 0.085, 0.08], 1.6, 0.8, 0, 0.6); SFX.hurt(); SFX.heart(); HUD.say(WHO.CAPT, pick(CALL)(), 1.9, 'loud'); G.onAid && G.onAid(0); callMedic(); }
    applyShake(c, dt); return;
  }
  const m = D.med, dx = m.x - player.x, dz = m.z - player.z, dist = Math.hypot(dx, dz); player.y = groundY(player.x, player.z); player.vx = player.vz = 0; if (D.st !== 'rise' && (D.hb = (D.hb || 0) - dt) < 0) { D.hb = 1; SFX.heart(); }
  if (D.st === 'lie') {
    // Kelopak mata terbuka pelan, menutup lagi sebentar, lalu terlihat medis berlari mendekat
    const lid = 1 - smooth(0.5, 1.5, t) * 0.78 + smooth(1.7, 2, t) * 0.7 - smooth(2.1, 2.9, t) * 0.88; PX.uLid.value = clamp(lid); PX.uBlur.value = 0.55 - 0.3 * smooth(1, 4, t); PX.uDesat.value = 0.7; PX.uPain.value = 0.45; player.eye = damp(player.eye, 0.36, 9, dt); D.roll = damp(D.roll > 3 ? D.roll - 6.283 : D.roll < -3 ? D.roll + 6.283 : D.roll, D.spin * 0.62, 6, dt);
    if (!D.arr) { if (moveTo(m, dt, 7.4) || dist < 1.35) D.arr = true; else if (t > (D.first ? 6 : 4.5)) { m.x = m.tx; m.z = m.tz; D.arr = true; } m.y = damp(m.y, groundY(m.x, m.z), 14, dt); } if (D.arr) { D.st = 'help'; D.t = 0; smoke(m.x, m.y + 0.1, m.z, 2, 0.8, [0.09, 0.085, 0.08], 1, 0.8, 0, 0.5); HUD.clearSay(); HUD.say(WHO.MED, HELP[D.talk][0](), 2.2, 'loud'); G.onAid && G.onAid(1); }
  } else if (D.st === 'help') {
    const T = HUD.film ? 8.2 : D.first ? 3.6 : 2.5; PX.uLid.value = damp(PX.uLid.value, 0.1 + 0.16 * Math.max(0, Math.sin(t * 2.2)), 5, dt); PX.uBlur.value = damp(PX.uBlur.value, 0.1, 1.2, dt); PX.uPain.value = damp(PX.uPain.value, 0.2, 1, dt); if (!D.shot && t > T * 0.55) { D.shot = true; SFX.inject(); PX.uBlur.value = 0.7; PX.uLid.value = 0; G.shake = 0.35; HUD.say(WHO.MED, HELP[D.talk][1](), 1.8, 'loud'); G.onAid && G.onAid(2); }
    if (D.shot) { PX.uDesat.value = damp(PX.uDesat.value, 0, 3, dt); } if (t > T) { D.st = 'rise'; D.t = 0; setMusic(0.5); }
  } else { const k = smooth(0, 1.25, t); player.eye = lerp(0.36, 1.02, k); D.roll = lerp(D.spin * 0.62, 0, k); PX.uLid.value = damp(PX.uLid.value, 0, 6, dt); PX.uBlur.value = damp(PX.uBlur.value, 0, 5, dt); PX.uPain.value = damp(PX.uPain.value, 0, 5, dt); PX.uDesat.value = damp(PX.uDesat.value, 0, 5, dt); m.crouch = damp(m.crouch, 0.35, 4, dt); const f = D.face - D.side * 1.25, gx = player.x - Math.sin(f) * 2.3 - m.x, gz = player.z - Math.cos(f) * 2.3 - m.z; m.x += gx * 2.6 * dt; m.z += gz * 2.6 * dt; m.y = groundY(m.x, m.z); }
  if (D.st !== 'lie') { m.run = damp(m.run, 0, 10, dt); if (D.st === 'help') m.crouch = damp(m.crouch, 1, 8, dt); m.yaw = angDamp(m.yaw, yawTo(-dx, -dz), 10, dt); m.lookT = D.st === 'help' ? -0.75 : -0.2; m.look = damp(m.look, m.lookT, 6, dt); m.aim = damp(m.aim, D.st === 'help' ? 0.85 + 0.15 * Math.sin(t * 9) : 0.3, 9, dt); }
  // Pandangan: turret di kejauhan dulu, lalu wajah medis, lalu kembali ke arah serangan
  const hy = m.y + 1.72 - 0.5 * m.crouch - (player.y + player.eye), yM = yawTo(dx, dz), pM = Math.atan2(hy, Math.max(0.6, dist)), w = D.st === 'lie' ? smooth(15, 5, dist) : 1; let ya = D.face, pi = 0.2; if (D.st !== 'rise') { ya = D.face + Math.atan2(Math.sin(yM - D.face), Math.cos(yM - D.face)) * lerp(0.35, 1, w); pi = lerp(0.2, pM, w); } else pi = 0.04;
  D.yaw = angDamp(D.yaw, ya, D.st === 'rise' ? 3.6 : 3, dt); D.pitch = damp(D.pitch, pi, 3.4, dt); c.position.set(player.x + Math.sin(t * 1.1) * 0.012, player.y + player.eye + Math.sin(t * 1.7) * 0.014, player.z); c.rotation.set(D.pitch, D.yaw, D.roll, 'YXZ'); c.fov = damp(c.fov, D.st === 'rise' ? 76 : 68, 3, dt); c.updateProjectionMatrix(); applyShake(c, dt); P.yaw = D.yaw; P.pitch = D.pitch;
  if (D.st === 'rise' && t > 1.35) endDown();
}
