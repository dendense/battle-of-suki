// Pantai, laut, batu, rintangan, benteng, hujan, langit, dan tabrakan.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { G, U, NOISE, FOG, fogify, panelMat, fxMat, clamp, smooth, lerp, rng, rand } from './env.js';
import { Builder } from './geo.js';
import { HDRI, SKYGLSL } from './sky.js';
import { pack, note } from './quant.js';
import { cullStatic } from './cull.js';
import { buildDebris } from './gen.js';
import { mobile } from './screen.js';

// Turret dan benteng berada jauh dari titik pendaratan, jadi penyerbuan dimulai dengan lari panjang.
export const FAR = 390;
export const TOWER = 72; // tinggi tiang turret
export const TURRET_POS = [{ x: -60, z: -10 - FAR }, { x: 85, z: -95 - FAR }, { x: 0, z: -215 - FAR }];
// Jalur batu tiap regu bom, dari titik kumpul ke kaki turret.
export const ROUTES = [
  [[-36, -62], [-14, -106], [-38, -150], [-18, -196], [-42, -244], [-30, -290], [-52, -342]],
  [[-14, -392], [4, -408], [24, -424], [44, -441]],
  [[52, -511], [42, -526], [32, -541], [22, -557]],
];
// Jalur lari pembuka dari pesawat ke titik kumpul regu pertama
export const RUN = [[-12, 166], [-20, 132], [-6, 102], [-24, 74], [-14, 44], [-33, 11], [-12, -24], [-33, -53]];
export const BOUNDS = { x0: -165, x1: 165, z0: -262 - FAR, z1: 218 };

/* ---------- Tinggi tanah ---------- */
const R0 = rng(77);
const perm = Array.from({ length: 4096 }, () => R0());
const h2 = (x, y) => perm[((x * 73) ^ (y * 199)) & 4095];
function n2(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  return lerp(lerp(h2(i, j), h2(i + 1, j), f), lerp(h2(i, j + 1), h2(i + 1, j + 1), f), g);
}
const baseH = (z) => z > 240 ? -0.5 - (z - 240) * 0.05 : z > 190 ? lerp(1.4, -0.5, (z - 190) / 50) : 1.4 + (190 - Math.max(z, -270 - FAR)) * 0.018;
const craters = [];
{
  const r = rng(5);
  for (let k = 0; k < 190; k++) craters.push({ x: lerp(-150, 150, r()), z: lerp(180, -250 - FAR, r()), r: lerp(2.6, 6.2, r()), d: lerp(0.6, 1.5, r()) });
}
function rawH(x, z) {
  const inland = smooth(225, 150, z);
  let y = baseH(z) + (n2(x * 0.028 + 9, z * 0.028) - 0.5) * 3.4 * inland + (n2(x * 0.11, z * 0.11) - 0.5) * 0.8 * (0.25 + inland) + (n2(x * 0.35, z * 0.35) - 0.5) * 0.16;
  for (const c of craters) {
    if (Math.abs(z - c.z) > 10) continue; const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1.6) y += d < 1 ? -c.d * (1 - d * d) + 0.32 * d * d * c.d : 0.32 * c.d * (1 - (d - 1) / 0.6);
  }
  const e = Math.max(0, Math.abs(x) - 168) / 52; y += e * e * 17 * (0.6 + 0.8 * n2(x * 0.05, z * 0.05)) * smooth(240, 195, z);
  y += smooth(-308 - FAR, -352 - FAR, z) * smooth(58, 118, Math.abs(x)) * (15 + 13 * n2(x * 0.04, z * 0.04));
  y = lerp(y, baseH(-700 - FAR) + 0.15, smooth(62, 48, Math.abs(x)) * smooth(-290 - FAR, -300 - FAR, z)); // halaman di dalam benteng rata
  for (const t of TURRET_POS) { const d = Math.hypot(x - t.x, z - t.z); y = lerp(baseH(t.z) + 0.4, y, smooth(17, 34, d)); }
  return y;
}
const GX0 = -320, GZ0 = -400 - FAR, GS = 2.5, GN = 257, GM = 301 + FAR / 2.5;
const HG = new Float32Array(GN * GM);
for (let j = 0; j < GM; j++) for (let i = 0; i < GN; i++) HG[j * GN + i] = rawH(GX0 + i * GS, GZ0 + j * GS);
export function groundY(x, z) {
  const u = clamp((x - GX0) / GS, 0, GN - 1.001), v = clamp((z - GZ0) / GS, 0, GM - 1.001);
  const i = u | 0, j = v | 0, f = u - i, g = v - j, a = j * GN + i;
  return lerp(lerp(HG[a], HG[a + 1], f), lerp(HG[a + GN], HG[a + GN + 1], f), g);
}
export function groundN(x, z, out) { const e = 0.8; return out.set(groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)).normalize(); }

/* ---------- Tabrakan: silinder atau kotak berputar, disimpan dalam grid ---------- */
const CS = 10, cells = new Map(); export const colliders = [];
const ck = (i, j) => i * 4096 + j;
// box = { hx, hz, yaw }: setengah ukuran dan arah kotak
export function addCollider(x, z, r, top, tag = 'rock', box = null) {
  const c = { x, z, r, top, tag, on: true }; if (box) { c.hx = box.hx; c.hz = box.hz; c.co = Math.cos(box.yaw); c.si = Math.sin(box.yaw); c.r = r = Math.hypot(box.hx, box.hz); } colliders.push(c);
  for (let i = Math.floor((x - r - 1) / CS); i <= Math.floor((x + r + 1) / CS); i++) for (let j = Math.floor((z - r - 1) / CS); j <= Math.floor((z + r + 1) / CS); j++) {
    const k = ck(i + 100, j + 100); (cells.get(k) || cells.set(k, []).get(k)).push(c);
  }
  return c;
}
const NONE = [], lx = (c, x, z) => c.co * x - c.si * z, lz = (c, x, z) => c.si * x + c.co * z;
export const near = (x, z) => cells.get(ck(Math.floor(x / CS) + 100, Math.floor(z / CS) + 100)) || NONE;
export function pointHit(x, y, z) { for (const c of near(x, z)) { if (!c.on || y >= c.top) continue; const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r && (!c.hx || (Math.abs(lx(c, dx, dz)) < c.hx && Math.abs(lz(c, dx, dz)) < c.hz))) return c; } return null; }
export function pushOut(p, rad, feetY = 0) {
  for (const c of near(p.x, p.z)) {
    if (!c.on || feetY > c.top - 0.35) continue;
    const dx = p.x - c.x, dz = p.z - c.z, R = c.r + rad, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
    if (c.hx) { // dorong dari titik terdekat pada kotak, jadi sudutnya terasa membulat
      const a = lx(c, dx, dz), b = lz(c, dx, dz); let na = a, nb = b; const qa = clamp(a, -c.hx, c.hx), qb = clamp(b, -c.hz, c.hz);
      if (qa === a && qb === b) { const pa = c.hx - Math.abs(a), pb = c.hz - Math.abs(b); if (pa < pb) na = Math.sign(a || 1) * (c.hx + rad); else nb = Math.sign(b || 1) * (c.hz + rad); }
      else { const ea = a - qa, eb = b - qb, e = Math.hypot(ea, eb); if (e >= rad) continue; na = qa + ea / e * rad; nb = qb + eb / e * rad; }
      p.x = c.x + c.co * na + c.si * nb; p.z = c.z - c.si * na + c.co * nb; continue;
    }
    const d = Math.sqrt(d2) || 1e-3; p.x = c.x + dx / d * R; p.z = c.z + dz / d * R;
  }
}
// Jarak sinar ke rintangan atau tanah. Mengembalikan {t, c} dengan c = collider, 'ground', atau null.
export function rayWorld(o, d, max) {
  let t = max, hit = null;
  const a = d.x * d.x + d.z * d.z;
  for (const c of colliders) {
    if (!c.on) continue;
    const ox = o.x - c.x, oz = o.z - c.z, b = ox * d.x + oz * d.z, q = ox * ox + oz * oz - c.r * c.r, D = b * b - a * q; if (D <= 0 || a < 1e-8 || (b > 0 && q > 0)) continue;
    if (c.hx) {
      const o1 = lx(c, ox, oz), o2 = lz(c, ox, oz), d1 = lx(c, d.x, d.z) || 1e-9, d2 = lz(c, d.x, d.z) || 1e-9; const s1 = (-c.hx * Math.sign(d1) - o1) / d1, e1 = (c.hx * Math.sign(d1) - o1) / d1, s2 = (-c.hz * Math.sign(d2) - o2) / d2, e2 = (c.hz * Math.sign(d2) - o2) / d2;
      const s = Math.max(s1, s2, 0), e = Math.min(e1, e2); if (s >= e) continue; if (s > 0 && s < t && o.y + d.y * s < c.top) { t = s; hit = c; } else if (d.y < 0 && o.y > c.top) { const u = (c.top - o.y) / d.y; if (u > s && u < e && u < t) { t = u; hit = c; } } continue;
    }
    if (q < 0 && o.y < c.top) continue;
    const s = (-b - Math.sqrt(D)) / a; if (s > 0 && s < t && o.y + d.y * s < c.top) { t = s; hit = c; }
    if (d.y < 0 && o.y > c.top) { const u = (c.top - o.y) / d.y; if (u < t && (ox + d.x * u) ** 2 + (oz + d.z * u) ** 2 < c.r * c.r) { t = u; hit = c; } }
  }
  for (let s = 1; s < t; s += s < 40 ? 1 : 3) if (o.y + d.y * s < groundY(o.x + d.x * s, o.z + d.z * s)) { t = s; hit = 'ground'; break; }
  return { t, c: hit };
}
export function losClear(ax, ay, az, bx, by, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
  for (let k = 1; k < n; k++) { const f = k / n, x = lerp(ax, bx, f), y = lerp(ay, by, f), z = lerp(az, bz, f); if (pointHit(x, y, z) || y < groundY(x, z) - 0.1) return false; }
  return true;
}

