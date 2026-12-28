// Partikel GPU, garis laser, lampu kilat, jejak ledakan, dan sinar besar.
import * as THREE from 'three';
import { G, U, NG, fxMat, burstGlow, rand, clamp } from './env.js';
import { groundY, groundN, pointHit } from './world.js';
import { Pool } from './pool.js';

const QUAD = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
function quadGeo() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }

class Particles {
  constructor(cap, additive, scene) {
    this.cap = cap; this.i = 0; this.lo = 1e9; this.hi = -1; const g = quadGeo();
    this.at = ['aP', 'aV', 'aC', 'aS', 'aK'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    this.arr = this.at.map((q) => q.array); this.at[0].array.fill(-1e4); g.instanceCount = cap;
    const m = fxMat({
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */`
        attribute vec4 aP,aV,aC,aS,aK; varying vec2 vU; varying vec4 vC; varying vec3 vK;
        void main(){
          float age=uTime-aP.w, l=age/aV.w; if(l<0.||l>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float k=max(aS.w,.001), e=(1.-exp(-k*age))/k; vec3 p=aP.xyz+aV.xyz*e; p.y-=.5*aS.z*age*age;
          float s=mix(aS.x,aS.y,1.-pow(1.-l,2.)); vec4 mv; vU=position.xy;
          if(aK.x>1.5&&aK.x<2.5){ vec3 vel=aV.xyz*exp(-k*age); vel.y-=aS.z*age; vec3 a=(viewMatrix*vec4(p,1.)).xyz, vv=mat3(viewMatrix)*vel; vec3 d=normalize(vv+vec3(1e-4)); vec3 sd=normalize(cross(d,normalize(a))); mv=vec4(a+d*position.y*s*(1.+length(vel)*.09)+sd*position.x*s*.32,1.); }
          else { float r=aK.y+aK.z*age; float c=cos(r),sn=sin(r); mv=viewMatrix*vec4(p,1.); mv.xy+=mat2(c,sn,-sn,c)*position.xy*s; }
          float a=aC.w*(aK.x<.5 ? smoothstep(0.,.10,l)*pow(1.-l,1.4) : pow(1.-l,aK.x<1.5?1.2:.7));
          vec3 col=aC.rgb;
          ${additive ? '' : `vec3 L=uFogCol*3.2+uFlash*vec3(.3,.36,.45); for(int i=0;i<${NG};i++){ vec3 q=p-uGlowPos[i].xyz; L+=uGlowCol[i]*2.4/(1.+.018*dot(q,q)); } col=col*L*3.+aC.rgb*vec3(9.,3.2,.9)*pow(max(0.,1.-l*5.),2.)*aK.w;`}
          vC=vec4(col,a*fogT(p)*smoothstep(.15,1.6,-mv.z)*mix(1.,smoothstep(.95,.22,s/max(-mv.z,.1)),uSoft)); vK=vec3(aK.x,aK.y,l); gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vU; varying vec4 vC; varying vec3 vK;
        void main(){ float r=length(vU); if(r>1.) discard; float a;
          if(vK.x<.5){ float n=vnoise(vec3(vU*1.7+vK.y*9.,vK.z*1.6))*.62+vnoise(vec3(vU*4.1-vK.y*5.,vK.z*2.4))*.38; a=smoothstep(1.,.15,r+(.5-n)*.9)*(.35+.9*n); }
          else if(vK.x<1.5){ float n=vnoise(vec3(vU*2.4+vK.y*9.,vK.z*3.)); a=smoothstep(1.,.0,r+(.55-n)*1.1); a*=a*1.6; }
          else if(vK.x<2.5) a=(1.-abs(vU.x))*(1.-abs(vU.y));
          else a=pow(1.-r,2.5);
          ${additive ? 'gl_FragColor=vec4(vC.rgb*a*vC.a,1.);' : 'gl_FragColor=vec4(vC.rgb,clamp(a*vC.a,0.,1.));'} }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = additive ? 8 : 6; scene.add(mesh);
  }
  add(x, y, z, vx, vy, vz, life, r, g, b, a, s0, s1, grav, drag, kind, heat = 0, delay = 0) {
    const i = this.i; this.i = (i + 1) % this.cap; const k = i * 4, [P, V, C, S, K] = this.arr;
    P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = U.uTime.value + delay; V[k] = vx; V[k + 1] = vy; V[k + 2] = vz; V[k + 3] = life;
    C[k] = r; C[k + 1] = g; C[k + 2] = b; C[k + 3] = a; S[k] = s0; S[k + 1] = s1; S[k + 2] = grav; S[k + 3] = drag;
    K[k] = kind; K[k + 1] = Math.random() * 6.28; K[k + 2] = rand(-0.35, 0.35); K[k + 3] = heat; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  flush() { if (this.hi < 0) return; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = 1e9; this.hi = -1; }
  reset() { this.at[0].array.fill(-1e4); this.at[0].clearUpdateRanges(); this.at[0].needsUpdate = true; }
}

export const FX = { add: null, alpha: null };
const lights = []; const STREAKS = 760; let sk, skA, skN = 0, scorch, scN = 0;

export function buildFX(scene) {
  FX.add = new Particles(3600, true, scene); FX.alpha = new Particles(1900, false, scene);
  for (let k = 0; k < 3; k++) { const l = new THREE.PointLight(0xffffff, 0, 60, 1.8); l.position.y = -500; scene.add(l); lights.push({ l, i: 0, d: 1 }); }
  // Garis laser/peluru: pita menghadap kamera dari A ke B
  const g = quadGeo(); sk = ['iA', 'iB', 'iC'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(STREAKS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); sk.g = g; skA = sk.map((q) => q.array);
  const m = fxMat({ side: THREE.DoubleSide, vertexShader: 'attribute vec4 iA,iB,iC; varying vec2 vU; varying vec4 vC; void main(){ vec3 a=(viewMatrix*vec4(iA.xyz,1.)).xyz, b=(viewMatrix*vec4(iB.xyz,1.)).xyz; vec3 d=normalize(b-a+vec3(1e-5)); vec3 c=mix(a,b,position.y*.5+.5); vec3 s=normalize(cross(d,normalize(c))); float w=iA.w+max(0.,-c.z)*.0011; vU=position.xy; vC=vec4(iC.rgb*fogT(mix(iA.xyz,iB.xyz,.5)),iC.w); gl_Position=projectionMatrix*vec4(c+s*position.x*w+d*position.y*w,1.); }', fragmentShader: 'varying vec2 vU; varying vec4 vC; void main(){ float x=1.-abs(vU.x); float core=smoothstep(.45,.95,x); float e=mix(1.,smoothstep(1.,.1,abs(vU.y)),vC.w); gl_FragColor=vec4((vC.rgb*(x*x*.5+core*1.4)+vec3(core*core*core)*max(vC.r,vC.b)*.10)*e,1.); }' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; scene.add(mesh);
  const c = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fxMat({ blending: THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 vU; varying float vS; varying vec3 vW; void main(){ vU=uv*2.-1.; vS=instanceMatrix[3].x; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec2 vU; varying float vS; varying vec3 vW; void main(){ float r=length(vU); float n=vnoise(vec3(vU*4.,vS)); float a=smoothstep(1.,.2,r+(n-.5)*.7); gl_FragColor=vec4(vec3(.006,.006,.007)+vec3(.8,.12,.02)*smoothstep(.34,.0,r+n*.25)*.0,a*.82*fogT(vW)); }' }), 420);
  c.frustumCulled = false; c.count = 0; c.renderOrder = 1; scene.add(c); scorch = c;
}
export function resetFX() { embers.reset(); FX.add.reset(); FX.alpha.reset(); scorch.count = 0; scN = 0; for (const q of lights) { q.i = 0; q.l.intensity = 0; } }

export function streak(ax, ay, az, bx, by, bz, w, r, g, b, fade = 1) {
  if (skN >= STREAKS) return; const k = skN++ * 4, [A, B, C] = skA;
  A[k] = ax; A[k + 1] = ay; A[k + 2] = az; A[k + 3] = w; B[k] = bx; B[k + 1] = by; B[k + 2] = bz; B[k + 3] = 0; C[k] = r; C[k + 1] = g; C[k + 2] = b; C[k + 3] = fade;
}
export function flash(x, y, z, color, intensity, range, life) {
  let best = lights[0]; for (const q of lights) if (q.i < best.i) best = q;
  if (best.i > intensity * 1.5) return; best.l.position.set(x, y, z); best.l.color.set(color); best.l.distance = range; best.i = intensity; best.d = 1 / life;
}
const _n = new THREE.Vector3(), _o = new THREE.Object3D(), _up = new THREE.Vector3(0, 1, 0);
export function addScorch(x, z, s) {
  const y = groundY(x, z); if (y < 0.15) return; _o.position.set(x, y + 0.04, z); _o.quaternion.setFromUnitVectors(_up, groundN(x, z, _n)); _o.scale.set(s, 1, s); _o.updateMatrix();
  scorch.setMatrixAt(scN % 420, _o.matrix); scN++; scorch.count = Math.min(420, scN); scorch.instanceMatrix.needsUpdate = true;
}
const V = new THREE.Vector3();
export function sparks(x, y, z, n, sp, r = 6, g = 2.2, b = 0.6, up = 1) {
  for (let k = 0; k < n; k++) { const a = rand(6.283), s = sp * rand(0.3, 1); FX.add.add(x, y, z, Math.cos(a) * s, up * s * rand(0.2, 1.3), Math.sin(a) * s, rand(0.25, 0.9), r, g, b, 1, 0.045, 0.02, 12, 1.2, 2); }
}
export function smoke(x, y, z, n, size, col = [0.1, 0.1, 0.11], life = 3, rise = 1.4, heat = 0, a = 0.55, spread = 1) {
  for (let k = 0; k < n; k++) FX.alpha.add(x + rand(-1, 1) * size * 0.3 * spread, y + rand(0.4) * size, z + rand(-1, 1) * size * 0.3 * spread, rand(-1, 1) * size * 0.6 * spread, rise * rand(0.4, 1.5), rand(-1, 1) * size * 0.6 * spread, life * rand(0.6, 1.3), col[0], col[1], col[2], a, size * 0.35, size * rand(0.9, 1.5), -0.05, 1.3, 0, heat);
}
// Ledakan pasir akibat laser atau bom. s = skala (1 = tembakan turret).
export function explode(x, y, z, s = 1, o = {}) {
  const d = G.camera.position.distanceTo(V.set(x, y, z)), nr = clamp(d / 14, 0.12, 1), lod = clamp(1.4 - d / 130, 0.25, 1) , red = o.red ?? true;
  const n = (q) => Math.max(1, Math.round(q * lod * Math.min(2.2, 0.6 + s * 0.4)));
  for (let k = 0; k < n(5); k++) { const a = rand(6.283), v = rand(1, 5) * s; FX.add.add(x, y + 0.3 * s, z, Math.cos(a) * v, rand(1, 6) * s, Math.sin(a) * v, rand(0.18, 0.5) * (0.7 + s * 0.35), red ? 7 : 6, red ? 1.5 : 2.6, red ? 0.4 : 0.6, 1, 0.5 * s, 1.9 * s, 0, 3, 1); }
  FX.add.add(x, y + 0.5 * s, z, 0, 0, 0, 0.16 + 0.05 * s, (red ? 9 : 10) * nr, (red ? 1.7 : 4) * nr, (red ? 0.6 : 1.3) * nr, 1, 3.6 * s, 4.6 * s, 0, 0, 3);
  sparks(x, y + 0.2, z, n(11), 11 * Math.sqrt(s), 7, 2, 0.5, 1.2);
  for (let k = 0; k < n(9); k++) { const a = rand(6.283), v = rand(0.6, 3.4) * Math.sqrt(s); FX.alpha.add(x, y + 0.1, z, Math.cos(a) * v, rand(5, 13) * Math.sqrt(s), Math.sin(a) * v, rand(0.7, 1.5), 0.075, 0.062, 0.05, 0.9, 0.14 * s, 0.42 * s, 14, 0.5, 0); }
  smoke(x, y + 0.2, z, n(4), 2.1 * s, [0.085, 0.08, 0.078], 1.8 + s * 0.8, 1.7 * Math.sqrt(s), 0.7, 0.62);
  addScorch(x, z, 3.4 * s * rand(0.8, 1.25));
  flash(x, y + 1.2 * s, z, red ? 0xff3a18 : 0xff9040, (170 * s * s + 90 * s) * nr, 26 + 16 * s, 0.16 + 0.07 * s);
  if (s > 0.9) burstGlow(V.set(x, y + 1.5 * s, z), red ? 0xff2a10 : 0xff7a2a, 0.2 * Math.min(s, 5) * (o.glow ?? 1), 2.2 * Math.sqrt(s), 0.28 + 0.12 * s);
}
// Peluru menghantam pelat besi: kilat putih, kipas percikan searah pantulan, bara yang memantul di tanah, dan titik logam yang membara.
const embers = new Pool(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, n: 0 })), N = new THREE.Vector3(), R = new THREE.Vector3();
export function ricochet(x, y, z, n, vx, vy, vz, s = 1) {
  const near = clamp(1.5 - G.camera.position.distanceTo(V.set(x, y, z)) / 110, 0.3, 1); N.copy(n); R.set(vx, vy, vz).normalize(); R.addScaledVector(N, -2 * R.dot(N)); if (R.dot(N) < 0.15) R.addScaledVector(N, 0.3); R.normalize(); x += N.x * 0.15; y += N.y * 0.15; z += N.z * 0.15;
  for (let k = 0, m = Math.round(26 * near * s); k < m; k++) { const v = rand(6, 30) * (0.7 + 0.3 * s), j = rand(0.12, 0.6); FX.add.add(x, y, z, (R.x + rand(-j, j)) * v, (R.y + rand(-j, j)) * v + 1, (R.z + rand(-j, j)) * v, rand(0.18, 0.7), 9, rand(3.6, 6), rand(0.9, 2.2), 1, rand(0.03, 0.06), 0.012, 12, 2.1, 2); }
  for (let k = 0, m = Math.round(12 * near * s); k < m; k++) { const a = rand(6.283), v = rand(2, 9); FX.add.add(x, y, z, Math.cos(a) * v + N.x * 4, rand(1, 7), Math.sin(a) * v + N.z * 4, rand(0.4, 1.1), 7, 2.4, 0.6, 1, 0.04, 0.015, 12, 0.9, 2); }
  for (let k = 0, m = Math.round(5 * near * s); k < m && embers.live.length < 90; k++) { const v = rand(4, 13), e = embers.take(); e.x = x; e.y = y; e.z = z; e.vx = (R.x + rand(-0.6, 0.6)) * v; e.vy = rand(2, 7); e.vz = (R.z + rand(-0.6, 0.6)) * v; e.t = rand(0.9, 1.9); e.n = 0; }
  FX.add.add(x, y, z, 0, 0, 0, 0.09, 12, 9, 6, 1, 1.9 * s, 0.5, 0, 0, 3); FX.add.add(x, y, z, 0, 0, 0, rand(0.9, 1.7), 5, 1.3, 0.25, 1, 0.3, 0.16, 0, 0, 3); smoke(x, y, z, 1, 0.8, [0.12, 0.12, 0.125], 0.9, 0.9, 0.4, 0.4); flash(x + N.x, y + N.y, z + N.z, 0xffc070, 150 * near, 20, 0.12);
  // Pecahan peluru terpental jauh; berhenti di tanah atau batu
  let L = 0, mx = x, my = y, mz = z; const jx = R.x + rand(-0.14, 0.14), jy = R.y + rand(-0.02, 0.26), jz = R.z + rand(-0.14, 0.14), max = rand(35, 95); for (; L < max; L += 2.5) { mx += jx * 2.5; my += jy * 2.5; mz += jz * 2.5; if (L > 3 && (my < groundY(mx, mz) || pointHit(mx, my, mz))) break; }
  return [x, y, z, mx, my, mz, L < max];
}
function updateEmbers(dt) {
  for (let i = embers.live.length - 1; i >= 0; i--) {
    const e = embers.live[i], ox = e.x, oy = e.y, oz = e.z; e.t -= dt; e.vy -= 13 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; const g = groundY(e.x, e.z) + 0.03;
    if (e.y < g) { e.y = g; e.vy *= -rand(0.3, 0.5); e.vx *= 0.6; e.vz *= 0.6; if (e.n++ < 2) sparks(e.x, g, e.z, 2, 2.4, 6, 2, 0.5, 1); }
    if (e.t <= 0) { embers.drop(i); continue; }
    const f = Math.min(1, e.t * 1.6), k = Math.min(1, 0.035 / Math.max(dt, 1e-3)); streak(e.x - (e.x - ox) * k, e.y - (e.y - oy) * k, e.z - (e.z - oz) * k, e.x, e.y, e.z, 0.016, 8 * f, 3 * f, 0.7 * f);
  }
}
export function updateFX(dt) {
  updateEmbers(dt);
  FX.add.flush(); FX.alpha.flush();
  sk.g.instanceCount = skN; for (const a of sk) { a.clearUpdateRanges(); a.addUpdateRange(0, skN * 4); a.needsUpdate = true; } skN = 0;
  for (const q of lights) { q.i *= Math.exp(-q.d * 3.2 * dt); if (q.i < 0.5) q.i = 0; q.l.intensity = q.i; }
}
