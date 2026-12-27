// Asap putih tebal dari hulu ledak rudal: satu gugus gumpalan besar per turret, diurutkan dari jauh ke dekat.
// Asapnya menutupi menara sepenuhnya; kilatan meriam di dalamnya hanya terlihat sebagai cahaya merah yang menembus.
import * as THREE from 'three';
import { G, U, fxMat, clamp, smooth, damp, rand } from './env.js';
import { HEIGHT, turrets } from './turret.js';

const N = 62, R = 46; let mesh, puffs = [], attrs;
const T = [-1, -1, -1], uT = { value: new THREE.Vector3(-1, -1, -1) }, uR = { value: new THREE.Vector3() }, uK = { value: 0 };
export const cloak = { hold: 0 }; // sisa detik sebelum asap mulai menipis

export function buildCloak(scene) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < 3; i++) for (let k = 0; k < N; k++) { const h = k < 12 ? rand(0.86, 1.2) : Math.pow((k - 12) / (N - 12), 0.85), a = k * 2.39996 + rand(0.5), r = R * (1.12 - 0.42 * h) * Math.sqrt(rand(0.12, 1)); puffs.push({ i, x: Math.cos(a) * r, y: h * (HEIGHT + 12), z: Math.sin(a) * r, s: rand(21, 33) * (1.12 - 0.25 * h), d: rand(0, 0.7) + Math.abs(h - 0.85) * 0.9, seed: Math.random() * 40, w: rand(0.82, 1), q: 0 }); }
  attrs = ['aP', 'aQ'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(puffs.length * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
  mesh = new THREE.Mesh(g, fxMat({ blending: THREE.NormalBlending, uniforms: { uT, uR, uK, uB: { value: turrets.map((t) => new THREE.Vector3(t.x, t.baseY, t.z)) } },
    vertexShader: /* glsl */`
      attribute vec4 aP,aQ; uniform vec3 uT,uR,uB[3]; uniform float uK; varying vec2 vU; varying vec4 vK; varying vec3 vW;
      void main(){
        int i=int(aP.w+.5); float t=(i==0?uT.x:i==1?uT.y:uT.z)-aQ.y; vec3 b=i==0?uB[0]:i==1?uB[1]:uB[2];
        if(t<0.||uK<.004){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float g=1.-exp(-t*1.5), s=aQ.x*(.2+.8*g)*(1.+.006*min(t,60.)); vec3 q=b+vec3(0.,${(HEIGHT * 0.86).toFixed(1)},0.); vec3 p=mix(q,b+aP.xyz,1.-exp(-t*1.9));
        p.x+=sin(uTime*.21+aQ.z)*3.+t*.35; p.y+=sin(uTime*.17+aQ.z*2.)*2.+min(t,50.)*.12; p.z+=cos(uTime*.19+aQ.z)*3.;
        float r=aQ.z+uTime*(aQ.z>20.?.035:-.03), c=cos(r), n=sin(r); vU=position.xy; vec4 mv=viewMatrix*vec4(p,1.); mv.xy+=mat2(c,n,-n,c)*position.xy*s;
        vW=p; vK=vec4(aQ.z,aQ.w,(i==0?uR.x:i==1?uR.y:uR.z)*exp(-dot(aP.xz,aP.xz)*.0011),r); gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uK; varying vec2 vU; varying vec4 vK; varying vec3 vW;
      void main(){
        float r=length(vU); if(r>1.) discard; vec3 q=vec3(vU*1.3+vK.x,uTime*.05+vK.x);
        float n=vnoise(q)*.5+vnoise(q*2.4)*.32+vnoise(q*5.6)*.18, a=smoothstep(1.,.3,r+(.5-n)*1.05)*smoothstep(1.,.74,r);
        a*=smoothstep(0.,.35,uK*1.35-n*.35); if(a<.012) discard;
        float cs=cos(vK.w), sn=sin(vK.w); vec2 w=mat2(cs,sn,-sn,cs)*vU; vec3 nn=normalize(vec3(w*1.15+(n-.5)*1.3,.8)); float l=.5+.5*dot(nn,normalize(vec3(-.45,.85,.3)));
        vec3 c=vec3(.60,.65,.72)*(.12+.66*l*l)*(.6+.75*n)*vK.y + uFlash*vec3(.30,.36,.46)*l; float e=clamp(vK.z*pow(1.-l+.35*(1.-n),2.2)*1.5,0.,1.); c=c*(1.-.55*e)+vec3(1.7,.07,.02)*e*(.5+vK.z);
        vec3 d=vW-cameraPosition; float L=length(d); c=mix(fogAmb(d/L)+vec3(.02,.024,.03),c,max(.62,pow(fogT(vW),.3))); gl_FragColor=vec4(c,a);
      }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 5.5; mesh.visible = false; scene.add(mesh);
}
export function puffCloud(i, at = 0) { T[i] = at; uK.value = 1; cloak.hold = 1e9; }
export function resetCloak() { T.fill(-1); uK.value = 0; cloak.hold = 0; for (const t of turrets) t.cloak = 0; if (mesh) mesh.visible = false; }
// Seberapa dalam sebuah titik berada di dalam asap (0..1)
export function cloakAt(x, y, z) {
  if (uK.value < 0.01) return 0; let m = 0; for (const t of turrets) if (t.cloak > 0.01) { const d = Math.hypot(x - t.x, z - t.z); if (d < 74 && y < t.baseY + HEIGHT + 40) m = Math.max(m, t.cloak * smooth(74, 56, d)); } return m;
}
export function updateCloak(dt) {
  if (uK.value <= 0 || !mesh) return; const on = U.uAlt.value < 0.5; mesh.visible = on; if ((cloak.hold -= dt) < 0) uK.value = Math.max(0, uK.value - dt / 34);
  for (let i = 0; i < 3; i++) { if (T[i] >= 0) T[i] += dt; const t = turrets[i], k = T[i] < 0 ? 0 : smooth(0.1, 1.3, T[i]) * smooth(0.08, 0.6, uK.value); t.cloak = k; uR.value.setComponent(i, damp(uR.value.getComponent(i), T[i] < 0 || !t.alive ? 0 : t.flick * 0.85, 22, dt)); }
  uT.value.set(...T); if (uK.value <= 0) { resetCloak(); return; } if (!on) return;
  // Urut dari yang terjauh supaya gumpalan depan menutup yang belakang
  const c = G.camera.position; for (const p of puffs) { const t = turrets[p.i]; p.q = (t.x + p.x - c.x) ** 2 + (t.baseY + p.y - c.y) ** 2 + (t.z + p.z - c.z) ** 2; } puffs.sort((a, b) => b.q - a.q);
  const [P, Q] = attrs; let k = 0; for (const p of puffs) { P.array[k] = p.x; P.array[k + 1] = p.y; P.array[k + 2] = p.z; P.array[k + 3] = p.i; Q.array[k] = p.s; Q.array[k + 1] = p.d; Q.array[k + 2] = p.seed; Q.array[k + 3] = p.w; k += 4; } P.needsUpdate = Q.needsUpdate = true;
}
