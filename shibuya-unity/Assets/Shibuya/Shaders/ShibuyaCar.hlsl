// What a car looks like. The rest of the shader is HDRP's own Lit, see Editor/ShibuyaShaderText.cs. UV3: number of the material in this table, light that reaches the spot (baked).
#define GetSurfaceAndBuiltinData LitSurfaceAndBuiltinData
#include "Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/LitData.hlsl"
#undef GetSurfaceAndBuiltinData

// paint pblack black rubber frit gap under liner chrome mirror alloy alloyd tyre disc caliper lampblk redin head clearfog drl indic tail brake reverse tailr white plate carpet dash seat seat2 navi gauge led tsign sign deco livery dest busname alu bus busred busfloor busseat yellow cablight | steel green saloon moquette iron rider (train)
#define MATERIALS 53
static const float4 Look[MATERIALS] = // linear colour, roughness
{
    float4(1.0000, 1.0000, 1.0000, 0.3), float4(0.0023, 0.0023, 0.0026, 0.08), float4(0.0100, 0.0100, 0.0105, 0.55), float4(0.0049, 0.0049, 0.0051, 0.72), float4(0.0012, 0.0012, 0.0012, 0.12), float4(0.0015, 0.0015, 0.0016, 0.9),
    float4(0.0060, 0.0060, 0.0060, 0.92), float4(0.2633, 0.2429, 0.2049, 0.9), float4(0.7106, 0.7293, 0.7484, 0.1), float4(0.7874, 0.8276, 0.8481, 0.02), float4(0.4200, 0.4339, 0.4624, 0.28), float4(0.0134, 0.0134, 0.0153, 0.3),
    float4(0.0079, 0.0079, 0.0081, 0.86), float4(0.2140, 0.2049, 0.1960, 0.35), float4(0.0732, 0.0732, 0.0783, 0.5), float4(0.0085, 0.0085, 0.0100, 0.3), float4(0.0732, 0.0015, 0.0015, 0.35), float4(0.6383, 0.6739, 0.7484, 0.06),
    float4(0.5225, 0.5542, 0.6038, 0.08), float4(0.7874, 0.8276, 0.8900, 0.2), float4(0.6921, 0.1473, 0.0072, 0.25), float4(0.2633, 0.0023, 0.0023, 0.25), float4(0.1473, 0.0015, 0.0015, 0.25), float4(0.6921, 0.6921, 0.7293, 0.2),
    float4(0.3185, 0.0015, 0.0015, 0.25), float4(0.7106, 0.7106, 0.6921, 0.4), float4(1.0000, 1.0000, 1.0000, 0.45), float4(0.0153, 0.0153, 0.0174, 1), float4(0.0134, 0.0134, 0.0143, 0.7), float4(0.0245, 0.0245, 0.0272, 0.85),
    float4(0.0470, 0.0470, 0.0509, 0.9), float4(1.0000, 1.0000, 1.0000, 0.15), float4(1.0000, 1.0000, 1.0000, 0.15), float4(1.0000, 1.0000, 1.0000, 0.3), float4(1.0000, 1.0000, 1.0000, 0.35), float4(0.8689, 0.8481, 0.7484, 0.35),
    float4(0.7106, 0.7293, 0.7484, 0.14), float4(1.0000, 1.0000, 1.0000, 0.4), float4(1.0000, 1.0000, 1.0000, 0.3), float4(1.0000, 1.0000, 1.0000, 0.35), float4(0.6038, 0.6209, 0.6383, 0.42), float4(0.5705, 0.5870, 0.6209, 0.3),
    float4(0.4770, 0.0039, 0.0060, 0.25), float4(0.1473, 0.1626, 0.1789, 0.6), float4(0.0100, 0.0397, 0.1473, 0.9), float4(0.8276, 0.4200, 0.0049, 0.3), float4(0.8900, 0.8900, 0.8276, 0.5), float4(0.5400, 0.5480, 0.5560, 0.36), float4(0.2140, 0.5333, 0.0500, 0.45), float4(0.7600, 0.7600, 0.7300, 0.5), float4(0.0450, 0.2200, 0.0700, 0.95),
    float4(0.0300, 0.0300, 0.0320, 0.7), float4(1.0000, 1.0000, 1.0000, 0.8)
};
static const float2 Way[MATERIALS] = // metal, kind: 1 paint 2 cloth and plastic 3 tyre 4 cut out 5 headlamp 6 daylight lamp 7 indicator 8 tail lamp 9 brake lamp 10 lettering 11 screen 12 LED 13 taxi sign 14 number plate 15 lit sign 16 light inside 17 brushed steel 18 inside of the train 19 passengers
{
    float2(0, 1), float2(0, 0), float2(0, 2), float2(0, 0), float2(0, 0), float2(0, 0),
    float2(0, 0), float2(0, 2), float2(1, 0), float2(1, 0), float2(0.9, 0), float2(0.7, 0),
    float2(0, 3), float2(0.9, 0), float2(0.5, 0), float2(0.2, 0), float2(0.2, 0), float2(0.2, 5),
    float2(0.3, 0), float2(0, 6), float2(0, 7), float2(0, 8), float2(0, 9), float2(0, 0),
    float2(0, 8), float2(0, 0), float2(0, 14), float2(0, 2), float2(0, 2), float2(0, 2),
    float2(0, 2), float2(0, 11), float2(0, 11), float2(0, 12), float2(0, 13), float2(0, 15),
    float2(1, 4), float2(0, 10), float2(0, 12), float2(0, 10), float2(0.55, 0), float2(0.5, 0),
    float2(0, 0), float2(0, 2), float2(0, 2), float2(0, 0), float2(0, 16), float2(0.55, 17),
    float2(0, 18), float2(0, 18), float2(0, 18), float2(0.1, 0), float2(0, 19)
};
float Hash(float2 p) { return frac(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453); }
float Noise(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3.0 - 2.0 * f); return lerp(lerp(Hash(i), Hash(i + float2(1, 0)), f.x), lerp(Hash(i + float2(0, 1)), Hash(i + 1.0), f.x), f.y); }
#define TAKE(uv) SAMPLE_TEXTURE2D(_BaseColorMap, sampler_BaseColorMap, float2((uv).x, 1.0 - (uv).y))

