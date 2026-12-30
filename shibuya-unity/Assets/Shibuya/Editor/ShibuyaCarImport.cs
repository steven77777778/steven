using System;
using System.Collections;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

public static partial class Shibuya
{
    const string Garage = Root + "/Cars", FleetFile = Made + "/Fleet.asset";
    /// <summary>paint, glass and list of the cars, from the files of tools/unity/people.py</summary>
    static IEnumerator Cars()
    {
        if (!File.Exists(Garage + "/traffic.json")) throw new Exception("no cars yet: run people.sh with cars first"); PeopleShader(); yield return null; var shader = AssetDatabase.LoadAssetAtPath<Shader>(Made + "/ShibuyaCar.shader"); if (!shader || ShaderUtil.ShaderHasError(shader)) throw new Exception("the shader of the cars has errors: " + (shader ? string.Join(" | ", ShaderUtil.GetShaderMessages(shader).Take(5).Select(m => $"{m.file}:{m.line} {m.message}")) : "missing"));
        Material Look(string name, Shader s) { var path = $"{Made}/Materials/Car_{name}.mat"; var m = AssetDatabase.LoadAssetAtPath<Material>(path); if (m) m.shader = s; else AssetDatabase.CreateAsset(m = new Material(s), path); EditorUtility.SetDirty(m); return m; }
        Material Pane(string name, Color colour) { var m = Look(name, UnityEngine.Shader.Find("HDRP/Lit")); m.SetColor("_BaseColor", colour); m.SetFloat("_Smoothness", .97f); m.SetFloat("_Metallic", 0); HDMaterial.SetSurfaceType(m, true); HDMaterial.ValidateMaterial(m); return m; }
        Directory.CreateDirectory(Made + "/Materials"); var fleet = AssetDatabase.LoadAssetAtPath<ShibuyaFleet>(FleetFile); if (!fleet) { fleet = ScriptableObject.CreateInstance<ShibuyaFleet>(); AssetDatabase.CreateAsset(fleet, FleetFile); }
        fleet.paint = Look("Paint", shader); fleet.paint.SetTexture("_BaseColorMap", AssetDatabase.LoadAssetAtPath<Texture2D>(Garage + "/atlas.png") ?? throw new Exception("picture missing: atlas.png")); fleet.paint.SetShaderPassEnabled("MotionVectors", true);
        fleet.glass = Pane("Glass", new Color(.15f, .165f, .17f, .30f)); fleet.dark = Pane("GlassDark", new Color(.11f, .12f, .125f, .80f)); fleet.front = Pane("GlassFront", new Color(.2f, .21f, .21f, .14f)); fleet.red = Pane("GlassRed", new Color(.26f, .008f, .012f, .66f));
        var beam = AssetDatabase.LoadAssetAtPath<Texture2D>(Made + "/Beam.asset"); if (!beam) AssetDatabase.CreateAsset(beam = new Texture2D(256, 256, TextureFormat.RGBA32, false, true) { wrapMode = TextureWrapMode.Clamp }, Made + "/Beam.asset"); var light = new Color[65536];
        for (int y = 0; y < 256; y++) for (int x = 0; x < 256; x++) // low beam for driving on the left: bright just under the horizon, rising to the left, nothing above
        {
            float u = (x - 127.5f) / 127.5f, v = (y - 127.5f) / 127.5f, top = Mathf.Max(0, -u - .02f) * .22f - .012f, l = Mathf.Exp(-(u - .02f) * (u - .02f) / .05f - (v + .05f) * (v + .05f) / .0035f) + .30f * Mathf.Exp(-u * u / .42f - (v + .11f) * (v + .11f) / .022f) + .05f * Mathf.Exp(-u * u / .5f - (v + .3f) * (v + .3f) / .12f); l *= Mathf.SmoothStep(1, .004f, Mathf.InverseLerp(top - .02f, top + .025f, v)) * Mathf.Clamp01((1 - Mathf.Sqrt(u * u + v * v)) * 6); light[y * 256 + x] = new Color(l, l, l, 1);
        }
        beam.SetPixels(light); beam.Apply(); EditorUtility.SetDirty(beam); fleet.beam = beam; var info = JsonUtility.FromJson<ShibuyaFleet.Info>(File.ReadAllText(Garage + "/traffic.json")); Mesh Shape(string n) => AssetDatabase.LoadAssetAtPath<Mesh>($"{Garage}/{n}.smesh") ?? throw new Exception("car missing: " + n);
        foreach (var m in info.cars) { m.body = Enumerable.Range(0, 3).Select(l => Shape(m.name + l)).ToArray(); m.wheel = Enumerable.Range(0, 3).Select(l => Shape(m.name + "_w" + l)).ToArray(); for (int l = 0; l < 3; l++) if (m.body[l].subMeshCount != m.slots[l].Split('|').Length) throw new Exception($"car {m.name}: {m.body[l].subMeshCount} parts, {m.slots[l]}"); }
        if (File.Exists(Garage + "/train.json")) // front, middle, middle with pantograph, tail: each near and far
        {
            var way = JsonUtility.FromJson<ShibuyaFleet.Rails>(File.ReadAllText(Garage + "/train.json")); fleet.track = way.points; fleet.trackStep = way.step; fleet.train = new[] { "front", "middle", "power", "tail" }.SelectMany(k => new[] { Shape($"train_{k}0"), Shape($"train_{k}1") }).ToArray(); foreach (var m in fleet.train) if (m.subMeshCount != 2) throw new Exception("train: " + m.name);
            if (AssetImporter.GetAtPath(Garage + "/train.png") is TextureImporter art && !art.mipMapsPreserveCoverage) { art.mipMapsPreserveCoverage = true; art.alphaTestReferenceValue = .5f; art.anisoLevel = 8; art.SaveAndReimport(); } // the dots stay when they are far away
            fleet.trainPaint = Look("Train", shader); fleet.trainPaint.SetTexture("_BaseColorMap", AssetDatabase.LoadAssetAtPath<Texture2D>(Garage + "/train.png") ?? throw new Exception("picture missing: train.png")); fleet.trainPaint.SetShaderPassEnabled("MotionVectors", true);
        }
        fleet.models = info.cars; fleet.routes = info.routes; EditorUtility.SetDirty(fleet); AssetDatabase.SaveAssets(); Log($"{fleet.models.Length} cars, {fleet.routes.Length} routes");
    }
}
