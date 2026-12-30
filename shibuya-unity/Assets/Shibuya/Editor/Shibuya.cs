using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

/// <summary>
/// Every step of the project as one line of text. Three ways to run a step, all with the same words:
///   menu Shibuya;   ShibuyaWork/do.txt while the editor is open;   Unity.exe -batchmode -projectPath . -executeMethod Shibuya.Batch -do "setup; build center" -logFile ShibuyaWork/unity.log
/// Results: ShibuyaWork/log.txt, pictures in ShibuyaWork/*.png.
/// </summary>
[InitializeOnLoad]
public static partial class Shibuya
{
    public const string Root = "Assets/Shibuya", Made = Root + "/Generated", Work = "ShibuyaWork", Help = "setup | materials | people | cars | build heart|center|all | light | reflections | look | time day|night [rain] | quality play|photo | pictures [gate street plaza crossing road above shop:<name> ...] | check | memory | without [probes gi ssr spec ao fog clouds bounce lamps] | try [name Component.field=value ...] | player [dev] | slow <file.raw> | wait <seconds>";
    static readonly Stack<IEnumerator> stack = new Stack<IEnumerator>(); static string running = ""; static Action<bool> finished; static double began;
    static string DoingFile => Work + "/doing.txt";

    static Shibuya()
    {
        Directory.CreateDirectory(Work); if (!File.Exists(DoingFile)) return; // the scripts were loaded again in the middle of a step
        string line = File.ReadAllText(DoingFile); File.Delete(DoingFile); if (!Application.isBatchMode) { Log($"interrupted because Unity loaded the scripts again: {line}"); File.WriteAllText(Work + "/done.txt", $"failed: {line} (interrupted, order it again)\n"); }
    }
    public static bool Busy => stack.Count > 0;
    public static void Log(string text) { Debug.Log("[Shibuya] " + text); try { File.AppendAllText(Work + "/log.txt", $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {text}\n"); } catch (IOException) { } }

    /// <summary>starts "step; step; ..." and calls back when all are done or one failed</summary>
    public static bool Start(string line, Action<bool> then = null)
    {
        if (Busy) { Log($"still busy with: {running}"); return false; }
        running = line; finished = then; began = EditorApplication.timeSinceStartup; File.WriteAllText(DoingFile, line); Log("start: " + line); stack.Push(All(line)); EditorApplication.update += Tick; return true;
    }
    static void Tick()
    {
        bool ok = true;
        try
        {
            if (EditorApplication.isCompiling || EditorApplication.isUpdating) return;
            var top = stack.Peek(); if (top.MoveNext()) { if (top.Current is IEnumerator inner) stack.Push(inner); return; }
            stack.Pop(); if (stack.Count > 0) return;
        }
        catch (Exception e) { ok = false; stack.Clear(); Debug.LogException(e); Log("FAILED: " + e.GetBaseException().Message + "\n" + e.StackTrace); }
        EditorApplication.update -= Tick; EditorUtility.ClearProgressBar(); File.Delete(DoingFile); Log($"{(ok ? "done" : "stopped")}: {running} ({EditorApplication.timeSinceStartup - began:0} s)"); var f = finished; finished = null; f?.Invoke(ok);
    }
    static IEnumerator All(string line) { foreach (var s in line.Split(';').Select(s => s.Trim()).Where(s => s.Length > 0)) { double t = EditorApplication.timeSinceStartup; yield return Step(s.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)); Log($"  {s}: {EditorApplication.timeSinceStartup - t:0.0} s"); } }
    static IEnumerator Step(string[] w)
    {
        string a = w.Length > 1 ? w[1] : "";
        switch (w[0])
        {
            case "setup": return Setup(); case "materials": return Materials(); case "people": return People(); case "cars": return Cars(); case "build": return Build(a == "" ? "heart" : a); case "light": return Light(w.Contains("quick"), w.Contains("day") ? new[] { false } : w.Contains("night") ? new[] { true } : new[] { false, true });
            case "time": return Now(() => Time(a, w.Contains("rain"))); case "quality": return Now(() => Quality(a)); case "pictures": return Pictures(w.Skip(1).ToArray()); case "check": return Now(Check); case "baker": return Now(Baker); case "reflections": return Reflections(a == "" ? 9999 : int.Parse(a)); case "memory": return Now(Memory); case "probes": return Probes(a); case "look": return Now(Look); case "deform": return Now(() => { PlayerSettings.meshDeformation = Enum.Parse<MeshDeformation>(a, true); Log("bodies are bent by: " + PlayerSettings.meshDeformation); }); case "try": return Now(() => { tries = w.Skip(1).ToArray(); }); case "without": return Now(() => { without = w.Skip(1).ToArray(); }); case "player": return Now(() => Player(a == "dev")); case "slow": return Now(() => Slow(a)); case "wait": return Wait(double.Parse(a, System.Globalization.CultureInfo.InvariantCulture));
            default: throw new Exception($"no such step: {w[0]}. Steps: {Help}");
        }
    }
    static IEnumerator Now(Action a) { a(); yield break; }
    static IEnumerator Wait(double s) { double t = EditorApplication.timeSinceStartup + s; while (EditorApplication.timeSinceStartup < t) yield return null; }

    /// <summary>for -executeMethod: runs the text after -do, then closes Unity. Do not pass -quit.</summary>
    public static void Batch()
    {
        var a = Environment.GetCommandLineArgs(); int i = Array.IndexOf(a, "-do"); if (i < 0 || i + 1 >= a.Length) { Log("nothing to do, use -do \"...\": " + Help); EditorApplication.Exit(2); return; }
        if (!Start(a[i + 1], ok => EditorApplication.Exit(ok ? 0 : 1))) EditorApplication.Exit(3);
    }

    const string M = "Shibuya/";
    [MenuItem(M + "1 Set up project", priority = 1)] static void M1() => Start("setup");
    [MenuItem(M + "2 Build city centre", priority = 2)] static void M2() => Start("build heart; light; reflections; look; time day; check");
    [MenuItem(M + "2 Build whole city", priority = 3)] static void M3() => Start("build all; light; reflections; look; time day; check");
    [MenuItem(M + "3 Bake light", priority = 4)] static void M4() => Start("light");
    [MenuItem(M + "Day", priority = 20)] static void M5() => Start("time day");
    [MenuItem(M + "Night", priority = 21)] static void M6() => Start("time night");
    [MenuItem(M + "Night with rain", priority = 22)] static void M7() => Start("time night rain");
    [MenuItem(M + "Quality for playing", priority = 40)] static void M8() => Start("quality play");
    [MenuItem(M + "Quality for pictures", priority = 41)] static void M9() => Start("quality photo");
    [MenuItem(M + "Take pictures", priority = 42)] static void M10() => Start("pictures");
    [MenuItem(M + "Check", priority = 43)] static void M11() => Start("check");
    [MenuItem(M + "Make game (.exe)", priority = 60)] static void M12() => Start("player");
    [MenuItem(M + "1 Set up project", true), MenuItem(M + "2 Build city centre", true), MenuItem(M + "2 Build whole city", true)] static bool Free() => !Busy && !EditorApplication.isPlaying;
}
