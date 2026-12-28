// Musik dan suara dialog untuk mode Director.
// Musik: audio/music/M01.mp3 dan seterusnya. Selama berkasnya belum ada, musik sementara dimainkan synth di bawah ini.
// Dialog: audio/voice/<kunci>.mp3. Pembicara lewat radio otomatis diberi warna suara radio.
import { bus, slots, sample, scoreMode, audioState, musicLevel } from './audio.js';
import { voiceKey } from './filmscript.js';
import { PLAY } from './playlines.js';
import { WHO, sergeant } from './names.js';
import { clamp } from './env.js';

// key: nada dasar (MIDI), ch: urutan akord (selisih dari nada dasar), sisanya kekuatan tiap lapisan
// pad gesek panjang, low dengung rendah, ost gesek pendek berulang, drum taiko, tick detak jam, brass tiupan berat, solo melodi tunggal
const MIN = [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 7, 10, 15], [-2, 5, 10, 14]], DARK = [[0, 7, 12], [1, 8, 13], [0, 7, 12], [-2, 6, 13]], RISE = [[0, 7, 12, 15], [3, 10, 15, 19], [5, 12, 17, 20], [-2, 10, 14, 17]], HOPE = [[0, 7, 12, 16], [-3, 4, 9, 12], [5, 9, 12, 17], [7, 11, 14, 19]];
const CUES = {
  M01: { bpm: 50, key: 38, ch: DARK, pad: 0.35, low: 0.5, solo: 0.25 }, M02: { bpm: 60, key: 38, ch: MIN, pad: 0.5, low: 0.4, tick: 0.35, solo: 0.45 },
  M03: { bpm: 92, key: 38, ch: MIN, pad: 0.5, low: 0.6, ost: 0.6, drum: 0.5, tick: 0.3 }, M04: { bpm: 60, key: 37, ch: DARK, pad: 0.12, low: 0.45, tick: 0.7 },
  M05: { bpm: 54, key: 37, ch: DARK, pad: 0.4, low: 1, brass: 0.9, drum: 0.25 }, M06: { bpm: 112, key: 38, ch: MIN, pad: 0.4, low: 0.8, ost: 0.8, drum: 0.9, brass: 0.45 },
  M07: { bpm: 72, key: 41, ch: RISE, pad: 0.8, low: 0.6, brass: 0.4, drum: 0.3, solo: 0.3 }, M08: { bpm: 84, key: 38, ch: MIN, pad: 0.5, low: 0.5, ost: 0.45, tick: 0.3, solo: 0.3 },
  M09: { bpm: 96, key: 38, ch: MIN, pad: 0.45, low: 0.6, ost: 0.65, drum: 0.5 }, M10: { bpm: 46, key: 45, ch: HOPE, pad: 0.5, low: 0.2, solo: 0.7 },
  M11: { bpm: 120, key: 40, ch: RISE, pad: 0.6, low: 0.9, ost: 1, drum: 1, brass: 0.7 }, M12: { bpm: 60, key: 40, ch: DARK, pad: 0.25, low: 0.5, tick: 1, solo: 0.2 },
  M13: { bpm: 56, key: 41, ch: RISE, pad: 1, low: 0.9, brass: 0.9, drum: 0.5, solo: 0.4 }, M14: { bpm: 70, key: 38, ch: MIN, pad: 0.6, low: 0.35, solo: 0.7, tick: 0.2 },
  M15: { bpm: 52, key: 45, ch: HOPE, pad: 0.45, low: 0.2, solo: 0.8 }, M16: { bpm: 126, key: 41, ch: RISE, pad: 0.7, low: 1, ost: 1, drum: 1, brass: 0.9, solo: 0.4 },
  M19: { bpm: 48, key: 36, ch: DARK, pad: 0.55, low: 0.7, tick: 0.55, solo: 0.8 }, M20: { bpm: 132, key: 38, ch: MIN, pad: 0.6, low: 1, ost: 1, drum: 1, brass: 1 },
  M21: { bpm: 72, key: 38, ch: MIN, pad: 0.8, low: 0.8, brass: 0.5, drum: 0.4, solo: 0.9 },
  M17: { bpm: 50, key: 41, ch: HOPE, pad: 0.7, low: 0.3, solo: 0.6 }, M18: { bpm: 54, key: 41, ch: HOPE, pad: 0.8, low: 0.5, solo: 0.8, brass: 0.25 },
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const score = { id: '', el: null, voice: null };
let S = null; const els = {};
const layer = () => { const B = bus(), g = B.ac.createGain(), w = B.ac.createGain(); g.gain.value = 0; w.gain.value = 0.55; g.connect(B.tune); g.connect(w); w.connect(B.verb); return { g, w }; };

function note(o, m, t, dur, v, { type = 'sawtooth', cut = 700, to = cut, q = 0.6, atk = 0.5, rel = 0.8, det = 8, n = 2, vib = 0 } = {}) {
  const { ac } = bus(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut, t); f.frequency.linearRampToValueAtTime(to, t + atk); f.frequency.linearRampToValueAtTime(cut, t + dur + rel);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.setValueAtTime(v, t + Math.max(atk, dur)); g.gain.linearRampToValueAtTime(0, t + Math.max(atk, dur) + rel); f.connect(g); g.connect(o.g);
  for (let k = 0; k < n; k++) { const s = ac.createOscillator(); s.type = type; s.frequency.value = hz(m); s.detune.value = (k - (n - 1) / 2) * det * 2; if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 4.7; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + dur * 0.6); l.connect(lg); lg.connect(s.detune); l.start(t); l.stop(t + dur + rel + 0.1); } s.connect(f); s.start(t); s.stop(t + Math.max(atk, dur) + rel + 0.05); }
}
function hit(o, t, v, f0 = 92, f1 = 34, d = 0.55) { const { ac, noiseB } = bus(), s = ac.createOscillator(), g = ac.createGain(), n = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain(); s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + d * 0.6); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(g); g.connect(o.g); s.start(t); s.stop(t + d + 0.05); n.buffer = noiseB; nf.type = 'lowpass'; nf.frequency.value = 900; ng.gain.setValueAtTime(v * 0.5, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); n.connect(nf); nf.connect(ng); ng.connect(o.g); n.start(t, Math.random() * 2); n.stop(t + 0.15); }
function click(o, t, v) { const { ac, noiseB } = bus(), n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noiseB; f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 5; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045); n.connect(f); f.connect(g); g.connect(o.g); n.start(t, Math.random() * 2); n.stop(t + 0.06); }

