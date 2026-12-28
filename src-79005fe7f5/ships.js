// Pesawat pendarat (luar dan kabin), kapal induk kargo, dan gerbang depan.
import * as THREE from 'three';
import { panelMat, fxMat } from './env.js';
import { Builder } from './geo.js';
import { buildCarrier } from './carrier.js';
import { groundY, addCollider } from './world.js';

export const ships = [], NSHIP = 12, MY = 5;
export const shipGain = { value: 1 }, plasma = { value: 0 };
export let mother, wreck; export const relief = [];
// 24 tempat berdiri di kabin; pemain di baris ke-4 tengah
export const SLOTS = []; for (let r = 0; r < 8; r++) for (const x of [-1.22, 0, 1.22]) SLOTS.push([x, -5.5 + r * 1.5]); export const MYSLOT = 10;

function hullGeo() {
  const b = new Builder().set({ color: 0x4a535a, bevel: 0 }), IN = 0x3a4046;
  b.box(4.6, 0.3, 14.2, { pos: [0, -0.15, 0], color: 0x24282b }); for (let k = 0; k < 14; k++) b.box(3.6, 0.03, 0.09, { pos: [0, 0.012, -6.5 + k], color: 0x4b5054, bevel: 0 });
  for (const s of [-1, 1]) {
    b.box(0.5, 1.3, 14.2, { pos: [s * 2.2, 0.6, 0], color: IN }).box(0.5, 0.95, 14.2, { pos: [s * 2.2, 2.45, 0], color: IN });
    for (const [z0, z1] of [[-7.1, -5.05], [-3.35, -0.85], [0.85, 3.35], [5.05, 7.1]]) { b.box(0.5, 0.8, z1 - z0, { pos: [s * 2.2, 1.6, (z0 + z1) / 2], color: IN }); for (const z of [z0 + 0.25, z1 - 0.25]) b.box(0.16, 2.7, 0.2, { pos: [s * 1.93, 1.4, z], color: 0x5a636a }); }
    for (const z of [-4.2, 0, 4.2]) { b.box(0.08, 0.07, 1.9, { pos: [s * 1.93, 1.21, z], color: 0x6b757c }).box(0.08, 0.07, 1.9, { pos: [s * 1.93, 1.99, z], color: 0x6b757c }); b.box(0.35, 0.4, 1.5, { pos: [s * 1.85, 0.42, z], color: 0x2a2d2b }); }
    b.cyl(0.025, 0.025, 13.4, 6, { pos: [s * 1.22, 2.42, 0], rot: [1.57, 0, 0], color: 0x9aa4ab }); for (let k = 0; k < 8; k++) b.torus(0.075, 0.014, 5, 12, { pos: [s * 1.22, 2.2, -5.5 + k * 1.5], color: 0xc08a20 }).box(0.03, 0.17, 0.012, { pos: [s * 1.22, 2.34, -5.5 + k * 1.5], color: 0x222222, bevel: 0 });
    b.box(0.07, 0.05, 12.6, { pos: [s * 1.75, 2.72, 0], color: 0xff1808, emis: 7, bevel: 0 }); b.box(0.04, 0.04, 12.6, { pos: [s * 1.93, 0.06, 0], color: 0xff7a18, emis: 1.6, bevel: 0 });
    b.cyl(0.07, 0.07, 13.6, 8, { pos: [s * 0.65, 2.76, 0], rot: [1.57, 0, 0], color: 0x3c332a }).cyl(0.045, 0.045, 13.6, 6, { pos: [s * 0.84, 2.8, 0], rot: [1.57, 0, 0], color: 0x6b2018 });
    // Luar
    b.box(0.7, 1.5, 12.4, { pos: [s * 2.62, 0.3, 0.3], rot: [0, 0, s * 0.22] }).box(0.6, 0.8, 13, { pos: [s * 2.5, 2.75, 0.2], rot: [0, 0, -s * 0.5], color: 0x3d464d });
    for (const z of [-4.4, 4.9]) { b.box(2.4, 0.5, 2.2, { pos: [s * 3.4, 2.7, z], color: 0x3a4248 }); b.cyl(1.15, 1.35, 2.3, 16, { pos: [s * 4.9, 2.5, z], color: 0x525c64 }).torus(1.32, 0.14, 6, 22, { pos: [s * 4.9, 3.6, z], rot: [1.57, 0, 0], color: 0x2a2f34 }).cyl(0.95, 0.95, 0.15, 14, { pos: [s * 4.9, 1.4, z], color: 0x4fb6ff, emis: 6 }); b.box(0.08, 0.08, 1.2, { pos: [s * 6.28, 2.6, z], color: s < 0 ? 0xff2010 : 0x20ff60, emis: 6, bevel: 0 }); }
    b.box(0.28, 2.6, 2.6, { pos: [s * 1.9, 4.4, 6.2], rot: [-0.35, 0, s * 0.2], color: 0x3a4248 }); for (const z of [-4.6, 4.6]) { b.box(0.45, 1, 0.9, { pos: [s * 2.3, -0.4, z], color: 0x23272a }).box(0.9, 0.16, 1.5, { pos: [s * 2.35, -0.78, z], color: 0x1a1c1e }); }
  }
  b.box(4.9, 0.4, 14.2, { pos: [0, 3.05, 0], color: IN }).box(4.2, 0.6, 12.6, { pos: [0, 3.4, 0.6] }).box(3.4, 1.2, 4.6, { pos: [0, 3.9, -4], color: 0x3d464d }).box(3, 0.42, 0.2, { pos: [0, 4.05, -6.32], color: 0x59c8ff, emis: 2.4 }).box(2.2, 0.8, 5, { pos: [0, 4, 2.6], color: 0x343c42 });
  b.box(4.6, 3.1, 0.4, { pos: [0, 1.4, 7.1], color: IN }).box(1.6, 0.9, 0.06, { pos: [0, 1.7, 6.88], color: 0x1c7c98, emis: 1.3 });
  b.box(0.6, 3.1, 0.3, { pos: [-2.1, 1.4, -7], color: 0x59636b }).box(0.6, 3.1, 0.3, { pos: [2.1, 1.4, -7], color: 0x59636b }).box(4.8, 0.3, 0.3, { pos: [0, 2.85, -7], color: 0x59636b }); for (const s of [-1, 1]) b.box(0.1, 0.32, 0.1, { pos: [s * 1.86, 2.45, -6.8], color: 0xff3010, emis: 8 });
  return b.build();
}
function rampGeo() { const b = new Builder().set({ color: 0x394046, bevel: 0.05 }); b.box(3.6, 2.8, 0.2, { pos: [0, 1.4, 0] }); for (let k = 0; k < 7; k++) b.box(3.2, 0.07, 0.07, { pos: [0, 0.35 + k * 0.36, 0.12], color: 0x5b646b }); for (const s of [-1, 1]) b.box(0.14, 2.6, 0.1, { pos: [s * 1.55, 1.4, 0.13], color: 0xd08a18 }).box(0.05, 2.4, 0.04, { pos: [s * 1.4, 1.4, 0.15], color: 0xff7a18, emis: 2 }); return b.build(); }
const dockPos = (i, o) => o.set((i % 2 ? 1 : -1) * 7.2, -1.6, (((i / 2) | 0) - 2.5) * 20);

