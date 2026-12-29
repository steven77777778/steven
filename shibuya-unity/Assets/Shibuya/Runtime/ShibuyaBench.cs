using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

/// <summary>Measures the speed on this computer: Shibuya.exe -bench result.txt walks along the streets by day and by night, writes the times and closes.</summary>
public class ShibuyaBench : MonoBehaviour
{
    public ShibuyaCity city; public ShibuyaWalker walker;
    IEnumerator Start()
    {
        var a = Environment.GetCommandLineArgs(); int each = Array.IndexOf(a, "-each"); if (each >= 0 && each + 1 < a.Length) { yield return Each(a[each + 1]); yield break; } int k = Array.IndexOf(a, "-bench"); if (k < 0 || k + 1 >= a.Length || city.path.Length < 2) yield break;
        walker.enabled = false; walker.GetComponent<CharacterController>().enabled = false; QualitySettings.vSyncCount = 0; Application.targetFrameRate = -1; var text = $"{SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}, {SystemInfo.graphicsDeviceType}\n"; var cam = walker.eyes.transform; cam.localPosition = new Vector3(0, 1.62f, 0); cam.localRotation = Quaternion.identity;
        foreach (bool night in new[] { false, true })
        {
            city.Set(night, false); Put(0, 1); yield return new WaitForSeconds(6); var ms = new List<float>(); var gpu = new List<double>(); var ft = new FrameTiming[1];
            for (float t = 0; t < 45; t += Time.unscaledDeltaTime) { Put(t * 3.6f, 1); yield return null; ms.Add(Time.unscaledDeltaTime * 1000); FrameTimingManager.CaptureFrameTimings(); if (FrameTimingManager.GetLatestTimings(1, ft) > 0 && ft[0].gpuFrameTime > 0) gpu.Add(ft[0].gpuFrameTime); }
            ms.Sort(); gpu.Sort(); text += $"{(night ? "night" : "day")}: average {1000 / ms.Average():0} fps, slowest 1%: {1000 / ms[(int)(ms.Count * .99f)]:0} fps, half of the pictures below {ms[ms.Count / 2]:0.0} ms" + (gpu.Count > 0 ? $", graphics card {gpu[gpu.Count / 2]:0.0} ms" : "") + $", graphics memory {UnityEngine.Profiling.Profiler.GetAllocatedMemoryForGraphicsDriver() / 1048576} MB, memory {UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong() / 1048576} MB\n";
        }
        File.WriteAllText(a[k + 1], text); Application.Quit();
    }
    /// <summary>Shibuya.exe -each result.txt: the same view with one effect less each time; tells what costs how much</summary>
    IEnumerator Each(string file)
    {
        walker.enabled = false; walker.GetComponent<CharacterController>().enabled = false; QualitySettings.vSyncCount = 0; var cam = walker.eyes.transform; cam.localPosition = new Vector3(0, 1.62f, 0); cam.localRotation = Quaternion.identity; var text = $"{SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}\n"; var p = ScriptableObject.CreateInstance<VolumeProfile>(); var v = new GameObject("Less").AddComponent<Volume>(); v.isGlobal = true; v.priority = 200; v.sharedProfile = p;
        T Part<T>() where T : VolumeComponent { if (!p.TryGet<T>(out var c)) c = p.Add<T>(); return c; } void Is<T>(VolumeParameter<T> q, T value) { q.overrideState = true; q.value = value; } var ms = new List<double>(); var ft = new FrameTiming[1]; double cpu = 0;
        IEnumerator Time_(float wait, float take) { yield return new WaitForSecondsRealtime(wait); ms.Clear(); var c = new List<double>(); for (float t = 0; t < take; t += Time.unscaledDeltaTime) { yield return null; FrameTimingManager.CaptureFrameTimings(); if (FrameTimingManager.GetLatestTimings(1, ft) > 0 && ft[0].gpuFrameTime > 0) { ms.Add(ft[0].gpuFrameTime); c.Add(ft[0].cpuMainThreadFrameTime); } } ms.Sort(); c.Sort(); cpu = c.Count > 0 ? c[c.Count / 2] : 0; if (ms.Count == 0) ms.Add(0); }
        var hd = walker.eyes.GetComponent<HDAdditionalCameraData>(); var less = new (string name, Action on, Action off)[]
        {
            ("light between surfaces (SSGI)", () => Is(Part<GlobalIllumination>().enable, false), null), ("reflections (SSR)", () => Is(Part<ScreenSpaceReflection>().enabled, false), null), ("contact darkening (AO)", () => Is(Part<ScreenSpaceAmbientOcclusion>().intensity, 0), null), ("fog", () => Is(Part<Fog>().enabled, false), null), ("contact shadows", () => Is(Part<ContactShadows>().enable, false), null), ("bloom, grain", () => { Is(Part<Bloom>().intensity, 0); Is(Part<FilmGrain>().intensity, 0); }, null),
            ("sun or moon shadow", () => city.sun.shadows = LightShadows.None, () => city.sun.shadows = LightShadows.Soft), ("street lamps", () => { foreach (var l in city.lamps) l.enabled = false; }, () => { foreach (var l in city.lamps) l.enabled = true; }), ("ceiling lights", () => { foreach (var s in city.shops) foreach (var l in s.lights) l.enabled = false; }, () => { foreach (var s in city.shops) foreach (var l in s.lights) l.enabled = true; }), ("goods in shops", () => { foreach (var s in city.shops) s.stock.gameObject.SetActive(false); }, () => { foreach (var s in city.shops) s.stock.gameObject.SetActive(true); }), ("people", () => { if (city.crowd) { city.crowd.enabled = false; city.crowd.people.enabled = false; } }, () => { if (city.crowd) { city.crowd.people.enabled = true; city.crowd.enabled = true; city.crowd.Fill(cam.position, cam.forward); } }), ("cars", () => { if (city.traffic) city.traffic.enabled = false; }, () => { if (city.traffic) { city.traffic.enabled = true; city.traffic.Fill(cam.position); } }), ("DLSS off", () => hd.allowDynamicResolution = false, () => hd.allowDynamicResolution = true)
        };
        foreach (bool night in new[] { false, true })
        {
            city.Set(night, false); for (int i = 0; i < 200; i++) Put(30, 1); yield return Time_(5, 2); double all = ms[ms.Count / 2]; text += $"{(night ? "night" : "day")}: everything {all:0.0} ms on the graphics card, {cpu:0.0} ms on the processor\n";
            foreach (var (name, on, off) in less) { on(); yield return Time_(.7f, 1); text += $"   without {name}: {ms[ms.Count / 2] - all:+0.0;-0.0} ms\n"; off?.Invoke(); foreach (var c in p.components) c.SetAllOverridesTo(false); yield return null; }
        }
        File.WriteAllText(file, text); Application.Quit();
    }
    void Put(float metres, float ahead)
    {
        for (int i = 1; i < city.path.Length; i++) { var d = city.path[i] - city.path[i - 1]; if (metres > d.magnitude && i < city.path.Length - 1) { metres -= d.magnitude; continue; } walker.transform.SetPositionAndRotation(city.path[i - 1] + d.normalized * Mathf.Min(metres, d.magnitude) + Vector3.up * .15f, Quaternion.Slerp(walker.transform.rotation, Quaternion.LookRotation(new Vector3(d.x, 0, d.z)), ahead * .05f)); return; }
    }
}
