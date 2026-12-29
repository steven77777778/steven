using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using UnityEditor;
using UnityEditor.AssetImporters;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Reads the .smesh files written by tools/unity/export.py. The slot names are kept as label "slot|slot|..." of the user data.</summary>
[ScriptedImporter(4, "smesh")]
public class ShibuyaMeshImporter : ScriptedImporter
{
    [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct Vertex { public Vector3 p, n; public ulong t; public Vector2 uv, side; public uint pal; } // the light baker refuses whole models when normals, UV0 or UV1 are not 32 bit
    [StructLayout(LayoutKind.Sequential, Pack = 1)] struct Stored { public Vector3 p; public ulong n, t; public Vector2 uv; public uint pal; }
    public static readonly VertexAttributeDescriptor[] Layout =
    {
        new VertexAttributeDescriptor(VertexAttribute.Position, VertexAttributeFormat.Float32, 3), new VertexAttributeDescriptor(VertexAttribute.Normal, VertexAttributeFormat.Float32, 3), new VertexAttributeDescriptor(VertexAttribute.Tangent, VertexAttributeFormat.Float16, 4),
        new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.Float32, 2), new VertexAttributeDescriptor(VertexAttribute.TexCoord1, VertexAttributeFormat.Float32, 2), new VertexAttributeDescriptor(VertexAttribute.TexCoord3, VertexAttributeFormat.Float16, 2)
    };
    public override void OnImportAsset(AssetImportContext ctx)
    {
        bool car = ctx.assetPath.StartsWith("Assets/Shibuya/Cars/"); var mesh = Read(File.ReadAllBytes(ctx.assetPath), out _, !car, Path.GetFileName(ctx.assetPath).StartsWith("SM_aboard")); mesh.name = Path.GetFileNameWithoutExtension(ctx.assetPath);
        if (!car && mesh.GetIndexCount(0) > 0 && mesh.vertexCount > 1500 && !mesh.name.EndsWith("_ground") && !mesh.name.EndsWith("_screen"))
            try { MeshLodUtility.GenerateMeshLods(mesh, 4); } catch (Exception e) { ctx.LogImportWarning("no simpler versions of this mesh: " + e.Message); }
        ctx.AddObjectToAsset("mesh", mesh); ctx.SetMainObject(mesh);
    }
    public static Mesh Read(byte[] file, out string[] slots, bool baked = true, bool stand = false)
    {
        using var r = new BinaryReader(new MemoryStream(file)); if (Encoding.ASCII.GetString(r.ReadBytes(4)) != "SMSH" || r.ReadInt32() != 1) throw new InvalidDataException("not a .smesh file of version 1");
        int nv = r.ReadInt32(), ni = r.ReadInt32(); bool wide = r.ReadInt32() == 1; int ns = r.ReadInt32(); Vector3 V() => new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle()); Vector3 lo = V(), hi = V(); var bounds = new Bounds(); bounds.SetMinMax(lo, hi);
        var parts = new SubMeshDescriptor[ns]; slots = new string[ns];
        for (int i = 0; i < ns; i++) { int a = r.ReadInt32(), c = r.ReadInt32(); slots[i] = Encoding.UTF8.GetString(r.ReadBytes(r.ReadInt32())); parts[i] = new SubMeshDescriptor(a, c) { bounds = bounds, firstVertex = 0, vertexCount = nv }; }
        var stored = MemoryMarshal.Cast<byte, Stored>(r.ReadBytes(nv * 40)); var v = new List<Vertex>(nv + nv / 8); foreach (var s in stored) v.Add(new Vertex { p = s.p, n = new Vector3(Mathf.HalfToFloat((ushort)s.n), Mathf.HalfToFloat((ushort)(s.n >> 16)), Mathf.HalfToFloat((ushort)(s.n >> 32))), t = s.t, uv = s.uv, pal = s.pal });
        var ix = new int[ni]; if (wide) MemoryMarshal.Cast<byte, int>(r.ReadBytes(ni * 4)).CopyTo(ix); else { var small = MemoryMarshal.Cast<byte, ushort>(r.ReadBytes(ni * 2)); for (int i = 0; i < ni; i++) ix[i] = small[i]; }
        if (stand) Stand(v); if (baked) Sides(v, ix, bounds); nv = v.Count; wide |= nv > 65535; for (int i = 0; i < ns; i++) parts[i].vertexCount = nv; const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices | MeshUpdateFlags.DontNotifyMeshUsers;
        var m = new Mesh(); m.SetVertexBufferParams(nv, Layout); m.SetVertexBufferData(v.ToArray(), 0, 0, nv, 0, quiet); m.SetIndexBufferParams(ni, wide ? IndexFormat.UInt32 : IndexFormat.UInt16);
        if (wide) m.SetIndexBufferData(ix, 0, 0, ni, quiet); else m.SetIndexBufferData(Array.ConvertAll(ix, i => (ushort)i), 0, 0, ni, quiet);
        m.SetSubMeshes(parts, quiet); m.bounds = bounds; return m;
    }
    /// <summary>The boards in front of the shops were modelled with the hinge at the bottom. The two panels are turned the other way round; pictures stay upright.</summary>
    static void Stand(List<Vertex> v)
    {
        for (int i = 0; i < v.Count; i++) { var w = v[i]; if (Mathf.Abs(w.p.x) > .29f || w.p.y > 1.03f) continue; float s = Mathf.Sign(w.p.z); w.p.z -= s * .424f * (w.p.y - .56f); w.n = Quaternion.AngleAxis(-s * 24, Vector3.right) * w.n; v[i] = w; }
    }
    /// <summary>UV1 for the baker, which has to know what colour a surface throws back: the model seen from its six sides, side by side in a 3 x 2 grid. Points shared by two sides are doubled.</summary>
    static void Sides(List<Vertex> v, int[] ix, Bounds b)
    {
        var side = new int[v.Count]; var twins = new Dictionary<(int, int), int>(); Vector3 lo = b.min, size = Vector3.Max(b.size, Vector3.one * .001f);
        Vector2 At(Vector3 p, int k) { var q = p - lo; float x = q.x / size.x, y = q.y / size.y, z = q.z / size.z; var (s, t) = (k >> 1) switch { 0 => (z, y), 1 => (x, z), _ => (x, y) }; return new Vector2((k % 3 + .02f + .96f * Mathf.Clamp01(s)) / 3, (k / 3 + .02f + .96f * Mathf.Clamp01(t)) / 2); }
        for (int f = 0; f + 2 < ix.Length; f += 3)
        {
            var n = Vector3.Cross(v[ix[f + 1]].p - v[ix[f]].p, v[ix[f + 2]].p - v[ix[f]].p); float x = Mathf.Abs(n.x), y = Mathf.Abs(n.y), z = Mathf.Abs(n.z); int k = x >= y && x >= z ? (n.x > 0 ? 0 : 1) : y >= z ? (n.y > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
            for (int c = f; c < f + 3; c++)
            {
                int i = ix[c]; var w = v[i]; if (side[i] == 0) { side[i] = k + 1; w.side = At(w.p, k); v[i] = w; continue; }
                if (side[i] == k + 1) continue; if (!twins.TryGetValue((i, k), out int j)) { j = v.Count; w.side = At(w.p, k); v.Add(w); twins[(i, k)] = j; } ix[c] = j;
            }
        }
    }
}

