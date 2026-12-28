// Jalur tetap untuk mode Director. Mode biasa tidak memakai berkas ini.
//
// Setiap menara punya satu garis yang dihitung sekali saat film pertama kali dibuka: halus, menjauhi semua rintangan, dan
// berhenti tepat di balik setiap batu. Koper berjalan di garis itu, dan semua orang lain punya posisi tetap terhadapnya:
//   s = jarak yang sudah ditempuh di sepanjang garis (meter), l = jarak ke samping (kanan positif).
// Karena posisi mereka selalu diturunkan dari garis, tidak ada yang mencari jalan sendiri, memutari batu, atau tersangkut.
import { G, clamp, lerp, smooth, damp, angDamp, yawTo } from './env.js';
import { W, RUN, ROUTES, TURRET_POS, colliders, groundY } from './world.js';

const STEP = 0.25, BODY = 0.42, WIDE = 4.2; // jarak antartitik, setengah lebar badan, dan lebar koridor yang dipakai
// Batu selalu di sebelah kiri pada jalur menara 2 dan 3, jadi sisi kanan bebas untuk Hendra dan Bunda Rahma. 0: ikuti arah batu berikutnya
const SIDE = [0, 1, 1];

// Jarak ke tepi rintangan (negatif kalau di dalamnya) dan arah menjauhinya
const D = { d: 0, x: 0, z: 0 };
function gapTo(c, x, z) {
  const dx = x - c.x, dz = z - c.z; if (!c.hx) { const L = Math.hypot(dx, dz) || 1e-3; D.d = L - c.r; D.x = dx / L; D.z = dz / L; return D; }
  const a = c.co * dx - c.si * dz, b = c.si * dx + c.co * dz, ea = Math.abs(a) - c.hx, eb = Math.abs(b) - c.hz; let na = 0, nb = 0;
  if (ea <= 0 && eb <= 0) { if (ea > eb) na = Math.sign(a || 1); else nb = Math.sign(b || 1); D.d = Math.max(ea, eb); } else { const pa = Math.max(ea, 0), pb = Math.max(eb, 0), L = Math.hypot(pa, pb); D.d = L; na = pa / L * Math.sign(a || 1); nb = pb / L * Math.sign(b || 1); }
  D.x = c.co * na + c.si * nb; D.z = -c.si * na + c.co * nb; return D;
}
// Titik berhenti: di belakang batu dilihat dari menara, dengan ruang yang selalu sama ke muka batunya
function behind(rx, rz, t, room = 2.15) { const L = Math.hypot(rx - t.x, rz - t.z), ux = (rx - t.x) / L, uz = (rz - t.z) / L, c = colliders.find((o) => o.tag === 'rock' && Math.hypot(o.x - rx, o.z - rz) < 0.1); let d = 2; while (d < 9 && gapTo(c, rx + ux * d, rz + uz * d).d < room) d += 0.1; return { x: rx + ux * d, z: rz + uz * d, ux, uz }; }

// Batu pertama tempat Sergeant, Captain, dan Ryan berlindung
export function firstRock() { let b = null, bs = 1e9; for (const r of W.rocks) { if (r.z > 150 || r.z < 112 || r.r < 2.2) continue; const s = Math.abs(r.x + 15) + Math.abs(r.z - 134) * 0.5; if (s < bs) { bs = s; b = r; } } return b; }

