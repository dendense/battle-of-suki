// Mode Director: seluruh cerita diputar sebagai film. Tokoh-tokohnya berjalan sendiri, kamera memilih gambarnya sendiri,
// dan dialognya mengikuti naskah di filmscript.js. Permainan biasa tidak memakai berkas ini.
import { VIEW } from './screen.js';
import * as THREE from 'three';
import { G, U, clamp, lerp, smooth, rand, damp, angDamp, yawTo } from './env.js';
import { W, FAR, groundY, pushOut, losClear, strike } from './world.js';
import { ships, SLOTS, MYSLOT, MY, relief, wreck } from './ships.js';
import { turrets } from './turret.js';
import { army, squads, player, A } from './army.js';
import { rails, ride, seat, board } from './rail.js';
import { mkSoldier } from './soldiers.js';
import { mega } from './combat.js';
import { defy, rouse } from './defy.js';
import { waves } from './waves.js';
import { aim, weather, introShots, clearing } from './cine.js';
import { P, showGun } from './player.js';
import { SFX, setLoop, audioState } from './audio.js';
import { cue, updateScore, stopScore, speak, stopVoice, voiceSlot, preloadVoices, duck } from './score.js';
import { TIMED, BEATS, SLUGS, CREDITS, voiceKey } from './filmscript.js';
import { WHO, sergeant, sgt } from './names.js';
import { endStorm } from './storm.js';
import { resetCloak } from './cloak.js';
import { HUD } from './hud.js';

const $ = (id) => document.getElementById(id), V = new THREE.Vector3(), T = new THREE.Vector3();
export const film = { on: false, T: 0, scene: '', cast: [], pose: null, log: [], speaker: null };
let hero, capt, cpl, med, ctx = null, timers = [];
const mark = (n) => { film.log.push([+film.T.toFixed(1), n]); };
const after = (sec, fn) => timers.push([film.T + sec, fn]);

/* ---------- Dialog ---------- */
const NAME = { VO: '', SGT: null }, REMOTE = new Set(['VO', 'KING', 'FUAD', 'PILOT', 'G9']);
let Q = [], cur = null, gap = 0, done = new Set(), last = null;
export const talking = () => !!cur || Q.length > 0 || gap > 0;
export function hushTalk() { Q = []; cur = null; gap = 0; film.speaker = null; HUD.line('', ''); stopVoice(); duck(0); }
// Teriakan memotong kalimat yang hanya berupa teks, tetapi menunggu rekaman yang sedang diputar
export function say(line, now) { const [who, text, o = {}] = line; if (now || (o.loud && !cur?.rec)) { Q = []; if (cur) { cur = null; stopVoice(); } gap = 0; } Q.push({ who, text, o }); }
// Satu percakapan dari BEATS, sekali per film
export function beat(key) { const L = BEATS[key]; if (!L || done.has(key)) return false; done.add(key); mark(key); if (L[0][2] && L[0][2].loud) { if (cur?.rec && cur.who === 'VO') Q = []; else hushTalk(); } for (const l of L) Q.push({ who: l[0], text: l[1], o: l[2] || {} }); return true; }
// Lama tampil tanpa rekaman: kira-kira secepat orang bicara, dan cukup untuk dibaca
const reading = (t) => Math.max(1.3, 0.75 + t.length * 0.062);
function updateTalk(rdt) {
  if (cur) { if ((cur.t -= rdt) > 0) return; gap = cur.o.pause ?? 0.25; last = cur.who; cur = null; film.speaker = null; HUD.line('', ''); duck(0); return; }
  if (gap > 0) { gap = Math.max(0, gap - rdt); if (gap > 0) return; } if (!Q.length) return;
  cur = Q.shift(); const text = cur.text.replace('{SGT}', sergeant()), key = voiceKey(cur.who, cur.text), sec = speak(cur.who, key, cur.o.take, cur.o.radio); cur.rec = sec > 0; cur.t = cur.dur = sec ? sec + 0.12 : reading(text); film.speaker = cur.who;
  HUD.line(cur.who === 'SGT' ? sgt() : NAME[cur.who] ?? WHO[cur.who] ?? '', text, (cur.o.loud ? 'loud' : '') + (cur.who === 'VO' ? ' vo' : '')); duck(sec ? 1 : 0.45); if (!sec && (cur.o.radio || REMOTE.has(cur.who)) && cur.who !== 'VO') SFX.radio();
  if (G.mode === 'play') onLine(cur.who, cur);
}
function slug(k, sec = 4) { const s = SLUGS[k]; if (!s) return; HUD.card(s[0], s[1]); after(sec, () => HUD.card()); }

/* ---------- Mulai dan berhenti ---------- */
// Kunci semua rekaman menurut urutan cerita, supaya yang dimuat lebih dulu adalah yang diucapkan lebih dulu
function tale() {
  const out = [], T = (...ks) => { for (const k of ks) for (const l of TIMED[k]) out.push(l[2]); }, next = { rock: ['orbital'], retreat0: ['fall0'], retreat1: ['fall1'] }; T('sunder', 'prolog', 'orbit', 'intro');
  for (const k in BEATS) { const L = BEATS[k]; out.push(...(Array.isArray(L[0][0]) ? L.flat() : L)); if (next[k]) T(...next[k]); } T('fall2', 'storm', 'end'); return out.map(([who, text, o = {}]) => [voiceKey(who, text), o.take]);
}
export function openFilm() {
  U.uSoft.value = 1; Object.assign(film, { on: true, staged: false, T: 0, scene: '', log: [], pose: null }); A.rail = rails(); G.god = true; HUD.film = audioState.film = true; HUD.clearSay(); timers = []; done = new Set(); hushTalk(); HUD.card(); preloadVoices(tale()); document.body.classList.add('film'); $('credits').innerHTML = ''; title('');
  hero = mkSoldier({ type: 2, seed: 0.41, who: 'SGT' }); capt = mkSoldier({ seed: 0.18, who: 'CAPT' }); cpl = mkSoldier({ seed: 0.63, who: 'CPL' }); med = mkSoldier({ type: 3, seed: 0.62, who: 'MED' }); film.cast = [hero, capt, cpl, med]; for (const s of film.cast) s.hidden = true; for (const b of W.banners) b.visible = true; act = { ph: '' }; cam = null;
}
export function closeFilm() { if (!film.on) return; film.on = false; A.rail = null; U.uSoft.value = 0; film.pose = null; G.god = HUD.film = audioState.film = false; film.cast = []; timers = []; hushTalk(); stopScore(); HUD.card(); HUD.bars(false); title(''); $('credits').innerHTML = ''; document.body.classList.remove('film', 'awake'); for (const b of W.banners) b.visible = true; G.slow = 1; }
function title(h, p = '') { const e = $('title'); if (h) { e.innerHTML = ''; const a = document.createElement('b'), b = document.createElement('span'); a.textContent = h; b.textContent = p; e.append(b, a); } e.classList.toggle('on', !!h); }
const chapter = (n, music) => { film.scene = n; $('w-scene').textContent = n; mark('# ' + n); if (music) cue(music); };

/* ---------- Adegan yang gambarnya sudah ditentukan ---------- */
// Menempelkan baris naskah ke sebuah gambar, dan menahan gambarnya sampai semua dialog selesai
function wire(scene, k, shot, o = {}) {
  const L = (TIMED[scene] || []).filter((l) => l[0] === k).map(([, t, l]) => [t, () => say(l)]), base = o.dur || shot.dur, end = L.length ? L[L.length - 1][0] : 0, run = o.update || shot.update; let hold = 0;
  return { ...shot, scene: o.scene, at: [...(shot.at || []), ...(o.at || []), ...L].sort((a, b) => a[0] - b[0]), get dur() { return base + hold; }, start() { hold = 0; if (!film.staged) for (const s of film.cast) s.hidden = true; shot.start && shot.start.call(this); o.start && o.start.call(this); }, update(t, dt) { run.call(this, t, dt); if (t >= end && t + 0.12 >= base + hold && talking() && hold < 12) hold = t + 0.12 + dt - base; }, end() { shot.end && shot.end.call(this); o.end && o.end.call(this); } };
}
const wob = (t, a, s = 0) => (Math.sin(t * 1.3 + s) + Math.sin(t * 2.3 + s * 2) * 0.5) * a;
const FOGA = U.uFogA.value, wallZ = -296 - FAR;

