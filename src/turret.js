// Tiang turret: model, perisai, naik dari bawah tanah, titik lemah, lumpuh, dan runtuh.
import * as THREE from 'three';
import { G, U, panelMat, fxMat, setGlow, clamp, lerp, smooth, rand, rng, damp } from './env.js';
import { Builder } from './geo.js';
import { TURRET_POS, ROUTES, TOWER, groundY, addCollider, losClear } from './world.js';
import { smoke, sparks, explode } from './fx.js';
import { SFX } from './audio.js';

export const NSEG = 4, SEG = TOWER / NSEG, HEIGHT = TOWER;
const Rad = (i) => 8.2 - i * 0.66, DEEP = HEIGHT + 34, HS = 0.8; // HS = skala kepala
// Perisai hanya menyala saat ditembak dari orbit (showShield). Bentuknya kubah yang menggantung: tepi bawahnya SH_GAP meter di atas tanah, jadi orang bisa lewat di bawahnya.
export const SH_R = 36, SH_H = HEIGHT + 34, SH_GAP = 17;
export const NAMES = ['WOTAN', 'FAFNIR', 'NIDHÖGG'];
export const turrets = [];
export const VENT_Y = 12.5;

function segGeo(i) {
  const b = new Builder().set({ color: 0x3b4046, bevel: 0.12 }), r0 = Rad(i), r1 = Rad(i + 1), r = rng(40 + i), at = (a, d, y) => [Math.sin(a) * d, y, Math.cos(a) * d];
  b.cyl(r0, r1, SEG, 16, { pos: [0, SEG / 2, 0] });
  b.cyl(r0 + 1, r0 + 1, 1.5, 16, { pos: [0, 0.75, 0], color: 0x2a2e33 }).cyl(r0 + 0.5, r0 + 0.5, 0.8, 16, { pos: [0, SEG * 0.55, 0], color: 0x2a2e33 });
  b.torus(r0 + 0.55, 0.14, 5, 32, { pos: [0, 2.1, 0], rot: [Math.PI / 2, 0, 0], color: 0xff1406, emis: 7 });
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + 0.39, R = (r0 + r1) / 2;
    b.box(1.2, SEG - 1.6, 1.5, { pos: at(a, R + 0.25, SEG / 2 + 0.4), rot: [0, a, 0], color: k % 2 ? 0x31363c : 0x474d54 });
    if (k % 2 === 0) b.box(0.22, SEG * 0.62, 0.22, { pos: at(a + 0.39, R + 0.18, SEG * 0.5), rot: [0, a + 0.39, 0], color: 0xff1406, emis: 5.5, bevel: 0 });
    else b.limb(at(a + 0.33, r0 + 0.25, 1.4), at(a + 0.33, r1 + 0.25, SEG), 0.24, 0.24, { color: 0x5b4a3a, seg: 6 });
  }
  for (let k = 0; k < 12; k++) { const a = r() * 6.283; b.box(lerp(0.8, 2.6, r()), lerp(0.8, 3.2, r()), 1.1, { pos: at(a, lerp(r0, r1, 0.5) + 0.2, lerp(3, SEG - 2, r())), rot: [0, a, 0], color: 0x2c3137 }); }
  return b.build();
}
function headGeo() {
  const b = new Builder().set({ color: 0x33383e, bevel: 0.2 });
  b.lathe([[5, -1], [8, 0], [13.5, 4], [15, 7], [14.4, 10], [10.5, 13.5], [6, 15.5], [0.01, 16.5]], 20, {});
  b.torus(15.1, 0.22, 5, 48, { pos: [0, 7, 0], rot: [Math.PI / 2, 0, 0], color: 0xff1406, emis: 8 }).torus(11, 0.18, 5, 40, { pos: [0, 13.4, 0], rot: [Math.PI / 2, 0, 0], color: 0xff1406, emis: 6 });
  b.torus(4.7, 0.9, 8, 28, { pos: [0, 7, -14.4], color: 0x1c1f23 }).sph(4.4, 20, 14, { pos: [0, 7, -12.8], color: 0x0c0d0f });
  b.sph(3.1, 20, 14, { pos: [0, 7, -14.4], color: 0xff1a08, emis: 13 }).sph(1.35, 14, 10, { pos: [0, 7, -16.4], color: 0xffd0b0, emis: 20 });
  for (const s of [-1, 1]) {
    b.box(6, 6.5, 11, { pos: [s * 11.5, 6.5, -6], color: 0x2a2e33 }).limb([s * 11.5, 6.5, -8], [s * 11.5, 5.4, -38], 1.7, 1.15, { color: 0x202327, seg: 12 });
    for (const z of [-16, -22, -28, -34]) b.cyl(1.95, 1.95, 0.9, 12, { pos: [s * 11.5, 6.5 - (-8 - z) * 0.037, z], rot: [Math.PI / 2, 0, 0], color: 0x3e444b });
    b.cyl(1.5, 1.5, 0.6, 12, { pos: [s * 11.5, 5.4, -38.2], rot: [Math.PI / 2 - 0.037, 0, 0], color: 0xff2a10, emis: 8 });
  }
  for (const [x, z, h] of [[3, 2, 4.5], [-4, 1, 3], [0, 5, 6.5]]) { b.cyl(0.35, 0.1, h, 6, { pos: [x, 15 + h / 2, z], color: 0x15171a }); b.sph(0.5, 8, 6, { pos: [x, 15 + h, z], color: 0xff1406, emis: 12 }); }
  return b.build();
}
function ringGeo(R) {
  const b = new Builder().set({ color: 0x40464d, bevel: 0.15 });
  b.cyl(R + 1.7, R + 1.7, 1.2, 20, { pos: [0, -2.6, 0] }).cyl(R + 1.4, R + 1.4, 0.8, 20, { pos: [0, 2.6, 0] });
  b.box(6.4, 5.4, 5, { pos: [0, 0, -(R + 2.6)], color: 0x363c43 }).box(7.6, 1, 5.6, { pos: [0, 3, -(R + 2.9)] }).box(1.1, 6, 6, { pos: [-3.7, 0, -(R + 3)], color: 0x2a2f35 }).box(1.1, 6, 6, { pos: [3.7, 0, -(R + 3)], color: 0x2a2f35 });
  b.box(3.4, 0.25, 0.2, { pos: [0, 2.2, -(R + 5.5)], color: 0xff1406, emis: 9 });
  return b.build();
}
function gunGeo() {
  const b = new Builder().set({ color: 0x1f2226, bevel: 0.1 });
  b.box(4.6, 3.2, 2.6, { pos: [0, 0, -0.4], color: 0x31363c });
  for (const x of [-1.35, 1.35]) for (const y of [-0.75, 0.75]) { b.limb([x, y, -1], [x, y, -9], 0.36, 0.27, { seg: 9 }); b.cyl(0.46, 0.46, 1.1, 9, { pos: [x, y, -8.8], rot: [Math.PI / 2, 0, 0], color: 0x3a4047 }); b.cyl(0.2, 0.2, 0.1, 8, { pos: [x, y, -9.4], rot: [Math.PI / 2, 0, 0], color: 0xff2a10, emis: 9 }); }
  return b.build();
}
function ventGeo() {
  const b = new Builder().set({ bevel: 0.08 }), R = Rad(0) - 0.05;
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, at = (d, y, s) => [Math.sin(a) * d + Math.cos(a) * s, y, Math.cos(a) * d - Math.sin(a) * s];
    b.box(4.2, 5.4, 1.2, { pos: at(R + 0.25, VENT_Y, 0), rot: [0, a, 0], color: 0x15171a });
    for (let j = 0; j < 5; j++) b.box(3.3, 0.5, 0.5, { pos: at(R + 0.95, VENT_Y - 1.9 + j * 0.95, 0), rot: [0, a, 0], color: 0xff4208, emis: 1 }); }
  return b.build();
}
function collarGeo() {
  const b = new Builder().set({ color: 0x4d4d4a, bevel: 0.2 });
  b.lathe([[10, -5], [10, 0.16], [11, 0.17], [14, 0.13], [16.5, 0.06], [17.5, -2]], 32, {}); // rata dengan tanah supaya regu bom tidak terbenam
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; b.box(2.6, 3.4, 4.4, { pos: [Math.sin(a) * 13, 0.7, Math.cos(a) * 13], rot: [0.32, a, 0], color: 0x34383c }); b.box(0.4, 0.4, 0.4, { pos: [Math.sin(a) * 14.6, 2.6, Math.cos(a) * 14.6], color: 0xff5010, emis: 9 }); }
  return b.build();
}
// Bom koper: peti berat dengan rangka logam, pegangan di kedua sisi, dan panel pemicu di atas.
function caseGeo() {
  const b = new Builder().set({ color: 0x2c2f2b, bevel: 0.05 }), F = 0x70777a, A = 0xff8a18;
  b.box(0.92, 0.56, 1.9, { pos: [0, 0, 0], bevel: 0.07 }).box(0.95, 0.045, 1.93, { pos: [0, 0.07, 0], color: 0x0d0e0f, bevel: 0 });
  for (const z of [-0.93, -0.31, 0.31, 0.93]) b.box(0.99, 0.62, 0.055, { pos: [0, 0, z], color: F, bevel: 0.012 });
  for (const x of [-0.46, 0.46]) for (const y of [-0.27, 0.27]) b.box(0.055, 0.055, 1.96, { pos: [x, y, 0], color: F, bevel: 0.012 });
  for (const x of [-1, 1]) { for (const z of [-0.62, 0.62]) { b.limb([x * 0.5, 0.2, z - 0.17], [x * 0.62, 0.2, z - 0.17], 0.022, 0.022, { color: F }).limb([x * 0.5, 0.2, z + 0.17], [x * 0.62, 0.2, z + 0.17], 0.022, 0.022, { color: F }).limb([x * 0.62, 0.2, z - 0.19], [x * 0.62, 0.2, z + 0.19], 0.032, 0.032, { color: 0x101112 }); }
    for (const z of [-0.12, 0.12]) b.box(0.05, 0.16, 0.1, { pos: [x * 0.49, 0.07, z], color: 0x9aa2a5, bevel: 0.01 }); b.box(0.012, 0.05, 1.1, { pos: [x * 0.472, -0.12, 0], color: A, emis: 5, bevel: 0 });
    for (const z of [-0.95, 0.95]) for (const y of [-0.27, 0.27]) b.box(0.13, 0.13, 0.13, { pos: [x * 0.44, y, z], color: 0x15171a, bevel: 0.02 }); }
  for (let k = 0; k < 7; k++) b.box(0.075, 0.01, 0.3, { pos: [-0.36 + k * 0.12, 0.284, 0.66], rot: [0, 0.6, 0], color: k % 2 ? 0xd9a514 : 0x0c0c0c, bevel: 0 });
  b.box(0.52, 0.05, 0.5, { pos: [0, 0.3, -0.5], color: 0x121416 }).box(0.3, 0.02, 0.12, { pos: [-0.06, 0.33, -0.62], color: A, emis: 6, bevel: 0 }).cyl(0.05, 0.05, 0.05, 14, { pos: [0.17, 0.34, -0.62], color: 0xff2a10, emis: 7 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) b.box(0.06, 0.02, 0.045, { pos: [-0.17 + j * 0.085, 0.332, -0.48 + i * 0.068], color: 0x8d9598, bevel: 0 });
  return b.build();
}
let shared;

export class Turret {
  constructor(scene, i) {
    shared ||= { seg: Array.from({ length: NSEG }, (_, k) => segGeo(k)), head: headGeo(), gun: gunGeo(), vent: ventGeo(), collar: collarGeo(), rings: [1, 2, 3].map((k) => ringGeo(Rad(k))), bomb: caseGeo() };
    Object.assign(this, { i, name: NAMES[i], ...TURRET_POS[i] }); this.baseY = groundY(this.x, this.z);
    this.gain = { value: 1 }; this.vis = { value: 1 }; this.shown = { value: 1 }; this.cloak = 0; this.found = false; this.rays = [1, 1, 1, 1, 1]; this.ray = 0; this.camAt = new THREE.Vector3(); this.ventGain = { value: 0.1 };
    const mat = panelMat({ scale: 0.42, rough: 0.46, metal: 0.62, emisGain: this.gain }), vm = panelMat({ scale: 1.4, rough: 0.4, metal: 0.6, emisGain: this.ventGain });
    this.root = new THREE.Group(); this.root.position.set(this.x, -DEEP, this.z); this.root.rotation.y = i * 0.7; scene.add(this.root);
    const mesh = (g, p, m = mat) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; p.add(q); return q; };
    this.segs = shared.seg.map((g, k) => { const s = new THREE.Group(); s.position.y = k * SEG; mesh(g, s); this.root.add(s); return s; });
    mesh(shared.vent, this.segs[0], vm);
    this.bat = [1, 2, 3].map((k, n) => { const ring = new THREE.Group(); ring.position.y = 5 + n * 2; mesh(shared.rings[n], ring); const gun = new THREE.Group(); gun.position.z = -(Rad(k) + 4.6); mesh(shared.gun, gun); ring.add(gun); this.segs[k].add(ring); return { ring, gun, h: k * SEG + 5 + n * 2, R: Rad(k) + 4.6, yaw: rand(6), pitch: -0.3, st: 'idle', t: rand(1, 3), n: 0, tgt: new THREE.Vector3(), kick: 0 }; });
    this.head = new THREE.Group(); this.head.position.y = HEIGHT; this.head.scale.setScalar(HS); mesh(shared.head, this.head); this.root.add(this.head); this.headYaw = Math.PI;
    this.collar = mesh(shared.collar, scene); this.collar.position.set(this.x, this.baseY - 6, this.z); const [nx, nz] = ROUTES[i][ROUTES[i].length - 1]; this.collar.rotation.y = Math.atan2(nx - this.x, nz - this.z) + Math.PI / 8 - 0.2; // celah di antara balok menghadap jalur bom
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fxMat({ uniforms: { uI: this.gain, uV: this.shown }, vertexShader: 'varying vec2 vU; varying float vT; void main(){ vU=uv*2.-1.; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); vT=fogT(c.xyz); vec4 m=viewMatrix*c; m.xy+=position.xy*78.; float d=max(1.,-m.z); m.xyz*=max(.3,(d-26.)/d); gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform float uI,uV; varying vec2 vU; varying float vT; void main(){ float r=length(vU); float a=pow(max(0.,1.-r),3.5)*.75+exp(-abs(vU.y)*70.)*pow(max(0.,1.-abs(vU.x)),3.)*.6; gl_FragColor=vec4(vec3(1.,.09,.03)*a*1.7*uI*uV*(.35+.65*vT)*pow(vT,.42)*1.6,1.); }' })); halo.frustumCulled = false; halo.renderOrder = 7; halo.position.set(0, 7, -17); this.head.add(halo); this.halo = halo;
    this.bombGain = { value: 1 }; this.armed = 0; this.bomb = new THREE.Mesh(shared.bomb, panelMat({ scale: 3, rough: 0.5, metal: 0.45, emisGain: this.bombGain })); this.bomb.castShadow = true; this.bomb.visible = false; scene.add(this.bomb);
    this.buildShield(scene); this.col = addCollider(this.x, this.z, 9.4, 500, 'turret'); this.col.turret = this; this.reset();
  }
  reset() { Object.assign(this, { up: 0, alive: true, found: false, fall: -1, fire: false, flick: 0, landed: [] }); this.col.on = false; this.gain.value = 0.15; this.segs.forEach((s, k) => { s.position.set(0, k * SEG, 0); s.rotation.set(0, 0, 0); s.visible = true; }); this.head.position.set(0, HEIGHT, 0); this.head.rotation.set(0, 0, 0); this.head.visible = true; this.root.position.set(this.x, this.baseY - DEEP, this.z); this.root.rotation.y = this.i * 0.7; this.collar.position.y = this.baseY - 6; this.bomb.visible = false; this.armed = 0; const q = this.su; q.uS.value = q.uF.value = 0; q.uA.value = 9; this.showShield = false; }
  setUp(u) { this.up = u; const e = u >= 1 ? 1 : 1 - Math.pow(1 - u, 1.7); this.root.position.y = lerp(this.baseY - DEEP, this.baseY, e); this.collar.position.y = this.baseY - 6 + 6 * smooth(0, 0.12, u); this.col.on = u > 0.05; if (u >= 1) this.gain.value = 1; }
  get active() { return this.alive && this.up >= 1; }
  // Posisi titik lemah ke-k di dunia: lubang pendingin di kaki menara. Lampunya menyala terang setelah pemain memindainya.
  ventPos(k, out) { const a = k * Math.PI / 3 + this.root.rotation.y; return out.set(this.x + Math.sin(a) * 9, this.baseY + VENT_Y, this.z + Math.cos(a) * 9); }
  muzzle(b, out) { const c = Math.cos(b.pitch), d = b.R + 9 * c; return out.set(this.x - Math.sin(b.yaw) * d, this.baseY + b.h + Math.sin(b.pitch) * 9, this.z - Math.cos(b.yaw) * d); }
  eye(out) { return out.set(this.x - Math.sin(this.headYaw) * 17 * HS, this.root.position.y + HEIGHT + 7 * HS, this.z - Math.cos(this.headYaw) * 17 * HS); }
  // Seberapa terlihat kepala menara dari kamera (0..1). Satu sinar per gambar; kalau kamera melompat, semua sinar diperiksa sekaligus
  see(dt) {
    const c = G.camera.position, cut = this.camAt.distanceToSquared(c) > 9; this.camAt.copy(c); if (this.up < 0.05 || U.uAlt.value > 0.5) { this.vis.value = 1; return; }
    const e = this.eye(_e), dx = e.x - c.x, dz = e.z - c.z, L = Math.hypot(dx, dz) || 1, was = this.col.on; this.col.on = false;
    for (let n = cut ? 5 : 1; n > 0; n--) { const k = this.ray = (this.ray + 1) % 5, w = [0, -7, 7, 0, 0][k], h = [0, 0, 0, 9, -14][k]; this.rays[k] = losClear(c.x, c.y, c.z, e.x - dz / L * w, e.y + h, e.z + dx / L * w) ? 1 : 0; }
    this.col.on = was; const v = this.rays.reduce((a, b) => a + b) / 5; this.vis.value = cut ? v : damp(this.vis.value, v, 9, dt);
  }
  collapse(dir) { this.alive = false; this.fall = 0; this.fallDir = dir; this.bomb.visible = false; }
  buildShield(scene) {
    this.su = { uS: { value: 0 }, uF: { value: 0 }, uA: { value: 9 }, uK: { value: 1 }, uH: { value: new THREE.Vector3() }, uDim: { value: new THREE.Vector3(SH_R, SH_H, SH_GAP) } };
    const m = this.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 36, 0, Math.PI * 2, 0, Math.acos(SH_GAP / SH_H)), fxMat({ side: THREE.DoubleSide, uniforms: this.su,
      vertexShader: 'varying vec3 vP,vW,vN2; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN2=normalize(normal/vec3(modelMatrix[0][0],modelMatrix[1][1],modelMatrix[2][2])); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uS,uF,uA,uK; uniform vec3 uH,uDim; varying vec3 vP,vW,vN2;
        float hexE(vec2 p){ vec2 s=vec2(1.,1.7320508); vec4 c=floor(vec4(p,p-vec2(.5,.8660254))/s.xyxy)+.5; vec4 h=vec4(p-c.xy*s,p-vec2(.5,.8660254)-c.zw*s); vec2 q=abs(dot(h.xy,h.xy)<dot(h.zw,h.zw)?h.xy:h.zw); return max(dot(q,s*.5),q.x); }
        void main(){ float y=vP.y*uDim.y, f=pow(1.-abs(dot(vN2,normalize(cameraPosition-vW))),2.4), cell=smoothstep(.41,.49,hexE(vec2(atan(vP.x,vP.z)/6.2831853*44.,y/5.1)));
          float n=vnoise(vec3(vW.xz*.09,vW.y*.09-uTime*.8)), rim=exp(-abs(y-uDim.z)*1.3), d=distance(vW,uH), ring=exp(-pow((d-uA*62.)/5.5,2.))*exp(-uA*1.5), core=exp(-d*.075)*exp(-uA*2.2);
          float i=uS*(.012+.07*f+cell*.05*(.25+n)+rim*.55)+(ring*1.5+core*1.8)*(.25+cell)*uK+uF*(f*.55+cell*(.35+.5*n)+.08+rim);
          float T=fogT(vW); T=mix(T,sqrt(T),clamp(uF+core,0.,1.)); gl_FragColor=vec4(mix(vec3(1.,.11,.05),vec3(1.,.62,.42),clamp(ring*.6+core+uF*.3,0.,1.))*i*T*1.5,1.); }` }));
    m.position.set(this.x, this.baseY, this.z); m.scale.set(SH_R, SH_H, SH_R); m.renderOrder = 6; m.visible = false; scene.add(m);
  }
  shieldHit(x, y, z, f = 0) { const q = this.su; q.uH.value.set(x, y, z); q.uA.value = 0; q.uK.value = f > 0.3 ? 1 : 0.3; q.uF.value = Math.max(q.uF.value, f); }
  update(dt) {
    const on = this.active, q = this.su; q.uA.value += dt; q.uF.value *= Math.exp(-dt * 1.7); q.uS.value = damp(q.uS.value, on && this.showShield ? 1 : 0, this.showShield ? 6 : 1.7, dt); this.shield.visible = q.uS.value + q.uF.value > 0.01 || q.uA.value < 2;
    this.flick *= Math.exp(-dt * 7); this.ventGain.value = damp(this.ventGain.value, this.up < 1 || !this.alive ? 0.05 : this.found ? 4.6 + Math.sin(G.time * 5) * 1.6 : 0.4, 4, dt);
    if (this.up >= 1 && this.fall < 0) this.gain.value = damp(this.gain.value, on ? 1 + this.flick * 0.4 : (Math.random() < 0.1 ? 0.5 : 0.07), 9, dt);
    for (const b of this.bat) { b.ring.rotation.y = b.yaw - this.root.rotation.y; b.kick *= Math.exp(-dt * 11); b.gun.rotation.x = b.pitch; b.gun.position.z = -(b.R) + b.kick * 1.3; }
    if (this.fall < 0) this.head.rotation.y = this.headYaw - this.root.rotation.y;
    this.bombGain.value = this.armed === 4 ? 2 : this.armed === 3 ? (Math.sin(G.time * 29) * Math.sin(G.time * 6.7) > 0.25 ? 1.8 : 0.05) : this.armed ? (Math.sin(G.time * (this.armed > 1 ? 22 : 9)) > 0 ? 1.7 : 0.12) : 0.8;
    if (this.fall >= 0) this.updateFall(dt); this.see(dt); this.shown.value = this.vis.value * (1 - 0.95 * this.cloak);
    const g = this.fall >= 0 ? Math.max(0, 1 - this.fall / 3) : this.gain.value * clamp(this.up * 3 - 1.2);
    setGlow(this.i, _v.set(this.x, Math.max(6, this.root.position.y + HEIGHT * 0.5), this.z), 0xff1606, (0.085 * (1 - 0.8 * this.cloak) + this.flick * 0.2) * g * lerp(0.1, 1, this.vis.value), 9);
  }
  // Runtuh seperti cerobong: tiap ruas tertinggal sedikit dari ruas di bawahnya.
  updateFall(dt) {
    this.fall += dt; const t = this.fall; this.root.rotation.y = 0; this.gain.value = t < 2.4 ? (Math.random() < 0.5 ? 1.4 : 0.1) : damp(this.gain.value, 0, 2, dt);
    const dx = Math.sin(this.fallDir), dz = Math.cos(this.fallDir), ang = (q) => q <= 0 ? 0 : Math.min(1.53, 0.012 * (Math.exp(q * 1.02) - 1) + 0.016 * q * q), sink = Math.min(9, t * t * 1.4);
    let px = 0, py = -sink, pz = 0; const ax = _a.set(dz, 0, -dx);
    for (let k = 0; k <= NSEG; k++) {
      const o = k < NSEG ? this.segs[k] : this.head, a = k === 0 ? Math.min(0.2, ang(t) * 0.5) : ang(t - 0.12 * k + 0.12);
      o.position.set(px, py, pz); o.quaternion.setFromAxisAngle(ax, a);
      const wx = this.x + px, wz = this.z + pz, wy = this.baseY + py;
      if (a > 1.47 && !this.landed[k]) { this.landed[k] = true; const gx = wx + dx * 12, gz = wz + dz * 12, gy = groundY(gx, gz); explode(gx, gy, gz, 3.4, { red: false, glow: 1.2 }); smoke(gx, gy, gz, 9, 16, [0.13, 0.12, 0.115], 9, 3.2, 0.1, 0.7, 1.4); G.shake = Math.max(G.shake, 1.5); SFX.boom(gx, gy, gz, 3); }
      if (t < 5.5 && Math.random() < dt * 5) { const s = SEG * Math.random(); smoke(wx + dx * s * Math.sin(a), Math.max(1, wy + s * Math.cos(a)), wz + dz * s * Math.sin(a), 1, 9, [0.1, 0.095, 0.09], 5, 2, 0.6, 0.6); sparks(wx, Math.max(1, wy), wz, 8, 14, 9, 3, 0.7); }
      const L = SEG * (k === 0 ? 0.92 : 1); px += dx * Math.sin(a) * L; pz += dz * Math.sin(a) * L; py += Math.cos(a) * L;
      if (this.baseY + py < groundY(this.x + px, this.z + pz) + 2 && k > 0) py = groundY(this.x + px, this.z + pz) + 2 - this.baseY;
    }
  }
}
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _e = new THREE.Vector3();
export function buildTurrets(scene) { for (let i = 0; i < 3; i++) turrets.push(new Turret(scene, i)); }
