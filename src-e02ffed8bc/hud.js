// HUD visor: DOM ringan yang hanya diubah kalau nilainya berubah.
import { VIEW } from './screen.js';
import * as THREE from 'three';
import { G } from './env.js';

const $ = (id) => document.getElementById(id), cache = {}; let marks = [], subQ = [], subT = 0; const V = new THREE.Vector3();
const set = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const css = (id, k, v) => { const n = id + k; if (cache[n] !== v) { cache[n] = v; $(id).style.setProperty(k, v); } };
export const HUD = {
  set, css,
  film: false, // mode Director: tanpa HUD, layar lebar terus, dan dialog radio permainan digantikan naskah film
  show(v) { document.body.classList.toggle('playing', v && !HUD.film); }, bars(v) { document.body.classList.toggle('cine', v || HUD.film); }, skip(v) { document.body.classList.toggle('skippable', v && !HUD.film); },
  line(who, text, kind = '') { const e = $('sub'); if (!text) return e.classList.remove('on'); $('sub-w').textContent = who; $('sub-t').textContent = text; e.className = 'on ' + kind; },
  objective(t, s = '') { set('obj-t', t); set('obj-s', s); $('obj').classList.remove('new'); void $('obj').offsetWidth; $('obj').classList.add('new'); }, objSub(s) { set('obj-s', s); },
  // Percakapan radio: antre supaya tidak saling menimpa.
  say(who, text, dur, kind = '') { if (!HUD.film) subQ.push({ who, text, dur: dur || Math.max(2.2, text.length * 0.062), kind }); }, clearSay() { subQ = []; subT = 0; $('sub').classList.remove('on'); if (!HUD.film && HUD.offSay) HUD.offSay(); }, onSay: null, offSay: null, voiced: false, busy: () => subT > 0 || subQ.length > 0,
  toast(t, k = '') { const e = $('toast'); e.textContent = t; e.className = 'on ' + k; clearTimeout(HUD._t); HUD._t = setTimeout(() => (e.className = ''), 2600); }, clearToast() { clearTimeout(HUD._t); $('toast').className = ''; },
  // Pengukur shield: keadaan 'on' menyala, 'flat' sedang diisi, 'stand' tidak bisa dipakai karena berdiri, '' siap
  shield(e, st, text, key) { css('shield', '--v', e.toFixed(2)); set('sh-s', text); set('sh-k', key); const n = $('shield'); if (n._c !== st) n.className = n._c = st; },
  hurt(d, ang, yaw) { const e = $('dmg'); const a = -(ang - yaw) + Math.PI; e.style.transform = `translate(-50%,-50%) rotate(${a}rad)`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); HUD.pain = Math.min(1, (HUD.pain || 0) + d / 45); }, pain: 0,
  prompt(t) { css('prompt', 'opacity', t ? '1' : '0'); if (t && cache.promptH !== t) { cache.promptH = t; $('prompt').innerHTML = t; } }, lock(v) { css('lock', 'opacity', v ? '1' : '0'); },
  fade(v, col = '#000', t = 0.8) { const e = $('fade'); e.style.transition = `opacity ${t}s linear`; e.style.background = col; e.style.opacity = v; }, card(h, p) { const e = $('card'); if (!h) return e.classList.remove('on'); e.querySelector('h2').textContent = h; e.querySelector('p').textContent = p || ''; e.classList.add('on'); },
  // Penanda dunia: [{id, pos, label, cls, dist}]
  markers(list) {
    const w = VIEW.w, h = VIEW.h; while (marks.length < list.length) { const e = document.createElement('div'); e.innerHTML = '<i></i><b></b><span></span>'; $('marks').append(e); marks.push(e); }
    marks.forEach((e, k) => { const m = list[k]; if (!m) { if (e._v !== 0) { e._v = 0; e.style.display = 'none'; } return; } V.copy(m.pos).project(G.camera); const back = V.z > 1; let x = (back ? -V.x : V.x), y = (back ? -V.y : V.y); if (back) y = -0.9; const lim = 0.9; const out = Math.abs(x) > lim || Math.abs(y) > 0.82 || back; if (out) { const f = Math.max(Math.abs(x) / lim, Math.abs(y) / 0.82); if (f > 0) { x /= f; y /= f; } } if (m.hideOut && out) { if (e._v !== 0) { e._v = 0; e.style.display = 'none'; } return; } if (e._v !== 1) { e._v = 1; e.style.display = ''; } e.style.transform = `translate(${((x * 0.5 + 0.5) * w) | 0}px,${((-y * 0.5 + 0.5) * h) | 0}px)`; const c = 'mk ' + (m.cls || '') + (out ? ' out' : ''); if (e._c !== c) e.className = e._c = c; if (e._l !== m.label) e.children[1].textContent = e._l = m.label || ''; const d = m.dist === undefined ? '' : Math.round(m.dist) + ' m'; if (e._d !== d) e.children[2].textContent = e._d = d; });
  },
  squad(q) { css('squad', 'display', q ? '' : 'none'); if (!q) return; set('sq-n', q.name); set('sq-s', q.label); q.m.forEach((m, k) => { const w = q.who[k]; set('sqn' + k, w[0] + w.slice(1).toLowerCase()); css('sq' + k, '--v', m.alive && !m.off ? (m.hp / 100).toFixed(2) : '0'); css('sq' + k, 'opacity', m.alive && !m.off ? '1' : '.3'); }); },
  turretRow(ts, cur) { ts.forEach((t, k) => { const e = $('t' + k), c = (!t.alive ? 'dead' : k === cur ? 'cur' : ''); if (e._c !== c) e.className = e._c = c; }); },
  progress(v, label) { css('prog', 'opacity', v === null ? '0' : '1'); if (v !== null) { css('prog', '--v', v.toFixed(3)); set('prog-l', label); } },
  update(dt) {
    HUD.pain = Math.max(0, HUD.pain - dt * 0.8);
    if (subT > 0) { subT -= dt; if (subT <= 0) { $('sub').classList.remove('on'); if (!HUD.film && HUD.offSay) HUD.offSay(); } } else if (subQ.length) { const s = subQ.shift(); subT = s.dur; $('sub-w').textContent = s.who; $('sub-t').textContent = s.text; $('sub').className = 'on ' + s.kind; const sec = HUD.onSay && HUD.onSay(s); HUD.voiced = sec > 0; if (sec) subT = sec + 0.2; }
  },
};
