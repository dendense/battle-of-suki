// Peta material prosedural: noise yang bisa disambung dipanggang sekali di GPU menjadi normal map, roughness map, dan ambient occlusion.
// Satu tekstur per bahan: rg = normal, b = roughness, a = AO. Jadi sekali baca sudah dapat ketiganya.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mobile } from './screen.js';

export const MAPS = { sand: { value: null }, rock: { value: null }, metal: { value: null }, cloth: { value: null } };
// N noise nilai, F fbm, R punggungan, V voronoi (jarak terdekat, jarak kedua, nomor sel). P = banyaknya petak, jadi tepi kiri selalu menyambung ke tepi kanan
const LIB = /* glsl */`
float H(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float N(vec2 p,vec2 P){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(H(mod(i,P)),H(mod(i+vec2(1,0),P)),f.x),mix(H(mod(i+vec2(0,1),P)),H(mod(i+vec2(1,1),P)),f.x),f.y); }
float F(vec2 u,float P,int o){ float s=0.,a=.5,n=0.; for(int k=0;k<8;k++){ if(k>=o) break; s+=a*N(u*P,vec2(P)); n+=a; P*=2.; a*=.5; } return s/n; }
float R(vec2 u,float P,int o){ float s=0.,a=.5,n=0.; for(int k=0;k<8;k++){ if(k>=o) break; float v=1.-abs(2.*N(u*P,vec2(P))-1.); s+=a*v*v; n+=a; P*=2.; a*=.5; } return s/n; }
vec3 V(vec2 u,float P){ vec2 p=u*P,i=floor(p),f=p-i; vec3 r=vec3(9.,9.,0.); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),c=mod(i+g,P); float d=length(g+.15+.7*vec2(H(c+3.1),H(c+7.7))-f); if(d<r.x){ r.y=r.x; r.x=d; r.z=H(c+1.3); } else if(d<r.y) r.y=d; } return r; }
#define TAU 6.2831853
`;
// h(u) = tinggi permukaan 0..1, r(u, tinggi) = kekasaran. slope = curam relief, occ = kuatnya AO
const KINDS = {
  sand: { slope: 0.042, occ: 5, h: `float w=F(u,3.,4), s=.5+.5*sin(TAU*(13.*u.y+2.*u.x+2.6*w)), k=smoothstep(.35,.65,F(u+.31,4.,3)); vec3 p=V(u,30.), d=V(u+.2,6.);
    float peb=p.z>.72?sqrt(max(0.,1.-pow(p.x/(.16+.2*fract(p.z*31.)),2.)))*.32:0.; return .30*pow(s,1.4)*k+.26*F(u,8.,6)+.10*N(u*340.,vec2(340.))+peb-.22*smoothstep(.34,.0,d.x)*step(.5,d.z);`, r: '.62+.34*h+.12*(F(u,16.,3)-.5)' },
  rock: { slope: 0.105, occ: 4, h: `vec2 q=u+.22*vec2(F(u,4.,5)-.5,F(u+.37,4.,5)-.5); vec3 a=V(q,4.), b=V(q+.13,11.); float cr=mix(1.,smoothstep(0.,.05,a.y-a.x),smoothstep(.42,.58,F(u+.6,5.,3)))*mix(1.,smoothstep(0.,.07,b.y-b.x),smoothstep(.55,.7,F(u+.1,7.,3)));
    float st=N(vec2(q.x*4.,q.y*26.+3.*F(u,4.,3)),vec2(4.,26.)); return .16*a.z+.07*b.z+.44*R(q,5.,7)+.12*st+.20*F(u,40.,4)-.24*(1.-cr);`, r: '.34+.52*F(u+.2,6.,5)+.22*h' },
  metal: { slope: 0.013, occ: 5, h: `vec2 w=u+.03*vec2(F(u,3.,3),F(u+.4,3.,3)); float sc=(pow(N(vec2(w.x*9.+w.y*4.,w.y*420.),vec2(9.,420.)),14.)+.7*pow(N(vec2(w.x*380.,w.y*7.),vec2(380.,7.)),16.))*smoothstep(.5,.75,F(u+.7,9.,3)); float ru=smoothstep(.54,.74,F(u,6.,6)); vec3 d=V(u,7.);
    return .62+.12*F(u,5.,3)-.16*sc-.14*smoothstep(.3,0.,d.x)*step(.72,d.z)+ru*(.17*F(u,64.,3)-.05);`, r: '.34+.30*F(u,7.,5)+.42*smoothstep(.54,.74,F(u,6.,6))+.18*(F(u+.5,3.,3)-.5)+.14*(N(vec2(u.x*70.,u.y*3.),vec2(70.,3.))-.5)' },
  cloth: { slope: 0.03, occ: 4, h: `vec2 t=u*56.; float a=sin(t.x*TAU),b=sin(t.y*TAU),k=step(0.,sin(t.x*TAU*.5)*sin(t.y*TAU*.5)); float we=mix(abs(a)*(.6+.4*abs(b)),abs(b)*(.6+.4*abs(a)),k); return .26*we+.62*R(u+.04*F(u,3.,3),3.,4)+.12*F(u,24.,3);`, r: '.80+.18*h' },
};
const VS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function buildMaps(r) {
  const n = mobile ? 512 : 1024, hr = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter }), old = r.getRenderTarget();
  for (const name in KINDS) {
    const K = KINDS[name], fn = `float hgt(vec2 u){ ${K.h} }`, out = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: mobile ? 2 : 8 });
    const A = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: LIB + fn + 'varying vec2 vU; void main(){ gl_FragColor=vec4(hgt(vU),0.,0.,1.); }' });
    const B = new THREE.ShaderMaterial({ uniforms: { t: { value: hr.texture } }, vertexShader: VS, fragmentShader: LIB + /* glsl */`
      varying vec2 vU; uniform sampler2D t; float h(vec2 o){ return texture2D(t,vU+o/${n}.).r; }
      void main(){ vec2 u=vU; float h0=h(vec2(0)); vec2 g=vec2(h(vec2(1,0))-h(vec2(-1,0))+.5*(h(vec2(1,1))-h(vec2(-1,1))+h(vec2(1,-1))-h(vec2(-1,-1))),h(vec2(0,1))-h(vec2(0,-1))+.5*(h(vec2(1,1))-h(vec2(1,-1))+h(vec2(-1,1))-h(vec2(-1,-1))))*.25*${n}.*${K.slope.toFixed(4)};
        vec3 nn=normalize(vec3(-g,1.)); float o=0.; for(int k=0;k<24;k++){ float a=float(k)*2.39996, q=(1.5+float(k)*1.1)*${(n / 1024).toFixed(2)}; o+=max(0.,h(vec2(cos(a),sin(a))*q)-h0); } float ao=clamp(1.-o/24.*${K.occ.toFixed(1)},0.,1.); float rg=${K.r.replace(/\bh\b/g, 'h0')};
        gl_FragColor=vec4(nn.xy*.5+.5,clamp(rg,0.,1.),ao); }` });
    const q = new FullScreenQuad(A); r.setRenderTarget(hr); q.render(r); q.material = B; r.setRenderTarget(out); q.render(r); q.dispose(); A.dispose(); B.dispose(); MAPS[name].value = out.texture;
  }
  hr.dispose(); r.setRenderTarget(old);
}