export class Ship {
  constructor(scene, i, S) {
    this.i = i; this.g = new THREE.Group(); const m = new THREE.Mesh(S.hull, S.mat); m.castShadow = m.receiveShadow = true; this.ramp = new THREE.Mesh(S.ramp, S.mat); this.ramp.position.set(0, 0, -7); this.ramp.castShadow = true; this.g.add(m, this.ramp);
    this.jet = { value: 0 }; const jm = fxMat({ side: THREE.DoubleSide, uniforms: { uJ: this.jet }, vertexShader: 'varying float vY; varying vec3 vN,vV; uniform float uJ; void main(){ vY=-position.y; vec3 p=position; p.y*=1.+2.2*uJ; vec4 w=modelMatrix*vec4(p,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uJ; varying float vY; varying vec3 vN,vV; void main(){ float e=abs(dot(normalize(vN),vV)); gl_FragColor=vec4(mix(vec3(1.4,2.8,5.),vec3(.2,.6,2.2),vY)*pow(e,1.4)*(1.-vY)*uJ*(.8+.4*h12(vec2(floor(uTime*40.),1.))),1.); }' });
    for (const s of [-1, 1]) for (const z of [-4.4, 4.9]) { const j = new THREE.Mesh(S.jet, jm); j.position.set(s * 4.9, 1.4, z); j.renderOrder = 7; this.g.add(j); }
    this.home = new THREE.Vector3((i - 5.5) * 28, 0, 203 + [2, -2, 4, 0, 3, 1, -1, 3, 0, 5, -2, 2][i % 12]); this.home.y = groundY(this.home.x, this.home.z) + 0.85; this.yaw = i === MY ? 0 : [0.07, -0.1, 0.05, 0.12, -0.06, 0, -0.09, 0.11, -0.04, 0.08, -0.12, 0.06][i % 12]; scene.add(this.g); this.col = []; this.reset();
  }
  rest() { this.g.position.copy(this.home); this.g.rotation.set(0, this.yaw, 0, 'YXZ'); } // berdiri di pasir, hidung sedikit berbeda arah
  reset() { this.rest(); this.pop = 0; this.setRamp(0); this.jet.value = 0; this.dead = false; this.g.visible = true; }
  setRamp(u) { this.ramp.rotation.x = -u * (Math.PI / 2 + 0.29); this.open = u; }
  toWorld(x, y, z, out) { return out.set(x, y, z).applyQuaternion(this.g.quaternion).add(this.g.position); }
}
export function buildShips(scene) {
  const S = { hull: hullGeo(), ramp: rampGeo(), mat: panelMat({ scale: 0.8, rough: 0.45, metal: 0.55, emisGain: shipGain }), jet: new THREE.CylinderGeometry(0.9, 0.25, 1, 16, 1, true).translate(0, -0.5, 0) };
  for (let i = 0; i < NSHIP; i++) { const s = new Ship(scene, i, S); ships.push(s); for (const x of [-2.1, 2.1]) for (let k = 0; k < 7; k++) { const z = -6 + k * 2, c = Math.cos(s.yaw), n = Math.sin(s.yaw); s.col.push(addCollider(s.home.x + c * x + n * z, s.home.z - n * x + c * z, 1, s.home.y + 3.4, 'ship')); } }
  for (let i = 0; i < 8; i++) { const s = new Ship(scene, i, S); s.st = 'off'; s.g.visible = false; relief.push(s); }
  wreck = new Ship(scene, 0, S); wreck.st = 'off'; wreck.g.visible = false;
  mother = buildCarrier(scene);
  // Pijar plasma di luar jendela kabin saat masuk atmosfer
  const pm = fxMat({ side: THREE.DoubleSide, uniforms: { uP: plasma }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uP; varying vec2 vU; void main(){ if(uP<=0.) discard; float n=fbm(vec3(vU.x*5.-uTime*7.,vU.y*4.,uTime*1.4)); float s=pow(vnoise(vec3(vU.x*3.-uTime*16.,vU.y*46.,1.)),6.); gl_FragColor=vec4((mix(vec3(.9,.13,.02),vec3(5.,2.1,.6),n*n*1.7)*n*1.5+vec3(6.,3.4,1.5)*s)*uP,1.); }' });
  for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), pm); q.rotation.y = s * Math.PI / 2; q.position.set(s * 3.1, 1.6, 0); ships[MY].g.add(q); }
}
export { dockPos };

