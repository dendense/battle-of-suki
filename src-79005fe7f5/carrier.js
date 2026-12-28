// Kapal induk Garuda: badan bersudut, anjungan, sayap radiator, mesin, dudukan kapal pendarat, dan palka roket di dagu.
// Haluan menghadap -Z. Titik nol berada di tengah dek dudukan, jadi dockPos() di ships.js tetap berlaku.
import * as THREE from 'three';
import { panelMat, fxMat, fogify, lerp, rng } from './env.js';
import { Builder } from './geo.js';

export const BAY = { y: 3.7, z: -79 }; // tempat rudal di dalam palka
const engine = { value: 1 };
// Penampang badan: setengah lebar, bawah, atas, serongan bawah, serongan atas, kedalaman palka
const S = [
  [-118, 1.2, 7.2, 9.4, 0.4, 0.5, 0], [-108, 5.2, 4.6, 11.6, 1.6, 2, 0], [-96, 9, 1.6, 14, 2.6, 3.4, 0], [-92.01, 9.8, 1.1, 14.8, 2.8, 3.8, 0], [-92, 9.8, 1.1, 14.8, 2.8, 3.8, 6],
  [-66, 12.6, 1.1, 16.6, 3, 5, 6], [-65.99, 12.6, 1.1, 16.6, 3, 5, 0], [-61, 13, 1.1, 16.8, 3, 5, 0], [-60.9, 13.1, 4.8, 16.8, 0.8, 5, 0], [60, 14.2, 4.8, 17.4, 0.8, 5, 0],
  [60.1, 14.2, 0.6, 17.4, 3.4, 5, 0], [90, 12.6, 0.6, 16.6, 3.6, 5, 0], [99, 10.4, 2.4, 14.6, 3, 4, 0]];
const ring = ([z, w, yb, yt, cb, ct, nd]) => { const n = Math.min(2.7, (w - cb) * 0.6); return [[w - cb, yb], [w, yb + cb * 0.8], [w, yt - ct * 0.55], [w - ct, yt], [ct - w, yt], [-w, yt - ct * 0.55], [-w, yb + cb * 0.8], [cb - w, yb], [-n, yb], [-n, yb + nd], [n, yb + nd], [n, yb]].map(([x, y]) => [x, y, z]); };
const at = (z, k) => { for (let i = 1; i < S.length; i++) if (z <= S[i][0]) return lerp(S[i - 1][k], S[i][k], (z - S[i - 1][0]) / (S[i][0] - S[i - 1][0])); return S[S.length - 1][k]; };
const HW = (z) => at(z, 1), TOP = (z) => at(z, 3);
const block = (z0, w0, h0, z1, w1, h1, y, c) => [[z0, w0, h0], [z1, w1, h1]].map(([z, w, h]) => [[w, y, z], [w, y + h - c, z], [w - c, y + h, z], [c - w, y + h, z], [-w, y + h - c, z], [-w, y, z]]);

