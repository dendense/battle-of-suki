// Model prajurit prosedural dan perender instanced. Animasi dihitung di vertex shader,
// jadi 300 prajurit hanya memakai beberapa draw call.
import { mobile } from './screen.js';
import * as THREE from 'three';
import { G, U, fogify, fxMat, smooth, damp, angDamp, clamp } from './env.js';
import { Builder } from './geo.js';
import { pack } from './quant.js';
import { seen, shades, onCull, twoCounts, CULL } from './cull.js';

// Tulang: 0 pinggul, 1 dada, 2 kepala, 3/13 lengan atas dan bawah kiri, 8/14 kanan, 4/5 kaki kiri, 6/7 kaki kanan,
// 9/10/12 perlengkapan medis (dada, kepala, tangan kanan), 11 senapan (di punggung atau di tangan), 15 talinya,
// 16/17 perban di tangan kiri dan kanan, 18/19 mantel dan pinggiran helm garnisun musuh
const L = -1, R = 1;
function ally(hi) {
  const b = new Builder(), s = hi ? 9 : 5, C = { suit: 0x1d2226, plate: 0x4b555c, dark: 0x14171a, trim: 0x67747c, web: 0x3b3a30, cy: 0x35d8ff };
  const bx = (w, h, d, o) => b.box(w, h, d, hi ? o : { ...o, bevel: 0 });
  for (const S of [L, R]) {
    const T = S === L ? 4 : 6, H = T + 1, x = 0.115 * S;
    b.limb([x, 0.97, 0], [x * 1.08, 0.5, -0.01], 0.098, 0.068, { bone: T, color: C.suit, seg: s });
    b.limb([x * 1.08, 0.52, 0], [x * 1.08, 0.1, 0.02], 0.07, 0.05, { bone: H, color: C.suit, seg: s });
    bx(0.15, 0.27, 0.09, { bone: T, pos: [x * 1.15, 0.76, -0.075], color: C.plate });
    bx(0.13, 0.3, 0.08, { bone: H, pos: [x * 1.08, 0.31, -0.06], color: C.plate });
    bx(0.125, 0.11, 0.29, { bone: H, pos: [x * 1.08, 0.055, -0.045], color: C.dark });
    if (hi) {
      bx(0.13, 0.13, 0.07, { bone: H, pos: [x * 1.08, 0.51, -0.085], color: C.trim });
      bx(0.07, 0.17, 0.13, { bone: T, pos: [x + 0.105 * S, 0.8, 0.01], color: C.web });
      bx(0.138, 0.035, 0.3, { bone: H, pos: [x * 1.08, 0.018, -0.045], color: 0x0b0c0d });
      b.limb([x * 1.08, 0.42, 0.055], [x * 1.08, 0.18, 0.06], 0.045, 0.035, { bone: H, color: C.plate, seg: 6 });
      bx(0.09, 0.02, 0.012, { bone: H, pos: [x * 1.08, 0.43, -0.104], color: 0x8a979f });
    }
  }
  bx(0.34, 0.2, 0.25, { bone: 0, pos: [0, 0.98, 0], color: C.suit });
  bx(0.32, 0.22, 0.22, { bone: 1, pos: [0, 1.13, 0], color: C.suit });
  bx(0.43, 0.33, 0.29, { bone: 1, pos: [0, 1.33, -0.01], color: C.plate });
  bx(0.34, 0.46, 0.18, { bone: 1, pos: [0, 1.31, 0.24], color: C.web });
  bx(0.05, 0.22, 0.012, { bone: 1, pos: [0, 1.36, 0.336], color: C.cy, emis: 3.2 });
  for (const S of [L, R]) bx(0.17, 0.13, 0.22, { bone: 1, pos: [0.275 * S, 1.475, 0], rot: [0, 0, -0.28 * S], color: C.plate });
  if (hi) {
    bx(0.38, 0.075, 0.28, { bone: 0, pos: [0, 1.04, 0], color: C.web });
    for (const x of [-0.15, -0.05, 0.05, 0.15]) bx(0.085, 0.12, 0.06, { bone: 0, pos: [x, 0.985, -0.15], color: C.web });
    bx(0.2, 0.2, 0.05, { bone: 1, pos: [0, 1.36, -0.165], color: C.trim });
    for (const x of [-0.12, 0, 0.12]) bx(0.09, 0.13, 0.055, { bone: 1, pos: [x, 1.19, -0.145], color: C.web });
    bx(0.03, 0.09, 0.02, { bone: 1, pos: [0.13, 1.42, -0.168], color: C.cy, emis: 2.6 });
    for (const S of [L, R]) { b.cyl(0.05, 0.05, 0.4, 8, { bone: 1, pos: [0.2 * S, 1.29, 0.25], color: C.dark }); bx(0.045, 0.32, 0.03, { bone: 1, pos: [0.13 * S, 1.38, -0.155], rot: [0, 0, 0.1 * S], color: C.web }); bx(0.1, 0.02, 0.14, { bone: 1, pos: [0.29 * S, 1.545, 0], rot: [0, 0, -0.28 * S], color: 0x8a979f }); }
    b.cyl(0.075, 0.075, 0.36, 10, { bone: 1, pos: [0, 1.58, 0.24], rot: [0, 0, 1.57], color: 0x4a4636 });
    b.cyl(0.006, 0.004, 0.55, 5, { bone: 1, pos: [-0.14, 1.78, 0.27], color: 0x111111 });
    b.cyl(0.09, 0.1, 0.09, 10, { bone: 1, pos: [0, 1.525, 0], color: C.dark });
    b.limb([0.09, 1.46, 0.2], [0.1, 1.62, 0.09], 0.02, 0.02, { bone: 1, color: C.dark, seg: 6 });
  }
  // Helm tertutup
  b.sph(0.155, hi ? 18 : 8, hi ? 12 : 6, { bone: 2, pos: [0, 1.71, 0.005], scale: [0.95, 1, 1.12], color: C.plate });
  bx(0.2, 0.13, 0.12, { bone: 2, pos: [0, 1.615, -0.09], color: C.dark });
  bx(0.235, 0.05, 0.1, { bone: 2, pos: [0, 1.7, -0.125], color: C.cy, emis: hi ? 2.2 : 3 });
  if (hi) {
    bx(0.27, 0.03, 0.16, { bone: 2, pos: [0, 1.745, -0.105], color: C.trim });
    bx(0.05, 0.03, 0.3, { bone: 2, pos: [0, 1.862, 0.0], color: C.trim });
    for (const S of [L, R]) { b.cyl(0.052, 0.045, 0.045, 12, { bone: 2, pos: [0.15 * S, 1.68, 0.0], rot: [0, 0, 1.57], color: C.trim }); b.cyl(0.03, 0.03, 0.05, 10, { bone: 2, pos: [0.055 * S, 1.585, -0.155], rot: [1.57, 0, 0], color: 0x2c3236 }); }
    bx(0.03, 0.05, 0.08, { bone: 2, pos: [0.15, 1.76, -0.06], color: 0x222222 });
    // Belakang helm: pelindung tengkuk, tali, dan lampu nomor regu
    bx(0.25, 0.085, 0.07, { bone: 2, pos: [0, 1.62, 0.135], rot: [0.25, 0, 0], color: C.dark }); bx(0.12, 0.1, 0.045, { bone: 2, pos: [0, 1.735, 0.163], rot: [-0.18, 0, 0], color: C.trim }); bx(0.02, 0.055, 0.01, { bone: 2, pos: [0, 1.735, 0.189], rot: [-0.18, 0, 0], color: C.cy, emis: 2.4 }); b.torus(0.152, 0.009, 5, 22, { bone: 2, pos: [0, 1.7, 0.005], rot: [1.57, 0, 0], scale: [0.98, 1.13, 1], color: C.dark });
    for (const S of [L, R]) { bx(0.055, 0.12, 0.05, { bone: 2, pos: [0.09 * S, 1.765, 0.115], rot: [-0.45, 0.6 * S, 0], color: C.trim }); b.limb([0.15 * S, 1.67, 0.03], [0.1 * S, 1.6, 0.15], 0.011, 0.011, { bone: 2, color: 0x0b0c0d, seg: 5 }); }
  }
  arms(b, hi, s, C);
  rifle(b, hi, C.cy);
  // Medis, hanya tampil untuk tipe 3
  const M = 0xd8fff0, X = (w, h, d, bone, p, e) => { bx(w, h * 0.32, d, { bone, pos: p, color: M, emis: e, bevel: 0 }); bx(w * 0.32, h, d, { bone, pos: p, color: M, emis: e, bevel: 0 }); };
  bx(0.46, 0.5, 0.26, { bone: 9, pos: [0, 1.36, 0.36], color: 0xb9beb8 }); X(0.26, 0.26, 0.02, 9, [0, 1.38, 0.5], 1.8); X(0.13, 0.13, 0.02, 9, [-0.1, 1.41, -0.2], 1.8); X(0.1, 0.1, 0.02, 10, [0, 1.8, -0.165], 2);
  for (const S of [L, R]) bx(0.19, 0.05, 0.24, { bone: 9, pos: [0.275 * S, 1.53, 0], rot: [0, 0, -0.28 * S], color: 0xb9beb8 });
  // Perban di lengan bawah dan telapak
  for (const S of [L, R]) { const bone = S === L ? 16 : 17; b.limb([0.317 * S, 1.09, 0.006], [0.325 * S, 0.83, -0.004], 0.071, 0.064, { bone, color: 0xd8d2c4, seg: s }); if (hi) for (let k = 0; k < 4; k++) b.torus(0.069, 0.007, 4, 12, { bone, pos: [0.319 * S, 1.04 - k * 0.055, 0.003], rot: [1.57 + (k % 2 ? 0.25 : -0.2), 0, 0], color: 0xaaa393 }); }
  // Garnisun benteng: mantel panjang dan helm berpinggiran lebar
  b.cyl(0.21, 0.31, 0.56, hi ? 14 : 7, { bone: 18, pos: [0, 0.79, 0.01], color: 0x34363a }).cyl(0.168, 0.232, 0.085, hi ? 18 : 8, { bone: 19, pos: [0, 1.715, 0.012], color: 0x3a3d40 }); bx(0.46, 0.06, 0.02, { bone: 18, pos: [0, 1.0, -0.2], color: 0x18191b });
  b.cyl(0.016, 0.016, 0.16, 8, { bone: 12, pos: [0.325, 0.82, -0.05], color: 0xe8eeee }).cyl(0.018, 0.018, 0.07, 8, { bone: 12, pos: [0.325, 0.78, -0.05], color: 0x40ffb0, emis: 4 });
  // aSoft = 1 untuk kain: seragam, kantong, perban, ransel, dan mantel garnisun
  const g = b.build(true), soft = new Set([C.suit, C.web, 0x4a4636, 0xd8d2c4, 0xaaa393, 0xb9beb8, 0x34363a].map((h) => new THREE.Color(h).r.toFixed(5) + new THREE.Color(h).b.toFixed(5))), col = g.attributes.color, f = new Float32Array(col.count); for (let k = 0; k < f.length; k++) f[k] = soft.has(col.getX(k).toFixed(5) + col.getZ(k).toFixed(5)) ? 1 : 0;
  g.setAttribute('aSoft', new THREE.BufferAttribute(f, 1)); return pack(g);
}
// Lengan dibuat lurus ke bawah; tekukan dan ayunannya dihitung di shader. Tiap lengan bawah memakai pelontar shield.
function arms(b, hi, s, C) {
  for (const S of [L, R]) {
    const T = S === L ? 3 : 8, F = S === L ? 13 : 14, bx = (w, h, d, o) => b.box(w, h, d, hi ? o : { ...o, bevel: 0 });
    b.limb([0.265 * S, 1.45, 0], [0.315 * S, 1.15, 0.01], 0.068, 0.054, { bone: T, color: C.suit, seg: s });
    b.limb([0.315 * S, 1.17, 0.01], [0.325 * S, 0.92, 0], 0.056, 0.04, { bone: F, color: C.suit, seg: s });
    bx(0.075, 0.1, 0.1, { bone: F, pos: [0.325 * S, 0.865, -0.005], color: C.dark });
    bx(0.1, 0.2, 0.13, { bone: F, pos: [0.345 * S, 1.03, 0], color: C.plate });
    bx(0.014, 0.12, 0.035, { bone: F, pos: [0.4 * S, 1.03, 0], color: C.cy, emis: 2.6 });
    if (hi) {
      b.sph(0.064, 8, 6, { bone: F, pos: [0.315 * S, 1.16, 0.012], color: C.trim }); bx(0.1, 0.13, 0.12, { bone: T, pos: [0.3 * S, 1.3, 0], color: C.plate });
      for (const z of [-0.05, 0.05]) bx(0.026, 0.23, 0.022, { bone: F, pos: [0.392 * S, 1.03, z], color: C.trim }); bx(0.07, 0.025, 0.14, { bone: F, pos: [0.35 * S, 0.925, 0], color: C.trim });
      for (let k = 0; k < 3; k++) bx(0.024, 0.07, 0.026, { bone: F, pos: [0.315 * S, 0.805, -0.03 + k * 0.03], rot: [0.3, 0, 0], color: C.dark });
    }
  }
}
// Senapan disandang miring di samping ransel, laras ke atas
function rifle(b, hi, glow) {
  const B = new THREE.Vector3(0.3, 0.954, 0), M = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-0.954, 0.3, 0), B.clone().negate()).setPosition(0.02, 1.02, 0.372);
  const at = (p, r) => M.clone().multiply(new THREE.Matrix4().makeRotationX(r || 0).setPosition(p[0], p[1], p[2])), g = (w, h, d, p, c, e = 0) => b.box(w, h, d, { bone: 11, matrix: at(p), color: c, emis: e, bevel: hi ? undefined : 0 }), c = (r0, r1, l, n, p, col) => b.cyl(r0, r1, l, n, { bone: 11, matrix: at(p, 1.5708), color: col });
  g(0.055, 0.1, 0.42, [0, 0, -0.32], 0x24292c); g(0.045, 0.1, 0.24, [0, -0.02, 0], 0x2c3236); g(0.04, 0.055, 0.34, [0, 0.005, -0.66], 0x39434a); c(0.015, 0.013, 0.26, 7, [0, 0.005, -0.93], 0x14171a); g(0.035, 0.17, 0.07, [0, -0.12, -0.36], 0x1a1e20);
  if (hi) { g(0.035, 0.05, 0.16, [0, 0.085, -0.3], 0x14171a); g(0.06, 0.012, 0.2, [0, 0.02, -0.62], glow, 0.5); g(0.032, 0.09, 0.04, [0, -0.085, -0.2], 0x1d2124); c(0.022, 0.022, 0.07, 8, [0, 0.005, -1.05], 0x23282b); b.limb([0.29, 1.5, 0.3], [-0.2, 0.98, 0.33], 0.014, 0.014, { bone: 15, color: 0x2c2b22, seg: 5 }); b.limb([0.2, 1.54, -0.1], [-0.2, 1.16, -0.19], 0.016, 0.016, { bone: 15, color: 0x2c2b22, seg: 5 }); }
}
const VPARS = /* glsl */`
attribute float aBone; attribute float aEmis; attribute vec4 iPos,iAnim,iMisc,iAct,iEx;
varying float vEmis; varying float vHurt;
mat3 rX(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 rY(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rZ(float a){ float c=cos(a),s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
// Sudut paha dan lutut sepanjang satu langkah. Semua kurvanya mulus: lutut menekuk saat kaki diayun, lurus saat menapak.
// Rumus yang sama ada di legDrop() supaya telapak tetap menyentuh tanah.
vec2 gait(float q, bool left, float run, float kw, float ww){
  float f=.5+.5*cos(q-.25), k=f*f*f; float th=(sin(q)*.70+.10*sin(2.*q)+.15)*run, sh=-(.13+1.34*k)*run;
  th=mix(th,left?1.6:.02,kw); sh=mix(sh,left?-1.6:-1.55,kw); return vec2(mix(th,1.12+sin(q)*.46,ww),mix(sh,-1.68-.34*k,ww));
}
// Mengembalikan posisi dan memutar normal sesuai pose.
vec3 posePoint(vec3 p, inout vec3 n){
  int b=int(aBone+.5); float ph=iAnim.x, run=iAnim.y, cr=iAnim.z, rc=clamp(iAnim.w,0.,1.), dd=iMisc.x, sd=iMisc.z, up=iAct.x, ca=iAct.y, gun=iEx.x, dg=iEx.w; bool med=iMisc.y>2.5&&iMisc.y<3.5;
  if(b==9||b==10||b==12){ if(!med) return vec3(0.,-60.,0.); b=b==9?1:b==10?2:14; }
  if(b==15){ if(med||gun>.5) return vec3(0.,-60.,0.); b=1; }
  if(b==16||b==17){ if((b==16?iEx.y:iEx.z)<3.5) return vec3(0.,-60.,0.); b=b==16?13:14; }
  if(b>17){ if(iMisc.y<3.5) return vec3(0.,-60.,0.); b=b==18?0:2; }
  if(b==11){ if(med) return vec3(0.,-60.,0.); b=1; if(gun>.5){ // dari punggung ke tangan: laras menghadap ke depan, menunduk selama belum membidik
    mat3 q=mat3(0.,-.954,-.3, 0.,.3,-.954, 1.,0.,0.); mat3 t=rX(max(gun-1.,0.)-.5*(1.-smoothstep(.8,1.,gun)))*rY(.35*(1.-smoothstep(.8,1.,gun))); p=t*(q*(p-vec3(.02,1.02,.372)))+vec3(.075,1.4,-.1); n=t*(q*n); } }
  float br=sin(uT*1.7+sd*40.)*.012*(1.-run), w=smoothstep(.06,.3,run), kw=cr*(1.-w), ww=cr*w; // kw berlutut diam, ww berjalan jongkok
  if(b>=4&&b<=7){
    bool left=b<6; float q=left?ph:ph+3.14159; vec3 hip=vec3(left?-.115:.115,.95,0.), kn=vec3(hip.x*1.08,.5,0.);
    vec2 gt=gait(q,left,run,kw,ww); float th=gt.x, sh=gt.y;
    float spl=(left?-1.:1.); float lq=fract(sd*7.+(left?.37:0.)), bk=step(.45,sd); th=mix(th,.6*lq*bk,dd); sh=mix(sh,-lq*mix(.35,1.05,bk),dd);
    if(b==5||b==7){ mat3 m=rX(sh); p=m*(p-kn)+kn; n=m*n; }
    mat3 m=rX(th)*rZ(dd*.28*spl); p=m*(p-hip)+hip; n=m*n;
  } else {
    vec3 wa=vec3(0.,1.02,0.), nk=vec3(0.,1.55,0.);
    if(b==2){ mat3 m=rY(sin(uT*.6+sd*30.)*.35*(1.-rc)*(1.-up)*(1.-run)*(1.-dd))*rX(.12*run+iMisc.w+.3*cr); p=m*(p-nk)+nk; n=m*n; }
    if(b==3||b==8||b>12){
      // A ayunan bahu ke depan, E tekukan siku, Z lengan menjauh dari badan. Urutan: santai/lari, menggotong, bekerja, shield, sorak, gugur
      float s=(b==3||b==13)?-1.:1., q=s<0.?ph+3.14159:ph, side=ca<-.5?1.:-1.;
      float A=mix(.03+.4*cr+br*2.,.12+sin(q)*.85,run), E=mix(.2+.9*cr,1.45+.3*sin(q),run), Z=.07*s, k=clamp(ca*s,0.,1.);
      A=mix(A,-.04+.5*cr,k); E=mix(E,.08,k); A=mix(A,.9+.12*sin(uT*8.+s),rc); E=mix(E,.45,rc); Z=mix(Z,-.18*s,rc);
      k=up*step(.5,s*side); A=mix(A,.92,k); E=mix(E,1.35,k); Z=mix(Z,-.42*s,k); k=up*step(s*side,-.5)*(1.-abs(ca)); A=mix(A,.35,k*.7); E=mix(E,1.2,k*.7);
      k=dg*step(.5,ca*s); A=mix(A,-.5,k); E=mix(E,.06,k); Z=mix(Z,-.16*s,k); // menyeret: tangan pemegang tertinggal di belakang
      { float h=s<0.?iEx.y:iEx.z; h-=4.*step(3.5,h); A=mix(A,.72,h); E=mix(E,2.05,h); Z=mix(Z,-.5*s,h); } // tangan yang terluka dilipat ke dada
      { float g=smoothstep(.42,.72,gun)*(1.-dd), z=1.-smoothstep(.8,1.,gun), w1=smoothstep(.04,.3,gun)*(1.-smoothstep(.42,.6,gun))*step(0.,s)*(1.-dd); A=mix(A,2.8,w1); E=mix(E,2.,w1); A=mix(A,(s>0.?.56:1.09)-.34*z+max(gun-1.,0.),g); E=mix(E,s>0.?1.43:.64,g); Z=mix(Z,s>0.?-.42:.6,g); }
      k=iAct.z*step(0.,s); A=mix(A,2.75+.15*sin(uT*5.+sd*20.),k); E=mix(E,.3,k);
      float r=fract(sd*13.+s*.31); A=mix(A,r*2.7-.5,dd); E=mix(E,.6*r,dd); Z=mix(Z,s*(.25+.7*fract(sd*5.+s*.17)),dd);
      vec3 el=vec3(s*.315,1.16,.01), so=vec3(s*.265,1.43,0.);
      if(b>12){ mat3 m=rX(E); p=m*(p-el)+el; n=m*n; }
      mat3 m=rX(A)*rZ(Z); p=m*(p-so)+so; n=m*n;
    }
    if(b>=1){ mat3 m=rX(-(.26*run+.16*cr+.12*ww+.05+.34*dg)+br+.028*run*cos(2.*ph-.5))*rZ(.035*run*cos(ph)*(1.-.5*cr))*rY(sin(ph-.2)*.17*run*(1.-abs(ca))*(1.-.6*up)); p=m*(p-wa)+wa; n=m*n; }
  }
  p.x+=.022*run*cos(ph)*(1.-dd); { mat3 m=rZ(iAct.w*(1.-dd)); p=m*p; n=m*n; } // berat badan berpindah ke kaki yang menapak, dan badan miring saat berbelok
  if(dd>0.){ float a=dd*1.52*(sd>.45?1.:-1.); mat3 m=rZ(dd*(sd-.5)*.6)*rX(a); p=m*(p-vec3(0.,.95,0.))+vec3(0.,mix(.95,.15,dd),0.); n=m*n; }
  mat3 y=rY(iPos.w); n=y*n; return y*p+iPos.xyz;
}`;
export const LED = { value: 0.16 }; // hanya di ponsel: warna dasar LED digelapkan, supaya tidak ikut menyala saat kena lampu dan petir
const patch = () => ({
  key: 'soldier', uniforms: { uT: U.uTime, uLed: LED }, sss: true,
  vPars: 'uniform float uT; attribute float aSoft; varying vec3 vO,vON; varying float vSoft;' + VPARS + 'vec3 sPos;',
  vNormal: 'vO=position; vON=normal; vSoft=aSoft; sPos=posePoint(position,objectNormal);', vPos: 'transformed=sPos; vEmis=aEmis;',
  vColor: 'if(aEmis>0.&&iMisc.y>.5&&iMisc.y<1.5) vColor=vec3(1.,.42,.05); if(aEmis>0.&&iMisc.y>1.5&&iMisc.y<2.5) vColor=vec3(1.,.93,.8); if(iMisc.y>3.5) vColor=aEmis>0.?vec3(1.,.06,.03):vColor*vec3(.5,.46,.46); vEmis*=1.-iMisc.x*(.80+.14*step(.55,fract(sin(floor(uT*7.)+iMisc.z*91.)*43758.5)));',
  fPars: 'uniform float uLed; varying float vEmis,vSoft; varying vec3 vO,vON; vec4 gT; vec2 sUV(){ vec3 a=abs(vON); return a.y>.6?vO.xz:(a.x>a.z?vO.zy:vO.xy); }',
  // Pelat memakai peta logam tergores, seragam dan kantong memakai peta kain. Kain juga meneruskan sebagian cahaya ledakan dan menara dari belakang
  fColor: (mobile ? 'if(vEmis>0.) diffuseColor.rgb*=uLed;' : '') + '{ float g=vnoise(vO*vec3(9.,4.,9.)); vec2 q=sUV(); if(vSoft>.5) gT=texture2D(uCloth,q*3.1); else gT=texture2D(uMetal,q*1.7+.3); gAO=gT.a; diffuseColor.rgb*=(.6+.7*g)*(vSoft>.5?.65+.5*gT.a:.62+.75*gT.b); gSSS=vSoft*.8; gSSC=diffuseColor.rgb*vec3(1.7,1.15,.9)+vec3(.012,.008,.006); }',
  fNormal: 'normal=mapN(normal,-vViewPosition,sUV(),nxy(gT)*mix(1.2,1.5,vSoft));',
  fRough: 'roughnessFactor=clamp(mix(roughnessFactor*(.55+.95*gT.b),gT.b,vSoft)-.28*vnoise(vWPos*vec3(16.,3.,16.)-vec3(0.,uTime*-1.4,0.)),.14,1.);',
  // LED diredupkan supaya tidak silau: 28% di dekat kamera, 60% di kejauhan agar warna perannya tetap terbaca menembus kabut
  // Di ponsel satu garis LED hanya selebar satu dua piksel dan tidak dihaluskan, jadi terlihat jauh lebih silau dan perlu lebih redup
  fEmis: `totalEmissiveRadiance+=vColor*vEmis*mix(${mobile ? '.03,.08' : '.28,.6'},smoothstep(7.,38.,length(vViewPosition)));`,
});

