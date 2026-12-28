/* Data packs: public/data/<name>.js holds one base64 string. Loaded through a classic script tag, so they also work when index.html is opened from disk. */
declare global { interface Window { __PAK?: Record<string, string> } }
type Blob4 = [offset: number, bytes: number, type: string, rawBytes: number];
const TYPES: Record<string, any> = { u8: Uint8Array, i8: Int8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array };
const cache = new Map<string, Promise<Pak>>();
function decode(s: string) { const f = (Uint8Array as any).fromBase64; if (f) return f.call(Uint8Array, s) as Uint8Array; const n = s.length, pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0, o = new Uint8Array((n * 3) / 4 - pad); let p = 0; for (let i = 0; i < n; i += 32768) { const b = atob(s.slice(i, i + 32768)); for (let k = 0; k < b.length; k++) o[p++] = b.charCodeAt(k); } return o; }
export class Pak {
  meta: any; private blobs: Record<string, Blob4>; private base: number;
  constructor(public name: string, private raw: Uint8Array) { const dv = new DataView(raw.buffer, raw.byteOffset); if (dv.getUint32(0, true) !== 0x314b5053) throw new Error(`data pack ${name} is damaged`); const n = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + n))); this.meta = h.meta; this.blobs = h.blobs; this.base = 8 + n; }
  has(k: string) { return k in this.blobs; }
  keys() { return Object.keys(this.blobs); }
  async arr<T = any>(k: string): Promise<T> { const b = this.blobs[k]; if (!b) throw new Error(`${this.name}: no ${k}`); let u: Uint8Array<ArrayBuffer> = this.raw.slice(this.base + b[0], this.base + b[0] + b[1]); if (b[3]) u = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); const T = TYPES[b[2]] ?? Uint8Array; return new T(u.buffer, 0, u.byteLength / T.BYTES_PER_ELEMENT) as T; }
  bitmap(k: string) { const b = this.blobs[k]; if (!b) throw new Error(`${this.name}: no ${k}`); return createImageBitmap(new Blob([this.raw.slice(this.base + b[0], this.base + b[0] + b[1])], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
}
export function loadPak(name: string): Promise<Pak> {
  let p = cache.get(name); if (p) return p;
  p = new Promise<string>((ok, bad) => { const s = document.createElement('script'); s.src = `./data/${name}.js`; s.async = true; s.onload = () => { const q = window.__PAK?.[name]; s.remove(); if (q) { delete window.__PAK![name]; ok(q); } else bad(new Error(`data/${name}.js is empty`)); }; s.onerror = () => { s.remove(); cache.delete(name); bad(new Error(`找不到 data/${name}.js，請確認 data 資料夾和 index.html 放在一起`)); }; document.head.appendChild(s); }).then((s) => new Pak(name, decode(s)));
  cache.set(name, p); return p;
}
export const dropPak = (name: string) => cache.delete(name);
