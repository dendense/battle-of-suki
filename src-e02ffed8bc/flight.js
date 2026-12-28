// Gerak pesawat pendarat Garuda: terlontar dari AMBATROUS, turun ke pantai, datang sebagai bala bantuan, dan lepas landas lagi.
// Tiap pesawat punya angka sendiri (waktu lepas, tenaga dorong, arah belok, kemiringan), jadi tidak ada dua yang bergerak sama.
// Benih acaknya dipilih dengan menguji jalur lepas ke-12 pesawat: tidak ada yang saling menembus. Uji lagi kalau angkanya diubah.
// Semua gerak dihitung dari waktu, bukan ditumpuk per gambar, supaya tidak bergetar saat laju gambar naik turun.
import * as THREE from 'three';
import { G, clamp, lerp, rand, rng, smooth, damp, burstGlow } from './env.js';
import { groundY } from './world.js';
import { FX, smoke, sparks, flash } from './fx.js';
import { SFX } from './audio.js';

const V = new THREE.Vector3(), P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), r = rng(6909), R = (a, b) => a + (b - a) * r(), sgn = () => (r() < 0.5 ? -1 : 1);

/* ---------- Terlontar dari kapal induk ---------- */
// at: detik lepas (acak, bukan berurutan dari depan); kick: tenaga pelontar; light: jeda sampai mesin menyala; turn: arah belok
const REL = [4.4, 3.1, 5.35, 3.8, 3.45, 4.7, 6.3, 5.05, 4.05, 5.8, 4.95, 6.75];
export const LAUNCH = REL.map((at, i) => { const side = i % 2 ? 1 : -1; return { at, side, kick: R(15, 25), out: R(0.5, 4.2), fall: R(1.6, 3.6), light: R(0.85, 1.75), push: R(1.3, 3.4), turn: -side * R(-0.12, 0.75), dive: R(0.06, 0.34), roll: R(0.12, 0.36) * sgn(), nod: R(0.05, 0.2) * sgn(), yaw: R(0.02, 0.12) * sgn(), w: R(1.7, 3) }; });
// Letak relatif terhadap dudukannya, q detik setelah lepas. rot diisi pitch, yaw, roll
export function launchPose(p, q, pos, rot) {
  if (q <= 0) { const u = smooth(-0.42, -0.34, q); pos.set(0, -0.14 * u, 0); rot.set(0, 0, p.roll * 0.03 * u); return; } // pengunci terbuka: badan turun sejengkal
  const e = 1 - Math.exp(-1.7 * q), b = Math.max(0, q - p.light), f = p.push * b * b, h = p.turn * smooth(0, 3, b), m = h * 0.55, w = Math.exp(-0.95 * q), g = smooth(0, 0.25, q);
  pos.set(p.side * p.out * e - Math.sin(m) * f, -0.14 - p.kick / 1.7 * e - p.fall * q * q * 0.5 - Math.sin(p.dive) * f, -Math.cos(m) * f);
  rot.set(p.nod * w * Math.sin(p.w * q) - p.dive * smooth(0, 1.6, b), h + p.yaw * w * Math.sin(p.w * 0.7 * q), p.roll * w * Math.sin(p.w * q + 0.5) * g + p.roll * 0.03 * (1 - g) + p.turn * 1.1 * Math.sin(Math.PI * clamp(b / 3)));
}
// Kapal induk tersentak ke atas setiap kali melontarkan satu pesawat
export function recoil(t) { let y = 0; for (const p of LAUNCH) { const q = t - p.at; if (q > 0 && q < 2.5) y += 0.3 * Math.exp(-3 * q) * Math.sin(7 * q); } return y; }
const near = (x, y, z) => G.camera.position.distanceTo(V.set(x, y, z));
// Gas tekan putih menyembur dari satu titik
function jet(x, y, z, vx, vy, vz, n, s = 1) { for (let k = 0; k < n; k++) { const u = rand(0.35, 1), g = rand(0.72, 1); FX.alpha.add(x, y, z, vx * u + rand(-2, 2) * s, vy * u + rand(-2, 2) * s, vz * u + rand(-2, 2) * s, rand(0.5, 1.4), g * 0.92, g * 0.97, g * 1.06, 0.66, 0.35 * s, rand(2.4, 5) * s, 0, 2.6, 0); } }
// cx, cy, cz: titik dudukan di badan kapal induk. vz: laju kapal induk, ikut dibawa oleh gasnya
export function launch(s, t, dt, cx, cy, cz, vz) {
  const p = LAUNCH[s.i], q = t - p.at, g = s.g; launchPose(p, q, P0, g.rotation); g.rotation.order = 'YXZ'; g.position.set(cx + P0.x, cy + P0.y, cz + P0.z); const X = g.position.x, Y = g.position.y, Z = g.position.z;
  s.jet.value = q < p.light ? damp(s.jet.value, 0.04, 6, dt) : 1.1 + 1.5 * Math.exp(-3.4 * (q - p.light)) + 0.08 * Math.sin(t * 31 + s.i);
  if (q > -0.4 && !s.pop) { s.pop = 1; if (s.i === 1) SFX.clamp(); for (const o of [-4.6, 4.6]) for (const k of [-1.7, 1.7]) sparks(cx + k, cy + 4.6, cz + o, 7, 7, 9, 5, 1.6, 0.4); }
  if (q > 0 && s.pop === 1) { // pelontar menembak
    s.pop = 2; for (const o of [-4.6, 4.6]) for (const k of [-1, 1]) { jet(cx + k * 1.7, cy + 4.9, cz + o, k * 7, -21, vz, 15, 1.1); jet(cx + k * 2.2, cy + 5.2, cz + o, k * 18, -2, vz, 6, 0.9); sparks(cx + k * 1.7, cy + 4.6, cz + o, 9, 13, 9, 5, 1.6, -0.7); }
    flash(cx, cy + 2.6, cz, 0xffe2b8, 1500, 42, 0.2); if (near(cx, cy, cz) < 90) burstGlow(V.set(cx, cy + 4.4, cz), 0xffd0a0, 0.15, 3, 0.2); SFX.eject(cx, cy, cz); G.shake = Math.max(G.shake, 0.62 * clamp(1.3 - near(cx, cy, cz) / 62));
  }
  if (q > 0 && q < 0.75 && Math.random() < dt * 70) jet(X + rand(-1.4, 1.4), Y + 4.3, Z + rand(-5, 5), 0, 5, vz, 1, 0.8); // sisa gas terseret di punggungnya
  // Pendorong kecil di sudut badan menahan gulingan sebelum mesin menyala
  if (q > 0.22 && q < p.light + 0.3 && Math.random() < dt * 26) { const a = g.rotation.z > 0 ? 1 : -1, o = Math.random() < 0.5 ? -6 : 6; for (let k = 0; k < 4; k++) FX.add.add(X + a * 3, Y + 3, Z + o, a * rand(5, 10), rand(2, 7), vz + rand(-1, 1), rand(0.1, 0.26), 1.2, 1.6, 2.2, 0.8, 0.12, rand(0.7, 1.3), 0, 2, 1); }
  if (q > p.light && s.pop === 2) { s.pop = 3; flash(X, Y - 1, Z, 0x7cc4ff, 1500, 50, 0.28); if (near(X, Y, Z) < 80) burstGlow(V.set(X, Y, Z), 0x6cbcff, 0.2, 3, 0.35); for (const a of [-1, 1]) for (const o of [-4.4, 4.9]) for (let k = 0; k < 5; k++) FX.add.add(X + a * 4.9, Y + 1, Z + o, rand(-2, 2), -rand(8, 26), vz + rand(-2, 2), rand(0.16, 0.4), 1.2, 2.6, 5, 1, 0.5, 1.7, 0, 2.4, 1); }
}

