// Titik masuk: penyiapan, alur misi, dan loop utama.
import { WHO, sergeant, sgt, playerName, setPlayerName } from './names.js';
import * as THREE from 'three';
import { G, U, clamp, lerp, rand, pick, damp, updateGlows, clearGlows, burstGlow } from './env.js';
import { W, FAR, buildWorld, updateWorld, groundY, strike, losClear, addCollider } from './world.js';
import { SoldierRenderer } from './soldiers.js';
import { buildFX, updateFX, resetFX, explode, smoke, sparks, FX } from './fx.js';
import { buildTurrets, turrets } from './turret.js';
import { buildShips, ships, wreck, wrecks } from './ships.js';
import { buildCombat, updateCombat, resetCombat, startMega, hooks, bolts, mega } from './combat.js';
import { army, squads, player, A, resetArmy, updateArmy, aliveCount, blastArmy } from './army.js';
import { buildPlayer, updatePlayer, placePlayer, revive, keys, mouse, P, showGun, toggleShield, scan } from './player.js';
import { initAudio, SFX, setMusic, updateAudio, toggleMute, suspendAudio, findSlots } from './audio.js';
import { buildPost, resize, render, governor, setLite, PX } from './post.js';
import { Seq, introShots, finishIntro, meetShots, collapseShots, endShots, cabin, aim, weather, FALL3 } from './cine.js';
import { storm, stormShots, updateStorm, endStorm } from './storm.js';
import { defier, resetDefy, updateDefy } from './defy.js';
import { HUD } from './hud.js';
import { buildOrbital, orbitalShots, endOrbital, resetOrbital } from './orbital.js';
import { updateCloak } from './cloak.js';
import { resetDrama, updateDrama, calm, runBeats, scriptedHit, nearMiss, shock, lineArrive, lineGo } from './drama.js';
import { knockDown, updateDown, endDown } from './down.js';
import { waves, resetWaves, updateWaves, sendShip } from './waves.js';
import { buildMaps } from './maps.js';
import { buildSky3 } from './sky.js';
import { buildMirror, MIR } from './mirror.js';
import { VIEW, mobile, layout, goFull, filmScreen } from './screen.js';
import { film, openFilm, closeFilm, openingShots, filmBegin, filmStage, filmMeet, filmEvent, filmOrbital, filmFall, filmStorm, talking, endingShots, filmDown, filmDrive, filmFrame, filmTick, filmNext, filmEye, filmState } from './director.js';
import { pauseScore, battle, endBattle, speakPlay, onRadio, hushPlay, preloadPlay } from './score.js';

const $ = (id) => document.getElementById(id), V = new THREE.Vector3(), V2 = new THREE.Vector3();
let sr, moon, tLight, seq = null, stage = null, last = 0, paused = false, crash = null, envs;

/* ---------- Penyiapan ---------- */
function init() {
  const r = G.renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
  const s = G.scene = new THREE.Scene(); s.fog = new THREE.FogExp2(0x000000, 0.01); G.camera = new THREE.PerspectiveCamera(74, VIEW.w / VIEW.h, 0.06, 1400);
  // Peta material dan langit HDRI dipanggang sekali di sini. Pantulan lingkungan: dingin selama turret belum muncul, merah setelahnya, dan bulan terang di atas awan
  buildMaps(r); envs = buildSky3(r); s.environment = envs[0]; s.environmentIntensity = 0.8;
  s.add(new THREE.HemisphereLight(0x6f8dab, 0x14181c, 0.34)); moon = new THREE.DirectionalLight(0xa8c4e6, 1.7); moon.castShadow = true; const c = moon.shadow.camera; c.left = c.bottom = -42; c.right = c.top = 42; c.near = 10; c.far = 260; moon.shadow.mapSize.setScalar(mobile ? 1024 : 1536); moon.shadow.bias = -0.00012; moon.shadow.normalBias = 0.03; s.add(moon, moon.target); G.moon = moon;
  tLight = new THREE.PointLight(0xff2410, 0, 130, 1.5); s.add(tLight); cabin.light = new THREE.PointLight(0xff2a14, 0, 11, 1.5); s.add(cabin.light);
  buildWorld(s); buildFX(s); buildTurrets(s); buildShips(s); buildCombat(s); buildOrbital(s); wreckCol = addCollider(CX, CZ, 1, groundY(CX, CZ) + 3.4, 'ship', { hx: 3.2, hz: 7.4, yaw: -0.42 }); wreckCol.on = false; sr = new SoldierRenderer(s); MIR.skip = [sr.lo.mesh, sr.shields.mesh]; buildPlayer(s); buildMirror(); buildPost(VIEW.w, VIEW.h); resize(); resetArmy(); menu();
}

