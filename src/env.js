// Keadaan global, uniform bersama, kabut volumetrik analitik, dan patch material.
import * as THREE from 'three';
import { MAPS, MAPGLSL, SSS } from './maps.js';

export const NG = 6; // jumlah sumber cahaya yang berpendar di dalam kabut

export const U = {
  uTime: { value: 0 },
  uFogA: { value: 0.02 }, // kepadatan kabut di permukaan
  uFogB: { value: 0.04 },  // seberapa cepat kabut menipis ke atas
  uFogC: { value: 0 },      // kabut seragam (di dalam awan)
  uFogCol: { value: new THREE.Color(0.019, 0.034, 0.046) },
  uSoft: { value: 0 },      // 1 di mode Director: ledakan memudar kalau menutupi kamera
  uFlash: { value: 0 },     // kilat
  uAlt: { value: 0 },       // 0 = di pantai, 1 = di atas awan
  uGlowPos: { value: Array.from({ length: NG }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uGlowCol: { value: Array.from({ length: NG }, () => new THREE.Vector3()) },
  uScan: { value: new THREE.Vector4(0, 0, -1, 0) },
  uN3: { value: noiseTex() },
  uSand: MAPS.sand, uRock: MAPS.rock, uMetal: MAPS.metal, uCloth: MAPS.cloth, // peta normal, roughness, dan AO dari maps.js
  uLite: { value: 0 }, // 1 = grafis Ringan, lihat setLite di post.js
  uMir: { value: null }, uMirM: { value: new THREE.Matrix4() }, uMirOn: { value: 0 }, // pantulan planar dari mirror.js
  uMoonD: { value: new THREE.Vector3(-0.358, 0.56, -0.747) }, // arah ke bulan
};
// Noise acak 32^3 di tekstur: satu pembacaan menggantikan delapan hash.
function noiseTex() {
  const n = 32, d = new Uint8Array(n * n * n); let q = 12345; for (let i = 0; i < d.length; i++) { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; d[i] = q >>> 24; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export const G = {
  scene: null, camera: null, renderer: null,
  time: 0, dt: 0, rdt: 0, slow: 1,
  mode: 'menu', shake: 0,
  debug: new URLSearchParams(location.search).has('debug'),
};

export const NOISE = /* glsl */`
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
uniform highp sampler3D uN3;
float vnoise(vec3 p){ vec3 i=floor(p),f=p-i; return texture(uN3,(i+f*f*(3.-2.*f)+.5)/32.).r; }
// Versi hash, dipakai untuk relief dekat kamera karena turunannya halus.
float hnoise(vec3 p){
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float hnoise2(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

export const FOG = /* glsl */`
uniform float uTime,uFogA,uFogB,uFogC,uFlash,uAlt,uSoft;
uniform vec3 uFogCol; uniform vec4 uGlowPos[${NG}]; uniform vec3 uGlowCol[${NG}]; uniform vec4 uScan;
float fogOD(vec3 ro, vec3 rd, float t){
  float k=rd.y*uFogB, x=k*t;
  float v=abs(x)<1e-3 ? t : (1.-exp(-x))/k;
  return uFogA*exp(-max(ro.y,0.)*uFogB)*v + uFogC*t;
}
vec3 fogInscat(vec3 ro, vec3 rd, float t){
  vec3 s=vec3(0);
  for(int i=0;i<${NG};i++){
    vec3 q=ro-uGlowPos[i].xyz; float b=dot(rd,q), c=dot(q,q), r=uGlowPos[i].w;
    float k=inversesqrt(max(c-b*b, r*r));
    s+=uGlowCol[i]*(k*(atan((t+b)*k)-atan(b*k)));
  }
  return s;
}
vec3 fogAmb(vec3 rd){
  float hz=smoothstep(.5,-.05,rd.y);
  return uFogCol*(.44+.92*hz) + uFlash*vec3(.19,.25,.34)*(.45+.75*hz);
}
float fogT(vec3 wp){ vec3 d=wp-cameraPosition; float t=length(d); return exp(-fogOD(cameraPosition,d/t,t)); }
`;

export const FOGAPPLY = /* glsl */`
vec3 applyFog(vec3 col, vec3 wp){
  vec3 d=wp-cameraPosition; float t=length(d); vec3 rd=d/max(t,1e-4);
  float wisp=vnoise(vec3(wp.x*.035+uTime*.16,wp.y*.05-uTime*.05,wp.z*.035+uTime*.07));
  float T=exp(-fogOD(cameraPosition,rd,t)*(.55+.9*wisp));
  if(uScan.w>0.){
    float r=length(wp.xz-uScan.xy);
    float ring=smoothstep(2.6,0.,abs(r-uScan.z))+.22*smoothstep(26.,0.,uScan.z-r)*step(r,uScan.z)*step(.93,max(fract(wp.x*.5),fract(wp.z*.5)));
    col+=vec3(.12,.85,1.1)*ring*uScan.w;
  }
  return col*T + fogAmb(rd)*(1.-T) + fogInscat(cameraPosition,rd,t);
}
`;

// Semua material bawaan three memakai kabut ini lewat penggantian chunk.
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vWPos;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vWPos = cameraPosition + mvPosition.xyz * mat3(viewMatrix);
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vWPos;
${NOISE}${FOG}${FOGAPPLY}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
if(any(isnan(gl_FragColor.rgb))||any(isinf(gl_FragColor.rgb))) gl_FragColor.rgb=vec3(0.);
gl_FragColor.rgb = applyFog(min(gl_FragColor.rgb,vec3(40.)), vWPos);
#endif`;

const BUMP = /* glsl */`
vec3 bumpN(vec3 N, vec3 P, float h, float s){
  vec3 px=dFdx(P), py=dFdy(P); float hx=dFdx(h)*s, hy=dFdy(h)*s;
  vec3 r1=cross(py,N), r2=cross(N,px); float det=dot(px,r1); if(abs(det)<1e-14) return N;
  return normalize(abs(det)*N - sign(det)*(hx*r1+hy*r2));
}
`;

// Pantulan planar: titik pantul diperkirakan sejauh d di sepanjang arah pantul R, jadi genangan yang tingginya sedikit berbeda dari bidang cermin tetap melihat benda jauh di tempat yang benar.
const MIRROR = /* glsl */`
uniform sampler2D uMir; uniform mat4 uMirM; uniform float uMirOn;
vec4 mirror(vec3 P,vec3 R,float d){ vec4 q=uMirM*vec4(P+R*d,1.); vec2 u=clamp(q.xy/max(q.w,1e-3),.002,.998); return vec4(min(texture2D(uMir,u).rgb,vec3(12.)),uMirOn*step(0.,q.w)); }
`;
// Tempel uniform bersama + potongan GLSL ke material bawaan three. gAO = AO dari peta material.
export function fogify(mat, p = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, p.uniforms || {});
    let v = s.vertexShader, f = s.fragmentShader;
    const after = (src, chunk, code) => code ? src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`) : src;
    v = after(v, 'common', p.vPars);
    v = after(v, 'beginnormal_vertex', p.vNormal);
    v = after(v, 'begin_vertex', p.vPos);
    v = after(v, 'color_vertex', p.vColor);
    f = after(f, 'fog_pars_fragment', BUMP + MAPGLSL + 'float gAO=1.,gSSS=0.; vec3 gSSC=vec3(0.);' + (p.fMirror ? MIRROR : '') + (p.fPars || ''));
    if (p.sss) f = after(f, 'lights_physical_pars_fragment', SSS);
    f = after(f, 'color_fragment', p.fColor);
    f = after(f, 'roughnessmap_fragment', p.fRough);
    f = after(f, 'metalnessmap_fragment', p.fMetal);
    f = after(f, 'normal_fragment_maps', p.fNormal);
    // Relief yang lebih rapat daripada piksel dibuat lebih kasar, supaya kilapnya tidak berkelip
    f = after(f, 'emissivemap_fragment', '{ vec3 a=dFdx(normal),b=dFdy(normal); roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+min(.22,(dot(a,a)+dot(b,b))*.4))); }' + (p.fEmis || ''));
    f = after(f, 'lights_fragment_maps', p.fMirror);
    // Kilau dibatasi supaya kilat ledakan di genangan tidak meledak menjadi kotak putih di bloom
    f = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=computeSpecularOcclusion(saturate(dot(normal,geometryViewDir)),gAO,material.roughness); reflectedLight.directDiffuse*=.4+.6*gAO; reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(6.))*(.25+.75*gAO);');
    s.vertexShader = v; s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'fog:' + (p.key || 'base');
  return mat;
}

// Bahan logam/beton berpanel yang basah. Dipakai turret, pesawat, dan benteng.
// Butuh atribut color + aEmis dari Builder.
export function panelMat({ scale = 1, rough = 0.5, metal = 0.55, key = 'panel', windows = 0, side = THREE.FrontSide, emisGain = null, bounce = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side });
  const uniforms = { uEmisGain: emisGain || { value: 1 }, uPS: { value: scale }, uWin: { value: windows } };
  return fogify(m, {
    key, uniforms,
    vPars: 'attribute float aEmis; varying float vEmis; varying vec3 vObj; varying vec3 vObjN;',
    vPos: 'vEmis=aEmis; vObj=position; vObjN=normal;',
    fPars: /* glsl */`
      varying float vEmis; varying vec3 vObj; varying vec3 vObjN; uniform float uEmisGain,uPS,uWin; vec4 gT;
      vec2 panelUV(){ vec3 a=abs(vObjN); return a.y>.6?vObj.xz:(a.x>a.z?vObj.zy:vObj.xy); }
      float gLine, gCell, gGrime;`,
    fColor: /* glsl */`
      { vec2 q=panelUV()*uPS; q.x+=floor(q.y)*.37; vec2 c=floor(q), f=fract(q);
        gCell=h12(c); vec2 e=min(f,1.-f); gLine=smoothstep(.0,.035,min(e.x,e.y));
        gGrime=fbm(vObj*uPS*vec3(.9,.25,.9)+3.); gT=texture2D(uMetal,panelUV()*uPS*.47+gCell*.5); gAO=gT.a*mix(.45,1.,smoothstep(0.,.07,min(e.x,e.y)));
        diffuseColor.rgb*=(.72+.5*gCell)*mix(.35,1.,gLine)*(.45+1.05*gGrime)*(.70+.62*gT.b); }`,
    fRough: 'roughnessFactor=clamp(roughnessFactor*(.40+.75*gGrime+.85*(gT.b-.35))+.12*gCell,.12,1.);',
    fNormal: /* glsl */`
      { float fade=1./(1.+dot(vViewPosition,vViewPosition)*.0004);
        normal=mapN(bumpN(normal,-vViewPosition,gLine*.03/uPS,fade),-vViewPosition,panelUV()*uPS,nxy(gT)*1.1); }`,
    fEmis: /* glsl */`
      totalEmissiveRadiance+=vColor.rgb*vEmis*uEmisGain;
      if(uWin>0.){ vec2 q=panelUV()*uWin; vec2 c=floor(q),f=fract(q); float r=h12(c+7.);
        float on=step(.86,r)*step(abs(vObjN.y),.5)*step(.25,f.x)*step(f.x,.75)*step(.35,f.y)*step(f.y,.7);
        vec3 tint=r>.965?vec3(.1,.8,1.):(r>.94?vec3(1.,.08,.3):vec3(1.,.42,.12));
        totalEmissiveRadiance+=tint*on*2.6*(.7+.3*sin(uTime*2.+r*400.)); }${bounce ? `
      // Pantulan awan dari bawah dan cahaya fajar di tepi siluet (untuk benda di luar atmosfer yang tidak berputar)
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.22,.32,.5)*max(0.,.35-.65*vObjN.y)+vec3(.55,.24,.10)*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.5)*.22;` : ''}`,
  });
}

// Pembungkus ShaderMaterial untuk efek (aditif/transparan) yang ikut kabut.
export function fxMat(o) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o,
    uniforms: { ...U, ...(o.uniforms || {}) },
    vertexShader: (o.noNoise ? '' : NOISE) + FOG + o.vertexShader,
    fragmentShader: NOISE + FOG + o.fragmentShader,
  });
}

// Slot pendar kabut: 0..2 turret, 3 sinar besar, 4..5 ledakan (dipakai bergilir).
const glows = Array.from({ length: NG }, () => ({ p: new THREE.Vector3(0, -999, 0), c: new THREE.Color(0, 0, 0), i: 0, r: 2, decay: 0 }));
let nextDyn = 4;
export function setGlow(slot, pos, color, intensity, radius = 3) {
  const g = glows[slot]; g.p.copy(pos); g.c.set(color); g.i = intensity; g.r = radius; g.decay = 0;
}
export function burstGlow(pos, color, intensity, radius = 3, life = 0.6) {
  const g = glows[nextDyn]; nextDyn = nextDyn === 4 ? 5 : 4;
  g.p.copy(pos); g.c.set(color); g.i = intensity; g.r = radius; g.decay = 1 / life;
}
export function clearGlows() { for (const g of glows) g.i = 0; }
export function updateGlows(dt) {
  const cam = G.camera.position;
  for (let k = 0; k < NG; k++) {
    const g = glows[k];
    if (g.decay) g.i *= Math.exp(-g.decay * 3 * dt);
    const d = g.p.distanceTo(cam);
    const a = g.i * (g.decay ? d / (d + 16) : 1) * Math.exp(-d * (U.uFogA.value + U.uFogC.value) * 0.45);
    U.uGlowPos.value[k].set(g.p.x, g.p.y, g.p.z, g.r);
    U.uGlowCol.value[k].set(g.c.r * a, g.c.g * a, g.c.b * a);
  }
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = (a) => a[(Math.random() * a.length) | 0];
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export function angDamp(a, b, k, dt) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * (1 - Math.exp(-k * dt)); }
// Yaw 0 menghadap -Z, sama seperti kamera three.
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

// Acak berbenih supaya peta selalu sama.
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
