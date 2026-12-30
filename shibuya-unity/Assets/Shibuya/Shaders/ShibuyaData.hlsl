// What a surface of the city looks like. The rest of the shader is HDRP's own Lit, see Editor/ShibuyaShader.cs.
// UV0: texture, V points down. UV3: texel of the palette. Kinds: surface, variant (articles in shops), sign, window, leaf.
#define GetSurfaceAndBuiltinData LitSurfaceAndBuiltinData
#include "Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/LitData.hlsl"
#undef GetSurfaceAndBuiltinData

SAMPLER(sampler_trilinear_repeat_aniso8); // not the one of the colour map: passes for depth and motion have no colour, Unity then refuses the borrowed sampler
float2 Flip(float2 uv) { return float2(uv.x, 1.0 - uv.y); }
#ifdef SHADER_STAGE_RAY_TRACING
#define TAKE(map, uv) SAMPLE_TEXTURE2D_LOD(map, sampler_trilinear_repeat_aniso8, Flip(uv), 0)
#define TAKE_CELL(map, uv, dx, dy) TAKE(map, uv)
#else
#define TAKE(map, uv) SAMPLE_TEXTURE2D(map, sampler_trilinear_repeat_aniso8, Flip(uv))
#define TAKE_CELL(map, uv, dx, dy) SAMPLE_TEXTURE2D_GRAD(map, sampler_trilinear_repeat_aniso8, Flip(uv), dx, dy)
#endif
#define TAKE_POINT(map, uv) SAMPLE_TEXTURE2D_LOD(map, s_point_clamp_sampler, Flip(uv), 0)

