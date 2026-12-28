"""HLSL of the Custom nodes. Every entry: inputs (name, components), components returned, code. tools/ue/test_kit.py compiles and runs them outside Unreal."""

NODES = dict(
    # normal map with adjustable strength; N is already unpacked to -1..1
    NormalStrength=([('N', 3), ('Strength', 1)], 3, 'return normalize(float3(N.xy * Strength, max(N.z, 0.05)));'),

    # number of the article: the vertex colour index (centre of a 1/256 column in UV1.x) plus the value of the instance
    ArticleDye=([('UV1', 2), ('Article', 1)], 2, 'float k = floor(UV1.x * 256.0) + floor(Article + 0.5); return float2((fmod(k, 256.0) + 0.5) / 256.0, 0.5);'),

    # picks one cell of a label sheet. Sheet = x, y, width, height of a cell (0..1); Count = 0: plain texture
    ArticleLabel=([('UV0', 2), ('UV1', 2), ('Article', 1), ('Sheet', 4), ('Columns', 1), ('Count', 1)], 2, '''if (Count < 0.5) return UV0;
float k = fmod(fmod(floor(UV1.x * 256.0) + floor(Article + 0.5), 256.0), Count);
float2 cell = float2(fmod(k, Columns), floor(k / Columns));
return Sheet.xy + (cell + clamp(UV0, 0.004, 0.996)) * Sheet.zw;'''),

    # rooms behind the windows: a ray into a box whose walls show one of 16 photographs. UV: one unit = one bay x one floor, V down.
    # View: from the surface to the camera, tangent space (x = +U, y = +V, z = out of the wall). Distance in cm.
    WindowRoom=([('UV', 2), ('View', 3), ('Distance', 1), ('Rooms', 't')], 4, '''float2 id = floor(UV), f = frac(UV);
float2 cellSize = float2(2.4, 3.45); float depth = 4.2;
float3 h = frac(sin(float3(dot(id, float2(12.9898, 78.233)), dot(id, float2(39.346, 11.135)), dot(id, float2(73.156, 52.235)))) * 43758.5453);
float3 v = normalize(View); float3 d = float3(-v.xy, max(v.z, 0.03));
float2 p = f * cellSize;
float2 wall = lerp(p, cellSize - p, step(0.0, d.xy)) / (abs(d.xy) + 0.0001);
float t = min(depth / d.z, min(wall.x, wall.y));
float z = clamp(d.z * t, 0.0, depth); float2 q = (p + d.xy * t) / cellSize;
float focal = depth * 0.82, s = focal / (focal + z); float2 c = float2(0.5, 0.46);
q = clamp(c + (q - c) * s, 0.006, 0.994);
float room = floor(h.x * 15.99); float2 atlas = float2(fmod(room, 4.0), floor(room / 4.0));
float lod = clamp(log2(max(Distance * 0.0018, 1.0)), 0.0, 5.0);
float3 rgb = Texture2DSampleLevel(Rooms, RoomsSampler, (atlas + q) / 4.0, lod).rgb;
float blind = h.y > 0.55 ? (h.y - 0.55) * 1.6 : 0.0;
if (f.y < blind) rgb = lerp(float3(0.42, 0.41, 0.38), float3(0.30, 0.29, 0.27), step(0.5, frac(f.y * 46.0)));
return float4(rgb, h.z > 0.35 ? 1.0 : 0.12);'''),

    # leaf: darker towards the edge, pale middle vein
    LeafVein=([('UV', 2), ('Color', 3)], 3, 'float x = abs(UV.x - 0.5); return Color * (0.82 + 0.3 * smoothstep(0.42, 0.0, x)) + 0.03 * smoothstep(0.03, 0.0, x);'),
)