class Rail {
  constructor(i) {
    this.i = i; const t = TURRET_POS[i], R = ROUTES[i], pins = [], way = [], add = (x, z, pin) => { if (pin) pins.push({ k: way.length, ...pin }); way.push([x, z]); };
    const past = (r, to, side) => { const L = Math.hypot(r[0] - t.x, r[1] - t.z), fx = (t.x - r[0]) / L, fz = (t.z - r[1]) / L, dx = to[0] - r[0], dz = to[1] - r[1], s = side || Math.sign(-fz * dx + fx * dz) || 1; add(r[0] - fz * s * 6.2, r[1] + fx * s * 6.2); };
    // Titik kasar: dari tempat berangkat, lewat setiap batu, sampai ke kaki menara
    if (i === 0) { const q = this.first = firstRock(), p = behind(q.x, q.z, t, 1.7); add(-11.5, 183, { ux: 1, uz: 0, free: 0 }); add(-11.7, 170); add(p.x, p.z, { ...p, free: 0.6 }); past([q.x, q.z], RUN[2], 0); for (const w of RUN.slice(2, -1)) add(...w); }
    else { const a = ROUTES[i - 1], p = behind(...a[a.length - 1], TURRET_POS[i - 1]); add(p.x, p.z, { ux: 1, uz: 0, free: 0 }); }
    R.forEach((r, n) => { const p = behind(...r, t); add(p.x, p.z, { ...p, free: 2.3 }); past(r, R[n + 1] || [t.x, t.z], n + 1 < R.length ? SIDE[i] : SIDE[i] || 1); });
    const l = R[R.length - 1], g = Math.atan2(l[0] - t.x, l[1] - t.z); add(t.x + Math.sin(g) * 19, t.z + Math.cos(g) * 19); add(t.x + Math.sin(g) * 11.6, t.z + Math.cos(g) * 11.6, { ux: 1, uz: 0, free: 0 });
    this.build(way, pins); const m = pins.map((p) => this.project(way[p.k][0], way[p.k][1]).s); this.rock = i ? 0 : m[1]; this.stops = m.slice(i ? 1 : 2, -1); this.end = this.len;
  }
  // Pita lentur: garis ditarik supaya halus, didorong menjauhi rintangan, dan ditahan di titik berhenti
  build(way, pins) {
    const X = [], Z = [], at = []; way.forEach(([x, z], k) => { at[k] = X.length; const n = way[k + 1]; if (!n) { X.push(x); Z.push(z); return; } const L = Math.max(1, Math.round(Math.hypot(n[0] - x, n[1] - z))); for (let j = 0; j < L; j++) { X.push(lerp(x, n[0], j / L)); Z.push(lerp(z, n[1], j / L)); } });
    const N = X.length, P = pins.map((p) => ({ ...p, j: at[p.k], x: way[p.k][0], z: way[p.k][1] })), by = X.map((x, j) => colliders.filter((c) => c.tag !== 'ship' && Math.hypot(c.x - x, c.z - Z[j]) < c.r + 6)), fx = new Float64Array(N), fz = new Float64Array(N);
    for (let it = 0; it < 3600; it++) {
      for (let j = 0; j < N; j++) { const a = j > 1 ? j - 2 : 0, b = j > 0 ? j - 1 : 0, c1 = j < N - 1 ? j + 1 : N - 1, d = j < N - 2 ? j + 2 : N - 1; fx[j] = -0.055 * (X[a] - 4 * X[b] + 6 * X[j] - 4 * X[c1] + X[d]) + 0.022 * (X[b] - 2 * X[j] + X[c1]); fz[j] = -0.055 * (Z[a] - 4 * Z[b] + 6 * Z[j] - 4 * Z[c1] + Z[d]) + 0.022 * (Z[b] - 2 * Z[j] + Z[c1]); for (const c of by[j]) { const q = gapTo(c, X[j], Z[j]); if (q.d < 3.4) { const k = 0.0016 * (3.4 - q.d) + (q.d < 2 ? 0.09 * (2 - q.d) : 0); fx[j] += q.x * k; fz[j] += q.z * k; } } }
      for (const p of P) { const dx = X[p.j] - p.x, dz = Z[p.j] - p.z; if (!p.free) { fx[p.j] = -dx; fz[p.j] = -dz; continue; } const a = dx * p.ux + dz * p.uz, b = -dx * p.uz + dz * p.ux, o = b - clamp(b, -p.free, p.free); fx[p.j] -= 0.35 * a * p.ux - 0.35 * o * p.uz; fz[p.j] -= 0.35 * a * p.uz + 0.35 * o * p.ux; }
      for (let j = 0; j < N; j++) { X[j] += fx[j]; Z[j] += fz[j]; }
    }
    // Titik dengan jarak sama rata, lalu arah dan ruang bebas di kedua sisinya
    const x = [X[0]], z = [Z[0]]; let left = STEP; for (let j = 0; j + 1 < N; j++) { const dx = X[j + 1] - X[j], dz = Z[j + 1] - Z[j], L = Math.hypot(dx, dz); let u = left; while (u <= L) { x.push(X[j] + dx * u / L); z.push(Z[j] + dz * u / L); u += STEP; } left = u - L; }
    for (let k = 0; k < 44; k++) { const a = x.slice(), b = z.slice(); for (let j = 1; j + 1 < x.length; j++) { x[j] = (a[j - 1] + 2 * a[j] + a[j + 1]) / 4; z[j] = (b[j - 1] + 2 * b[j] + b[j + 1]) / 4; } }
    const n = this.n = x.length; this.len = (n - 1) * STEP; this.x = x; this.z = z; this.tx = []; this.tz = []; this.bend = [];
    for (let j = 0; j < n; j++) { const a = Math.max(0, j - 2), b = Math.min(n - 1, j + 2), dx = x[b] - x[a], dz = z[b] - z[a], L = Math.hypot(dx, dz) || 1; this.tx[j] = dx / L; this.tz[j] = dz / L; }
    for (let j = 0; j < n; j++) { const a = Math.max(0, j - 4), b = Math.min(n - 1, j + 4); this.bend[j] = (this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]) / ((b - a) * STEP || 1); } // positif: berbelok ke kanan
    const L4 = x.map((u, j) => colliders.filter((c) => c.tag !== 'ship' && Math.abs(c.x - u) < c.r + 5 && Math.abs(c.z - z[j]) < c.r + 5)), raw = [-1, 1].map((sd) => x.map((_, j) => { const inner = this.bend[j] * sd > 0.02 ? 0.72 / Math.abs(this.bend[j]) : 99; let l = 0; while (l < WIDE && l < inner) { const px = x[j] - this.tz[j] * sd * (l + 0.15), pz = z[j] + this.tx[j] * sd * (l + 0.15); if (L4[j].some((c) => gapTo(c, px, pz).d < BODY)) break; l += 0.15; } return l; }));
    const low = (A, a, b) => A.map((_, j) => { let m = 99; for (let k = Math.max(0, j - a); k <= Math.min(n - 1, j + b); k++) m = Math.min(m, A[k]); return m; }), blur = (A, w) => A.map((_, j) => { let s = 0, c = 0; for (let k = Math.max(0, j - w); k <= Math.min(n - 1, j + w); k++) { s += A[k]; c++; } return s / c; });
    this.free = raw.map((A) => blur(low(A, 8, 8), 8)); this.soon = this.free.map((A) => low(A, 0, 20)); // soon: ruang tersempit sampai 5 m di depan
  }
  // Titik di jalur pada jarak s, digeser l ke kanan. Di luar kedua ujung garisnya diteruskan lurus
  at(s, l = 0, o = {}) { const u = clamp(s, 0, this.len) / STEP, j = Math.min(this.n - 2, u | 0), f = u - j, e = s - clamp(s, 0, this.len), tx = lerp(this.tx[j], this.tx[j + 1], f), tz = lerp(this.tz[j], this.tz[j + 1], f); o.x = lerp(this.x[j], this.x[j + 1], f) + tx * e - tz * l; o.z = lerp(this.z[j], this.z[j + 1], f) + tz * e + tx * l; return o; }
  yaw(s) { const j = clamp(Math.round(s / STEP), 0, this.n - 1); return yawTo(this.tx[j], this.tz[j]); }
  room(s, l, soon) { return (soon ? this.soon : this.free)[l > 0 ? 1 : 0][clamp(Math.round(s / STEP), 0, this.n - 1)]; }
  fit(s, l) { return clamp(l, -this.room(s, -1), this.room(s, 1)); }
  project(x, z) { let b = 0, bd = 1e9; for (let j = 0; j < this.n; j++) { const d = (this.x[j] - x) ** 2 + (this.z[j] - z) ** 2; if (d < bd) { bd = d; b = j; } } const dx = x - this.x[b], dz = z - this.z[b]; return { s: b * STEP + dx * this.tx[b] + dz * this.tz[b], l: -dx * this.tz[b] + dz * this.tx[b] }; }
  // Jarak s saat jalur pertama kali melewati garis z
  crossing(z) { for (let j = 0; j < this.n; j++) if (this.z[j] <= z) return j * STEP; return this.len; }
}
let all = null; export const rails = () => all ||= [0, 1, 2].map((i) => new Rail(i));

