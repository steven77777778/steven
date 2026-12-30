using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Rendering;
using UnityEngine;
using UnityEngine.Rendering;
using V3 = UnityEngine.Vector3;

// shelves of a shop that is open for business: no holes between the articles, and several of each one behind the other
public static partial class Shibuya
{
    // in metres of the furniture: end of the boards at the back, half the width between the sides, height of the boards. The front is at z = 0
    static readonly Dictionary<string, (float back, float side, float[] boards)> Shelf = new Dictionary<string, (float, float, float[])>
    {
        ["SM_item_wallshelf"] = (.36f, .43f, new[] { .15f, .49f, .82f, 1.13f, 1.44f, 1.75f }), ["SM_item_gondola"] = (.40f, .43f, new[] { .15f, .47f, .78f, 1.08f }), ["SM_item_fridge"] = (.61f, .325f, new[] { .15f, .48f, .81f, 1.14f, 1.47f }), ["SM_item_chiller"] = (.70f, .41f, new[] { .33f, .69f, 1.01f, 1.31f, 1.59f })
    };
    static readonly HashSet<string> Packed = new HashSet<string>("bag boxS boxM boxL boxF bread can pet cup cupw jar onigiri sand bento pump tubec cosm1 cosm2 cosm3 cosm4 cosm6 serum shamp lip".Split(' ').Select(n => "SM_item_" + n));
    static readonly HashSet<string> Racked = new HashSet<string> { "SM_item_onigiri", "SM_item_sand" }, Piled = new HashSet<string> { "SM_item_bento", "SM_item_bread" };
    class Good { public string mesh; public V3 p, s, at, size, low; public Quaternion q; public int article, rows = 1, level = -1; public bool upright; public Good Copy() => (Good)MemberwiseClone(); }

