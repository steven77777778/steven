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
        fleet.glass = Pane("Glass", new Color(.15f, .165f, .17f, .30f)); fleet.dark = Pane("GlassDark", new Color(.11f, .12f, .125f, .80f)); fleet.front = Pane("GlassFront", new Color(.2f, .21f, .21f, .14f)); fleet.red = Pane("GlassRed", new Color(.63f, .05f, .06f, .52f));
        var info = JsonUtility.FromJson<ShibuyaFleet.Info>(File.ReadAllText(Garage + "/traffic.json")); Mesh Shape(string n) => AssetDatabase.LoadAssetAtPath<Mesh>($"{Garage}/{n}.smesh") ?? throw new Exception("car missing: " + n);
        foreach (var m in info.cars) { m.body = Enumerable.Range(0, 3).Select(l => Shape(m.name + l)).ToArray(); m.wheel = Enumerable.Range(0, 3).Select(l => Shape(m.name + "_w" + l)).ToArray(); for (int l = 0; l < 3; l++) if (m.body[l].subMeshCount != m.slots[l].Split('|').Length) throw new Exception($"car {m.name}: {m.body[l].subMeshCount} parts, {m.slots[l]}"); }
        fleet.models = info.cars; fleet.routes = info.routes; EditorUtility.SetDirty(fleet); AssetDatabase.SaveAssets(); Log($"{fleet.models.Length} cars, {fleet.routes.Length} routes");
    }
}