/* ---------- Turun ke pantai ---------- */
// Roda menekan pasir lalu badan naik lagi satu kali. Dimulai dari nol supaya sambungannya mulus
export const settle = (q, a = 0.13, w = 8) => (q <= 0 ? 0 : -a * Math.exp(-3.4 * q) * Math.sin(w * q));
const TD = [10.7, 11.9, 9.9, 11.6, 10.4, 11.2, 12, 9.6, 11.4, 10.1, 11.8, 10.9]; // detik menyentuh pasir; pesawat kita (5) di 11,2
const FALL = TD.map((at, i) => ({ at, me: i === 5, far: R(210, 330), x0: R(10, 34) * sgn(), h: R(430, 640), pw: R(1.6, 2), sway: R(2.5, 6), w: R(0.7, 1.15), ph: R(0, 6.28), yaw: R(0.08, 0.3) * sgn(), nose: R(0.05, 0.11) }));
export const LAND_ME = TD[5];
export function descend(s, t) {
  const p = FALL[s.i], k = clamp(t / p.at), u = 1 - k, g = s.g, q = t - p.at, h = s.home, a = p.w * t + p.ph, e = smooth(1, 0.8, k), x0 = p.me ? 0 : p.x0, far = p.me ? 260 : p.far;
  g.rotation.order = 'YXZ'; g.position.set(h.x + x0 * u ** 1.6 + p.sway * Math.sin(a) * u, h.y + p.h * u ** p.pw + settle(q), h.z + far * u ** 1.15);
  g.rotation.set(0.04 * u + p.nose * smooth(0.62, 0.84, k) * smooth(1, 0.88, k) + settle(q, 0.012, 7), s.yaw + (p.me ? 0.05 : p.yaw) * u ** 0.8, (0.045 * Math.cos(a) + 0.018 * Math.sin(2.3 * a + 1)) * e + settle(q, 0.011 * Math.sign(x0 || 1), 6));
  s.jet.value = q < 0 ? 1 + 0.55 * smooth(0.68, 0.95, k) : 0.02 + 1.5 * Math.exp(-2.6 * q);
}
// Pintu depan: jatuh makin cepat, membentur pasir, memantul sekali. t dihitung sejak hidroliknya lepas
export function rampFall(t, dur = 2.4) { const u = clamp(t / dur), q = t - dur; return u < 1 ? u * u * (1.7 - 0.7 * u) : 1 - 0.045 * Math.exp(-5 * q) * Math.abs(Math.sin(8 * q)); }