/* ---------- Orang di jalur ---------- */
// Meletakkan orang tepat di (s, l)
export function seat(R, m, s, l, yaw = R.yaw(s)) { m.rail = R; m.rs = s; m.rl = R.fit(s, l); m.rv = 0; m.ex = m.ez = 0; R.at(m.rs, m.rl, m); m.y = groundY(m.x, m.z); m.yaw = yaw; m.side = 0; }
// Memindahkan orang yang sedang berdiri di luar jalur ke jalur tanpa melompat: selisihnya (ex, ez) habis sambil ia berjalan
const J = {}; export function board(R, m) { const p = R.project(m.x, m.z); m.rail = R; m.rs = p.s; m.rl = R.fit(p.s, p.l); m.rv = 0; R.at(m.rs, m.rl, J); m.ex = m.x - J.x; m.ez = m.z - J.z; }
// Posisi yang diminta dijaga supaya tidak menembus koper dan keempat pembawanya: memutar lewat samping, dan berbaris di belakang kalau sempit
const SIDEW = 1.85, LONG = 1.95;
function clear(R, m, c, ts, tl, lane) {
  const ds = ts - c.rs, d = m.rs - c.rs, w = lane || SIDEW, moving = c.rv > 0.1; if (Math.abs(tl) >= SIDEW && Math.abs(ds) < LONG && R.room(m.rs, tl, moving) < SIDEW - 0.1) { ts = c.rs - LONG - 0.7; tl *= 0.4; } // samping terlalu sempit: antre di belakang koper
  const dt = ts - c.rs, out = Math.abs(m.rl) >= Math.min(SIDEW, Math.max(1.2, R.room(m.rs, m.rl))) - 0.12, wide = Math.abs(tl) >= SIDEW, over = (d > 0) !== (dt > 0), sd = Math.sign(m.rl || tl || 1);
  if (out && wide && m.rl * tl < 0) return Math.abs(d) < LONG ? [c.rs - LONG - 0.4, sd * w] : [c.rs + Math.sign(d) * (LONG + 0.4), tl]; // pindah sisi: lewat belakang atau depan koper
  if (out && !wide && (Math.abs(d) < LONG || over)) return Math.abs(dt) < LONG && !over ? [ts, tl] : [ts, sd * w]; // tetap di samping sampai koper terlewati
  if (!out && Math.abs(d) < LONG - 0.3 && (wide || Math.abs(dt) >= LONG)) return [m.rs, sd * w]; // masih di antara pembawa: melangkah ke samping dulu
  if (!out && over && Math.abs(d) >= LONG - 0.3) { const g = Math.sign(tl || m.rl || 1); return [c.rs + Math.sign(d) * LONG, (R.room(m.rs, g) >= SIDEW ? g : -g) * w]; }
  return [ts, tl];
}
// Satu langkah menuju (ts, tl). o: max kecepatan, v kecepatan koper, low jongkok saat berjalan, sit jongkok saat diam, yaw arah saat diam, c koper, back boleh mundur
export function ride(R, m, ts, tl, dt, o = {}) {
  if (m.rail !== R) board(R, m); if (o.c) [ts, tl] = clear(R, m, o.c, ts, tl, o.lane); const max = o.max || 6.8, d = ts - m.rs, ox = m.x, oz = m.z;
  const want = clamp((o.v || 0) + d * 1.9, o.back || d < -5 ? -max : 0, max); m.rv = Math.abs(d) < 0.05 && !o.v ? 0 : m.rv + clamp(want - m.rv, -11 * dt, 7.5 * dt); let st = m.rv * dt; if (!o.v && Math.abs(st) > Math.abs(d) && st * d > 0) { st = d; m.rv = 0; } m.rs += st;
  const e = R.fit(m.rs, tl) - m.rl, wide = (1.15 + 0.32 * Math.abs(m.rv)) * dt; m.rl = R.fit(m.rs, m.rl + clamp(e * Math.min(1, 5 * dt), -wide, wide)); const E = Math.hypot(m.ex || 0, m.ez || 0); if (E > 0) { const k = Math.max(0, 1 - 3.6 * dt / E); m.ex *= k; m.ez *= k; }
  R.at(m.rs, m.rl, m); m.x += m.ex || 0; m.z += m.ez || 0; const dx = m.x - ox, dz = m.z - oz, sp = Math.hypot(dx, dz) / Math.max(dt, 1e-4), go = sp > (m.rest ? 0.7 : 0.3); m.rest = !go; m.v = sp; m.side = 0;
  if (go) { m.yaw = angDamp(m.yaw, yawTo(dx, dz), sp < 1.2 ? 5 : 9, dt); m.fy = undefined; m.aim = damp(m.aim, 0, 8, dt); } else if (o.yaw !== undefined && o.yaw !== null) m.yaw = angDamp(m.yaw, o.yaw, 5, dt);
  m.run = damp(m.run, go ? clamp(sp / 5.2, 0.3, 1) : 0, go ? 7 : 8, dt); m.phase += Math.min(sp, 9) * dt * lerp(2.75, 1.9, smooth(1.8, 5.2, sp)); m.crouch = damp(m.crouch, go ? o.low || 0 : o.sit || 0, 7, dt); return !go;
}
// Jalan lurus tanpa menghindar, hanya untuk lintasan yang sudah dipastikan kosong. true kalau sampai
export function stride(m, x, z, dt, max) { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz); if (d < 0.12) return true; m.v = Math.min(G.time - (m.mt || 0) > 0.2 ? 0.8 : (m.v || 0) + 7.5 * dt, max, d * 3 + 0.6); m.mt = G.time; const k = Math.min(d, m.v * dt); m.x += dx / d * k; m.z += dz / d * k; m.yaw = angDamp(m.yaw, yawTo(dx, dz), 9, dt); m.run = damp(m.run, clamp(m.v / 5.2, 0.3, 1), 7, dt); m.phase += m.v * dt * lerp(2.75, 1.9, smooth(1.8, 5.2, m.v)); return false; }
export const straight = (ax, az, bx, bz, r = 0.6) => { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.5); for (let k = 0; k <= n; k++) { const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n); if (colliders.some((c) => c.on && Math.abs(c.x - x) < 14 && gapTo(c, x, z).d < r)) return false; } return true; };
// Orang dari luar jalur: cari titik di jalur, di belakang koper, yang bisa dicapai lurus. null kalau tidak ada
export function doorway(R, m, S, l) { let b = null, bd = 27; for (let s = S - 16; s <= S - 3; s += 1) { const p = R.at(s, R.fit(s, l)), d = Math.hypot(p.x - m.x, p.z - m.z) + (S - s) * 0.4; if (d < bd && straight(m.x, m.z, p.x, p.z)) { bd = d; b = { x: p.x, z: p.z, s, l }; } } return b; }
