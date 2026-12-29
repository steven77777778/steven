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
            faces.Add(new ShibuyaCast.Face { id = p.id, female = p.female == 1, suit = Suits.Contains(p.id), uniform = Uniforms.Contains(p.id), rare = Rare.Contains(p.id), dark = Dark.Contains(p.id), strands = p.strands >= 0, levels = levels, top = p.top, bottom = p.bottom, hair0 = new Vector3(p.hair[h], p.hair[h + 1], p.hair[h + 2]), hair1 = new Vector3(p.hair[h + 3], p.hair[h + 4], p.hair[h + 5]), headSkin = HeadSkins[id], bodySkin = BodySkins[p.id], bodyColour = Pic(p.id + "_B_BC"), bodyNormal = Pic(p.id + "_B_N"), bodyMask = Pic(p.id + "_B_M"), headColour = Pic(id + "_H_BC"), headNormal = Pic(id + "_H_N"), headMask = Pic(id + "_H_M"), hair = p.strands >= 0 ? Pic(p.id + "_Hair") : null }); yield return null;
        }
        cast.faces = faces.ToArray(); Things(cast); EditorUtility.SetDirty(cast); AssetDatabase.SaveAssets(); Log($"{cast.faces.Length} faces, {cast.clips.Length} movements");
    }
    // median colour of the skin in every photograph (linear, thousandths): the scans were lit differently, faces and hands of one person did not match
    /// <summary>phones, bags and umbrellas from Carry/carry.bytes (tools/unity/carry.ts)</summary>
    static void Things(ShibuyaCast cast)
    {
        var file = Made + "/Things.asset"; AssetDatabase.DeleteAsset(file); UnityEngine.Object store = null; T Keep<T>(T o, string name) where T : UnityEngine.Object { o.name = name; if (store) AssetDatabase.AddObjectToAsset(o, store); else AssetDatabase.CreateAsset(store = o, file); return o; }
        var names = new[] { "Umbrella", "Phone", "Rucksack", "Handbag", "Tote", "PaperBag", "Briefcase" }; var things = new List<ShibuyaCast.Thing>(); using (var r = new BinaryReader(File.OpenRead(Root + "/Carry/carry.bytes")))
        {
            if (new string(r.ReadChars(4)) != "CARY") throw new Exception("carry.bytes is damaged"); int n = r.ReadInt32(); for (int k = 0; k < n; k++)
            {
                int nv = r.ReadInt32(), ni = r.ReadInt32(), ns = r.ReadInt32(); var look = new int[ns]; var many = new int[ns]; for (int i = 0; i < ns; i++) { look[i] = r.ReadInt32(); many[i] = r.ReadInt32(); }
                var p = new Vector3[nv]; var nn = new Vector3[nv]; var uv = new Vector2[nv]; for (int i = 0; i < nv; i++) { p[i] = new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle()); nn[i] = new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle()); uv[i] = new Vector2(r.ReadSingle(), r.ReadSingle()); }
                var m = new Mesh { vertices = p, normals = nn, uv = uv, subMeshCount = ns }; for (int i = 0; i < ns; i++) { var ix = new int[many[i]]; for (int j = 0; j < ix.Length; j++) ix[j] = r.ReadInt32(); m.SetTriangles(ix, i); } m.RecalculateBounds(); m.RecalculateTangents(); m.UploadMeshData(false); things.Add(new ShibuyaCast.Thing { mesh = Keep(m, names[k]), looks = look });
            }
        }
        using (var r = new BinaryReader(File.OpenRead(Root + "/Carry/straps.bytes"))) // tools/unity/straps.py: the rucksack once for every person, with straps that lie on this body
        {
            if (new string(r.ReadChars(4)) != "STRP") throw new Exception("straps.bytes is damaged"); var bag = things[ShibuyaPeople.Pack].mesh; for (int n = r.ReadInt32(); n > 0; n--)
            {
                var id = new string(r.ReadChars(4)).Trim(); float back = r.ReadSingle(); int nv = r.ReadInt32(), ni = r.ReadInt32(), was = bag.vertexCount; var p = bag.vertices.Select(v => v + new Vector3(0, 0, back)).ToList(); var nn = bag.normals.ToList(); var uv = bag.uv.ToList();
                for (int i = 0; i < nv; i++) { p.Add(new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle())); nn.Add(new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle())); uv.Add(new Vector2(r.ReadSingle(), r.ReadSingle())); } var more = new int[ni]; for (int i = 0; i < ni; i++) more[i] = r.ReadInt32() + was;
                var m = new Mesh { vertices = p.ToArray(), normals = nn.ToArray(), uv = uv.ToArray(), subMeshCount = bag.subMeshCount }; for (int s = 0; s < bag.subMeshCount; s++) m.SetTriangles(s == 0 ? bag.GetTriangles(0).Concat(more).ToArray() : bag.GetTriangles(s), s); m.RecalculateBounds(); m.RecalculateTangents(); m.UploadMeshData(false); Keep(m, "Rucksack " + id); foreach (var f in cast.faces) if (f.id == id) f.pack = m;
            }
            foreach (var f in cast.faces) if (!f.pack) throw new Exception("no rucksack for " + f.id);
        }
        // small repeating pictures: threads of cloth and the grain of leather as slopes, a chat for the phones
        Texture2D Slopes(string name, Func<float, float, float> height, float steep) { const int s = 256; var t = new Texture2D(s, s, TextureFormat.RGBA32, true, true) { wrapMode = TextureWrapMode.Repeat, anisoLevel = 8 }; var c = new Color[s * s]; for (int y = 0; y < s; y++) for (int x = 0; x < s; x++) { float H(int i, int j) => height((x + i + s) % s / (float)s, (y + j + s) % s / (float)s); var v = new Vector3((H(-1, 0) - H(1, 0)) * steep, (H(0, -1) - H(0, 1)) * steep, 1).normalized; c[y * s + x] = new Color(v.x * .5f + .5f, v.y * .5f + .5f, v.z * .5f + .5f, 1); } t.SetPixels(c); t.Apply(true); return Keep(t, name); }
        float Waves(float u, float v) { float a = 0; for (int i = 1; i < 9; i++) a += Mathf.Sin(6.2832f * (u * (i * 7 % 13 + 9) + Mathf.Sin(6.2832f * (v * (i % 3 + 1) + i * .31f)) * .35f)) * Mathf.Sin(6.2832f * (v * (i * 5 % 11 + 9) + Mathf.Sin(6.2832f * (u * (i % 4 + 1) + i * .17f)) * .35f)); return Mathf.Abs(a) * .3f; }
        var weave = Slopes("Weave", (u, v) => { float a = Mathf.Sin(6.2832f * u * 32), b = Mathf.Sin(6.2832f * v * 32); return (Mathf.Repeat(Mathf.Floor(u * 32) + Mathf.Floor(v * 32), 2) < 1 ? Mathf.Abs(a) : Mathf.Abs(b)) * .5f; }, .9f); var grain = Slopes("Grain", Waves, 1.1f);
        var chat = new Texture2D(128, 272, TextureFormat.RGB24, true) { wrapMode = TextureWrapMode.Clamp }; var px = new Color[128 * 272]; var dice = new System.Random(4); for (int i = 0; i < px.Length; i++) px[i] = i / 128 > 246 ? new Color(.16f, .2f, .27f) : i / 128 < 20 ? new Color(.95f, .95f, .96f) : new Color(.55f, .68f, .8f);
        for (int y = 30; y < 232;) { bool mine = dice.NextDouble() < .45; int w = 38 + dice.Next(48), h = 10 + dice.Next(3) * 8, x0 = mine ? 122 - w : 20; for (int j = y; j < y + h; j++) for (int x = x0; x < x0 + w; x++) { bool ink = (j - y) % 8 is >= 3 and <= 5 && x > x0 + 4 && x < x0 + w - 5 && (x * 7 + j / 8 * 13) % 9 > 1; px[j * 128 + x] = ink ? new Color(.2f, .2f, .22f) : mine ? new Color(.52f, .87f, .42f) : Color.white; } y += h + 7; } chat.SetPixels(px); chat.Apply(true); Keep(chat, "Chat");
        var lit = UnityEngine.Shader.Find("HDRP/Lit"); Material Of(string name, Color colour, float smooth, float metal = 0, Texture2D normal = null, float bump = 1) { var m = new Material(lit); m.SetColor("_BaseColor", colour); m.SetFloat("_Smoothness", smooth); m.SetFloat("_Metallic", metal); if (normal) { m.SetTexture("_NormalMap", normal); m.SetFloat("_NormalScale", bump); } HDMaterial.ValidateMaterial(m); return Keep(m, name); }
        var canopy = Of("Canopy", Color.gray, .45f); canopy.SetFloat("_DoubleSidedEnable", 1); HDMaterial.ValidateMaterial(canopy); cast.own = new[] { canopy, Of("Shell", Color.gray, .62f), Of("Nylon", Color.gray, .22f, 0, weave), Of("Leather", Color.gray, .5f, 0, grain), Of("Canvas", Color.gray, .1f, 0, weave, 1.4f), Of("Paper", Color.gray, .2f), Of("Hide", Color.gray, .55f, 0, grain, .7f) };
        var screen = Of("Screen", Color.black, .93f); screen.SetFloat("_UseEmissiveIntensity", 0); screen.SetTexture("_EmissiveColorMap", chat); screen.SetColor("_EmissiveColor", Color.white * 230); screen.SetFloat("_EmissiveExposureWeight", .85f); HDMaterial.ValidateMaterial(screen);
        cast.parts = new[] { Of("Dark", new Color(.13f, .13f, .14f), .5f), Of("Steel", new Color(.72f, .72f, .74f), .68f, 1), Of("Light", new Color(.88f, .87f, .84f), .45f), Of("Gold", new Color(.86f, .72f, .46f), .7f, 1), screen };
        cast.vinyl = Of("Vinyl", new Color(.9f, .93f, .95f, .2f), .9f); cast.vinyl.SetFloat("_DoubleSidedEnable", 1); HDMaterial.SetSurfaceType(cast.vinyl, true); HDMaterial.ValidateMaterial(cast.vinyl); cast.things = things.ToArray();
    }
    static Dictionary<string, Vector3> Skins(string list) { var w = list.Split(' '); var d = new Dictionary<string, Vector3>(); for (int i = 0; i + 3 < w.Length; i += 4) d[w[i]] = new Vector3(int.Parse(w[i + 1]), int.Parse(w[i + 2]), int.Parse(w[i + 3])) / 1000; return d; }
    static readonly Dictionary<string, Vector3> HeadSkins = Skins("f01a 604 386 296 f01b 597 392 296 f02a 533 366 254 f02b 540 371 258 f03a 591 397 279 f03b 617 407 300 f04a 558 337 205 f04b 552 337 202 f05a 521 310 212 f05b 540 323 223 f06a 665 462 318 f06b 665 456 318 f07a 552 352 242 f07b 521 332 223 f08a 565 356 250 f08b 558 361 250 f09a 540 318 205 f09b 565 337 216 f10a 552 381 266 f10b 591 386 279 f11a 604 412 283 f11b 591 402 270 f12a 565 371 246 f12b 578 386 262 f13a 591 418 310 f13b 597 418 305 f14a 558 352 242 f14b 509 318 209 f15a 644 407 287 f15b 638 407 292 m01a 515 283 171 m01b 503 279 171 m02a 497 292 184 m02b 485 287 184 m03a 533 287 195 m03b 540 292 195 m04a 456 242 141 m04b 451 238 141 m05a 533 300 184 m05b 527 296 184 m06a 462 258 153 m06b 456 254 150 m07a 558 328 212 m07b 558 328 212 m08a 397 216 144 m08b 381 209 141 m09a 485 275 162 m09b 479 270 165 m10a 485 254 156 m10b 474 250 156 m11a 578 323 205 m11b 571 323 205 m12a 503 296 184 m12b 497 292 184 m13a 468 258 159 m13b 445 250 156 m14a 462 254 150 m14b 456 254 150 m15a 552 323 205 m15b 546 318 209 m16a 546 310 195 m16b 540 310 198 m17a 565 342 227 m17b 565 342 227");
    static readonly Dictionary<string, Vector3> BodySkins = Skins("f01 658 418 305 f02 552 310 209 f03 701 451 328 f04 604 352 231 f05 533 310 227 f06 658 429 292 f07 631 381 262 f08 672 407 287 f09 578 337 202 f10 665 412 287 f11 658 412 296 f12 571 323 216 f13 723 462 342 f14 651 392 270 f15 644 392 270 m01 521 296 184 m02 597 347 235 m03 591 332 216 m04 509 283 175 m05 610 337 220 m06 578 337 216 m07 617 381 250 m08 565 328 216 m09 521 300 181 m10 617 352 238 m11 584 323 212 m12 546 318 205 m13 552 300 195 m14 533 279 175 m15 604 342 227 m16 578 318 212 m17 565 323 216");
    static DiffusionProfileSettings SkinProfile() => AssetDatabase.LoadAssetAtPath<DiffusionProfileSettings>("Packages/com.unity.render-pipelines.high-definition/Runtime/RenderPipelineResources/SkinDiffusionProfile.asset") ?? throw new Exception("HDRP's skin is missing");
    static void PeopleShader()
    {
        string lit = File.ReadAllText(Path.GetFullPath(HdrpLit + "Lit.shader")), vars = File.ReadAllText(Path.GetFullPath(HdrpLit + "LitProperties.hlsl")); void Save(string f, string t) { if (!File.Exists(f) || File.ReadAllText(f) != t) File.WriteAllText(f, t); }
        Save(Made + "/ShibuyaPeopleProperties.hlsl", ShibuyaShaderText.Properties(vars, "People")); Save(Made + "/ShibuyaCarProperties.hlsl", ShibuyaShaderText.Properties(vars, "Car")); Save(Made + "/ShibuyaCar.shader", ShibuyaShaderText.Shader(lit, "Car")); Save(Made + "/ShibuyaPeople.shader", ShibuyaShaderText.Shader(lit, "People")); AssetDatabase.Refresh();
    }
}
