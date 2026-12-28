// Kuantisasi mesh: atribut titik disimpan dalam 8 dan 16 bit, bukan 32 bit, supaya memori dan lalu lintas ke GPU mengecil tanpa beda yang terlihat.
import * as THREE from 'three';

export const QUANT = { before: 0, after: 0, geos: 0 }; // ukuran atribut dalam byte, untuk laporan
const H = THREE.DataUtils.toHalfFloat, bytes = (g) => { const s = new Set(); let n = g.index ? g.index.array.byteLength : 0; for (const k in g.attributes) { const a = g.attributes[k].array; if (!s.has(a.buffer)) { s.add(a.buffer); n += a.byteLength; } } return n; };
const known = new Set(); // penyangga yang dipakai bersama hanya dihitung sekali
export const note = (before, g) => { QUANT.before += before; for (const a of [g.index, ...Object.values(g.attributes)]) if (a && !known.has(a.array)) { known.add(a.array); QUANT.after += a.array.byteLength; } QUANT.geos++; return g; };
// Empat jalur 16 bit per titik (half float): tiga dari atribut a, satu dari atribut b
function four(g, a, b, na, nb) { const n = a.count, q = new THREE.InterleavedBuffer(new Uint16Array(n * 4), 4); q.isFloat16BufferAttribute = true; for (let k = 0; k < n; k++) { q.array[k * 4] = H(a.getX(k)); q.array[k * 4 + 1] = H(a.getY(k)); q.array[k * 4 + 2] = H(a.getZ(k)); q.array[k * 4 + 3] = b ? H(b.getX(k)) : 0; } g.setAttribute(na, new THREE.InterleavedBufferAttribute(q, 3, 0)); if (b) g.setAttribute(nb, new THREE.InterleavedBufferAttribute(q, 1, 3)); }
// Posisi memakai half float hanya untuk model kecil (galat di bawah 2 mm). Model besar tetap 32 bit supaya pelat yang bertumpuk tidak berkelip.
// Normal menjadi 8 bit dengan aSoft di jalur keempat; warna dan pendar menjadi half float karena warna gelap pecah kalau hanya 8 bit.
export function pack(g, from = 0) {
  const A = g.attributes, P = A.position, N = A.normal, S = A.aSoft, B = A.aBone, n = P.count, old = from || bytes(g); g.computeBoundingBox(); g.computeBoundingSphere(); const small = g.boundingSphere.center.length() + g.boundingSphere.radius < 4.2;
  let bone = false; if (B) for (let k = 0; k < n && !bone; k++) bone = B.getX(k) !== 0;
  if (small) four(g, P, bone ? B : null, 'position', 'aBone'); if (B && !bone) g.deleteAttribute('aBone');
  const q = new THREE.InterleavedBuffer(new Int8Array(n * 4), 4), r = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127); for (let k = 0; k < n; k++) { q.array[k * 4] = r(N.getX(k)); q.array[k * 4 + 1] = r(N.getY(k)); q.array[k * 4 + 2] = r(N.getZ(k)); q.array[k * 4 + 3] = S ? r(S.getX(k)) : 0; }
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(q, 3, 0, true)); if (S) g.setAttribute('aSoft', new THREE.InterleavedBufferAttribute(q, 1, 3, true));
  if (A.color) four(g, A.color, A.aEmis, 'color', 'aEmis'); return note(old, g);
}
