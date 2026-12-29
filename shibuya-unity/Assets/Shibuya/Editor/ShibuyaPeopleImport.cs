using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using UnityEditor;
using UnityEditor.AssetImporters;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

/// <summary>Reads the .sman files written by tools/unity/people.py: one person with one face, five levels of detail. Parts: body, head, strands of hair.</summary>
[ScriptedImporter(2, "sman")]
public class ShibuyaPersonImporter : ScriptedImporter
{
    public override void OnImportAsset(AssetImportContext ctx)
    {
        using var r = new BinaryReader(new MemoryStream(File.ReadAllBytes(ctx.assetPath))); if (Encoding.ASCII.GetString(r.ReadBytes(4)) != "SMAN" || r.ReadInt32() != 1) throw new InvalidDataException("not a .sman file of version 1"); int levels = r.ReadInt32(); Mesh first = null; var still = Enumerable.Repeat(Matrix4x4.identity, ShibuyaPeople.Bones).ToArray();
        T[] Take<T>(int n) where T : struct => MemoryMarshal.Cast<byte, T>(r.ReadBytes(n * Marshal.SizeOf<T>())).ToArray();
        for (int l = 0; l < levels; l++)
        {
            int nv = r.ReadInt32(); var parts = new[] { r.ReadInt32(), r.ReadInt32(), r.ReadInt32() }; var m = new Mesh { name = Path.GetFileNameWithoutExtension(ctx.assetPath) + " " + l }; m.vertices = Take<Vector3>(nv); m.normals = Take<Vector3>(nv); m.uv = Take<Vector2>(nv); byte[] s = r.ReadBytes(nv * 4), w = r.ReadBytes(nv * 4); var ix = Take<int>(parts.Sum());
            m.boneWeights = Enumerable.Range(0, nv).Select(i => new BoneWeight { boneIndex0 = s[i * 4], boneIndex1 = s[i * 4 + 1], boneIndex2 = s[i * 4 + 2], boneIndex3 = s[i * 4 + 3], weight0 = w[i * 4] / 255f, weight1 = w[i * 4 + 1] / 255f, weight2 = w[i * 4 + 2] / 255f, weight3 = w[i * 4 + 3] / 255f }).ToArray(); m.bindposes = still;
            m.subMeshCount = parts[2] > 0 ? 3 : 2; for (int k = 0, at = 0; k < m.subMeshCount; at += parts[k++]) m.SetTriangles(ix, at, parts[k], k, false); m.RecalculateBounds(); m.RecalculateTangents(); m.RecalculateUVDistributionMetrics(); m.UploadMeshData(false); ctx.AddObjectToAsset("level" + l, m); first ??= m;
        }
        ctx.SetMainObject(first);
    }
}

public static partial class Shibuya
{
    const string Folk = Root + "/People", CastFile = Made + "/Cast.asset";
    static readonly HashSet<string> Suits = new HashSet<string> { "f01", "f02", "f03", "f04", "m13", "m14", "m15" }, Uniforms = new HashSet<string> { "f04", "m17" }, Rare = new HashSet<string> { "f14", "m03", "m10", "m11" }, Dark = new HashSet<string> { "f08", "f10", "f14", "f05" };

