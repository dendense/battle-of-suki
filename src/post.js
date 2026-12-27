// Bloom, tone mapping, air hujan di visor, butiran film, dan efek luka.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G, U, NOISE } from './env.js';
import { VIEW, layout, mobile } from './screen.js';

export const PX = { uPain: { value: 0 }, uWet: { value: 0.6 }, uExp: { value: 1.25 }, uDesat: { value: 0 }, uBlur: { value: 0 }, uT: { value: 0 }, uAsp: { value: 1.6 }, uLow: { value: 0 }, uLid: { value: 0 }, uN3: U.uN3 };
let comp, bloom, scale = 1, acc = 0, frames = 0, slow = 0;
export function buildPost(w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: mobile ? 0 : 2 }); comp = new EffectComposer(G.renderer, rt); comp.addPass(new RenderPass(G.scene, G.camera)); bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.62, 0.72, 0.85); const hp = bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if(any(isnan(texel))||any(isinf(texel))) texel=vec4(0.); texel=clamp(texel,0.,60.);'); comp.addPass(bloom);
  const f = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, ...PX }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: NOISE + /* glsl */`
    uniform sampler2D tDiffuse; uniform float uPain,uWet,uExp,uDesat,uBlur,uT,uAsp,uLow,uLid; varying vec2 vU;
    vec2 drop(vec2 uv,float n,float sp){ vec2 g=uv*vec2(n*uAsp,n); float col=floor(g.x); g.y+=uT*sp*(.4+h12(vec2(col,n))); vec2 id=floor(g), f=fract(g)-.5; float r=h12(id+n); float life=fract(uT*.16*(.6+r)+r*9.); vec2 c=(vec2(h12(id+3.1),h12(id+7.7))-.5)*.55; float R=.17*step(.80,r)*sin(life*3.14159); vec2 d=(f-c)*vec2(1.25,.9); float l=length(d); return l<R ? d/R*pow(l/R,2.) : vec2(0.); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){
      vec2 p=vU-.5; float r2=dot(p,p); vec2 o=(drop(vU,13.,.10)*.020+drop(vU+.37,24.,.05)*.010)*uWet; vec2 u=vU-o; float ca=(.0014+.010*uPain+.012*uBlur)*(.25+r2*3.); vec3 c;
      c.r=texture2D(tDiffuse,u+p*ca).r; c.g=texture2D(tDiffuse,u).g; c.b=texture2D(tDiffuse,u-p*ca).b;
      if(uBlur>.01){ vec3 s=c; for(int i=1;i<9;i++){ float k=float(i)/9.; s+=texture2D(tDiffuse,u-p*k*.16*uBlur+vec2(sin(uT*3.),cos(uT*2.3))*.012*uBlur*k).rgb; } c=mix(c,s/9.,min(1.,uBlur*1.5)); }
      if(any(isnan(c))||any(isinf(c))) c=vec3(0.); c*=uExp; float mx=max(c.r,max(c.g,c.b))+1e-4; vec3 hp=c/mx*aces(vec3(mx)).r; hp=mix(hp,vec3(1.),smoothstep(3.,22.,mx)*.75); c=mix(aces(c),hp,.62); float L=dot(c,vec3(.25,.6,.15)); c=mix(c,vec3(L),uDesat); c=mix(c,c*vec3(.93,1.02,1.07),smoothstep(.5,.0,L)*.6);
      c*=1.-smoothstep(.16,.62,r2)*.72; float pv=smoothstep(.07,.42,r2+(vnoise(vec3(vU*7.,uT*.6))-.5)*.12); c=mix(c,vec3(.34,.012,.01)*(.4+L),pv*max(uPain,uLow*.75)); 
      if(uLid>.002){ float e=abs(p.y)*2.+p.x*p.x*.9; c*=1.-smoothstep(0.,.34,e-(1.-uLid)*1.32+.10*uLid); }
      c=pow(max(c,0.),vec3(1./2.2)); c+=(h12(gl_FragCoord.xy+fract(uT)*917.)-.5)*.045*(1.-L*.5); gl_FragColor=vec4(c,1.); }` })); comp.addPass(f);
}
export function resize() { layout(); const w = VIEW.w, h = VIEW.h, r = Math.min(devicePixelRatio, mobile ? 1.4 : 1.5) * scale; G.renderer.setPixelRatio(r); G.renderer.setSize(w, h); comp.setPixelRatio(r); comp.setSize(w, h); G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); PX.uAsp.value = w / h; }
// Turunkan resolusi kalau laju gambar turun, naikkan lagi kalau longgar. Di ponsel sasarannya 30 gambar per detik, supaya gambarnya tetap tajam.
const SLOW = mobile ? 31 : 21, VERY = mobile ? 45 : 32, FAST = mobile ? 21 : 17.4;
export function governor(rdt) { if (rdt > 0.25) return; acc += rdt; frames++; if (acc < 1.4) return; const ms = acc / frames * 1000; acc = 0; frames = 0; G.ms = ms; if (ms > SLOW && scale > 0.5) { scale = Math.max(0.5, scale - (ms > VERY ? 0.2 : 0.1)); slow = 6; resize(); } else if (ms < FAST && scale < 1 && --slow < 0) { scale = Math.min(1, scale + 0.08); slow = 8; resize(); } G.resScale = scale; }
export function render(dt) { PX.uT.value += dt; comp.render(dt); }
