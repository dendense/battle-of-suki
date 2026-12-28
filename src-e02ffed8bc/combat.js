// Proyektil, sasaran baterai turret, sinar besar, dan kerusakan.
import * as THREE from 'three';
import { G, fxMat, setGlow, clamp, lerp, rand, pick, damp, angDamp, yawTo } from './env.js';
import { groundY, pointHit } from './world.js';
import { explode, streak, sparks, smoke, flash, ricochet, FX } from './fx.js';
import { hullHit } from './ships.js';
import { cloakAt } from './cloak.js';
import { turrets, HEIGHT } from './turret.js';
import { SFX } from './audio.js';
import { Pool } from './pool.js';

const boltPool = new Pool(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, src: 0, air: false, steel: false, rock: false })), tracePool = new Pool(() => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, L: 0, s: 0, col: null, w: 0, speed: 0, spark: true }), (t) => { t.spark = true; t.col = null; });
export const bolts = boltPool.live, tracers = tracePool.live;
export function addBolt(x, y, z, vx, vy, vz, life, src, air = false) { const b = boltPool.take(); b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.life = life; b.src = src; b.air = air; b.steel = b.rock = false; return b; }
// Diisi main.js: siapa yang bisa terkena dan siapa yang boleh dibidik.
export const hooks = { blast: () => {}, boltNear: () => false, target: () => null, lockPlayer: () => {}, megaPath: () => null };
const V = new THREE.Vector3(), M = new THREE.Vector3(), D = new THREE.Vector3(), HN = new THREE.Vector3();
// Peluru atau laser mengenai badan pesawat: percikan, pecahan yang terpental, dan dengingnya
function clang(x, y, z, vx, vy, vz, s = 1) { const [ax, ay, az, bx, by, bz, end] = ricochet(x, y, z, HN, vx, vy, vz, s); if (Math.random() < 0.8) tracer(ax, ay, az, bx, by, bz, [9, 2.6, 0.8], 0.055, 230, end); SFX.ricochet(x, y, z); }

export function fireBolt(t, b, spread) {
  t.muzzle(b, M); const s = (b.n % 4), ox = (s & 1 ? 1.35 : -1.35), oy = (s & 2 ? 0.75 : -0.75);
  M.x += Math.cos(b.yaw) * ox; M.z -= Math.sin(b.yaw) * ox; M.y += oy;
  D.set(b.tgt.x + rand(-spread, spread), b.tgt.y, b.tgt.z + rand(-spread, spread)).sub(M).normalize();
  addBolt(M.x, M.y, M.z, D.x * 390, D.y * 390, D.z * 390, 2.5, t.i);
  b.kick = 1; t.flick = Math.min(1.6, t.flick + 0.45); flash(M.x, M.y, M.z, 0xff2408, 900, 70, 0.09); const k = 1 - 0.85 * t.cloak;
  FX.add.add(M.x, M.y, M.z, 0, 0, 0, 0.09, 9 * k, 1.3 * k, 0.5 * k, 1, 3.2, 1.6, 0, 0, 3); SFX.laser(M.x, M.y, M.z);
}
export function tracer(ax, ay, az, bx, by, bz, col, w = 0.022, speed = 340, spark = true) { const L = Math.hypot(bx - ax, by - ay, bz - az) || 1; const t = tracePool.take(); t.x = ax; t.y = ay; t.z = az; t.dx = (bx - ax) / L; t.dy = (by - ay) / L; t.dz = (bz - az) / L; t.L = L; t.s = 0; t.col = col; t.w = w; t.speed = speed; t.spark = spark; }