function prolog() {
  const dark = () => { weather('beach'); W.rain.value = 0.24; U.uFogA.value = FOGA * 1.35; U.uFogCol.value.setRGB(0.018, 0.031, 0.043); W.power.value = 1; };
  // Tahun 6969: laut gelap dan kilat di kejauhan, sebelum bentengnya terlihat
  const sunder = wire('sunder', 0, { dur: 18.4, start() { G.mode = 'cine'; dark(); showGun(false); ships.forEach((s) => (s.g.visible = false)); for (const s of army) s.hidden = true; for (const n of ['rain', 'rainlow', 'engine', 'hum']) setLoop(n, 0); setLoop('sea', 0.35, 2); setLoop('wind', 0.5, 2); HUD.bars(true); HUD.fade(1, '#000', 0); chapter('The year 6969', 'M01'); after(0.4, () => title('Denslab Production')); after(2.9, () => title('')); after(3.4, () => { HUD.fade(0, '#000', 2.6); slug('sunder', 9); }); },
    at: [[9.6, () => { strike(0.5); SFX.thunder(0.5); }], [10.7, () => strike(0.35)], [11.9, () => { strike(0.6); SFX.thunder(0.7); }], [13, () => strike(0.4)], [17.4, () => HUD.fade(1, '#000', 0.9)]], update(t, dt) { const k = t / 18.4; U.uFogA.value = FOGA * 0.72; aim(lerp(-34, -22, k), lerp(2.2, 3.4, k), 214, lerp(-60, 40, k), 9, 420, 60, dt, wob(t, 0.003)); } }, { scene: 'prolog' });
  return [sunder, ...[
    { dur: 13, start() { dark(); setLoop('sea', 0.12, 2); chapter('The quiet', 'M01'); HUD.card(); HUD.fade(1, '#000', 0); after(0.5, () => HUD.fade(0, '#000', 3.2)); },
      update(t, dt) { const k = t / 13, x = lerp(12, 26, k), z = wallZ + lerp(66, 58, k); aim(x, groundY(x, z) + 2.4, z, x * 0.4 - 14, groundY(0, wallZ + 11) + lerp(9, 15, smooth(0, 10, t)), wallZ, 58, dt); } },
    { dur: 7.5, start() { dark(); }, update(t, dt) { const b = W.banners[W.banners.length - 1].position, k = t / 7.5; aim(b.x + lerp(19, 15, k), b.y - lerp(5, 3.4, k), b.z + 20, b.x + 3, b.y - 0.6, b.z, 34, dt, 0.02); } },
    { dur: 10, start() { dark(); U.uFogA.value = FOGA * 1.15; setLoop('sea', 0.42, 1.2); }, at: [[4.9, () => title('Suki', 'Battle of')], [9, () => title('')], [9.2, () => HUD.fade(1, '#000', 0.7)]], update(t, dt) { const k = t / 10, x = lerp(26, 20, k), z = lerp(214, 205, k); aim(x, Math.max(groundY(x, z), 0) + 1.5, z, -30, 4.5, 100, 52, dt, wob(t, 0.004)); } },
  ].map((s, k) => wire('prolog', k, s, { scene: 'prolog' }))];
}

// Kabin Garuda Six di orbit. Koordinat kamera relatif ke pesawat
function orbit(base) {
  const me = ships[MY]; let T0 = 0;
  const seat = (s, x, z, yaw = 0) => { me.toWorld(x, 0, z, V); s.x = V.x; s.y = V.y; s.z = V.z; s.yaw = me.g.rotation.y + yaw; s.hidden = false; s.st = 'cast'; s.run = s.crouch = 0; };
  const inside = (t, dt, c, l, fov, roll = 0) => { base.update.call(base, Math.min(11.4, T0 + t), dt); G.shake = Math.min(G.shake, 0.24); for (const s of army) if (s.ship === MY && [MYSLOT, 9, 12].includes(s.slot)) s.hidden = true; seat(hero, 0, -1); seat(cpl, -1.22, -1); seat(med, -1.22, 0.5); seat(capt, 0.62, -6.5, Math.PI);
    if (film.speaker === 'CPL') cpl.yaw -= 0.7; if (film.speaker === 'SGT') hero.yaw += 0.55; if (film.speaker === 'MED') med.yaw -= 0.25; for (const s of film.cast) s.look = film.speaker === s.who ? 0.03 + 0.05 * Math.sin(film.T * 6.5) : 0;
    me.toWorld(c[0] + wob(t, 0.008), c[1] + wob(t, 0.006, 2), c[2], V); me.toWorld(l[0], l[1], l[2], T); aim(V.x, V.y, V.z, T.x, T.y, T.z, fov, dt, me.g.rotation.z + roll); };
  const L = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
  return [
    { dur: 10, start() { base.start.call(base); chapter('Low orbit', 'M02'); slug('orbit', 5); }, update(t, dt) { const k = smooth(0, 10, t); inside(t, dt, L([1.45, 1.9, -6.35], [0.62, 1.78, -5.9], k), L([-0.5, 1.45, 0], [-0.2, 1.5, 1], k), 56); } },
    { dur: 6.5, update(t, dt) { T0 = 10; inside(t, dt, [-0.56, 1.63, -2.75 + t * 0.03], [-0.6, 1.58, -1], 44); } },
    { dur: 5.6, update(t, dt) { T0 = 16; inside(t, dt, [-0.5, 1.6, -2.05], [-1.12, 1.6, -1], 40, 0.02); } },
    { dur: 3, update(t, dt) { T0 = 20; inside(t, dt, [-0.42, 1.68, -0.72], [-1.16, 1.6, 0.5], 42, -0.02); } },
    { dur: 11, update(t, dt) { T0 = 24; inside(t, dt, [0.62, 1.62, -4.7 + 0.5 * smooth(0, 11, t)], [0.62, 1.56, -6.5], 42); } },
  ].map((s, k) => wire('orbit', k, s, { scene: 'orbit' }));
}

// Semua adegan sebelum pasukan lepas ke pantai
export function openingShots() {
  // Lontaran pertama menunggu aba-aba "Release", berapa pun panjang rekaman hitungan mundurnya
  const I = introShots(), drop = I[1], fall = drop.update; let m = 0, go = false; drop.dur += 1.9; drop.update = function (t, dt) { if (t < 0.05) { m = 0; go = false; } go ||= t > 8 || (cur && cur.text.startsWith('Release')); m += dt * (go ? 1 : clamp((2.66 - m) / 1.4)); fall.call(this, m, dt); };
  const music = { 1: ['The drop', 'M03'], 3: ['Nobody move', 'M04'], 4: ['Nobody move', 'M05'], 5: ['The beach', 'M06'] };
  return [...prolog(), ...orbit(I[0]), ...I.slice(1).map((s, n) => wire('intro', n + 1, s, { scene: n < 2 ? 'drop' : 'beach', start() { const m = music[n + 1]; if (m) chapter(...m); if (n === 0) HUD.fade(0, '#000', 0.3); if (n === 2) after(4, () => slug('beach', 4.5)); } }))];
}

// Rudal dari orbit. Gambar terakhir diganti: regu HAMMER terlihat untuk pertama kali
export function filmOrbital(shots) {
  chapter('Three arrows', 'M07'); hushTalk(); return shots.map((s, k) => wire('orbital', k, s, k < 5 ? {} : { dur: 9, start() { const q = squads[0]; this.c = around(q.c, 5.2, 1.3, q.c.yaw + Math.PI - 0.5); }, update(t, dt) { const q = squads[0].c, k = smooth(0, 13, t), a = this.c + 0.35 * k, r = lerp(5.4, 3.3, k); squads[0].m.forEach((m) => { m.look = 0.05; }); const x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; G.shake = Math.min(G.shake, 0.12); aim(x, groundY(x, z) + lerp(1.75, 1.35, k), z, q.x, q.y + lerp(1.3, 0.75, k), q.z, 46, dt, 0.01); } }));
}
export function filmFall(shots, i) { hushTalk(); chapter(['WOTAN', 'FAFNIR', 'NIDHÖGG'][i] + ' falls', 'M13'); HUD.fade(0, '#000', 0.2); return shots.map((s, k) => wire('fall' + i, k, s, i === 2 && k === 2 ? { start() { chapter('He would not let go', 'M19'); } } : {})); }
export function filmStorm(shots) { return shots.map((s, k) => wire('storm', k, s, { scene: 'storm', start() { if (k) return; film.staged = true; chapter('Rifles', 'M20'); slug('storm', 5); } })); }

