// Kontrol orang pertama, shield lengan, dan guncangan kamera. Pemain tidak menembak: senapannya disandang di punggung.
import * as THREE from 'three';
import { G, U, clamp, lerp, damp, rand, panelMat, fxMat } from './env.js';
import { Builder } from './geo.js';
import { BOUNDS, groundY, pushOut } from './world.js';
import { player } from './army.js';
import { SHIELD_GLSL } from './soldiers.js';
import { FX, flash } from './fx.js';
import { SFX } from './audio.js';
import { HUD } from './hud.js';

export const keys = {}, mouse = { dx: 0, dy: 0 };
// Shield hanya bisa dipakai sambil jongkok: saat berdiri pelatnya tidak menutupi kaki. Setiap selesai dipakai, dayanya harus penuh dulu.
// on: shield menyala, e: sisa daya, k: seberapa terbuka, flat: sedang isi ulang, tip: petunjuk "jongkok dulu"
export const P = { ry: 0, rp: 0, sp: 0, roll: 0, amp: 0, ev: 0, dip: 0, dv: 0, yaw: 0, pitch: 0, on: false, e: 1, k: 0, flat: false, used: 0, bob: 0, kick: 0, sway: [0, 0], stepT: 0, vy: 0, air: false, sprint: false, regen: 0, scanCd: 0, scanT: 9, sens: 1 };
const LAST = 5, REFILL = 6.5, CRAWL = 3.1; // detik menyala terus dan detik mengisi dari kosong
let vm, armL, armR, plate, gauge; const V = new THREE.Vector3(), D = new THREE.Vector3(), SU = { uK: { value: 0 }, uE: { value: 1 }, uH: { value: new THREE.Vector3(0, 0, 9) } };