/* ---------- Mesh ---------- */
export const W = { rain: { value: 1 }, rainMin: { value: 0 }, power: { value: 1 }, lightningAt: 6, flashT: 0, searchlights: [], banners: [] };
export const steelMat = panelMat({ scale: 0.9, rough: 0.5, metal: 0.6, emisGain: W.power });
export const concreteMat = panelMat({ scale: 0.28, rough: 0.72, metal: 0.05, emisGain: W.power });

function buildTerrain(scene) {
  const pos = new Float32Array(GN * GM * 3), idx = []; let y0 = 1e9, y1 = -1e9; for (const h of HG) { y0 = Math.min(y0, h); y1 = Math.max(y1, h); }
  for (let j = 0; j < GM; j++) for (let i = 0; i < GN; i++) { const a = j * GN + i; pos[a * 3] = GX0 + i * GS; pos[a * 3 + 1] = HG[a]; pos[a * 3 + 2] = GZ0 + j * GS; }
  for (let j = 0; j < GM - 1; j++) for (let i = 0; i < GN - 1; i++) { const a = j * GN + i, b = a + 1, c = a + GN, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = fogify(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }), {
    key: 'ground',
    fPars: 'float gPud,gH,gFade,gDamp; vec3 gN;',
    fColor: /* glsl */`
      { vec3 w=vWPos; float dist=length(w-cameraPosition); gFade=1./(1.+dist*dist*.0009);
        float big,mid; vec2 g=w.xz; vec3 W=inverseTransformDirection(normalize(vNormal),viewMatrix);
        big=dist<48.?hnoise2(g*.05)*.5+hnoise2(g*.103+7.)*.27+hnoise2(g*.21+3.)*.17:fbm(vec3(g*.05,1.)); mid=vnoise(vec3(g*.45,4.))*.56+vnoise(vec3(g*1.3,9.))*.38;
        // Dua ukuran peta pasir dengan arah berbeda supaya ulangannya tidak kelihatan
        const mat2 R2=mat2(.8,.6,-.6,.8); vec4 a=texture2D(uSand,g*.21), b=texture2D(uSand,R2*g*.067+.3); vec2 t=nxy(a)*(.35+.45*gFade)+nxy(b)*R2*.5; vec2 ra=vec2(a.b*.6+b.b*.4,a.a*(.55+.45*b.a));
        float shore=smoothstep(1.5,.2,w.y), pq=big+.16*(mid-.5)+shore*.12+.05*(ra.y-.8), flat1=smoothstep(.86,.95,W.y);
        gPud=smoothstep(.565,.615,pq)*flat1; gDamp=smoothstep(.47,.58,pq)*flat1; gH=0.; float fine=ra.y;
        gN=normalize(vec3(W.x+t.x,W.y,W.z+t.y));
        // Lereng curam memakai peta batu
        float st=smoothstep(.84,.70,W.y); if(st>.01){ vec2 q; vec3 n=triN(uRock,w*.075+1.4*vnoise(w*.021),W,1.2,q); gN=normalize(mix(gN,n,st)); ra=mix(ra,q,st); }
        gAO=mix(ra.y,1.,gPud); gFade=ra.x;
        vec3 sand=mix(vec3(.052,.044,.036),vec3(.118,.100,.080),mid), mud=mix(vec3(.030,.028,.026),vec3(.072,.064,.056),mid);
        vec3 c=mix(sand,mud,smoothstep(150.,20.,w.z+40.*(big-.5)));
        c=mix(c,vec3(.075,.077,.080)*(.5+mid),st)*(.55+.62*fine)*(1.-.38*gDamp); c=mix(c,vec3(.016,.019,.021),gPud*.9);
        diffuseColor.rgb=c;
        if(gPud>.05 && dist<20.){ vec2 q=w.xz*4.2; vec2 id=floor(q); vec2 f=fract(q)-.5; float h=h12(id);
          float t=fract(uTime*1.7+h); float d=length(f-(vec2(h12(id+3.),h12(id+5.))-.5)*.3)-t*.34;
          gH=mix(gH,cos(d*30.)*smoothstep(.10,.0,abs(d))*(1.-t)*(1.-t)*.0045*smoothstep(20.,8.,dist),gPud); } }`,
    fRough: 'roughnessFactor=mix(mix(gFade,gFade*.55,gDamp),.05,gPud);',
    fNormal: /* glsl */`{ vec3 W=inverseTransformDirection(normal,viewMatrix); vec3 n=gN; if(gPud>.01){ vec2 q=vWPos.xz, rp=(vec2(vnoise(vec3(q*2.3,uTime*1.3)),vnoise(vec3(q*2.3+31.,uTime*1.3)))-.5)*.05; n=normalize(mix(gN,normalize(vec3(W.x*.25+rp.x,1.,W.z*.25+rp.y)),gPud*.97)); } normal=normalize((viewMatrix*vec4(n,0.)).xyz); if(gPud>.05) normal=bumpN(normal,-vViewPosition,gH*gPud,.6); }`,
    fMirror: 'if(gPud>.02&&uMirOn>0.){ vec3 R=reflect(normalize(vWPos-cameraPosition),inverseTransformDirection(normal,viewMatrix)); R.y=abs(R.y); vec4 m=mirror(vWPos,R,12.); radiance=mix(radiance,m.rgb+radiance*.10,m.a*gPud); }',
  });
  // Tanah untuk grafis Ringan: satu peta pasir, noise dari tekstur, genangan rata tanpa riak dan cincin hujan, lereng tanpa peta batu
  const lite = fogify(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }), {
    key: 'groundLite', fPars: 'float gPud,gR; vec3 gN;',
    fColor: /* glsl */`
      { vec2 g=vWPos.xz; vec3 v=vWPos-cameraPosition, W=inverseTransformDirection(normalize(vNormal),viewMatrix); float fd=1./(1.+dot(v,v)*.0009), big=vnoise(vec3(g*.05,1.))*.5+vnoise(vec3(g*.103+7.,1.))*.27+.085, mid=vnoise(vec3(g*.45,4.))*.56+.19;
        vec4 a=texture2D(uSand,g*.21); vec2 t=nxy(a)*(.35+.6*fd); float shore=smoothstep(1.5,.2,vWPos.y), pq=big+.16*(mid-.5)+shore*.12+.05*(a.a-.8), flat1=smoothstep(.86,.95,W.y), damp=smoothstep(.47,.58,pq)*flat1, st=smoothstep(.84,.70,W.y);
        gPud=smoothstep(.565,.615,pq)*flat1; gN=normalize(mix(vec3(W.x+t.x,W.y,W.z+t.y),vec3(W.x*.25,1.,W.z*.25),gPud*.97)); gAO=mix(a.a,1.,gPud); gR=mix(mix(a.b,a.b*.55,damp),.05,gPud);
        vec3 c=mix(mix(vec3(.052,.044,.036),vec3(.118,.100,.080),mid),mix(vec3(.030,.028,.026),vec3(.072,.064,.056),mid),smoothstep(150.,20.,vWPos.z+40.*(big-.5)));
        c=mix(c,vec3(.075,.077,.080)*(.5+mid),st)*(.55+.62*a.a)*(1.-.38*damp); diffuseColor.rgb=mix(c,vec3(.016,.019,.021),gPud*.9); }`,
    fRough: 'roughnessFactor=gR;', fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);',
  });
  W.groundLook = (v) => { for (const t of W.terrain.children) t.material = v ? lite : m; };
  // Titik disimpan sebagai bilangan 16 bit di kisi yang pas dengan jarak antar titik (143 langkah per petak), dikembalikan ke meter oleh skala mesh.
  // Normal dikalikan skala dulu karena matriks normal membaginya lagi
  const K = 143, sx = GS / K, sy = (y1 - y0) / 65534, P = new Int16Array(GN * GM * 4), Nq = new Int16Array(GN * GM * 4), N = g.attributes.normal, n3 = new THREE.Vector3(), hx = (GN - 1) / 2 * K | 0, hz = (GM - 1) / 2 * K | 0;
  for (let j = 0, a = 0; j < GM; j++) for (let i = 0; i < GN; i++, a++) { P[a * 4] = i * K - hx; P[a * 4 + 1] = Math.round((HG[a] - y0) / sy) - 32767; P[a * 4 + 2] = j * K - hz; n3.set(N.getX(a) * sx, N.getY(a) * sy, N.getZ(a) * sx).normalize(); Nq[a * 4] = n3.x * 32767; Nq[a * 4 + 1] = n3.y * 32767; Nq[a * 4 + 2] = n3.z * 32767; }
  const old = pos.byteLength * 2 + idx.length * 4, ap = new THREE.BufferAttribute(P, 4), an = new THREE.BufferAttribute(Nq, 4, true), T = 48, root = W.terrain = new THREE.Group(); let first = true;
  // Medan dipotong menjadi ubin 120 meter yang berbagi titik yang sama, jadi ubin di luar pandangan dilewati tanpa celah di sambungannya
  for (let tj = 0; tj < GM - 1; tj += T) for (let ti = 0; ti < GN - 1; ti += T) {
    const L = [], i1 = Math.min(ti + T, GN - 1), j1 = Math.min(tj + T, GM - 1); let lo = 1e9, hi = -1e9; for (let j = tj; j <= j1; j++) for (let i = ti; i <= i1; i++) { const a = j * GN + i; lo = Math.min(lo, HG[a]); hi = Math.max(hi, HG[a]); if (i < i1 && j < j1) L.push(a, a + GN, a + 1, a + 1, a + GN, a + GN + 1); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', ap); q.setAttribute('normal', an); q.setIndex(new THREE.BufferAttribute(new Uint32Array(L), 1)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3((ti + i1) / 2 * K - hx, ((lo + hi) / 2 - y0) / sy - 32767, (tj + j1) / 2 * K - hz), Math.hypot((i1 - ti) * GS / 2, (hi - lo) / 2, (j1 - tj) * GS / 2) / Math.max(sx, sy) + 1);
    const t = new THREE.Mesh(q, m); t.receiveShadow = true; t.scale.set(sx, sy, sx); t.position.set(GX0 + hx * sx, y0 + 32767 * sy, GZ0 + hz * sx); root.add(t); note(first ? old : 0, q); first = false;
  } scene.add(root); g.dispose();
  const half = new Uint16Array(GN * GM); for (let k = 0; k < half.length; k++) half[k] = THREE.DataUtils.toHalfFloat(HG[k]);
  W.heightTex = new THREE.DataTexture(half, GN, GM, THREE.RedFormat, THREE.HalfFloatType);
  W.heightTex.magFilter = W.heightTex.minFilter = THREE.LinearFilter; W.heightTex.needsUpdate = true;
}

