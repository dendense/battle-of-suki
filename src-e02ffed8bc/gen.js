// Pembangkit puing medan perang: semua bentuk disusun aturan berbenih (pohon hangus bercabang, tumpukan karung, rongsokan, tiang kayu), lalu disebar menurut kerapatan noise.
// Tidak punya tabrakan dan tingginya rendah di daerah yang dilalui orang, jadi jalur dan perlindungan tidak berubah.
import * as THREE from 'three';
import { panelMat, clamp, lerp, rng } from './env.js';
import { Builder } from './geo.js';
import { cullStatic } from './cull.js';
import { mobile } from './screen.js';

const D = new THREE.Vector3(), X = new THREE.Vector3(), Q = new THREE.Quaternion();
// Pohon hangus: tiap ruas membelok sedikit lalu bercabang dua atau tiga; cabang makin pendek dan makin kurus
function tree(seed) {
  const r = rng(seed), b = new Builder(), C = [0x15120f, 0x1c1815, 0x100e0d];
  const grow = (p, d, len, rad, lv) => {
    const n = lv ? 2 : 3; let a = p, dir = d.clone(); for (let k = 0; k < n; k++) { dir.add(X.set(r() - 0.5, r() * 0.25, r() - 0.5).multiplyScalar(lv ? 0.7 : 0.35)).normalize(); const e = a.clone().addScaledVector(dir, len / n), q = rad * (1 - 0.22 * (k + 1)); b.limb(a.toArray(), e.toArray(), rad * (1 - 0.22 * k), q, { color: C[(r() * 3) | 0], seg: lv > 1 ? 3 : 5 - Math.min(1, lv) }); a = e; }
    if (lv > 2 || r() < 0.12 * lv) return; const m = 2 + (r() < 0.45 ? 1 : 0), o = r() * 6.283; for (let k = 0; k < m; k++) { const t = o + k * 6.283 / m; D.set(Math.cos(t), 0.55 + r() * 0.5, Math.sin(t)).normalize(); grow(a, dir.clone().lerp(D, 0.55 + r() * 0.25).normalize(), len * lerp(0.5, 0.74, r()), rad * 0.42, lv + 1); }
  }; grow(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0, 1, 0), lerp(1.8, 2.8, r()), lerp(0.16, 0.24, r()), 0); for (let k = 0; k < 4; k++) { const t = r() * 6.283; b.limb([0, 0.15, 0], [Math.cos(t) * 0.7, -0.2, Math.sin(t) * 0.7], 0.11, 0.04, { color: C[0], seg: 4 }); } return b.build();
}
// Karung pasir: baris yang saling mengunci, makin ke atas makin banyak yang hilang
function bags(seed) {
  const r = rng(seed), b = new Builder().set({ bevel: 0.1 }), n = 3 + (r() * 3 | 0), bow = lerp(-0.25, 0.25, r()); for (let row = 0; row < 3; row++) for (let k = 0; k < n; k++) { if (r() < row * 0.34) continue; const u = k - (n - 1) / 2 + (row % 2) * 0.5; b.box(lerp(0.5, 0.58, r()), 0.17, 0.3, { pos: [u * 0.54, 0.05 + row * 0.15, bow * u * u * 0.4 + (r() - 0.5) * 0.06], rot: [(r() - 0.5) * 0.2, -bow * u * 0.8 + (r() - 0.5) * 0.25, (r() - 0.5) * 0.16], color: [0x3b3527, 0x322d22, 0x443c2c][(r() * 3) | 0] }); }
  for (let k = 0; k < 2; k++) b.box(0.52, 0.13, 0.3, { pos: [(r() - 0.5) * n * 0.6, 0.02, 0.35 + r() * 0.35], rot: [0, r() * 3, 0.1], color: 0x2c281e }); return b.build();
}
// Rongsokan: pelat penyok, pipa, dan besi beton yang mencuat
function scrap(seed) {
  const r = rng(seed), b = new Builder().set({ bevel: 0.02 }), P = [0x2c2f31, 0x3a2f28, 0x35393c, 0x241d19]; for (let k = 0, n = 3 + (r() * 3 | 0); k < n; k++) b.box(lerp(0.4, 1.3, r()), 0.05, lerp(0.3, 0.8, r()), { pos: [(r() - 0.5) * 1.3, 0.05 + r() * 0.2, (r() - 0.5) * 1.1], rot: [(r() - 0.5) * 1.1, r() * 6, (r() - 0.5) * 0.9], color: P[(r() * 4) | 0] });
  for (let k = 0; k < 5; k++) { let x = (r() - 0.5) * 0.8, y = 0, z = (r() - 0.5) * 0.8, a = r() * 6.283; for (let j = 0; j < 3; j++) { const s = lerp(0.16, 0.34, r()), x1 = x + Math.cos(a) * s * (0.3 + j * 0.4), y1 = y + s * (1.05 - j * 0.45), z1 = z + Math.sin(a) * s * (0.3 + j * 0.4); b.limb([x, y, z], [x1, y1, z1], 0.013, 0.013, { color: 0x4a3426, seg: 4 }); x = x1; y = y1; z = z1; a += (r() - 0.5) * 1.2; } }
  b.cyl(0.09, 0.09, lerp(0.7, 1.4, r()), 9, { pos: [(r() - 0.5), 0.09, (r() - 0.5)], rot: [1.57, 0, r() * 6], color: 0x2a2d2f, open: true }); return b.build();
}
// Sisa tiang pancang kayu di garis air dan parit
function stakes(seed) { const r = rng(seed), b = new Builder().set({ bevel: 0.015 }); for (let k = 0, n = 3 + (r() * 3 | 0); k < n; k++) { const h = lerp(0.35, 1.05, r() * r()); b.box(0.14, h + 0.5, 0.14, { pos: [k * 0.55 - n * 0.27, h / 2 - 0.25, (r() - 0.5) * 0.3], rot: [(r() - 0.5) * 0.4, r(), (r() - 0.5) * 0.4], color: [0x241d16, 0x2e251b, 0x1a1511][(r() * 3) | 0] }); } b.box(1.6, 0.06, 0.18, { pos: [0.1, 0.1, 0.32], rot: [0, 0.35, 0.05], color: 0x2a2118 }); return b.build(); }