// Pindah ke musik lain dengan peralihan halus selama `sec` detik
export function cue(id, sec = 2.4) {
  if (score.id === id) return; score.id = id; const B = bus(); if (!B) return; const t = B.ac.currentTime;
  if (S) { const o = S.o; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, sec / 3); setTimeout(() => { o.g.disconnect(); o.w.disconnect(); }, (sec + 5) * 1000); S = null; } if (score.el) { const e = score.el; e.gain.gain.setTargetAtTime(0, t, sec / 3); setTimeout(() => { if (score.el !== e) e.a.pause(); }, sec * 1500); score.el = null; }
  if (!id) return; const f = slots.music[id];
  if (f) { const e = els[id] ||= (() => { const a = new Audio(f.url), gain = B.ac.createGain(); a.loop = true; gain.gain.value = 0; B.ac.createMediaElementSource(a).connect(gain); gain.connect(B.tune); return { a, gain }; })(); e.a.currentTime = 0; const p = e.a.play(); p && p.catch(() => {}); e.gain.gain.setTargetAtTime(0.75, t, sec / 4); score.el = e; return; }
  const C = CUES[id]; if (!C) return; S = { C, o: layer(), n: 0, next: t + 0.08 }; S.o.g.gain.setTargetAtTime(1.5, t, sec / 4);
}
export function pauseScore(v) { if (score.el) v ? score.el.a.pause() : score.el.a.play().catch(() => {}); }
export function stopScore() { cue('', 0.6); stopVoice(); }
// Musik yang sama dipakai saat bermain. Selama berkasnya belum ada, dengung perang di audio.js tetap dipakai
export function battle(id, sec = 2) { if (audioState.film || !slots.music[id]) return; scoreMode(true); cue(id, sec); }
export function endBattle() { stopScore(); scoreMode(false); }

export function updateScore() {
  if (!S) return; const { ac } = bus(); if (ac.state !== 'running') return; const now = ac.currentTime, { C, o } = S, st = 15 / C.bpm; if (S.next < now) S.next = now + 0.05;
  while (S.next < now + 0.3) {
    const n = S.n++, t = S.next, b = n % 16, bar = (n / 16) | 0, ch = C.ch[(bar >> 1) % 4], K = C.key; S.next += st;
    if (n % 32 === 0) { const d = st * 32; if (C.pad) ch.forEach((x, k) => note(o, K + 12 + x, t, d * 0.8, 0.036 * C.pad, { cut: 380, to: 1250, atk: d * 0.35, rel: d * 0.3, det: 7 + k * 2 })); if (C.low) { note(o, K - 12 + ch[0], t, d * 0.86, 0.12 * C.low, { cut: 130, to: 260, atk: d * 0.2, rel: d * 0.2, det: 6 }); note(o, K + ch[0] - 12, t, d * 0.86, 0.13 * C.low, { type: 'sine', n: 1, cut: 200, atk: 0.8 }); } }
    if (C.brass && b === 0 && bar % 2 === 0) for (const x of [-12, 0, 7]) note(o, K + ch[0] + x, t, st * 7, 0.085 * C.brass, { cut: 160, to: 1500, q: 1.4, atk: 0.34, rel: st * 9, det: 12, n: 3 });
    if (C.ost) { const p = [0, 2, 0, 1, 0, 2, 1, 2][b >> 1], half = b % 2; if (!half || C.ost > 0.7) note(o, K + 12 + ch[half ? 0 : p % ch.length], t, st * 0.4, (b % 4 ? 0.05 : 0.085) * C.ost, { cut: 1500, to: 800, atk: 0.012, rel: st * 0.7, det: 5 }); }
    if (C.drum) { if ([0, 6, 10].includes(b)) hit(o, t, (b ? 0.34 : 0.62) * C.drum); if (C.drum > 0.7 && [3, 8, 12, 14].includes(b)) hit(o, t, 0.2 * C.drum, 130, 60, 0.28); }
    if (C.tick && b % 4 === 0) click(o, t, (b % 8 ? 0.12 : 0.2) * C.tick);
    if (C.solo && n % 8 === 0) { const x = ch[[0, 2, 3, 2, 1, 3, 2, 1][(n / 8) % 8] % ch.length]; if ((n / 8) % 4 !== 3) note(o, K + 24 + x, t, st * 7, 0.05 * C.solo, { cut: 900, to: 1700, atk: st * 2.4, rel: st * 4, n: 2, det: 4, vib: 13 }); }
  }
}