/* ---------- Penutup dan daftar nama ---------- */
export function endingShots(E, finish) {
  const [e0] = E, away = () => { for (const b of W.banners) b.visible = false; }; let A0, B0;
  const stand = (s, x, z, yaw, crouch = 0) => { Object.assign(s, { x, z, y: groundY(x, z), yaw, crouch, run: 0, hidden: false, st: 'cast', dead: 0, alive: true, carry: 0, aim: 0, sh: 0, up: 0 }); };
  // Orang-orang di sekitar kamera disingkirkan supaya gambarnya bersih
  const room = (x, z, r) => { for (const s of army) if (!s.hidden && Math.hypot(s.x - x, s.z - z) < r) { const a = Math.atan2(s.x - x, s.z - z); s.x = x + Math.sin(a) * (r + rand(3)); s.z = z + Math.cos(a) * (r + rand(3)); s.y = groundY(s.x, s.z); } };
  const list = [
    { ...e0, dur: 7.5, at: [], start() { endStorm(); film.staged = false; for (const s of film.cast) { s.gun = 0; s.hidden = true; } chapter('Dawn', 'M17'); e0.start.call(this); away(); }, update(t, dt) { e0.update.call(this, Math.min(9, t), dt); for (const s of film.cast) s.hidden = true; } },
    { dur: 8, start() { [A0, B0] = clearing(-6, wallZ + 112, 7); room(A0, B0, 6.5); }, update(t, dt) { stand(hero, A0, B0, 0.25); hero.look = lerp(-0.25, 0.22, smooth(0.5, 4, t)); const k = smooth(0, 9, t), a = 0.25 + Math.PI + lerp(0.75, 0.5, k), r = lerp(3.1, 2.2, k), x = A0 + Math.sin(a) * r, z = B0 + Math.cos(a) * r; aim(x, groundY(x, z) + 1.55, z, A0 + 0.25, hero.y + 1.6, B0, 34, dt, wob(t, 0.004)); } },
    { dur: 16.5, start() { [A0, B0] = clearing(16, wallZ + 124, 8); room(A0, B0, 7.5); const q = squads[2], four = this.four = ['GATOT', 'RUSDI', 'AIMAR', 'AMBA'].map((w) => q.mate(w)).filter(Boolean); film.pose = () => { const t = this.t || 0; four.forEach((m, n) => { const a = -0.9 + n * 0.62; stand(m, A0 + Math.sin(a) * 1.7, B0 - Math.cos(a) * 1.7 + 0.8, Math.PI + a * 0.7, 1); m.look = 0.12; }); four[2].look = lerp(0, 0.32, smooth(4.5, 8, t)); four[1].yaw -= 0.8 * smooth(12, 13.4, t); four[0].look = lerp(0.12, 0.34, smooth(10.4, 11.6, t)); stand(med, A0 + 1.5, B0 + 1.5, 0.35); med.look = 0.15; if (t > 10) med.hidden = true; }; },
      update(t, dt) { this.t = t; const [G0, R0, m] = this.four, k = smooth(3.5, 9.5, t), p = smooth(10, 12, t), x = lerp(lerp(A0 - 3.2, A0 - 0.3, k), A0 + 0.5, p), z = lerp(lerp(B0 + 3.4, B0 + 1.5, k), B0 + 2.3, p); aim(x, groundY(x, z) + lerp(1.7, 1.25, k), z, lerp(lerp(A0 + 0.4, m.x, k), (G0.x + R0.x) / 2, p), lerp(m.y + 1, m.y + 1.18, k), lerp(lerp(B0 - 0.6, m.z, k), (G0.z + R0.z) / 2, p), lerp(lerp(46, 34, k), 38, p), dt, wob(t, 0.004)); }, end() { film.pose = null; med.hidden = true; for (const m of this.four) m.hidden = true; } },
    { dur: 15, start() { cue('M18', 4); for (const s of film.cast) s.hidden = true; for (const s of army) if (s.alive) { s.st = 'watch'; s.wave = 0; } }, update(t, dt) { const k = smooth(0, 16, t); aim(lerp(56, 78, k), lerp(24, 54, k), lerp(-168, -122, k) - FAR, 0, 8, wallZ + 10, 46, dt); } },
    { dur: 9, start() { HUD.fade(0.0, '#000', 0.1); ships.forEach((s) => (s.g.visible = true)); setLoop('sea', 0.4, 1); setLoop('wind', 0.2, 1); W.rain.value = 0.12; }, at: [[8.4, () => HUD.fade(1, '#000', 2.2)]], update(t, dt) { const k = t / 10, x = lerp(-30, -22, k), z = lerp(150, 154, k); U.uFogA.value = 0.009; aim(x, groundY(x, z) + 1.3, z, 10, 3.5, 205, 50, dt); } },
  ].map((s, k) => wire('end', k, s, { scene: 'dawn' }));
  let el, H = 0; const DUR = 34;
  return [...list, { dur: DUR, scene: 'credits', start() { chapter('Credits'); HUD.fade(1, '#000', 0.6); el = $('credits'); el.innerHTML = ''; const lost = Math.max(0, waves.deployed - ctx.alive()); for (const [role, name, big] of CREDITS) { const p = document.createElement('p'); p.className = ['', 'big', 'gap'][big || 0]; if (role) { const i = document.createElement('i'); i.textContent = role; p.append(i); } const b = document.createElement('b'); b.textContent = name.replace('{SGT}', sergeant()).replace('{LOST}', lost); p.append(b); el.append(p); } H = el.offsetHeight; },
    update(t, dt) { const c = G.camera.position; aim(c.x, c.y, c.z, 10, 3.5, 205, 50, dt); el.style.transform = `translate(-50%, ${lerp(VIEW.h, -H - 40, clamp((t - 1.2) / (DUR - 3)))}px)`; }, end() { finish(); } }];
}

