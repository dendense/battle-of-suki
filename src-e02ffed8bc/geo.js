// Penyusun mesh prosedural: menggabungkan bentuk sederhana menjadi satu geometri
// dengan warna, pendar (aEmis), dan indeks tulang (aBone) per titik.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pack } from './quant.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _nm = new THREE.Matrix3();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; this.b = []; this.i = []; this.def = {}; }
  set(def) { this.def = { ...this.def, ...def }; return this; }
  add(geo, o = {}) {
    const { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color = 0x555555, emis = 0, bone = 0, matrix } = { ...this.def, ...o };
    if (matrix) _m.copy(matrix); else _m.compose(_p.fromArray(pos), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2])), _s.fromArray(scale));
    _nm.getNormalMatrix(_m); _c.set(color);
    const base = this.p.length / 3, P = geo.attributes.position, N = geo.attributes.normal;
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, k).applyMatrix3(_nm).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(_c.r, _c.g, _c.b); this.e.push(emis); this.b.push(bone);
    }
    if (geo.index) for (let k = 0; k < geo.index.count; k++) this.i.push(base + geo.index.getX(k));
    else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  box(w, h, d, o = {}) {
    const bevel = o.bevel ?? this.def.bevel ?? Math.min(w, h, d) * 0.14;
    return this.add(bevel > 0 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, Math.min(w, h, d) * 0.49)) : new THREE.BoxGeometry(w, h, d), o);
  }
  cyl(r0, r1, h, seg = 10, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1, o.open || false), o); }
  sph(r, a = 12, b = 8, o = {}) { return this.add(new THREE.SphereGeometry(r, a, b, ...(o.arc || [])), o); }
  torus(r, t, a = 6, b = 20, o = {}) { return this.add(new THREE.TorusGeometry(r, t, a, b), o); }
  lathe(pts, seg, o = {}) { return this.add(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), seg), o); }
  // Badan bersudut dari deretan penampang (tiap penampang = daftar titik [x,y,z] yang jumlahnya sama), ujungnya ditutup.
  loft(rings, o = {}) {
    const P = [], n = rings[0].length, mid = (R) => R.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n, a[2] + q[2] / n], [0, 0, 0]), M = rings.map(mid);
    // Arah putaran ditentukan dari sisi pertama, jadi penampang boleh ditulis searah atau berlawanan jarum jam
    let vol = 0; for (let i = 0; i < n; i++) { const a = rings[0][i], b = rings[0][(i + 1) % n], m = M[0], u = [a[0] - m[0], a[1] - m[1], a[2] - m[2]], v = [b[0] - m[0], b[1] - m[1], b[2] - m[2]], d = [M[1][0] - m[0], M[1][1] - m[1], M[1][2] - m[2]]; vol += (u[1] * v[2] - u[2] * v[1]) * d[0] + (u[2] * v[0] - u[0] * v[2]) * d[1] + (u[0] * v[1] - u[1] * v[0]) * d[2]; }
    const tri = (a, b, c) => vol > 0 ? P.push(...a, ...b, ...c) : P.push(...a, ...c, ...b);
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = rings[k], B = rings[k + 1]; tri(A[i], A[j], B[j]); tri(A[i], B[j], B[i]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = rings.length - 1; tri(M[0], rings[0][j], rings[0][i]); tri(M[e], rings[e][i], rings[e][j]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return this.add(g, o);
  }
  // Tabung dari titik a ke titik b.
  limb(a, b, r0, r1, o = {}) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length();
    const m = new THREE.Matrix4().compose(A.clone().addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()), new THREE.Vector3(1, 1, 1));
    return this.add(new THREE.CylinderGeometry(r1, r0, L, o.seg || 8, 1), { ...o, matrix: m });
  }
  // raw = true: geometri 32 bit untuk pembuat yang masih mau menambah atribut sebelum memanggil pack()
  build(raw) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aEmis', new THREE.Float32BufferAttribute(this.e, 1));
    g.setAttribute('aBone', new THREE.Float32BufferAttribute(this.b, 1));
    g.setIndex(this.i);
    return raw ? g : pack(g);
  }
}