// Benturan peluru dengan badan besi Garuda yang mendarat atau jatuh. Titik diubah ke ruang pesawat lalu diuji
// terhadap badan dan keempat mesin; arah permukaan terdekat ditulis ke n. Mengembalikan pesawat yang kena.
const HL = new THREE.Vector3(), HQ = new THREE.Quaternion(), HULL = [[0, 1.9, 0, 2.9, 2.5, 7.3]]; for (const s of [-1, 1]) for (const z of [-4.4, 4.9]) HULL.push([s * 4.6, 2.6, z, 1.7, 1.35, 1.4]);
const landed = (s) => s.g.visible && (s.st === undefined ? Math.abs(s.g.position.y - s.home.y) < 0.1 : s.st === 'down' || s.st === 'wreck');
export function hullHit(x, y, z, n) {
  for (const L of [ships, relief, [wreck]]) for (const s of L) {
    const p = s.g.position, dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > 90 || y > p.y + 9 || !landed(s)) continue;
    HL.set(dx, y - p.y, dz).applyQuaternion(HQ.copy(s.g.quaternion).invert());
    for (const [cx, cy, cz, hx, hy, hz] of HULL) {
      const a = HL.x - cx, b = HL.y - cy, c = HL.z - cz, pa = hx - Math.abs(a), pb = hy - Math.abs(b), pc = hz - Math.abs(c); if (pa < 0 || pb < 0 || pc < 0) continue;
      if (pb <= pa && pb <= pc) n.set(0, Math.sign(b) || 1, 0); else if (pa <= pc) n.set(Math.sign(a) || 1, 0, 0); else n.set(0, 0, Math.sign(c) || 1); n.applyQuaternion(s.g.quaternion); return s;
    }
  } return null;
}
// Bangkai yang bisa dibidik turret
export const wrecks = () => [...relief, wreck].filter((s) => s.st === 'wreck' && s.g.visible);