function updateBatteries(dt) {
  for (const t of turrets) {
    if (!t.active || !t.fire) continue;
    for (const b of t.bat) {
      b.t -= dt;
      if (b.st === 'idle' && b.t <= 0) { const q = hooks.target(t, b); if (!q) { b.t = 0.6; continue; } b.q = q; b.st = 'aim'; b.t = rand(0.75, 1.15) + (q.player ? 0.45 : 0); if (q.player) hooks.lockPlayer(t); }
      if (b.st !== 'idle') {
        const q = b.q; if (b.st === 'aim' && q.get) q.get(b.tgt); if (b.st === 'fire' && q.sweep) { b.tgt.x += q.sweep[0] * dt; b.tgt.z += q.sweep[1] * dt; b.tgt.y = groundY(b.tgt.x, b.tgt.z) + 0.3; }
        const dx = b.tgt.x - t.x, dz = b.tgt.z - t.z, dy = b.tgt.y - (t.baseY + b.h); b.yaw = angDamp(b.yaw, yawTo(dx, dz), 7, dt); b.pitch = damp(b.pitch, Math.atan2(dy, Math.hypot(dx, dz) - b.R), 8, dt);
        if (b.st === 'aim') { t.muzzle(b, M); const f = 0.25 + 0.75 * Math.random(); const u = t.cloak > 0.1 ? Math.min(0.9, 64 / (Math.hypot(dx, dz) || 1)) : 0; streak(lerp(M.x, b.tgt.x, u), lerp(M.y, b.tgt.y, u), lerp(M.z, b.tgt.z, u), b.tgt.x, b.tgt.y, b.tgt.z, 0.018, 1.8 * f, 0.12 * f, 0.05 * f, 0); if (b.t <= 0) { b.st = 'fire'; b.n = q.n || 10; b.t = 0; } }
        else if (b.t <= 0) { fireBolt(t, b, q.spread); b.n--; b.t = 0.085; if (b.n <= 0) { b.st = 'idle'; b.t = rand(1.1, 3) * (G.mode === 'play' ? 1.15 : 0.7); } }
      }
    }
    const f = t.bat[0]; t.headYaw = angDamp(t.headYaw, mega.t === t && mega.st !== 'idle' ? yawTo(mega.x - t.x, mega.z - t.z) : f.yaw, 1.4, dt);
  }
}
function updateBolts(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; let dead = false; b.life -= dt; const n = 6, h = dt / n;
    for (let k = 0; k < n && !dead; k++) {
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; if (b.air) continue; const gy = groundY(b.x, b.z);
      if (hooks.boltNear(b)) dead = true; else if (b.y < gy + 11 && hullHit(b.x, b.y, b.z, HN)) { dead = b.steel = true; clang(b.x - b.vx * h * 0.5, b.y - b.vy * h * 0.5, b.z - b.vz * h * 0.5, b.vx, b.vy, b.vz); } else if (b.y <= gy) { b.y = gy; dead = true; }
      else if (b.y < gy + 12) { const c = pointHit(b.x, b.y, b.z); if (c && !(c.tag === 'turret' && c.turret.i === b.src)) { dead = true; b.rock = true; } }
    }
    if (dead || b.life < 0) {
      if (b.steel) hooks.blast(b.x, b.y, b.z, 0.9, 30, 'bolt', b); else if (b.life >= 0) { if (b.y < 0.1) smoke(b.x, 0.2, b.z, 5, 2.4, [0.22, 0.24, 0.25], 1.2, 6, 0.3, 0.6); explode(b.x, b.y, b.z, b.rock ? 0.7 : 0.95); hooks.blast(b.x, b.y, b.z, b.rock ? 1.1 : 2.3, 62, 'bolt', b); SFX.impact(b.x, b.y, b.z); }
      boltPool.drop(i); continue;
    }
    const L = 0.026, k = 1 - 0.94 * cloakAt(b.x, b.y, b.z); streak(b.x - b.vx * L, b.y - b.vy * L, b.z - b.vz * L, b.x, b.y, b.z, 0.13, 12 * k, 0.42 * k, 0.12 * k);
  }
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i]; t.s += t.speed * dt; const e = Math.min(t.s, t.L), a = Math.max(0, Math.min(t.s - 7, t.L)); streak(t.x + t.dx * a, t.y + t.dy * a, t.z + t.dz * a, t.x + t.dx * e, t.y + t.dy * e, t.z + t.dz * e, t.w, t.col[0], t.col[1], t.col[2]);
    if (t.s >= t.L + 5) { if (t.spark) { const x = t.x + t.dx * t.L, y = t.y + t.dy * t.L, z = t.z + t.dz * t.L; if (t.spark !== true) t.spark(x, y, z, t.dx, t.dy, t.dz); else sparks(x, y, z, 4, 4, 5, 3, 1.4), smoke(x, y, z, 1, 0.5, [0.1, 0.1, 0.1], 0.7, 0.8, 0, 0.5); } tracePool.drop(i); }
  }
}

