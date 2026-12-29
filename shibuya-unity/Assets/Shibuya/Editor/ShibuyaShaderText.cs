using System;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

/// <summary>Makes the shader of the city out of the Lit shader of the installed HDRP, so that both always fit together. Text only: tools/unity/test_shader.py runs this outside Unity.</summary>
public static class ShibuyaShaderText
{
    const string Hdrp = "Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/";
    public const string Folder = "Assets/Shibuya/Generated", Data = "Assets/Shibuya/Shaders/ShibuyaData.hlsl", People = "Assets/Shibuya/Shaders/ShibuyaPeople.hlsl", Car = "Assets/Shibuya/Shaders/ShibuyaCar.hlsl";

    static string Swap(string text, string pattern, string by, int atLeast = 1)
    {
        int n = Regex.Matches(text, pattern).Count; if (n < atLeast) throw new Exception($"Lit shader of this HDRP version looks different: '{pattern}' found {n} times"); return Regex.Replace(text, pattern, by);
    }
    /// <summary>variables: LitProperties.hlsl with the values of the city added</summary>
    public static string Properties(string litProperties, string what = "")
    {
        if (what == "Car") return Swap(litProperties, @"CBUFFER_START\(UnityPerMaterial\)", "float _ShibuyaNight; // 0 day, 1 night: Shader.SetGlobalFloat\nfloat _ShibuyaWet;   // 0 dry, 1 rain\n\nCBUFFER_START(UnityPerMaterial)\n\nfloat4 _ShibuyaPaint; // colour, metal\nfloat4 _ShibuyaCar;   // brake lamps, indicators, number plate\n");
        if (what == "People") return Swap(litProperties, @"CBUFFER_START\(UnityPerMaterial\)", "CBUFFER_START(UnityPerMaterial)\n\nfloat4 _ShibuyaTop;    // dye of the clothes, strength\nfloat4 _ShibuyaBottom;\nfloat4 _ShibuyaHair0;  // darkest and brightest strands\nfloat4 _ShibuyaHair1;\nfloat4 _ShibuyaSkin;   // tint, 0..1 how much of the person is there\n");
        string t = Swap(litProperties, @"CBUFFER_START\(UnityPerMaterial\)", "TEXTURE2D(_Palette);\nTEXTURE2D(_PaletteOrm);\nTEXTURE2D(_Dyes);\nfloat _ShibuyaNight; // 0 day, 1 night: Shader.SetGlobalFloat\nfloat _ShibuyaWet;   // 0 dry, 1 rain\nfloat4 _ShibuyaLamps; // signals of both roads and of the walkers: 0 red, 1 yellow, 2 green, 3 dark; w = 1: running\nfloat4 _ShibuyaTouch;    // how many people and cars stand near the camera: ShibuyaTouch\nfloat4 _ShibuyaFeet[48]; // place, strength\nfloat4 _ShibuyaCarAt[16];  // x, z, cosine and sine of the direction\nfloat4 _ShibuyaCarBox[16]; // half width, half length, height, strength\n\nCBUFFER_START(UnityPerMaterial)\n\nfloat4 _ShibuyaTint;\nfloat4 _ShibuyaRough;   // base, map, strength of the normal map\nfloat4 _ShibuyaSheet;   // x, y, width, height of one label\nfloat4 _ShibuyaCells;   // columns, labels, dye, 1: the palette glows\nfloat4 _ShibuyaGlow;    // cd/m2 by day, by night\nfloat4 _ShibuyaOutdoor; // dirt, gets wet, lamp of a signal (10 to 17)\n");
        return t;
    }
    public static string Shader(string lit, string what = "")
    {
        string[] unused = { "IndirectDXR", "ForwardDXR", "GBufferDXR", "VisibilityDXR", "PathTracingDXR", "SubSurfaceDXR", "DebugDXR", "RayTracingPrepass", "FullScreenDebug", "META" };
        if (what == "Car")
        {
            string c = Swap(lit, "Shader \"HDRP/Lit\"", "// Made by Editor/ShibuyaShaderText.cs. Do not edit: change Shaders/ShibuyaCar.hlsl instead.\nShader \"Shibuya/Car\"");
            c = Swap(c, @"Properties\s*\{", "Properties\n    {\n        _ShibuyaPaint(\"Paint, metal\", Vector) = (0.5, 0.5, 0.5, 0)\n        _ShibuyaCar(\"Brake, indicator, plate\", Vector) = (0, 0, 0, 0)\n");
            c = Swap(c, Regex.Escape(Hdrp) + @"LitProperties\.hlsl", Folder + "/ShibuyaCarProperties.hlsl"); c = Swap(c, Regex.Escape(Hdrp) + @"LitData\.hlsl", Car, 6); c = Swap(c, @"#pragma shader_feature_local _ _REQUIRE_UV2 _REQUIRE_UV3", "#define _REQUIRE_UV3"); return Finish(c, unused);
        }
        if (what == "People")
        {
            string p = Swap(lit, "Shader \"HDRP/Lit\"", "// Made by Editor/ShibuyaShaderText.cs. Do not edit: change Shaders/ShibuyaPeople.hlsl instead.\nShader \"Shibuya/People\"");
            p = Swap(p, @"Properties\s*\{", "Properties\n    {\n        [KeywordEnum(Body, Head, Strands)] _Kind(\"Kind\", Float) = 0\n        _ShibuyaTop(\"Top\", Vector) = (1, 1, 1, 0)\n        _ShibuyaBottom(\"Bottom\", Vector) = (1, 1, 1, 0)\n        _ShibuyaHair0(\"Hair, dark\", Vector) = (0.01, 0.01, 0.01, 0)\n        _ShibuyaHair1(\"Hair, bright\", Vector) = (0.1, 0.08, 0.07, 0)\n        _ShibuyaSkin(\"Skin, visible\", Vector) = (1, 1, 1, 1)\n");
            p = Swap(p, Regex.Escape(Hdrp) + @"LitProperties\.hlsl", Folder + "/ShibuyaPeopleProperties.hlsl"); p = Swap(p, Regex.Escape(Hdrp) + @"LitData\.hlsl", People, 6); p = Swap(p, @"#pragma shader_feature_local _ _REQUIRE_UV2 _REQUIRE_UV3", "#pragma shader_feature_local _KIND_BODY _KIND_HEAD _KIND_STRANDS"); return Finish(p, unused);
        }
        string t = Swap(lit, "Shader \"HDRP/Lit\"", "// Made by Editor/ShibuyaShader.cs. Do not edit: change Shaders/ShibuyaData.hlsl instead.\nShader \"Shibuya/Surface\"");
        t = Swap(t, @"Properties\s*\{", "Properties\n    {\n        [NoScaleOffset] _Palette(\"Palette\", 2D) = \"white\" {}\n        [NoScaleOffset] _PaletteOrm(\"Palette ORM\", 2D) = \"white\" {}\n        [NoScaleOffset] _Dyes(\"Dyes\", 2D) = \"white\" {}\n        [KeywordEnum(Surface, Variant, Sign, Window, Leaf)] _Kind(\"Kind\", Float) = 0\n        _ShibuyaTint(\"Tint\", Vector) = (1, 1, 1, 1)\n        _ShibuyaRough(\"Roughness base, map, bump\", Vector) = (0, 1, 1, 0)\n        _ShibuyaSheet(\"Label sheet\", Vector) = (0, 0, 1, 1)\n        _ShibuyaCells(\"Columns, labels, dye, palette glows\", Vector) = (1, 0, 0, 0)\n        _ShibuyaGlow(\"Glow day, night\", Vector) = (0, 0, 0, 0)\n        _ShibuyaOutdoor(\"Dirt, wet\", Vector) = (0, 0, 0, 0)\n");
        t = Swap(t, Regex.Escape(Hdrp) + @"LitProperties\.hlsl", Folder + "/ShibuyaProperties.hlsl");
        t = Swap(t, Regex.Escape(Hdrp) + @"LitData\.hlsl", Data, 6);
        t = Swap(t, @"#pragma shader_feature_local _ _REQUIRE_UV2 _REQUIRE_UV3", "#define _REQUIRE_UV3\n    #pragma shader_feature_local _KIND_SURFACE _KIND_VARIANT _KIND_SIGN _KIND_WINDOW _KIND_LEAF");
        return Finish(t);
    }
    static string Finish(string t, params string[] unused)
    {
        // opaque surfaces that receive screen space reflections: what HDRP's own material inspector would write
        foreach (var (name, value) in new[] { ("_StencilRefDepth", 8), ("_StencilWriteMask", 6), ("_StencilWriteMaskDepth", 9), ("_StencilRefGBuffer", 10), ("_StencilWriteMaskGBuffer", 15), ("_StencilRefMV", 40), ("_StencilWriteMaskMV", 41), ("_ZTestDepthEqualForOpaque", 3) }) t = Swap(t, $"(\\b{name}\\(\"{name}\", Int\\) = )\\d+", "${1}" + value);
        t = Swap(t, @"[ \t]*CustomEditor ""[^""]*""\r?\n", "");
        foreach (var name in new[] { "TransparentDepthPrepass", "TransparentBackface", "TransparentDepthPostpass" }.Concat(unused)) t = RemovePass(t, name);
        return Regex.Replace(t, @"SubShader\s*\{\s*(Tags\s*\{[^{}]*\}\s*)?(//[^\n]*\n\s*)*\}", ""); // Unity does not take a block without passes
    }
    /// <summary>the blocks "Pass { ... }" with their names, for removing and for the test</summary>
    static string RemovePass(string t, string name)
    {
        while (true)
        {
            int at = t.IndexOf("Name \"" + name + "\"", StringComparison.Ordinal); if (at < 0) return t;
            int start = t.LastIndexOf("Pass", at, StringComparison.Ordinal), i = t.IndexOf('{', start), depth = 0;
            for (; i < t.Length; i++) { if (t[i] == '{') depth++; else if (t[i] == '}' && --depth == 0) break; }
            t = new StringBuilder(t).Remove(start, i + 1 - start).ToString();
        }
    }
}
