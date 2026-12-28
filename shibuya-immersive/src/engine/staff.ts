import * as THREE from 'three';
import type { Crowd } from './crowd';
import { SLOTS, TEX } from './people';
import type { Shop, Shops } from './shops';
/* People inside the shops: clerks behind the counter, customers at the shelves, guests at the tables. They exist only while their shop is near. */
interface Guest { shop: Shop; slot: number; kind: string; x: number; y: number; z: number; a: number; cv: number; clip: string; next: number }
const MAX = 120;
export class Staff {
  private guests: Guest[] = []; private free: number[] = []; private open = new Set<Shop>(); private tmp = [0, 0, 0, 0];
  constructor(private crowd: Crowd, private shops: Shops, private first: number) { for (let i = 0; i < MAX && first + i < SLOTS; i++) this.free.push(first + i); this.free.reverse(); }
  private enter(s: Shop) {
    const P = this.crowd.people, C = P.meta.chars, r = this.shops.meta.rooms[s.room]; let h = Math.floor(s.seed * 1e6) + s.i * 97; const R = () => ((h = (h * 1103515245 + 12345) & 0x7fffffff) >> 8) / 0x7fffff;
    for (const [kind, x, y, z, ry] of r.npc) {
      if (kind === 'mann' || !this.free.length) continue; if (kind === 'cust' && R() < 0.25) continue; const slot = this.free.pop()!, [wx, wz, yaw] = this.shops.toWorld(s, x, z); let c = 0; const pool = C.map((_, i) => i).filter((i) => (kind === 'staff' ? ['f04', 'm16', 'm02', 'f05', 'm13'].includes(C[i].id) : !['f04', 'f01', 'f02', 'm13', 'm14'].includes(C[i].id))); c = pool.length ? pool[Math.floor(R() * pool.length)] : Math.floor(R() * C.length); const f = C[c].f, cv = c * 2 + (R() < 0.5 ? 1 : 0);
      const set = kind === 'sit' ? 'sit' : kind === 'staff' ? (R() < 0.45 ? 'work' : 'idle') : R() < 0.3 ? 'text' : 'idle'; const a = yaw + (ry * Math.PI) / 180 + (kind === 'cust' ? (R() - 0.5) * 0.7 : 0); this.crowd.cast(slot, c, cv, f ? 0.9 : 0.94); this.crowd.pose(slot, set, f, R());
      this.guests.push({ shop: s, slot, kind, x: wx, y: 0.15 + y, z: wz, a, cv, clip: set, next: 6 + R() * 14 });
    }
  }
  private leave(s: Shop) { this.guests = this.guests.filter((g) => { if (g.shop !== s) return true; this.free.push(g.slot); return false; }); }
  /** called from the crowd's own drawing pass */
  draw = (fr: THREE.Frustum, c: THREE.Vector3) => {
    const S = this.shops, D = this.crowd.people.data, sp = this.sp; for (const s of S.near) if (s.d < 20 && !this.open.has(s)) { this.open.add(s); this.enter(s); } for (const s of this.open) if (s.d > 25) { this.open.delete(s); this.leave(s); } let top = this.first;
    for (const g of this.guests) { const [, v] = S.local(g.shop, c.x, c.z); top = Math.max(top, g.slot + 1); if (g.shop.d > 0 && v < 0) continue; sp.center.set(g.x, 1, g.z); if (!fr.intersectsSphere(sp)) continue; g.next -= this.crowd.step; if (g.next < 0) { g.next = 7 + Math.random() * 14; if (g.kind !== 'sit') this.crowd.pose(g.slot, g.kind === 'staff' ? (Math.random() < 0.5 ? 'work' : 'idle') : 'idle', this.crowd.people.meta.chars[g.cv >> 1].f); }
      this.crowd.still(g.slot, g.x, g.y, g.z, g.a, g.cv, Math.hypot(g.x - c.x, g.z - c.z)); S.light(g.shop, g.x, g.z, this.tmp); const o = (g.slot * TEX + 12) * 4; D[o] = this.tmp[0]; D[o + 1] = this.tmp[1]; D[o + 2] = this.tmp[2]; D[o + 3] = 1 + this.tmp[3]; }
    this.crowd.slots = top;
  };
  private sp = new THREE.Sphere(new THREE.Vector3(), 1.3);
  /** nobody walks through a customer: distance to the closest one */
  gap(x: number, z: number) { let d = 9; for (const g of this.guests) d = Math.min(d, Math.hypot(g.x - x, g.z - z)); return d; }
}