// Potongan GLSL untuk membaca peta itu di material mana pun
export const MAPGLSL = /* glsl */`
uniform sampler2D uSand,uRock,uMetal,uCloth;
vec2 nxy(vec4 t){ return t.xy*2.-1.; }
// Memutar normal dari ruang tekstur ke permukaan memakai turunan layar, jadi tidak butuh uv atau tangen di geometri
vec3 mapN(vec3 N,vec3 P,vec2 uv,vec2 t){ vec3 q0=dFdx(P),q1=dFdy(P); vec2 a=dFdx(uv),b=dFdy(uv); vec3 c1=cross(q1,N),c0=cross(N,q0),T=c1*a.x+c0*b.x,B=c1*a.y+c0*b.y; float d=max(dot(T,T),dot(B,B)); float s=d>0.?inversesqrt(d):0.; return normalize(T*(t.x*s)+B*(t.y*s)+N*sqrt(max(.05,1.-dot(t,t)))); }
// Tiga proyeksi untuk batu. W = normal dunia; hasilnya normal dunia baru, sedangkan roughness dan AO keluar lewat ra
vec3 triN(sampler2D m,vec3 p,vec3 W,float k,out vec2 ra){ vec3 w=pow(abs(W),vec3(5.)); w/=w.x+w.y+w.z; vec3 n=vec3(0.); ra=vec2(0.);
  if(w.x>.02){ vec4 t=texture2D(m,p.zy); vec2 q=nxy(t)*k; n+=w.x*vec3(W.x,W.y+q.y,W.z+q.x); ra+=w.x*t.ba; }
  if(w.y>.02){ vec4 t=texture2D(m,p.xz); vec2 q=nxy(t)*k; n+=w.y*vec3(W.x+q.x,W.y,W.z+q.y); ra+=w.y*t.ba; }
  if(w.z>.02){ vec4 t=texture2D(m,p.xy); vec2 q=nxy(t)*k; n+=w.z*vec3(W.x+q.x,W.y+q.y,W.z); ra+=w.z*t.ba; } ra/=max(1e-3,(w.x>.02?w.x:0.)+(w.y>.02?w.y:0.)+(w.z>.02?w.z:0.)); return normalize(n); }
`;