function armGeo(S) {
  // Lengan bawah kanan/kiri: siku di titik nol, tangan mengarah ke -z
  const b = new Builder().set({ color: 0x1b2024 });
  b.limb([0, 0, 0.16], [0, 0, -0.24], 0.058, 0.036, { seg: 14 }).limb([0, 0, -0.2], [0, -0.004, -0.275], 0.041, 0.037, { seg: 12, color: 0x101213 });
  b.box(0.088, 0.05, 0.27, { pos: [0, 0.034, -0.05], color: 0x4b555c, bevel: 0.018 }).box(0.07, 0.022, 0.2, { pos: [0, 0.066, -0.05], color: 0x2d3337, bevel: 0.008 }).box(0.1, 0.03, 0.05, { pos: [0, 0.03, 0.09], color: 0x67747c, bevel: 0.01 });
  for (const s of [-1, 1]) { b.box(0.014, 0.05, 0.24, { pos: [s * 0.05, 0.022, -0.055], color: 0x67747c, bevel: 0.005 }); b.box(0.005, 0.012, 0.19, { pos: [s * 0.059, 0.026, -0.055], color: 0x2fd6ff, emis: 0.4, bevel: 0 }); }
  for (const z of [-0.165, 0.07]) b.cyl(0.02, 0.024, 0.022, 12, { pos: [0, 0.074, z], color: 0x15181a }).cyl(0.011, 0.011, 0.026, 10, { pos: [0, 0.076, z], color: 0x7fe6ff, emis: 0.45 });
  // Kepalan bersarung
  b.sph(0.043, 14, 10, { pos: [0, 0, -0.3], scale: [0.98, 0.78, 1.15], color: 0x121517 }).box(0.062, 0.016, 0.052, { pos: [0, 0.032, -0.298], color: 0x3a4349, bevel: 0.007 });
  for (let k = 0; k < 4; k++) { const x = -0.029 + k * 0.0193, z = -0.34 + Math.abs(k - 1.4) * 0.004; b.limb([x, 0.014, z + 0.012], [x, -0.004, z - 0.02], 0.0112, 0.0105, { seg: 8, color: 0x1b2022 }).limb([x, -0.004, z - 0.02], [x, -0.034, z - 0.004], 0.0105, 0.0095, { seg: 8, color: 0x171b1d }).sph(0.0112, 8, 6, { pos: [x, -0.004, z - 0.02], color: 0x1b2022 }).box(0.015, 0.008, 0.018, { pos: [x, 0.024, z + 0.012], color: 0x3a4349, bevel: 0.003 }); }
  b.limb([S * -0.038, -0.008, -0.275], [S * -0.03, -0.034, -0.33], 0.0135, 0.0115, { seg: 8, color: 0x171b1d });
  return b.build();
}
export function buildPlayer(scene) {
  const mat = panelMat({ scale: 9, rough: 0.42, metal: 0.45, key: 'gun' }), mk = (S) => { const g = new THREE.Group(), m = new THREE.Mesh(armGeo(S), mat); m.frustumCulled = false; m.renderOrder = 3; g.add(m); return g; };
  vm = new THREE.Group(); armL = mk(-1); armR = mk(1); vm.add(armL, armR); G.camera.add(vm); scene.add(G.camera);
  gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.17).rotateX(-Math.PI / 2).translate(0, 0, -0.085), new THREE.MeshBasicMaterial({ fog: false })); gauge.position.set(0, 0.0785, 0.035); gauge.renderOrder = 4; armL.add(gauge);
  // Pelat shield melengkung di depan pemain; bagian tengah dibuat hampir bening supaya medan tetap terlihat
  plate = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.72, 40, 12, true, Math.PI - 0.74, 1.48), fxMat({ side: THREE.DoubleSide, uniforms: SU,
    vertexShader: 'uniform float uK; varying vec2 vU; void main(){ vU=uv*2.-1.; vec3 p=position; p.x=mix(-.3,p.x,uK); p.y=mix(-.35,p.y,uK*uK); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: SHIELD_GLSL + `uniform float uK,uE; uniform vec3 uH; varying vec2 vU; void main(){ vec2 a=abs(vU); float edge=max(max(a.x,a.y),(a.x+a.y)*.62); if(edge>1.) discard; float r=length(vU), hx=smoothstep(.42,.49,hexE(vU*vec2(6.,5.))), rim=smoothstep(.93,.99,edge), glow=smoothstep(.55,1.,edge);
      float d=distance(vU*vec2(1.2,1.),uH.xy*vec2(1.2,1.)), t=uH.z, ring=exp(-pow((d-t*2.6)*6.,2.))*exp(-t*3.), core=exp(-d*3.2)*exp(-t*5.), n=vnoise(vec3(vU*4.,uTime*1.6));
      float fl=uE<.3?.5+.5*step(.4,fract(sin(floor(uTime*18.))*437.5)):1.; float i=(.003+.03*hx*(.3+glow*1.6)+.075*glow*(.4+n)+.5*rim)*fl+(ring*.7+core*.7)*(.18+hx);
      gl_FragColor=vec4(mix(shieldCol(uE),vec3(1.,.82,.66),clamp(core+ring*.5,0.,1.))*i*uK*1.25,1.); }` }));
  plate.position.set(-0.04, -0.12, 0.12); plate.frustumCulled = false; plate.renderOrder = 12; vm.add(plate);
}
export const showGun = (v) => { vm.visible = v; };
export function placePlayer(x, z, yaw) { player.x = x; player.z = z; player.y = groundY(x, z); player.vx = player.vz = 0; P.vy = P.dip = P.dv = P.ev = P.ry = P.rp = P.roll = P.amp = 0; P.yaw = yaw; P.pitch = 0; player.crouch = false; }
export function revive() { player.hp = 100; player.alive = true; P.on = P.flat = false; P.e = 1; P.k = P.ev = P.dip = P.dv = 0; P.regen = 0; }

export function toggleShield() {
  if (G.mode !== 'play' || !player.alive) return; if (P.on) return lowerShield(); const low = player.crouch && !P.air; if (P.flat || !low) { SFX.beep(false); P.deny = 0.5; if (!low) P.tip = 2.2; return; } P.on = true; P.tip = 0; P.used++; SU.uH.value.z = 9; SFX.shieldUp();
}
// Sekali diturunkan, shield masuk masa isi ulang. Pemakaian singkat pun tetap kena jeda minimal.
function lowerShield() { P.on = false; P.flat = true; P.e = Math.min(P.e, 0.8); SFX.shieldDown(); }
export function breakShield() {
  if (!P.on) return; P.on = false; P.e = 0; P.flat = true; P.k = 0; SFX.shieldBreak(null); G.shake = Math.max(G.shake, 0.45); const c = G.camera;
  for (let k = 0; k < 34; k++) { V.set(rand(-0.9, 0.9), rand(-0.8, 0.6), -1.3).applyQuaternion(c.quaternion); D.copy(V).normalize(); FX.add.add(c.position.x + V.x, c.position.y + V.y, c.position.z + V.z, D.x * rand(1, 5), D.y * 2 + rand(0, 3), D.z * rand(1, 5), rand(0.3, 0.8), 0.9, 3.6, 5.4, 1, 0.035, 0.01, 9, 0.8, 2); }
}
// Shield menahan peluru dan pecahan dari arah depan. Laser besar menembusnya dan langsung menjatuhkan pemain.
player.hurt = (dmg, x, z, blast, kind) => {
  if (!player.alive || G.mode !== 'play' || G.god) return; const dx = x - player.x, dz = z - player.z, L = Math.hypot(dx, dz) || 1, safe = G.grace > 0;
  if (kind !== 'mega' && P.k > 0.5 && (L < 0.8 || (-dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw)) / L > -0.25)) {
    if (G.time < (P.absT || 0)) return; P.absT = G.time + 0.09; const a = Math.atan2(-dx, -dz) - P.yaw, s = Math.atan2(Math.sin(a), Math.cos(a)); SU.uH.value.set(clamp(-s / 0.74, -0.85, 0.85), rand(-0.5, 0.35), 0); SFX.shieldHit(null); G.shake = Math.max(G.shake, 0.2); P.kick = 1; V.set(0, 0, -1.6).applyQuaternion(G.camera.quaternion).add(G.camera.position); flash(V.x, V.y, V.z, 0x8fdcff, 30, 12, 0.12); P.saved = (P.saved || 0) + 1;
    if (!safe && (P.e -= 0.05 + dmg * 0.009) <= 0) breakShield(); return;
  }
  if (safe || G.time < (P.hitT || 0)) return; if (kind === 'mega') { breakShield(); dmg = 200; } P.hitT = G.time + 0.55; player.hp -= dmg; P.regen = 0; HUD.hurt(dmg, Math.atan2(dx, dz), P.yaw); SFX.hurt(); G.shake = Math.max(G.shake, blast ? 0.9 : 0.28); if (player.hp <= 0) { player.hp = 0; player.alive = false; G.onDown && G.onDown(x, z); }
};
export function scan() { if (P.scanCd > 0 || G.mode !== 'play') return; P.scanCd = 7; P.scanT = 0; U.uScan.value.set(player.x, player.z, 0, 1); SFX.scan(); G.onScan && G.onScan(); }

export function updatePlayer(dt) {
  P.scanT += dt; P.scanCd = Math.max(0, P.scanCd - dt); U.uScan.value.z = P.scanT * 85; U.uScan.value.w = Math.max(0, 1 - P.scanT / 2.4);
  const c = G.camera, on = player.alive; const s = 0.0021 * P.sens; // Sisa gerakan mouse disebar ke beberapa gambar supaya putaran kamera halus tanpa terasa tertinggal
  P.ry += mouse.dx * s; P.rp += mouse.dy * s; { const f = 1 - Math.exp(-30 * dt), y = P.ry * f, p = P.rp * f; P.ry -= y; P.rp -= p; P.yaw -= y; P.pitch = clamp(P.pitch - p, -1.5, 1.5); } P.sway[0] = damp(P.sway[0], clamp(-P.ry * 0.9, -0.05, 0.05), 9, dt); P.sway[1] = damp(P.sway[1], clamp(P.rp * 0.9, -0.05, 0.05), 9, dt); mouse.dx = mouse.dy = 0;
  let fx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), fz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0); const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L; if (!on) fx = fz = 0;
  const hurry = (keys.ShiftLeft || keys.ShiftRight) && fz < 0; if (hurry && !P.air) player.crouch = false; P.sprint = !!hurry && !player.crouch; const sp = P.sp = damp(P.sp || 4.7, player.crouch ? CRAWL : (P.sprint ? 6.8 : 4.7), 5, dt), acc = P.air ? 1.6 : (fx || fz ? 7.5 : 9), cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
  const ax = (fx * cy + fz * sy) * sp, az = (fz * cy - fx * sy) * sp; player.vx = damp(player.vx, ax, acc, dt); player.vz = damp(player.vz, az, acc, dt); player.x += player.vx * dt; player.z += player.vz * dt; pushOut(player, 0.45, player.y); player.x = clamp(player.x, BOUNDS.x0, BOUNDS.x1); player.z = clamp(player.z, BOUNDS.z0, BOUNDS.z1);
  const g = groundY(player.x, player.z); if (keys.Space && !P.air && on) { P.vy = 5.2; P.air = true; keys.Space = false; player.crouch = false; } if (P.air) { P.vy -= 15 * dt; player.y += P.vy * dt; if (player.y <= g) { player.y = g; P.air = false; P.kick = 0.4; P.dv = P.vy * 0.36; SFX.step(true); } } else player.y = damp(player.y, g, 13, dt);
  // Pegas: mata turun dan naik dengan percepatan saat jongkok, lutut meredam pendaratan
  P.dv += (-150 * P.dip - 17 * P.dv) * dt; P.dip = Math.max(-0.34, P.dip + P.dv * dt);
  { const w = on ? 11.5 : 6, to = on ? (player.crouch ? 1.02 : 1.68) : 0.25; P.ev += (w * w * (to - player.eye) - 2 * w * P.ev) * dt; player.eye += P.ev * dt; }
  const v = Math.hypot(player.vx, player.vz), b0 = P.bob; if (!P.air) P.bob += v * dt * lerp(player.crouch ? 2.1 : 1.75, 1.42, P.sr || 0); if (v > 1 && !P.air && Math.floor(P.bob / Math.PI) !== Math.floor(b0 / Math.PI)) SFX.step(P.sprint);
  // Daya shield: berkurang selama menyala, terisi lagi saat turun
  P.tip = Math.max(0, (P.tip || 0) - dt); if (P.on && (!player.crouch || P.air)) lowerShield();
  if (P.on) { P.e -= dt / LAST; if (P.e <= 0) breakShield(); } else if (P.e < 1 && (P.e = Math.min(1, P.e + dt / REFILL)) >= 1 && P.flat) { P.flat = false; SFX.shieldReady(); }
  P.deny = Math.max(0, (P.deny || 0) - dt); P.k = damp(P.k, P.on ? 1 : 0, P.on ? 14 : 11, dt); SU.uK.value = P.k; SU.uE.value = P.e; SU.uH.value.z += dt; plate.visible = P.k > 0.02;
  P.kick *= Math.exp(-dt * 16); P.regen += dt; if (on && P.regen > 2.4 && player.hp < 100) player.hp = Math.min(100, player.hp + dt * 26); if (on && player.hp < 36 && (P.hb = (P.hb || 0) - dt) < 0) { P.hb = 0.9; SFX.heart(); }
  // Ayunan kepala berbentuk angka delapan: titik terendah tepat saat kaki menapak
  const bA = P.amp = damp(P.amp, P.air ? 0 : Math.min(1, v / 7) * (1 - P.k * 0.4), 6, dt), s1 = Math.sin(P.bob), c1 = Math.cos(P.bob), up = s1 * s1, bx = c1 * 0.024 * bA, by = (up - 0.5) * 0.046 * bA, lat = player.vx * cy - player.vz * sy; P.roll = damp(P.roll, -lat * 0.0034, 5, dt);
  c.position.set(player.x + bx * cy, player.y + player.eye + by + P.dip, player.z - bx * sy); c.rotation.set(P.pitch - Math.sin(2 * P.bob) * 0.0022 * bA + P.dip * 0.12, P.yaw + c1 * 0.0016 * bA, P.roll - c1 * 0.0038 * bA + (on ? 0 : 0.7), 'YXZ'); applyShake(c, dt); c.fov = damp(c.fov, P.sprint && v > 4 ? 82 : 76, 4.5, dt); c.updateProjectionMatrix();
  // Lengan: kiri membawa pelontar shield, kanan hanya terlihat saat berlari
  const t = G.time, sr = P.sprint && v > 5 ? 1 : 0; P.sr = damp(P.sr || 0, sr, 5.5, dt); const q = P.k * P.k * (3 - 2 * P.k), h = 1 - q, sw = Math.sin(P.bob - 0.35), run = P.sr * h, mx = P.sway[0] - lat * 0.0022, my = P.sway[1] + Math.sin(t * 1.6) * 0.003 + clamp(-P.dv * 0.02 - P.ev * 0.012, -0.05, 0.05);
  armL.position.set(lerp(-0.33, -0.33, q) + mx + 0.02 * sw * bA * h, lerp(-0.36 - 0.06 * run + 0.13 * run * sw, -0.265, q) + my - c1 * c1 * 0.014 * bA, lerp(-0.37 - 0.1 * run * sw, -0.45, q) + P.kick * 0.045 * q); armL.rotation.set(lerp(0.42 + 0.35 * run * sw, 0.16, q) - P.kick * 0.05, lerp(-0.42, -1.12, q) + mx * 1.4, lerp(0.35, 0.12, q));
  armR.position.set(0.33 + mx, -0.42 - 0.13 * run * sw - 0.35 * (1 - run) + my, -0.37 + 0.1 * run * sw); armR.rotation.set(0.42 - 0.35 * run * sw, 0.42 + mx * 1.4, -0.35); armR.visible = run > 0.05;
  plate.position.set(-0.04 + mx * 1.5, -0.12 + my * 1.5 - up * 0.012 * bA, 0.12 + P.kick * 0.05); plate.rotation.set(-0.03 - P.kick * 0.02, mx, 0);
  gauge.scale.z = Math.max(0.02, P.e); const low = P.flat || P.e < 0.3, bl = P.deny > 0 ? 0.3 + 0.7 * (Math.sin(t * 40) > 0) : 1; gauge.material.color.setRGB((low ? 3 : 0.4) * bl, (low ? 0.9 : 1.9) * bl, (low ? 0.2 : 2.6) * bl).multiplyScalar(0.4);
}
let sT = 0; export function applyShake(c, dt) { G.shake = Math.max(0, G.shake - dt * (0.55 + G.shake * 1.1)); if (G.shake <= 0) return; sT += dt * 34; const a = Math.min(1.4, G.shake) ** 1.6; c.rotation.x += Math.sin(sT * 1.13) * Math.sin(sT * 0.71 + 2) * 0.045 * a; c.rotation.y += Math.sin(sT * 0.93 + 4) * Math.sin(sT * 0.61) * 0.045 * a; c.rotation.z += Math.sin(sT * 0.83 + 1) * 0.03 * a; c.position.y += Math.sin(sT * 1.31) * 0.06 * a; c.position.x += Math.sin(sT * 0.97 + 3) * 0.05 * a; }