// Turunnya panggul supaya kaki yang menapak tetap di tanah; saat berlari kencang badan sedikit melayang di antara dua langkah
function legDrop(ph, run, cr) {
  const w = smooth(0.06, 0.3, run), kw = cr * (1 - w), ww = cr * w, L = [0, 1].map((left) => {
    const q = left ? ph : ph + Math.PI, f = 0.5 + 0.5 * Math.cos(q - 0.25), k = f * f * f; let th = (Math.sin(q) * 0.7 + 0.1 * Math.sin(2 * q) + 0.15) * run, sh = -(0.13 + 1.34 * k) * run;
    th += ((left ? 1.6 : 0.02) - th) * kw; sh += ((left ? -1.6 : -1.55) - sh) * kw; th += (1.12 + Math.sin(q) * 0.46 - th) * ww; sh += (-1.68 - 0.34 * k - sh) * ww; return 0.95 - 0.45 * Math.cos(th) - 0.5 * Math.cos(th + sh);
  }), h = clamp(0.5 + (L[1] - L[0]) / 0.16), m = L[1] + (L[0] - L[1]) * h - 0.08 * h * (1 - h), a = smooth(0.55, 1, run) * (1 - cr); return Math.max(0, m) * (1 - 0.8 * a) - 0.055 * a * Math.sin(ph) ** 2;
}
// Lapisan penghalus: gerak dari AI dilewatkan lagi supaya perubahan pose dan arah selalu punya percepatan, bukan patah.
// Tinggi orang di dalam pesawat (ship, cast) tidak ikut dihaluskan: mereka harus menempel di lantai yang turun puluhan meter per detik
function soften(s, dt) {
  let r = s.r; if (!r || Math.abs(s.x - r.x) + Math.abs(s.z - r.z) > 3) r = s.r = { x: s.x, z: s.z, y: s.y, yaw: s.yaw, run: s.run, crouch: s.crouch, aim: s.aim, sh: s.sh, carry: s.carry, wave: s.wave, look: s.look || 0, roll: 0, gun: s.gun, drag: s.drag, fl: s.foldL, fr: s.foldR };
  if (dt <= 0) return r; const y0 = r.yaw, dx = s.x - r.x, dz = s.z - r.z, v = Math.min(8, Math.hypot(dx, dz) / dt); r.x = s.x; r.z = s.z; r.yaw = angDamp(y0, s.yaw, 13, dt); let w = r.yaw - y0; w -= Math.round(w / 6.28319) * 6.28319;
  r.y = s.alive && s.st !== 'ship' && s.st !== 'cast' && Math.abs(s.y - r.y) < 1 ? damp(r.y, s.y, 20, dt) : s.y; r.run = damp(r.run, s.run, 11, dt); r.crouch = damp(r.crouch, s.crouch, 11, dt); r.aim = damp(r.aim, s.aim, 11, dt); r.sh = damp(r.sh, s.sh, 24, dt); r.carry = damp(r.carry, s.carry, 11, dt); r.wave = damp(r.wave, s.wave, 8, dt); r.look = damp(r.look, s.look || 0, 9, dt); r.gun = damp(r.gun, s.gun, 5, dt); r.drag = damp(r.drag, s.drag, 6, dt); r.fl = damp(r.fl, s.foldL, 9, dt); r.fr = damp(r.fr, s.foldR, 9, dt);
  r.roll = damp(r.roll, s.alive ? clamp(w / dt * v * 0.022, -0.2, 0.2) + s.limp * 0.13 * Math.sin(s.phase) * clamp(s.run * 3) : 0, 6 + 5 * s.limp, dt); return r;
}