/* ---------- Bayangan lembut ---------- */
// Jarak ke penghalang diukur dulu, lalu lebar tepi bayangan mengikuti jaraknya: tajam di kaki benda, makin kabur makin jauh. Ponsel dan grafis Ringan memakai lima titik dengan lebar tetap.
// SPAN = lebar kamera bayangan (m), DEEP = dalamnya (m). Harus sama dengan kamera bulan di main.js
export const SPAN = 84, DEEP = 250, RAD = 0.045;
// uLite dideklarasikan di potongan common supaya terbaca di semua material; yang tidak mengisinya mendapat 0
THREE.ShaderChunk.common += '\nuniform float uLite;\n';
const FIVE = 'vec2 e=vec2(cos(a),sin(a))*1.5/sz.x; for(int k=0;k<5;k++){ vec2 o=k==4?vec2(0.):e; s+=texture2DCompare(m,c.xy+o,c.z+dot(o,g)); e=vec2(-e.y,e.x); } return s*.2;';
const SOFT = /* glsl */`
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  float softShadow(sampler2D m,vec2 sz,vec3 c,vec2 g){
    float a=ign(gl_FragCoord.xy)*6.2831853,s=0.; ${mobile ? FIVE : `if(uLite>.5){ ${FIVE} }
    float z=0.,n=0.; const float W=${(1.5 / 84).toFixed(5)};
    for(int k=0;k<6;k++){ float f=float(k),r=sqrt((f+.5)/6.)*W,b=a+f*2.39996; vec2 o=vec2(cos(b),sin(b))*r; float d=unpackRGBAToDepth(texture2D(m,c.xy+o)); if(d<c.z+dot(o,g)-.0006){ z+=d; n++; } }
    float zc=unpackRGBAToDepth(texture2D(m,c.xy)); if(zc<c.z){ z+=zc; n++; } if(n<.5) return 1.; float w=clamp((c.z-z/n)*${(DEEP * RAD / SPAN).toFixed(5)},1.1/sz.x,W);
    for(int k=0;k<11;k++){ float f=float(k),r=sqrt((f+.5)/11.)*w,b=a+f*2.39996; vec2 o=vec2(cos(b),sin(b))*r; s+=texture2DCompare(m,c.xy+o,c.z+dot(o,g)); } return s/11.;`}
  }
`;
{ const C = THREE.ShaderChunk, F = 'float getShadow( sampler2D shadowMap'; let s = C.shadowmap_pars_fragment; s = s.replace(F, SOFT + F);
  // Kemiringan bidang penerima dihitung dari turunan layar supaya titik contoh yang jauh tidak membayangi permukaannya sendiri
  s = s.replace('shadowCoord.z += shadowBias;', 'shadowCoord.z += shadowBias; vec3 sx=dFdx(shadowCoord.xyz),sy=dFdy(shadowCoord.xyz); float sd=sx.x*sy.y-sx.y*sy.x; vec2 sg=abs(sd)<1e-14?vec2(0.):clamp(vec2(sy.y*sx.z-sx.y*sy.z,sx.x*sy.z-sy.x*sx.z)/sd,-2.,2.);');
  s = s.replace('#if defined( SHADOWMAP_TYPE_PCF )', '#if 1\n\t\t\tshadow = softShadow( shadowMap, shadowMapSize, shadowCoord.xyz, sg );\n\t\t#elif defined( SHADOWMAP_TYPE_PCF )'); C.shadowmap_pars_fragment = s; }

// Lampu yang padam atau di luar jangkauan dilewati; hasil gambarnya sama persis
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight', 'if( directLight.visible ) RE_Direct( directLight');

/* ---------- Subsurface scattering ---------- */
// gSSS = banyaknya cahaya yang masuk ke bahan, gSSC = warnanya setelah melewati bahan. Dua bagian: cahaya yang melingkari tepi gelap, dan cahaya dari belakang yang menembus bagian tipis
export const SSS = /* glsl */`
void RE_Direct_SSS(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
  RE_Direct_Physical(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); if(gSSS<=0.) return;
  float nl=dot(geometryNormal,directLight.direction),w=max(0.,(nl+.5)/2.25)-max(0.,nl)*.45,b=pow(saturate(dot(geometryViewDir,-normalize(directLight.direction+geometryNormal*.4))),3.);
  reflectedLight.directDiffuse+=directLight.color*gSSC*gSSS*(max(0.,w)+b*1.6)*RECIPROCAL_PI;
}
#undef RE_Direct
#define RE_Direct RE_Direct_SSS
`;
