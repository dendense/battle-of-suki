// Frustum culling per benda: three hanya memeriksa satu mesh utuh, padahal satu mesh instanced berisi ratusan orang atau batu yang tersebar di seluruh pantai.
// Tiap gambar, instance yang terlihat (langsung atau lewat pantulan) ditaruh di depan, lalu yang hanya bayangannya terlihat. Umpan warna memakai bagian depan saja, umpan bayangan memakai semuanya.
import * as THREE from 'three';
import { G, U } from './env.js';
import { MIR } from './mirror.js';

export const CULL = { on: true, seen: 0, shade: 0, all: 0, far: 0 };
const F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Vector3(), A = new THREE.Vector3(), pl = new Float64Array(24), jobs = []; let mir = false, h2 = 0;
const inside = (x, y, z, r) => { for (let k = 0; k < 24; k += 4) if (pl[k] * x + pl[k + 1] * y + pl[k + 2] * z + pl[k + 3] < -r) return false; return true; };
// Bola di (x,y,z) masuk pandangan kamera, atau bayangan cerminnya di genangan masuk pandangan
export const seen = (x, y, z, r) => !CULL.on || inside(x, y, z, r) || (mir && inside(x, h2 - y, z, r + 0.6));
// Bola berada di kolom yang dipotret peta bayangan bulan (42 m ke tiap sisi, diagonalnya 60 m)
export const shades = (x, y, z, r) => { if (!CULL.on) return true; const dx = x - S.x, dy = y - S.y, dz = z - S.z, t = dx * A.x + dy * A.y + dz * A.z, q = 60 + r; return dx * dx + dy * dy + dz * dz - t * t < q * q; };
export const onCull = (f) => jobs.push(f);
export function cullFrame() {
  const c = G.camera, m = G.moon; c.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); F.planes.forEach((p, k) => { pl[k * 4] = p.normal.x; pl[k * 4 + 1] = p.normal.y; pl[k * 4 + 2] = p.normal.z; pl[k * 4 + 3] = p.constant; });
  mir = MIR.on && U.uAlt.value < 0.5; h2 = 2 * MIR.h; S.copy(m.position); A.copy(m.target.position).sub(S).normalize(); CULL.seen = CULL.shade = CULL.all = 0;
  // Yang sudah tertelan kabut tidak perlu digambar. Jaraknya ikut melebar saat kabut menipis atau kamera naik
  CULL.far = 6 / Math.max(0.004, U.uFogA.value) * (1 + Math.max(0, c.position.y - 8) * 0.05); for (const f of jobs) f();
}
// Jumlah instance yang digambar dibedakan untuk umpan warna dan umpan bayangan
export function twoCounts(mesh, set) { const q = { seen: 0, all: 0 }; mesh.frustumCulled = false; mesh.onBeforeRender = () => set(q.seen); mesh.onBeforeShadow = () => set(q.all); return q; }
// InstancedMesh yang isinya diam (batu, rintangan, puing). max = jarak gambar terjauh untuk benda kecil
export function cullStatic(im, max = 1e9) {
  const N = im.count, src = im.instanceMatrix.array.slice(), dst = im.instanceMatrix.array, B = new Float32Array(N * 4), m = new THREE.Matrix4(), v = new THREE.Vector3(), g = im.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  for (let k = 0; k < N; k++) { m.fromArray(src, k * 16); v.copy(g.boundingSphere.center).applyMatrix4(m); B.set([v.x, v.y, v.z, g.boundingSphere.radius * m.getMaxScaleOnAxis()], k * 4); }
  const q = twoCounts(im, (n) => { im.count = n; }), now = new Int32Array(N).fill(-1), next = new Int32Array(N), rest = new Int32Array(N); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  onCull(() => {
    const c = G.camera.position, far = Math.min(max, CULL.far); let n = 0, s = 0; CULL.all += N;
    if (U.uAlt.value < 0.5) for (let k = 0; k < N; k++) { const i = k * 4, x = B[i], y = B[i + 1], z = B[i + 2], r = B[i + 3], f = far + r; if (CULL.on && (x - c.x) ** 2 + (z - c.z) ** 2 > f * f) continue; if (seen(x, y, z, r)) next[n++] = k; else if (im.castShadow && shades(x, y, z, r)) rest[s++] = k; }
    q.seen = n; for (let k = 0; k < s; k++) next[n++] = rest[k]; q.all = n; im.visible = n > 0; CULL.seen += q.seen; CULL.shade += s;
    // Matriks hanya dikirim ulang ke GPU kalau urutannya berubah
    let a = n, b = -1; for (let k = 0; k < n; k++) if (now[k] !== next[k]) { const o = next[k]; now[k] = o; if (k < a) a = k; b = k; for (let j = 0; j < 16; j++) dst[k * 16 + j] = src[o * 16 + j]; }
    if (b >= 0) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(a * 16, (b - a + 1) * 16); im.instanceMatrix.needsUpdate = true; }
  }); return im;
}