    /// <summary>looks and list of all people, from the files of tools/unity/people.py</summary>
    static IEnumerator People()
    {
        if (!File.Exists(Folk + "/cast.json")) throw new Exception("no people yet: run tools/unity/people.py first"); PeopleShader(); yield return null; var shader = AssetDatabase.LoadAssetAtPath<Shader>(Made + "/ShibuyaPeople.shader"); if (!shader || ShaderUtil.ShaderHasError(shader)) throw new Exception("the shader of the people has errors: " + (shader ? string.Join(" | ", ShaderUtil.GetShaderMessages(shader).Take(5).Select(m => $"{m.file}:{m.line} {m.message}")) : "missing"));
        var profile = SkinProfile(); Material Look(string kind, bool skin, bool strands)
        {
            var path = $"{Made}/Materials/Person_{kind}.mat"; var m = AssetDatabase.LoadAssetAtPath<Material>(path); bool fresh = !m; if (fresh) { m = new Material(shader); AssetDatabase.CreateAsset(m, path); /* has to be a file before it can refer to the skin */ } else m.shader = shader; var keys = new List<string> { "_KIND_" + kind.ToUpperInvariant() }; if (skin) keys.Add("_MATERIAL_FEATURE_SUBSURFACE_SCATTERING"); if (strands) keys.Add("_ALPHATEST_ON"); m.shaderKeywords = keys.ToArray(); m.SetFloat("_Kind", Array.IndexOf(new[] { "Body", "Head", "Strands" }, kind));
            m.SetInt("_StencilRefGBuffer", skin ? 14 : 10); HDMaterial.SetDiffusionProfile(m, profile); m.SetFloat("_MaterialID", skin ? 0 : 1); m.SetFloat("_AlphaCutoffEnable", strands ? 1 : 0); m.SetFloat("_ZTestGBuffer", strands ? 3 : 4); m.renderQueue = strands ? 2450 : 2000; m.SetFloat("_CullMode", 2); m.SetFloat("_CullModeForward", 2); m.SetVector("_ShibuyaSkin", Vector4.one); m.SetShaderPassEnabled("MotionVectors", true);
            EditorUtility.SetDirty(m); return m;
        }
        Directory.CreateDirectory(Made + "/Materials"); AssetDatabase.Refresh(); var info = JsonUtility.FromJson<ShibuyaCast.Info>(File.ReadAllText(Folk + "/cast.json")); var cast = AssetDatabase.LoadAssetAtPath<ShibuyaCast>(CastFile); if (!cast) { cast = ScriptableObject.CreateInstance<ShibuyaCast>(); AssetDatabase.CreateAsset(cast, CastFile); }
        cast.body = Look("Body", true, false); cast.head = Look("Head", true, false); cast.strands = Look("Strands", false, true); cast.motion = AssetDatabase.LoadAssetAtPath<TextAsset>(Folk + "/motion.bytes"); cast.ground = AssetDatabase.LoadAssetAtPath<TextAsset>(Folk + "/ground.bytes"); cast.clips = info.clips; Vector3 J(float[] a, int b) => new Vector3(a[b * 3], a[b * 3 + 1], a[b * 3 + 2]); cast.headF = J(info.jointsF, 5); cast.neckF = J(info.jointsF, 4); cast.headM = J(info.jointsM, 5); cast.neckM = J(info.jointsM, 4); cast.joints = Enumerable.Range(0, 104).Select(i => J(i < 52 ? info.jointsF : info.jointsM, i % 52)).ToArray();
        Texture2D Pic(string n) => AssetDatabase.LoadAssetAtPath<Texture2D>($"{Folk}/Textures/{n}.png") ?? throw new Exception("picture missing: " + n); var faces = new List<ShibuyaCast.Face>();
        foreach (var p in info.chars) for (int v = 0; v < 2; v++)
        {
            string id = p.id + "ab"[v]; var levels = AssetDatabase.LoadAllAssetsAtPath($"{Folk}/{id}.sman").OfType<Mesh>().OrderBy(m => m.name).ToArray(); if (levels.Length != 5) throw new Exception($"person {id} is not imported"); int h = v * 6;
            faces.Add(new ShibuyaCast.Face { id = p.id, female = p.female == 1, suit = Suits.Contains(p.id), uniform = Uniforms.Contains(p.id), rare = Rare.Contains(p.id), dark = Dark.Contains(p.id), strands = p.strands >= 0, levels = levels, top = p.top, bottom = p.bottom, hair0 = new Vector3(p.hair[h], p.hair[h + 1], p.hair[h + 2]), hair1 = new Vector3(p.hair[h + 3], p.hair[h + 4], p.hair[h + 5]), bodyColour = Pic(p.id + "_B_BC"), bodyNormal = Pic(p.id + "_B_N"), bodyMask = Pic(p.id + "_B_M"), headColour = Pic(id + "_H_BC"), headNormal = Pic(id + "_H_N"), headMask = Pic(id + "_H_M"), hair = p.strands >= 0 ? Pic(p.id + "_Hair") : null }); yield return null;
        }
        cast.faces = faces.ToArray(); EditorUtility.SetDirty(cast); AssetDatabase.SaveAssets(); Log($"{cast.faces.Length} faces, {cast.clips.Length} movements");
    }
    static DiffusionProfileSettings SkinProfile() => AssetDatabase.LoadAssetAtPath<DiffusionProfileSettings>("Packages/com.unity.render-pipelines.high-definition/Runtime/RenderPipelineResources/SkinDiffusionProfile.asset") ?? throw new Exception("HDRP's skin is missing");
    static void PeopleShader()
    {
        string lit = File.ReadAllText(Path.GetFullPath(HdrpLit + "Lit.shader")), vars = File.ReadAllText(Path.GetFullPath(HdrpLit + "LitProperties.hlsl")); void Save(string f, string t) { if (!File.Exists(f) || File.ReadAllText(f) != t) File.WriteAllText(f, t); }
        Save(Made + "/ShibuyaPeopleProperties.hlsl", ShibuyaShaderText.Properties(vars, "People")); Save(Made + "/ShibuyaCarProperties.hlsl", ShibuyaShaderText.Properties(vars, "Car")); Save(Made + "/ShibuyaCar.shader", ShibuyaShaderText.Shader(lit, "Car")); Save(Made + "/ShibuyaPeople.shader", ShibuyaShaderText.Shader(lit, "People")); AssetDatabase.Refresh();
    }
}