// where = { groundY, groundN, routeD, noise, rocks, turrets }
export function buildDebris(scene, { groundY, groundN, routeD, noise, rocks, turrets, z0, z1 }) {
  const wood = panelMat({ scale: 2.2, rough: 0.85, metal: 0.02, key: 'gen' }), iron = panelMat({ scale: 1.6, rough: 0.55, metal: 0.55, key: 'gen' }), K = mobile ? 0.4 : 1, N = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q2 = new THREE.Quaternion(), s3 = new THREE.Vector3(), taken = new Map(), r = rng(6969);
  const key = (x, z) => (x / 6 | 0) * 4096 + (z / 6 | 0), out = { n: 0 }; const grid = new Map(); for (const b of rocks) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = key(b.x + i * 6, b.z + j * 6); (grid.get(k) || grid.set(k, []).get(k)).push(b); }
  // ok(x, z) menyaring tempat; noise membuat puing bergerombol dan menyisakan tanah kosong
  const spread = (make, V, mat, want, ok, tall, size, max) => {
    const L = Array.from({ length: V }, () => []); let n = 0; for (let t = 0; t < want * 30 && n < want; t++) {
      const x = lerp(-158, 158, r()), z = lerp(z0, z1, r()); if (!ok(x, z) || noise(x * 0.035 + 11, z * 0.035 + V * 7) < 0.46 || routeD(x, z) < tall || turrets.some((q) => Math.hypot(q.x - x, q.z - z) < 28)) continue; const c = key(x, z); if (taken.has(c) || (grid.get(c) || []).some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.9)) continue;
      groundN(x, z, N); if (N.y < 0.86) continue; taken.set(c, 1); Q.setFromUnitVectors(up, N.lerp(up, 0.4).normalize()).multiply(q2.setFromAxisAngle(up, r() * 6.283)); const s = lerp(size[0], size[1], r()); L[n++ % V].push(m.compose(D.set(x, groundY(x, z), z), Q, s3.setScalar(s)).clone()); }
    L.forEach((list, v) => { if (!list.length) return; const im = new THREE.InstancedMesh(make(400 + v * 13), mat, list.length); list.forEach((w, k) => im.setMatrixAt(k, w)); im.castShadow = !mobile; im.receiveShadow = true; scene.add(im); cullStatic(im, max); out.n += list.length; });
  };
  spread(tree, mobile ? 2 : 4, wood, 90 * K, (x, z) => z < 120 && Math.abs(x) > 46, 14, [0.8, 1.7], 1e9);
  spread(scrap, 3, iron, 170 * K, (x, z) => z < 176, 5, [0.7, 1.25], 130); spread(bags, 3, wood, 110 * K, (x, z) => z < 150, 5, [0.9, 1.1], 150); spread(stakes, 2, wood, 70 * K, (x, z) => z > 128 || noise(x * 0.02, z * 0.02) > 0.62, 4.6, [0.8, 1.2], 140); return out;
}
