// Bloom, tone mapping, gradasi warna, air hujan di visor, butiran film, dan efek luka.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G, U, NOISE, damp } from './env.js';
import { AirPass, AIR } from './air.js';
import { MIR, sizeMirror, updateMirror } from './mirror.js';
import { cullFrame } from './cull.js';
import { W } from './world.js';
import { VIEW, layout, mobile } from './screen.js';

export const PX = { uPain: { value: 0 }, uWet: { value: 0.6 }, uExp: { value: 1.25 }, uDesat: { value: 0 }, uBlur: { value: 0 }, uT: { value: 0 }, uAsp: { value: 1.6 }, uLow: { value: 0 }, uLid: { value: 0 }, uN3: U.uN3, uLift: { value: new THREE.Vector3() }, uGam: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 } };
// Gradasi warna per suasana: [bayangan, tengah, terang, kejenuhan]. Bayangan ditambahkan, tengah sebagai pangkat, terang sebagai pengali
const GRADE = {
  pantai: [[-0.004, 0.001, 0.005], [0.97, 1.0, 1.05], [0.98, 1.01, 1.05], 1.06], // dingin, sedikit hijau kebiruan
  menara: [[-0.004, 0.002, 0.006], [1.0, 0.98, 1.03], [1.07, 0.99, 0.95], 1.1], // bayangan tetap dingin, terang condong ke merah jingga
  benteng: [[-0.003, 0.0, 0.003], [1.04, 1.0, 0.96], [1.08, 1.01, 0.91], 1.05],
  kabin: [[0.002, -0.001, 0.0], [1.03, 0.98, 0.97], [1.05, 0.98, 0.95], 1.04],
  angkasa: [[-0.002, 0.0, 0.005], [0.98, 1.0, 1.06], [1.0, 1.0, 1.04], 1.08],
};
const mood = () => U.uAlt.value > 0.5 ? 'angkasa' : W.rainMin.value > 5 ? 'kabin' : W.yard && W.yard.open ? 'benteng' : G.siege ? 'menara' : 'pantai';
function grade(dt) { const [a, b, c, s] = GRADE[G.mood = mood()], k = (v, t) => v.set(damp(v.x, t[0], 1.6, dt), damp(v.y, t[1], 1.6, dt), damp(v.z, t[2], 1.6, dt)); k(PX.uLift.value, a); k(PX.uGam.value, b); k(PX.uGain.value, c); PX.uSat.value = damp(PX.uSat.value, s, 1.6, dt); }
let comp, bloom, air, tier = 0, stuck = 0, easy = 0, scale = 1, acc = 0, frames = 0, slow = 0;
export function buildPost(w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); comp = new EffectComposer(G.renderer, rt); comp.addPass(air = new AirPass(G.scene, w, h)); bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.62, 0.72, 0.85); const hp = bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if(any(isnan(texel))||any(isinf(texel))) texel=vec4(0.); texel=clamp(texel,0.,60.);'); comp.addPass(bloom);
  const f = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, ...PX }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: NOISE + /* glsl */`
    uniform sampler2D tDiffuse; uniform float uPain,uWet,uExp,uDesat,uBlur,uT,uAsp,uLow,uLid,uSat; uniform vec3 uLift,uGam,uGain; varying vec2 vU;
    vec2 drop(vec2 uv,float n,float sp){ vec2 g=uv*vec2(n*uAsp,n); float col=floor(g.x); g.y+=uT*sp*(.4+h12(vec2(col,n))); vec2 id=floor(g), f=fract(g)-.5; float r=h12(id+n); float life=fract(uT*.16*(.6+r)+r*9.); vec2 c=(vec2(h12(id+3.1),h12(id+7.7))-.5)*.55; float R=.17*step(.80,r)*sin(life*3.14159); vec2 d=(f-c)*vec2(1.25,.9); float l=length(d); return l<R ? d/R*pow(l/R,2.) : vec2(0.); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){
      vec2 p=vU-.5; float r2=dot(p,p); vec2 o=(drop(vU,13.,.10)*.020+drop(vU+.37,24.,.05)*.010)*uWet; vec2 u=vU-o; float ca=(.0014+.010*uPain+.012*uBlur)*(.25+r2*3.); vec3 c;
      c.r=texture2D(tDiffuse,u+p*ca).r; c.g=texture2D(tDiffuse,u).g; c.b=texture2D(tDiffuse,u-p*ca).b;
      if(uBlur>.01){ vec3 s=c; for(int i=1;i<9;i++){ float k=float(i)/9.; s+=texture2D(tDiffuse,u-p*k*.16*uBlur+vec2(sin(uT*3.),cos(uT*2.3))*.012*uBlur*k).rgb; } c=mix(c,s/9.,min(1.,uBlur*1.5)); }
      if(any(isnan(c))||any(isinf(c))) c=vec3(0.); c*=uExp; float mx=max(c.r,max(c.g,c.b))+1e-4; vec3 hp=c/mx*aces(vec3(mx)).r; hp=mix(hp,vec3(1.),smoothstep(3.,22.,mx)*.75); c=mix(aces(c),hp,.62); float L=dot(c,vec3(.25,.6,.15)); c=pow(max(c*uGain+uLift*(1.-c),0.),1./uGam); c=max(vec3(0.),mix(vec3(dot(c,vec3(.25,.6,.15))),c,uSat)); c=mix(c,vec3(L),uDesat); c=mix(c,c*vec3(.93,1.02,1.07),smoothstep(.5,.0,L)*.6);
      c*=1.-smoothstep(.16,.62,r2)*.72; float pv=smoothstep(.07,.42,r2+(vnoise(vec3(vU*7.,uT*.6))-.5)*.12); c=mix(c,vec3(.34,.012,.01)*(.4+L),pv*max(uPain,uLow*.75)); 
      if(uLid>.002){ float e=abs(p.y)*2.+p.x*p.x*.9; c*=1.-smoothstep(0.,.34,e-(1.-uLid)*1.32+.10*uLid); }
      c=pow(max(c,0.),vec3(1./2.2)); c+=(h12(gl_FragCoord.xy+fract(uT)*917.)-.5)*.045*(1.-L*.5); gl_FragColor=vec4(c,1.); }` })); comp.addPass(f); effects();
}
export function resize() { layout(); const w = VIEW.w, h = VIEW.h, r = Math.min(devicePixelRatio, G.lite ? 1.15 : mobile ? 1.4 : 1.5) * scale; G.renderer.setPixelRatio(r); G.renderer.setSize(w, h); comp.setPixelRatio(r); comp.setSize(w, h); sizeMirror(w * r, h * r); G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); PX.uAsp.value = w / h; }
// Turunkan resolusi kalau laju gambar turun, naikkan lagi kalau longgar. Di ponsel sasarannya 30 gambar per detik, supaya gambarnya tetap tajam.
const SLOW = mobile ? 31 : 21, VERY = mobile ? 45 : 32, FAST = mobile ? 21 : 17.4, HEAVY = mobile ? 38 : 34;
export function governor(rdt) { if (rdt > 0.25 || G.hold) return; acc += rdt; frames++; if (acc < 1.4) return; const ms = acc / frames * 1000; acc = 0; frames = 0; G.ms = ms; const low = G.lite ? 0.65 : 0.5; if (ms > SLOW && scale > low) { scale = Math.max(low, scale - (ms > VERY ? 0.2 : 0.1)); slow = 6; resize(); } else if (ms < FAST && scale < 1 && --slow < 0) { scale = Math.min(1, scale + 0.08); slow = 8; resize(); } G.resScale = scale;
  // Kalau resolusi sudah paling rendah dan masih di bawah 30 gambar per detik, efek mahal dimatikan satu per satu: AO layar, pantulan, lalu cahaya volumetrik. Begitu longgar, dihidupkan lagi
  const t = tier; if (scale <= 0.5 && ms > HEAVY) { easy = 0; if (++stuck > 2 && tier < 3 && !G.lite) { stuck = 0; tier++; } } else { stuck = 0; if (tier && ms < HEAVY * 0.7) { if (++easy > 8) { easy = 0; tier--; } } else easy = 0; }
  if (t !== tier) effects(); G.tier = tier; }
function effects() { const L = G.lite; U.uLite.value = L ? 1 : 0; W.groundLook(L); AIR.ao.value = L || tier > 0 || mobile ? 0 : 1; MIR.on = !L && tier < 2; AIR.on = !L && tier < 3; }
// Pilihan grafis di menu, disimpan di browser. Ringan mematikan pantulan, AO layar, dan cahaya volumetrik, serta menyederhanakan tanah, tepi bayangan, dan resolusi. Batas bawah resolusinya (low) sama rapat di kedua pilihan
const KEY = 'suki.gfx'; try { G.lite = localStorage.getItem(KEY) === 'light'; } catch { G.lite = false; }
export function setLite(v) { G.lite = v; tier = stuck = easy = slow = acc = frames = 0; scale = Math.max(scale, v ? 0.65 : 0.5); effects(); resize(); try { localStorage.setItem(KEY, v ? 'light' : 'full'); } catch { /* pilihan tetap dipakai untuk sesi ini */ } }
export function render(dt) { PX.uT.value += dt; grade(dt); cullFrame(); updateMirror(); comp.render(dt); }
