"""Compiles the HLSL of the kit's Custom nodes with Slang and runs it on the processor.

    python tools/ue/test_shaders.py <source assets> <Content/Python> <picture.png>      (needs slangpy)
"""
import sys, numpy as np, slangpy as spy, tempfile, os; from PIL import Image
SRC, PY, OUT = sys.argv[1:4]; sys.path.insert(0, PY); sys.dont_write_bytecode = True; from shibuya_shaders import NODES
T = {1: 'float', 2: 'float2', 3: 'float3', 4: 'float4'}; src = 'StructuredBuffer<float4> Rooms_; float4 photo(float2 uv) { int2 p = clamp(int2(uv * 2048), 0, 2047); return Rooms_[p.y * 2048 + p.x]; }\n#define Texture2DSampleLevel(t, s, uv, l) photo(uv)\n'
for n, (ins, size, code) in NODES.items(): src += f"{T[size]} {n}({', '.join(f'{T[t]} {i}' for i, t in ins if t != 't')}) {{\n{code}\n}}\n"
src += '''RWStructuredBuffer<float4> Out; uniform int W; uniform int Hh;
[shader("compute")] [numthreads(1,1,1)] void picture(uint3 id : SV_DispatchThreadID) { // a wall of 12 x 6 windows seen at an angle
  float2 s = (float2(id.xy) + 0.5) / float2(W, Hh) * 2.0 - 1.0; s.x *= float(W) / Hh; float3 o = float3(2, 9, 13); float3 f = normalize(float3(9, 6, 0) - o); float3 r = normalize(cross(float3(0, -1, 0), f)); float3 u = cross(f, r); float3 d = normalize(f * 1.3 + r * s.x - u * s.y); float t = -o.z / d.z; float3 p = o + d * t; float2 uv = float2(p.x / 2.4, p.y / 3.45); float4 c = 0;
  if (t > 0) { c = WindowRoom(uv, -d, t * 100); float2 e = min(frac(uv), 1 - frac(uv)) * float2(2.4, 3.45); if (min(e.x, e.y) < 0.05) c = float4(.1, .1, .1, 1); }
  Out[id.y * W + id.x] = float4(c.rgb * lerp(.35, 1, c.a), 1); }
RWStructuredBuffer<float2> Lab; StructuredBuffer<float4> Q;
[shader("compute")] [numthreads(1,1,1)] void labels(uint3 id : SV_DispatchThreadID) { float4 q = Q[id.x]; Lab[id.x * 2] = ArticleLabel(float2(.25, .75), float2((q.x + .5) / 256, .5), q.y, float4(.1, .2, .05, .04), 7, q.z); Lab[id.x * 2 + 1] = ArticleDye(float2((q.x + .5) / 256, .5), q.y); }
RWStructuredBuffer<float3> Rest;
[shader("compute")] [numthreads(1,1,1)] void rest(uint3 id : SV_DispatchThreadID) { Rest[0] = NormalStrength(float3(.3, -.2, .93), 2); Rest[1] = LeafVein(float2(.5, .5), float3(.2, .3, .1)); }
'''
d = spy.create_device(type=spy.DeviceType.cpu); tmp = tempfile.mkdtemp(); open(tmp + '/kit.slang', 'w').write(src); m = d.load_module(tmp + '/kit.slang'); go = lambda e: d.create_compute_kernel(m.link_program_kernel(e)) if hasattr(m, 'link_program_kernel') else d.create_compute_kernel(d.link_program([m], [m.entry_point(e)]))
W, Hh = 960, 480; im = Image.open(SRC + '/Textures/T_Rooms.jpg').convert('RGBA').resize((2048, 2048)); a = (np.asarray(im) / 255.).astype('f4'); a[..., :3] **= 2.2
B = spy.BufferUsage; tex = d.create_buffer(element_count=2048 * 2048, struct_size=16, usage=B.shader_resource, data=a.copy())
out = d.create_buffer(element_count=W * Hh, struct_size=16, usage=B.unordered_access | B.shader_resource); go('picture').dispatch(thread_count=[W, Hh, 1], vars=dict(Rooms_=tex, Out=out, W=W, Hh=Hh)); p = np.frombuffer(out.to_numpy().tobytes(), 'f4').reshape(Hh, W, 4); assert np.isfinite(p).all(); Image.fromarray(((p[..., :3].clip(0, 1) ** (1 / 2.2)) * 255).astype('u1')).save(OUT)
rng = np.random.RandomState(0); q = np.zeros((500, 4), 'f4'); q[:, 0] = rng.randint(0, 256, 500); q[:, 1] = rng.randint(0, 256, 500); q[:, 2] = rng.choice([0, 5, 24, 42], 500); qb = d.create_buffer(element_count=500, struct_size=16, usage=B.shader_resource, data=q); lab = d.create_buffer(element_count=1000, struct_size=8, usage=B.unordered_access | B.shader_resource); go('labels').dispatch(thread_count=[500, 1, 1], vars=dict(Q=qb, Lab=lab)); r = np.frombuffer(lab.to_numpy().tobytes(), 'f4').reshape(500, 2, 2)
k = (q[:, 0] + q[:, 1]) % 256; n = np.maximum(q[:, 2], 1); c = k % n; want = np.where(q[:, 2:3] > 0, np.c_[.1 + (c % 7 + .25) * .05, .2 + (c // 7 + .75) * .04], (.25, .75)); e1 = np.abs(r[:, 0] - want).max(); e2 = np.abs(r[:, 1, 0] - (k + .5) / 256).max(); print('nodes', len(NODES), 'compiled; label error', e1, 'dye error', e2); assert max(e1, e2) < 1e-4