/* ---------- Tokoh yang berjalan sendiri ---------- */
let act = { ph: '' }, cam = null;
const near2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Tempat Sergeant, Captain, dan Ryan terhadap koper: [ke kanan, ke depan] dalam meter. Batu di jalur menara 2 dan 3 selalu di sebelah kiri,
// jadi di sana sisi kiri dan depan dikosongkan. BESIDE dipakai saat Hendra dan Bunda Rahma datang menolong Rusdi di sisi kanan
const PLACE = { cover: [[2.2, -1], [-2.2, -0.8], [0.4, -2.8]], move: [[2.4, 0.4], [-2.4, 1.2], [0, -3.9]], toplant: [[1, -2.4], [-1, -2.4], [0, -3.6]], plant: [[1.9, -2.3], [-1.9, -2.3], [0, -3.4]], jam: [[1.9, -2.3], [-1.9, -2.3], [0, -3.4]] };
const TRAIL = [[2.4, 0.8], [-2.2, -3.2], [0.8, -4.2]], BESIDE = [[2.3, 1.5], [-1.9, -2.4], [-0.7, -3.8]], LAST = [[1, -2.3], [-1, -2.3], [0, -3.5]], HOME = [[1, -0.4], [-1, -0.4], [0, 0.9]]; // LAST: di belakang koper, supaya dinding shield bisa lewat di kiri dan kanan
function places(q) {
  const cover = q.i === 2 && q.node === 1 ? BESIDE : q.node === q.route.length - 1 ? LAST : PLACE.cover; if (q.st === 'cover') return cover; if (q.st !== 'move') return PLACE[q.st]; const M = q.i ? TRAIL : PLACE.move, k = smooth(8, 1.5, q.goal - q.c.rs); return M.map((m, n) => { const [l, f] = cover[n], tight = Math.abs(l) > 1.8 && f > -2 && [0, 0.33, 0.66, 1].some((e) => q.rail.room(lerp(q.c.rs, q.goal, e) + f, l) < 1.75); return [lerp(m[0], tight ? l * 0.4 : l, k), lerp(m[1], tight ? -2.7 : f, k)]; }); // menjelang batu mereka sudah merapat ke tempat berlindung
}
// Meletakkan ketiganya langsung di tempatnya, dipakai saat potongan waktu
function gather(q) { const S = places(q); if (S) [hero, capt, cpl].forEach((s, k) => seat(q.rail, s, q.c.rs + S[k][1], S[k][0])); player.x = hero.x; player.z = hero.z; }
function gatherAt(R, s) { seat(R, hero, s, 0.2); seat(R, capt, s + 2.6, -1.8); seat(R, cpl, s - 1.7, 1.8); player.x = hero.x; player.z = hero.z; }
export function filmBegin(c) { // pasukan baru saja dilepas ke pantai
  ctx = c; Object.assign(hero, { x: player.x, z: player.z, y: player.y, yaw: 0.16 }); Object.assign(capt, { x: player.x - 2.2, z: player.z - 2.4, y: player.y, yaw: 0.1 }); Object.assign(cpl, { x: player.x + 2.4, z: player.z + 1.8, y: player.y, yaw: 0.2 }); for (const s of [hero, capt, cpl]) Object.assign(s, { st: 'cast', hidden: false, crouch: 0 });
  const R = A.rail[0]; gatherAt(R, R.project(player.x, player.z).s); for (const s of [hero, capt, cpl]) s.crouch = 0; act = { ph: 'run', t: 0 }; mark('beach');
}
// Berjalan ke tempat yang sudah ditentukan di jalur. Saat shield menyala mereka berlutut di tempat, kecuali pada lari terakhir
function go(s, R, ts, tl, dt, o = {}) {
  s.up = Math.max(0, (s.up || 0) - dt); s.hit = Math.max(0, s.hit - dt * 4); s.sh = damp(s.sh, s.up > 0 && s.crouch > 0.55 ? 1 : 0, 14, dt); s.se = s.up > 0 ? Math.max(0.2, s.se - dt / 5) : Math.min(1, s.se + dt / 6);
  if (s.up > 0 && !o.low) { s.rv = 0; s.run = damp(s.run, 0, 10, dt); s.crouch = damp(s.crouch, 1, 10, dt); } else ride(R, s, ts, tl, dt, { sit: 1, ...o }); s.y = damp(s.y, groundY(s.x, s.z), 14, dt); return Math.abs(s.rs - ts) < 0.5;
}
const atRest = (q) => q && q.spawned && q.st === 'cover';
// Dipanggil menggantikan updatePlayer: Sergeant, Captain, dan Corporal mengikuti cerita, lalu posisi pemain menyalin Sergeant
export function filmDrive(dt) {
  const st = ctx.stage(), q = squads[st.i], c = q.c, t = turrets[st.i]; P.scanT += dt; P.scanCd = Math.max(0, P.scanCd - dt); U.uScan.value.z = P.scanT * 85; U.uScan.value.w = Math.max(0, 1 - P.scanT / 2.4);
  const R = q.rail, all3 = [hero, capt, cpl], face = (s) => yawTo(t.x - s.x, t.z - s.z); if (Math.hypot(player.x - hero.x, player.z - hero.z) > 0.6) { hero.x = player.x; hero.z = player.z; board(R, hero); } for (const s of all3) s.hidden = false; med.hidden = true; act.t += dt;
  const ox = hero.x, oz = hero.z, duckNow = st.met && q.duck > 0;
  if (!st.met) {
    if (st.i === 0 && !st.orb && (act.ph === 'run' || act.ph === 'rock')) { // berlindung berjajar di balik batu pertama, bicara, lalu berangkat lagi
      const far = 1.6 * smooth(3, 12, R.rock - hero.rs), ok = go(hero, R, R.rock, 0, dt, { yaw: face(hero), max: 6.6 }); go(capt, R, R.rock + 1.9, -0.2 - far, dt, { yaw: face(capt), max: 6.9 }); go(cpl, R, R.rock - 1.9, 0.2 + far, dt, { yaw: face(cpl), max: 6.6 });
      if (act.ph === 'run' && (ok || act.t > 16)) { act.ph = 'rock'; act.t = 0; for (const s of all3) s.up = 1.6; beat('rock'); } if (act.ph === 'rock' && act.t > 2 && !talking()) { act.ph = 'go'; act.t = 0; }
    } else { // lari ke HAMMER: Captain di depan kiri, Ryan di kanan, lalu merapat ke tempat berlindung
      if (st.i === 0 && st.orb && act.ph !== 'to') { act.ph = 'to'; act.t = 0; chapter('Six hundred meters', 'M08'); beat('to'); }
      const S0 = R.stops[0], C = PLACE.cover, left = S0 - hero.rs, k = smooth(15, 5, left), v = st.i === 0 && st.orb && talking() && left < 60 ? 5 : 6.7; go(hero, R, S0 + C[0][1], lerp(0, C[0][0], k), dt, { c, max: v, yaw: face(hero) });
      go(capt, R, Math.min(hero.rs + 2.6, S0 + C[1][1]), lerp(-2.3, C[1][0], k), dt, { c, v: capt.rs < S0 - 4 ? hero.rv : 0, max: v + 0.8, yaw: face(capt) }); go(cpl, R, Math.min(hero.rs - 1.7, S0 + C[2][1]), lerp(2.1, C[2][0], k), dt, { c, v: cpl.rs < S0 - 5 ? hero.rv : 0, max: v + 0.8, yaw: face(cpl) });
    }
  } else {
    const low = q.st === 'toplant' ? 1 : 0, S = places(q); if (duckNow) for (const s of all3) if (s.up <= 0) s.up = q.duck;
    if (S) all3.forEach((s, k) => {
      const fell = q.drag && k ? q.m[k + 1] : null; if (low && (((film.T + k * 1.7) / 2.6) | 0) % 3 === 0) s.up = 0.2; if (q.drag && low && !k) s.up = 0.3; // saat koper diseret, Sergeant di depan dengan shield dan dua lainnya menolong yang terpental
      if (fell) { const p = R.project(fell.x, fell.z); return go(s, R, p.s + 0.4, p.l + (p.l > 0 ? -1.05 : 1.05), dt, { max: 5, low, back: true, yaw: yawTo(fell.x - s.x, fell.z - s.z) }); }
      const [l, f] = q.drag && low ? [-2.2, 2] : S[k]; go(s, R, c.rs + f, l, dt, { c, v: c.rv, back: q.st === 'cover', max: low ? 4.2 : 6.8, low, yaw: q.st === 'cover' ? face(s) : c.yaw });
    });
    else all3.forEach((s, k) => go(s, R, R.stops[q.home] + HOME[k][1], HOME[k][0], dt, { max: 7, back: true, yaw: face(s) }));
    lead(st, q, dt);
  }
  if ((act.foot = (act.foot || 0) + Math.min(1, Math.hypot(hero.x - ox, hero.z - oz))) > 1.9) { act.foot = 0; SFX.step(true); }
  player.vx = (hero.x - ox) / Math.max(dt, 1e-3); player.vz = (hero.z - oz) / Math.max(dt, 1e-3); player.x = hero.x; player.z = hero.z; player.y = hero.y; player.crouch = hero.crouch > 0.5; player.eye = 1.68 - 0.66 * hero.crouch; P.yaw = hero.yaw; P.pitch = 0; P.k = hero.sh; P.on = false; P.e = 1; HUD.pain = 0;
}
// Urutan pengawalan: bicara dulu di balik batu, baru lari ke batu berikutnya
function lead(st, q, dt) {
  if (q.st !== 'cover' || q.lock) { act.ready = 0; return; } const key = `${st.i}-${q.node}`; if (near2(hero, q.c) > 9 || q.m.some((m) => m.alive && m.dead > 0.1)) { if ((act.late = (act.late || 0) + dt) < 8) return; } act.late = 0;
  if (act.at !== key) { act.at = key; act.ready = 0; if (q.node) { if (key === '2-2') chapter('Thursday', 'M15'); if (key === '2-3') cue('M16', 5); beat('rest' + key); } } act.ready += dt; if (act.ready < 1.3 || talking()) return;
  if (!st.scanned && q.node >= st.scanAt) { if (!act.scan) { act.scan = true; act.ready = 0.6; ctx.scan(); after(0.9, () => { beat('scan'); want('loom'); }); } return; }
  act.ready = 0; ctx.order();
}
/* Potongan waktu di menara kedua: layar gelap sekejap, lalu regu sudah hampir sampai di batu berikutnya */
function jump(q) { if (q.stall > 0) return after(0.8, () => jump(q)); if (q.st !== 'move') return; HUD.fade(1, '#000', 0.22); after(0.34, () => { if (q.st === 'move' && q.path.length) { if (q.goal - q.c.rs > 11) { q.snap(q.goal - 8, 3); q.path = [q.path[q.path.length - 1]]; gather(q); } } cam = null; HUD.fade(0, '#000', 0.4); }); }

