// What people look like. The rest of the shader is HDRP's own Lit, see Editor/ShibuyaShaderText.cs.
// Body: colour, normal, mask (roughness, top, bottom). Head: colour, normal, mask (roughness, hair, skin). Strands: brightness, coverage.
#define GetSurfaceAndBuiltinData LitSurfaceAndBuiltinData
#include "Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/LitData.hlsl"
#undef GetSurfaceAndBuiltinData

SAMPLER(sampler_trilinear_clamp_aniso4); // see ShibuyaData.hlsl
#define TAKE(map) SAMPLE_TEXTURE2D(map, sampler_trilinear_clamp_aniso4, uv)
#define TAKE_AT(map, at) SAMPLE_TEXTURE2D(map, sampler_trilinear_clamp_aniso4, at)
float Hash(float2 p) { return frac(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453); }
float Noise(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3.0 - 2.0 * f); return lerp(lerp(Hash(i), Hash(i + float2(1, 0)), f.x), lerp(Hash(i + float2(0, 1)), Hash(i + 1.0), f.x), f.y); }

void GetSurfaceAndBuiltinData(FragInputs input, float3 V, inout PositionInputs posInput, out SurfaceData surfaceData, out BuiltinData builtinData RAY_TRACING_OPTIONAL_PARAMETERS)
{
    float2 uv = input.texCoord0.xy; float3 N = normalize(input.tangentToWorld[2]), T = input.tangentToWorld[0], B = input.tangentToWorld[1], n = float3(0.0, 0.0, 1.0), color; float rough, skin = 0.0, ao = 1.0, far = length(input.positionRWS);
    float dither = InterleavedGradientNoise(float2(posInput.positionSS) + 5.588238 * float(_FrameCount & 63u), 0); if (_ShibuyaSkin.w < 0.995) clip(_ShibuyaSkin.w - dither);

#if defined(_KIND_STRANDS)
    float2 h = SAMPLE_TEXTURE2D_BIAS(_BaseColorMap, sampler_trilinear_clamp_aniso4, uv, -0.5).rg; float cut = (h.g - 0.45) / max(fwidth(h.g), 0.12) + 0.5; clip(cut - lerp(0.35, 0.75, dither)); color = lerp(_ShibuyaHair0.rgb, _ShibuyaHair1.rgb, h.r * 1.12); rough = 0.6 - 0.14 * h.r; ao = 0.45 + 0.55 * h.r;
#else
    color = TAKE(_BaseColorMap).rgb; float3 m = TAKE(_MaskMap).rgb; n.xy = TAKE(_NormalMap).rg * 2.0 - 1.0; rough = m.r;
    #if defined(_KIND_BODY)
    float l = dot(color, float3(0.2126, 0.7152, 0.0722)); color = lerp(color, _ShibuyaTop.rgb * l, _ShibuyaTop.w * m.g); color = lerp(color, _ShibuyaBottom.rgb * l, _ShibuyaBottom.w * m.b); float cloth = max(m.g, m.b); skin = (1.0 - cloth) * smoothstep(0.1, 0.25, color.r - color.b * 0.75); color *= lerp(1.0, _ShibuyaSkin.rgb, skin); color *= lerp(1.0, 0.58 / max(0.58, max(color.r, max(color.g, color.b))), cloth); // worn cotton is not as white as paper
    float close = (1.0 - smoothstep(1.2, 3.6, far)) * cloth; if (close > 0.01) // weave
    {
        float2 w = uv * 720.0, e = fwidth(w); float f = (1.0 - smoothstep(0.25, 0.6, max(e.x, e.y))) * close, a = (w.x + w.y) * PI, b = (w.x - w.y) * PI; color *= 1.0 + (sin(a) * 0.5 + sin(b) * 0.35) * 0.1 * f; n.xy += float2(cos(a), cos(b)) * 0.16 * f;
    }
    #else
    float strands = saturate(m.g * 1.6), dark = dot(color, float3(0.25, 0.65, 0.1)); skin = m.b * step(0.3, rough); color *= lerp(1.0, _ShibuyaSkin.rgb, m.b); n.xy *= 0.9;
    if (strands > 0.02) // hair, scalp and brows painted on the scan take the dye of the strands; every strand of the scan counts, measured against its surroundings
    {
        const float3 w = float3(0.25, 0.65, 0.1); const float e = 1.0 / 1536.0; float soft = dot(SAMPLE_TEXTURE2D_BIAS(_BaseColorMap, sampler_trilinear_clamp_aniso4, uv, 4.5).rgb, w) + 0.003, t = saturate(dark / soft * 0.42), full = smoothstep(0.55, 1.0, m.g);
        float3 dye = lerp(_ShibuyaHair0.rgb * 0.7, _ShibuyaHair1.rgb, t * t * 1.5); color = lerp(color, lerp(min(color, max(dye, color * 0.12)), dye, full), strands * 0.94);
        float2 rise = float2(dot(TAKE_AT(_BaseColorMap, uv + float2(e, 0.0)).rgb, w), dot(TAKE_AT(_BaseColorMap, uv + float2(0.0, e)).rgb, w)) - dark; n.xy -= clamp(rise / soft * 1.1, -0.8, 0.8) * full * (1.0 - smoothstep(4.0, 14.0, far)); rough = lerp(rough, 0.66 - 0.16 * t, strands); ao = lerp(1.0, 0.45 + 0.55 * t, full);
    }
    #endif
    if (skin > 0.5 && far < 3.0) { float2 p = uv * 620.0; float f = (1.0 - smoothstep(0.8, 3.0, far)) * (1.0 - smoothstep(0.3, 0.9, max(fwidth(p).x, fwidth(p).y))), a = Noise(p); n.xy += (float2(Noise(p + float2(0.35, 0.0)), Noise(p + float2(0.0, 0.35))) - a) * 0.35 * f; rough = clamp(rough + (a - 0.5) * 0.16 * f, 0.2, 0.9); } // pores
    n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy)));
