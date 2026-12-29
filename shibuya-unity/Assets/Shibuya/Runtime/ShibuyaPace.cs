using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.Experimental.Rendering;
using UnityEngine.Rendering;

/// <summary>Works by itself in the finished game. Prepares everything the graphics card has needed before, so that nothing has to be compiled while walking, and lets DLSS start from a slightly smaller picture when 60 pictures per second are in danger.</summary>
public class ShibuyaPace : MonoBehaviour
{
    /// <summary>size of the picture DLSS starts from, in percent of the screen</summary>
    public static float percent = 67, start = 67; public static bool hold; public const float Most = 67, Least = 52, Aim = 16;
    static GraphicsStateCollection known, seen; static string file; readonly List<double> last = new List<double>(); readonly FrameTiming[] frame = new FrameTiming[1]; float next;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Begin()
    {
        if (Application.isEditor) return; DynamicResolutionHandler.SetDynamicResScaler(() => percent, DynamicResScalePolicyType.ReturnsPercentage); var g = new GameObject("Pace"); DontDestroyOnLoad(g); g.AddComponent<ShibuyaPace>();
        file = Path.Combine(Path.GetDirectoryName(Application.dataPath) ?? ".", "Shibuya.graphicsstate"); var watch = System.Diagnostics.Stopwatch.StartNew();
        try
        {
            if (File.Exists(file)) { known = new GraphicsStateCollection(); if (known.LoadFromFile(file)) { known.WarmUp().Complete(); Debug.Log($"prepared {known.totalGraphicsStateCount} states of {known.variantCount} shaders in {watch.ElapsedMilliseconds} ms"); } else { Debug.Log("the stored states do not fit"); known = null; } }
            seen = new GraphicsStateCollection(); if (!seen.BeginTrace()) { Debug.Log("states cannot be recorded"); seen = null; } else Application.quitting += Keep;
        }
        catch (Exception e) { Debug.Log("nothing prepared: " + e.Message); known = seen = null; }
    }
    static void Keep()
    {
        if (seen == null) return; seen.EndTrace(); int fresh = seen.totalGraphicsStateCount; if (known != null) seen.Append(known);
        try { if (fresh > 0 && (known == null || seen.totalGraphicsStateCount > known.totalGraphicsStateCount)) { bool ok = seen.SaveToFile(file); Debug.Log($"{(ok ? "kept" : "could not keep")} {seen.totalGraphicsStateCount} states"); } else Debug.Log("no new states"); } catch (Exception e) { Debug.Log("states not kept: " + e.Message); } seen = null;
    }
    void Update()
    {
        FrameTimingManager.CaptureFrameTimings(); if (hold) { percent = start; return; } if (FrameTimingManager.GetLatestTimings(1, frame) > 0 && frame[0].gpuFrameTime > 0) last.Add(frame[0].gpuFrameTime); if (Time.unscaledTime < next || last.Count < 8) return;
        last.Sort(); double now = last[last.Count * 2 / 3]; last.Clear(); next = Time.unscaledTime + .2f; percent = Mathf.Clamp(percent + (now > Aim + 3 ? -3 : now > Aim ? -1.5f : now < Aim - 2.2f ? 1 : 0), Least, Most);
    }
}
