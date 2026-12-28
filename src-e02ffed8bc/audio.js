// Suara bawaan disintesis dengan WebAudio. Berkas di folder audio/ menggantikannya kalau namanya cocok (lihat DIRECTOR.md).
import * as THREE from 'three';
import { G, clamp, rand } from './env.js';

let ac, master, verb, noiseB, brownB, vox, tune, outG; const loops = {}, last = {}; let mus = null;
const F = new THREE.Vector3(), R = new THREE.Vector3();
export const audioState = { muted: false, muffled: 0, film: false, score: false, duck: 0 };
// Jalur keluaran untuk film: vox untuk dialog dan tune untuk musik. Keduanya tidak ikut teredam oleh muffle()
export const bus = () => ac ? { ac, master, verb, vox, tune, noiseB, brownB } : null;
// Berkas suara buatan sendiri: audio/music/M01.mp3, audio/voice/<kunci>.mp3, audio/sfx/<nama>.mp3
export const slots = { music: {}, voice: {}, sfx: {} };
export async function findSlots() { try { const r = await fetch('audio/files-e02ffed8bc.json'); if (r.ok) for (const p of await r.json()) { if (p.pack) { const get = openPack('audio/' + p.pack); for (const k of p.names) slots.sfx[k] = { get data() { return get(k); } }; continue; } const m = /^(music|voice|sfx)\/([\w-]+)\.\w+$/.exec(p); if (m) slots[m[1]][m[2]] = { url: 'audio/' + p, voice: m[1] === 'voice' }; } } catch { /* tanpa berkas: semua memakai suara sintetis */ } }
// Dialog dibuka pada 24 kHz, sama seperti rekamannya, supaya 238 kalimat tidak memakan memori ponsel
let low = null; const opener = (s) => { if (!s.voice) return ac; try { return low ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000); } catch { return ac; } };
export function sample(s) { return s.job ||= (s.data || fetch(s.url).then((r) => r.arrayBuffer())).then((b) => opener(s).decodeAudioData(b)).then((b) => (s.buf = b)).catch(() => (s.bad = true)); }
// Di halaman publik semua efek ada dalam satu berkas, audio/sfx.pack: panjang daftar (4 byte), daftar [nama, ukuran], lalu isinya berurutan
function openPack(url) { const job = fetch(url).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => { const n = new DataView(b).getUint32(0, true), L = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), parts = {}; let at = 4 + n; for (const [k, size] of L) { parts[k] = b.slice(at, at + size); at += size; } return parts; }); return (k) => job.then((p) => p[k]); }

