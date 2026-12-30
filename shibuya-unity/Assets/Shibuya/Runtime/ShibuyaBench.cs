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
        var a = Environment.GetCommandLineArgs(); int each = Array.IndexOf(a, "-each"); if (each >= 0 && each + 1 < a.Length) { yield return Each(a[each + 1]); yield break; } int hear = Array.IndexOf(a, "-listen"); if (hear >= 0 && hear + 1 < a.Length) { yield return Listen(a[hear + 1]); yield break; } int k = Array.IndexOf(a, "-bench"); if (k < 0 || k + 1 >= a.Length || city.path.Length < 2) yield break;
        walker.enabled = false; walker.GetComponent<CharacterController>().enabled = false; QualitySettings.vSyncCount = 0; Application.targetFrameRate = -1; int brief = Array.IndexOf(a, "-seconds"); float take = brief > 0 ? float.Parse(a[brief + 1]) : 45; int weathers = Array.IndexOf(a, "-day") > 0 ? 1 : 4; var text = $"{SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}, {SystemInfo.graphicsDeviceType}\n"; var cam = walker.eyes.transform; cam.localPosition = new Vector3(0, 1.62f, 0); cam.localRotation = Quaternion.identity;
        foreach (var (night, rain) in new[] { (false, false), (true, false), (false, true), (true, true) }.Take(weathers))
        {
            city.Set(night, rain); Put(0, 1); yield return new WaitForSeconds(6); var ms = new List<float>(); var slow = new List<(float t, float ms, double cpu, double gpu, string why)>(); var gpu = new List<double>(); double size = 0; var ft = new FrameTiming[1];
            for (float t = 0; t < take; t += Time.unscaledDeltaTime) { Put(t * 3.6f, 1); yield return null; size += ShibuyaPace.percent; ms.Add(Time.unscaledDeltaTime * 1000); FrameTimingManager.CaptureFrameTimings(); if (FrameTimingManager.GetLatestTimings(1, ft) > 0 && ft[0].gpuFrameTime > 0) gpu.Add(ft[0].gpuFrameTime); if (Time.unscaledDeltaTime > .045f) { float now = Time.realtimeSinceStartup; slow.Add((t, Time.unscaledDeltaTime * 1000, ft[0].cpuMainThreadFrameTime, ft[0].gpuFrameTime, string.Join(", ", ShibuyaCity.News.Where(n => n.time > now - .35f).Select(n => n.what).Distinct().Take(6)))); } }
            ms.Sort(); gpu.Sort(); text += $"{(night ? "night" : "day")}{(rain ? ", rain" : "")}: average {1000 / ms.Average():0} fps, slowest 1%: {1000 / ms[(int)(ms.Count * .99f)]:0} fps, half of the pictures below {ms[ms.Count / 2]:0.0} ms" + (gpu.Count > 0 ? $", graphics card {gpu[gpu.Count / 2]:0.0} ms" : "") + $", DLSS from {size / ms.Count:0} %" + $", graphics memory {UnityEngine.Profiling.Profiler.GetAllocatedMemoryForGraphicsDriver() / 1048576} MB, memory {UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong() / 1048576} MB\n"; foreach (var s in slow.OrderByDescending(s => s.ms).Take(14).OrderBy(s => s.t)) text += $"   {s.t:0.0} s: {s.ms:0} ms (processor {s.cpu:0}, graphics {s.gpu:0}) {s.why}\n";
        }
        File.WriteAllText(a[k + 1], text); Application.Quit();
    }
    /// <summary>Shibuya.exe -listen sound.wav: the crossing when people walk, the street with steps, a train on the bridge, rain, the inside of a shop</summary>
    IEnumerator Listen(string file)
    {
        walker.enabled = false; walker.GetComponent<CharacterController>().enabled = false; var cam = walker.eyes.transform; cam.localPosition = new Vector3(0, 1.62f, 0); cam.localRotation = Quaternion.identity; var ear = UnityEngine.Object.FindAnyObjectByType<AudioListener>().gameObject.AddComponent<ShibuyaEar>(); var sound = UnityEngine.Object.FindAnyObjectByType<ShibuyaSound>(); sound.volume = .25f; yield return new WaitForSeconds(4); ear.Begin(); var text = $"listener volume {AudioListener.volume}, {AudioSettings.outputSampleRate} Hz, {AudioSettings.speakerMode}\n"; string Loud() => string.Join(", ", sound.GetComponentsInChildren<AudioSource>().Where(s => s.isPlaying && s.volume > .005f).Select(s => $"{s.name} {s.volume:0.00}"));
        var shop = city.shops.OrderBy(s => s.name.Contains("konbini") ? 0 : 1).First(s => s.probe); var room = shop.probe.transform.position; room.y = .15f; var street = city.path[city.path.Length / 2]; foreach (var (name, at, to, rain, take) in new[] { ("crossing, people walk", new Vector3(-9, .15f, 5), new Vector3(2, 0, -2), false, 16f), ("street with steps", street + Vector3.up * .15f, street + Vector3.forward, false, 10f), ("train on the bridge", new Vector3(44, .15f, -6), new Vector3(58, 0, 4), false, 26f), ("rain on the crossing", new Vector3(-9, .15f, 5), new Vector3(2, 0, -2), true, 12f), ("inside of a shop", room, room + Vector3.forward, false, 10f) })
        {
            city.Set(false, rain); walker.transform.SetPositionAndRotation(at, Quaternion.LookRotation(new Vector3(to.x - at.x, 0, to.z - at.z))); if (name.StartsWith("crossing")) ShibuyaSignals.time = 49; if (name.StartsWith("train")) city.train.Come(); float begin = ear.Seconds; for (float t = 0, step = 0; t < take; t += Time.deltaTime) { yield return null; if (!name.StartsWith("train") && !name.StartsWith("crossing") && (step += Time.deltaTime) > .52f) { step = 0; ShibuyaSound.Step(1); } if (t < take / 2 && t + Time.deltaTime >= take / 2) text += $"{begin:0.0} s {name}: {Loud()}\n"; }
        }
        ear.Save(file); File.WriteAllText(Path.ChangeExtension(file, "txt"), text); Application.Quit();
    }
    /// <summary>Shibuya.exe -each result.txt: the same view with one effect less each time; tells what costs how much</summary>
    IEnumerator Each(string file)
    {
        walker.enabled = false; walker.GetComponent<CharacterController>().enabled = false; QualitySettings.vSyncCount = 0; var cam = walker.eyes.transform; cam.localPosition = new Vector3(0, 1.62f, 0); cam.localRotation = Quaternion.identity; var text = $"{SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}\n"; var p = ScriptableObject.CreateInstance<VolumeProfile>(); var v = new GameObject("Less").AddComponent<Volume>(); v.isGlobal = true; v.priority = 200; v.sharedProfile = p;
        var hd = walker.eyes.GetComponent<HDAdditionalCameraData>(); T Part<T>() where T : VolumeComponent { if (!p.TryGet<T>(out var c)) c = p.Add<T>(); return c; } void Is<T>(VolumeParameter<T> q, T value) { q.overrideState = true; q.value = value; } var ms = new List<double>(); var ft = new FrameTiming[1]; double cpu = 0;
        IEnumerator Time_(float wait, float take) { yield return new WaitForSecondsRealtime(wait); ms.Clear(); var c = new List<double>(); for (float t = 0; t < take; t += Time.unscaledDeltaTime) { yield return null; FrameTimingManager.CaptureFrameTimings(); if (FrameTimingManager.GetLatestTimings(1, ft) > 0 && ft[0].gpuFrameTime > 0) { ms.Add(ft[0].gpuFrameTime); c.Add(ft[0].cpuMainThreadFrameTime); } } ms.Sort(); c.Sort(); cpu = c.Count > 0 ? c[c.Count / 2] : 0; if (ms.Count == 0) ms.Add(0); }
        ShibuyaPace.hold = true; var dark = new List<Renderer>(); void Skin(bool on) { hd.customRenderingSettings = !on; hd.renderingPathCustomFrameSettingsOverrideMask.mask[(uint)FrameSettingsField.SubsurfaceScattering] = !on; hd.renderingPathCustomFrameSettings.SetEnabled(FrameSettingsField.SubsurfaceScattering, on); }
        var less = new (string name, Action on, Action off)[]
        {
            ("light between surfaces (SSGI)", () => Is(Part<GlobalIllumination>().enable, false), null), ("reflections (SSR)", () => Is(Part<ScreenSpaceReflection>().enabled, false), null), ("contact darkening (AO)", () => Is(Part<ScreenSpaceAmbientOcclusion>().intensity, 0), null), ("fog", () => Is(Part<Fog>().enabled, false), null), ("contact shadows", () => Is(Part<ContactShadows>().enable, false), null), ("bloom, grain", () => { Is(Part<Bloom>().intensity, 0); Is(Part<FilmGrain>().intensity, 0); }, null),
            ("sun or moon shadow", () => city.sun.shadows = LightShadows.None, () => city.sun.shadows = LightShadows.Soft), ("street lamps", () => { foreach (var l in city.lamps) l.enabled = false; }, () => { foreach (var l in city.lamps) l.enabled = true; }), ("ceiling lights", () => { foreach (var s in city.shops) foreach (var l in s.lights) l.enabled = false; }, () => { foreach (var s in city.shops) foreach (var l in s.lights) l.enabled = true; }), ("goods in shops", () => { foreach (var s in city.shops) s.stock.gameObject.SetActive(false); }, () => { foreach (var s in city.shops) s.stock.gameObject.SetActive(true); }), ("people", () => { foreach (Transform b in city.crowd.people.transform) b.gameObject.layer = 31; walker.eyes.cullingMask = ~(1 << 31); foreach (var r in city.crowd.people.GetComponentsInChildren<Renderer>()) r.enabled = false; }, () => { foreach (var r in city.crowd.people.GetComponentsInChildren<Renderer>()) r.enabled = true; walker.eyes.cullingMask = ~0; foreach (Transform b in city.crowd.people.transform) b.gameObject.layer = ShibuyaPeople.Moving; }), ("cars", () => { foreach (var r in city.traffic.GetComponentsInChildren<Renderer>()) r.enabled = false; }, () => { foreach (var r in city.traffic.GetComponentsInChildren<Renderer>(true)) r.enabled = true; }), ("headlamps", () => { foreach (var l in city.traffic.GetComponentsInChildren<Light>()) l.enabled = false; }, () => { foreach (var l in city.traffic.GetComponentsInChildren<Light>(true)) l.enabled = true; }), ("shadows of people", () => { foreach (var r in city.crowd.people.GetComponentsInChildren<Renderer>()) if (r.shadowCastingMode == ShadowCastingMode.On) { r.shadowCastingMode = ShadowCastingMode.Off; dark.Add(r); } }, () => { foreach (var r in dark) r.shadowCastingMode = ShadowCastingMode.On; dark.Clear(); }), ("light in the skin", () => Skin(false), () => Skin(true)), ("a third of the points: DLSS from 58 %", () => ShibuyaPace.start = 58, () => ShibuyaPace.start = ShibuyaPace.Most), ("half of the points: DLSS from 50 %", () => ShibuyaPace.start = 50, () => ShibuyaPace.start = ShibuyaPace.Most), ("DLSS", () => hd.allowDynamicResolution = false, () => hd.allowDynamicResolution = true)
        };
        foreach (bool night in new[] { false, true })
        {
            city.Set(night, false); for (int i = 0; i < 200; i++) Put(30, 1); yield return Time_(5, 2); ScreenCapture.CaptureScreenshot(Path.ChangeExtension(file, night ? "night.png" : "day.png")); yield return null; yield return null; Time.timeScale = 0; /* everybody stands still, so that the numbers can be compared */ yield return Time_(1, 2); double all = ms[ms.Count / 2]; text += $"{(night ? "night" : "day")}: everything {all:0.0} ms on the graphics card, {cpu:0.0} ms on the processor\n";
            foreach (var (name, on, off) in less) { yield return Time_(.4f, .6f); all = ms[ms.Count / 2]; on(); yield return Time_(.5f, 1.3f); text += $"   without {name}: {ms[ms.Count / 2] - all:+0.0;-0.0} ms\n"; off?.Invoke(); foreach (var c in p.components) c.SetAllOverridesTo(false); yield return null; } Time.timeScale = 1;
        }
        File.WriteAllText(file, text); Application.Quit();
    }
    void Put(float metres, float ahead)
    {
        for (int i = 1; i < city.path.Length; i++) { var d = city.path[i] - city.path[i - 1]; if (metres > d.magnitude && i < city.path.Length - 1) { metres -= d.magnitude; continue; } walker.transform.SetPositionAndRotation(city.path[i - 1] + d.normalized * Mathf.Min(metres, d.magnitude) + Vector3.up * .15f, Quaternion.Slerp(walker.transform.rotation, Quaternion.LookRotation(new Vector3(d.x, 0, d.z)), ahead * .05f)); return; }
    }
}