/* ---------- Kejadian dari permainan ---------- */
export function filmStage(i) { act.at = ''; act.ready = 0; if (i) { gatherAt(A.rail[i], 4); cam = null; after(1.2, () => slug('reach' + i, 4.5)); chapter(i === 1 ? 'One good hand' : 'The last tower', i === 1 ? 'M14' : 'M09'); beat('reach' + i); } }
export function filmMeet(i) { if (i === 0) { chapter('Four pairs of hands', 'M08'); hushTalk(); slug('meet', 4.5); } beat(i ? 'meet' + i : 'meet'); act.at = i + '-0'; act.ready = 0; cam = null; }
export function filmEvent(ev, q, m) {
  const i = q.i, who = (w, to) => want('talk', { who: q.mate(w), to: q.mate(to) || hero });
  if (ev === 'order') {
    if (q.st === 'toplant') { chapter(i === 2 ? 'One more' : 'The wall we are', i === 2 ? 'M16' : 'M11'); beat('last' + i); want('front'); }
    else { if (i === 0 && q.node === 1) { chapter('Carry', 'M09'); after(1.7, () => { beat('crash'); want('crash'); }); } if (i === 1 && q.node > 1) after(6.4, () => jump(q)); want('front'); }
  }
  if (ev === 'duck') { want('shields'); slow(0.45, 1.1); } if (ev === 'plant') { hushTalk(); chapter('Fifteen seconds', 'M12'); beat('plant' + i); want('case'); }
  if (ev === 'retreat') { beat('retreat' + i); if (i < 2) cue('M11', 0.8); want(i === 2 ? 'alone' : 'bomb'); }
  if (ev === 'rotate' && q.st === 'toplant' && i === 0) { const n = act.sw = (act.sw || 0) + 1, L = BEATS.swap[n - 1]; if (L) { mark('swap' + n); say(L[0]); want(n % 2 ? 'shields' : 'track'); } }
  // Tangan Rusdi, lalu Hendra
  if (ev === 'hurt') { beat('hurt1'); slow(0.3, 1.5); who('RUSDI', 'GATOT'); } if (ev === 'shot') { beat('shot2'); slow(0.25, 1.7); who('RUSDI', 'GATOT'); } if (ev === 'swap') beat('join2');
  if (ev === 'slip') { const n = act.slip = (act.slip || 0) + 1, L = BEATS.slip[n - 1]; if (L) { mark('slip' + n); say(L[0]); } want('case'); }
  if (ev === 'beam') { beat('beam2'); want('blast'); } if (ev === 'thrown') { beat('thrown2'); slow(0.22, 2.4); want('blast'); } if (ev === 'stumble') { beat('stumble2'); slow(0.5, 1); want('haul'); }
  if (ev === 'up') { if (m === 'hurt') { after(0.5, () => beat('go1')); after(6.2, () => jump(q)); want('boots'); } if (m === 'thrown') { chapter('Two of us', 'M21'); beat('drag2'); want('haul'); } if (m === 'stumble') want('trail'); }
  if (ev === 'jam') { hushTalk(); chapter('Somebody has to hold it', 'M19'); beat('jam2'); who('HENDRA', 'GATOT'); } if (ev === 'count' && m === 9) { beat('stay2'); want('alone'); }
}
export function filmDown(k) { if (k === 0) { chapter('Bunda', ''); cue('M10', 1.2); HUD.card(); hushTalk(); } if (k < 3) beat('down' + k); else { cue('M09', 4); beat('risen'); cam = null; } }
let sl = null; function slow(v, sec) { sl = { v, t: sec }; }

