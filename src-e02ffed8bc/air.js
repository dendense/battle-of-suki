// Udara: ambient occlusion ruang layar dan cahaya volumetrik bulan yang terhalang batu, menara, dan orang. Keduanya dihitung sekaligus dari kedalaman adegan pada resolusi kecil, dihaluskan, lalu digabung ke gambar.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G, U, NOISE, FOG } from './env.js';
import { SPAN, DEEP } from './maps.js';
import { mobile } from './screen.js';

export const AIR = { on: true, scale: mobile ? 0.25 : 0.5, vol: { value: 1 }, ao: { value: mobile ? 0 : 1 } };
const VS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform vec2 uNF; float lin(vec2 u){ float z=texture2D(tDepth,u).r; return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }`;
export class AirPass extends Pass {
  constructor(scene, w, h) {
    super(); this.scene = scene; const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType), hf = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: mobile ? 0 : 2, depthTexture: d }); this.a = new THREE.WebGLRenderTarget(16, 16, hf); this.b = new THREE.WebGLRenderTarget(16, 16, hf);
    const D = { tDepth: { value: d }, uNF: { value: new THREE.Vector2(0.06, 1400) } }, V = this.v = { ...D, tShadow: { value: null }, uShadow: { value: new THREE.Matrix4() }, uInv: { value: new THREE.Matrix4() }, uTan: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uMoonC: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uVol: AIR.vol, uAO: AIR.ao };
    this.mA = new THREE.ShaderMaterial({ uniforms: { ...U, ...V }, vertexShader: VS, fragmentShader: '#include <packing>\n' + NOISE + FOG.replaceAll('cameraPosition', 'uCam').replace('float fogT', 'uniform vec3 uCam; float fogT') + DEPTH + /* glsl */`
      varying vec2 vU; uniform sampler2D tShadow; uniform mat4 uShadow,uInv; uniform vec2 uTan,uPx; uniform vec3 uMoonC,uMoonD; uniform float uVol,uAO;
      vec3 pos(vec2 u,float z){ return vec3((u*2.-1.)*uTan*z,-z); }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){
        float z=lin(vU), j=ign(floor(gl_FragCoord.xy)); vec3 p=pos(vU,z), rv=normalize(p), rd=normalize((uInv*vec4(rv,0.)).xyz); float ao=1.;
        if(uAO>0.&&z>.7&&z<70.){
          vec2 e=uPx; float zr=lin(vU+vec2(e.x,0.)),zl=lin(vU-vec2(e.x,0.)),zt=lin(vU+vec2(0.,e.y)),zb=lin(vU-vec2(0.,e.y));
          vec3 dx=abs(zr-z)<abs(z-zl)?pos(vU+vec2(e.x,0.),zr)-p:p-pos(vU-vec2(e.x,0.),zl), dy=abs(zt-z)<abs(z-zb)?pos(vU+vec2(0.,e.y),zt)-p:p-pos(vU-vec2(0.,e.y),zb), n=normalize(cross(dx,dy));
          const float R=.85; float r=min(R/(z*uTan.y*2.),.16), o=0.; for(int k=0;k<9;k++){ float f=(float(k)+j)/9., a=j*6.2831853+float(k)*2.39996; vec2 u=vU+vec2(cos(a)*uTan.y/uTan.x,sin(a))*r*(.06+.94*f*f); vec3 v=pos(u,lin(u))-p; float q=dot(v,v); o+=max(0.,dot(v,n)-.012*z*.25-.015)*max(0.,1.-q/(R*R))/(sqrt(q)+.02); }
          ao=clamp(1.-o*2.6/9.,0.,1.); ao=mix(ao*ao*.5+ao*.5,1.,smoothstep(35.,70.,z)); }
        vec3 L=vec3(0.); if(uVol>0.){
          // Menelusuri sinar pandang di dalam jangkauan peta bayangan. Kabut yang tidak kena bulan tetap gelap, jadi terbentuk berkas cahaya
          const int S=${mobile ? 8 : 13}; float end=min(length(p),62.), dt=end/float(S), T=1., m=dot(rd,uMoonD), ph=.0155*(1.-.36)/pow(1.36-1.2*m,1.5)+.006; vec3 c0=(uShadow*vec4(uCam,1.)).xyz, c1=(uShadow*vec4(rd,0.)).xyz; float s=0.;
          for(int k=0;k<S;k++){ float t=(float(k)+j)*dt; vec3 w=uCam+rd*t, c=c0+c1*t; float v=1.; if(all(greaterThan(c,vec3(0.)))&&all(lessThan(c,vec3(1.)))) v=step(c.z-.0012,unpackRGBAToDepth(texture2D(tShadow,c.xy)));
            float g=uFogA*exp(-max(w.y,0.)*uFogB)*(.35+1.3*vnoise(vec3(w.x*.09+uTime*.35,w.y*.16-uTime*.1,w.z*.09+uTime*.15))); T*=exp(-g*dt); s+=T*g*v*dt; }
          L=uMoonC*s*ph*uVol; }
        if(any(isnan(L))||any(isinf(L))) L=vec3(0.); gl_FragColor=vec4(L,ao); }` });
    // Penghalusan dua arah yang berhenti di tepi benda
    this.mB = new THREE.ShaderMaterial({ uniforms: { ...D, t: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: VS, fragmentShader: DEPTH + 'varying vec2 vU; uniform sampler2D t; uniform vec2 uDir; void main(){ float z=lin(vU),w=1.; vec4 s=texture2D(t,vU); for(int k=-3;k<4;k++){ if(k==0) continue; vec2 u=vU+uDir*float(k); float q=exp(-float(k*k)*.13)*max(0.,1.-abs(lin(u)-z)/(.05*z+.05)); s+=texture2D(t,u)*q; w+=q; } gl_FragColor=s/w; }' });
    // Penggabungan: AO hanya menggelapkan permukaan yang belum tertelan kabut dan tidak menyentuh benda yang berpendar
    this.mC = new THREE.ShaderMaterial({ uniforms: { ...U, ...V, tCol: { value: this.rt.texture }, t: { value: null }, uOn: { value: 1 } }, vertexShader: VS, fragmentShader: NOISE + FOG.replaceAll('cameraPosition', 'uCam').replace('float fogT', 'uniform vec3 uCam; float fogT') + DEPTH + /* glsl */`
      varying vec2 vU; uniform sampler2D tCol,t; uniform mat4 uInv; uniform vec2 uTan,uPx; uniform float uOn;
      void main(){ vec4 c=texture2D(tCol,vU); if(uOn>0.){ float z=lin(vU), w=1e-4; vec4 s=vec4(0.,0.,0.,1e-4); for(int k=0;k<4;k++){ vec2 u=vU+(vec2(k&1,k>>1)-.5)*uPx; float q=1./(.02+abs(lin(u)-z)/z); s+=texture2D(t,u)*q; w+=q; } s/=w;
        vec3 v=vec3((vU*2.-1.)*uTan,-1.)*z; float d=length(v), T=exp(-fogOD(uCam,(uInv*vec4(v/d,0.)).xyz,d)), l=max(c.r,max(c.g,c.b)); c.rgb*=mix(1.,s.a,T*(1.-smoothstep(.25,1.4,l))); c.rgb+=s.rgb; } gl_FragColor=c; }` });
    this.q = new FullScreenQuad(this.mA);
  }
  setSize(w, h) { const k = AIR.scale, x = Math.max(8, w * k | 0), y = Math.max(8, h * k | 0); this.rt.setSize(w, h); this.a.setSize(x, y); this.b.setSize(x, y); this.v.uPx.value.set(1 / x, 1 / y); }
  render(r, write) {
    const c = G.camera, V = this.v, q = this.q, m = G.moon, go = (mat, to) => { q.material = mat; r.setRenderTarget(to); q.render(r); }; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c);
    const on = AIR.on && U.uAlt.value < 0.5 && m.shadow.map; this.mC.uniforms.uOn.value = on ? 1 : 0; const t = Math.tan(c.fov * Math.PI / 360); V.uTan.value.set(t * c.aspect, t); V.uInv.value.copy(c.matrixWorld); V.uNF.value.set(c.near, c.far); V.uCam.value.setFromMatrixPosition(c.matrixWorld);
    if (on) { V.tShadow.value = m.shadow.map.texture; V.uShadow.value.copy(m.shadow.matrix); V.uMoonC.value.set(m.color.r, m.color.g, m.color.b).multiplyScalar(m.intensity); go(this.mA, this.a); const B = this.mB.uniforms, p = V.uPx.value; B.t.value = this.a.texture; B.uDir.value.set(p.x, 0); go(this.mB, this.b); B.t.value = this.b.texture; B.uDir.value.set(0, p.y); go(this.mB, this.a); this.mC.uniforms.t.value = this.a.texture; }
    go(this.mC, this.renderToScreen ? null : write);
  }
}