function buildSea(scene) {
  const g = new THREE.PlaneGeometry(900, 420, 180, 120); g.rotateX(-Math.PI / 2); g.translate(0, 0, 415);
  const wave = 'float sw(vec2 p){ return sin(p.y*.16+uT*.9+sin(p.x*.03)*2.)*.32+sin(p.x*.11+p.y*.07-uT*.7)*.22+sin(p.y*.42+p.x*.2+uT*1.6)*.08; }';
  const m = fogify(new THREE.MeshStandardMaterial({ color: 0x0b1a20, roughness: 0.12, metalness: 0.1 }), {
    key: 'sea', uniforms: { uT: U.uTime }, sss: true,
    vPars: 'uniform float uT; varying float vH;' + wave,
    vNormal: 'float sk=smoothstep(218.,260.,position.z); { vec2 p=position.xz; objectNormal=normalize(vec3((sw(p-vec2(.6,0.))-sw(p+vec2(.6,0.)))*sk,1.2,(sw(p-vec2(0.,.6))-sw(p+vec2(0.,.6)))*sk)); }',
    vPos: 'vH=sw(position.xz)*sk; transformed.y+=vH;',
    fPars: 'float gS,gFoam; varying float vH;',
    fColor: /* glsl */`
      { vec2 p=vWPos.xz; float a=vnoise(vec3(p*.35,uTime*.6)), b=vnoise(vec3(p*1.6+9.,uTime*1.1)); gS=a*.7+b*.25;
        float edge=p.y-229.+5.*(vnoise(vec3(p.x*.06,0.,uTime*.12))-.5);
        float roll=sin(edge*.42+uTime*.85+a*2.5);
        float foam=smoothstep(.55,1.,roll)*smoothstep(46.,2.,edge)*smoothstep(.35,.75,b+.25*a)+smoothstep(4.,0.,abs(edge-1.5+2.*sin(uTime*.6)))*smoothstep(.3,.7,b);
        gFoam=clamp(foam,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.38,.40),gFoam);
        // Cahaya bulan menembus puncak ombak yang tipis
        gSSS=smoothstep(-.15,.55,vH+.25*(a-.5))*1.5+gFoam*.5; gSSC=vec3(.030,.170,.165); }`,
    fRough: 'roughnessFactor=mix(.10,.75,gFoam);',
    fNormal: '{ float d=length(vViewPosition); normal=bumpN(normal,-vViewPosition,gS,1.1/(1.+d*.03)); }',
    fMirror: 'if(uMirOn>0.){ vec3 R=reflect(normalize(vWPos-cameraPosition),inverseTransformDirection(normal,viewMatrix)); R.y=abs(R.y); vec4 m=mirror(vWPos,R,30.); radiance=mix(radiance,m.rgb+radiance*.10,m.a*(1.-gFoam)); }',
  });
  const mesh = new THREE.Mesh(g, m); scene.add(mesh); W.sea = mesh;
}

// Bongkahan batu persegi: balok dengan sudut terpenggal, undakan datar, dan pecahan yang menempel di sisinya.
function chunk(r, hx, hy, hz, seg, nCut, rough) {
  let g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = BGU.mergeVertices(g, 1e-4); const P = g.attributes.position, o = r() * 50, step = lerp(0.1, 0.55, r()), sx = lerp(0.03, 0.12, r()), sz = lerp(0.03, 0.12, r()), shx = (r() - 0.5) * 0.4, shz = (r() - 0.5) * 0.4;
  const cuts = Array.from({ length: nCut }, () => { const c = [(r() < 0.5 ? -1 : 1) * lerp(0.35, 1, r()), lerp(-0.15, 0.95, r()), (r() < 0.5 ? -1 : 1) * lerp(0.35, 1, r())]; if (r() < 0.45) c[(r() * 2 | 0) * 2] *= 0.12; const l = Math.hypot(...c); return [c[0] / l, c[1] / l, c[2] / l, lerp(0.92, 1.3, r())]; });
  for (let k = 0; k < P.count; k++) {
    let x = P.getX(k), y = P.getY(k), z = P.getZ(k); if (y > step) { x *= 1 - sx; z *= 1 - sz; }
    for (const c of cuts) { const d = x * c[0] + y * c[1] + z * c[2] - c[3]; if (d > 0) { x -= c[0] * d; y -= c[1] * d; z -= c[2] * d; } }
    const n = (n2(x * 4 + o, z * 4 + y * 3 + o) - 0.5) * rough; P.setXYZ(k, (x + x * n + y * shx) * hx, (y + n * 0.6) * hy, (z + z * n + y * shz) * hz);
  }
  return g;
}
function place(g, x, y, z, ry, rx = 0, rz = 0) { return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); }
function rockGeo(seed) {
  const r = rng(seed), sd = () => (r() < 0.5 ? -1 : 1), L = [place(chunk(r, 0.8, 0.96, 0.78, 4, 9, 0.1), 0, 0, 0, 0, (r() - 0.5) * 0.24, (r() - 0.5) * 0.24)];
  L.push(place(chunk(r, 0.44, lerp(0.45, 0.72, r()), 0.5, 3, 6, 0.1), 0.62, -0.3, 0.3 * sd(), r() * 0.9, 0.12, -0.2), place(chunk(r, 0.5, 0.36, 0.42, 3, 6, 0.1), -0.6, -0.48, 0.32 * sd(), -r() * 0.9, 0.1, 0.24), place(chunk(r, 0.4, lerp(0.22, 0.42, r()), 0.36, 3, 6, 0.1), 0.32 * sd(), lerp(0.74, 0.9, r()), 0.26 * sd(), r() * 1.5, 0.3 * sd() * r(), 0.3 * sd() * r()));
  return BGU.toCreasedNormals(BGU.mergeGeometries(L.map((g) => { g.setIndex(g.index); return g; })), 0.38);
}
// Jarak ke jalur regu dan jalur lari terdekat
const LINES = [RUN, ...ROUTES];
export function routeD(px, pz) { let m = 1e9; for (const R of LINES) for (let k = 0; k < R.length - 1; k++) { const [ax, az] = R[k], [bx, bz] = R[k + 1], t = clamp(((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)); m = Math.min(m, Math.hypot(px - ax - t * (bx - ax), pz - az - t * (bz - az))); } return m; }
export const rockMat = fogify(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.02 }), {
  key: 'rock', fPars: 'float gR; vec2 gQ; vec3 gN;',
  fColor: /* glsl */`
    { vec3 w=vWPos, W=inverseTransformDirection(normalize(vNormal),viewMatrix); gR=vnoise(w*1.15)*.62+vnoise(w*2.6+4.)*.33; gN=triN(uRock,w*.27,W,1.15,gQ);
      float d=length(w-cameraPosition); if(d<16.){ vec2 q; vec3 n=triN(uRock,w.yzx*1.13+.4,W,.7,q); float k=smoothstep(16.,7.,d); gN=normalize(gN+(n-W)*k); gQ=mix(gQ,vec2(gQ.x*.6+q.x*.4,gQ.y*q.y),k); } gAO=gQ.y;
      vec3 c=mix(vec3(.055,.058,.062),vec3(.185,.18,.172),gR*gR*1.6)*(.42+1.1*gQ.x)*(.35+.75*gQ.y);
      diffuseColor.rgb=mix(c,vec3(.042,.05,.036),smoothstep(.55,.75,gR)*.5); }`,
  fRough: '{ float wet=smoothstep(.35,.7,vnoise(vWPos*vec3(2.2,.5,2.2))); roughnessFactor=clamp(gQ.x*mix(1.05,.55,wet),.16,.95); }', // aliran air hujan membuat sebagian sisi lebih licin
  fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);',
});