/* Sinar besar dari kepala turret: garis bidik di tanah dulu, lalu menyapu. */
export const mega = { st: 'idle', cd: 12, time: 0, x: 0, z: 0, t: null, path: null, dur: 2.6 };
let beam;
export function buildCombat(scene) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  beam = new THREE.Mesh(g, fxMat({ side: THREE.DoubleSide, uniforms: { uL: { value: 1 }, uP: { value: 1 } }, vertexShader: 'uniform float uL; varying float vZ; varying vec3 vN,vV,vW; void main(){ vZ=position.z*uL; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*vec3(normal.xy,0.); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uP; varying float vZ; varying vec3 vN,vV,vW; void main(){ float e=abs(dot(normalize(vN),vV)); float n=.75+.5*vnoise(vec3(vZ*.3-uTime*60.,vW.xy*.6)); float c=smoothstep(.55,1.,e); gl_FragColor=vec4((vec3(5.5,.42,.12)*pow(e,1.6)+vec3(9.,5.2,3.6)*c)*n*uP*(.2+.8*fogT(vW)),1.); }' }));
  beam.frustumCulled = false; beam.visible = false; beam.renderOrder = 9; scene.add(beam);
}
export function startMega(t, path, aim = 2.3, dur = 2.6) { if (!t.active) return false; Object.assign(mega, { st: 'aim', time: 0, t, path, aim, dur, x: path[0], z: path[1], step: 0 }); SFX.charge(t.x, HEIGHT, t.z, aim); return true; }
function updateMega(dt) {
  const m = mega; beam.visible = false;
  if (m.st === 'idle') { if (G.mode === 'play' && (m.cd -= dt) <= 0) { m.cd = rand(16, 26); const L = turrets.filter((t) => t.active); if (L.length) { const t = pick(L), p = hooks.megaPath(t); if (p) startMega(t, p); } } setGlow(3, V.set(0, -99, 0), 0, 0); return; }
  if (!m.t.active) { m.st = 'idle'; return; }
  m.time += dt; const [ax, az, bx, bz] = m.path, E = m.t.eye(M);
  if (m.st === 'aim') {
    const f = clamp(m.time / m.aim), p = 0.5 + 0.5 * Math.sin(G.time * (14 + 26 * f)); m.x = lerp(ax, bx, (m.time * 0.9) % 1); m.z = lerp(az, bz, (m.time * 0.9) % 1);
    const gy = groundY(m.x, m.z); streak(E.x, E.y, E.z, m.x, gy, m.z, 0.05, 3, 0.2, 0.08, 0);
    for (let k = 0; k < 16; k++) { const u = k / 16, v = (k + 0.8) / 16, x0 = lerp(ax, bx, u), z0 = lerp(az, bz, u), x1 = lerp(ax, bx, v), z1 = lerp(az, bz, v), i = (0.5 + 1.8 * f) * (0.5 + p); streak(x0, groundY(x0, z0) + 0.22, z0, x1, groundY(x1, z1) + 0.22, z1, 0.13, 3.2 * i, 0.22 * i, 0.08 * i, 0); }
    FX.add.add(E.x, E.y, E.z, 0, 0, 0, 0.07, 7 * f, 0.8 * f, 0.3 * f, 1, 10 + 16 * f, 8 + 10 * f, 0, 0, 3); m.t.flick = Math.max(m.t.flick, f);
    if (m.time >= m.aim) { m.st = 'fire'; m.time = 0; m.step = 0; SFX.mega(); }
  } else {
    const f = clamp(m.time / m.dur); m.x = lerp(ax, bx, f); m.z = lerp(az, bz, f); const gy = groundY(m.x, m.z);
    V.set(m.x, gy, m.z); const L = E.distanceTo(V), w = 1.15 * Math.min(1, m.time * 9) * (1 - Math.pow(f, 14)); beam.visible = true; beam.position.copy(E); beam.lookAt(V); beam.scale.set(w, w, L); beam.material.uniforms.uL.value = L; beam.updateMatrixWorld();
    setGlow(3, D.set(m.x, gy + 5, m.z), 0xff2408, 1.2, 5); m.t.flick = 1.4; G.shake = Math.max(G.shake, clamp(1.2 - G.camera.position.distanceTo(V) / 90) * 0.7);
    const sL = Math.hypot(bx - ax, bz - az) * f; while (m.step < sL) { m.step += 2.8; explode(m.x + rand(-1, 1), gy, m.z + rand(-1, 1), 1.75); hooks.blast(m.x, gy, m.z, 4.4, 180, 'mega', m); if (hullHit(m.x, gy + 1.6, m.z, HN)) clang(m.x, gy + 2.4, m.z, m.x - E.x, gy - E.y, m.z - E.z, 1.8); SFX.impact(m.x, gy, m.z, 1.8); }
    if (f >= 1) m.st = 'idle';
  }
}
export function resetCombat() { boltPool.reset(); tracePool.reset(); mega.st = 'idle'; mega.cd = 16; if (beam) beam.visible = false; }
export function updateCombat(dt) { updateBatteries(dt); updateMega(dt); updateBolts(dt); }