class Batch {
  constructor(geo, cap, mat, scene) {
    const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
    this.a = ['iPos', 'iAnim', 'iMisc', 'iAct', 'iEx'].map((n) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); return at; });
    this.n = 0; this.cap = cap; this.g = g; this.arr = this.a.map((x) => x.array); this.mesh = new THREE.Mesh(g, mat); this.q = twoCounts(this.mesh, (n) => { g.instanceCount = n; }); this.mesh.castShadow = this.mesh.receiveShadow = true;
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    dm.onBeforeCompile = (s) => { s.uniforms.uT = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;' + VPARS).replace('#include <begin_vertex>', 'vec3 dn=vec3(0.,1.,0.); vec3 transformed=posePoint(position,dn);'); };
    dm.customProgramCacheKey = () => 'soldierDepth'; this.mesh.customDepthMaterial = dm; scene.add(this.mesh);
  }
  push(s) {
    if (this.n >= this.cap) return; const k = this.n++ * 4, [p, a, m, c, e] = this.arr, r = s.r;
    p[k] = s.x; p[k + 1] = r.y - legDrop(s.phase, r.run, r.crouch) * (1 - s.dead); p[k + 2] = s.z; p[k + 3] = r.yaw; a[k] = s.phase; a[k + 1] = r.run; a[k + 2] = r.crouch; a[k + 3] = r.aim; m[k] = s.dead; m[k + 1] = s.type; m[k + 2] = s.seed; m[k + 3] = r.look; c[k] = r.sh; c[k + 1] = r.carry; c[k + 2] = r.wave; c[k + 3] = r.roll; e[k] = r.gun; e[k + 1] = (s.bandL ? 4 : 0) + 0.99 * r.fl; e[k + 2] = (s.bandR ? 4 : 0) + 0.99 * r.fr; e[k + 3] = r.drag;
  }
  // vis dan cast = berapa instance pertama yang digambar di umpan warna dan umpan bayangan
  flush(vis = this.n, cast = this.n) { this.q.seen = vis; this.q.all = cast; if (this.n) for (const x of this.a) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * 4); x.needsUpdate = true; } this.mesh.visible = this.n > 0; this.n = 0; }
}