// Koridor pandang untuk adegan pesawat tertembak di garis pantai
const sightline = (x, z) => z > 142 && x > -62 && x < -16;
// Kemiringan pandang dari sensor turret terdekat. Batu makin tinggi di dekat turret supaya tetap menutupi orang di belakangnya.
const slope = (x, z) => Math.max(...TURRET_POS.map((t) => (TOWER + 20) / Math.max(24, Math.hypot(t.x - x, t.z - z))));
// Titik kembar disatukan dulu, baru atributnya dikecilkan
const packRock = (g) => pack(BGU.mergeVertices(g, 1e-4), g.attributes.position.array.byteLength * 2);
function buildRocks(scene) {
  const r = rng(2024), big = [], small = [];
  for (const R of ROUTES) for (const [x, z] of R) big.push({ x, z, r: 3.3, h: clamp(1.4 + 3.7 * slope(x, z), 3.4, 7.8), node: true });
  // Batu di kiri dan kanan jalur supaya pemain selalu punya perlindungan sendiri
  for (const R of LINES) for (let k = 0; k < R.length - 1; k++) { const [ax, az] = R[k], [bx, bz] = R[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 24)); for (let j = 0; j < n; j++) for (const s of [-1, 1]) { const o = s * (8.8 + r() * 3), f = (j + 0.5) / n + (r() - 0.5) * 0.2, q = 2 + r() * 1, x = lerp(ax, bx, f) - (bz - az) / L * o, z = lerp(az, bz, f) + (bx - ax) / L * o; if (sightline(x, z) || routeD(x, z) < 5.4) continue; big.push({ x, z, r: q, h: Math.max(q * 1.05, 1.2 + 2.1 * slope(x, z)) }); } }
  for (let k = 0; k < 22000 && big.length < 480; k++) {
    const x = lerp(-162, 162, r()), z = lerp(172, -255 - FAR, r()), s = lerp(1.5, 4.6, r() ** 1.6);
    if (TURRET_POS.some((t) => Math.hypot(x - t.x, z - t.z) < 30 + s) || routeD(x, z) < 6 + s * 1.3 || sightline(x, z)) continue;
    if (big.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + s + 5.5)) continue;
    big.push({ x, z, r: s, h: Math.max(s * lerp(0.7, 1.3, r()), s > 1.9 ? 1.1 + 1.8 * slope(x, z) : 0) });
  }
  for (let k = 0; k < 3000; k++) { const b = big[(r() * big.length) | 0], a = r() * 6.283, d = b.r * lerp(1.1, 2.4, r()); small.push({ x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d, r: lerp(0.08, 0.5, r() ** 2.4) }); }
  const V = 6, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
  const put = (g, list, isBig) => {
    { // urutan pita jarak dipertahankan supaya arah tiap batu tetap sama seperti sebelumnya
      const band = (b) => clamp(Math.floor((185 - b.z) / 100), 0, 8), L = list.slice().sort((a, b) => band(a) - band(b)), im = new THREE.InstancedMesh(g, rockMat, L.length);
      L.forEach((b, k) => {
        const y = groundY(b.x, b.z), h = b.h || b.r * 0.8, yaw = r() * 6.283; q.setFromEuler(isBig ? e.set((r() - 0.5) * 0.16, yaw, (r() - 0.5) * 0.16) : e.set(r() * 6, yaw, r() * 6));
        im.setMatrixAt(k, m4.compose(p3.set(b.x, y + (isBig ? h * 0.1 : b.r * 0.2), b.z), q, s3.set(b.r * 1.08, h * 1.02, b.r * 1.08))); if (isBig) addCollider(b.x, b.z, b.r, y + h * 1.12, 'rock', { hx: b.r * 0.9, hz: b.r * 0.86, yaw });
      });
      im.castShadow = isBig; im.receiveShadow = true; scene.add(im); cullStatic(im, isBig ? 1e9 : mobile ? 90 : 170);
    }
  };
  for (let v = 0; v < V; v++) put(packRock(rockGeo(11 + v * 7)), big.filter((b, k) => k % V === v), true);
  put(packRock(BGU.toCreasedNormals(chunk(rng(3), 1, 0.7, 0.85, 2, 5, 0.1), 0.3)), small, false);
  W.rocks = big; W.debris = buildDebris(scene, { groundY, groundN, routeD, noise: n2, rocks: big, turrets: TURRET_POS, z0: -250 - FAR, z1: 186 });
}

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// Lambang kaum diktator Suki: salib kait dari empat bilah sabit yang berputar ke kiri, mengelilingi mata merah seperti mata menara.
// Bentuk, arah putar, dan warnanya rekaan sendiri: tegak, melengkung, warna tulang di atas kain hitam.
function sigil(g, x, y, s) {
  g.save(); g.translate(x, y); g.fillStyle = '#c9c2b2';
  for (let k = 0; k < 4; k++) {
    g.beginPath(); g.moveTo(0.1 * s, -0.16 * s); g.lineTo(0.15 * s, -0.8 * s); g.lineTo(0.05 * s, -1.02 * s); g.quadraticCurveTo(-0.52 * s, -1.06 * s, -0.86 * s, -0.5 * s); g.quadraticCurveTo(-0.5 * s, -0.78 * s, -0.13 * s, -0.7 * s); g.lineTo(-0.1 * s, -0.16 * s); g.fill();
    g.beginPath(); g.arc(0, 0, 1.24 * s, -Math.PI / 2 + 0.2, -0.2); g.arc(0, 0, 1.17 * s, -0.2, -Math.PI / 2 + 0.2, true); g.fill(); g.rotate(Math.PI / 2);
  }
  g.fillStyle = '#0d0c0e'; g.beginPath(); g.arc(0, 0, 0.31 * s, 0, 7); g.fill(); g.fillStyle = '#c4150c'; g.beginPath(); g.arc(0, 0, 0.22 * s, 0, 7); g.fill(); g.fillStyle = '#0d0c0e'; g.beginPath(); g.ellipse(0, 0, 0.055 * s, 0.19 * s, 0, 0, 7); g.fill(); g.restore();
}

function buildProps(scene) {
  const r = rng(99), add = (b, mat, spots, tag) => {
    const im = new THREE.InstancedMesh(b.build ? b.build() : b, mat, spots.length), o = new THREE.Object3D();
    spots.forEach((s, k) => { o.position.set(s.x, groundY(s.x, s.z) + (s.y || 0), s.z); o.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0); o.scale.setScalar(s.s || 1); o.updateMatrix(); im.setMatrixAt(k, o.matrix); if (tag) addCollider(s.x, s.z, tag.r, o.position.y + tag.h, tag.tag || 'prop'); });
    im.castShadow = im.receiveShadow = true; scene.add(im); return cullStatic(im);
  };
  // Landak besi anti-tank seperti di pantai Normandia
  const hh = new Builder().set({ color: 0x3a2f28, bevel: 0.02 });
  for (const rot of [[0.95, 0, 0.62], [-0.95, 0.9, 0.62], [0.2, 0.5, -1.05]]) { hh.box(0.2, 3.3, 0.05, { rot }); hh.box(0.05, 3.3, 0.22, { rot }); }
  hh.box(0.34, 0.34, 0.34, { color: 0x2b2522 });
  const spots = []; for (let row = 0; row < 11; row++) for (let k = 0; k < 24; k++) { const x = -150 + k * 13 + row * 5 + (r() - 0.5) * 6, z = (row < 5 ? 172 - row * 23 : 62 - (row - 5) * 62) + (r() - 0.5) * 8; if (routeD(x, z) < 4.5) continue; spots.push({ x, z, y: 0.95, ry: r() * 6 }); }
  add(hh, steelMat, spots, { r: 0.7, h: 0.9 });
  // Gigi naga beton
  const dt = new Builder().cyl(0.95, 0.42, 1.5, 4, { color: 0x4a4a48, pos: [0, 0.6, 0], rot: [0, 0.78, 0] });
  const ds = []; for (const z0 of [84, -66, -210, -300, -52 - FAR, -150 - FAR]) for (let k = 0; k < 56; k++) { const x = -154 + k * 5.6, z = z0 + (k % 2) * 3 + (r() - 0.5); if (routeD(x, z) < 5 || (k % 9) > 6) continue; ds.push({ x, z, ry: r() * 0.3 }); }
  add(dt, concreteMat, ds, { r: 0.8, h: 1.25 });
  // Tiang kawat bertegangan
  const wire = new Builder().set({ color: 0x222222, bevel: 0 });
  wire.box(0.09, 1.7, 0.09, { pos: [-2.4, 0.8, 0] }); wire.box(0.09, 1.7, 0.09, { pos: [2.4, 0.8, 0] });
  for (let k = 0; k < 9; k++) wire.torus(0.42, 0.012, 4, 14, { pos: [-2.2 + k * 0.55, 0.55, 0], rot: [0, 1.25, 0], color: 0x6a6a6a });
  wire.box(4.8, 0.025, 0.025, { pos: [0, 1.45, 0], color: 0xff2210, emis: 3 }); wire.box(4.8, 0.02, 0.02, { pos: [0, 0.95, 0], color: 0x777777 });
  const ws = []; for (const z0 of [134, 24, -108, -200, -310, -36 - FAR, -128 - FAR]) for (let k = 0; k < 30; k++) { const x = -150 + k * 10.4, z = z0 + Math.sin(k * 1.3) * 5; if ((k % 4) === 3 || routeD(x, z) < 6 || TURRET_POS.some((t) => Math.hypot(t.x - x, t.z - z) < 22)) continue; ws.push({ x, z, ry: Math.cos(k * 1.3) * 0.5 }); }
  add(wire, steelMat, ws);
}

