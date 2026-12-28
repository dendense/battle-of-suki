// Ukuran layar dan perilaku khusus ponsel: film selalu mendatar, layar penuh, dan layar tidak padam selama film.
const ua = navigator.userAgent, el = document.documentElement, body = document.body;
export const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || matchMedia('(hover: none) and (pointer: coarse)').matches;
export const VIEW = { w: innerWidth, h: innerHeight, turn: false };
const canFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
let filming = false, lock = null;
body.classList.toggle('mobile', mobile); body.classList.toggle('canfull', canFull); body.classList.toggle('nofull', mobile && !canFull && !navigator.standalone);

// Ponsel yang dipegang tegak tetap menampilkan film mendatar: seluruh halaman diputar 90 derajat. Satuan --vw dan --vh ikut tertukar
export function layout() {
  const w = innerWidth, h = innerHeight, turn = VIEW.turn = mobile && filming && h > w; VIEW.w = turn ? h : w; VIEW.h = turn ? w : h;
  el.style.setProperty('--vw', VIEW.w / 100 + 'px'); el.style.setProperty('--vh', VIEW.h / 100 + 'px'); body.classList.toggle('turn', turn); body.classList.toggle('narrow', VIEW.w <= 760); body.classList.toggle('short', VIEW.h <= 740); body.classList.toggle('full', isFull());
}
// Harus dipanggil langsung dari ketukan, kalau tidak browser menolak layar penuh
export function goFull() {
  if (!mobile) return; const turn = () => { try { const p = screen.orientation.lock('landscape'); p && p.catch(() => {}); } catch { /* iPhone: halaman yang diputar, lihat layout() */ } };
  try { const p = isFull() || !canFull ? null : el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen(); if (p && p.then) p.then(turn, () => {}); else turn(); } catch { /* tetap diputar tanpa layar penuh */ }
}
async function awake() { if (!filming || lock || document.hidden || !navigator.wakeLock) return; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); if (!filming) lock.release(); } catch { lock = null; } }
export function filmScreen(on) {
  if (filming === on) return; filming = on; if (on) awake(); else { lock && lock.release(); if (mobile) { try { screen.orientation.unlock(); } catch { /* tidak didukung */ } if (isFull()) { const p = (document.exitFullscreen || document.webkitExitFullscreen).call(document); p && p.catch && p.catch(() => {}); } } }
}
document.addEventListener('visibilitychange', awake);