// Pola segi enam dan warna shield, dipakai prajurit dan pemain
export const SHIELD_GLSL = /* glsl */`
float hexE(vec2 p){ vec2 s=vec2(1.,1.7320508); vec4 c=floor(vec4(p,p-vec2(.5,.8660254))/s.xyxy)+.5; vec4 h=vec4(p-c.xy*s,p-vec2(.5,.8660254)-c.zw*s); vec2 q=abs(dot(h.xy,h.xy)<dot(h.zw,h.zw)?h.xy:h.zw); return max(dot(q,s*.5),q.x); }
vec3 shieldCol(float e){ return mix(vec3(1.,.34,.08),vec3(.16,.72,1.),smoothstep(.12,.45,e)); }`;
// Shield energi di depan tiap prajurit: pelat melengkung yang terbuka dari lengan bawah
class ShieldBatch {
  constructor(scene, cap = 260) {
    const src = new THREE.CylinderGeometry(0.95, 0.95, 1.5, 16, 6, true, Math.PI - 0.62, 1.24), g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index);
    this.a = ['iP', 'iS'].map((n) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); return at; }); this.g = g; this.n = 0; this.cap = cap;
    const m = this.mesh = new THREE.Mesh(g, fxMat({ side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iP,iS; varying vec2 vU; varying vec3 vW,vS,vN2; void main(){ vU=uv*2.-1.; vS=iS.xyz; vec3 p=position; float o=iS.x; p.xy*=vec2(.25+.75*o,.12+.88*o*o); p.z+=.95; float t=iS.w, c=cos(t), s=sin(t); p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); vec3 n=vec3(normal.x,-s*normal.z,c*normal.z); p.z-=mix(.66,.12,smoothstep(.5,1.2,t)); c=cos(iP.w); s=sin(iP.w); p=vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x)+iP.xyz; vN2=vec3(c*n.x+s*n.z,n.y,c*n.z-s*n.x); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: SHIELD_GLSL + `varying vec2 vU; varying vec3 vW,vS,vN2; void main(){ vec2 a=abs(vU); float edge=max(max(a.x,a.y),(a.x+a.y)*.62); if(edge>1.) discard; float rim=smoothstep(.86,.99,edge), hx=smoothstep(.40,.49,hexE(vU*vec2(3.4,4.6))), f=pow(1.-abs(dot(normalize(vN2),normalize(cameraPosition-vW))),2.); float fl=vS.z<.3?.55+.45*step(.4,fract(sin(floor(uTime*22.))*437.5)):1.; float i=(.07+.16*hx+.75*rim+.25*f+.12*vnoise(vec3(vU*3.,uTime*2.)))*fl+vS.y*(.5+1.3*hx); gl_FragColor=vec4(mix(shieldCol(vS.z),vec3(1.,.85,.7),vS.y*.6)*i*vS.x*1.2*fogT(vW),1.); }` }));
    m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
  }
  push(s) { if (this.n >= this.cap) return; const k = this.n++ * 4, p = this.a[0].array, q = this.a[1].array, u = s.tilt, r = s.r; p[k] = s.x; p[k + 1] = r.y + 1.18 - r.crouch * (0.43 - 0.1 * smooth(0.06, 0.3, r.run)) + 0.75 * u; p[k + 2] = s.z; p[k + 3] = r.yaw; q[k] = r.sh; q[k + 1] = s.hit; q[k + 2] = s.se; q[k + 3] = 0.16 + 0.95 * u; }
  flush() { this.g.instanceCount = this.n; for (const x of this.a) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * 4); x.needsUpdate = true; } this.mesh.visible = this.n > 0; this.n = 0; }
}

