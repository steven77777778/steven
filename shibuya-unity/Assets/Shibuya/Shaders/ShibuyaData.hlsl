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
float2 WindowRoom(float2 uv, float3 view, out float blind, out float lit)
{
    float2 id = floor(uv), f = frac(uv), size = float2(2.4, 3.45); float depth = 4.2;
    float3 h = frac(sin(float3(dot(id, float2(12.9898, 78.233)), dot(id, float2(39.346, 11.135)), dot(id, float2(73.156, 52.235)))) * 43758.5453);
    float3 d = float3(-view.xy, max(view.z, 0.03)); float2 p = f * size, wall = lerp(p, size - p, step(0.0, d.xy)) / (abs(d.xy) + 0.0001);
    float t = min(depth / d.z, min(wall.x, wall.y)), z = clamp(d.z * t, 0.0, depth), focal = depth * 0.82; float2 q = (p + d.xy * t) / size, c = float2(0.5, 0.46);
    q = clamp(c + (q - c) * focal / (focal + z), 0.006, 0.994); float room = floor(h.x * 15.99);
    blind = h.y > 0.55 && f.y < (h.y - 0.55) * 1.6 ? lerp(1.0, 0.72, step(0.5, frac(f.y * 46.0))) : 0.0; lit = h.z > 0.45 ? 0.3 + 1.2 * frac(h.z * 11.0) : 0.05; // some offices are empty, and no two are equally bright
    return (float2(fmod(room, 4.0), floor(room / 4.0)) + q) / 4.0;
}

// what years of traffic do to a road, in metres of the city: repaired rectangles with sealed edges, sealed cracks, oil, grit; white lines wear off
void Street(float2 p, float kind, inout float3 color, inout float rough)
{
#ifdef SHADER_STAGE_RAY_TRACING
    float px = 0.02;
#else
    float px = max(length(ddx(p)), length(ddy(p)));
#endif
    float warp = Noise(p * 2.7) - 0.5, line0 = abs(Noise(p * 0.31 + warp * 0.16) - 0.5), line1 = abs(Noise(p * 0.53 + 17.0 - warp * 0.14) - 0.5), where = smoothstep(0.5, 0.62, Noise(p * 0.11 + 5.0)); float wide = 0.006 + px * 0.25;
    float crack = max(1.0 - smoothstep(wide * 0.5, wide, line0 * 0.8), (1.0 - smoothstep(wide * 0.4, wide * 0.8, line1 * 0.8)) * where) * where * saturate(1.3 - px * 9.0);
    if (kind > 1.5) // paint
    {
        float w = Noise(p * 2.1) * 0.34 + Noise(p * 8.7) * 0.3 + Noise(p * 37.0) * 0.36 * saturate(1.4 - px * 30.0) + 0.18 * saturate(px * 30.0 - 0.4), gone = smoothstep(0.6, 0.72, w) * 0.8; color = lerp(color * lerp(0.92, 1.0, Noise(p * 0.9)), 0.075, max(gone, crack * 0.75)); rough = lerp(rough, 0.85, gone); return;
    }
    const float2 cell = float2(7.4, 4.6); float2 g = float2(p.x * 0.94 + p.y * 0.342, p.y * 0.94 - p.x * 0.342) / cell, id = floor(g), f = frac(g); float h = Hash(id), k = Hash(id + 7.31);
    float2 lo = 0.06 + 0.3 * float2(k, frac(h * 17.0)), hi = lo + 0.26 + 0.34 * float2(frac(h * 31.0), frac(k * 23.0)), e = min(f - lo, hi - f) * cell; float inside = min(e.x, e.y);
    if (h > 0.74) { float soft = 0.012 + px; color *= lerp(1.0, 0.62 + 0.24 * k, smoothstep(-soft, soft, inside)); rough = lerp(rough, 0.8, 0.5 * step(0.0, inside)); color = lerp(color, 0.016, (1.0 - smoothstep(0.018, 0.03 + px, abs(inside))) * 0.7 * saturate(1.5 - px * 12.0)); }
    color = lerp(color, 0.018, crack * 0.75); rough = lerp(rough, 0.62, crack); color *= 1.0 - 0.4 * smoothstep(0.72, 0.9, Noise(p * 1.7 + 31.0)); // sealed cracks, oil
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
    float blind, lit; float3 v = normalize(float3(dot(V, normalize(T)), dot(V, normalize(B)), max(dot(V, N), 0.03))); float2 at = WindowRoom(uv, v, blind, lit); float lod = clamp(log2(max(length(input.positionRWS) * 0.18, 1.0)), 0.0, 5.0);
    float3 room = blind > 0.0 ? float3(0.42, 0.41, 0.38) * blind : SAMPLE_TEXTURE2D_LOD(_BaseColorMap, sampler_trilinear_repeat_aniso8, Flip(at), lod).rgb; color = room * 0.12; rough = 0.04; metal = 0.0; glow = room * lit * nits;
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
    surfaceData.tangentWS = Orthonormalize(surfaceData.tangentWS, surfaceData.normalWS);
#if !defined(SHADER_STAGE_RAY_TRACING)
    surfaceData.perceptualSmoothness = GeometricNormalFiltering(surfaceData.perceptualSmoothness, input.tangentToWorld[2], 0.1, 0.2); // no glitter on small bumps
#endif
    input.texCoord1 = 0.0; input.texCoord2 = 0.0;
    GetBuiltinData(input, V, posInput, surfaceData, 1.0, surfaceData.normalWS, 0.0, glow, builtinData);
    RAY_TRACING_OPTIONAL_ALPHA_TEST_PASS
}