float Hash(float2 p) { return frac(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453); }
// rings of falling drops on still water, as a slope: every cell of 22 cm is hit again and again, each time in another place
float2 Ripples(float2 p)
{
    float2 slope = 0.0; for (int k = 0; k < 2; k++)
    {
        float2 q = p * 4.5 + k * 7.37, i = floor(q); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
        {
            float2 c = i + float2(x, y); float t = _Time.y * 1.15 + Hash(c + k * 3.1), turn = floor(t), age = t - turn; float2 d = q - c - float2(Hash(c + turn * 1.7), Hash(c + turn * 2.3 + 5.0)); float r = length(d) + 1e-4, off = (r - age * 0.95) * 26.0; slope += d / r * sin(off) * exp(-off * off * 0.09) * (1.0 - age) * (1.0 - age) * step(Hash(c + turn * 0.37 + 9.0), 0.5);
        }
    }
    return slope * 0.07;
}
float Noise(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3.0 - 2.0 * f); return lerp(lerp(Hash(i), Hash(i + float2(1, 0)), f.x), lerp(Hash(i + float2(0, 1)), Hash(i + 1.0), f.x), f.y); }
// number of the article: column of the dye strip in the mesh plus the value of the copy (Renderer.SetShaderUserValue)
float ArticleNumber(float2 pal, float copy) { return fmod(floor(pal.x * 256.0) + copy, 256.0); }
// one cell of a label sheet; count = 0: plain texture
float2 ArticleCell(float2 uv, float number, float4 sheet, float columns, float count)
{
    if (count < 0.5) return uv;
    float k = fmod(number, count); return sheet.xy + (float2(fmod(k, columns), floor(k / columns)) + clamp(uv, 0.004, 0.996)) * sheet.zw;
}
// rooms behind the windows: a ray into a box whose walls show one of 16 photographs. uv: one unit = one bay x one floor.
// view: from the surface to the camera, x = +U, y = +V, z = out of the wall. Returns the place in the sheet; lit = 1 or nearly dark
float2 WindowRoom(float2 uv, float3 view, float px, out float blind, out float lit, out float4 plain)
{
    float2 id = floor(uv), f = frac(uv), size = float2(2.4, 3.45); float depth = 4.2;
    float3 h = frac(sin(float3(dot(id, float2(12.9898, 78.233)), dot(id, float2(39.346, 11.135)), dot(id, float2(73.156, 52.235)))) * 43758.5453);
    float3 d = float3(-view.xy, max(view.z, 0.03)); float2 p = f * size, wall = lerp(p, size - p, step(0.0, d.xy)) / (abs(d.xy) + 0.0001);
    float t = min(depth / d.z, min(wall.x, wall.y)), z = clamp(d.z * t, 0.0, depth); float2 q = (p + d.xy * t) / size;
    plain = 0.0;
    if (t * d.z < depth - 0.001) // not the wall at the back: a ceiling with lamps, plain side walls, a floor. The photograph would only be smeared over them
    {
        if (wall.y < wall.x)
        {
            if (d.y < 0.0) { float2 g = float2(abs(q.x * size.x - 1.2) - 0.55, abs(frac(z / 1.4) - 0.5) * 1.4 - 0.11); float soft = 0.01 + px * 2.0; plain = float4(lerp(float3(0.34, 0.33, 0.31), 2.6, lerp(saturate(0.5 - max(g.x, g.y) / soft), 0.072, smoothstep(0.1, 0.5, soft))), 1.0); }
            else plain = float4(0.10, 0.09, 0.08, 1.0);
        }
        else plain = float4(float3(0.40, 0.385, 0.36) * (0.62 + 0.38 * smoothstep(1.0, 0.0, q.y)), 1.0);
        plain.rgb *= 1.0 - 0.35 * z / depth;
    }
    q = clamp(plain.a > 0.0 ? float2(0.5, 0.5) : float2((q.x - 0.5) * 0.94 + 0.5, q.y * 0.94 + 0.03), 0.006, 0.994); float room = floor(h.x * 15.99); if (abs(room - floor(Hash(id - float2(1, 0)) * 15.99)) < 0.5 || abs(room - floor(Hash(id - float2(0, 1)) * 15.99)) < 0.5) room = fmod(room + 5.0, 16.0); if (h.y < 0.5) q.x = 1.0 - q.x; // no two alike side by side
    blind = h.y > 0.55 && f.y < (h.y - 0.55) * 1.6 ? lerp(1.0, 0.72, step(0.5, frac(f.y * 46.0))) : 0.0; lit = h.z > 0.45 ? 0.3 + 1.2 * frac(h.z * 11.0) : 0.05; // some offices are empty, and no two are equally bright
    return (float2(fmod(room, 4.0), floor(room / 4.0)) + q) / 4.0;
}