/* ---------- Sutradara kamera ---------- */
// Kaki menara tidak ikut dihitung losClear, jadi diperiksa dengan sinar dari orangnya ke kamera
const ray = new THREE.Raycaster(), RA = new THREE.Vector3(), RB = new THREE.Vector3();
function towered(ax, ay, az, bx, by, bz) { const t = turrets[ctx.stage().i]; if (!t.collar || Math.hypot(bx - t.x, bz - t.z) > 26) return false; RA.set(ax, ay, az); RB.set(bx, by, bz).sub(RA); ray.far = RB.length() + 0.5; ray.set(RA, RB.normalize()); t.collar.updateMatrixWorld(); return ray.intersectObject(t.collar, false).length > 0; }
// Titik kamera sah kalau tidak di dalam batu, tanah, atau pesawat
function open(x, y, z, r = 0.6) { if (y < groundY(x, z) + 0.2 || Math.abs(x) > 162 || relief.some((s) => s.st !== 'off' && Math.hypot(s.x - x, s.z - z) < 8 && Math.abs(s.g.position.y - y) < 7)) return false; const p = { x, z }; pushOut(p, r, y - 0.3); return Math.hypot(p.x - x, p.z - z) < 0.02; }
const team = (q) => [...q.m, ...q.extra.map((e) => e.s)];
const crowd = (x, z, r) => army.some((s) => !s.hidden && s.dead < 0.5 && Math.hypot(s.x - x, s.z - z) < r) || squads.some((q) => team(q).some((s) => !s.hidden && Math.hypot(s.x - x, s.z - z) < r));
const headY = (s) => s.y + 1.66 - 0.5 * s.crouch;
// Arah di sekeliling titik c yang pandangannya bersih, dimulai dari a0
function around(c, r, h, a0) { for (let k = 0; k < 24; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, y = groundY(x, z) + h; if (open(x, y, z) && losClear(x, y, z, c.x, groundY(c.x, c.z) + 1.1, c.z)) return a; } return null; }
const body = (w) => { const st = ctx.stage(); return w === 'SGT' ? hero : w === 'CAPT' ? capt : w === 'CPL' ? cpl : st.met ? squads[st.i].mate(w) : null; };
const F = { x: 0, y: 0, z: 0, yaw: 0 }, O = {}; let recent = [], wish = null;
// Posisi relatif ke pusat adegan: maju, kanan, tinggi kamera; lalu titik pandang maju, kanan, tinggi
function rel(f, r, h, lf, lr, lh, fov, roll = 0) { const s = Math.sin(F.yaw), c = Math.cos(F.yaw); O.x = F.x - s * f + c * r; O.z = F.z - c * f - s * r; O.y = Math.max(F.y + h, groundY(O.x, O.z) + Math.min(h, 0.5)); O.tx = F.x - s * lf + c * lr; O.tz = F.z - c * lf - s * lr; O.ty = F.y + lh; O.fov = fov; O.roll = roll; }
const put = (x, y, z, tx, ty, tz, fov, roll = 0) => Object.assign(O, { x, y, z, tx, ty, tz, fov, roll });
const SHOT = {
  follow: { d: [4.2, 6.4], f: (a) => rel(-6.4 + a.k, 1.7 * a.s, 1.7 + 0.4 * a.k, 14, -a.s, 5.2, 56) },
  front: { d: [3.6, 5.6], f: (a) => rel(6.6 - 0.9 * a.k, 1.9 * a.s, 1.1, 0, 0.2 * a.s, 1.1, 36) },
  track: { d: [3.8, 6], f: (a) => rel(1.6 + 1.4 * a.k, 4.7 * a.s, 1.1, 0.5, 0, 1, 44) },
  boots: { d: [2.2, 3.2], f: (a) => rel(1.3, 2.7 * a.s, 0.32, -0.6, 0, 0.62, 44, 0.03 * a.s) },
  crane: { d: [5, 7.5], f: (a) => rel(-7 - 3 * a.k, 3 * a.s, lerp(1.4, 8.5, a.k), 10, 0, 1, 54) },
  wide: { d: [4, 6], f: (a) => rel(-6 + 6 * a.k, 18 * a.s, 6.5, 4, 0, 1.6, 40) },
  loom: { d: [3.4, 5], f: (a) => rel(-4.4 + 0.5 * a.k, 1.5 * a.s, 0.6, 30, 0, lerp(9, 18, a.k), 58) },
  shields: { d: [2.6, 3.6], f: (a) => rel(5.2 - 0.9 * a.k, 2.6 * a.s, 0.75, 0, 0, 1, 42, 0.03 * a.s) },
  // Kamera diam di tanah, rombongan berlari melewatinya
  pass: { d: [2.8, 4.4], at(a) { const v = a.v || 5; rel(v * 1.9, 2.1 * a.s, 0.4, 0, 0, 1, 50); a.p = { ...O }; }, f: (a) => put(a.p.x, a.p.y, a.p.z, F.x, F.y + 0.95, F.z, 50, 0.02) },
  // Dari kepala menara, melihat ke bawah
  head: { d: [2.4, 3.4], at(a) { const t = turrets[ctx.stage().i], e = t.eye(V); a.p = { x: e.x, y: e.y - 3, z: e.z }; if (!t.active || Math.hypot(e.x - F.x, e.z - F.z) > 74) return false; }, free: true, f: (a) => put(a.p.x, a.p.y, a.p.z, F.x, F.y, F.z, 30 - 3 * a.k, 0.06) },
  // Koper dan tangan-tangan di sekitarnya
  case: { d: [3, 4.6], at(a) { if (!ctx.stage().met) return false; const c = squads[ctx.stage().i].c; a.c = c; a.a = around(c, 2.5, 0.95, c.yaw + 2.3 * a.s); return a.a !== null; }, f: (a) => { const r = 2.6 - 0.35 * a.k, x = a.c.x + Math.sin(a.a + 0.12 * a.k) * r, z = a.c.z + Math.cos(a.a + 0.12 * a.k) * r; put(x, groundY(x, z) + 0.95, z, a.c.x, a.c.y + 0.55, a.c.z, 42); } },
  // Bom sendirian di kaki menara
  bomb: { d: [2.2, 2.2], at(a) { const c = squads[ctx.stage().i].c; a.a = around(c, 3, 0.6, c.yaw + Math.PI + 0.5 * a.s); a.c = c; return a.a !== null; }, f: (a) => { const x = a.c.x + Math.sin(a.a) * (3 - 0.5 * a.k), z = a.c.z + Math.cos(a.a) * (3 - 0.5 * a.k); put(x, groundY(x, z) + 0.6, z, a.c.x, a.c.y + 0.5, a.c.z, 40, 0.04); } },
  // Gambar melingkar pelan mengelilingi kelompok yang berlindung
  group: { d: [5, 8], at(a) { a.a = around(F, 6, 1.9, F.yaw + Math.PI + 0.9 * a.s); return a.a !== null; }, f: (a) => { const g = a.a + 0.16 * a.k * a.s, r = 6 - 0.8 * a.k, x = F.x + Math.sin(g) * r, z = F.z + Math.cos(g) * r; put(x, groundY(x, z) + 1.9, z, F.x, F.y + 0.85, F.z, 44); } },
  // Pembicara dari balik bahu pendengar
  talk: { d: [9, 14], at(a) {
    const s = a.who; if (!s || s.hidden || s.dead > 0.1) return false; const st = ctx.stage(), q = squads[st.i], l = a.to && a.to !== s ? a.to : hero !== s ? hero : capt, b = (q.st === 'plant' || q.st === 'jam') && st.met ? s.yaw + Math.PI : Math.atan2(l.x - s.x, l.z - s.z), folk = [hero, capt, cpl, ...team(q), ...army];
    for (const r of [2.25, 1.75, 2.9]) for (const o of [0.5, -0.5, 0.8, -0.8, 0.25, -0.25, 1.1, -1.1, 1.35, -1.35]) {
      const g = b + o * a.s, x = s.x + Math.sin(g) * r, z = s.z + Math.cos(g) * r, y = headY(s) + 0.1; if (!open(x, y, z, 0.35) || !losClear(x, y, z, s.x, headY(s), s.z) || towered(s.x, headY(s), s.z, x, y, z)) continue;
      if (folk.some((m) => m !== s && !m.hidden && Math.abs(m.x - x) < 4 && Math.abs(m.z - z) < 4 && (Math.hypot(m.x - x, m.z - z) < 0.95 || blocks(m, x, z, s)))) continue; a.a = g; a.r = r; return true;
    } return false; }, f: (a) => { const s = a.who, r = a.r - 0.22 * Math.min(1, a.t / 6), x = s.x + Math.sin(a.a) * r, z = s.z + Math.cos(a.a) * r, h = headY(s), o = 0.2 * a.s; put(x, h + 0.1, z, s.x + Math.cos(a.a) * o, h - 0.06, s.z - Math.sin(a.a) * o, 36); } },
  // Koper yang diseret dua orang: rendah di depan mereka, lalu dari belakang dengan menara di atasnya
  haul: { d: [4.4, 6.6], at(a) { return a.s > 0 && squads[ctx.stage().i].drag > 0; }, f: (a) => rel(3.9 - 0.7 * a.k, 2.9, 0.7, 0.7, 0, 0.8, 42) },
  trail: { d: [4, 6], at() { return squads[ctx.stage().i].drag > 0; }, f: (a) => rel(-4.6 + 0.6 * a.k, 1 * a.s, 0.55, 12, 0, lerp(2.4, 7, a.k), 54) },
  // Sinar besar datang dari belakang koper dan melempar dua orang
  blast: { d: [4.6, 5.2], f: (a) => rel(2.6 + 0.8 * a.k, 6.4 * a.s, 1.2, -3.4, 0, 1.5 + 0.5 * a.k, 60) },
  // Hendra sendirian di kaki menara: mulai jauh dengan menara di atasnya, berakhir di wajahnya
  alone: { d: [7, 9.5], at(a) { const q = squads[ctx.stage().i], s = q.mate('HENDRA'), t = turrets[q.i]; if (!s || s.hidden) return false; a.c = s; a.a = around(s, 6, 0.9, Math.atan2(s.x - t.x, s.z - t.z) + 0.5 * a.s); return a.a !== null; }, f: (a) => { const s = a.c, u = a.near ? 0.72 + 0.28 * a.k : a.k, r = lerp(6.4, 2, u), x = s.x + Math.sin(a.a) * r, z = s.z + Math.cos(a.a) * r; put(x, groundY(x, z) + lerp(0.8, 1.2, u), z, s.x, headY(s) + lerp(1.5, -0.05, u), s.z, lerp(56, 32, u)); } },
  // Prajurit yang nekat menembaki menara: dari samping supaya pelurunya melintasi layar, atau dari depan moncong senapannya
  defy: { d: [3.4, 4.6], at(a) {
    const L = defy.on.filter((s) => s.ph === 'fire' && s.alive && s.heat < 4).sort((p, q) => near2(p, F) - near2(q, F)); for (const s of L) {
      if (near2(s, F) > 60) return false; const side = Math.random() < 0.5; for (const b of [side, !side]) for (const o of b ? [1.05, 1.3, 0.8, 1.5] : [0.55, 0.8, 0.3, 1]) { const g = s.yaw + (b ? o * a.s : Math.PI - o * a.s), r = b ? 3.7 : 3.1, x = s.x + Math.sin(g) * r, z = s.z + Math.cos(g) * r, y = groundY(x, z) + 1; if (!open(x, y, z, 0.45) || crowd(x, z, 0.8) || army.some((m) => m !== s && !m.hidden && m.dead < 0.5 && near2(m, s) < 5 && blocks(m, x, z, s)) || !losClear(x, y, z, s.x, s.y + 1.2, s.z)) continue; Object.assign(a, { c: s, a: g, r, b, tx: s.x, tz: s.z, yaw: s.yaw }); s.left = Math.max(s.left, 5); return true; }
    } return false; },
    f: (a) => { const s = a.c, r = a.r - 0.4 * a.k, x = a.tx + Math.sin(a.a) * r, z = a.tz + Math.cos(a.a) * r, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw); if (a.b) put(x, groundY(x, z) + 0.95, z, a.tx + fx * 2.6, s.y + lerp(1.8, 2.3, a.k), a.tz + fz * 2.6, 54, 0.02 * a.s); else put(x, groundY(x, z) + 1.05, z, a.tx + fx * 0.5, s.y + 1.45, a.tz + fz * 0.5, 44, -0.03 * a.s); } },
  // Mereka yang sudah gugur
  fallen: { d: [2.8, 3.8], at(a) { let b = null, bd = 18; for (const s of army) if (s.dead >= 1 && !s.hidden && s.st === 'dead') { const d = Math.hypot(s.x - F.x, s.z - F.z); if (d > 4 && d < bd) { bd = d; b = s; } } if (!b) return false; a.b = b; a.a = around(b, 2.6, 0.7, Math.atan2(b.x - F.x, b.z - F.z)); return a.a !== null; }, f: (a) => { const r = 2.8 - 0.5 * a.k, x = a.b.x + Math.sin(a.a) * r, z = a.b.z + Math.cos(a.a) * r; put(x, groundY(x, z) + 0.7, z, a.b.x, a.b.y + 0.35, a.b.z, 44); } },
  // Pesawat bantuan yang datang atau jatuh
  ship: { d: [3.4, 5], free: true, at(a) { const s = relief.find((r) => (r.st === 'in' && r.t > r.dur * 0.35 && r.t < r.dur * 0.6) || (r.st === 'hit' && r.t < 0.5)); if (!s || Math.hypot(s.x - F.x, s.z - F.z) > 70) return false; for (const o of [0.5, -0.5, 1, -1, 1.5, -1.5]) { const x = s.x + Math.sin(o) * -24, z = s.z - Math.cos(o) * 24, y = groundY(x, z) + 1.3; if (open(x, y, z)) { a.p = { x, y, z }; a.o = s.g; return true; } } return false; }, f: (a) => { const g = a.o.position; put(a.p.x, a.p.y, a.p.z, g.x, g.y + 1.5, g.z, 50); } },
  crash: { d: [5.6, 5.6], free: true, at(a) { if (!wreck.g.visible) return false; const c = F; a.a = around(c, 7, 1.3, F.yaw + Math.PI - 0.5); if (a.a === null) return false; a.p = { x: c.x + Math.sin(a.a) * 7, z: c.z + Math.cos(a.a) * 7 }; }, f: (a) => { const g = wreck.g.position; put(a.p.x, groundY(a.p.x, a.p.z) + 1.3, a.p.z, g.x, g.y + 1, g.z, 58); } },
  // Sinar besar menyapu di depan
  beam: { d: [2.6, 3.2], free: true, at(a) { if (mega.st === 'idle' || Math.hypot(mega.x - F.x, mega.z - F.z) > 60) return false; const g = Math.atan2(F.x - mega.x, F.z - mega.z); a.a = around(F, 5, 1.4, g + 0.3 * a.s); return a.a !== null; }, f: (a) => { const x = F.x + Math.sin(a.a) * 5, z = F.z + Math.cos(a.a) * 5; put(x, groundY(x, z) + 1.4, z, lerp(F.x, mega.x, 0.6), F.y + 3.4, lerp(F.z, mega.z, 0.6), 62); } },
};
// Badan m menghalangi garis dari (x, z) ke kepala s
function blocks(m, x, z, s) { const dx = s.x - x, dz = s.z - z, L = dx * dx + dz * dz, t = ((m.x - x) * dx + (m.z - z) * dz) / L; return t > 0.08 && t < 0.85 && Math.hypot(x + dx * t - m.x, z + dz * t - m.z) < 0.44; }
const want = (n, o) => { wish = [n, o]; };
function focus(dt, snap) {
  const st = ctx.stage(), q = squads[st.i], c = st.met && q.st !== 'retreat' ? q.c : hero, tw = turrets[st.i], still = c === hero ? hero.run < 0.2 : ['cover', 'plant', 'jam'].includes(q.st), yaw = still ? yawTo(tw.x - c.x, tw.z - c.z) : c.yaw;
  if (snap) { Object.assign(F, { x: c.x, y: groundY(c.x, c.z), z: c.z, yaw }); F.of = c; return still; } if (F.of !== c) { cam = null; return focus(dt, true); }
  F.x = damp(F.x, c.x, 9, dt); F.z = damp(F.z, c.z, 9, dt); F.y = damp(F.y, groundY(c.x, c.z), 5, dt); F.yaw = angDamp(F.yaw, yaw, 1.7, dt); return still;
}
function menuNow(st, q, still) {
  if (!st.met) return still ? ['group', 'loom', 'fallen', 'defy'] : ['follow', 'front', 'track', 'pass', 'crane', 'wide', 'loom', 'boots', 'ship', 'fallen', 'ship', 'defy'];
  if (q.drag && q.st !== 'retreat') return q.st === 'toplant' ? ['haul', 'trail', 'boots', 'haul', 'loom'] : ['case', 'alone', 'loom', 'group'];
  return { cover: ['group', 'case', 'loom', 'fallen', 'group', 'defy'], move: ['front', 'track', 'follow', 'pass', 'boots', 'wide', 'crane', 'loom', 'ship', 'head', 'case', 'defy'], toplant: ['shields', 'follow', 'track', 'head', 'front', 'case', 'loom', 'crane'], plant: ['case', 'loom', 'group', 'case'], retreat: q.i === 2 && q.timer < 8 ? ['alone', 'group', 'loom', 'bomb'] : ['front', 'follow', 'pass', 'track'] }[q.st] || ['wide'];
}
function tryShot(n, o = {}) {
  const sh = SHOT[n]; for (const s of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
    const a = { n, s, t: 0, k: 0, v: Math.hypot(player.vx, player.vz), ...o }; if (sh.at && sh.at(a) === false) continue; sh.f(a); if (!sh.free) { if (!open(O.x, O.y, O.z, 0.45) || (n !== 'talk' && crowd(O.x, O.z, 1))) continue; const T0 = a.who || a.b || a.c || F, ty = a.b ? 0.4 : 1; if (!losClear(O.x, O.y, O.z, T0.x, groundY(T0.x, T0.z) + ty, T0.z) || towered(T0.x, groundY(T0.x, T0.z) + ty + 0.3, T0.z, O.x, O.y, O.z)) continue; }
    a.dur = rand(sh.d[0], sh.d[1]); a.bad = 0; cam = a; recent.unshift(n); recent.length = Math.min(4, recent.length); (film.cuts ||= {})[n] = ((film.cuts || {})[n] || 0) + 1; return true;
  } return false;
}
function cut(st, q, still) {
  focus(0, true); if (wish) { const [n, o] = wish; wish = null; if (tryShot(n, o)) return true; } const L = menuNow(st, q, still).filter((n) => !recent.slice(0, 3).includes(n)).sort(() => Math.random() - 0.5); for (const n of L) if (tryShot(n)) return true;
  for (const n of ['follow', 'crane', 'wide', 'group']) if (tryShot(n)) return true; cam = { n: 'high', s: 1, t: 0, k: 0, dur: 2.5, bad: 0 }; return true; // semua terhalang: naik ke atas
}
// Pergantian pembicara menentukan potongan gambar
function onLine(w, l) {
  if (l.o.shot === 'defy') { if (!defy.on.some((s) => s.ph === 'fire' && s.left > 2.5)) rouse(2, { sec: 8, near: 4, far: 45 }); const go2 = () => { if (cam && cam.n !== 'defy') want('defy'); }; go2(); after(1.3, go2); after(2.3, go2); return; }
  if (l.o.shot) { want(l.o.shot); return; }
  const s = body(w), st = ctx.stage(), q = squads[st.i], calm = st.met ? atRest(q) || ['plant', 'jam'].includes(q.st) || (q.stall > 0 && q.why !== 'slip' && !(q.why === 'thrown' && l.o.loud)) || (q.st === 'retreat' && q.i === 2) : act.ph === 'rock'; if (!calm) { if (s && st.met && !l.o.loud && q.st === 'move' && Math.random() < 0.5) want('front'); return; }
  if (!s) { if (cam && cam.n === 'talk' && cam.t > 2.4) want(w === 'VO' ? 'group' : 'talk', w === 'VO' ? undefined : { who: hero, to: capt }); return; }
  if (w === 'HENDRA' && q.st === 'retreat') { if (l.text.length < 6 || !cam || cam.n !== 'alone') want('alone', { near: l.text.length < 6 }); return; }
  if (cam && cam.n === 'talk' && l.dur < 1.55 && cam.t < 2.2 && cam.who !== s) return; // jawaban pendek: tetap di wajah yang mendengar
  if (cam && cam.n === 'talk' && cam.who === s) return; want('talk', { who: s, to: body(last) });
}
// Arah pandang dan gerak kecil orang yang sedang bicara
function pose(dt) {
  const st = ctx.stage(), q = squads[st.i], sp = film.speaker ? body(film.speaker) : null, calm = st.met ? q.st === 'cover' || ['hurt', 'shot'].includes(q.why) : act.ph === 'rock'; const L = [hero, capt, cpl, ...(st.met ? team(q) : [])];
  if (!calm) { for (const s of L) s.fy = undefined; return; } const li = body(last) || hero;
  for (const s of L) { if (!s.alive || s.run > 0.25 || s.up > 0) { s.fy = undefined; continue; } const to = s === sp ? (li !== s ? li : s === hero ? capt : hero) : sp, tw = turrets[st.i], y = to && near2(to, s) > 0.4 ? yawTo(to.x - s.x, to.z - s.z) : yawTo(tw.x - s.x, tw.z - s.z); s.fy = angDamp(s.fy ?? s.yaw, y, 4.2, dt); s.yaw = s.fy; s.look = s === sp ? 0.02 + 0.055 * Math.sin(film.T * 6.3) + 0.03 * Math.sin(film.T * 2.1) : damp(s.look, to ? 0 : 0.1, 4, dt); s.aim = damp(s.aim, s === sp ? 0.2 + 0.1 * Math.sin(film.T * 3.1) : 0, 4, dt); }
}
let sm = null;
function camera(dt, rdt) {
  const st = ctx.stage(), q = squads[st.i]; let still = focus(dt); if (cam) { cam.t += rdt; cam.k = smooth(0, cam.dur, cam.t); }
  const talkHold = cam && cam.n === 'talk' && !film.speaker && gap <= 0 && !Q.length, urgent = wish && (!cam || cam.t > 0.9); if (mega.st === 'fire' && act.beam !== mega.t && !(q.i === 2 && q.beam) && cam && cam.t > 1.4 && !['talk', 'crash', 'case'].includes(cam.n)) { act.beam = mega.t; want('beam'); } if (mega.st === 'idle') act.beam = null;
  let fresh = false; if (!cam || urgent || cam.t > cam.dur || cam.bad > 0.35 || (talkHold && cam.t > 1.6)) { cut(st, q, still); fresh = true; }
  const sh = SHOT[cam.n]; if (sh) sh.f(cam); else rel(-9, 2, 8, 6, 0, 1, 56);
  if (!sh || !sh.free) { const y = groundY(O.x, O.z) + 0.28; if (O.y < y) O.y = y; } // sudut kamera halus; saat ganti gambar langsung melompat
  if (fresh || !sm) sm = { ...O }; else for (const k of ['x', 'y', 'z']) { sm[k] = damp(sm[k], O[k], 10, dt); sm['t' + k] = damp(sm['t' + k], O['t' + k], 11, dt); } sm.fov = O.fov; sm.roll = O.roll;
  if (sh && !sh.free) { const T0 = cam.who || cam.b || cam.c || F; cam.bad = !open(sm.x, sm.y, sm.z, 0.12) || !losClear(sm.x, sm.y, sm.z, T0.x, groundY(T0.x, T0.z) + (cam.b ? 0.4 : 1.05), T0.z) || (cam.n !== 'pass' && (crowd(sm.x, sm.z, 0.75) || (cam.n === 'talk' && army.some((m) => !m.hidden && Math.abs(m.x - sm.x) < 3 && Math.abs(m.z - sm.z) < 3 && blocks(m, sm.x, sm.z, cam.who))))) || towered(T0.x, groundY(T0.x, T0.z) + 1.3, T0.z, sm.x, sm.y, sm.z) ? cam.bad + rdt : 0; }
  G.shake = Math.min(G.shake, cam.n === 'talk' ? 0.35 : 0.8); const h = film.T, w = cam.n === 'talk' ? 0.007 : 0.018; aim(sm.x + wob(h, w), sm.y + wob(h, w, 3), sm.z, sm.tx + wob(h, w * 1.6, 5), sm.ty + wob(h * 0.9, w * 1.6, 1), sm.tz, sm.fov, dt, (sm.roll || 0) + wob(h, 0.004, 2));
}
// Dipanggil setiap gambar, setelah semua prajurit bergerak
export function filmFrame(dt) {
  if (G.mode === 'play') { pose(dt); camera(dt, G.rdt); } else { sm = null; cam = null; if (G.mode === 'down') for (const s of film.cast) s.hidden = true; if (film.pose) film.pose(dt); }
}
// Tombol "Next scene": lompat ke titik cerita berikutnya tanpa merusak keadaan misi
export function filmNext(seq) {
  hushTalk(); HUD.card(); title(''); timers = []; sl = null; G.slow = 1; cam = null; HUD.fade(0, '#000', 0.4); film.pose = null;
  if (seq) { const now = seq.s[seq.i], sc = now.scene; let k = seq.i + 1; while (sc && k < seq.s.length && seq.s[k].scene === sc) k++; if (!sc || k >= seq.s.length) return seq.skip(); now.end && now.end(); seq.i = k - 1; return seq.next(); }
  if (G.mode !== 'play') return; const st = ctx.stage(), q = squads[st.i], R = q.rail;
  if (!st.met) { gatherAt(R, st.i === 0 && !st.orb ? R.crossing(95.4) : R.stops[0] - 7); return; } resetCloak(); if (q.st === 'plant') { q.plant = 1; return; } if (q.st === 'jam') { q.jam = 49; return; } if (q.st === 'retreat') { q.timer = 0.05; return; } q.stall = 0; q.why = '';
  if (q.st === 'toplant') { q.snap(R.len); q.path = [q.bombSpot()]; if (st.i === 2) { q.scatter(); } } else { const n = q.route.length - 1; if (q.st === 'cover' && q.node === n) return ctx.order(); q.snap(R.stops[Math.min(1, n)]); q.catchUp(); q.node = n; q.st = 'cover'; q.path = []; q.duck = 0; q.snap(R.stops[n]); q.goal = R.stops[n]; q.c.lift = 0; ctx.found(); act.scan = true; for (const k in BEATS) if (k.startsWith(`rest${st.i}-`) && k !== `rest${st.i}-${n}`) done.add(k); done.add('scan'); done.add('crash'); }
  q.m.forEach((m, k) => { if (m.off) return; const [x, z] = q.hold(k); Object.assign(m, { x, z, y: groundY(x, z), alive: true, dead: 0, hp: 100, st: 'sq' }); }); gather(q);
}
export function filmTick(rdt) {
  film.T += rdt; showGun(false); updateTalk(rdt); updateScore(); for (let k = 0; k < timers.length; k++) if (timers[k][0] <= film.T) { const [, f] = timers.splice(k--, 1)[0]; f(); }
  if (sl) { sl.t -= rdt; G.slow = lerp(1, sl.v, smooth(0, 0.35, sl.t)); if (sl.t <= 0) { sl = null; G.slow = 1; } }
}
export const filmEye = () => { const c = G.camera.position; G.camera.getWorldDirection(V); return { x: c.x, z: c.z, yaw: Math.atan2(-V.x, -V.z) }; };
export const filmState = () => ({ cam, act, Q, cur, sm, hero, capt, cpl, F });