function hull() {
  const b = new Builder().set({ color: 0x4a535b, bevel: 0 }), r = rng(21), D = 0x23282c, M = 0x39424a, L = 0x5b666f, WARM = 0xffd6a0;
  b.loft(S.map(ring), {});
  // Lunas tempat kapal pendarat bergantung, dengan garis lampu kerja
  b.box(1.5, 5, 118, { pos: [0, 2.6, 0], color: M }); for (const s of [-1, 1]) b.box(0.08, 0.08, 114, { pos: [s * 0.8, 1.3, 0], color: 0xffc070, emis: 2.2 });
  // Punggung kapal dan anjungan
  b.loft([[-84, 1.6, 0.8], [-70, 4.6, 2.6], [22, 5.6, 3.2], [80, 5.8, 3], [92, 3.6, 1]].map(([z, w, h]) => { const y = TOP(z) - 0.4; return [[w, y, z], [w, y + h * 0.6, z], [w - 1.2, y + h, z], [1.2 - w, y + h, z], [-w, y + h * 0.6, z], [-w, y, z]]; }), { color: 0x424b52 });
  b.loft([[26, 2.6, 2], [35, 4.6, 8.4], [60, 5, 9], [72, 3.4, 3.4]].map(([z, w, h]) => [[w + 0.8, 19.6, z], [w, 19.6 + h * 0.75, z], [w - 0.9, 19.6 + h, z], [0.9 - w, 19.6 + h, z], [-w, 19.6 + h * 0.75, z], [-w - 0.8, 19.6, z]]), { color: 0x525d66 });
  b.loft(block(33.5, 5.8, 2.2, 45, 7, 2.8, 28, 0.7), { color: M }).loft(block(46, 3, 3.4, 55, 2.4, 2.6, 28.4, 0.8), { color: L });
  b.box(11.2, 0.42, 0.16, { pos: [0, 29.1, 33.45], color: 0x9fe2ff, emis: 2.6 }); for (const s of [-1, 1]) { for (let k = 0; k < 6; k++) b.box(0.14, 0.4, 1.1, { pos: [s * (5.98 + k * 0.17), 29.1, 35 + k * 1.6], color: 0x9fe2ff, emis: 1.9 }); for (let y = 0; y < 3; y++) for (let k = 0; k < 11; k++) if (r() > 0.3) b.box(0.12, 0.2, 0.55, { pos: [s * (5.02 + 0.1 * (2 - y)), 21.4 + y * 1.5, 38 + k * 1.9], color: WARM, emis: 2.2 }); }
  b.cyl(0.55, 0.28, 11, 8, { pos: [0, 36, 50], color: M }).box(7, 0.18, 0.3, { pos: [0, 37, 50], color: L }).box(4.4, 0.16, 0.3, { pos: [0, 39.4, 50], color: L }).box(0.5, 1.3, 5.4, { pos: [0, 34, 48], color: D }).lathe([[0.01, 0], [1.5, 0.25], [2.4, 1]], 18, { pos: [2.6, 32, 56], rot: [-0.9, 0, -0.5], color: 0x7c868d }); for (const [x, y] of [[0, 41.6], [3.5, 37.3], [-3.5, 37.3]]) b.sph(0.2, 6, 5, { pos: [x, y, 50], color: 0xff3018, emis: 8 });
  // Tabung peluncur tegak di punggung, menara senjata kecil, dan kubah sensor
  for (let k = 0; k < 13; k++) for (const s of [-1, 1]) { const z = -62 + k * 5.6, y = TOP(z) - 0.4 + lerp(2.6, 3.2, (z + 70) / 92); b.box(3.3, 0.34, 4.2, { pos: [s * 2, y, z], color: k % 3 ? M : 0x4d565d }).cyl(1.25, 1.25, 0.5, 12, { pos: [s * 2, y + 0.1, z], color: D }); }
  for (const s of [-1, 1]) for (const z of [-46, -8, 26]) { const x = s * 7.6, y = TOP(z); b.cyl(1.7, 1.5, 0.9, 12, { pos: [x, y + 0.4, z], color: D }).loft(block(z - 1.7, 1, 1, z + 1.6, 1.3, 1.5, y + 0.8, 0.3).map((q) => q.map(([a, c, d]) => [a + x, c, d])), { color: L }); for (const o of [-0.45, 0.45]) b.limb([x + o, y + 1.4, z - 1.4], [x + o, y + 1.9, z - 6.4], 0.17, 0.12, { color: D, seg: 6 }); }
  for (const s of [-1, 1]) b.sph(1.5, 14, 9, { pos: [s * 6.6, TOP(-72) - 0.3, -72], color: 0x6a747b }).sph(1.1, 12, 8, { pos: [s * 8, TOP(70), 74], color: 0x6a747b });
  for (const s of [-1, 1]) {
    // Parit layanan di lambung: pipa, kotak mesin, dan dua baris jendela kecil
    b.box(0.5, 2.6, 118, { pos: [s * 13.52, 9.7, 0], rot: [0, s * 0.0091, 0], color: 0x15191c });
    for (let k = 0; k < 58; k++) { const z = lerp(-58, 58, r()), h = lerp(0.4, 1.7, r()); b.box(lerp(0.3, 0.9, r()), h, lerp(0.8, 4.4, r()), { pos: [s * (HW(z) + 0.1), lerp(8.7, 10.8, r()), z], color: [0x2b3136, 0x3a4249, 0x4b555c, 0x1d2124][(r() * 4) | 0] }); }
    for (const y of [8.9, 10.5]) b.cyl(0.13, 0.13, 116, 6, { pos: [s * 13.85, y, 0], rot: [Math.PI / 2, 0, -s * 0.0091], color: 0x6a5a48 });
    for (const y of [9.35, 10.05]) for (let k = 0; k < 60; k++) if (Math.sin(k * 0.55 + y * 3) + r() * 1.3 > 0.45) { const z = -57 + k * 1.93; b.box(0.1, 0.2, 0.5, { pos: [s * (HW(z) + 0.24), y, z], color: r() > 0.12 ? WARM : 0x9fe2ff, emis: 2.4 }); }
    // Sabuk zirah berruas, seirama dengan enam dudukan
    for (let k = 0; k < 6; k++) { const z = (k - 2.5) * 20; for (const [y, h] of [[6.7, 2.4], [12.8, 2.6]]) b.box(0.8, h, 17.6, { pos: [s * (HW(z) + 0.12), y, z], rot: [0, s * 0.0091, 0], bevel: 0.12, color: k % 2 ? 0x505b63 : 0x47515a }); }
    for (const [z, l] of [[-103, 9], [-88, 12], [74, 20]]) { const w = Math.atan2(HW(z + 3) - HW(z - 3), 6); b.box(0.6, 3.2, l, { pos: [s * (HW(z) + 0.05), 9.4, z], rot: [0, s * w, 0], bevel: 0.1, color: 0x55616a }); }
    for (let k = 0; k < 14; k++) if (r() > 0.25) { const z = -88 + k * 1.7; b.box(0.1, 0.2, 0.5, { pos: [s * (HW(z) + 0.05), 12, z], color: WARM, emis: 1.5 }); }
    // Sayap radiator menyapu ke belakang
    const W = [[12.5, 26, 74, 10.6, 3.2], [31, 47, 84, 13.4, 1.9], [54, 74, 96, 17.6, 0.7]], sec = ([x, z0, z1, y, t]) => [[z0, 0], [z0 + (z1 - z0) * 0.16, 0.5], [z1 - (z1 - z0) * 0.1, 0.42], [z1, 0], [z1 - (z1 - z0) * 0.1, -0.42], [z0 + (z1 - z0) * 0.16, -0.5]].map(([z, h]) => [s * x, y + h * t, z]);
    b.loft(W.map(sec), { color: 0x3f484f });
    for (let i = 0; i < 2; i++) for (let k = 0; k < 7; k++) for (const u of [-1, 1]) { const f = 0.24 + k * 0.1, [A, B] = [W[i], W[i + 1]], p = (q, m) => [s * q[0], q[3] + u * q[4] * 0.47, lerp(q[1], q[2], f)], a = p(A), c = p(B); b.limb([lerp(a[0], c[0], 0.08), lerp(a[1], c[1], 0.08), lerp(a[2], c[2], 0.08)], [lerp(a[0], c[0], 0.95), lerp(a[1], c[1], 0.95), lerp(a[2], c[2], 0.95)], 0.13, 0.1, { seg: 4, color: 0xff5a1c, emis: 0.85 }); }
    b.box(0.5, 0.5, 23, { pos: [s * 54, 17.6, 85], color: D }).box(0.6, 0.6, 0.9, { pos: [s * 54.2, 17.6, 74], color: s < 0 ? 0xff2010 : 0x20ff70, emis: 9 }).loft([[74, 0.3], [97, 0.3]].map(([z, t], i) => [[t, 17.6, z + 2], [t, 24 - i * 1.5, z + (i ? 1 : 12)], [-t, 24 - i * 1.5, z + (i ? 1 : 12)], [-t, 17.6, z + 2]].map(([x, y, q]) => [x + s * 54, y, q])), { color: M });
    // Rumah mesin di bawah sayap
    const n = { pos: [s * 23, 9.2, 72], rot: [Math.PI / 2, 0, 0] };
    b.lathe([[2.3, -25], [3.7, -21], [4.2, -10], [4.2, 9], [3.5, 18], [3, 21]], 22, { ...n, color: 0x4b555d }).torus(4.25, 0.3, 6, 26, { pos: [s * 23, 9.2, 64], color: D }).torus(4.25, 0.3, 6, 26, { pos: [s * 23, 9.2, 80], color: D }).sph(2.2, 14, 9, { pos: [s * 23, 9.2, 47], color: D });
    for (const [x, y, z, k] of [[s * 23, 9.2, 93, 1], [s * 5.2, 8.5, 98.6, 1.3]]) { const o = { pos: [x, y, z], rot: [Math.PI / 2, 0, 0], scale: [k, 1, k] }; b.lathe([[2.2, 0], [2.9, 2.6], [3.3, 6.4]], 24, { ...o, color: 0x30363b }).lathe([[3.2, 6.4], [2.7, 2.6], [1.9, 0.4]], 24, { ...o, color: 0x3a4b58, emis: 0.7 }).cyl(2, 2, 0.2, 22, { ...o, pos: [x, y, z + 0.7], color: 0x86d4ff, emis: 6 }).torus(3.3 * k, 0.16, 5, 28, { pos: [x, y, z + 6.4], color: 0x59636b }); }
    // Dudukan kapal pendarat
    for (let k = 0; k < 6; k++) { const z = (k - 2.5) * 20, x = s * 7.2;
      for (const o of [-4.6, 4.6]) { b.box(4.6, 0.45, 1.3, { pos: [x, 4.65, z + o], color: M }); for (const q of [-1.7, 1.7]) b.box(0.45, 1.7, 0.7, { pos: [x + q, 3.9, z + o], rot: [0, 0, q * 0.12], color: L }).box(0.7, 0.24, 0.9, { pos: [x + q * 0.86, 3.05, z + o], color: 0xb98a22 }); }
      b.cyl(0.9, 0.9, 0.6, 14, { pos: [x, 4.6, z], color: D }).torus(0.92, 0.07, 5, 18, { pos: [x, 4.3, z], rot: [Math.PI / 2, 0, 0], color: 0xffb050, emis: 3 }).box(0.24, 0.18, 0.24, { pos: [s * 13, 4.66, z - 8], color: 0xffb050, emis: 7 });
      if (k < 5) b.box(12.2, 0.7, 0.5, { pos: [x, 4.6, z + 10], color: D }); for (let j = 0; j < 5; j++) b.box(0.1, 0.06, 1.7, { pos: [s * 13.2, 4.76, z - 6.4 + j * 3.4], color: 0xdfe9ef, emis: 1.1 }); }
    // Dalam palka rudal: rusuk dan lampu
    for (let k = 0; k < 9; k++) b.box(0.3, 5.6, 0.36, { pos: [s * 2.52, 4.2, -90.6 + k * 2.9], color: M }); b.box(0.1, 0.12, 25, { pos: [s * 2.3, 6.5, BAY.z], color: 0xffa040, emis: 5 }).box(0.14, 0.1, 25.4, { pos: [s * 2.86, 1.04, BAY.z], color: 0xd9a21c, emis: 0.25 });
  }
  b.box(0.9, 0.5, 24, { pos: [0, 6.8, BAY.z], color: L }); b.sph(0.3, 6, 5, { pos: [0, 8.4, -118.2], color: 0xffffff, emis: 9 });
  return b.build();
}
function doorGeo(s) { const b = new Builder().set({ color: 0x47515a, bevel: 0 }); b.box(2.68, 0.2, 25.8, { pos: [-s * 1.34, 0, 0] }); for (let k = 0; k < 6; k++) b.box(2.3, 0.18, 0.3, { pos: [-s * 1.3, 0.16, -11 + k * 4.4], color: 0x5b666f }); b.box(0.28, 0.24, 25.8, { pos: [-s * 2.5, 0, 0], color: 0xc4931f }); return b.build(); }
// Rudal kendali, hidung ke -Z: badan ramping, kepala pencari gelap, sayap tengah, dan sirip kemudi di ekor
export function missileGeo() {
  const b = new Builder().set({ color: 0xc3c9cc, bevel: 0 }), R = { rot: [-Math.PI / 2, 0, 0] };
  b.lathe([[0.27, -4], [0.34, -3.7], [0.34, 2.5]], 22, R).lathe([[0.34, 2.5], [0.33, 2.95], [0.27, 3.5]], 22, { ...R, color: 0x5d666c }).lathe([[0.27, 3.5], [0.18, 3.95], [0.07, 4.22], [0.01, 4.27]], 22, { ...R, color: 0x101417 });
  for (const [z, c, h] of [[-2.35, 0xb0281a, 0.16], [-1.2, 0x23282c, 0.05], [0.9, 0x23282c, 0.05], [2.3, 0xe0a21c, 0.12], [2.75, 0x23282c, 0.3]]) b.cyl(0.35, 0.35, h, 22, { ...R, pos: [0, 0, z], color: c });
  const fin = (a, P, w, color) => { const c = Math.cos(a), s = Math.sin(a); b.loft([-1, 1].map((e) => P.map(([d, z]) => [c * d - s * w * e, s * d + c * w * e, z])), { color }); };
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; fin(a, [[0.3, -0.5], [0.98, 0.65], [0.98, 1.05], [0.3, 1.15]], 0.022, 0x8b9499); fin(a, [[0.3, 2.95], [0.84, 3.4], [0.84, 3.86], [0.3, 3.86]], 0.026, 0x363d42); b.box(0.05, 0.05, 3.2, { pos: [Math.cos(a + 0.785) * 0.35, Math.sin(a + 0.785) * 0.35, 0.2], color: 0x99a2a7 }); }
  b.cyl(0.24, 0.24, 0.06, 16, { ...R, pos: [0, 0, 3.98], color: 0xffc070, emis: 4 });
  return b.build();
}
// Semburan mesin: kerucut aditif sepanjang +Y lokal
export const PLUME = {
  vertexShader: 'varying float vY; varying vec3 vN,vV; uniform float uJ; void main(){ vY=position.y; vec3 p=position; p.y*=uJ; vec4 w=modelMatrix*vec4(p,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: 'uniform float uJ; uniform vec3 uC0,uC1; varying float vY; varying vec3 vN,vV; void main(){ float e=abs(dot(normalize(vN),vV)), d=1.-vY; gl_FragColor=vec4(mix(uC1,uC0,d*d*d)*pow(e,1.6)*d*d*min(uJ,1.4)*(.85+.3*h12(vec2(floor(uTime*46.),floor(vY*9.)))),1.); }' };

export function buildCarrier(scene) {
  const g = new THREE.Group(), mat = panelMat({ scale: 0.3, rough: 0.52, metal: 0.42, key: 'mother', bounce: 1 }); g.add(new THREE.Mesh(hull(), mat));
  g.doors = [-1, 1].map((s) => { const m = new THREE.Mesh(doorGeo(s), mat); m.position.set(s * 2.72, 1.08, BAY.z); g.add(m); return m; });
  g.bay = (u) => { g.doors[0].rotation.z = -1.95 * u; g.doors[1].rotation.z = 1.95 * u; }; // 0 tertutup, 1 terbuka
  const pg = new THREE.CylinderGeometry(0.35, 1, 1, 22, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), pm = fxMat({ side: THREE.DoubleSide, uniforms: { uJ: engine, uC0: { value: new THREE.Vector3(1.3, 2.7, 4.6) }, uC1: { value: new THREE.Vector3(0.08, 0.3, 1) } }, ...PLUME, vertexShader: PLUME.vertexShader.replace('vY=position.y', 'vY=position.z').replace('p.y*=uJ', 'p.z*=uJ') });
  for (const [x, y, z, r, l] of [[-23, 9.2, 96, 2.7, 30], [23, 9.2, 96, 2.7, 30], [-5.2, 8.5, 102, 3.4, 40], [5.2, 8.5, 102, 3.4, 40]]) { const m = new THREE.Mesh(pg, pm); m.position.set(x, y, z); m.scale.set(r, r, l); m.renderOrder = 7; g.add(m); }
  // Nama kapal di lambung depan
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const t = c.getContext('2d'); t.fillStyle = '#d7dde0'; t.font = '800 168px "LINE Seed JP", Arial, sans-serif'; t.textBaseline = 'middle'; t.fillText('AMBATROUS', 20, 134, 980); t.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 900; k++) { t.globalAlpha = Math.random() * 0.7; t.fillRect(Math.random() * 1024, Math.random() * 256, Math.random() * 14, 1.5); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const dm = fogify(new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0.1, emissive: 0x9fb0ba, emissiveMap: tx, emissiveIntensity: 0.16, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), { key: 'decal' });
  // Di haluan, dan sekali lagi pada pelat tengah yang terlihat saat pesawat dilepas
  for (const s of [-1, 1]) for (const [x, y, z, a] of [[HW(-76) + 0.08, 6.1, -76, 0.107], [HW(-10) + 0.56, 12.75, -10, 0.0091]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.25), dm); m.position.set(s * x, y, z); m.rotation.y = s * (Math.PI / 2 + a); g.add(m); }
  g.bay(0); g.visible = false; scene.add(g); return g;
}
