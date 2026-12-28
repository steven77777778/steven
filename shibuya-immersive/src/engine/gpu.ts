/** Graphics adapter detection and GPU frame timing. */
export type GpuTier = 'rtx' | 'discrete' | 'integrated' | 'software' | 'unknown';
export interface GpuInfo { name: string; tier: GpuTier }

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 (0x00001F08) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "NVIDIA GeForce RTX 2060" */
export function readGpu(gl: WebGL2RenderingContext): GpuInfo {
  let raw = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); raw = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch { /* masked by the browser */ }
  let name = raw; const m = raw.match(/^ANGLE \((.*)\)$/); if (m) name = m[1].split(', ')[1] ?? m[1];
  name = name.replace(/\(0x[0-9a-f]+\)/i, '').replace(/\s*(Direct3D|OpenGL|Vulkan|Metal|D3D)\S*.*$/i, '').replace(/\s+/g, ' ').trim();
  const tier: GpuTier = /swiftshader|llvmpipe|basic render|software/i.test(raw) ? 'software'
    : /RTX|Quadro RTX|RX\s?[6-9]\d{3}|Arc\W.*[AB]\d{3}|Apple M\d+ (Pro|Max|Ultra)/i.test(raw) ? 'rtx'
    : /GTX|GeForce|Radeon (RX|Pro)|Quadro/i.test(raw) ? 'discrete'
    : /Intel|UHD|Iris|Radeon|Vega|Mali|Adreno|PowerVR|Apple/i.test(raw) ? 'integrated' : 'unknown';
  return { name: name || '未知顯示卡', tier };
}

/** Async GPU timer. Results arrive a few frames late and never stall the pipeline. */
export class GpuTimer {
  /** smoothed GPU milliseconds per frame, 0 until the first result (or when the browser hides the timer) */
  ms = 0; private ext: any; private pool: WebGLQuery[] = []; private open: WebGLQuery | null = null; private wait: WebGLQuery[] = [];
  constructor(private gl: WebGL2RenderingContext) { this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); }
  get available() { return !!this.ext; }
  begin() { if (!this.ext || this.open || this.wait.length > 5) return; const q = this.pool.pop() ?? this.gl.createQuery(); if (!q) return; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.open = q; }
  end() {
    if (!this.ext) return; const gl = this.gl; if (this.open) { gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.wait.push(this.open); this.open = null; }
    const broken = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.wait.length && gl.getQueryParameter(this.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.wait.shift()!; const v = Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6; this.pool.push(q); if (!broken && v > 0 && v < 1000) this.ms = this.ms ? this.ms + (v - this.ms) * 0.1 : v; }
  }
  reset() { this.ms = 0; }
  dispose() { for (const q of [...this.pool, ...this.wait]) this.gl.deleteQuery(q); if (this.open) this.gl.deleteQuery(this.open); this.pool = []; this.wait = []; this.open = null; }
}