// Sayap tembok melengkung ke depan dan masuk ke tebing di kedua sisi
export const YARD = { z0: -296 - FAR - 17, z1: -296 - FAR - 74, wall: [[-13, -27], [-4.5, -30], [9, -27], [19, -34], [-21, -37], [-9, -43], [3, -45], [13, -50], [-17, -55], [-3, -60], [9, -63]] }; // tempat barikade, relatif ke tembok
// Halaman dalam benteng, gerbang yang jebol, dan gedung utama. Hanya digambar setelah gerbangnya jebol
function buildYard(root, g0, Z, gt) {
  const r = rng(907), y = groundY(0, Z - 40), br = new Builder().set({ color: 0x2a2b2d, bevel: 0.12 }), k = new Builder().set({ color: 0x232527, bevel: 0.2 }), C = 0x2b2d2f;
  // Sisa gerbang: dua tunggul miring, bongkahan di kiri kanan jalan, besi bengkok, dan bara
  br.box(5.2, 15, 12.6, { pos: [-7.6, g0 + 5.6, Z - 7], rot: [0, 0, 0.05] }).box(3.4, 5.4, 9, { pos: [-7.3, g0 + 14.2, Z - 8], rot: [0.12, 0.2, -0.2] }).box(4.6, 9, 12, { pos: [8, g0 + 2.6, Z - 7], rot: [0.04, 0, -0.09] }).box(2.6, 4.2, 6, { pos: [8.6, g0 + 8.2, Z - 9.5], rot: [-0.2, 0.3, 0.3] });
  for (let n = 0; n < 74; n++) { const s = r() < 0.5 ? -1 : 1, d = r(), x = s * lerp(4.7, 11.5, Math.pow(d, 0.8)), z = Z + lerp(9, -19, r()), q = lerp(0.5, 2.5, r() * r()) * (0.6 + 0.5 * d); br.box(q * lerp(0.8, 1.6, r()), q * lerp(0.5, 1, r()), q, { pos: [x, g0 + q * 0.2 + (1 - Math.abs(z - Z + 5) / 16) * d * 1.2, z], rot: [r() * 0.9, r() * 3, r() * 0.9], color: [0x2a2b2d, 0x333538, 0x1d1e20][n % 3], bevel: 0.05 }); }
  for (let n = 0; n < 18; n++) { const s = n % 2 ? 1 : -1, x = s * lerp(4.4, 7, r()), z = Z + lerp(1, -14, r()), h = g0 + lerp(1, 13, r()); br.limb([x + s, h, z], [x - s * lerp(0.6, 2.6, r()), h + lerp(-1.6, 0.9, r()), z + lerp(-1, 1, r())], 0.05, 0.03, { color: 0x4a3a30, seg: 5 }); }
  for (let n = 0; n < 22; n++) { const s = r() < 0.5 ? -1 : 1; br.box(0.22, 0.05, 0.16, { pos: [s * lerp(4.9, 9.5, r()), g0 + lerp(0.6, 2.6, r()), Z + lerp(5, -15, r())], rot: [r(), r() * 3, r()], color: 0xff5a14, emis: lerp(1.5, 5, r()), bevel: 0 }); }
  // Barikade beton, peti, dan truk yang diparkir
  for (const [x, z] of YARD.wall) { const a = (r() - 0.5) * 0.4; k.box(3.8, 1.15, 0.7, { pos: [x, y + 0.5, Z + z], rot: [0, a, 0], color: 0x3a3c3e, bevel: 0.08 }).box(4, 0.24, 1.2, { pos: [x, y + 0.08, Z + z], rot: [0, a, 0], color: 0x2a2c2e, bevel: 0.05 }); addCollider(x, Z + z, 1, y + 1.05, 'yard', { hx: 1.9, hz: 0.4, yaw: a }); }
  for (let n = 0; n < 16; n++) { const x = (n % 2 ? 1 : -1) * lerp(24, 39, r()), z = Z - lerp(24, 66, r()), q = lerp(1.1, 2, r()); k.box(q * 1.4, q, q, { pos: [x, y + q / 2, z], rot: [0, r() * 3, 0], color: [0x33382f, 0x3a3126, 0x2b2f33][n % 3], bevel: 0.06 }); }
  for (const [x, z, a] of [[-31, -33, 0.2], [30, -47, -2.9]]) { const co = Math.cos(a), si = Math.sin(a), at = (dx, h, dz) => ({ pos: [x + co * dx + si * dz, y + h, Z + z - si * dx + co * dz], rot: [0, a, 0] }); k.box(2.5, 2, 5.4, { ...at(0, 2, 0.9), color: 0x2c312b }).box(2.4, 1.7, 1.9, { ...at(0, 1.75, -2.9), color: 0x30352e }).box(2.2, 0.5, 0.1, { ...at(0, 2.1, -3.87), color: 0x0c0e10 }); for (const s of [-1, 1]) { for (const w of [-2.8, 0.6, 2.4]) { const o = at(s * 1.15, 0.5, w); k.cyl(0.52, 0.52, 0.36, 12, { pos: o.pos, rot: [0, a, 1.57], color: 0x111213 }); } k.box(0.3, 0.16, 0.06, { ...at(s * 0.85, 1.1, -3.88), color: 0xffe2b0, emis: 3, bevel: 0 }); } }
  // Barak di kedua sisi dengan jendela menyala, lalu gedung utama dengan tangga, pilar, dan pintu besi
  for (const s of [-1, 1]) { k.box(12, 10, 50, { pos: [s * 50, y + 4.6, Z - 46], color: C }).box(13, 1, 51, { pos: [s * 50, y + 9.9, Z - 46], color: 0x1f2123 }); for (let n = 0; n < 9; n++) { if (n === 4) continue; k.box(0.12, 1.5, 1.6, { pos: [s * 43.9, y + 5.6, Z - 26 - n * 5], color: n % 3 ? 0xffb765 : 0x15171a, emis: n % 3 ? 0.9 : 0, bevel: 0 }); } }
  k.box(58, 21, 15, { pos: [0, y + 10, Z - 86], color: C }).box(60, 1.6, 17, { pos: [0, y + 20.8, Z - 86], color: 0x1f2123 }).box(22, 9, 13, { pos: [0, y + 25, Z - 87], color: 0x27292b }).box(24, 1.2, 15, { pos: [0, y + 29.8, Z - 87], color: 0x1f2123 }); for (let n = 0; n < 5; n++) k.box(20 - n * 0.9, 0.34, 6 - n * 1.05, { pos: [0, y + 0.1 + n * 0.3, Z - 75.6 - n * 0.5], color: 0x3a3c3e, bevel: 0.04 });
  for (const x of [-24, -17, -7.4, 7.4, 17, 24]) k.box(2, 19, 2.2, { pos: [x, y + 9.6, Z - 77.8], color: 0x303335 }); for (const s of [-1, 1]) for (let n = 0; n < 6; n++) k.box(1.7, 2.6, 0.12, { pos: [s * (12.2 + (n % 3) * 0) + s * [0, 8.3, 15][n % 3], y + (n < 3 ? 6 : 13.5), Z - 78.45], color: 0xffa95a, emis: n % 2 ? 0.8 : 0.35, bevel: 0 });
  k.cyl(0.24, 0.16, 17, 8, { pos: [0, y + 38, Z - 84], color: 0x3a3d40, bevel: 0 });
  const mat = panelMat({ scale: 0.3, rough: 0.75, metal: 0.08, emisGain: { value: 1 }, key: 'yard' }), mesh = (q) => { const o = new THREE.Mesh(q.build(), mat); o.receiveShadow = true; return o; }; const door = new Builder().set({ color: 0x1b1d1f, bevel: 0.08 }); for (const s of [-1, 1]) { door.box(3.9, 8.4, 0.5, { pos: [s * 2, y + 5.6, Z - 78.6] }); for (const h of [2.6, 5.4, 8.2]) door.box(3.5, 0.3, 0.2, { pos: [s * 2, y + h, Z - 78.3], color: 0x34373a }); }
  const Y = W.yard = { g: new THREE.Group(), gate: new THREE.Mesh(gt.build(), panelMat({ scale: 0.2, rough: 0.75, metal: 0.05, emisGain: W.power })), y, Z, door: mesh(door), flag: null, light: [0, 1].map(() => new THREE.PointLight(0xffc48a, 0, 80, 1.3)) }; Y.g.add(mesh(br), mesh(k), Y.door); Y.light[0].position.set(-12, y + 16, Z - 40); Y.light[1].position.set(8, y + 13, Z - 70); root.add(Y.gate, Y.g); scene0.add(...Y.light);
  W.setBreach = (v) => { Y.open = v; Y.gate.visible = !v; Y.g.visible = v; Y.door.visible = true; W.banners.forEach((b, k) => { if (!v) b.visible = true; else if (k === W.banners.length - 1) b.visible = false; }); if (Y.flag) { Y.flag.visible = true; Y.flag.position.set(0.25, y + 43.2, Z - 84); Y.flag.rotation.set(0, -0.3, 0); } for (const q of Y.hang || []) { q.visible = true; q.position.y = g0 + 11; } if (!v) for (const l of Y.light) l.intensity = 0; for (const c of colliders) if (c.tag === 'yard') c.on = v; };
  return Y;
}
const wing = (x) => { const e = Math.max(0, Math.abs(x) - 73) / 170; return e * e * 40; };
let scene0 = null;
function buildFortress(scene) { scene0 = scene;
  // Benteng rendah dan gelap yang membentang dari tebing ke tebing. Turret yang harus mendominasi, bukan temboknya.
  const Z = -296 - FAR, g0 = groundY(0, -285 - FAR), b = new Builder().set({ color: 0x2b2d2f, bevel: 0.35 }), spots = [], poles = [];
  for (const s of [-1, 1]) {
    b.box(62, 17, 16, { pos: [s * 42, g0 + 7, Z - 8] }).box(63, 2.6, 19, { pos: [s * 42, g0 + 16.2, Z - 8], color: 0x232527 });
    for (let k = 0; k < 4; k++) b.box(4, 19, 5, { pos: [s * (18 + k * 16), g0 + 7.5, Z + 1.4], rot: [0.1, 0, 0], color: 0x303335 });
    b.cyl(8.5, 7, 27, 8, { pos: [s * 30, g0 + 13, Z - 10], color: 0x27292b }).cyl(10, 10, 2.6, 8, { pos: [s * 30, g0 + 27, Z - 10], color: 0x232527 }); poles.push([s * 30, g0 + 28, Z - 6]);
    // Tembok panjang di kedua sayap, dengan penopang, menara jaga, dan gerigi di atasnya
    for (let k = 0; k < 9; k++) {
      const x = s * (83 + k * 20), z = Z + wing(x), yaw = -Math.atan((wing(x + 10) - wing(x - 10)) / 20); const o = (dx, y, dz) => ({ pos: [x + Math.cos(yaw) * dx + Math.sin(yaw) * dz, y, z - Math.sin(yaw) * dx + Math.cos(yaw) * dz], rot: [0, yaw, 0] });
      b.box(21.2, 21, 14, { ...o(0, g0 + 5, -7), color: 0x2a2c2e }).box(21.4, 2.4, 17, { ...o(0, g0 + 16.2, -7), color: 0x232527 }).box(3.6, 19, 4.6, { ...o(-10, g0 + 6, 1.2), color: 0x303335 });
      if (k % 2 === 1) { const c = o(0, g0 + 12, -7).pos; b.cyl(7.6, 6.4, 28, 8, { pos: c, color: 0x27292b }).cyl(8.8, 8.8, 2.4, 8, { pos: [c[0], g0 + 27, c[2]], color: 0x232527 }); if (k < 8) poles.push([c[0], g0 + 28, c[2] + 3]); }
      else if (k < 7) { const c = o(0, g0 + 8.2, 0.5).pos; spots.push([c[0], c[1], c[2], yaw, 0.82]); }
    }
    for (let k = 0; k < 74; k++) { const x = s * (12 + k * 3.1); if (Math.abs(Math.abs(x) - 30) < 11) continue; b.box(1.7, 1.5, 1.2, { pos: [x, g0 + 18.1, Z + wing(x) + 0.6], color: 0x26282a, bevel: 0 }); }
    spots.push([s * 14.5, g0 + 8.8, Z + 4.6, 0, 1.12], [s * 42, g0 + 8.2, Z + 0.7, 0, 0.9], [s * 58, g0 + 8.2, Z + 0.7, 0, 0.9]);
  }
  // Gerbang tengah berdiri sendiri, karena menara terakhir roboh menimpanya
  const gt = new Builder().set({ color: 0x26282a, bevel: 0.35 }); gt.box(20, 21, 13, { pos: [0, g0 + 9.5, Z - 7] }).box(11, 13, 2, { pos: [0, g0 + 5.5, Z + 0.6], color: 0x121314 }); gt.box(0.3, 12.4, 0.3, { pos: [0, g0 + 5.6, Z + 1.7], color: 0xff1505, emis: 1.3, bevel: 0 }); poles.push([0, g0 + 20, Z - 3]);
  const r = rng(31); for (let k = 0; k < 13; k++) { const h = lerp(14, 36, r()), w = lerp(8, 17, r()), x0 = lerp(-85, 85, r()), x = Math.abs(x0) < 42 ? Math.sign(x0 || 1) * (42 + Math.abs(x0) * 0.5) : x0, z = lerp(-322, -372, r()) - FAR; b.box(w, h, w, { pos: [x, g0 + h / 2 - 2, z], color: 0x17191b, bevel: 0 }); if (k % 5 === 0) b.box(0.4, 0.4, 0.4, { pos: [x, g0 + h - 1, z], color: 0xff1505, emis: 7, bevel: 0 }); }
  for (const [x, y, z] of poles) (x ? b : gt).cyl(0.16, 0.1, 13, 6, { pos: [x, y + 6.5, z], color: 0x3a3d40, bevel: 0 }).sph(0.28, 8, 6, { pos: [x, y + 13.1, z], color: 0x3a3d40 });
  for (const [x, , z] of spots) b.box(1.1, 0.5, 0.7, { pos: [x, g0 + 0.5, z + 3.4], color: 0xdfeeff, emis: 1.6, bevel: 0 });
  const m = new THREE.Group(); m.add(new THREE.Mesh(b.build(), panelMat({ scale: 0.2, rough: 0.75, metal: 0.05, emisGain: W.power }))); scene.add(m); W.fortress = m; const yard = buildYard(m, g0, Z, gt);
  // Panji yang menggantung di tembok dan bendera yang berkibar di tiang; lipatan kainnya ikut menangkap cahaya lampu bawah
  const BLACK = '#141216', RED = '#8c0d08', BONE = '#c9c2b2', hang = canvasTex(320, 896, (g, w, h) => {
    g.fillStyle = BLACK; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, 0, 30, h); g.fillRect(w - 30, 0, 30, h); g.fillRect(0, h * 0.7, w, h * 0.3); sigil(g, w / 2, h * 0.34, 98);
    g.fillStyle = BLACK; for (let k = 0; k < 3; k++) { const y = h * (0.745 + k * 0.075); g.beginPath(); g.moveTo(w * 0.22, y); g.lineTo(w / 2, y + 40); g.lineTo(w * 0.78, y); g.lineTo(w * 0.78, y + 24); g.lineTo(w / 2, y + 64); g.lineTo(w * 0.22, y + 24); g.fill(); }
    g.globalAlpha = 0.25; g.fillStyle = '#020102'; for (let k = 0; k < 60; k++) g.fillRect(Math.random() * w, 0, 1, h);
  }), fly = canvasTex(640, 384, (g, w, h) => { g.fillStyle = BLACK; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 44); g.fillRect(0, h - 44, w, 44); g.fillStyle = BONE; g.fillRect(0, 44, w, 4); g.fillRect(0, h - 48, w, 4); sigil(g, w / 2, h / 2, 104); });
  if (new URLSearchParams(location.search).has('debug')) W.flagArt = [hang.image, fly.image];
  const cloth = (tex, disp, low) => fxMat({ blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: true, transparent: false, uniforms: { t: { value: tex }, uOn: W.power },
    vertexShader: `varying vec2 vU; varying vec3 vW,vN; vec3 D(vec3 p,vec2 u,float s){ ${disp} return p; } void main(){ vU=uv; float s=modelMatrix[3].x*.7; vec3 a=D(position,uv,s), dx=D(position+vec3(.08,0.,0.),uv,s)-a, dy=D(position+vec3(0.,.08,0.),uv,s)-a; vN=normalize(mat3(modelMatrix)*cross(dx,dy)); vec4 w=modelMatrix*vec4(a,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D t,uCloth; uniform vec3 uMoonD; uniform float uOn; varying vec2 vU; varying vec3 vW,vN; void main(){ vec3 c=texture2D(t,vU).rgb, d=vW-cameraPosition, c0=c; float L=length(d); d/=L; vec3 n=normalize(vN); if(dot(n,d)>0.) n=-n; vec4 q=texture2D(uCloth,vU*vec2(5.,9.)); n=normalize(n+vec3(q.xy*2.-1.,0.)*.55); c*=.45+.6*q.a; float k=max(0.,dot(n,normalize(vec3(.25,-.5,.85)))), r=pow(1.-abs(dot(n,d)),2.); float T=fogT(vW);
      c*=uFogCol*5.+uFlash*vec3(1.1,1.3,1.6)+vec3(1.,1.02,1.06)*uOn*(${low})*pow(k,3.)*2.1+r*.05; 
      // Kain tipis meneruskan cahaya dari belakang: bulan, kilat, ledakan, dan menara
      vec3 tr=(vec3(.10,.13,.17)+uFlash*vec3(.8,1.,1.3))*pow(max(0.,dot(d,uMoonD)),4.); for(int i=0;i<${6};i++){ vec3 e=uGlowPos[i].xyz-vW; float l=length(e); tr+=uGlowCol[i]*pow(max(0.,dot(d,e/l)),4.)*14./(1.+.004*l*l); } c+=(c0*1.4+c0*c0*2.)*tr;
      gl_FragColor=vec4(c*T+fogAmb(d)*(1.-T)+fogInscat(cameraPosition,d,L),1.); }` });
  const hm = cloth(hang, 'float f=1.-u.y, g=.6+.4*sin(uTime*.37+s); p.z+=f*(.22+.5*g)*sin(p.y*.75+uTime*1.9+s+p.x*.55)+f*f*g*.7+sin(p.x*1.9+s+uTime*.6)*.10*f; p.x+=f*f*.35*sin(uTime*.8+s);', '.18+.95*exp(-vU.y*1.5)');
  const pm = cloth(fly, 'float f=u.x, g=.75+.25*sin(uTime*.53+s); p.z+=pow(f,.8)*(.85*g*sin(p.x*1.05-uTime*5.2+s+p.y*.35)+.22*sin(p.x*2.6-uTime*8.3+p.y*.9)); p.y+=-f*f*(1.5-g*.9)+f*.18*sin(p.x*1.3-uTime*4.6+s); p.x*=1.-.06*f;', '.4');
  const hg = new THREE.PlaneGeometry(5.4, 15.1, 10, 34), fg = new THREE.PlaneGeometry(8.4, 5, 30, 12).translate(4.2, 0, 0); hg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 11); fg.boundingSphere = new THREE.Sphere(new THREE.Vector3(4.2, 0, 0), 7.5); // dilebihkan karena kainnya bergerak di shader
  for (const [x, y, z, yaw, k] of spots) { const q = new THREE.Mesh(hg, hm); q.position.set(x, y, z + 0.5); q.rotation.y = yaw; q.scale.set(k, k, 1); m.add(q); W.banners.push(q); }
  for (const [x, y, z] of poles) { const q = new THREE.Mesh(fg, pm); q.position.set(x + 0.15, y + 10.2, z); q.rotation.y = -0.35; m.add(q); W.banners.push(q); }
  // Bendera besar dan dua panji di gedung utama; tidak ikut daftar bendera tembok karena baru terlihat saat penyerbuan
  yard.flag = new THREE.Mesh(fg, pm); yard.flag.scale.setScalar(1.7); yard.flag.frustumCulled = false; yard.hang = [-1, 1].map((s) => { const q = new THREE.Mesh(hg, hm); q.position.set(s * 11, g0 + 11, Z - 77.2); q.frustumCulled = false; yard.g.add(q); return q; }); yard.g.add(yard.flag); W.setBreach(false);
  // Cahaya lampu bawah yang merambat naik di tembok
  const um = fxMat({ uniforms: { uOn: W.power }, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uOn; varying vec2 vU; varying vec3 vW; void main(){ float x=(vU.x-.5)*2., w=.28+.72*vU.y, a=exp(-pow(x/w,2.)*3.2)*exp(-vU.y*2.6)*smoothstep(0.,.05,vU.y)*smoothstep(1.,.6,vU.y); gl_FragColor=vec4(vec3(.62,.80,1.)*a*uOn*.16*(.7+.6*vnoise(vW*.35+vec3(0.,-uTime*.3,0.)))*fogT(vW),1.); }' }), ug = new THREE.PlaneGeometry(15, 21).translate(0, 10.5, 0);
  for (const [x, , z, yaw] of spots) { const q = new THREE.Mesh(ug, um); q.position.set(x, g0 + 0.4, z + 1.7); q.rotation.y = yaw; q.renderOrder = 7; m.add(q); }
  // Dua lampu sorot di pantai, padam sampai turret muncul
  const cg = new THREE.CylinderGeometry(0.7, 13, 170, 28, 1, true); cg.translate(0, -85, 0); cg.rotateX(-Math.PI / 2);
  const sm = fxMat({ side: THREE.DoubleSide, uniforms: { uOn: W.power }, vertexShader: 'varying float vL; varying vec3 vN,vV,vW; void main(){ vL=-position.z/170.; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uOn; varying float vL; varying vec3 vN,vV,vW; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),2.2); float a=e*pow(max(0.,1.-abs(vL)),1.6)*.2*(.7+.6*vnoise(vW*.07+vec3(uTime*.4,0,0))); gl_FragColor=vec4(vec3(.75,.88,1.)*a*uOn*(.2+.8*fogT(vW)),1.); }' });
  const P = [[-125, -80], [128, 10]]; const pole = new Builder().set({ color: 0x2b2d30, bevel: 0 });
  for (const [x, z] of P) { const y = groundY(x, z), q = new THREE.Mesh(cg, sm); q.position.set(x, y + 22.2, z); q.frustumCulled = false; q.userData.s = rand(10); scene.add(q); W.searchlights.push(q); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pole.limb([x + a * 2, y - 1, z + c * 2], [x + a * 0.8, y + 21, z + c * 0.8], 0.16, 0.12); pole.box(3, 1, 3, { pos: [x, y + 21, z] }).box(1.4, 1.4, 1, { pos: [x, y + 22.2, z], color: 0xe8f2ff, emis: 7 }); addCollider(x, z, 1.8, y + 22, 'prop'); }
  scene.add(new THREE.Mesh(pole.build(), steelMat));
}

function buildSky(scene) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...U, uSky: HDRI },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: NOISE + FOG + SKYGLSL + /* glsl */`
      varying vec3 vD;
      void main(){
        vec3 rd=normalize(vD); vec4 sk=hdri(rd);
        vec3 storm=sk.rgb*1.5+moonAt(rd,sk.a)+uFlash*vec3(.30,.40,.62)*(.12+.9*sk.a*sk.a);
        float T=exp(-fogOD(cameraPosition,rd,700.)*.62); // langit sedikit lebih tembus kabut supaya bentuk awannya terbaca
        storm=storm*T+fogAmb(rd)*(1.-T)+fogInscat(cameraPosition,rd,700.);
        vec3 c=floor(rd*190.); float st=step(.9975,h13(c))*smoothstep(.55,.1,length(fract(rd*190.)-.5));
        vec3 md=normalize(vec3(-.35,.42,-.8)); float mo=dot(rd,md);
        vec3 high=mix(vec3(.030,.050,.085),vec3(.004,.007,.018),smoothstep(-.1,.7,rd.y))+st*vec3(.8,.9,1.)*(.4+h13(c+3.))*step(0.,rd.y)
          +vec3(1.5,1.6,1.75)*smoothstep(.9991,.9994,mo)*(.7+.5*vnoise(rd*70.))+vec3(.10,.14,.21)*pow(max(mo,0.),22.)+vec3(.55,.18,.05)*exp(-abs(rd.y+.03)*26.)*.4;
        high+=fogInscat(cameraPosition,rd,900.);
        gl_FragColor=vec4(mix(storm,high,uAlt),1.);
      }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; scene.add(s);
  // Lapisan awan yang dilihat dari atas
  const cd = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, uniforms: { ...U }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: NOISE + FOG + 'varying vec3 vW; void main(){ vec2 p=vW.xz*.0042; float n=fbm(vec3(p+uTime*.018,uTime*.01)); float e=fbm(vec3((p+vec2(.22,-.4))+uTime*.018,uTime*.01)); float lit=clamp(.5+(n-e)*3.6,0.,1.6); vec3 c=mix(vec3(.014,.021,.036),vec3(.16,.20,.28),lit*n*1.3); float b=smoothstep(.62,.85,fbm(vec3(p*1.7,9.)))*max(0.,sin(uTime*5.+vW.x*.002)*sin(uTime*13.1)); c+=vec3(.9,.25,.12)*b*.55; float d=length(vW-cameraPosition); c=mix(c,vec3(.05,.065,.09),1.-exp(-d*.0005)); gl_FragColor=vec4(c,smoothstep(.12,.42,n+.1)); }' }));
  cd.position.y = 2350; cd.visible = false; scene.add(cd); W.cloudDeck = cd;
}

function buildRain(scene) {
  const N = 6500, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(N * 4); for (let k = 0; k < s.length; k++) s[k] = Math.random(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N;
  const m = fxMat({ side: THREE.DoubleSide, uniforms: { uRain: W.rain, uRainMin: W.rainMin }, vertexShader: /* glsl */`
    attribute vec4 aS; uniform float uRain,uRainMin; varying float vA; varying vec3 vC; varying float vX;
    void main(){
      vec3 box=vec3(46.,28.,46.); float sp=26.+9.*aS.w; vec3 wind=vec3(5.5,-sp,3.5);
      vec3 p=aS.xyz*box+wind*uTime; p=mod(p-cameraPosition,box)-box*.5+cameraPosition;
      float len=.55+.5*aS.w; vec3 dir=normalize(wind); vec3 vd=normalize(p-cameraPosition); vec3 sd=normalize(cross(dir,vd));
      float d=distance(p,cameraPosition); vec3 w=p+dir*len*position.y+sd*position.x*(.0045+.0009*d);
      vA=uRain*smoothstep(uRainMin,uRainMin+1.2,d)*smoothstep(24.,10.,d)*step(aS.w,uRain); vX=position.x;
      vC=uFogCol*5.+uFlash*vec3(.5,.6,.8); for(int i=0;i<${6};i++){ vec3 q=p-uGlowPos[i].xyz; vC+=uGlowCol[i]*4./(1.+.02*dot(q,q))*.6; }
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(vA<=0.) gl_Position=vec4(2.,2.,2.,1.);
    }`, fragmentShader: 'varying float vA,vX; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*vA*.42*(1.-vX*vX),1.); }' });
  const r = new THREE.Mesh(g, m); r.frustumCulled = false; r.renderOrder = 5; scene.add(r); W.rainMesh = r;
  // Percikan hujan di tanah
  const g2 = new THREE.InstancedBufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g2.setIndex([0, 1, 2, 0, 2, 3]); g2.setAttribute('aS', new THREE.InstancedBufferAttribute(s.slice(0, 1100 * 4), 4)); g2.instanceCount = 1100;
  const m2 = fxMat({ uniforms: { uH: { value: W.heightTex }, uRain: W.rain, uRainMin: W.rainMin }, side: THREE.DoubleSide, vertexShader: /* glsl */`
    attribute vec4 aS; uniform sampler2D uH; uniform float uRain,uRainMin; varying vec2 vU; varying float vA,vT;
    void main(){ float t=uTime*3.2+aS.x*17.; float c=floor(t); vT=fract(t); vec2 r=vec2(h12(vec2(c,aS.y*91.)),h12(vec2(c+3.,aS.z*73.)));
      vec2 xz=cameraPosition.xz+(r-.5)*32.; float y=texture2D(uH,((xz-vec2(${GX0}.,${GZ0}.))/${GS}+.5)/vec2(${GN}.,${GM}.)).r; y=max(y,.0);
      vec3 p=vec3(xz.x,y,xz.y); vec3 sd=normalize(cross(vec3(0,1,0),p-cameraPosition)); float s=.02+.05*vT; vU=position.xy; float d=distance(p,cameraPosition);
      vA=uRain*(1.-vT)*smoothstep(18.,6.,d)*step(uRainMin,d)*step(cameraPosition.y,60.); p+=sd*position.x*s; p.y+=position.y*s*1.3; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'varying vec2 vU; varying float vA,vT; void main(){ float d=length(vec2(vU.x,vU.y*1.1)); float a=smoothstep(.22,0.,abs(d-.25-.6*vT)); gl_FragColor=vec4((uFogCol*3.+uFlash*.4)*a*vA,1.); }' });
  const r2 = new THREE.Mesh(g2, m2); r2.frustumCulled = false; r2.renderOrder = 5; scene.add(r2); W.splashMesh = r2;
}