// noise with its slope, so that a line on it can be measured in metres
float3 NoiseSlope(float2 p)
{
    float2 i = floor(p), f = frac(p), u = f * f * (3.0 - 2.0 * f); float a = Hash(i), b = Hash(i + float2(1, 0)), c = Hash(i + float2(0, 1)), k = a - b - c + Hash(i + 1.0);
    return float3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, 6.0 * f * (1.0 - f) * float2(b - a + k * u.y, c - a + k * u.x));
}
// how much of a point px wide is covered by a crack of this half width
float Crack(float2 p, float often, float wide, float px) { float3 n = NoiseSlope(p * often); float s = length(n.yz); return saturate((wide - abs(n.x - 0.5) / max(s, 0.3) / often) / max(px, 0.0015) + 0.5) * min(1.0, 2.0 * wide / px) * smoothstep(0.2, 0.5, s); }
// what years of traffic do to a road, in metres of the city: repaired rectangles, sealed and fine cracks, oil, grit; white lines wear off in flakes
void Street(float2 p, float kind, inout float3 color, inout float rough)
{
#ifdef SHADER_STAGE_RAY_TRACING
    float px = 0.02;
#else
    float px = max(max(length(ddx(p)), length(ddy(p))), 0.0004);
#endif
    if (kind > 1.5) // paint
    {
        float w = Noise(p * 2.1) * 0.24 + Noise(p * 8.7) * 0.2 + Noise(p * 37.0) * 0.26 * saturate(1.4 - px * 30.0) + Noise(p * 113.0) * 0.3 * saturate(1.4 - px * 90.0) + 0.13 * saturate(px * 30.0 - 0.4) + 0.15 * saturate(px * 90.0 - 0.4), gone = smoothstep(0.58, 0.66, w) * 0.85; color = lerp(color * lerp(0.88, 1.0, Noise(p * 0.9)), 0.075, gone); rough = lerp(rough, 0.85, gone); return;
    }
    float2 q = p + (float2(Noise(p * 1.3), Noise(p * 1.3 + float2(9.1, 0.0))) - 0.5) * 0.5; if (px < 0.03) q += (float2(Noise(p * 9.0 + float2(3.1, 0.0)), Noise(p * 9.0 + float2(0.0, 4.7))) - 0.5) * 0.07; if (px < 0.006) q += (float2(Noise(p * 41.0), Noise(p * 41.0 + float2(7.0, 0.0))) - 0.5) * 0.014;
    float where = Noise(p * 0.21 + float2(3.0, 0.0)), seal = Crack(q, 0.17, 0.009 + 0.012 * Noise(p * 2.3), px) * smoothstep(0.46, 0.56, Noise(p * 0.09 + float2(5.0, 0.0))), hair = px > 0.02 || where < 0.56 ? 0.0 : max(Crack(q + float2(3.0, 8.0), 0.9, 0.0016 + 0.002 * Noise(p * 5.0), px) * smoothstep(0.56, 0.7, where), Crack(q + float2(40.0, 0.0), 2.1, 0.0014, px) * smoothstep(0.68, 0.8, where));
    const float2 cell = float2(7.4, 4.6); float2 g = float2(p.x * 0.94 + p.y * 0.342, p.y * 0.94 - p.x * 0.342) / cell, id = floor(g), f = frac(g); float h = Hash(id), k = Hash(id + 7.31);
    float2 lo = 0.06 + 0.3 * float2(k, frac(h * 17.0)), hi = lo + 0.26 + 0.34 * float2(frac(h * 31.0), frac(k * 23.0)), e = min(f - lo, hi - f) * cell; float inside = min(e.x, e.y) + (Noise(p * 23.0) - 0.5) * 0.02;
    if (h > 0.74) { float soft = 0.008 + px; color *= lerp(1.0, 0.68 + 0.24 * k, smoothstep(-soft, soft, inside)); rough = lerp(rough, 0.8, 0.5 * step(0.0, inside)); color = lerp(color, 0.02, (1.0 - smoothstep(0.007, 0.014 + px, abs(inside))) * 0.65 * min(1.0, 0.03 / px)); }
    float2 o = float2(q.x * 0.8 - q.y * 0.6, q.x * 0.6 + q.y * 0.8); float oil = Noise(o * 0.8 + 31.0) * 0.5 + Noise(o * 2.1 + float2(5.0, 0.0)) * 0.3 + Noise(o * 6.3 + float2(0.0, 9.0)) * 0.2;
    color = lerp(lerp(color, 0.02, seal * 0.85), 0.018, hair * 0.8); rough = lerp(rough, 0.62, seal); color *= 1.0 - 0.3 * smoothstep(0.6, 0.8, oil);
    float grit = saturate(1.5 - px * 160.0); if (grit > 0.0) { float s = Noise(p * 190.0); color *= 1.0 + (s - 0.5) * 0.9 * grit; rough = saturate(rough + (s - 0.5) * 0.2 * grit); }
}