public class ShibuyaTextureImporter : AssetPostprocessor
{
    void OnPreprocessTexture()
    {
        if (assetPath.StartsWith("Assets/Shibuya/Sky/")) // photographed skies, 360 degrees wide
        {
            var s = (TextureImporter)assetImporter; s.textureShape = TextureImporterShape.TextureCube; s.generateCubemap = TextureImporterGenerateCubemap.Cylindrical; s.sRGBTexture = false; s.mipmapEnabled = true; s.filterMode = FilterMode.Trilinear; s.wrapMode = TextureWrapMode.Clamp;
            s.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Standalone", overridden = true, maxTextureSize = 2048, format = TextureImporterFormat.BC6H, compressionQuality = 50 }); return;
        }
        if (assetPath.StartsWith("Assets/Shibuya/People/"))
        {
            var p = (TextureImporter)assetImporter; bool colour = assetPath.EndsWith("_BC.png"), two = assetPath.EndsWith("_N.png") || assetPath.EndsWith("_Hair.png"); p.textureType = TextureImporterType.Default; p.sRGBTexture = colour; p.ignorePngGamma = true; p.alphaSource = TextureImporterAlphaSource.None; p.mipmapEnabled = true; p.streamingMipmaps = true; p.filterMode = FilterMode.Trilinear; p.wrapMode = TextureWrapMode.Clamp; p.anisoLevel = 4;
            p.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Standalone", overridden = true, maxTextureSize = 2048, format = two ? TextureImporterFormat.BC5 : TextureImporterFormat.BC7, compressionQuality = 50 }); return;
        }
        if (assetPath == "Assets/Shibuya/Cars/atlas.png") // number plates, taxi signs, lettering, screens
        {
            var a = (TextureImporter)assetImporter; a.textureType = TextureImporterType.Default; a.alphaSource = TextureImporterAlphaSource.FromInput; a.mipmapEnabled = true; a.filterMode = FilterMode.Trilinear; a.wrapMode = TextureWrapMode.Clamp; a.anisoLevel = 8; a.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Standalone", overridden = true, maxTextureSize = 4096, format = TextureImporterFormat.BC7, compressionQuality = 50 }); return;
        }
        if (!assetPath.StartsWith("Assets/Shibuya/Textures/")) return;
        var n = Path.GetFileNameWithoutExtension(assetPath); var t = (TextureImporter)assetImporter; bool table = n.StartsWith("T_Palette") || n == "T_ShopDyes", tiny = n.StartsWith("T_Flat") || n == "T_White";
        t.textureType = TextureImporterType.Default; t.sRGBTexture = !(n.EndsWith("_N") || n.EndsWith("_ORM") || n.StartsWith("T_Flat")); t.npotScale = TextureImporterNPOTScale.None; t.ignorePngGamma = true;
        t.alphaSource = n == "T_Palette_BCE" ? TextureImporterAlphaSource.FromInput : TextureImporterAlphaSource.None; t.mipmapEnabled = !table; t.filterMode = table ? FilterMode.Point : FilterMode.Trilinear; t.wrapMode = table ? TextureWrapMode.Clamp : TextureWrapMode.Repeat; t.anisoLevel = table ? 0 : 8; t.streamingMipmaps = !table && !tiny;
        t.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Standalone", overridden = true, maxTextureSize = 4096, format = table || tiny ? TextureImporterFormat.RGBA32 : TextureImporterFormat.BC7, compressionQuality = 50 });
    }
}