/* ---------- Suara dialog ---------- */
const RADIO = new Set(['KING', 'FUAD', 'PILOT', 'G9']);
export const voiceSlot = (key, take) => (take && slots.voice[`${key}-${take}`]) || slots.voice[key] || null;
// Dimuat menurut urutan cerita, enam sekaligus, supaya kalimat pertama sudah siap lebih dulu
export function preloadVoices(order = []) { if (!bus()) return; const q = [...new Set([...order.flatMap(([k, take]) => take ? [`${k}-${take}`, k] : [k])])].filter((k) => slots.voice[k]), next = () => { const k = q.shift(); if (k) sample(slots.voice[k]).then(next); }; for (let n = 0; n < 6; n++) next(); }
// Mulai satu rekaman. Mengembalikan lamanya dalam detik, atau 0 kalau rekaman belum ada
export function speak(who, key, take, radio, fast = 1) {
  const B = bus(), s = voiceSlot(key, take); if (!B || !s || !s.buf) return 0; stopVoice(); const { ac } = B, n = ac.createBufferSource(), g = ac.createGain(); n.buffer = s.buf; n.playbackRate.value = fast; let out = n; g.gain.value = who === 'VO' ? 1.25 : 1.1;
  if (radio || RADIO.has(who)) { const hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), d = ac.createWaveShaper(), c = new Float32Array(257); for (let k = 0; k < 257; k++) c[k] = Math.tanh((k / 128 - 1) * 2.6); hp.type = 'highpass'; hp.frequency.value = 420; lp.type = 'lowpass'; lp.frequency.value = 3100; d.curve = c; out.connect(hp); hp.connect(lp); lp.connect(d); out = d; g.gain.value = 0.7; } else if (who !== 'VO') { const w = ac.createGain(); w.gain.value = 0.16; out.connect(w); w.connect(B.verb); }
  out.connect(g); g.connect(B.vox); n.start(); score.voice = n; return s.buf.duration / fast;
}
export function stopVoice() { if (score.voice) { try { score.voice.stop(); } catch { /* sudah selesai */ } score.voice = null; } }
// Musik dan efek mengecil selama ada yang bicara, supaya kata-katanya tidak tertutup tembakan
export function duck(v) { const B = bus(); if (!B) return; const t = B.ac.currentTime; audioState.duck = clamp(v); B.tune.gain.setTargetAtTime(musicLevel(), t, 0.25); B.master.gain.setTargetAtTime(0.8 * (1 - (audioState.film ? 0.6 : 0.42) * audioState.duck), t, v ? 0.12 : 0.4); }

/* ---------- Suara dialog saat bermain ---------- */
// Teks di layar memakai nama pemain, rekamannya hanya menyebut "Sergeant"
const CODE = Object.fromEntries(Object.entries(WHO).map(([k, n]) => [n, k])), LINES = new Map(PLAY.map(([who, text, o = {}]) => [`${who}|${text.replace('{SGT}', 'Sergeant')}`, [voiceKey(who, text), o.take]]));
export const preloadPlay = () => preloadVoices([...LINES.values()]);
// Mengembalikan lama rekaman dalam detik, atau 0 kalau hanya ada teksnya. Kalimat yang lebih panjang dari jatah adegannya dipercepat sedikit
export function speakPlay(name, text, dur) { const who = CODE[name], L = LINES.get(`${who}|${text.split(sergeant()).join('Sergeant')}`), s = L && voiceSlot(...L); if (!s || !s.buf) return 0; const sec = speak(who, L[0], L[1], false, clamp(s.buf.duration / dur, 1, 1.12)); duck(1); return sec; }
export const onRadio = (name) => RADIO.has(CODE[name]);
export function hushPlay() { stopVoice(); duck(0); }