// how much of the surroundings the ground still sees next to feet and beside or under cars; people and cars are not in the baked light
float Touch(float3 p, out float under)
{
    under = 0.0; float open = 1.0; int n = min(48, int(_ShibuyaTouch.x)), m = min(16, int(_ShibuyaTouch.y));
    [loop] for (int i = 0; i < n; i++) { float3 d = p - _ShibuyaFeet[i].xyz; float q = dot(d.xz, d.xz); if (q < 2.5 && abs(d.y) < 0.3) open *= 1.0 - _ShibuyaFeet[i].w * (0.5 * exp(-q * 15.0) + 0.32 * exp(-q * 2.6)); }
    [loop] for (int k = 0; k < m; k++)
    {
        float2 d = p.xz - _ShibuyaCarAt[k].xy, e = _ShibuyaCarAt[k].zw; float2 q = abs(float2(d.x * e.x - d.y * e.y, d.x * e.y + d.y * e.x)) - _ShibuyaCarBox[k].xy; if (max(q.x, q.y) > 1.6 || abs(p.y - _ShibuyaCarBox[k].z) > 0.3) continue;
        float far = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), s = _ShibuyaCarBox[k].w; open *= 1.0 - s * (0.62 * smoothstep(0.22, -0.3, far) + 0.33 * smoothstep(1.5, 0.0, far)); under = max(under, s * smoothstep(0.05, -0.35, far));
    }
    return open;
}