void GetSurfaceAndBuiltinData(FragInputs input, float3 V, inout PositionInputs posInput, out SurfaceData surfaceData, out BuiltinData builtinData RAY_TRACING_OPTIONAL_PARAMETERS)
{
    float2 uv = input.texCoord0.xy; int i = clamp(int(input.texCoord3.x + 0.5), 0, MATERIALS - 1), kind = int(Way[i].y + 0.5); float3 N = normalize(input.tangentToWorld[2]), color = Look[i].rgb, glow = 0.0; float rough = Look[i].a, metal = Way[i].x, ao = saturate(input.texCoord3.y), coat = 0.0, far = length(input.positionRWS), near = 1.0 - smoothstep(2.0, 7.0, far), night = _ShibuyaNight;
    float3 at = mul(GetWorldToObjectMatrix(), float4(input.positionRWS, 1.0)).xyz, up = mul((float3x3)GetWorldToObjectMatrix(), N); // x to the right, z ahead

    if (kind == 1)
    {
        color = _ShibuyaPaint.rgb; metal = _ShibuyaPaint.a; rough = lerp(0.3, 0.38, metal); coat = 1.0; float dust = smoothstep(0.62, 0.18, at.y) * (0.35 + 0.65 * Noise(at.zy * float2(2.3, 5.0) + at.x)); color = lerp(color, float3(0.16, 0.15, 0.135), dust * 0.28); rough += dust * 0.22; coat = 1.0 - dust * 0.55;
        if (metal > 0.2 && near > 0.01) color *= 1.0 + (Hash(floor(at.xz * 900.0 + at.y * 700.0)) - 0.5) * 0.22 * near; // flakes
    }
    else if (kind == 2) { float3 q = at * 420.0; float e = fwidth(q.x) + fwidth(q.y) + fwidth(q.z); color *= 1.0 + (Noise(q.zy + q.x) - 0.5) * 0.35 * (1.0 - smoothstep(0.3, 1.2, e)); }
    else if (kind == 3)
    {
        float a = atan2(at.y, at.z), r = length(at.yz); color *= 0.85 + 0.3 * Noise(float2(a * 9.0, r * 60.0)); if (near > 0.01 && abs(at.x) < 0.075) ao *= 1.0 - 0.5 * near * smoothstep(0.35, 0.5, abs(frac(a * 14.0 + abs(at.x) * 14.0) - 0.5)); color = lerp(color, float3(0.13, 0.12, 0.11), 0.35 * Noise(float2(a * 3.0, r * 20.0)));
    }
    else if (kind == 4 || kind == 10) { float4 t = TAKE(uv); clip(t.a - 0.5); if (kind == 10) color = t.rgb; }
    else if (kind == 5) { float f = saturate(dot(N, V)); glow = float3(1.0, 0.965, 0.9) * lerp(60.0, 9000.0 * (0.3 + 0.7 * f * sqrt(f)), night); }
    else if (kind == 6) glow = float3(0.93, 0.97, 1.0) * lerp(2600.0, 2200.0, night);
    else if (kind == 7) glow = float3(1.0, 0.36, 0.02) * _ShibuyaCar.y * lerp(6000.0, 3000.0, night);
    else if (kind == 8) glow = float3(1.0, 0.018, 0.012) * (260.0 * night + _ShibuyaCar.x * lerp(2500.0, 900.0, night));
    else if (kind == 9) glow = float3(1.0, 0.02, 0.015) * (30.0 * night + _ShibuyaCar.x * lerp(7000.0, 2600.0, night));
    else if (kind == 11) { float3 t = TAKE(uv).rgb; color = t * 0.1; glow = t * lerp(280.0, 90.0, night); }
    else if (kind == 12) { float3 t = TAKE(uv).rgb; color = 0.02; glow = t * lerp(1800.0, 420.0, night); }
    else if (kind == 13) { color = TAKE(uv).rgb; glow = color * lerp(40.0, 420.0, night); }
    else if (kind == 14) { float c = _ShibuyaCar.z; color = TAKE(uv + float2(fmod(c, 4.0) * 0.25, floor(c * 0.25) * 0.125)).rgb * 0.9; glow = color * 14.0 * night; }
    else if (kind == 15) glow = color * lerp(30.0, 380.0, night);
    else if (kind == 17)
    {
        float e = fwidth(at.y) * 240.0; color *= 1.0 + (Noise(float2(at.z * 1.7, at.y * 240.0)) - 0.5) * 0.22 * (1.0 - smoothstep(0.3, 1.2, e)) + (Noise(float2(at.z * 0.9, at.y * 3.0)) - 0.5) * 0.10; // brushed lengthways, not quite even
        rough += 0.10 * (Noise(at.zy * float2(1.3, 7.0)) - 0.5); float brake = smoothstep(1.7, 1.0, at.y) * Noise(float2(at.z * 6.0, at.y * 1.5)); color = lerp(color, float3(0.10, 0.075, 0.055), brake * 0.35); rough += brake * 0.25; // dust of the brakes
    }
    else if (kind == 18) glow = color * ao * lerp(60.0, 85.0, night);
    else if (kind == 19) { color = TAKE(uv).rgb; glow = color * lerp(60.0, 85.0, night); }
    else if (kind == 16) glow = float3(1.0, 0.96, 0.88) * lerp(120.0, 420.0, night);

    if (_ShibuyaWet > 0.05 && near > 0.01 && kind < 2 && rough < 0.5) // beads of rain
    {
        float3 w = abs(up); float2 q = (w.y > 0.6 ? at.xz : w.x > w.z ? at.zy : at.xy) * 95.0, c = floor(q), f = frac(q) - 0.5 - (float2(Hash(c), Hash(c + 31.7)) - 0.5) * 0.5; float s = 0.13 + 0.2 * Hash(c + 7.0), k = step(length(f), s) * step(0.38, Hash(c + 3.3)) * _ShibuyaWet * near; N = normalize(N + float3(f.x, 0.0, f.y) / s * 0.5 * k); rough = lerp(rough, 0.05, k);
    }

    ZERO_INITIALIZE(SurfaceData, surfaceData);
    surfaceData.materialFeatures = MATERIALFEATUREFLAGS_LIT_STANDARD; if (coat > 0.0) { surfaceData.materialFeatures |= MATERIALFEATUREFLAGS_LIT_CLEAR_COAT; surfaceData.coatMask = coat; }
    surfaceData.baseColor = color; surfaceData.perceptualSmoothness = 1.0 - clamp(rough, 0.03, 1.0); surfaceData.metallic = metal; surfaceData.ambientOcclusion = ao; surfaceData.normalWS = N; surfaceData.geomNormalWS = input.tangentToWorld[2]; surfaceData.tangentWS = input.tangentToWorld[0]; surfaceData.ior = 1.0; surfaceData.transmittanceColor = 1.0; surfaceData.atDistance = 1.0;
#if defined(DEBUG_DISPLAY)
    ApplyDebugToSurfaceData(input.tangentToWorld, surfaceData);
#endif
    surfaceData.specularOcclusion = GetSpecularOcclusionFromAmbientOcclusion(ClampNdotV(dot(N, V)), ao, PerceptualSmoothnessToRoughness(surfaceData.perceptualSmoothness)); surfaceData.tangentWS = Orthonormalize(surfaceData.tangentWS, N);
#if !defined(SHADER_STAGE_RAY_TRACING)
    surfaceData.perceptualSmoothness = GeometricNormalFiltering(surfaceData.perceptualSmoothness, input.tangentToWorld[2], 0.1, 0.2);
#endif
    input.texCoord1 = 0.0; input.texCoord2 = 0.0;
    GetBuiltinData(input, V, posInput, surfaceData, 1.0, surfaceData.normalWS, 0.0, glow, builtinData);
    RAY_TRACING_OPTIONAL_ALPHA_TEST_PASS
}
