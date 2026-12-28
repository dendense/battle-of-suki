// Pantulan planar: adegan digambar sekali lagi dari kamera yang dicerminkan pada bidang air, lalu dibaca oleh genangan dan laut (lihat MIRROR di env.js).
import * as THREE from 'three';
import { G, U, clamp, damp } from './env.js';
import { W, groundY } from './world.js';
import { VIEW, mobile } from './screen.js';

const cam = new THREE.PerspectiveCamera(), N = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), D = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Vector4(), S = new THREE.Vector4(), plane = new THREE.Plane(), size = new THREE.Vector2(), old = new THREE.Vector3(1e6, 0, 0);
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
export const MIR = { scale: mobile ? 0.25 : 0.42, every: mobile ? 3 : 2, on: true, h: 0, n: 0 };
let rt;
export function buildMirror() { rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0 }); U.uMir.value = rt.texture; }
export function sizeMirror(w, h) { rt.setSize(Math.max(16, w * MIR.scale | 0), Math.max(16, h * MIR.scale | 0)); old.x = 1e6; }
// Tinggi bidang cermin mengikuti tanah di depan kamera; di tepi laut bidangnya permukaan air
function level(c) { c.getWorldDirection(D); const p = c.position; let h = 0; for (const r of [2, 6, 12, 20]) h += Math.max(0, groundY(p.x + D.x * r, p.z + D.z * r)) * 0.25; return h * clamp((232 - p.z - D.z * 14) / 14); }
export function updateMirror() {
  const c = G.camera, r = G.renderer, high = c.position.y - Math.max(0, groundY(c.position.x, c.position.z)), use = MIR.on && U.uAlt.value < 0.5 && W.rainMin.value < 5 && high < 60; if (!use) { U.uMirOn.value = 0; return; }
  c.updateMatrixWorld(); const cut = c.position.distanceTo(old) > 2; old.copy(c.position); if (++MIR.n % MIR.every && !cut) return; const h = level(c); MIR.h = cut ? h : damp(MIR.h, h, 4, G.dt * MIR.every);
  // Kamera cermin. Geometri di bawah bidang dipotong lewat bidang dekat yang dimiringkan
  c.getWorldDirection(D); P.copy(c.position); P.y = 2 * MIR.h - P.y; T.copy(P).add(D.setY(-D.y)); cam.position.copy(P); cam.up.set(0, 1, 0).applyQuaternion(c.quaternion).reflect(N); cam.lookAt(T); cam.near = c.near; cam.far = c.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(c.projectionMatrix); U.uMirM.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  plane.setFromNormalAndCoplanarPoint(N, T.set(0, MIR.h - 0.25, 0)).applyMatrix4(cam.matrixWorldInverse); Q.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const m = cam.projectionMatrix, e = m.elements; S.set((Math.sign(Q.x) + e[8]) / e[0], (Math.sign(Q.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); Q.multiplyScalar(2 / Q.dot(S)); e[2] = Q.x; e[6] = Q.y; e[10] = Q.z + 1; e[14] = Q.w; cam.projectionMatrixInverse.copy(m).invert();
  // Yang tidak perlu dipantulkan: tanah dan laut sendiri, hujan, kabut tipis, dan lengan pemain
  const hide = [W.terrain, W.sea, W.rainMesh, W.splashMesh, W.mist, ...c.children, ...(mobile ? MIR.skip || [] : [])].filter((o) => o && o.visible), sm = r.shadowMap.needsUpdate; for (const o of hide) o.visible = false; r.shadowMap.needsUpdate = false; U.uMirOn.value = 0;
  const t = r.getRenderTarget(); r.setRenderTarget(rt); r.clear(); r.render(G.scene, cam); r.setRenderTarget(t); r.shadowMap.needsUpdate = sm; for (const o of hide) o.visible = true; U.uMirOn.value = 1;
}
