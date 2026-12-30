using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

// project settings, shader, materials
public static partial class Shibuya
{
    const string Asset = Made + "/ShibuyaHDRP.asset", HdrpLit = "Packages/com.unity.render-pipelines.high-definition/Runtime/Material/Lit/";

    static IEnumerator Setup()
    {
        Directory.CreateDirectory(Made);
        PlayerSettings.colorSpace = ColorSpace.Linear; PlayerSettings.companyName = "Shibuya"; PlayerSettings.productName = "Shibuya"; PlayerSettings.runInBackground = true;
        PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.StandaloneWindows64, false); PlayerSettings.SetGraphicsAPIs(BuildTarget.StandaloneWindows64, new[] { GraphicsDeviceType.Direct3D12 });
        Write("ProjectSettings/ProjectSettings.asset", "activeInputHandler", 0); Write("ProjectSettings/GraphicsSettings.asset", "m_BrgStripping", 2 /* keep all */); EditorSettings.serializationMode = SerializationMode.ForceText;
        Shader(); yield return null;
        var asset = AssetDatabase.LoadAssetAtPath<HDRenderPipelineAsset>(Asset); if (!asset) { asset = ScriptableObject.CreateInstance<HDRenderPipelineAsset>(); AssetDatabase.CreateAsset(asset, Asset); }
        GraphicsSettings.defaultRenderPipeline = asset; for (int i = 0, was = QualitySettings.GetQualityLevel(); i < QualitySettings.names.Length; i++) { QualitySettings.SetQualityLevel(i, false); QualitySettings.renderPipeline = asset; Common(); if (i == QualitySettings.names.Length - 1) QualitySettings.SetQualityLevel(was, false); }
        var ensure = typeof(HDRenderPipelineAsset).Assembly.GetType("UnityEngine.Rendering.HighDefinition.HDRenderPipelineGlobalSettings").GetMethod("Ensure", BindingFlags.Static | BindingFlags.NonPublic | BindingFlags.Public); if (ensure == null) Log("warning: HDRP global settings must be made by hand: Window > Rendering > HDRP Wizard > Fix All"); else ensure.Invoke(null, new object[] { true });
        Quality("play"); AssetDatabase.SaveAssets(); yield return null; yield return Materials();
        Log($"Unity {Application.unityVersion}, {SystemInfo.graphicsDeviceName}, {SystemInfo.graphicsMemorySize} MB, {SystemInfo.graphicsDeviceType}, memory {SystemInfo.systemMemorySize} MB");
        if (SystemInfo.graphicsDeviceType != GraphicsDeviceType.Direct3D12) Log("note: Direct3D 12 and keyboard input are active after Unity has been started again");
    }
    static void Common() { QualitySettings.shadows = ShadowQuality.All; QualitySettings.shadowmaskMode = ShadowmaskMode.DistanceShadowmask; QualitySettings.lodBias = 2; QualitySettings.vSyncCount = 0; QualitySettings.anisotropicFiltering = AnisotropicFiltering.Enable; QualitySettings.streamingMipmapsActive = true; QualitySettings.streamingMipmapsMemoryBudget = 1536; }
    static void Write(string file, string name, int value)
    {
        var o = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath(file)[0]); var p = o.FindProperty(name); if (p == null) { Log($"warning: no setting {name} in {file}"); return; } p.intValue = value; o.ApplyModifiedPropertiesWithoutUndo();
    }
    static void Shader()
    {
        string lit = File.ReadAllText(Path.GetFullPath(HdrpLit + "Lit.shader")), vars = File.ReadAllText(Path.GetFullPath(HdrpLit + "LitProperties.hlsl"));
        File.WriteAllText(Made + "/ShibuyaProperties.hlsl", ShibuyaShaderText.Properties(vars)); File.WriteAllText(Made + "/ShibuyaSurface.shader", ShibuyaShaderText.Shader(lit)); AssetDatabase.Refresh(); AssetDatabase.ImportAsset(Made + "/ShibuyaSurface.shader", ImportAssetOptions.ForceUpdate);
    }

    /// <summary>play: 60 pictures per second are the goal on an RTX 2060 with DLSS. photo: everything on, full resolution.</summary>
    static void Quality(string mode)
    {
        bool photo = mode == "photo"; if (!photo && mode != "play") throw new Exception("quality play or quality photo");
        var asset = AssetDatabase.LoadAssetAtPath<HDRenderPipelineAsset>(Asset); if (!asset) throw new Exception("run setup first");
        var s = asset.currentPlatformRenderPipelineSettings;
        s.supportedLitShaderMode = RenderPipelineSettings.SupportedLitShaderMode.DeferredOnly; s.supportSSR = true; s.supportSSRTransparent = photo; s.supportSSAO = true; s.supportSSGI = true; s.supportVolumetrics = true; s.supportVolumetricClouds = true; s.supportMotionVectors = true; s.supportDecals = true; s.supportRayTracing = false; s.supportWater = false; s.supportSubsurfaceScattering = true;
        s.colorBufferFormat = photo ? RenderPipelineSettings.ColorBufferFormat.R16G16B16A16 : RenderPipelineSettings.ColorBufferFormat.R11G11B10; s.lightProbeSystem = RenderPipelineSettings.LightProbeSystem.AdaptiveProbeVolumes; s.lightLoopSettings.reflectionProbeTexCacheSize = ReflectionProbeTextureCacheResolution.Resolution8192x4096; /* all surroundings of one time of day: if they do not fit, they are filtered again for every picture, 35 ms each time */ s.lightLoopSettings.maxCubeReflectionOnScreen = 128; /* 60 shops can be near; a shop above the limit of 32 mirrors the sky instead of its own room */ s.probeVolumeMemoryBudget = ProbeVolumeTextureMemoryBudget.MemoryBudgetMedium /* the small one holds 128 pieces, the heart of the city has 188: the others would get plain sky light */; s.supportProbeVolumeScenarios = true; s.supportProbeVolumeScenarioBlending = false;
        s.hdShadowInitParams.supportScreenSpaceShadows = false; s.hdShadowInitParams.punctualLightShadowAtlas.shadowAtlasResolution = 2048; s.hdShadowInitParams.areaLightShadowAtlas.shadowAtlasResolution = 512; s.hdShadowInitParams.cachedPunctualLightShadowAtlas = 4096; s.hdShadowInitParams.cachedAreaLightShadowAtlas = 4096;
        var d = s.dynamicResolutionSettings; d.enabled = true; d.advancedUpscalerNames = new List<string> { "DLSS" }; d.DLSSPerfQualitySetting = photo ? 4u : 2u; /* 0 performance, 1 balanced, 2 quality, 4 full resolution */ d.DLSSUseOptimalSettings = false; /* ShibuyaPace says how large */ d.dynResType = DynamicResolutionType.Hardware; d.upsampleFilter = DynamicResUpscaleFilter.EdgeAdaptiveScalingUpres; d.useMipBias = true; d.maxPercentage = photo ? 100 : 67; d.minPercentage = photo ? 100 : 50; d.forceResolution = photo; d.forcedPercentage = photo ? 100 : 67; s.dynamicResolutionSettings = d;
        s.gpuResidentDrawerSettings.mode = GPUResidentDrawerMode.InstancedDrawing; s.gpuResidentDrawerSettings.smallMeshScreenPercentage = photo ? 0 : .25f; s.gpuResidentDrawerSettings.enableOcclusionCullingInCameras = true;
        asset.currentPlatformRenderPipelineSettings = s; EditorUtility.SetDirty(asset); var look = AssetDatabase.LoadAssetAtPath<VolumeProfile>(Made + "/Look.asset"); if (look) LookProfile(look, photo); AssetDatabase.SaveAssets(); Log("quality " + mode);
    }

    static Texture Tex(string name, string otherwise)
    {
        if (string.IsNullOrEmpty(name)) name = otherwise; foreach (var end in new[] { ".jpg", ".png" }) { var t = AssetDatabase.LoadAssetAtPath<Texture>($"{Root}/Textures/{name}{end}"); if (t) return t; } throw new Exception("texture missing: " + name);
    }
    // cd/m2 by day and by night for a texture value of 1; screens are turned up by day, as real ones are
    static readonly Dictionary<string, Vector2> Glow = new Dictionary<string, Vector2> { ["night"] = new Vector2(60, 900), ["always"] = new Vector2(420, 220), ["signal"] = new Vector2(2600, 1500), ["sign"] = new Vector2(260, 130), ["screen"] = new Vector2(900, 130), ["window"] = new Vector2(90, 60), ["photo"] = new Vector2(90, 70) };
    static string MaterialPath(string slot) => $"{Made}/Materials/{slot}.mat";
    static IEnumerator Materials()
    {
        var shader = AssetDatabase.LoadAssetAtPath<Shader>(Made + "/ShibuyaSurface.shader"); if (!shader) throw new Exception("run setup first"); if (ShaderUtil.ShaderHasError(shader)) throw new Exception("the shader has errors: " + string.Join(" | ", ShaderUtil.GetShaderMessages(shader).Take(5).Select(m => $"{m.file}:{m.line} {m.message}")));
        var lit = UnityEngine.Shader.Find("HDRP/Lit"); Directory.CreateDirectory(Made + "/Materials"); AssetDatabase.Refresh(); int n = 0;
        foreach (var p in ShibuyaData.Load<ShibuyaData.Paints>("materials").materials)
        {
            var path = MaterialPath(p.slot); var m = AssetDatabase.LoadAssetAtPath<Material>(path); bool glass = p.master == "Glass", fresh = !m; if (fresh) m = new Material(glass ? lit : shader); else m.shader = glass ? lit : shader;
            if (glass)
            {
                m.SetColor("_BaseColor", new Color(Mathf.LinearToGammaSpace(p.tint[0]), Mathf.LinearToGammaSpace(p.tint[1]), Mathf.LinearToGammaSpace(p.tint[2]), p.opacity)); m.SetFloat("_Smoothness", .97f); m.SetFloat("_Metallic", 0); HDMaterial.SetSurfaceType(m, true); HDMaterial.ValidateMaterial(m);
            }
            else
            {
                bool leaf = p.master == "Leaf", outdoor = p.slot.StartsWith("City_") || p.slot.StartsWith("Wall_") || p.slot.StartsWith("Ground_"), palette = p.master == "Surface" && p.glowKind != "";
                m.shaderKeywords = new[] { "_KIND_" + p.master.ToUpperInvariant() }; m.SetFloat("_Kind", Array.IndexOf(new[] { "Surface", "Variant", "Sign", "Window", "Leaf" }, p.master)); bool thin = leaf || p.slot.StartsWith("Shop_Scan_"); /* scanned furniture is open at the seams: seen from inside there would be holes */ if (thin) m.EnableKeyword("_DOUBLESIDED_ON");
                m.SetFloat("_DoubleSidedEnable", thin ? 1 : 0); m.SetVector("_DoubleSidedConstants", new Vector4(1, 1, -1, 0)); m.SetFloat("_CullMode", thin ? 0 : 2); m.SetFloat("_CullModeForward", thin ? 0 : 2); m.doubleSidedGI = thin;
                m.SetTexture("_BaseColorMap", Tex(p.master == "Window" ? "T_Rooms" : p.bc, "T_White")); m.SetTexture("_NormalMap", Tex(p.normal, "T_FlatNormal")); m.SetTexture("_MaskMap", Tex(p.orm, "T_FlatORM")); m.SetTexture("_Palette", Tex("T_Palette_BCE", null)); m.SetTexture("_PaletteOrm", Tex("T_Palette_ORM", null)); m.SetTexture("_Dyes", Tex("T_ShopDyes", null));
                float dark = p.slot == "Ground_Asphalt" ? .78f : 1; bool floor = p.slot == "Shop_HerringboneParquet" || p.slot == "Shop_LaminateFloor02" || p.slot == "Shop_DarkWoodenPlanks"; /* varnish that is worn evenly, not puddles */ m.SetVector("_ShibuyaTint", new Vector4(p.tint[0] * dark, p.tint[1] * dark, p.tint[2] * dark, 1)); m.SetVector("_ShibuyaRough", new Vector4(floor ? .34f : p.rough[0], floor ? .42f : p.rough[1], p.bump, 0)); m.SetVector("_ShibuyaSheet", new Vector4(p.sheet[0], p.sheet[1], p.sheet[2], p.sheet[3])); m.SetVector("_ShibuyaCells", new Vector4(p.sheet[4], p.sheet[5], p.dye, palette ? 1 : 0)); m.SetVector("_ShibuyaOutdoor", new Vector4(outdoor && !palette ? .8f : 0, p.slot.StartsWith("Ground_") ? 1 : 0, p.glowKind == "signal" ? int.Parse(p.slot.Substring(p.slot.LastIndexOf('_') + 1)) : 0, p.slot == "Ground_Asphalt" ? 1 : p.slot.StartsWith("Ground_Paint") ? 2 : 0));
                Vector2 glow = p.master == "Window" ? Glow["window"] : p.glowKind != "" ? Glow[p.glowKind] * (p.master == "Sign" ? p.glow : p.glowKind == "signal" ? 3 : 12) : Vector2.one * p.glow * 120; m.SetVector("_ShibuyaGlow", glow); m.globalIlluminationFlags = glow != Vector2.zero && p.glowKind != "signal" /* they change */ && p.slot != "Shop_Glow" && p.slot != "City_Lamp" /* their light comes from real lights */ ? MaterialGlobalIlluminationFlags.BakedEmission : MaterialGlobalIlluminationFlags.EmissiveIsBlack;
                m.SetShaderPassEnabled("MotionVectors", false); m.SetShaderPassEnabled("RayTracingPrepass", false); m.enableInstancing = true;
            }
            if (fresh) AssetDatabase.CreateAsset(m, path); else EditorUtility.SetDirty(m); if (++n % 30 == 0) yield return null;
        }
        AssetDatabase.SaveAssets(); Log($"{n} materials");
    }
}