function buildMist(scene) {
  const N = 26, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(N * 4); for (let k = 0; k < s.length; k++) s[k] = Math.random(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N;
  const m = fxMat({ blending: THREE.NormalBlending, uniforms: { uH: { value: W.heightTex }, uRain: W.rain }, vertexShader: /* glsl */`
    attribute vec4 aS; uniform sampler2D uH; uniform float uRain; varying vec2 vU; varying float vA,vS; varying vec3 vC;
    void main(){ vec2 box=vec2(150.); vec2 xz=aS.xy*box+vec2(1.6,.8)*uTime*(.5+aS.z); xz=mod(xz-cameraPosition.xz,box)-box*.5+cameraPosition.xz;
      float y=texture2D(uH,((xz-vec2(${GX0}.,${GZ0}.))/${GS}+.5)/vec2(${GN}.,${GM}.)).r; vec3 c=vec3(xz.x,max(y,0.)+2.6+aS.w*2.4,xz.y); float s=13.+11.*aS.z;
      vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vec3 p=c+r*position.x*s+vec3(0,1,0)*position.y*s*.34; vU=position.xy; vS=aS.w*30.;
      float d=distance(c,cameraPosition); vA=smoothstep(7.,24.,d)*smoothstep(75.,50.,d)*step(.2,uRain)*step(cameraPosition.y,60.);
      vC=uFogCol*1.7+uFlash*vec3(.2,.26,.35); for(int i=0;i<6;i++){ vec3 q=c-uGlowPos[i].xyz; vC+=uGlowCol[i]*.9/(1.+.012*dot(q,q)); }
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(vA<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying vec2 vU; varying float vA,vS; varying vec3 vC; void main(){ float r=dot(vU,vU); if(r>1.) discard; float n=vnoise(vec3(vU*2.2+vS,uTime*.12))*.65+vnoise(vec3(vU*5.+vS,uTime*.2))*.35; gl_FragColor=vec4(vC,vA*.42*pow(max(0.,1.-r),1.5)*smoothstep(.25,.8,n)); }' });
  const r = new THREE.Mesh(g, m); r.frustumCulled = false; r.renderOrder = 4; scene.add(r); W.mist = r;
}

let boltGeo, boltMesh;
function buildLightning(scene) {
  boltGeo = new THREE.BufferGeometry(); boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 6 * 3), 3));
  boltMesh = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6.5, 10), side: THREE.DoubleSide, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); boltMesh.frustumCulled = false; boltMesh.visible = false; scene.add(boltMesh);
}
export function strike(power = 1) {
  W.flashT = 0.0001; W.flashP = power; W.flashN = 2 + (Math.random() * 3 | 0);
  const P = boltGeo.attributes.position; let k = 0; const quad = (a, b, w) => { if (k + 6 > P.count) return; for (const [p, s] of [[a, -w], [a, w], [b, w], [a, -w], [b, w], [b, -w]]) P.setXYZ(k++, p[0] + s, p[1], p[2]); };
  let p = [rand(-240, 240), 330, rand(-330, -430) - 300]; const run = (q, n, w, lean) => { for (let i = 0; i < n; i++) { const t = [q[0] + rand(-13, 13) + lean, q[1] - rand(9, 17), q[2]]; quad(q, t, w); if (w > 0.5 && Math.random() < 0.16) run(t, 7, w * 0.35, rand(-9, 9)); q = t; } };
  run(p, 24, 0.95, 0); while (k < P.count) P.setXYZ(k++, 0, -900, 0); P.needsUpdate = true;
  boltMesh.visible = W.cloudDeck.visible === false; return W.flashP;
}

export function buildWorld(scene) {
  buildSky(scene); buildTerrain(scene); buildSea(scene); buildRocks(scene); buildProps(scene); buildFortress(scene); buildRain(scene); buildMist(scene); buildLightning(scene);
}

export function updateWorld(dt, onThunder) {
  W.lightningAt -= dt;
  if (W.lightningAt < 0) { W.lightningAt = rand(7, 19); const p = rand(0.55, 1.1); strike(p); onThunder && onThunder(p); }
  if (W.flashT > 0) {
    W.flashT += dt; const t = W.flashT, e = Math.exp(-t * 5.5) * (0.55 + 0.45 * Math.sin(t * 46 * (0.6 + 0.2 * W.flashN))); U.uFlash.value = Math.max(0, e) * 0.62 * W.flashP;
    if (t > 0.16) boltMesh.visible = false; if (t > 1.1) { W.flashT = 0; U.uFlash.value = 0; }
  }
  for (const s of W.searchlights) { const t = G.time * 0.13 + s.userData.s; s.visible = W.power.value > 0.02; s.rotation.set(-0.42 + Math.sin(t * 1.7) * 0.16, Math.sin(t) * 0.8, 0, 'YXZ'); }
}
