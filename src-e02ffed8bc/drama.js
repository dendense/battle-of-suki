// Naskah: dialog, momen di sepanjang jalur, dan gerak lambat saat ledakan nyaris mengenai kita.
import { WHO, sergeant } from './names.js';
import * as THREE from 'three';
import { G, rand, smooth, burstGlow } from './env.js';
import { groundY, strike } from './world.js';
import { army, player, raise, A } from './army.js';
import { turrets } from './turret.js';
import { startMega, mega, tracer } from './combat.js';
import { explode, smoke } from './fx.js';
import { sendShip } from './waves.js';
import { SFX, muffle, setMusic } from './audio.js';
import { PX } from './post.js';
import { P, breakShield } from './player.js';
import { HUD } from './hud.js';

const E = new THREE.Vector3(), say = (w, t, d, k) => HUD.say(w, t, d, k);
// Lari pembuka: dipicu oleh posisi pemain di pantai, dari air ke titik kumpul regu pertama.
const RUNBEATS = [
  [170, () => say(WHO.CAPT, 'Almost six hundred meters of open sand. We cross it together or not at all.', 3.6)],
  [154, () => sendShip([player.x + 26, player.z - 46], true)],
  [148, () => say(WHO.CAPT, 'When it aims at you, drop first, then raise your shield! Stand up and it takes your legs!', 3.8)],
  [126, () => { say(WHO.CPL, 'I cannot see them! I cannot see anything in this fog!', 2.8); }],
  [122, () => { strike(1.1); SFX.thunder(1.1); }],
  [76, () => { const t = turrets[0], z = player.z - 34; if (mega.st === 'idle') startMega(t, [player.x - 46, z - 4, player.x + 40, z + 3], 1.5, 3); for (const s of army) if (s.alive && Math.abs(s.z - z) < 12 && Math.abs(s.x - player.x) < 48) { s.se = 1; s.flat = false; raise(s, 6); } say(WHO.CAPT, 'BEAM! A shield will not stop that! Get behind the rocks!', 2.8, 'loud'); }],
  [56, () => sendShip([player.x - 24, player.z - 38], false)],
  [42, () => say(WHO.G9, 'We lost the ramp... we are not getting out... tell my wife I...', 3.4)],
  [16, () => { setMusic(0.75); say(WHO.CAPT, 'Keep moving. We grieve tomorrow.', 2.6); }],
  [-8, () => say(WHO.RUSDI, `I can see you, ${sergeant()}! The tall rock, dead ahead. Keep low!`, 3)],
];
// Dialog tiap kali regu tiba di batu berikutnya
const ARRIVE = [
  [['GATOT', 'Down. Twelve seconds, rock to rock. Not a scratch on her.'], ['AMBA', 'You can feel that thing humming through the sand.'], ['RUSDI', 'Three Great Men, Sergeant. We do not drop things.'], ['AIMAR', 'My brother was on Garuda Three.'], ['AMBA', 'Look at the size of it. God, look at the size of it.'], ['GATOT', 'This is it. One more run and we are at its feet.']],
  [['AMBA', 'Hold still, Rusdi. I am tying your hand to the handle.'], ['RUSDI', 'Do not look at it. Just lift when I say lift.'], ['GATOT', 'One more run, Rusdi. Tell me you can do one more.']],
  [['MED', 'Show me. Both hands. No, child. You are finished carrying.'], ['GATOT', 'My daughter sings at her school on Thursday. That is today.'], ['HENDRA', 'One more. I will take the front.']],
];
const GO = ['Lift! On three! Move!', 'Pick it up! Go, go, go!', 'Everybody grab a handle! Now!', 'Stay together! Do not drop it!'];
let D = {};
export function resetDrama() { D = { k: 0, cd: 6, slow: 0, hit: false, go: 0 }; }
resetDrama();
export const calm = (sec) => { D.cd = Math.max(D.cd, sec); };
export const lineArrive = (q) => { const [k, t] = (ARRIVE[q.i] || [])[q.node - 1] || ['GATOT', 'In position. Waiting for your signal.']; return [WHO[k], t]; };
export const lineGo = () => GO[D.go++ % GO.length];
export function runBeats() { while (D.k < RUNBEATS.length && player.z < RUNBEATS[D.k][0]) { RUNBEATS[D.k][1](); D.k++; } }
// Ledakan jatuh dekat pemain: dunia melambat dan suara tenggelam sesaat.
export function nearMiss(d) { if (HUD.film || D.cd > 0 || d > 8 || G.mode !== 'play') return; D.cd = 24; D.slow = 1.25; muffle(2.6); PX.uBlur.value = 0.5; }
// Sambaran laser yang ditulis dalam naskah: shield tidak menahannya. Sekali di tengah pengawalan pertama, kalau pemain belum pernah tumbang.
export function scriptedHit() {
  if (D.hit) return; D.hit = true; const a = rand(-0.6, 0.6), R = A.rail && A.rail[0], p = R && R.at(R.project(player.x, player.z).s + 2.4), x = p ? p.x : player.x + Math.sin(a) * 2.4, z = p ? p.z : player.z - Math.cos(a) * 2.4, y = groundY(x, z); // di film ia terlempar mundur tepat di jalurnya
  const e = turrets[0].eye(E); for (let k = 0; k < 3; k++) tracer(e.x, e.y, e.z, x + rand(-0.4, 0.4), y, z + rand(-0.4, 0.4), [9, 1.4, 0.6], 0.5, 2600, false); if (P.on) breakShield(); explode(x, y, z, 3); smoke(x, y, z, 10, 5, [0.1, 0.09, 0.08], 4, 5, 0.6, 0.7); burstGlow(player, 0xff5020, 1, 5, 0.6); SFX.boom(x, y, z, 2.4); player.hp = 0; player.alive = false; G.onDown(x, z);
}
// Hempasan besar di lari terakhir
export function shock() { muffle(4.2); SFX.ring(); if (HUD.film) return; D.cd = 24; D.slow = 1.7; }
export function updateDrama(rdt) {
  D.cd -= rdt; if (D.slow > 0) { D.slow -= rdt; const k = smooth(0, 0.5, D.slow); G.slow = G.mode === 'play' ? 1 - 0.68 * k : G.slow; PX.uBlur.value = 0.45 * k; if (D.slow <= 0 && G.mode === 'play') { G.slow = 1; PX.uBlur.value = 0; } }
}
