// Object pooling: objek berumur pendek (laser, peluru, bara) dipakai ulang, bukan dibuat baru lalu dibuang, supaya pembersihan memori tidak menyendat di tengah tembak-menembak.
export const POOLS = [];
export class Pool {
  constructor(make, clear) { this.make = make; this.clear = clear; this.live = []; this.idle = []; this.made = this.used = 0; POOLS.push(this); }
  // Ambil objek kosong dan masukkan ke daftar yang hidup
  take() { const o = this.idle.pop() || (this.made++, this.make()); this.used++; this.live.push(o); return o; }
  // Lepas objek ke-i; tempatnya diisi objek terakhir, jadi urutan daftar tidak dijaga
  drop(i) { const L = this.live, o = L[i], e = L.pop(); if (!o) return; if (e !== o) L[i] = e; if (this.clear) this.clear(o); this.idle.push(o); }
  reset() { while (this.live.length) this.drop(this.live.length - 1); }
}
