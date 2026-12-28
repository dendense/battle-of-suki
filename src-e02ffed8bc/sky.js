// Langit HDRI prosedural: panorama 360 derajat dalam format HDR (half float), dipanggang sekali saat mulai. Dipakai untuk kubah langit dan pantulan lingkungan.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U, NOISE, FOG } from './env.js';
import { mobile } from './screen.js';

export const HDRI = { value: null }; // rgb = cahaya, a = tebal awan
const EQ = 'vec2 eq(vec3 d){ return vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5); }';
const bakeMat = () => new THREE.ShaderMaterial({ uniforms: { uN3: U.uN3, uMoonD: U.uMoonD, uMode: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: NOISE + /* glsl */`
  varying vec2 vU; uniform vec3 uMoonD; uniform float uMode;
  float cloud(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=o) break; s+=a*hnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
  vec3 dome(vec3 d){ return vec3(d.xz/(max(d.y,0.)+.22),0.); }
  float dens(vec3 q){ vec3 w=vec3(cloud(q*.8+3.,3),cloud(q*.8+11.,3),0.)-.45; return smoothstep(.30,.72,cloud(q*1.15+w*1.5+vec3(0.,0.,5.),7)); }
  void main(){
    float a=(vU.x-.5)*6.2831853,b=(vU.y-.5)*3.1415927; vec3 d=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b)); float m=max(0.,dot(d,uMoonD)); vec3 c; float D=0.;
    if(uMode<2.5){ // badai: awan bertumpuk dengan bulan di belakangnya. Bagian yang tipis di dekat bulan jauh lebih terang daripada layar biasa bisa simpan
      vec3 q=dome(d), t=normalize(dome(uMoonD)-q+1e-4); D=dens(q); float th=.6*D+.4*dens(q+t*.16), veil=exp(-th*3.4);
      c=vec3(.0055,.0085,.0125)*(.5+1.5*pow(1.-D,1.5))+vec3(.010,.016,.023)*D*D; c+=vec3(.42,.52,.66)*pow(m,7.)*(.05+.95*veil*veil)*.30;
      if(uMode>.5) c+=vec3(1.,1.12,1.3)*pow(m,70.)*veil*.9+vec3(1.,1.06,1.15)*smoothstep(.9985,.9997,m)*veil*22.; // di kubah langit bagian ini dihitung langsung supaya bulannya tidak ikut bergeser bersama awan
      c=mix(c,vec3(.012,.018,.025),smoothstep(.10,-.05,d.y)); }
    else { // di atas awan: langit bersih dengan bulan terang, awan terang di bawah
      c=mix(vec3(.030,.050,.085),vec3(.004,.007,.018),smoothstep(-.1,.7,d.y)); c+=vec3(.10,.14,.21)*pow(m,22.)+vec3(1.,1.05,1.12)*smoothstep(.9991,.9994,m)*26.+vec3(.55,.18,.05)*exp(-abs(d.y+.03)*26.)*.4; c=mix(c,vec3(.07,.09,.13)*(.4+1.2*cloud(vec3(d.xz/(abs(d.y)+.15)*1.4,3.),5)),smoothstep(.0,-.12,d.y)); }
    // Untuk pantulan lingkungan: ditambah cahaya isi yang rata, dan merah dari menara begitu mereka muncul
    if(uMode>.5){ c=min(c,vec3(9.))+mix(vec3(.014,.018,.024),vec3(.055,.078,.105),smoothstep(-.1,.9,d.y))+vec3(.24,.33,.44)*pow(max(0.,dot(d,normalize(vec3(-.35,.5,-.8)))),7.); if(uMode>1.5&&uMode<2.5) c+=vec3(.42,.03,.012)*smoothstep(.45,.0,abs(d.y-.1))*pow(max(0.,-d.z),2.); }
    gl_FragColor=vec4(c,D); }` });
// Mengembalikan tiga lingkungan untuk PMREM: dingin, merah (menara menyala), dan di atas awan
export function buildSky3(r) {
  const w = mobile ? 1024 : 2048, mk = (n) => { const t = new THREE.WebGLRenderTarget(n, n / 2, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter }); t.texture.mapping = THREE.EquirectangularReflectionMapping; return t; }, m = bakeMat(), q = new FullScreenQuad(m), bake = (t, mode) => { m.uniforms.uMode.value = mode; r.setRenderTarget(t); q.render(r); r.setRenderTarget(null); return t.texture; };
  HDRI.value = bake(mk(w), 0); const pm = new THREE.PMREMGenerator(r), e = mk(512), envs = [1, 2, 3].map((k) => pm.fromEquirectangular(bake(e, k)).texture); e.dispose(); pm.dispose(); q.dispose(); m.dispose(); return envs;
}
// Kubah langit: panorama dibaca dua kali dengan geseran angin yang bergantian, jadi awannya terus bergerak tanpa menghitung noise berlapis di setiap piksel
export const SKYGLSL = EQ + /* glsl */`
uniform sampler2D uSky; uniform vec3 uMoonD;
vec4 skyAt(vec3 d,float ph){ float k=d.y+.22; vec3 e=normalize(vec3(d.x+.30*(ph-.5)*k*step(0.,d.y),d.y,d.z+.12*(ph-.5)*k*step(0.,d.y))); return texture2D(uSky,eq(e)); }
vec4 hdri(vec3 d){ float t=uTime*.022,a=fract(t),b=fract(t+.5); return mix(skyAt(d,a),skyAt(d,b),abs(a*2.-1.)); }
vec3 moonAt(vec3 d,float D){ float m=max(0.,dot(d,uMoonD)),v=exp(-D*3.6-.5); return vec3(1.,1.1,1.25)*(pow(m,60.)*.22+pow(m,420.)*.8+pow(m,2600.)*2.2)*v; }
`;
