using System;
using System.IO;
using UnityEditor;
using UnityEngine;

/// <summary>Orders from outside while the editor is open: write a line such as "time night; pictures gate" to ShibuyaWork/do.txt and wait for ShibuyaWork/done.txt. Only the steps listed in Shibuya.Help can be run.</summary>
[InitializeOnLoad]
static class ShibuyaRemote
{
    static double next;
    static ShibuyaRemote() { if (!Application.isBatchMode) EditorApplication.update += Look; }
    static void Look()
    {
        if (EditorApplication.timeSinceStartup < next) return; next = EditorApplication.timeSinceStartup + 1;
        string ask = Shibuya.Work + "/do.txt", answer = Shibuya.Work + "/done.txt"; if (!File.Exists(ask) || Shibuya.Busy || EditorApplication.isCompiling || EditorApplication.isUpdating || EditorApplication.isPlayingOrWillChangePlaymode) return;
        string line; try { line = File.ReadAllText(ask).Trim(); File.Delete(ask); File.Delete(answer); } catch (IOException) { return; }
        Shibuya.Start(line, ok => File.WriteAllText(answer, $"{(ok ? "ok" : "failed")}: {line}\n{DateTime.Now:s}\n"));
    }
}