/* ---------- Kait tempur ---------- */
const cur = () => stage ? stage.i : 0; let markCd = 14; const BLIND = 27; // meriam tidak bisa menunduk sampai ke kaki menara
const seen = (x, z, near, far) => { const e = film.on ? filmEye() : { x: player.x, z: player.z, yaw: P.yaw }, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); return d > near && d < far && (-dx * Math.sin(e.yaw) - dz * Math.cos(e.yaw)) / d > 0.45; };
// Turret menghantam pasukan dan pantai di sekitar kita. Pemain sendiri hampir tidak pernah jadi sasaran langsung.
hooks.target = (t, b) => {
  const N = { get(o) { const s = this.s; o.set(s.x, s.y + 0.5, s.z); }, n: 9 + (Math.random() * 6 | 0) }, spot = (x, z, s, n = 11, spread = 1.6) => ({ get: (o) => o.set(x, groundY(x, z), z), sweep: s, spread, n });
  if (G.mode === 'menu') { const a = rand(6.28); return spot(rand(-90, 90), rand(20, 105) - FAR, [Math.cos(a) * 14, Math.sin(a) * 9], 12); }
  if (live()) {
    const q = squads[cur()], me = t.i === cur();
    if (me && q.spawned && (q.st === 'move' || q.st === 'toplant') && Math.hypot(q.c.x - t.x, q.c.z - t.z) > BLIND && Math.random() < (q.st === 'toplant' ? 0.45 : 0.3)) { const c = q.c; return { get: (o) => o.set(c.x - Math.sin(c.yaw) * 5, c.y + 0.3, c.z - Math.cos(c.yaw) * 5), spread: 3.6, n: 8 }; }
    if (player.alive && G.mode === 'play') {
      const d = Math.hypot(player.x - t.x, player.z - t.z);
      t.muzzle(b, V); if (!film.on && me && markCd <= 0 && d > BLIND + 4 && Math.random() < 0.25 && losClear(V.x, V.y, V.z, player.x, player.y + player.eye - 0.25, player.z)) { markCd = rand(22, 34); return { player: true, get: (o) => o.set(player.x + player.vx * 0.9 + rand(-2, 2), player.y + 0.3, player.z + player.vz * 0.9 - 2.5), spread: 3.2, n: 7 }; }
      // Bangkai Garuda di dekat pemain ikut dihujani tembakan
      if (Math.random() < 0.17) { const L = wrecks().filter((s) => seen(s.g.position.x, s.g.position.z, 9, 85)); if (L.length) { const p = pick(L).g.position, ox = rand(-2, 2), oz = rand(-5, 5); return { get: (o) => o.set(p.x + ox, p.y + 1.9, p.z + oz), spread: 2.6, n: 8 }; } }
      if (Math.random() < 0.3) { const a = P.yaw + rand(-1, 1), r = rand(12, 34), x = player.x - Math.sin(a) * r, z = player.z - Math.cos(a) * r, s = Math.random() < 0.5 ? 1 : -1; if (Math.hypot(x - t.x, z - t.z) > BLIND && (!q.spawned || Math.hypot(x - q.c.x, z - q.c.z) > 9)) return spot(x, z, [Math.cos(a) * 12 * s, -Math.sin(a) * 12 * s]); }
    }
  }
  // Yang menembaki menara menarik perhatiannya
  if (Math.random() < 0.4) { const s = defier(t); if (s) return { s, get: N.get, spread: 1.4, n: N.n, sweep: [rand(-4, 4), rand(-3, 3)] }; }
  for (let k = 0; k < 26; k++) { const s = pick(army); if (s && s.alive && !s.hidden && s.st !== 'ship' && s.st !== 'medic' && s.st !== 'sgt' && (s.run > 0.3 || k > 14) && (!live() || k > 16 || seen(s.x, s.z, 8, 80))) return { s, get: N.get, spread: 2.2, n: N.n, sweep: [rand(-12, 12), rand(-6, 6)] }; }
  return spot(rand(-80, 80), A.front + rand(-20, 30), [rand(-12, 12), 0], 8, 2);
};
hooks.blast = (x, y, z, r, dmg, kind) => {
  blastArmy(x, y, z, r, dmg, kind); if (G.mode === 'menu') return; const c = G.camera.position, dc = Math.hypot(c.x - x, c.y - y, c.z - z), S = kind === 'bolt' ? 0.5 : 0.95; if (dc < 34) G.shake = Math.max(G.shake, S * (1 - dc / 34)); if (dc < 9) PX.uWet.value = Math.min(1.5, PX.uWet.value + 0.25);
  if (!player.alive || G.mode !== 'play') return; const d = Math.hypot(player.x - x, player.y + 0.8 - y, player.z - z); nearMiss(d); if (d > 0.9 && !losClear(x, y + 0.7, z, player.x, player.y + 0.8, player.z)) return; if (kind === 'mega' && squads[cur()].beam === 1) return; if (kind === 'mega') { if (d < 4.2) player.hurt(200, x, z, true, 'mega'); } else if (d < r + 0.6) player.hurt(13 * (1 - d / (r + 0.6)) + 2, x, z, true);
};
hooks.boltNear = (b) => { if (G.mode !== 'play' || !player.alive) return false; const h = Math.hypot(b.x - player.x, b.z - player.z); if (h < 0.7 && b.y > player.y && b.y < player.y + player.eye + 0.2) { player.hurt(16, b.x - b.vx, b.z - b.vz, true); return true; } if (h < 6 && !b.wz) { b.wz = 1; G.shake = Math.max(G.shake, 0.12); } return false; };
let lockT = 0; hooks.lockPlayer = () => { lockT = 1.7; SFX.lock(); };
hooks.megaPath = () => { const q = squads[cur()]; for (let k = 0; k < 14; k++) { const f = Math.random() < 0.65, c = f ? player : { x: rand(-90, 90), z: A.front + rand(-6, 22) }, a = rand(-0.4, 0.4) + (Math.random() < 0.5 ? 0 : Math.PI), o = f ? -rand(11, 26) : 0, L = rand(26, 42), x = c.x, z = c.z + o, p = [x - Math.cos(a) * L, z - Math.sin(a) * L, x + Math.cos(a) * L, z + Math.sin(a) * L]; let ok = p[1] < 212 && p[3] < 212; for (let u = 0; u <= 1; u += 0.05) { const px = lerp(p[0], p[2], u), pz = lerp(p[1], p[3], u); if ((q.spawned && Math.hypot(px - q.c.x, pz - q.c.z) < 11) || [0, 2.4, 4].some((s) => Math.hypot(px - player.x - player.vx * s, pz - player.z - player.vz * s) < 8)) ok = false; } if (ok) return p; } return null; };