function buf(sec, fn) { const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); fn(d); return b; }
export function initAudio() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC();
  noiseB = buf(3, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  brownB = buf(4, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.4; } });
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; master = ac.createGain(); master.gain.value = 0.8; master.lp = lp;
  master.connect(lp); lp.connect(comp); outG = ac.createGain(); outG.gain.value = audioState.muted ? 0 : 1; comp.connect(outG); outG.connect(ac.destination); vox = ac.createGain(); vox.connect(comp); tune = ac.createGain(); tune.gain.value = 0.9; tune.connect(comp);
  verb = ac.createConvolver(); const ir = ac.createBuffer(2, ac.sampleRate * 2.6, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); } verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = 0.32; verb.connect(vg); vg.connect(master);
  loop('rain', noiseB, 'bandpass', 5200, 0.35, 0); loop('rainlow', noiseB, 'lowpass', 900, 0.3, 0); loop('wind', brownB, 'bandpass', 380, 0.6, 0); loop('sea', brownB, 'lowpass', 520, 0.4, 0); loop('engine', brownB, 'lowpass', 190, 0.8, 0);
  const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = o2.type = 'sawtooth'; o.frequency.value = 43; o2.frequency.value = 57.5; f.type = 'lowpass'; f.frequency.value = 160; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start(); loops.hum = { g, f };
  mus = { g: ac.createGain(), next: 0, beat: 0, level: 0, pads: [] }; mus.g.gain.value = 0; mus.g.connect(master);
  for (const [fr, dt] of [[36.7, 0], [36.7, 9], [55, -6], [73.4, 5], [87.3, -4]]) { const q = ac.createOscillator(), qg = ac.createGain(), ff = ac.createBiquadFilter(); q.type = 'sawtooth'; q.frequency.value = fr; q.detune.value = dt; ff.type = 'lowpass'; ff.frequency.value = 210; ff.Q.value = 2; qg.gain.value = 0.085; q.connect(ff); ff.connect(qg); qg.connect(mus.g); q.start(); mus.pads.push(ff); }
  for (const k in slots.sfx) sample(slots.sfx[k]).then(() => { if (k.startsWith('loop-') && loops[k.slice(5)] && slots.sfx[k].buf) swapLoop(k.slice(5), slots.sfx[k].buf); });
}
// Ganti derau sintetis sebuah loop dengan rekaman. Buatan tools/sfx.mjs berputar persis 14 detik, dengan lebihan 0,25 detik di kedua ujung
const LOOPVOL = { rain: 3.2, rainlow: 1.2, wind: 0.9, sea: 1.8, engine: 1.1 };
function swapLoop(n, b) { const s = ac.createBufferSource(), v = ac.createGain(); v.gain.value = LOOPVOL[n] ?? 1; v.connect(loops[n].g); s.buffer = b; s.loop = true; const from = Math.abs(b.duration - 14.5) < 0.12 ? 0.2 : 0; if (from) { s.loopStart = from; s.loopEnd = from + 14; } s.connect(v); s.start(0, from); loops[n].f.disconnect(); }
function loop(n, b, type, fr, q, v) { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = fr; f.Q.value = q; const g = ac.createGain(); g.gain.value = v; s.connect(f); f.connect(g); g.connect(master); s.start(0, Math.random() * 2); loops[n] = { g, f }; }
export function setLoop(n, v, t = 0.5) { if (ac && loops[n]) loops[n].g.gain.setTargetAtTime(v, ac.currentTime, t); }
// Kekuatan musik saat bermain. Kalau musik rekaman sedang dipakai (score.js), angkanya mengatur rekaman itu dan dengung sintetis diam
let musV = 0; export const musicLevel = () => (audioState.score ? 0.9 * Math.min(1.2, Math.pow(musV * 2, 0.6)) : 0.9) * (1 - 0.45 * audioState.duck);
export function setMusic(v) { if (audioState.film) v = 0; musV = v; if (!mus) return; const s = audioState.score, t = ac.currentTime; mus.level = s ? 0 : v; mus.g.gain.setTargetAtTime(mus.level, t, s ? 0.5 : 1.4); if (s) tune.gain.setTargetAtTime(musicLevel(), t, 0.7); }
export function scoreMode(on) { if (audioState.score === on) return; audioState.score = on; if (on) setMusic(musV); else if (tune) tune.gain.setTargetAtTime(musicLevel(), ac.currentTime, 0.4); }
export function muffle(sec) { if (!ac) return; const f = master.lp.frequency, t = ac.currentTime; f.cancelScheduledValues(t); f.setValueAtTime(320, t); f.setValueAtTime(340, t + sec * 0.55); f.exponentialRampToValueAtTime(20000, t + sec); }
export function toggleMute() { audioState.muted = !audioState.muted; if (outG) outG.gain.setTargetAtTime(audioState.muted ? 0 : 1, ac.currentTime, 0.05); return audioState.muted; }
export function suspendAudio(s) { if (ac) s ? ac.suspend() : ac.resume(); }

