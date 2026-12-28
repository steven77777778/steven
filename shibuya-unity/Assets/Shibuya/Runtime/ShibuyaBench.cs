using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Measures the speed on this computer: Shibuya.exe -bench result.txt walks along the streets by day and by night, writes the times and closes.</summary>
public class ShibuyaBench : MonoBehaviour
{
    public ShibuyaCity city; public ShibuyaWalker walker;
    IEnumerator Start()
    {
        var a = Environment.GetCommandLineArgs(); int k = Array.IndexOf(a, "-bench"); if (k < 0 || k + 1 >= a.Length || city.path.Length < 2) yield break;
        walker.enabled = false; walker.GetComponent<CharacterController>().enabled = false; QualitySettings.vSyncCount = 0; Application.targetFrameRate = -1; var text = $"{SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}, {SystemInfo.graphicsDeviceType}\n"; var cam = walker.eyes.transform; cam.localPosition = new Vector3(0, 1.62f, 0); cam.localRotation = Quaternion.identity;
        foreach (bool night in new[] { false, true })
        {
            city.Set(night, false); Put(0, 1); yield return new WaitForSeconds(6); var ms = new List<float>(); var gpu = new List<double>(); var ft = new FrameTiming[1];
            for (float t = 0; t < 40; t += Time.unscaledDeltaTime) { Put(t * 4, 1); yield return null; ms.Add(Time.unscaledDeltaTime * 1000); FrameTimingManager.CaptureFrameTimings(); if (FrameTimingManager.GetLatestTimings(1, ft) > 0 && ft[0].gpuFrameTime > 0) gpu.Add(ft[0].gpuFrameTime); }
            ms.Sort(); gpu.Sort(); text += $"{(night ? "night" : "day")}: average {1000 / ms.Average():0} fps, slowest 1%: {1000 / ms[(int)(ms.Count * .99f)]:0} fps, half of the pictures below {ms[ms.Count / 2]:0.0} ms" + (gpu.Count > 0 ? $", graphics card {gpu[gpu.Count / 2]:0.0} ms" : "") + $", graphics memory {UnityEngine.Profiling.Profiler.GetAllocatedMemoryForGraphicsDriver() / 1048576} MB, memory {UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong() / 1048576} MB\n";
        }
        File.WriteAllText(a[k + 1], text); Application.Quit();
    }
    void Put(float metres, float ahead)
    {
        for (int i = 1; i < city.path.Length; i++) { var d = city.path[i] - city.path[i - 1]; if (metres > d.magnitude && i < city.path.Length - 1) { metres -= d.magnitude; continue; } walker.transform.SetPositionAndRotation(city.path[i - 1] + d.normalized * Mathf.Min(metres, d.magnitude) + Vector3.up * .15f, Quaternion.Slerp(walker.transform.rotation, Quaternion.LookRotation(new Vector3(d.x, 0, d.z)), ahead * .05f)); return; }
    }
}