/* ---------- Bala bantuan ---------- */
// Tiap kedatangan mendapat arah, jarak, tinggi, liukan, dan arah hidung sendiri
export function planApproach(s) {
  for (let k = 0; k < 8; k++) { Object.assign(s, { hd: k < 7 ? rand(0.12, 0.8) * (Math.random() < 0.5 ? -1 : 1) : 0, far: rand(200, 290), alt: rand(88, 150), pw: rand(1.5, 1.95), pe: rand(1.7, 2.2), wv: rand(5, 20) * (Math.random() < 0.5 ? -1 : 1), yw: rand(-0.34, 0.34), nose: rand(0.07, 0.15), turn: (Math.random() < 0.5 ? -1 : 1) * rand(1.9, 3.7), hop: rand(0.7, 1.5) }); let ok = true; for (const u of [0.15, 0.3, 0.5, 0.7]) { approachPos(s, u, P0); if (Math.abs(P0.x) > 175 || P0.y < groundY(P0.x, P0.z) + 9) ok = false; } if (ok) return; }
}
export function approachPos(s, k, out) {
  const u = 1 - k, d = s.far * u ** s.pe, w = s.wv * Math.sin(Math.PI * 1.35 * u) * u, c = Math.cos(s.hd), n = Math.sin(s.hd); return out.set(s.x + n * d + c * w, s.y + s.alt * u ** s.pw, s.z + c * d - n * w);
}
const head = (s, k) => { approachPos(s, k, P0); approachPos(s, k + 0.02, P1); return Math.atan2(P0.x - P1.x, P0.z - P1.z); };
export function approach(s, k) {
  const g = s.g, a = head(s, Math.min(k, 0.93)), b = head(s, Math.min(k, 0.93) + 0.03), f = smooth(0.62, 0.95, k), e = smooth(1, 0.86, k); approachPos(s, k, g.position);
  g.rotation.set(s.nose * smooth(0.42, 0.78, k) * e - 0.09 * (1 - k) * e, lerp(a, s.yw, f), (clamp((b - a) * 5.5, -0.5, 0.5) * (1 - f) + (s.yw - a) * 0.5 * Math.sin(Math.PI * f) + Math.sin(s.t * 1.3 + s.i) * 0.035) * e, 'YXZ');
}
export function landed(s, q) { s.g.position.set(s.x, s.y + settle(q, 0.15), s.z); s.g.rotation.set(settle(q, 0.016, 7), s.yw, settle(q, 0.02 * Math.sign(s.turn), 6), 'YXZ'); }
// Naik tegak, memutar hidung ke laut sambil miring, lalu melesat
export function depart(s, t, dt) {
  const g = s.g, k = clamp((t - s.hop) / 3.2), y = s.yw + s.turn * smooth(0, 1, k), v = 11 * Math.max(0, t - s.hop - 0.3) ** 1.35; if (t <= dt * 1.5) g.position.set(s.x, s.y, s.z);
  g.position.x -= Math.sin(y) * v * dt; g.position.z -= Math.cos(y) * v * dt; g.position.y = s.y + t * t * 2.7; g.rotation.set(0.1 * smooth(0.3, 1.2, t) - 0.3 * smooth(s.hop + 0.8, s.hop + 2.6, t), y, Math.sign(s.turn) * 0.42 * Math.sin(Math.PI * k), 'YXZ');
}