/* ---------- Alur misi ---------- */
const S = { t0: 0, downs: 0 }; const live = () => G.mode === 'play' || G.mode === 'down';
export function menu() {
  closeFilm(); endBattle(); filmScreen(false); resize();
  G.highMoon = false;
  G.mode = 'menu'; G.hush = false; stage = null; seq = null; weather('beach'); W.power.value = 1; resetOrbital(); resetFX(); resetCombat(); clearGlows(); resetArmy(); resetWaves(); resetDefy(); endStorm(); W.setBreach(false); W.rain.value = 0.24; fogT = 0;
  // Layar awal: hanya benteng yang gelap dan benderanya, tanpa turret dan tanpa pasukan. Kabut dingin membatasi pandangan
  U.uFogCol.value.setRGB(0.018, 0.031, 0.043); U.uFogA.value *= 1.4; ships.forEach((s) => { s.reset(); s.setRamp(1); }); turrets.forEach((t) => { t.reset(); t.fire = false; }); showGun(false); HUD.show(false); HUD.bars(false); document.body.classList.add('menu'); document.body.classList.remove('over'); A.free = false; A.budget = 0;
  for (const s of army) { s.st = 'idle'; s.hidden = true; }
}
// Gumpalan kabut dingin yang lewat pelan di antara kamera dan tembok
let fogT = 0; function coldFog(dt) { if ((fogT -= dt) > 0) return; fogT = 0.42; const z = -296 - FAR + rand(12, 74), x = rand(-120, 90); FX.alpha.add(x, groundY(x, z) + rand(1.5, 9), z, rand(2.4, 4.6), rand(-0.05, 0.18), rand(-0.3, 0.3), rand(14, 22), 0.30, 0.34, 0.39, rand(0.10, 0.2), rand(8, 13), rand(15, 24), 0, 0.001, 0, 0); }
function start(skipIntro, movie) {
  if (mobile && !movie) return; // di ponsel hanya mode Director
  closeFilm(); filmScreen(!!movie); resize(); setPlayerName($('nm').value); $('nm').blur(); HUD.set('me', sgt()); initAudio(); endBattle(); if (!movie) preloadPlay(); document.body.classList.remove('menu', 'over'); if (!movie) lockPointer(); resetOrbital(); resetFX(); resetCombat(); clearGlows(); resetArmy(); resetWaves(); resetDefy(); resetDrama(); endStorm(); W.setBreach(false); turrets.forEach((t) => { t.reset(); t.fire = false; }); ships.forEach((s) => s.reset()); wreck.g.visible = false; wreck.st = 'off'; wreckCol.on = false; crash = null; HUD.clearSay(); HUD.card(); U.uFogCol.value.setRGB(0.019, 0.034, 0.046); P.scanT = 9; revive(); S.downs = 0; P.hitT = 0; G.hush = false; HUD.progress(null); HUD.clearToast(); endDown(true); G.massacre = G.highMoon = false;
  W.rocks.forEach((r) => (r.use = 0)); HUD.show(false); HUD.bars(true); if (movie) { openFilm(); wake(); seq = new Seq(openingShots(), beginPlay); } else if (skipIntro) { G.mode = 'cine'; beginPlay(true); } else { HUD.skip(true); seq = new Seq(introShots(), beginPlay); }
}
function beginPlay(skipped) {
  seq = null; finishIntro(); if (skipped) { placePlayer(-11.5, 180, 0.12); } else { placePlayer(-11.5, 178, 0.16); P.pitch = 0.05; }
  HUD.skip(false); HUD.bars(false); HUD.show(true); showGun(true); G.mode = 'play'; G.grace = 5; markCd = 30; A.free = false; A.budget = 6; A.floor = 110; S.t0 = G.time; squads.forEach((q) => { q.ev = squadEvent; q.busy = () => film.on ? talking() : HUD.busy(); }); mega.cd = 22; if (film.on) filmBegin({ stage: () => stage, scan, alive: aliveCount, order: () => { const q = squads[stage.i]; return mayOrder(q) && q.order(); }, found: () => { stage.scanned = turrets[stage.i].found = true; } }); setStage(0); battle('M06'); player.hp = 100; player.alive = true;
}
function setStage(i) {
  stage = { i, met: false, scanned: i > 0, t: 0, ducks: 0, swaps: 0, ups: 0, slips: 0, scanAt: i ? 0 : 4 }; turrets[i].found = i > 0; const q = squads[i]; if (i) for (const m of [...squads[i - 1].m, ...squads[i - 1].extra.map((e) => e.s)]) m.hidden = true; q.spawn(); // orang yang sama, dengan koper berikutnya
  if (film.on) filmStage(i); else if (i) battle('M09', 4);
  A.floor = [110, 100, 90][i]; if (i > 0) A.front = Math.min(A.front, q.route[0][1] + 20);
  HUD.objective(i === 0 ? 'Cross the beach' : `Reach ${q.name}`, i === 0 ? 'Keep running toward the red lights' : `They carry the next bomb, for ${turrets[i].name}`); if (i > 0) HUD.say(WHO.FUAD, ['', 'AMBATROUS has dropped a second case. HAMMER already has it. Next is FAFNIR, on the right flank.', 'The last case is with HAMMER. Only NIDHÖGG is left, right at the gate.'][i], 4.4);
}
// Serangan orbital gagal di tengah lari pembuka, lalu tujuan berubah ke regu pembawa bom
function orbital() {
  stage.orb = true; const t = turrets[0]; HUD.clearSay(); HUD.clearToast(); G.mode = 'cine'; HUD.show(false); HUD.skip(true);
  seq = new Seq(film.on ? filmOrbital(orbitalShots(t)) : orbitalShots(t), () => { seq = null; endOrbital(); HUD.bars(false); HUD.skip(false); HUD.show(true); showGun(true); G.mode = 'play'; G.grace = 4; calm(12); setMusic(0.5); battle('M09', 3); HUD.objective('Find HAMMER', 'Only their bomb can get under the shield'); });
}
function meet() {
  stage.met = true; const q = squads[stage.i]; HUD.clearSay(); if (film.on) { filmMeet(stage.i); escort(); } else if (stage.i === 0) { G.mode = 'cine'; HUD.show(false); HUD.skip(true); seq = new Seq(meetShots(q), () => { seq = null; HUD.bars(false); HUD.skip(false); HUD.show(true); showGun(true); G.mode = 'play'; escort(); }); } else { if (stage.i === 1) HUD.say(WHO.RUSDI, `One down, ${sergeant()}. Let us do it again.`, 3); else HUD.say(WHO.AMBA, 'Last case. Let us make it count.', 3); escort(); }
}
function escort() { const t = turrets[stage.i]; HUD.objective(`Escort ${squads[stage.i].name} to ${t.name}`, stage.scanned ? 'Reach its feet. When they drop, drop with them and shield the case' : 'Four people, one bomb. Press F when they should run'); }
G.onScan = () => { if (stage && stage.met && !stage.scanned && squads[stage.i].node >= stage.scanAt) { stage.scanned = turrets[stage.i].found = true; setTimeout(() => { if (!live()) return; HUD.say(WHO.AIMAR, 'There! Cooling vents, right at its feet, under the edge of the shield. The guns cannot tilt that low. Get us there and it is dead.', 5.4); if (squads[stage.i].st === 'cover') escort(); }, 700); } };
const voice = (q) => { const L = q.who.filter((k, i) => q.m[i].alive && !q.m[i].off && i !== q.out); return WHO[L[(stage.talk = (stage.talk || 0) + 1) % L.length] || 'GATOT']; };
function squadEvent(ev, q, m) {
  if (!stage || q.i !== stage.i) return; const t = turrets[q.i]; if (film.on) filmEvent(ev, q, m);
  if (ev === 'order') { HUD.say(voice(q), lineGo(), 1.8, 'loud'); if (stage.i === 0 && q.node === 1 && !stage.crash) { stage.crash = true; setTimeout(startCrash, 1500); } if (stage.i === 0 && q.node === 2 && !S.downs) stage.hitIn = 3.2; if (q.st === 'toplant') { setMusic(0.8); battle(q.i < 2 ? 'M11' : 'M16', 1); strike(1); if (q.i < 2) stage.beamIn = 2.4; else mega.cd = 60; stage.beamTry = film.on ? 40 : 14; stage.swaps = 0; HUD.objective('The last run', `Stay low beside ${q.name}. Shield the case all the way to its feet`); HUD.say(WHO.CAPT, 'SHIELD WALL! Stay low, stay in front of the case! Rotate when you run dry!', 3.4, 'loud'); } }
  if (ev === 'arrive') { const last = q.node === q.route.length - 1; HUD.say(...lineArrive(q), 3); if (q.i === 2 && q.node === 1) { HUD.say(WHO.HENDRA, 'I can carry. Private Hendra Alas Daun. I was in your shield wall at WOTAN.', 3.8); HUD.say(WHO.GATOT, 'Then take his side. You are HAMMER now.', 2.4); } if (!stage.scanned && q.node >= stage.scanAt) { HUD.objective('Find the weak point', 'Press Q to scan the tower through the fog'); HUD.say(WHO.CAPT, `Missiles did nothing to it. There has to be a way in. Scan it, ${sergeant()}!`, 3); } else if (last) HUD.objSub('No more rocks after this one. Let your shield charge, then press F'); }
  if (ev === 'duck' && G.time > (stage.duckSay || 0)) { stage.duckSay = G.time + 20; HUD.say(voice(q), stage.ducks++ % 2 ? 'Incoming! On your knees!' : 'DOWN! Shields! Stay low!', 1.7, 'loud'); }
  if (ev === 'rotate' && q.st === 'toplant' && stage.swaps++ < 3) HUD.say(WHO.CAPT, ['Front row is dry! SWITCH!', 'Next row, up front! Keep moving!', 'SWITCH! Almost there!'][stage.swaps - 1], 1.6, 'loud');
  // Tangan Rusdi, masuknya Hendra, dua orang yang terpental, dan pelatuk yang harus ditahan
  if (ev === 'hurt') { HUD.say(WHO.RUSDI, 'AAH! My hand! MY HAND!', 1.8, 'loud'); HUD.say(WHO.GATOT, 'That is the one you carry with!', 1.8); HUD.say(WHO.RUSDI, 'Then it knows the job. LIFT!', 1.9, 'loud'); }
  if (ev === 'slip' && stage.slips++ < 4) HUD.say(...[[WHO.GATOT, 'She is slipping! Get it up! GET IT UP!'], [WHO.RUSDI, 'I said I have got it!'], [WHO.AIMAR, 'Hold on, Rusdi! Nearly there!'], [WHO.GATOT, 'Again! Together! LIFT!']][stage.slips - 1], 1.7, 'loud');
  if (ev === 'shot') { HUD.clearSay(); HUD.say(WHO.RUSDI, 'My other hand! I cannot close it! I cannot hold her!', 2.4, 'loud'); HUD.say(WHO.CAPT, 'Rusdi is hit! Three of you, get that case to the rock!', 2.4, 'loud'); }
  if (ev === 'swap') { HUD.say(WHO.RUSDI, 'Hendra. Do not let them drop her.', 2.2); HUD.say(WHO.HENDRA, 'I will not let go.', 1.9); }
  if (ev === 'beam') { HUD.clearSay(); HUD.say(WHO.CAPT, 'BEAM! BEHIND US! RUN!', 1.6, 'loud'); }
  if (ev === 'thrown') { shock(); battle('M21', 1.5); HUD.clearSay(); HUD.objective('Two of them are left', 'Stay in front of Gatot and Hendra. Shield the case'); HUD.say(WHO.GATOT, 'AIMAR! AMBA!', 1.5, 'loud'); HUD.say(WHO.AMBA, 'Alive! We are alive! Do not stop!', 2, 'loud'); HUD.say(WHO.HENDRA, 'We cannot lift it, so we drag it. PULL!', 2.2, 'loud'); }
  if (ev === 'stumble') { HUD.say(WHO.HENDRA, 'Gatot! Up! GET UP!', 1.5, 'loud'); HUD.say(WHO.GATOT, 'I am up. I am up. Pull!', 1.7); }
  if (ev === 'plant') { battle('M12', 1.2); HUD.objective(`Stay with ${q.name}`, 'The guns cannot reach you here. They are arming the bomb'); if (q.i < 2) HUD.say(WHO.GATOT, 'We are under its guns! Case is down, arming it now. Stay with us!', 3.2); else { HUD.say(WHO.HENDRA, 'Case is down. Amba, talk to me!', 2); HUD.say(WHO.AMBA, 'Two clips on the left, then the green switch. Then press the trigger and let go. It will latch.', 4.4); } }
  if (ev === 'jam') { battle('M19', 2); HUD.objective('The trigger is broken', 'It only stays armed while somebody holds it'); HUD.say(WHO.HENDRA, 'It is not latching. I let go and it goes dark.', 2.8); HUD.say(WHO.AMBA, 'Then somebody has to hold it. Until the end.', 2.8); HUD.say(WHO.GATOT, 'Give it to me.', 1.6); HUD.say(WHO.HENDRA, 'What day is it, Gatot?', 2); HUD.say(WHO.GATOT, 'Thursday.', 1.8); HUD.say(WHO.HENDRA, 'Then you are late. Go home.', 2.6); }
  if (ev === 'retreat') { SFX.alarm(); if (q.i < 2) { battle('M11', 0.8); HUD.objective('FALL BACK!', 'Get away from the tower before it blows'); HUD.say(WHO.AMBA, 'It is armed! EVERYONE BACK!', 2.4, 'loud'); } else { HUD.objective('FALL BACK!', 'Hendra is holding the trigger. Get as far away as you can'); HUD.say(WHO.CAPT, 'EVERYBODY BACK! FAR BACK! THIS ONE IS BIG!', 2.6, 'loud'); } }
  if (ev === 'count') { if (m === 8) HUD.say(WHO.HENDRA, `Keep running, ${sergeant()}. I will not let go.`, 2.8); if (m === 4) HUD.say(WHO.HENDRA, 'It is so quiet down here.', 2.6); }
  if (ev === 'wiped') HUD.say(WHO.FUAD, 'All of HAMMER is down! Get up. GET UP!', 3, 'loud'); if (ev === 'team') HUD.say(WHO.GATOT, 'On your feet, brothers. Nobody carries this case but us.', 2.6); if (ev === 'replace' && G.time > (stage.upSay || 0)) { stage.upSay = G.time + 9; HUD.say(WHO[q.who[m.k]], ['Still breathing! Give me that handle!', 'I am up! I am up! Keep moving!', 'It takes more than that!'][stage.ups++ % 3], 1.9); }
  if (ev === 'boom') boom(t);
}
function boom(t) {
  endDown(true); G.mode = 'cine'; HUD.show(false); HUD.prompt(''); HUD.progress(null); HUD.clearToast(); const lastOne = t.i === 2; HUD.skip(true); battle('M13', 0.4);
  const fall = collapseShots(t, lastOne); seq = new Seq(film.on ? filmFall(fall, t.i) : fall, (sk) => { seq = null; G.slow = 1; if (t.alive) { t.collapse(lastOne ? FALL3 : t.x < 0 ? -1.92 : 1.92); } if (sk && t.fall < 9) t.fall = Math.max(t.fall, 6); if (lastOne) { W.setBreach(true); return ending(); } HUD.skip(false); HUD.bars(false); HUD.show(true); showGun(true); G.mode = 'play'; G.grace = 4; setMusic(0.5); revive(); const d = Math.hypot(player.x - t.x, player.z - t.z); if (d < 17) { player.x = t.x + (player.x - t.x) / (d || 1) * 19; player.z = t.z + (player.z - t.z) / (d || 1) * 19; } setStage(t.i + 1); });
}
function ending() { const st = { get alive() { return aliveCount(); } }; const time = G.time - S.t0; HUD.skip(false); if (film.on) { G.mode = 'cine'; seq = new Seq([...filmStorm(stormShots(film.cast)), ...endingShots(endShots(st), () => { menu(); HUD.fade(0, '#000', 2); })], (sk) => { seq = null; if (sk) menu(); }); return; } battle('M20', 2); seq = new Seq([...stormShots(), ...endShots(st)], () => { seq = null; endStorm(); over(st.alive, time); }); G.mode = 'cine'; }
function over(alive, time) { G.mode = 'end'; document.exitPointerLock && document.exitPointerLock(); HUD.show(false); HUD.bars(false); showGun(false); HUD.fade(0.55, '#000', 1); document.body.classList.add('over'); $('ov-h').textContent = 'Suki has fallen'; $('ov-p').textContent = `${sergeant()} brought HAMMER to the foot of all three towers. Private Hendra Alas Daun did not let go.`; $('ov-a').textContent = `${alive} / ${waves.deployed}`; $('ov-t').textContent = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`; $('ov-k').textContent = Math.max(0, waves.deployed - alive); $('ov-d').textContent = S.downs; setMusic(0); }

G.onAid = (k) => { if (film.on) filmDown(k); };
G.onDown = (x, z) => { S.downs++; knockDown(x, z, cur(), S.downs); };
// Pesawat terbakar melintas di atas kepala lalu jatuh di sisi kanan.
const CX = 20, CZ = -172; let wreckCol;
function startCrash() { if (!live()) return; crash = { t: 0, hit: false }; wreck.g.visible = true; HUD.say(WHO.PILOT, 'Engines out! Look out below!', 2.4, 'loud'); }
function updateCrash(dt) {
  if (!crash) return; crash.t += dt; const k = clamp(crash.t / 4.6), g = wreck.g; if (!crash.hit) { g.position.set(lerp(-46, CX, k), lerp(74, groundY(CX, CZ) + 1, k * k), lerp(40, CZ, k)); g.rotation.set(-0.12 - 0.25 * k, -0.42, Math.sin(crash.t * 2.3) * 0.35 + k * 0.9, 'YXZ'); wreck.jet.value = Math.random(); smoke(g.position.x + 3, g.position.y + 3, g.position.z + 3, 1, 5, [0.05, 0.05, 0.05], 5, 1, 1.4, 0.8); sparks(g.position.x, g.position.y + 2, g.position.z, 3, 7, 9, 4, 1); burstGlow(V.copy(g.position), 0xff7a28, 0.7, 3, 0.4); if (k >= 1) { crash.hit = true; wreck.st = 'wreck'; wreckCol.on = true; for (let n = 0; n < 5; n++) explode(CX + rand(-6, 6), groundY(CX, CZ) + rand(0, 3), CZ + rand(-6, 6), 3.6, { red: false }); SFX.boom(CX, 2, CZ, 3); G.shake = Math.max(G.shake, 1.5); wreck.jet.value = 0; g.rotation.set(-0.3, -0.42, 0.5, 'YXZ'); blastArmy(CX, groundY(CX, CZ), CZ, 8, 200, 'mega'); } }
  else if (Math.random() < dt * 9) { const x = CX + rand(-4, 4), z = CZ + rand(-6, 6), y = groundY(x, z) + rand(1, 3); FX.add.add(x, y, z, rand(-0.4, 0.4), rand(1.5, 3.6), rand(-0.4, 0.4), rand(0.5, 1), 5, 1.7, 0.35, 1, 0.9, 1.7, 0, 0.6, 1); if (Math.random() < 0.4) smoke(x, y + 2, z, 1, 4, [0.05, 0.05, 0.05], 6, 3, 0.5, 0.6); if (Math.random() < 0.25) burstGlow(V.set(x, y + 1, z), 0xff6a20, 0.28, 3, 0.7); }
}
function updateStage(dt) {
  stage.t += dt; markCd -= dt; const i = stage.i, q = squads[i], t = turrets[i], c = q.c, dq = Math.hypot(player.x - c.x, player.z - c.z), list = [];
  // Pasukan ikut maju bersama kita, tidak menunggu di pantai
  const goal = Math.max(t.z + 46, player.z - 16); if (A.front > goal) A.front = Math.max(goal, A.front - dt * 9); else if (A.front > Math.max(t.z + 46, player.z - 48)) A.front -= dt * 1.3;
  if (stage.hitIn > 0 && (stage.hitIn -= dt) <= 0) scriptedHit();
  // Shield pemain yang terangkat di dekat koper ikut menutupi regu
  q.cover = P.k > 0.5 && dq < 8 && q.st !== 'done';
  // Laser menyambar batu terakhir begitu regu meninggalkannya
  if (stage.beamIn > 0 && (stage.beamIn -= dt) <= 0) { const [rx, rz] = q.route[q.route.length - 1], L = Math.hypot(rx - t.x, rz - t.z), ux = (rx - t.x) / L, uz = (rz - t.z) / L, bx = rx + ux * 9, bz = rz + uz * 9, gap = (o) => (o.x - bx) * ux + (o.z - bz) * uz; if (mega.st === 'idle' && gap(player) < -8 && gap(c) < -8) startMega(t, [bx - uz * 34, bz + ux * 34, bx + uz * 34, bz - ux * 34], 1.5, 2.4); else if (--stage.beamTry > 0) stage.beamIn = 0.35; }
  const mark = () => list.push({ pos: new THREE.Vector3(c.x, c.y + 2.5, c.z), label: q.name, cls: 'bomb', dist: dq });
  // Shield hanya menyala sambil jongkok, jadi petunjuknya dua langkah
  const how = (what) => player.crouch ? `<kbd>Click</kbd> ${what}` : `<kbd>C</kbd> Crouch, then <kbd>Click</kbd> to raise your shield`, tip = P.tip > 0 ? 'Your legs are open when you stand. <kbd>C</kbd> Crouch first' : '';
  if (!stage.met) { HUD.prompt(tip || (!P.used && stage.t > 5 ? how('Raise your shield') : '')); if (i === 0) { runBeats(); if (!stage.orb && player.z < 96) return orbital(); } if (i || stage.orb) mark(); if (dq < 7.5) return meet(); }
  else {
    if (dq > 9 || q.st === 'cover') mark(); const last = q.node === q.route.length - 1; if (stage.scanned && ['cover', 'move', 'toplant'].includes(q.st)) { const [sx, sz] = q.bombSpot(); list.push({ pos: new THREE.Vector3(sx, groundY(sx, sz) + 4, sz), label: 'WEAK POINT', cls: 'vent', dist: Math.hypot(sx - player.x, sz - player.z), hideOut: true }); }
    let pr = ''; if (q.canOrder && mayOrder(q)) { if (dq < 60) { if (!last) { const n = q.route[q.node + 1]; list.push({ pos: new THREE.Vector3(n[0], groundY(n[0], n[1]) + 4.6, n[1]), label: 'NEXT ROCK', cls: 'next' }); } pr = `<kbd>F</kbd> ${last ? 'Start the last run' : 'Carry the bomb forward'}`; } else pr = `Get closer to ${q.name}`; }
    else if ((q.st === 'toplant' || q.duck > 0) && !P.on && !P.flat && dq < 16) pr = how('Hold your shield over the case');
    HUD.prompt(tip || pr); HUD.progress(q.st === 'plant' || q.st === 'jam' ? q.plant : q.st === 'retreat' ? clamp(q.timer / q.long) : null, q.st === 'jam' ? 'THE TRIGGER WILL NOT LATCH' : q.st === 'plant' ? (q.near ? 'ARMING THE BOMB' : 'STAY CLOSE TO THE SQUAD') : `DETONATION IN ${Math.max(0, Math.ceil(q.timer || 0))}`);
  }
  HUD.markers(list); q.label = { hidden: '', cover: 'In cover', move: 'Carrying the bomb', toplant: 'Last run', plant: 'Arming the bomb', jam: 'Trigger jammed', retreat: 'Falling back', done: 'Done' }[q.st]; if (q.cover && (q.st === 'move' || q.st === 'toplant')) q.label = 'Under your shield'; if (q.stall > 0) q.label = 'Case is down'; else if (q.drag && q.st === 'toplant') q.label = 'Dragging the bomb'; HUD.squad(stage.met ? q : null);
}
// Perintah maju selalu boleh, kecuali regu pertama yang harus menunggu titik lemah ditemukan dulu
const mayOrder = (q) => stage.met && (stage.scanned || q.node < stage.scanAt);
function updateHUD(dt) { HUD.set('troops', aliveCount()); HUD.set('troops-n', `of ${waves.deployed} deployed`); HUD.css('hp', '--v', (player.hp / 100).toFixed(2)); const low = player.crouch && !P.air; HUD.shield(P.e, P.flat ? 'flat' : P.on ? 'on' : low ? '' : 'stand', P.flat ? 'Recharging' : P.on ? 'Shield up' : low ? 'Shield ready' : 'Crouch to shield', P.flat || P.on || low ? 'Click' : 'C'); HUD.css('scan', '--v', (1 - P.scanCd / 7).toFixed(2)); HUD.turretRow(turrets, cur()); lockT = Math.max(0, lockT - dt); HUD.lock(lockT > 0); }

/* ---------- Loop ---------- */
function step(rdt) {
  const dt = G.dt = rdt * G.slow; G.rdt = rdt; G.time += dt; U.uTime.value += dt; HUD.update(rdt); updateDrama(rdt); if (film.on) filmTick(rdt);
  if (seq) seq.update(rdt); else if (G.mode === 'menu') { const t = G.time * 0.045, x = Math.sin(t) * 26 - 6, z = -221 - FAR + Math.cos(t * 0.8) * 5; aim(x, groundY(x, z) + 1.9, z, x * 0.4 - 19, groundY(0, -285 - FAR) + 14.5, -296 - FAR, 72, dt); } else if (G.mode === 'down') updateDown(dt); else if (G.mode === 'play') film.on ? filmDrive(dt) : updatePlayer(dt); else if (G.mode === 'end') { const t = G.time * 0.03; aim(Math.sin(t) * 60, 30, -130 - FAR + Math.cos(t) * 20, 0, 24, -270 - FAR, 55, dt); }
  G.grace = Math.max(0, (G.grace || 0) - dt); if (G.mode === 'play') { updateStage(dt); PX.uPain.value = damp(PX.uPain.value, HUD.pain, 8, dt); PX.uLow.value = damp(PX.uLow.value, player.hp < 45 ? 1 - player.hp / 45 : 0, 4, dt); } else { HUD.markers([]); PX.uLow.value = damp(PX.uLow.value, 0, 3, dt); if (G.mode !== 'down') PX.uPain.value = damp(PX.uPain.value, 0, 3, dt); }
  updateHUD(dt); updateArmy(dt); updateDefy(dt); updateStorm(dt); if (film.on) filmFrame(dt); updateWaves(dt); updateCloak(dt); for (const t of turrets) t.update(dt); updateCombat(dt); updateCrash(dt); updateWorld(dt, (p) => { if (U.uAlt.value < 0.5) SFX.thunder(p); }); updateGlows(dt); updateFX(dt); updateAudio(dt); PX.uWet.value = damp(PX.uWet.value, W.rain.value * (W.rainMin.value > 5 ? 0 : 0.6), 0.8, dt);
  G.siege = turrets.some((t) => t.up > 0.4); G.scene.environment = envs[U.uAlt.value > 0.5 ? 2 : G.siege ? 1 : 0]; if (G.mode === 'menu') coldFog(dt);
  const c = G.camera.position; if ((G.sf = ((G.sf || 0) + 1) % (mobile ? 3 : 2)) === 1) { G.renderer.shadowMap.needsUpdate = true; moon.target.position.set(c.x - Math.sin(G.camera.rotation.y) * 18, c.y - 2, c.z - 18); moon.position.copy(moon.target.position).add(G.highMoon ? V.set(-60, 170, -50) : V.set(-46, 72, -96)); } let b = null, bd = 1e9; for (const t of turrets) if (t.alive && t.up > 0.6) { const d = Math.hypot(t.x - c.x, t.z - c.z); if (d < bd) { bd = d; b = t; } } if (b) { tLight.position.set(b.x + (c.x - b.x) * 0.16, b.baseY + 32, b.z + (c.z - b.z) * 0.16); tLight.intensity = (120 + b.flick * 420) * b.gain.value * lerp(0.12, 1, b.vis.value); } else tLight.intensity = 0; tLight.intensity += U.uFlash.value * 0;
  moon.intensity = 1.7 + U.uFlash.value * 7; sr.draw([army, ...squads.map((q) => q.m), ...squads.map((q) => q.extra.map((e) => e.s)), film.cast, storm.foes]);
}
function frame(now) { requestAnimationFrame(frame); const rdt = Math.min(0.25, (now - last) / 1000 || 0.016); last = now; if (paused || G.hold) return; step(Math.min(0.05, rdt)); G.renderer.info.reset(); render(rdt); governor(rdt); if (G.debug) { G.fr = (G.fr || 0) + 1; } }

/* ---------- Masukan ---------- */
function lockPointer() { const c = $('c'); if (!c.requestPointerLock || G.noLock) return; try { const p = c.requestPointerLock(); p && p.catch && p.catch(() => { G.noLock = true; }); } catch { G.noLock = true; } }
const inGame = () => ['play', 'cine', 'down'].includes(G.mode); function pause(v) { if (v === paused) return; paused = v; document.body.classList.toggle('paused', v); suspendAudio(v); pauseScore(v); if (v) { for (const k in keys) keys[k] = false; } }
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { G.wasLocked = true; pause(false); } else if (inGame() && G.wasLocked && !G.debug) pause(true); });
addEventListener('mousemove', (e) => { if (document.pointerLockElement || G.noLock) { mouse.dx += clamp(e.movementX, -160, 160); mouse.dy += clamp(e.movementY, -160, 160); } });
addEventListener('mousedown', (e) => { if (paused || film.on || e.target.closest('button, form')) return; if (inGame() && !document.pointerLockElement && !G.noLock) { lockPointer(); return; } if (e.button === 0) toggleShield(); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (e.repeat || e.target.tagName === 'INPUT') return; keys[e.code] = true; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.code === 'KeyM') mute(); if (film.on) { if (['Space', 'KeyK', 'Escape'].includes(e.code)) pause(!paused); else if (!paused && ['ArrowRight', 'Enter'].includes(e.code)) filmNext(seq); return; } if ((e.code === 'Enter' || e.code === 'Space') && seq && document.body.classList.contains('skippable')) { keys.Space = false; seq.skip(); return; }
  if (G.mode !== 'play' || !player.alive) return; if (e.code === 'KeyC' || e.code === 'ControlLeft') player.crouch = !player.crouch; if (e.code === 'KeyQ') scan(); if (e.code === 'KeyF' && stage) { const q = squads[stage.i]; if (mayOrder(q) && q.canOrder && Math.hypot(player.x - q.c.x, player.z - q.c.z) < 60) { q.order(); SFX.beep(true); } }
});
addEventListener('keyup', (e) => (keys[e.code] = false)); addEventListener('blur', () => { for (const k in keys) keys[k] = false; }); addEventListener('resize', () => resize());
// Nama pemain: disimpan di browser, dipakai di dialog, HUD, dan layar akhir
$('nm').value = playerName(); $('nm').oninput = (e) => setPlayerName(e.target.value); $('who').onsubmit = (e) => { e.preventDefault(); if (mobile) $('nm').blur(); else start(false); };
// Pilihan grafis ada di menu dan di layar jeda
const gfx = [...document.querySelectorAll('[data-gfx]')], showGfx = () => { for (const b of gfx) b.setAttribute('aria-pressed', String((b.dataset.gfx === 'light') === !!G.lite)); }; for (const b of gfx) b.onclick = () => { setLite(b.dataset.gfx === 'light'); showGfx(); }; showGfx();
// Mode Director: bilah kendali muncul saat mouse bergerak
let wakeT = 0; function wake() { if (!film.on) return; document.body.classList.add('awake'); clearTimeout(wakeT); wakeT = setTimeout(() => document.body.classList.remove('awake'), 2600); }
function mute() { const m = toggleMute(); HUD.toast(m ? 'Sound off' : 'Sound on'); $('w-mute').textContent = m ? 'Sound on' : 'Sound off'; }
// Di layar sentuh bilahnya baru aktif setelah ketukan pertama selesai, supaya ketukan itu tidak langsung mengenai tombol
if (mobile) { addEventListener('touchend', () => setTimeout(wake, 320), { passive: true }); addEventListener('fullscreenchange', () => resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && film.on) pause(true); }); } else addEventListener('mousemove', wake);
for (const [id, fn] of [['w-pause', () => pause(true)], ['w-next', () => filmNext(seq)], ['w-mute', mute], ['w-full', goFull], ['w-exit', () => $('quit').onclick()]]) $(id).onclick = (e) => { e.currentTarget.blur(); fn(); };
$('go3').onclick = () => { goFull(); start(false, true); }; $('go').onclick = () => start(false); $('go2').onclick = () => start(true); $('again').onclick = () => { HUD.fade(0, '#000', 0.4); start(true); }; $('tomenu').onclick = () => { HUD.fade(0, '#000', 0.4); menu(); }; $('resume').onclick = () => { if (G.noLock || film.on) pause(false); else lockPointer(); }; $('quit').onclick = () => { pause(false); G.wasLocked = false; HUD.clearSay(); HUD.card(); HUD.skip(false); endDown(true); PX.uBlur.value = 0; G.slow = 1; HUD.fade(0, '#000', 0.2); menu(); };
HUD.onSay = (s) => { const sec = speakPlay(s.who, s.text, s.dur); if (!sec || onRadio(s.who)) SFX.radio(); return sec; }; HUD.offSay = hushPlay;

// Huruf judul dipakai juga untuk nama kapal di lambung, jadi ditunggu dulu sebentar
function boot() {
init(); requestAnimationFrame((t) => { last = t; frame(t); document.body.classList.add('ready'); });
if (G.debug) import('../lab.js').then((m) => Object.assign(window, m));
if (G.debug) Object.assign(window, { moon, tLight, G, U, W, P, S, HUD, PX, waves, sendShip, film, filmState, filmNext: () => filmNext(seq), turrets, squads, army, player, ships, A, mega, bolts, keys, mouse, THREE, toggleShield, dbg: { resize, start, step, render, get seq() { return seq; }, get stage() { return stage; }, aliveCount, boom, meet, setStage, menu, scan, ending, startCrash, FX, info: () => G.renderer.info } });
}
findSlots(); Promise.race([document.fonts.load('800 100px "LINE Seed JP"', 'AMBATROUS'), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}).then(boot);