void GetSurfaceAndBuiltinData(FragInputs input, float3 V, inout PositionInputs posInput, out SurfaceData surfaceData, out BuiltinData builtinData RAY_TRACING_OPTIONAL_PARAMETERS)
{
#if !defined(SHADER_STAGE_RAY_TRACING) && defined(LOD_FADE_CROSSFADE)
    LODDitheringTransition(ComputeFadeMaskSeed(V, posInput.positionSS), unity_LODFade.x);
#endif
    ApplyDoubleSidedFlipOrMirror(input, GetDoubleSidedConstants());
    float2 uv = input.texCoord0.xy, pal = input.texCoord3.xy; float3 N = normalize(input.tangentToWorld[2]), T = input.tangentToWorld[0], B = input.tangentToWorld[1];
    float4 paint = TAKE_POINT(_Palette, pal); float3 paintOrm = TAKE_POINT(_PaletteOrm, pal).rgb, color = paint.rgb, glow = 0.0, n = float3(0.0, 0.0, 1.0); float rough = paintOrm.g, metal = paintOrm.b, ao = 1.0; float3 place = GetAbsolutePositionWS(input.positionRWS);
    float nits = lerp(_ShibuyaGlow.x, _ShibuyaGlow.y, _ShibuyaNight);
    if (_ShibuyaOutdoor.z > 9.5) // lamps of the signals: 10 11 12 one road, 13 14 15 the other, 16 17 walkers
    {
        float l = _ShibuyaOutdoor.z - 10.0; bool on = l > 5.5 ? abs(_ShibuyaLamps.z - (l > 6.5 ? 2.0 : 0.0)) < 0.5 : abs((l > 2.5 ? _ShibuyaLamps.y : _ShibuyaLamps.x) - fmod(l, 3.0)) < 0.5; nits *= on ? 1.0 : 0.0003;
    }

#if defined(_KIND_VARIANT)
    float number = ArticleNumber(pal, float(unity_RendererUserValue & 255u)); float2 at = ArticleCell(uv, number, _ShibuyaSheet, _ShibuyaCells.x, _ShibuyaCells.y), scale = _ShibuyaCells.y < 0.5 ? 1.0 : _ShibuyaSheet.zw;
    #ifdef SHADER_STAGE_RAY_TRACING
    float2 dx = 0.0, dy = 0.0;
    #else
    float2 dx = ddx(uv) * scale, dy = ddy(uv) * scale;
    #endif
    float3 ink = TAKE_CELL(_BaseColorMap, at, dx, dy).rgb; color = ink * lerp(1.0, SAMPLE_TEXTURE2D_LOD(_Dyes, s_point_clamp_sampler, float2((number + 0.5) / 256.0, 0.5), 0).rgb, _ShibuyaCells.z); n = TAKE_CELL(_NormalMap, at, dx, dy).rgb * 2.0 - 1.0; rough = _ShibuyaRough.x; metal = 0.0; glow = ink * nits;
#elif defined(_KIND_SIGN)
    float3 ink = TAKE(_BaseColorMap, uv).rgb; color = ink * 0.45; rough = 0.35; metal = 0.0; glow = ink * nits;
#elif defined(_KIND_WINDOW)
    float blind, lit; float3 v = normalize(float3(dot(V, normalize(T)), dot(V, normalize(B)), max(dot(V, N), 0.03))); float4 plain; float2 at = WindowRoom(uv, v, length(input.positionRWS) * 0.0012, blind, lit, plain); float lod = clamp(log2(max(length(input.positionRWS) * 0.18, 1.0)), 0.0, 5.0);
    float3 room = blind > 0.0 ? float3(0.42, 0.41, 0.38) * blind : SAMPLE_TEXTURE2D_LOD(_BaseColorMap, sampler_trilinear_repeat_aniso8, Flip(at), plain.a > 0.0 ? 7.0 : lod).rgb; if (plain.a > 0.0 && blind == 0.0) { float grey = max(0.02, dot(room, float3(0.2126, 0.7152, 0.0722))); room = plain.rgb * lerp(1.0, room / grey, 0.45) * lerp(0.55, 1.0, saturate(grey * 2.5)); } color = room * 0.12; rough = 0.04; metal = 0.0; glow = room * lit * nits;
#elif defined(_KIND_LEAF)
    float across = abs(uv.x - 0.5); color = color * (0.82 + 0.3 * smoothstep(0.42, 0.0, across)) + 0.03 * smoothstep(0.03, 0.0, across); color = max(0.0, lerp(dot(color, float3(0.2126, 0.7152, 0.0722)).xxx, color, 1.25)); rough = max(rough, 0.62); ao = 0.6;
#else
    float3 scan = TAKE(_BaseColorMap, uv).rgb, orm = TAKE(_MaskMap, uv).rgb; n = TAKE(_NormalMap, uv).rgb * 2.0 - 1.0; n.xy *= _ShibuyaRough.z; glow = (_ShibuyaCells.w > 0.5 ? paint.rgb * paint.a : scan) * nits;
    color = min(paint.rgb * scan * _ShibuyaTint.rgb, 0.9); rough *= _ShibuyaRough.x + _ShibuyaRough.y * orm.g; metal = saturate(metal + orm.b); ao = orm.r; if (_ShibuyaOutdoor.z > 9.5) color *= 0.06; // dark glass in front of the lamps
    if (_ShibuyaOutdoor.x > 0.0) // metal of the street is painted, anodised or zinc plated and weathered: bare metal would mirror the blue sky
    {
        float coat = metal * smoothstep(0.12, 0.3, rough); color *= lerp(1.0, 0.62, coat); metal *= lerp(1.0, 0.22, coat); rough = lerp(rough, max(rough, 0.48), coat);
    }
    if (_ShibuyaOutdoor.x > 0.0) // dirt that does not repeat with the texture: large patches, and splashes on the lowest half metre of walls
    {
        float2 q = abs(N.y) > 0.6 ? place.xz : float2(place.x + place.z, place.y * 0.6); float blotch = Noise(q * 0.37) * 0.6 + Noise(q * 1.9) * 0.4; color *= lerp(1.0, 0.74 + 0.42 * blotch, _ShibuyaOutdoor.x);
        if (abs(N.y) < 0.6) color *= lerp(1.0, 0.7 + 0.3 * smoothstep(0.1, 0.75, place.y - 0.25 * blotch), _ShibuyaOutdoor.x);
    }
    if (_ShibuyaOutdoor.w > 0.5) Street(place.xz, _ShibuyaOutdoor.w, color, rough);
    if (_ShibuyaOutdoor.y * _ShibuyaWet > 0.0 && N.y > 0.8) // rain on the ground: darker, smoother, puddles in the low spots
    {
        float wet = _ShibuyaOutdoor.y * _ShibuyaWet, deep = Noise(place.xz * 0.45) * 0.7 + Noise(place.xz * 2.3) * 0.3, edge = max(0.004, 0.0011 * length(input.positionRWS)), pool = smoothstep(0.595 - edge, 0.595 + edge, deep) * wet; /* a wide edge would shine as a white line */ color *= lerp(1.0, 0.55, wet); rough = lerp(lerp(rough, rough * 0.55, wet), 0.05, pool); n = lerp(n, float3(Ripples(place.xz) * smoothstep(0.59, 0.64, deep) * (1.0 - smoothstep(6.0, 22.0, length(input.positionRWS))), 1.0), pool);
    }
    #if SHADERPASS != SHADERPASS_LIGHT_TRANSPORT
    if (_ShibuyaTouch.x + _ShibuyaTouch.y > 0.5 && N.y > 0.8) { float under, open = Touch(place, under); ao *= open; color *= 1.0 - 0.7 * under; }
    #endif
#endif
    n.z = max(n.z, 0.05); float3 world = SafeNormalize(n.x * T + n.y * B + n.z * input.tangentToWorld[2]);

    ZERO_INITIALIZE(SurfaceData, surfaceData);
    surfaceData.materialFeatures = MATERIALFEATUREFLAGS_LIT_STANDARD; surfaceData.baseColor = color; surfaceData.perceptualSmoothness = 1.0 - clamp(rough, 0.03, 1.0); surfaceData.metallic = metal; surfaceData.ambientOcclusion = ao; surfaceData.specularOcclusion = 1.0;
    surfaceData.normalWS = world; surfaceData.geomNormalWS = input.tangentToWorld[2]; surfaceData.tangentWS = T; surfaceData.specularColor = 0.0; surfaceData.ior = 1.0; surfaceData.transmittanceColor = 1.0; surfaceData.atDistance = 1.0;

#if HAVE_DECALS && !defined(SHADER_STAGE_RAY_TRACING)
    if (_EnableDecals)
    {
        float alpha = 1.0; DecalSurfaceData decal = GetDecalSurfaceData(posInput, input, alpha);
    #ifdef DECAL_SURFACE_GRADIENT
        float3 gradient = SurfaceGradientFromPerturbedNormal(N, surfaceData.normalWS); ApplyDecalToSurfaceData(decal, input.tangentToWorld[2], surfaceData, gradient); surfaceData.normalWS = SurfaceGradientResolveNormal(N, gradient);
    #else
        ApplyDecalToSurfaceData(decal, input.tangentToWorld[2], surfaceData);
    #endif
    }
#endif
#if defined(DEBUG_DISPLAY)
    ApplyDebugToSurfaceData(input.tangentToWorld, surfaceData);
#endif
    surfaceData.specularOcclusion = GetSpecularOcclusionFromAmbientOcclusion(ClampNdotV(dot(surfaceData.normalWS, V)), surfaceData.ambientOcclusion, PerceptualSmoothnessToRoughness(surfaceData.perceptualSmoothness));
    surfaceData.specularOcclusion *= lerp(lerp(0.3, 1.0, saturate(surfaceData.perceptualSmoothness * 2.0 - 0.5)), 1.0, surfaceData.metallic); // carpet, brick and plaster are full of small holes that swallow reflections; without this a white haze lies on dark colours
    surfaceData.tangentWS = Orthonormalize(surfaceData.tangentWS, surfaceData.normalWS);
#if !defined(SHADER_STAGE_RAY_TRACING)
    surfaceData.perceptualSmoothness = GeometricNormalFiltering(surfaceData.perceptualSmoothness, input.tangentToWorld[2], 0.1, 0.2); // no glitter on small bumps
#endif
    input.texCoord1 = 0.0; input.texCoord2 = 0.0;
    GetBuiltinData(input, V, posInput, surfaceData, 1.0, surfaceData.normalWS, 0.0, glow, builtinData);
    RAY_TRACING_OPTIONAL_ALPHA_TEST_PASS
}
