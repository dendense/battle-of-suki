// Serangan orbital yang gagal: kapal induk menembakkan tiga rudal kendali, satu untuk tiap turret. Asap putih menelan ketiganya
// dan pasukan bersorak, sampai tembakan merah menembus keluar dari asap. Sejak itu jelas hanya bom koper yang bisa masuk lewat bawah perisai.
import { WHO } from './names.js';
import * as THREE from 'three';
import { G, U, fxMat, panelMat, setGlow, lerp, rand, smooth, burstGlow } from './env.js';
import { groundY, strike, colliders, losClear } from './world.js';
import { BAY, PLUME, missileGeo } from './carrier.js';
import { mother } from './ships.js';
import { turrets, SH_H, SH_R } from './turret.js';
import { player, army, goCover } from './army.js';
import { P, showGun } from './player.js';
import { aim, weather, cabin } from './cine.js';
import { mega } from './combat.js';
import { buildCloak, puffCloud, resetCloak, cloak } from './cloak.js';
import { FX, smoke, flash, addScorch } from './fx.js';
import { SFX, setLoop, setMusic, muffle } from './audio.js';
import { HUD } from './hud.js';
import { PX } from './post.js';

let missiles = [], shocks = [], crowd = []; const V = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, -1);
export function buildOrbital(scene) {
  buildCloak(scene); const geo = missileGeo(), mat = panelMat({ scale: 1.6, rough: 0.4, metal: 0.35, key: 'rocket', bounce: 1 });
  // Semburan motor: selubung jingga dan inti putih
  const pg = new THREE.CylinderGeometry(1, 0.55, 1, 16, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), vs = PLUME.vertexShader.replace('vY=position.y', 'vY=position.z').replace('p.y*=uJ', 'p.z*=uJ');
  const sg = new THREE.SphereGeometry(1, 48, 28);
  missiles = [0, 1, 2].map(() => {
    const g = new THREE.Group(), J = { value: 0 }, plume = new THREE.Group(); g.add(new THREE.Mesh(geo, mat)); plume.position.z = 4; g.add(plume); g.visible = false; scene.add(g);
    for (const [r, l, c0, c1] of [[0.46, 9, [1.7, 0.7, 0.2], [0.8, 0.16, 0.02]], [0.23, 5, [2.2, 1.7, 1.1], [1.3, 0.5, 0.13]]]) { const m = new THREE.Mesh(pg, fxMat({ side: THREE.DoubleSide, uniforms: { uJ: J, uC0: { value: new THREE.Vector3(...c0) }, uC1: { value: new THREE.Vector3(...c1) } }, vertexShader: vs, fragmentShader: PLUME.fragmentShader })); m.scale.set(r, r, l); m.renderOrder = 8; m.frustumCulled = false; plume.add(m); }
    // Gelombang kejut: kulit bola tipis yang mengembang
    const k = new THREE.Mesh(sg, fxMat({ side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec3 vN2,vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN2=normal; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uA; varying vec3 vN2,vW; void main(){ float f=1.-abs(dot(normalize(vN2),normalize(cameraPosition-vW))); gl_FragColor=vec4(vec3(1.,.8,.66)*pow(f,9.)*(.4+1.1*vnoise(vN2*5.+3.))*uA*.6*sqrt(fogT(vW)),1.); }' }));
    k.frustumCulled = false; k.visible = false; k.renderOrder = 9; scene.add(k); shocks.push({ m: k, b: 9 });
    return { g, J, plume, p: new THREE.Vector3(), n: new THREE.Vector3(), v: 0 };
  });
}
function pose(m, p, dir, burn, size = 1) { m.g.visible = true; m.g.position.copy(p); m.g.quaternion.setFromUnitVectors(FWD, dir); m.g.scale.setScalar(size); m.J.value = burn * rand(0.85, 1.12); m.plume.visible = burn > 0.01; }
function lamp(p, i, range = 11) { cabin.light.color.set(range > 11 ? 0xffa850 : 0xff2a14); cabin.light.distance = range; cabin.light.intensity = i; if (p) cabin.light.position.copy(p); }
// Hulu ledak menghantam perisai: kilat, bola api singkat, lalu asap putih meledak ke segala arah dan menelan menara
function blast(h, t, k) {
  const { x, y, z } = h, fire = (px, py, pz, vx, vy, vz, l, s0, s1, q = 1) => FX.add.add(px, py, pz, vx, vy, vz, l, 6 * q, 1.9 * q, 0.45 * q, 1, s0, s1, -3, 1.7, 1);
  FX.add.add(x, y, z, 0, 0, 0, 0.4, 12, 8.4, 5, 1, 46, 80, 0, 0, 3); FX.add.add(x, y, z, 0, 0, 0, 1.2, 2.2, 0.9, 0.3, 1, 44, 100, 0, 0, 3);
  for (let n = 0; n < 30; n++) { const a = rand(6.283), e = Math.pow(Math.random(), 0.7) * 1.35, v = rand(12, 44), c = Math.cos(e) * v; fire(x, y + 2, z, Math.sin(a) * c, Math.sin(e) * v * 0.9, Math.cos(a) * c, rand(0.5, 1.2), rand(5, 9), rand(12, 20)); }
  for (let n = 0; n < 24; n++) { const a = rand(6.283), v = rand(30, 84), e = rand(-0.2, 1.2), c = Math.cos(e) * v; FX.alpha.add(x, y, z, Math.sin(a) * c, Math.sin(e) * v, Math.cos(a) * c, rand(3.4, 6.5), 0.62, 0.65, 0.7, 0.85, rand(4, 7), rand(17, 28), 1.2, 1.2, 0, 0.5); }
  for (let n = 0; n < 26; n++) { const a = n / 26 * 6.283 + rand(0.12), v = rand(30, 56), gx = t.x + Math.sin(a) * 40, gz = t.z + Math.cos(a) * 40; FX.alpha.add(gx, groundY(gx, gz) + 2, gz, Math.sin(a) * v, rand(1, 6), Math.cos(a) * v, rand(3.5, 6.5), 0.5, 0.52, 0.56, 0.7, rand(5, 8), rand(16, 24), 0.4, 0.7, 0, 0.1); }
  for (let n = 0; n < 60; n++) { const a = rand(6.283), e = rand(-0.1, 1.4), v = rand(36, 90), c = Math.cos(e) * v; FX.add.add(x, y, z, Math.sin(a) * c, Math.sin(e) * v, Math.cos(a) * c, rand(0.9, 2.2), 7, 2.8, 0.8, 1, 0.38, 0.1, 15, 0.35, 2); }
  for (let n = 0; n < 9; n++) { const a = n / 9 * 6.283 + rand(0.3), r = SH_R + rand(4, 26); addScorch(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r, rand(10, 18)); }
  flash(x, y + 6, z, 0xffc890, 22000, 420, 0.8); burstGlow(h, 0xff9a50, 3.6, 14, 1.1); t.showShield = true; t.shieldHit(x, y, z, 2.2); puffCloud(k); shocks[k].b = 0; shocks[k].m.position.copy(h);
}
function waves(dt) { for (const s of shocks) { s.b += dt; const q = s.b; s.m.visible = q < 1.8; s.m.scale.setScalar(8 + 170 * (1 - Math.exp(-1.7 * q))); s.m.material.uniforms.uA.value = Math.exp(-2.8 * q); } }
const loops = (on) => { setLoop('rain', on ? 0.2 : 0); setLoop('rainlow', on ? 0.14 : 0); setLoop('sea', on ? 0.2 : 0); };
// Keadaan akhir yang sama, baik ditonton maupun dilewati: asap masih tebal, lalu menipis pelan selagi pasukan maju
export function endOrbital() { for (const m of missiles) m.g.visible = false; for (const s of shocks) { s.b = 9; s.m.visible = false; } for (let k = 0; k < 3; k++) if (!turrets[k].cloak) puffCloud(k, 4); cloak.hold = 9; G.flinch = 0; mother.bay(0); lamp(null, 0); setLoop('engine', 0); setGlow(3, V.set(0, -99, 0), 0, 0); weather('beach'); loops(true); G.slow = 1; U.uFlash.value = 0; PX.uBlur.value = 0; HUD.fade(0, '#fff', 0.3); resume(); }
export function resetOrbital() { for (const m of missiles) m.g.visible = false; for (const s of shocks) { s.b = 9; s.m.visible = false; } resetCloak(); crowd = []; }
// Hening: semua turret berhenti menembak dan semua pasukan diam menatap menara
function hush() { G.hush = true; mega.st = 'idle'; for (const q of turrets) { q.fire = false; for (const b of q.bat) { b.st = 'idle'; b.t = rand(0.05, 0.9); } } }
// Tembakan dilanjutkan seketika: setiap meriam langsung memuntahkan peluru dari balik asap, sebagian ke arah pasukan yang bersorak
function betray() { for (const q of turrets) { q.fire = true; q.flick = 1.6; q.bat.forEach((b, n) => { const s = q.i === 0 || n === 0 ? crowd[(q.i * 3 + n * 4 + 2) % Math.max(1, crowd.length)] : null, x = s ? s.x : player.x + rand(-60, 60), z = s ? s.z : player.z - rand(20, 80), y = groundY(x, z) + 0.3; b.q = { spread: 3.4 }; b.tgt.set(x, y, z); b.yaw = Math.atan2(-(x - q.x), -(z - q.z)); b.pitch = Math.atan2(y - q.baseY - b.h, Math.hypot(x - q.x, z - q.z) - b.R); b.st = 'fire'; b.n = 14; b.t = n * 0.12 + q.i * 0.2; }); } }
// Perisai padam, pasukan kembali berlari
function resume() { G.hush = false; for (const q of turrets) { q.fire = true; q.showShield = false; } for (const s of army) if (s.st !== 'watch') s.lookT = 0; for (const s of crowd) if (s.alive && (s.st === 'watch' || s.st === 'cheer')) { s.lookT = 0; s.wave = 0; goCover(s, rand(0, 0.6)); } crowd = []; }
// Tempat kamera terdekat dari pemain yang pandangannya ke menara tidak terhalang
function clearSpot(t) {
  for (let r = 0; r < 44; r += 2) for (let n = 0; n < (r ? 14 : 1); n++) { const a = n / 14 * 6.283, x = player.x + Math.sin(a) * r, z = player.z + Math.cos(a) * r, y = groundY(x, z) + 1.3; if (Math.abs(x) > 130) continue; const L = Math.hypot(t.x - x, t.z - z), ux = (t.x - x) / L, uz = (t.z - z) / L; if (colliders.some((c) => c.on && Math.hypot(c.x - x, c.z - z) < c.r + 3)) continue; let ok = true; for (const w of [-7, -3, 0, 3, 7]) { const ex = x + ux * 46 - uz * w * 2.2, ez = z + uz * 46 + ux * w * 2.2; if (!losClear(x - uz * w * 0.2, y, z + ux * w * 0.2, ex, groundY(ex, ez) + 5, ez)) { ok = false; break; } } if (ok) return [x, z, ux, uz]; }
  const L = Math.hypot(t.x - player.x, t.z - player.z); return [player.x, player.z, (t.x - player.x) / L, (t.z - player.z) / L];
}
// Beberapa prajurit berdiri di depan kamera sebagai saksi
function gather([x, z, ux, uz], t) {
  crowd = army.filter((s) => s.alive && !s.hidden && s.type === 0 && (s.st === 'cover' || s.st === 'charge')).slice(0, 11);
  crowd.forEach((s, k) => { const f = 5.5 + (k % 4) * 3.4 + rand(1.6), w = ((k * 0.618) % 1 - 0.5) * f * 1.25 + (k % 2 ? 1 : -1) * 0.9; if (s.rock) { s.rock.use--; s.rock = null; } s.x = x + ux * f - uz * w; s.z = z + uz * f + ux * w; s.y = groundY(s.x, s.z); s.yaw = Math.atan2(-(t.x - s.x), -(t.z - s.z)); s.run = 0; s.crouch = 0; s.st = 'watch'; });
}

export function orbitalShots(t) {
  const C = clearSpot(t), [cx, cz, ux, uz] = C, px = player.x, pz = player.z, g0 = groundY(px, pz), cy = groundY(cx, cz), HIT = [2.7, 3.15, 3.5], D = { hit: [false, false, false] };
  // Titik hantam di bahu kubah tiap turret yang menghadap pantai, dan arah datangnya rudal dari kiri atas
  const hits = turrets.map((q) => new THREE.Vector3(q.x - ux * SH_R * 0.42 + uz * SH_R * 0.2, q.baseY + SH_H * 0.885, q.z - uz * SH_R * 0.42 - ux * SH_R * 0.2)), from = hits.map((h, k) => new THREE.Vector3(h.x + uz * (190 + k * 26) + ux * 60, h.y + 560, h.z - ux * (190 + k * 26) + uz * 60)), dirs = hits.map((h, k) => h.clone().sub(from[k]).normalize());
  const mx = (hits[0].x + hits[1].x + hits[2].x) / 3, mz = (hits[0].z + hits[1].z + hits[2].z) / 3, LM = Math.hypot(mx - cx, mz - cz), pos = new THREE.Vector3(), lead = new THREE.Vector3();
  const face = (q, dur, side0, side1, fov0, fov1, dt, roll = 0.02) => { const k = smooth(0, dur, q), w = lerp(side0, side1, k), x = cx + ux * 1.2 - uz * w, z = cz + uz * 1.2 + ux * w, y = groundY(x, z) + lerp(0.8, 1.2, k); aim(x, y, z, x + (mx - x) / LM * 40, y + lerp(4.6, 5.4, k), z + (mz - z) / LM * 40, lerp(fov0, fov1, k), dt, roll); };
  return [
    // 1. Palka terbuka, tiga rudal lepas dari raknya, menyala bergantian, lalu menukik ke awan
    { dur: 7.8, start() { HUD.bars(true); showGun(false); loops(false); setMusic(0.2); weather('space'); mother.position.set(0, 2640, 0); hush(); missiles.forEach((m, k) => { m.p.set((k - 1) * 1.62, 2640 + BAY.y, BAY.z + (k === 1 ? -1.6 : 1.2)); m.n.copy(FWD); m.v = 0; pose(m, m.p, m.n, 0); }); },
      at: [[0.3, () => HUD.say(WHO.FUAD, 'All troops, this is General Fuad. AMBATROUS is firing on all three towers. Get down and cover your eyes.', 4)], [0.5, () => SFX.alarm()], [0.8, () => SFX.ramp()], ...[0, 1, 2].flatMap((k) => [[2.4 + k * 0.34, () => { SFX.clamp(); G.shake = 0.35; const p = missiles[k].p; smoke(p.x, 2645, p.z, 3, 1.6, [0.4, 0.42, 0.46], 1.4, -1, 0, 0.5); }], [3.7 + k * 0.34, () => { const p = missiles[k].p; SFX.rocket(); setLoop('engine', 1.2, 0.1); G.shake = 0.9; flash(p.x, p.y, p.z + 5, 0xffb060, 2600, 80, 0.4); }]]), [5.2, () => HUD.say(WHO.FUAD, 'Missiles away.', 1.8)]].sort((a, b) => a[0] - b[0]),
      update(q, dt) {
        mother.bay(smooth(0.7, 2.2, q)); lamp(V.set(0, 2642, BAY.z + 2), 560 * smooth(0.9, 1.8, q) * (1 - smooth(5, 6, q)), 44); lead.set(0, 0, 0);
        missiles.forEach((m, k) => {
          const e = q - k * 0.34, pitch = e < 3.7 ? -0.1 * smooth(2.8, 3.7, e) : lerp(-0.1, -1.32, smooth(3.8, 6, e)); m.n.set(0, Math.sin(pitch), -Math.cos(pitch));
          if (e > 2.4) { if (e < 3.7) m.p.y -= (1.2 + 3.4 * (e - 2.4)) * dt; else { m.v += (16 + 40 * (e - 3.7)) * dt; m.p.addScaledVector(m.n, m.v * dt); m.p.y -= 4 * dt * (1 - smooth(3.7, 4.6, e)); } }
          const burn = e > 3.7 ? smooth(3.7, 3.9, e) * (1 + 0.6 * Math.exp(-(e - 3.7) * 3)) : 0; pose(m, m.p, m.n, burn); lead.addScaledVector(m.p, 1 / 3);
          if (burn > 0) { V.copy(m.n).multiplyScalar(-5).add(m.p); FX.add.add(V.x, V.y, V.z, 0, 0, 0, 0.06, 0.8, 0.42, 0.16, 1, 5, 6, 0, 0, 3); const L = m.v * dt, c = Math.min(6, 1 + Math.ceil(L / 1.1)); for (let j = 0; j < c; j++) { const f = (j + Math.random()) / c * L; FX.alpha.add(V.x - m.n.x * f, V.y - m.n.y * f, V.z - m.n.z * f, rand(-0.4, 0.4) - m.n.x * 5, rand(-0.4, 0.4) - m.n.y * 5, rand(-0.4, 0.4) - m.n.z * 5, rand(1.5, 2.6), 0.42, 0.42, 0.44, 0.4, 0.45, rand(1.1, 1.8), 0, 1.4, 0, 0.5); } if (k === 1) setGlow(3, V, 0xff9040, 0.4 * (1 - 0.85 * smooth(4.2, 6, q)), 3); }
        });
        if (q < 3.7) setGlow(3, V, 0, 0); else G.shake = Math.max(G.shake, 0.3 * (1 - smooth(5, 7, q)));
        const k = smooth(0, 3.8, q), f = smooth(3.9, 5.4, q); aim(lerp(12.5, 9, k) - 1 * f, 2640 + lerp(-7.5, -10, k) + 3 * f, lerp(-104, -96, k), lead.x * f, lerp(2643, lead.y, Math.max(f, 0.8 * smooth(2.5, 3.7, q))), lerp(-76, lead.z, Math.max(f, 0.6 * k)), lerp(56, 46, smooth(4.6, 7.6, q)), dt, 0.05 - 0.1 * f); },
      end() { for (const m of missiles) m.g.visible = false; lamp(null, 0); setLoop('engine', 0, 0.2); setGlow(3, V.set(0, -99, 0), 0, 0); } },
    // 2. Dari pantai: tiga jejak tipis menembus awan, tiga hantaman, lalu asap putih menelan ketiga menara
    { dur: 8, start() { weather('beach'); loops(true); gather(C, t); D.hit = [false, false, false]; },
      at: [[0.15, () => SFX.incoming(2.6)], [4.1, () => { SFX.boom(px, g0, pz, 3); SFX.thunder(1.3); G.shake = 1.5; G.flinch = 1; for (let k = 0; k < 30; k++) { const f = rand(6, 46), w = rand(-26, 26), x = cx + ux * f - uz * w, z = cz + uz * f + ux * w; FX.alpha.add(x, groundY(x, z) + rand(0.2, 2.4), z, -ux * rand(14, 30), rand(0.4, 3), -uz * rand(14, 30), rand(1.2, 2.6), 0.16, 0.155, 0.15, 0.34, rand(1.4, 2.6), rand(4, 7), 0.6, 0.9, 0, 0); } }]],
      update(q, dt) {
        const k = smooth(0, 7.6, q); U.uFogA.value = 0.0095; G.flinch = q > 4.1 ? 1 - smooth(4.9, 6, q) : 0; waves(dt); let fl = 0;
        missiles.forEach((m, i) => {
          const T = HIT[i], h = hits[i], d = dirs[i], e = q - (T - 2.6);
          if (q < T) { if (e < 0) return; const p = Math.pow(e / 2.6, 1.3); pos.lerpVectors(from[i], h, p); pose(m, pos, d, 1.2, 1.3); V.copy(d).multiplyScalar(-6).add(pos); const g = 0.5 + 0.7 * p; FX.add.add(V.x, V.y, V.z, 0, 0, 0, 0.07, 3.2 * g, 1.9 * g, 0.9 * g, 1, 8, 9, 0, 0, 3); const S = 2 * (3 + 11 * p); for (let j = 0; j < 5; j++) { const f = (j + Math.random()) / 5 * S; FX.alpha.add(V.x - d.x * f, V.y - d.y * f, V.z - d.z * f, rand(-0.5, 0.5), rand(-0.3, 0.5), rand(-0.5, 0.5), rand(3.4, 5.6), 0.66, 0.68, 0.72, 0.42, 1.3, rand(3.4, 5), 0, 0.6, 0, 0.5); } }
          else { if (!D.hit[i]) { D.hit[i] = true; m.g.visible = false; blast(h, turrets[i], i); SFX.boom(cx, g0, cz, 1.8 - i * 0.3); G.shake = Math.max(G.shake, 0.8); U.uFlash.value = 1; if (!i) { SFX.ring(); HUD.fade(0.6, '#fff', 0.02); setTimeout(() => HUD.fade(0, '#fff', 0.5), 60); } } fl = Math.max(fl, Math.exp(-(q - T) * 1.1)); }
        });
        if (fl) { U.uFlash.value = Math.max(U.uFlash.value * 0.9, 0.7 * fl * (0.85 + 0.15 * Math.random())); setGlow(3, hits[0], 0xff8a3c, 1.6 * fl, 16); }
        // Mata mengikuti rudal turun, lalu berhenti pada tiga menara yang hilang di balik asap
        const f = smooth(1.5, 2.8, q), y = cy + lerp(1.15, 1.5, k); aim(cx, y, cz, lerp((from[0].x + mx) / 2, mx, f), y + LM * lerp(0.56, 0.115, f), lerp((from[0].z + mz) / 2, mz, f), lerp(56, 40, smooth(1, 7.6, q)), dt, 0.02); },
      end() { G.flinch = 0; U.uFlash.value = 0; setGlow(3, V.set(0, -99, 0), 0, 0); for (const q of turrets) q.showShield = false; } },
    // 3. Hening. Tidak ada yang bergerak di dalam asap, dan pasukan mulai berani bersorak
    { dur: 8.2, start() { muffle(1.6); setMusic(0.04); },
      at: [[0.9, () => HUD.say(WHO.CPL, 'I cannot see them. Nothing is moving in there.', 2.3)], [3.5, () => HUD.say(WHO.CAPT, 'Three hits. All three of them!', 1.8)], [4.3, () => { for (const s of crowd) if (s.alive) s.st = 'cheer'; }], [5.4, () => HUD.say(WHO.CPL, 'We got them. WE GOT THEM!', 2.2, 'loud')], [6.9, () => { betray(); SFX.horn(1); setMusic(0.5); }]],
      update(q, dt) { U.uFogA.value = 0.0095; waves(dt); face(q, 8.2, -2.9, -0.4, 52, 44, dt); } },
    // 4. Peluru merah menembus asap yang masih tebal dan menghantam pasukan yang bersorak
    { dur: 5.2, start() { G.flinch = 1; for (const s of crowd) if (s.alive) { s.st = 'watch'; s.wave = 0; } strike(0.7); },
      at: [[0.5, () => HUD.say(WHO.CPL, 'No. NO! They are still firing!', 2, 'loud')], [2.6, () => { resume(); HUD.say(WHO.CAPT, 'Get down! GET DOWN!', 1.6, 'loud'); }]],
      update(q, dt) { U.uFogA.value = 0.0095; waves(dt); G.shake = Math.max(G.shake, 0.22); face(q, 5.2, 1.7, 2.6, 62, 56, dt, -0.05); } , end() { G.flinch = 0; } },
    // 5. Di tepi asap: kubah perisai berpendar samar di dalamnya, meriam terus menembak dari baliknya
    { dur: 5, start() { t.showShield = true; t.shieldHit(hits[0].x, hits[0].y, hits[0].z, 1.4); },
      at: [[0.2, () => HUD.say(WHO.FUAD, 'Direct hits, no damage. Every tower is under a shield. We have nothing bigger.', 4.4)], [3.4, () => { t.showShield = false; SFX.powerDown(); }]],
      update(q, dt) { U.uFogA.value = 0.0085; const k = smooth(0, 5, q), a = lerp(0.42, 0.3, k), r = lerp(150, 138, k), x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r; t.su.uF.value = Math.max(t.su.uF.value, 0.5 * (1 - smooth(2.6, 3.8, q)) * (0.8 + 0.4 * Math.random())); aim(x, groundY(x, z) + lerp(1.6, 2.4, k), z, t.x, t.baseY + 40, t.z, lerp(66, 60, k), dt, 0.03); } },
    { dur: 10, start() { weather('beach'); },
      at: [[0.4, () => HUD.say(WHO.GATOT, 'General, this is HAMMER. That shield stops short of the ground. People can walk under it.', 3.8)], [5, () => HUD.say(WHO.AMBA, 'We have the bomb and four pairs of hands. Come and find us.', 3.2)]],
      update(q, dt) { G.shake = Math.max(G.shake, 0.07); if (q < 4.8) face(q, 4.8, -2.4, 0.6, 56, 48, dt);
        else { const k = smooth(4.8, 9.6, q); aim(px, g0 + lerp(1.1, 1.68, k), pz, px - Math.sin(P.yaw) * 20, g0 + 1.68 + Math.tan(P.pitch) * 20 - 5 * (1 - k), pz - Math.cos(P.yaw) * 20, lerp(62, 76, k), dt); } } },
  ];
}
