// Semua nama tokoh dalam cerita, dan nama pemain yang diketik di menu awal.
export const WHO = {
  // Suki dikuasai kaum diktator dan benteng itu milik mereka. Yang menyerbu adalah Ngawi Empire: Kaisar Reza Auditore, wakilnya
  // Ladesh Gimank, dan King Nasir sebagai Panglima Perang yang diperintahkan menetralkan Suki.
  KING: 'KING NASIR',
  FUAD: 'GENERAL FUAD',          // panglima Garuda Fleet, memimpin dari kapal induk AMBATROUS
  CAPT: 'CAPTAIN PAKCIK',        // komandan lapangan, atasan pemain
  CPL: 'CORPORAL RYAN',
  MED: 'BUNDA RAHMA',            // medis yang membangunkan pemain
  PILOT: 'MAJOR ELANG PRAHARA',  // pilot Garuda Six
  G9: 'LIEUTENANT JATAYU',       // pilot Garuda Nine
  GATOT: 'PRIVATE GATOT', RUSDI: 'PRIVATE RUSDI', AIMAR: 'PRIVATE AIMAR', AMBA: 'PRIVATE AMBA', // regu HAMMER: 3 Pria Hebat dan Amba
  HENDRA: 'PRIVATE HENDRA ALAS DAUN', // menggantikan Rusdi di menara terakhir
};
export const HAMMER = ['GATOT', 'RUSDI', 'AIMAR', 'AMBA'];
const KEY = 'suki.name'; let name = ''; try { name = tidy(localStorage.getItem(KEY) || ''); } catch { /* penyimpanan browser dimatikan */ }
function tidy(s) { return s.replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14); }
export const playerName = () => name;
export function setPlayerName(s) { name = tidy(s); try { localStorage.setItem(KEY, name); } catch { /* nama tetap dipakai untuk sesi ini */ } return name; }
export const sergeant = () => name ? `Sergeant ${name}` : 'Sergeant';
export const sgt = () => name ? `SGT. ${name.toUpperCase()}` : 'SERGEANT';