export class SoldierRenderer {
  constructor(scene) {
    const mat = fogify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }), patch());
    this.hi = new Batch(ally(true), mobile ? 18 : 40, mat, scene);
    const g = ally(false); this.lo = new Batch(g, 780, mat, scene); this.lo.mesh.castShadow = false; this.dim = new Batch(g, 260, mat, scene); // dim: model ringan yang hanya menjatuhkan bayangan
    this.shields = new ShieldBatch(scene); this.L = []; this.near = []; this.dark = []; onCull(() => this.fill());
  }
  // Setiap prajurit: {x,y,z,yaw,phase,run,crouch,aim (bekerja dengan tangan),dead,type(0 prajurit,1 pembawa bom,2 Sergeant di film,3 medis,4 garnisun musuh),seed,look,
  // sh (shield terangkat 0..1), se (sisa daya), hit, carry (-1/1 tangan yang menggotong), wave (mengacungkan tangan),
  // gun (0 di punggung, 0.75 siaga di tangan, 1 membidik, di atas 1 laras mendongak sekian radian), bandL/bandR (diperban), foldL/foldR (tangan terluka dilipat ke dada), drag (menyeret), limp (pincang)}
  draw(lists) { const dt = G.dt || 0; this.L.length = 0; for (const list of lists) for (const s of list) if (!s.hidden) { soften(s, dt); this.L.push(s); } }
  // Dipanggil tepat sebelum menggambar: hanya orang yang terlihat yang dikirim ke GPU. Yang dekat memakai model rinci. Bayangan memakai model rinci sampai 12 meter, selebihnya model ringan, termasuk untuk orang di belakang kamera
  fill() {
    const c = G.camera.position, { near, dark, hi, lo, dim, shields } = this; near.length = dark.length = 0; CULL.all += this.L.length;
    for (const s of this.L) {
      const d = s.far2 = (s.x - c.x) ** 2 + (s.z - c.z) ** 2 + (s.y - c.y) ** 2; if (d > 36000 && c.y < 60) continue; const v = seen(s.x, s.y + 0.9, s.z, 1.9);
      if (d < 900) { if (v) near.push(s); else if (shades(s.x, s.y + 0.9, s.z, 1.9)) dark.push(s); } else if (v) lo.push(s); if (s.r.sh > 0.03 && d < 36000 && seen(s.x, s.y + 1.2, s.z, 2.6)) shields.push(s);
    }
    near.sort(byFar); let own = 0; for (let k = 0; k < near.length; k++) { const s = near[k]; (k < hi.cap ? hi : lo).push(s); if (k < hi.cap && s.far2 < 144) own++; else dim.push(s); } for (const s of dark) dim.push(s); CULL.seen += hi.n + lo.n; CULL.shade += dark.length; hi.flush(hi.n, own); lo.flush(); dim.flush(0); shields.flush();
  }
}
const byFar = (a, b) => a.far2 - b.far2;
export function mkSoldier(o) { return { x: 0, y: 0, z: 0, yaw: 0, phase: Math.random() * 6.28, run: 0, crouch: 0, aim: 0, dead: 0, type: 0, seed: Math.random(), look: 0, sh: 0, se: 1, up: 0, hit: 0, tilt: 0, carry: 0, wave: 0, gun: 0, drag: 0, limp: 0, bandL: 0, bandR: 0, foldL: 0, foldR: 0, hp: 100, hidden: false, st: 'idle', t: 0, vx: 0, vy: 0, vz: 0, tx: 0, tz: 0, alive: true, ...o }; }
