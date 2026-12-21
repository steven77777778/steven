/* 日落霓虹主題的刊頭實景：海面、雲、天際線用 WebGL 即時算，棕櫚樹用 2D canvas 畫。
   只在 data-theme="vice" 時啟動。不支援 WebGL 時什麼都不做，露出原本的 vice-bg.svg。
   離開畫面或分頁在背景時停止重畫；系統設定「減少動態」時只畫一張。 */
(function () {
  const root = document.documentElement;
  const HEIGHT = 300;                 // 要跟 vice.css 的刊頭場景高度一致
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
  const FRAG = `
precision highp float;
uniform vec2 res;
uniform float t;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return v;
}

const vec2 SUN = vec2(0.0, 0.105);

vec3 sky(vec2 p){
  float y = max(p.y, 0.0);
  vec3 c = mix(vec3(1.00, 0.60, 0.32), vec3(0.93, 0.34, 0.44), smoothstep(0.0, 0.12, y));
  c = mix(c, vec3(0.44, 0.17, 0.48), smoothstep(0.10, 0.27, y));
  c = mix(c, vec3(0.13, 0.08, 0.30), smoothstep(0.24, 0.43, y));
  c = mix(c, vec3(0.03, 0.03, 0.12), smoothstep(0.40, 0.62, y));

  float d = length((p - SUN) * vec2(1.0, 1.08));
  c += vec3(1.0, 0.45, 0.22) * exp(-d * 6.5) * 0.62;
  c += vec3(1.0, 0.72, 0.42) * exp(-d * 17.0) * 0.55;
  float disk = smoothstep(0.083, 0.078, d);
  vec3 sunCol = mix(vec3(1.0, 0.50, 0.26), vec3(1.0, 0.95, 0.74), smoothstep(-0.06, 0.07, p.y - SUN.y));
  c = mix(c, sunCol, disk);

  // 星星
  vec2 g = floor(p * 260.0);
  float s = step(0.9965, hash(g)) * smoothstep(0.34, 0.55, y);
  c += s * (0.5 + 0.5 * sin(t * 1.7 + hash(g + 3.0) * 40.0)) * 0.8;

  // 雲：橫向拉長；朝太陽那側取樣比較稀的地方就是受光邊
  vec2 q = vec2(p.x * 2.3 + t * 0.008, p.y * 11.0);
  float n = fbm(q + fbm(q * 0.6) * 1.4);
  float band = smoothstep(0.045, 0.13, y) * (1.0 - smoothstep(0.30, 0.47, y));
  float cov = smoothstep(0.49, 0.76, n) * band;
  vec2 toSun = normalize(SUN - p + 0.0001);
  vec2 q2 = q + toSun * vec2(0.10, 0.55);
  float lit = clamp((n - fbm(q2 + fbm(q2 * 0.6) * 1.4)) * 4.2, 0.0, 1.0);
  float near = exp(-d * 2.3);
  vec3 body = mix(vec3(0.17, 0.08, 0.27), vec3(0.62, 0.20, 0.34), near);
  vec3 rim = mix(vec3(0.95, 0.36, 0.52), vec3(1.0, 0.76, 0.42), near);
  c = mix(c, mix(body, rim, lit), cov * 0.93);
  return c;
}

// 一層天際線：回傳覆蓋與窗燈
vec2 towers(vec2 p, float density, float tall, float seed){
  float x = p.x * density + seed;
  float i = floor(x), f = fract(x);
  float r = hash(vec2(i, seed));
  float clear = smoothstep(0.10, 0.34, abs(p.x));        // 太陽前面留空
  float h = (0.010 + r * r * tall) * mix(0.22, 1.0, clear);
  float w = 0.62 + 0.34 * hash(vec2(i, seed + 2.0));
  float inside = step(abs(f - 0.5), w * 0.5) * step(p.y, h);
  inside = max(inside, step(abs(f - 0.5), 0.035) * step(p.y, h + 0.018) * step(0.8, r)); // 天線
  vec2 cell = vec2(floor(p.x * density * 7.0), floor(p.y * 190.0));
  vec2 cf = vec2(fract(p.x * density * 7.0), fract(p.y * 190.0));
  float win = step(0.84, hash(cell + seed)) * step(0.25, cf.x) * step(cf.x, 0.75) * step(0.3, cf.y) * step(cf.y, 0.75);
  return vec2(inside, win * inside * step(p.y, h - 0.006));
}

vec3 land(vec2 p){
  vec3 c = sky(p);
  vec2 far = towers(p, 34.0, 0.060, 11.0);
  c = mix(c, vec3(0.43, 0.15, 0.36), far.x * 0.82);
  c += far.y * vec3(1.0, 0.70, 0.40) * 0.28;
  vec2 front = towers(p, 21.0, 0.098, 4.0);
  c = mix(c, vec3(0.12, 0.045, 0.17), front.x);
  float teal = step(0.8, hash(floor(p * vec2(147.0, 190.0)) + 9.0));
  c += front.y * mix(vec3(1.0, 0.76, 0.42), vec3(0.25, 0.95, 0.95), teal) * 0.85;
  c = mix(c, vec3(1.0, 0.52, 0.40), exp(-max(p.y, 0.0) * 75.0) * 0.38);   // 海平面薄霧
  return c;
}

void main(){
  // 原點在太陽正下方的海平面，單位是畫面高度
  vec2 p = (gl_FragCoord.xy - vec2(res.x * 0.70, res.y * 0.40)) / res.y;
  vec3 c;
  if (p.y >= 0.0) {
    c = land(p);
  } else {
    float d = -p.y;
    float z = 0.11 / (d + 0.012);                       // 透視：越近地平線浪越密
    vec2 w = vec2(p.x * z, z);
    float n1 = noise(vec2(w.x * 7.0 + t * 0.25, w.y * 13.0 - t * 1.1));
    float n2 = noise(vec2(w.x * 17.0 - t * 0.4, w.y * 31.0 - t * 1.9));
    float slope = (n1 - 0.5) + (n2 - 0.5) * 0.55;
    vec2 r = vec2(p.x + slope * 0.035 * (0.3 + d * 3.0), d * 0.92 + slope * (0.012 + d * 0.30));
    r.y = max(r.y, 0.001);
    vec3 refl = land(r);
    float fres = mix(0.88, 0.30, smoothstep(0.0, 0.36, d));
    c = mix(vec3(0.045, 0.022, 0.10), refl, fres);
    c *= 0.86 + slope * 0.42;
    // 太陽在水面拉出的碎光
    float path = exp(-abs(p.x + slope * 0.10) / (0.028 + d * 0.30));
    float spark = pow(noise(vec2(w.x * 26.0 + t * 0.7, w.y * 46.0 - t * 2.6)), 6.0);
    c += vec3(1.0, 0.66, 0.34) * path * (spark * 3.4 + smoothstep(0.55, 0.9, n1) * 0.45) * (1.0 - smoothstep(0.22, 0.42, d));
  }
  c *= 1.0 - 0.28 * pow(length((gl_FragCoord.xy / res - 0.5) * vec2(0.9, 0.8)), 2.0);
  c += (hash(gl_FragCoord.xy + fract(t) * 61.0) - 0.5) * 0.028;   // 底片顆粒
  gl_FragColor = vec4(c, 1.0);
}`;

  let wrap, gl, glCanvas, palmCanvas, uRes, uT, raf = 0, visible = true, last = 0, io, ro;

  // ---------- 棕櫚樹 ----------
  function seeded(n) { return () => (n = (n * 16807) % 2147483647) / 2147483647; }

  function frond(ctx, x, y, angle, len, droop, rnd) {
    const ex = x + Math.cos(angle) * len, ey = y + Math.sin(angle) * len + droop;
    const cx = x + Math.cos(angle) * len * 0.55, cy = y + Math.sin(angle) * len * 0.55 - len * 0.22;
    const at = (s) => {
      const u = 1 - s;
      return [u * u * x + 2 * u * s * cx + s * s * ex, u * u * y + 2 * u * s * cy + s * s * ey,
              2 * u * (cx - x) + 2 * s * (ex - cx), 2 * u * (cy - y) + 2 * s * (ey - cy)];
    };
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.lineWidth = Math.max(1, len * 0.022); ctx.stroke();
    for (let s = 0.06; s < 0.98; s += 0.028) {
      const [px, py, dx, dy] = at(s);
      const a = Math.atan2(dy, dx);
      const l = len * 0.30 * Math.sin(Math.PI * (s * 0.82 + 0.12)) * (0.8 + rnd() * 0.4);
      for (const side of [-1, 1]) {
        const la = a + side * (0.85 + rnd() * 0.3);
        const tx = px + Math.cos(la) * l, ty = py + Math.sin(la) * l + l * (0.35 + rnd() * 0.3);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + Math.cos(la) * l * 0.6 + 1.2, py + Math.sin(la) * l * 0.6, tx, ty);
        ctx.quadraticCurveTo(px + Math.cos(la) * l * 0.5 - 1.2, py + Math.sin(la) * l * 0.5 + 1, px, py);
        ctx.fill();
      }
    }
  }

  function palm(ctx, bx, by, tx, ty, size, seed) {
    const rnd = seeded(seed);
    const mx = bx + (tx - bx) * 0.12, my = by + (ty - by) * 0.6;
    const N = 46;
    for (let i = 0; i <= N; i++) {                       // 樹幹：一節一節疊上去
      const s = i / N, u = 1 - s;
      const x = u * u * bx + 2 * u * s * mx + s * s * tx;
      const y = u * u * by + 2 * u * s * my + s * s * ty;
      const w = size * (0.075 - 0.040 * s);
      ctx.fillStyle = "#12061c";
      ctx.beginPath(); ctx.ellipse(x, y, w, Math.max(2, Math.abs(by - ty) / N), 0, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,138,92,0.34)";          // 朝太陽那側的反光
      ctx.fillRect(x - w, y - 1, Math.max(1, w * 0.22), 1.6);
    }
    const angles = [-3.05, -2.55, -2.05, -1.55, -1.05, -0.55, -0.08, 0.45, 2.7, -2.3, -0.8];
    angles.forEach((a, i) => {
      const dark = i % 3 === 0 ? "#1b0a26" : "#0c0314";
      ctx.fillStyle = dark; ctx.strokeStyle = dark;
      frond(ctx, tx, ty, a + (rnd() - 0.5) * 0.25, size * (0.62 + rnd() * 0.38),
            size * (0.16 + rnd() * 0.30), rnd);
    });
    ctx.fillStyle = "#14071d";
    for (const [dx, dy] of [[-4, 4], [4, 5], [0, 8]]) { ctx.beginPath(); ctx.arc(tx + dx, ty + dy, size * 0.045, 0, 7); ctx.fill(); }
  }

  function drawPalms(w, dpr) {
    palmCanvas.width = Math.round(w * dpr);
    palmCanvas.height = Math.round(HEIGHT * dpr);
    const ctx = palmCanvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    palm(ctx, w * 0.99, HEIGHT + 10, w * 0.90, 78, 78, 12345);
    palm(ctx, w * 1.04, HEIGHT + 10, w * 0.995, 138, 48, 999);
    palm(ctx, w * 0.02, HEIGHT + 10, w * 0.075, 150, 46, 4242);
  }

  // ---------- WebGL ----------
  function setupGL() {
    gl = glCanvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
    if (!gl) return false;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn("港討：實景著色器失敗", gl.getShaderInfoLog(sh)); return false; }
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    uRes = gl.getUniformLocation(prog, "res");
    uT = gl.getUniformLocation(prog, "t");
    return true;
  }

  function resize() {
    if (!wrap) return;
    const w = wrap.clientWidth;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);   // 再高手機會發熱，看不出差別
    glCanvas.width = Math.round(w * dpr);
    glCanvas.height = Math.round(HEIGHT * dpr);
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    drawPalms(w, Math.min(window.devicePixelRatio || 1, 2));
    paint(last);
  }

  function paint(ms) {
    gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
    gl.uniform1f(uT, (ms / 1000) % 600);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(ms) {
    raf = requestAnimationFrame(loop);
    if (ms - last < 33) return;        // 30fps 就夠
    last = ms;
    paint(ms);
  }

  function sync() {
    const run = wrap && visible && !document.hidden && !still.matches;
    if (run && !raf) raf = requestAnimationFrame(loop);
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function start() {
    if (wrap) return;
    // 單篇貼文頁 /p/N 有一個之後會被移除的預渲染刊頭，要掛在主程式那個上面
    const host = document.querySelector("#app > .topbar") || document.querySelector(".topbar");
    if (!host) return;
    wrap = document.createElement("div");
    wrap.className = "vice-scene";
    wrap.setAttribute("aria-hidden", "true");
    glCanvas = document.createElement("canvas");
    palmCanvas = document.createElement("canvas");
    palmCanvas.className = "vice-palms";
    wrap.append(glCanvas, palmCanvas);
    if (!setupGL()) { wrap = null; return; }
    host.prepend(wrap);
    host.classList.add("has-scene");
    ro = new ResizeObserver(resize); ro.observe(wrap);
    io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }); io.observe(wrap);
    resize();
    sync();
  }

  function stop() {
    if (!wrap) return;
    cancelAnimationFrame(raf); raf = 0;
    ro.disconnect(); io.disconnect();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    wrap.parentElement?.classList.remove("has-scene");
    wrap.remove();
    wrap = null;
  }

  const apply = () => (root.dataset.theme === "vice" ? start() : stop());
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  document.addEventListener("visibilitychange", sync);
  still.addEventListener("change", sync);
  apply();
})();