    /// <summary>the articles of a shop with the holes filled. Names of several in a row: mesh#number</summary>
    static ShibuyaData.Group[] Stocked(ShibuyaData.Shop s, out int added)
    {
        var rest = new List<ShibuyaData.Group>(); var goods = new List<Good>(); var glass = new HashSet<string>(s.goods.Select(g => g.mesh).Where(n => n.EndsWith("__glass")).Select(n => n.Substring(0, n.Length - 7)).Where(Packed.Contains)); added = 0; var chance = new System.Random(s.index * 7919 + 17);
        foreach (var g in s.goods)
        {
            if (!Packed.Contains(g.mesh)) { if (!(g.mesh.EndsWith("__glass") && Packed.Contains(g.mesh.Substring(0, g.mesh.Length - 7)))) rest.Add(g); if (g.mesh.EndsWith("__glass") || Shelf.ContainsKey(g.mesh)) continue; }
            var b = MeshOf(g.mesh).bounds; for (int i = 0; i < g.article.Length; i++) { int k = i * 10; var t = g.trs; var o = new Good { mesh = g.mesh, p = new V3(t[k], t[k + 1], t[k + 2]), q = new Quaternion(t[k + 3], t[k + 4], t[k + 5], t[k + 6]), s = new V3(t[k + 7], t[k + 8], t[k + 9]), article = g.article[i] }; o.size = V3.Scale(b.size, o.s); o.low = V3.Scale(b.min, o.s); goods.Add(o); }
        }
        foreach (var g in s.goods.Where(g => Shelf.ContainsKey(g.mesh)))
            for (int i = 0; i < g.article.Length; i++)
            {
                var (back, side, boards) = Shelf[g.mesh]; int k = i * 10; var t = g.trs; V3 at = new V3(t[k], t[k + 1], t[k + 2]); var turn = new Quaternion(t[k + 3], t[k + 4], t[k + 5], t[k + 6]); var away = Quaternion.Inverse(turn); var inside = new List<Good>(); side *= t[k + 7]; back *= t[k + 9];
                foreach (var o in goods) { if (o.level >= 0) continue; var l = away * (o.p - at); if (Mathf.Abs(l.x) > side + .02f || l.y < .1f || l.y > 2.1f || l.z < -.04f || l.z > back + .05f) continue; o.at = l; var turned = away * o.q; o.upright = (turned * V3.forward).z > .97f && (turned * V3.up).y > .97f; int near = Array.FindIndex(boards, y => Mathf.Abs(l.y - y) < .02f); o.level = near < 0 ? 99 : near; inside.Add(o); }
                var more = new List<Good>();
                foreach (var board in inside.Where(o => o.level < 99).GroupBy(o => o.level))
                {
                    float x = -side; Good last = null; void Fill(float until, Good like, Good next)
                    {
                        if (like == null || !Packed.Contains(like.mesh) || !like.upright) like = next; if (like == null || !Packed.Contains(like.mesh) || !like.upright) return; float wide = like.size.x * 1.04f; int n = Mathf.FloorToInt((until - x + .004f) / wide); if (n < 1 || until - x < wide + .01f) return;
                        for (int j = 0; j < n; j++) { if (chance.NextDouble() < .07) continue; /* sold */ var c = like.Copy(); c.at.x = x + (until - x) * (j + .5f) / n; c.at.z += (float)(chance.NextDouble() - .5) * .006f; c.p = at + turn * c.at; more.Add(c); }
                    }
                    foreach (var o in board.OrderBy(o => o.at.x)) { float l = o.at.x - o.size.x / 2, r = o.at.x + o.size.x / 2; Fill(l, last, o); if (r > x) { x = r; last = o; } } Fill(side, last, null);
                }
                inside.AddRange(more); goods.AddRange(more); added += more.Count;
                foreach (var o in inside)
                {
                    if (!o.upright || !Packed.Contains(o.mesh)) continue; var m = MeshOf(o.mesh); long tris = 0; for (int j = 0; j < m.subMeshCount; j++) tris += m.GetIndexCount(j, 0) / 3; bool rack = Racked.Contains(o.mesh) && g.mesh == "SM_item_chiller"; int most = (int)Mathf.Clamp((rack ? 2600 : 1100) / Mathf.Max(tris, 1), 1, rack ? 9 : 5); if (most < 2 || m.vertexCount > 1500) continue;
                    float end = o.at.z + o.low.z + o.size.z, free = back - end; foreach (var b in inside) if (b != o && b.at.z > o.at.z + .012f && Mathf.Abs(b.at.y - o.at.y) < .05f && Mathf.Abs(b.at.x - o.at.x) < (b.size.x + o.size.x) * .42f) free = Mathf.Min(free, b.at.z + b.low.z - end); o.rows = Mathf.Clamp(1 + Mathf.FloorToInt(free / (o.size.z * 1.05f)), 1, most);
                }
                // low things do not leave half of a shelf empty: triangles of rice and sandwiches lie on sloping racks, boxes and bread on top of each other
                more.Clear(); foreach (var o in inside)
                {
                    if (!o.upright || o.level >= boards.Length) continue; float gap = (o.level + 1 < boards.Length ? boards[o.level + 1] : boards[o.level] + .3f) - boards[o.level] - .06f;
                    if (Racked.Contains(o.mesh)) { if (g.mesh != "SM_item_chiller") continue; float slope = Mathf.Min(17, Mathf.Asin(Mathf.Clamp01((gap - o.size.y - .02f) / Mathf.Max(.05f, o.rows * o.size.z * 1.05f))) * Mathf.Rad2Deg); o.q *= Quaternion.Euler(-slope, 0, 0); continue; }
                    if (!Piled.Contains(o.mesh)) continue; int layers = Mathf.Min(3, Mathf.FloorToInt(gap * .8f / o.size.y)); for (int j = 1; j < layers && chance.NextDouble() < .8; j++) { var c = o.Copy(); c.p += turn * new V3((float)(chance.NextDouble() - .5) * .012f, o.size.y * j, (float)(chance.NextDouble() - .5) * .008f); more.Add(c); }
                }
                goods.AddRange(more); added += more.Count;
            }
        foreach (var g in goods.Where(o => Packed.Contains(o.mesh)).GroupBy(o => (o.mesh, o.rows)))
            foreach (bool clear in glass.Contains(g.Key.mesh) ? new[] { false, true } : new[] { false })
                rest.Add(new ShibuyaData.Group { mesh = g.Key.mesh + (clear ? "__glass" : "") + (g.Key.rows > 1 ? "#" + g.Key.rows : ""), count = g.Count(), trs = g.SelectMany(o => new[] { o.p.x, o.p.y, o.p.z, o.q.x, o.q.y, o.q.z, o.q.w, o.s.x, o.s.y, o.s.z }).ToArray(), article = g.Select(o => o.article).ToArray() });
        return rest.ToArray();
    }
    static readonly Dictionary<string, Mesh> rows = new Dictionary<string, Mesh>();
    /// <summary>the same article several times, one behind the other, as one mesh</summary>
    static Mesh RowOf(string name)
    {
        int cut = name.IndexOf('#'); if (cut < 0) return MeshOf(name); if (rows.TryGetValue(name, out var made) && made) return made; int n = int.Parse(name.Substring(cut + 1)); string one = name.Substring(0, cut); var m = MeshOf(one); float step = MeshOf(one.Replace("__glass", "")).bounds.size.z * 1.05f;
        using var data = Mesh.AcquireReadOnlyMeshData(m); var v = data[0].GetVertexData<ShibuyaMeshImporter.Vertex>(); int nv = v.Length; var all = new ShibuyaMeshImporter.Vertex[nv * n]; for (int k = 0; k < n; k++) for (int i = 0; i < nv; i++) { var w = v[i]; w.p.z += k * step; all[k * nv + i] = w; }
        var r = new Mesh { name = name, indexFormat = all.Length > 65535 ? IndexFormat.UInt32 : IndexFormat.UInt16 }; r.SetVertexBufferParams(all.Length, ShibuyaMeshImporter.Layout); r.SetVertexBufferData(all, 0, 0, all.Length); r.subMeshCount = m.subMeshCount;
        for (int s = 0; s < m.subMeshCount; s++) { var ix = m.GetIndices(s); r.SetIndices(Enumerable.Range(0, n).SelectMany(k => ix.Select(i => i + k * nv)).ToArray(), MeshTopology.Triangles, s, false); }
        r.RecalculateBounds(); if (!AssetDatabase.IsValidFolder(Made + "/Rows")) AssetDatabase.CreateFolder(Made, "Rows"); AssetDatabase.CreateAsset(r, $"{Made}/Rows/{name.Replace('#', '_')}.asset"); return rows[name] = r;
    }
}

/// <summary>Everything of the city is opaque and drawn deferred. The forward pass that nobody uses took 25 minutes for every game.</summary>
class ShibuyaStrip : IPreprocessShaders
{
    public int callbackOrder => 100;
    public void OnProcessShader(Shader shader, ShaderSnippetData part, IList<ShaderCompilerData> data) { if (shader.name.StartsWith("Shibuya/") && part.passName == "Forward") data.Clear(); }
}