// Titik keluaran dengan jarak, arah, dan pembatas jumlah suara per jenis.
function out(key, x, y, z, vol, ref = 30, gap = 0.03) {
  if (!ac || ac.state !== 'running') return null; const t = ac.currentTime; if (last[key] && t - last[key] < gap) return null; last[key] = t;
  const g = ac.createGain(), f = ac.createBiquadFilter(), p = ac.createStereoPanner(); f.type = 'lowpass'; let d = 0, pan = 0;
  if (x !== null) { const c = G.camera; F.set(x, y, z).sub(c.position); d = F.length(); R.set(1, 0, 0).applyQuaternion(c.quaternion); pan = clamp(F.dot(R) / (d + 6), -0.85, 0.85); }
  g.gain.value = vol / (1 + d / ref); f.frequency.value = clamp(18000 * Math.exp(-d / 95), 380, 18000); p.pan.value = pan; f.connect(g); g.connect(p); p.connect(master); if (d > 25) g.connect(verb);
  return { n: f, t: t + Math.min(0.6, d / 340), d };
}
function noise(o, dur, type, f0, f1, q, v, at = 0.002, delay = 0, b = noiseB) { const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(), g = ac.createGain(), t = o.t + delay; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(o.n); s.start(t, Math.random()); s.stop(t + dur + 0.05); }
function tone(o, dur, type, f0, f1, v, at = 0.002, delay = 0, det = 0) { const s = ac.createOscillator(), g = ac.createGain(), t = o.t + delay; s.type = type; s.detune.value = det; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(12, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(g); g.connect(o.n); s.start(t); s.stop(t + dur + 0.05); }

export const SFX = {
  laser(x, y, z) { const o = out('laser', x, y, z, 0.8, 45, 0.045); if (!o) return; tone(o, 0.24, 'sawtooth', rand(1500, 1900), 95, 0.34); tone(o, 0.2, 'square', 620, 60, 0.2); noise(o, 0.12, 'bandpass', 2600, 400, 0.8, 0.5); },
  impact(x, y, z, s = 1) { const o = out('impact', x, y, z, 0.9 * s, 22, 0.05); if (!o) return; noise(o, 0.5 * s, 'lowpass', 2400, 90, 0.5, 0.9); tone(o, 0.35 * s, 'sine', 110, 30, 0.8); noise(o, 0.7, 'highpass', 2600, 5000, 0.4, 0.07, 0.05, 0.08); },
  // Peluru memantul di pelat besi: dentang logam lalu dengingan yang menjauh
  ricochet(x, y, z) { const o = out('rico', x, y, z, 0.85, 26, 0.06); if (!o) return; const f = rand(0.85, 1.2); for (const [q, v, d] of [[523, 0.3, 0.5], [1187, 0.24, 0.34], [1874, 0.18, 0.24], [2963, 0.12, 0.14]]) tone(o, d, 'triangle', q * f, q * f * 0.985, v); noise(o, 0.05, 'highpass', 5200, 3000, 0.7, 0.8, 0.001); if (Math.random() < 0.75) { const d = rand(0.35, 0.75), a = rand(2600, 3900); tone(o, d, 'sine', a, a * rand(0.28, 0.45), 0.26, 0.012, 0.02); tone(o, d * 0.9, 'sawtooth', a * 1.01, a * 0.36, 0.035, 0.02, 0.02); noise(o, d * 0.7, 'bandpass', a, a * 0.4, 9, 0.3, 0.01, 0.02); } },
  boom(x, y, z, s = 1) { const o = out('boom', x, y, z, 1.5 * s, 60, 0.08); if (!o) return; noise(o, 1.1 + s * 0.8, 'lowpass', 1800, 45, 0.5, 1, 0.004); tone(o, 1 + s * 0.6, 'sine', 82, 20, 1); noise(o, 2 + s, 'lowpass', 420, 60, 0.3, 0.6, 0.12, 0.1, brownB); },
  // Shield lengan: menyala, menahan peluru, pecah, dan siap lagi
  shieldUp() { const o = out('shu', null, 0, 0, 0.42, 1, 0.1); if (!o) return; tone(o, 0.5, 'sawtooth', 90, 260, 0.2, 0.05); tone(o, 0.7, 'sine', 420, 980, 0.3, 0.06); tone(o, 0.9, 'triangle', 1470, 1460, 0.1, 0.12, 0.08); noise(o, 0.35, 'bandpass', 900, 3800, 2, 0.4, 0.05); },
  shieldDown() { const o = out('shd', null, 0, 0, 0.3, 1, 0.1); if (o) { tone(o, 0.4, 'sine', 900, 240, 0.3, 0.01); noise(o, 0.25, 'bandpass', 3000, 700, 2, 0.25); } },
  shieldHit(x, y, z) { const me = x === null, o = out(me ? 'shhm' : 'shh', x, y, z, me ? 0.8 : 0.5, 20, 0.06); if (!o) return; tone(o, 0.35, 'triangle', rand(1500, 1900), 480, 0.4); tone(o, 0.22, 'square', 260, 70, 0.3); noise(o, 0.16, 'bandpass', 3400, 1200, 1.5, 0.7); },
  shieldBreak(x, y, z) { const me = x === null, o = out(me ? 'shbm' : 'shb', x, y, z, me ? 0.8 : 0.45, 20, 0.08); if (!o) return; for (let k = 0; k < 5; k++) tone(o, rand(0.15, 0.4), 'triangle', rand(2200, 4600), rand(1500, 2400), 0.14, 0.002, k * 0.03); noise(o, 0.5, 'highpass', 3200, 6500, 0.8, 0.6); tone(o, 0.6, 'sawtooth', 300, 36, 0.3); },
  shieldReady() { const o = out('shr', null, 0, 0, 0.22); if (o) { tone(o, 0.12, 'sine', 880, 880, 0.4, 0.01); tone(o, 0.2, 'sine', 1320, 1320, 0.4, 0.01, 0.1); } },
  inject() { const o = out('ventz', null, 0, 0, 0.35, 1, 0.05); if (o) { tone(o, 0.16, 'triangle', 760, 1350, 0.5); noise(o, 0.1, 'highpass', 4000, 6000, 1, 0.25); } },
  hurt() { const o = out('hurt', null, 0, 0, 0.8, 1, 0.12); if (o) { noise(o, 0.18, 'lowpass', 700, 120, 1, 1); tone(o, 0.16, 'sine', 130, 55, 0.9); } },
  heart() { const o = out('heart', null, 0, 0, 0.9, 1, 0.3); if (o) { tone(o, 0.13, 'sine', 62, 34, 1, 0.01); tone(o, 0.13, 'sine', 54, 30, 0.7, 0.01, 0.17); } },
  step(run) { const o = out('step', null, 0, 0, run ? 0.2 : 0.12, 1, 0.12); if (o) { noise(o, 0.11, 'lowpass', 720, 160, 0.6, 0.9); noise(o, 0.09, 'bandpass', 2700, 1500, 0.8, 0.18, 0.01, 0.03); } },
  horn(v = 1) { const o = out('horn', null, 0, 0, 0.75 * v, 1, 0.3); if (!o) return; for (const [f, d] of [[36.7, 0], [36.7, 14], [55, -9], [73.4, 7], [110, -12]]) tone(o, 4.6, 'sawtooth', f * 1.02, f * 0.97, 0.24, 0.16, 0, d); noise(o, 3.6, 'lowpass', 340, 60, 0.6, 0.55, 0.1, 0, brownB); },
  rumble(d = 6) { const o = out('rumble', null, 0, 0, 1.1, 1, 0.5); if (o) { noise(o, d, 'lowpass', 160, 55, 0.7, 1, d * 0.25, 0, brownB); tone(o, d, 'sine', 31, 24, 0.7, d * 0.3); noise(o, d, 'bandpass', 320, 700, 3, 0.18, d * 0.4); } },
  charge(x, y, z, d) { const o = out('charge', x, y, z, 1.1, 160); if (!o) return; tone(o, d, 'sawtooth', 70, 640, 0.2, d * 0.8); tone(o, d, 'sine', 140, 1300, 0.26, d * 0.85); },
  mega() { const o = out('mega', null, 0, 0, 0.9); if (!o) return; tone(o, 2.7, 'sawtooth', 96, 62, 0.42, 0.03); tone(o, 2.7, 'square', 49, 38, 0.34, 0.03); noise(o, 2.8, 'bandpass', 900, 420, 0.7, 0.6, 0.03); },
  // Roket berat menyala dan menjauh
  rocket() { const o = out('rocket', null, 0, 0, 1.1, 1, 0.5); if (!o) return; noise(o, 0.5, 'lowpass', 2600, 300, 0.5, 1); noise(o, 4.2, 'bandpass', 1500, 260, 0.5, 0.8, 0.03); noise(o, 4.6, 'lowpass', 300, 70, 0.6, 1, 0.02, 0, brownB); tone(o, 3.6, 'sawtooth', 74, 41, 0.22, 0.03); },
  // Jeritan roket yang makin dekat selama d detik
  incoming(d = 2.4) { const o = out('inc', null, 0, 0, 0.8, 1, 0.5); if (!o) return; noise(o, d + 0.1, 'bandpass', 420, 2300, 2.2, 0.8, d * 0.95); tone(o, d + 0.1, 'sine', 1500, 520, 0.12, d * 0.9); tone(o, d + 0.1, 'sawtooth', 58, 96, 0.24, d * 0.9); },
  powerDown() { const o = out('pd', null, 0, 0, 0.8); if (o) { tone(o, 1.9, 'sawtooth', 420, 24, 0.4); tone(o, 1.7, 'square', 210, 18, 0.22); noise(o, 0.8, 'highpass', 2500, 900, 0.6, 0.3); } },
  powerUp() { const o = out('pu', null, 0, 0, 0.55); if (o) { tone(o, 1.3, 'sawtooth', 38, 310, 0.32, 0.6); } },
  thunder(p) { const o = out('thunder', null, 0, 0, 0.75 * p); if (o) { noise(o, 0.35, 'highpass', 1200, 500, 0.3, 0.24, 0.01, 0.7); noise(o, 4.5, 'lowpass', 240, 45, 0.5, 1, 0.25, 0.9, brownB); } },
  radio() { const o = out('radio', null, 0, 0, 0.22); if (!o) return; tone(o, 0.05, 'square', 1180, 1180, 0.4); tone(o, 0.05, 'square', 1580, 1580, 0.35, 0.002, 0.07); for (let k = 0; k < 11; k++) { const t = 0.16 + k * 0.105; if (Math.random() < 0.18) continue; noise(o, 0.1, 'bandpass', rand(420, 1500), rand(420, 1500), 7, rand(0.7, 1.7), 0.02, t); tone(o, 0.09, 'sawtooth', rand(95, 150), rand(90, 130), 0.16, 0.02, t); } noise(o, 0.07, 'highpass', 3000, 5000, 1, 0.5, 0.002, 1.36); },
  scan() { const o = out('scan', null, 0, 0, 0.5); if (o) { tone(o, 0.9, 'sine', 320, 1900, 0.4, 0.02); tone(o, 1.1, 'sine', 640, 3000, 0.16, 0.02, 0.06); } },
  clamp() { const o = out('clamp', null, 0, 0, 1.1, 1, 0.1); if (o) { noise(o, 0.3, 'bandpass', 640, 210, 2, 1); tone(o, 0.55, 'square', 92, 40, 0.5); tone(o, 1.1, 'triangle', 411, 396, 0.2); tone(o, 0.9, 'triangle', 633, 618, 0.12); } },
  // Pelontar kapal induk: pengunci lepas, gas tekan menyembur, pesawat terdorong ke bawah
  eject(x, y, z) { const o = out('eject', x, y, z, 1.3, 55, 0.08); if (!o) return; noise(o, 0.09, 'bandpass', 1500, 500, 1.2, 1, 0.001); tone(o, 0.42, 'sine', 128, 30, 1); tone(o, 0.5, 'triangle', 366, 341, 0.18); noise(o, 1.15, 'bandpass', 5200, 700, 0.6, 0.6, 0.012, 0.03); noise(o, 0.9, 'lowpass', 620, 60, 0.5, 0.9, 0.02, 0.02, brownB); },
  ramp() { const o = out('ramp', null, 0, 0, 0.8); if (o) { tone(o, 2.4, 'sawtooth', 62, 84, 0.2, 0.2); noise(o, 2.4, 'bandpass', 1300, 700, 1.5, 0.3, 0.1); noise(o, 0.5, 'lowpass', 900, 70, 0.6, 1, 0.004, 2.4); } },
  ring() { const o = out('ring', null, 0, 0, 0.5); if (o) { tone(o, 5.5, 'sine', 3150, 3120, 0.24, 0.05); tone(o, 5, 'sine', 4210, 4190, 0.1, 0.05); } },
  alarm() { const o = out('alarm', null, 0, 0, 0.36); if (o) for (let k = 0; k < 3; k++) { tone(o, 0.17, 'square', 760, 740, 0.3, 0.01, k * 0.4); tone(o, 0.17, 'square', 570, 560, 0.3, 0.01, k * 0.4 + 0.2); } },
  lock() { const o = out('lock', null, 0, 0, 0.35, 1, 0.5); if (o) for (let k = 0; k < 5; k++) tone(o, 0.05, 'square', 1450 + k * 90, 1450, 0.35, 0.002, k * 0.11); },
  beep(hi) { const o = out('beep', null, 0, 0, 0.3, 1, 0.05); if (o) tone(o, 0.08, 'square', hi ? 1760 : 990, hi ? 1760 : 990, 0.4); },
  // Koper yang terseret di pasir dan batu, koper yang jatuh, dan pelatuk yang tidak mau mengunci
  drag(x, y, z) { const o = out('drag', x, y, z, 0.7, 16, 0.2); if (!o) return; noise(o, 0.42, 'bandpass', rand(900, 1500), rand(320, 520), 1.8, 0.75, 0.09); noise(o, 0.38, 'lowpass', 420, 120, 0.6, 0.8, 0.06, 0, brownB); if (Math.random() < 0.4) tone(o, 0.2, 'triangle', rand(640, 980), rand(560, 760), 0.1, 0.02); },
  thud(x, y, z) { const o = out('thud', x, y, z, 1, 18, 0.1); if (!o) return; noise(o, 0.24, 'lowpass', 900, 90, 0.6, 1); tone(o, 0.32, 'sine', 96, 34, 0.9); tone(o, 0.5, 'triangle', 311, 298, 0.16); tone(o, 0.36, 'triangle', 517, 506, 0.09); },
  trigger() { const o = out('trigger', null, 0, 0, 0.55, 1, 0.1); if (!o) return; noise(o, 0.03, 'highpass', 3600, 2600, 0.8, 0.9, 0.001); tone(o, 0.05, 'square', 980, 420, 0.3); noise(o, 0.03, 'highpass', 2800, 2000, 0.8, 0.7, 0.001, 0.19); tone(o, 0.3, 'sawtooth', 330, 58, 0.16, 0.01, 0.22); },
  // Senapan di dalam benteng. foe: senapan garnisun, lebih berat
  rifle(x, y, z, foe) { const o = out(foe ? 'rifle2' : 'rifle', x, y, z, 0.6, 26, 0.035); if (!o) return; const f = rand(0.92, 1.1); noise(o, 0.13, 'bandpass', (foe ? 1500 : 2500) * f, 500, 0.7, 0.9, 0.001); tone(o, 0.11, foe ? 'sawtooth' : 'square', (foe ? 720 : 1250) * f, 90, 0.34); noise(o, 0.34, 'lowpass', 700, 110, 0.5, 0.35, 0.004, 0.02); },
  // Seratus orang melepas senapan dari punggung
  rifles() { const o = out('rifles', null, 0, 0, 0.7, 1, 0.5); if (!o) return; for (let k = 0; k < 26; k++) { const t = rand(0, 1) * rand(0.3, 1.5); noise(o, 0.05, 'bandpass', rand(1400, 3600), rand(900, 1600), 3, rand(0.15, 0.5), 0.002, t); if (k % 3 === 0) tone(o, 0.08, 'triangle', rand(500, 1100), rand(400, 700), 0.12, 0.002, t); } },
  win() { const o = out('win', null, 0, 0, 0.6); if (o) [146.8, 220, 293.7, 440].forEach((f, k) => { tone(o, 7, 'sawtooth', f, f, 0.09, 1.2 + k * 0.4, k * 0.35); tone(o, 7, 'triangle', f, f, 0.2, 1 + k * 0.4, k * 0.35); }); },
};
// Rekaman di audio/sfx/ dipakai lebih dulu; tanpa rekaman, suara sintetisnya yang berbunyi. win digantikan musik selama film.
// Volume tiap rekaman (puncaknya sudah disamakan oleh tools/sfx.mjs) diukur supaya sekeras suara sintetis yang digantikannya. PLACED: [volume, jarak acuan] untuk bunyi yang punya tempat
const PLACED = { laser: [0.32, 45], impact: [0.9, 22], ricochet: [0.85, 26], boom: [3, 60], shieldHit: [0.38, 20], shieldBreak: [0.38, 20], charge: [0.63, 160], drag: [0.28, 16], thud: [1.8, 18], rifle: [0.34, 26], eject: [2.3, 55] };
const FLAT = { horn: 0.5, mega: 0.9, rocket: 1.3, incoming: 0.4, rumble: 0.5, powerDown: 0.9, ramp: 0.36, clamp: 1.3, trigger: 0.57, rifles: 0.32, step: 0.064, heart: 0.8, ring: 0.45, hurt: 0.9, inject: 0.2, beep: 0.08, scan: 0.28, radio: 0.28, alarm: 0.11, thunder: 0.36 };
// Ukuran ledakan, lari atau jalan, dan pemilik shield mengubah volumenya; bunyi yang harus pas waktunya disesuaikan kecepatannya
const SIZE = { boom: (a) => Math.min(3, a[3] ?? 1), impact: (a) => a[3] ?? 1, thunder: (a) => a[0] ?? 1, horn: (a) => a[0] ?? 1, step: (a) => a[0] ? 1 : 0.6, shieldHit: (a) => a[0] === null ? 1.5 : 1, shieldBreak: (a) => a[0] === null ? 1.5 : 1 };
const RATE = { charge: (a, d) => d / (a[3] || d), incoming: (a, d) => d / (a[0] || d), beep: (a) => a[0] ? 1.2 : 0.85, rifle: (a) => rand(0.94, 1.06) * (a[3] ? 0.85 : 1), step: () => rand(0.88, 1.12) };
for (const k of Object.keys(SFX)) {
  const synth = SFX[k], p = PLACED[k]; SFX[k] = (...a) => {
    if (k === 'win' && audioState.film) return; const s = slots.sfx[k]; if (!s || !s.buf) return synth(...a);
    const v = (p ? p[0] : FLAT[k] ?? 0.5) * (SIZE[k] ? SIZE[k](a) : 1), key = k + (a[0] === null ? '-me' : k === 'rifle' && a[3] ? '-foe' : ''), gap = k === 'step' ? 0.12 : 0.05, o = p ? out(key, a[0], a[1], a[2], v, p[1], gap) : out(key, null, 0, 0, v, 1, gap); if (!o) return;
    const n = ac.createBufferSource(), d = s.buf.duration; n.buffer = s.buf; n.playbackRate.value = clamp(RATE[k] ? RATE[k](a, d) : p ? rand(0.94, 1.06) : 1, 0.55, 1.6);
    if (k === 'rumble' && a[0] < d - 1) { const g = ac.createGain(); g.gain.setTargetAtTime(0, o.t + a[0] * 0.7, a[0] * 0.12); n.connect(g); g.connect(o.n); } else n.connect(o.n); n.start(o.t);
  };
}
export function updateAudio(dt) {
  if (!mus || ac.state !== 'running' || mus.level < 0.02) return; const t = ac.currentTime; if (mus.next < t) mus.next = t + 0.05;
  while (mus.next < t + 0.25) {
    const b = mus.beat++ % 16, o = { n: mus.g, t: mus.next }; if ([0, 3, 6, 8, 11, 14].includes(b)) { tone(o, 0.4, 'sine', b === 0 ? 92 : 74, 32, b === 0 ? 1 : 0.6); noise(o, 0.12, 'lowpass', 500, 90, 0.5, 0.5); }
    if (b % 2 === 0) noise(o, 0.05, 'highpass', 6500, 7500, 0.6, 0.09); if (b === 12 && mus.beat % 64 < 32) tone(o, 1.4, 'sawtooth', 110, 103.8, 0.1, 0.2); for (const p of mus.pads) p.frequency.setTargetAtTime(b < 8 ? 250 : 165, mus.next, 0.3); mus.next += 0.21;
  }
}
