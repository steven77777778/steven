using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using UnityEditor;
using UnityEditor.AssetImporters;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Reads the .smesh files written by tools/unity/export.py. The slot names are kept as label "slot|slot|..." of the user data.</summary>
[ScriptedImporter(1, "smesh")]
public class ShibuyaMeshImporter : ScriptedImporter
{
    [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct Vertex { public Vector3 p; public ulong n, t; public Vector2 uv; public uint pal; }
    public static readonly VertexAttributeDescriptor[] Layout =
    {
        new VertexAttributeDescriptor(VertexAttribute.Position, VertexAttributeFormat.Float32, 3), new VertexAttributeDescriptor(VertexAttribute.Normal, VertexAttributeFormat.Float16, 4), new VertexAttributeDescriptor(VertexAttribute.Tangent, VertexAttributeFormat.Float16, 4),
        new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.Float32, 2), new VertexAttributeDescriptor(VertexAttribute.TexCoord3, VertexAttributeFormat.Float16, 2)
    };
    public override void OnImportAsset(AssetImportContext ctx)
    {
        var mesh = Read(File.ReadAllBytes(ctx.assetPath), out _); mesh.name = Path.GetFileNameWithoutExtension(ctx.assetPath);
        if (mesh.GetIndexCount(0) > 0 && mesh.vertexCount > 1500 && !mesh.name.EndsWith("_ground") && !mesh.name.EndsWith("_screen"))
            try { MeshLodUtility.GenerateMeshLods(mesh, 4); } catch (Exception e) { ctx.LogImportWarning("no simpler versions of this mesh: " + e.Message); }
        ctx.AddObjectToAsset("mesh", mesh); ctx.SetMainObject(mesh);
    }
    public static Mesh Read(byte[] file, out string[] slots)
    {
        using var r = new BinaryReader(new MemoryStream(file)); if (Encoding.ASCII.GetString(r.ReadBytes(4)) != "SMSH" || r.ReadInt32() != 1) throw new InvalidDataException("not a .smesh file of version 1");
        int nv = r.ReadInt32(), ni = r.ReadInt32(); bool wide = r.ReadInt32() == 1; int ns = r.ReadInt32(); Vector3 V() => new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle()); Vector3 lo = V(), hi = V(); var bounds = new Bounds(); bounds.SetMinMax(lo, hi);
        var parts = new SubMeshDescriptor[ns]; slots = new string[ns];
        for (int i = 0; i < ns; i++) { int a = r.ReadInt32(), c = r.ReadInt32(); slots[i] = Encoding.UTF8.GetString(r.ReadBytes(r.ReadInt32())); parts[i] = new SubMeshDescriptor(a, c) { bounds = bounds, firstVertex = 0, vertexCount = nv }; }
        var v = MemoryMarshal.Cast<byte, Vertex>(r.ReadBytes(nv * 40)).ToArray(); const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices | MeshUpdateFlags.DontNotifyMeshUsers;
        var m = new Mesh(); m.SetVertexBufferParams(nv, Layout); m.SetVertexBufferData(v, 0, 0, nv, 0, quiet); m.SetIndexBufferParams(ni, wide ? IndexFormat.UInt32 : IndexFormat.UInt16);
        if (wide) m.SetIndexBufferData(MemoryMarshal.Cast<byte, uint>(r.ReadBytes(ni * 4)).ToArray(), 0, 0, ni, quiet); else m.SetIndexBufferData(MemoryMarshal.Cast<byte, ushort>(r.ReadBytes(ni * 2)).ToArray(), 0, 0, ni, quiet);
        m.SetSubMeshes(parts, quiet); m.bounds = bounds; return m;
    }
}

public class ShibuyaTextureImporter : AssetPostprocessor
{
    void OnPreprocessTexture()
    {
        if (!assetPath.StartsWith("Assets/Shibuya/Textures/")) return;
        var n = Path.GetFileNameWithoutExtension(assetPath); var t = (TextureImporter)assetImporter; bool table = n.StartsWith("T_Palette") || n == "T_ShopDyes", tiny = n.StartsWith("T_Flat") || n == "T_White";
        t.textureType = TextureImporterType.Default; t.sRGBTexture = !(n.EndsWith("_N") || n.EndsWith("_ORM") || n.StartsWith("T_Flat")); t.npotScale = TextureImporterNPOTScale.None; t.ignorePngGamma = true;
        t.alphaSource = n == "T_Palette_BCE" ? TextureImporterAlphaSource.FromInput : TextureImporterAlphaSource.None; t.mipmapEnabled = !table; t.filterMode = table ? FilterMode.Point : FilterMode.Trilinear; t.wrapMode = table ? TextureWrapMode.Clamp : TextureWrapMode.Repeat; t.anisoLevel = table ? 0 : 8; t.streamingMipmaps = !table && !tiny;
        t.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Standalone", overridden = true, maxTextureSize = 4096, format = table || tiny ? TextureImporterFormat.RGBA32 : TextureImporterFormat.BC7, compressionQuality = 50 });
    }
}
