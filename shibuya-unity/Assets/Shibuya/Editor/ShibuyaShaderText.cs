using System;
using System.Text;
using System.Text.RegularExpressions;

/// <summary>Makes the shader of the city out of the Lit shader of the installed HDRP, so that both always fit together. Text only: tools/unity/test_shader.py runs this outside Unity.</summary>
public static class ShibuyaShaderText
{
    const string Hdrp = "Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/";
    public const string Folder = "Assets/Shibuya/Generated", Data = "Assets/Shibuya/Shaders/ShibuyaData.hlsl";

    static string Swap(string text, string pattern, string by, int atLeast = 1)
    {
        int n = Regex.Matches(text, pattern).Count; if (n < atLeast) throw new Exception($"Lit shader of this HDRP version looks different: '{pattern}' found {n} times"); return Regex.Replace(text, pattern, by);
    }
    /// <summary>variables: LitProperties.hlsl with the values of the city added</summary>
    public static string Properties(string litProperties)
    {
        string t = Swap(litProperties, @"CBUFFER_START\(UnityPerMaterial\)", "TEXTURE2D(_Palette);\nTEXTURE2D(_PaletteOrm);\nTEXTURE2D(_Dyes);\nfloat _ShibuyaNight; // 0 day, 1 night: Shader.SetGlobalFloat\nfloat _ShibuyaWet;   // 0 dry, 1 rain\n\nCBUFFER_START(UnityPerMaterial)\n\nfloat4 _ShibuyaTint;\nfloat4 _ShibuyaRough;   // base, map, strength of the normal map\nfloat4 _ShibuyaSheet;   // x, y, width, height of one label\nfloat4 _ShibuyaCells;   // columns, labels, dye, 1: the palette glows\nfloat4 _ShibuyaGlow;    // cd/m2 by day, by night\nfloat4 _ShibuyaOutdoor; // dirt, gets wet\n");
        return t;
    }
    public static string Shader(string lit)
    {
        string t = Swap(lit, "Shader \"HDRP/Lit\"", "// Made by Editor/ShibuyaShader.cs. Do not edit: change Shaders/ShibuyaData.hlsl instead.\nShader \"Shibuya/Surface\"");
        t = Swap(t, @"Properties\s*\{", "Properties\n    {\n        [NoScaleOffset] _Palette(\"Palette\", 2D) = \"white\" {}\n        [NoScaleOffset] _PaletteOrm(\"Palette ORM\", 2D) = \"white\" {}\n        [NoScaleOffset] _Dyes(\"Dyes\", 2D) = \"white\" {}\n        [KeywordEnum(Surface, Variant, Sign, Window, Leaf)] _Kind(\"Kind\", Float) = 0\n        _ShibuyaTint(\"Tint\", Vector) = (1, 1, 1, 1)\n        _ShibuyaRough(\"Roughness base, map, bump\", Vector) = (0, 1, 1, 0)\n        _ShibuyaSheet(\"Label sheet\", Vector) = (0, 0, 1, 1)\n        _ShibuyaCells(\"Columns, labels, dye, palette glows\", Vector) = (1, 0, 0, 0)\n        _ShibuyaGlow(\"Glow day, night\", Vector) = (0, 0, 0, 0)\n        _ShibuyaOutdoor(\"Dirt, wet\", Vector) = (0, 0, 0, 0)\n");
        t = Swap(t, Regex.Escape(Hdrp) + @"LitProperties\.hlsl", Folder + "/ShibuyaProperties.hlsl");
        t = Swap(t, Regex.Escape(Hdrp) + @"LitData\.hlsl", Data, 6);
        t = Swap(t, @"#pragma shader_feature_local _ _REQUIRE_UV2 _REQUIRE_UV3", "#define _REQUIRE_UV3\n    #pragma shader_feature_local _KIND_SURFACE _KIND_VARIANT _KIND_SIGN _KIND_WINDOW _KIND_LEAF");
        // opaque surfaces that receive screen space reflections: what HDRP's own material inspector would write
        foreach (var (name, value) in new[] { ("_StencilRefDepth", 8), ("_StencilWriteMask", 6), ("_StencilWriteMaskDepth", 9), ("_StencilRefGBuffer", 10), ("_StencilWriteMaskGBuffer", 15), ("_StencilRefMV", 40), ("_StencilWriteMaskMV", 41), ("_ZTestDepthEqualForOpaque", 3) }) t = Swap(t, $"(\\b{name}\\(\"{name}\", Int\\) = )\\d+", "${1}" + value);
        t = Swap(t, @"[ \t]*CustomEditor ""[^""]*""\r?\n", "");
        foreach (var name in new[] { "TransparentDepthPrepass", "TransparentBackface", "TransparentDepthPostpass" }) t = RemovePass(t, name);
        return t;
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