#endif
    float3 world = SafeNormalize(n.x * T + n.y * B + n.z * input.tangentToWorld[2]);

    ZERO_INITIALIZE(SurfaceData, surfaceData);
    surfaceData.materialFeatures = MATERIALFEATUREFLAGS_LIT_STANDARD; surfaceData.baseColor = color; surfaceData.perceptualSmoothness = 1.0 - clamp(rough, 0.05, 1.0); surfaceData.ambientOcclusion = ao;
    surfaceData.normalWS = world; surfaceData.geomNormalWS = input.tangentToWorld[2]; surfaceData.tangentWS = T; surfaceData.ior = 1.0; surfaceData.transmittanceColor = 1.0; surfaceData.atDistance = 1.0;
#ifdef _MATERIAL_FEATURE_SUBSURFACE_SCATTERING
    surfaceData.materialFeatures |= MATERIALFEATUREFLAGS_LIT_SUBSURFACE_SCATTERING; surfaceData.diffusionProfileHash = asuint(_DiffusionProfileHash); surfaceData.subsurfaceMask = skin;
#endif
#if defined(DEBUG_DISPLAY)
    ApplyDebugToSurfaceData(input.tangentToWorld, surfaceData);
#endif
    surfaceData.specularOcclusion = GetSpecularOcclusionFromAmbientOcclusion(ClampNdotV(dot(surfaceData.normalWS, V)), surfaceData.ambientOcclusion, PerceptualSmoothnessToRoughness(surfaceData.perceptualSmoothness)); surfaceData.specularOcclusion *= lerp(0.3, 1.0, saturate(surfaceData.perceptualSmoothness * 2.0 - 0.3)); /* cloth hardly mirrors */ surfaceData.tangentWS = Orthonormalize(surfaceData.tangentWS, surfaceData.normalWS);
#if !defined(SHADER_STAGE_RAY_TRACING)
    surfaceData.perceptualSmoothness = GeometricNormalFiltering(surfaceData.perceptualSmoothness, input.tangentToWorld[2], 0.1, 0.2);
#endif
    input.texCoord1 = 0.0; input.texCoord2 = 0.0;
    GetBuiltinData(input, V, posInput, surfaceData, 1.0, surfaceData.normalWS, 0.0, 0.0, builtinData);
    RAY_TRACING_OPTIONAL_ALPHA_TEST_PASS
}
