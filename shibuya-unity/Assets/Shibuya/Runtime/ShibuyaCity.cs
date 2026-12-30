using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

/// <summary>Day and night, rain, and what is switched on around the visitor.</summary>
[ExecuteAlways]
public class ShibuyaCity : MonoBehaviour
{
    [Serializable] public class Shop { public string name; public Vector3 at; public ShibuyaStock stock; public Light[] lights = new Light[0]; public HDAdditionalReflectionData probe; public Cubemap byDay, byNight; [NonSerialized] public bool seen, drawn, near; }
    public Shop[] shops = new Shop[0]; public Light sun; public Light[] lamps = new Light[0]; public HDAdditionalReflectionData[] probes = new HDAdditionalReflectionData[0]; public Cubemap[] byDay = new Cubemap[0], byNight = new Cubemap[0], byRain = new Cubemap[0]; public Volume day, dark, indoors, wet; public Material drop; ParticleSystem drops; public ShibuyaCrowd crowd; public ShibuyaTraffic traffic; public ShibuyaTrain train; [HideInInspector] public Vector3[] path = new Vector3[0]; public Vector3 sunlight = new Vector3(-.353f, -.788f, .504f);
    public bool night, rain; [Tooltip("light was baked for day and night")] public bool baked; [Tooltip("metres")] public float goods = 42, lit = 45, moving = 16;
    static readonly int Night = Shader.PropertyToID("_ShibuyaNight"), Wet = Shader.PropertyToID("_ShibuyaWet"); int turn, waiting;

    void OnEnable() => Apply();
    void OnDisable() { if (drops) { if (Application.isPlaying) Destroy(drops.gameObject); else DestroyImmediate(drops.gameObject); } }
    void OnValidate() { if (isActiveAndEnabled) Apply(); }
    public void Set(bool atNight, bool inRain) { night = atNight; rain = inRain; Apply(); }
    public void Apply()
    {
        Shader.SetGlobalFloat(Night, night ? 1 : 0); Shader.SetGlobalFloat(Wet, rain ? 1 : 0); ShibuyaPeople.raining = rain;
        if (day) day.weight = night ? 0 : 1; if (dark) dark.weight = night ? 1 : 0; if (wet) wet.weight = rain && !night ? 1 : 0;
        if (sun) { sun.transform.rotation = Quaternion.LookRotation(night ? new Vector3(-.35f, -.75f, -.55f) : sunlight); sun.lightUnit = LightUnit.Lux; sun.intensity = night ? .3f : rain ? 9000 : 95000; sun.useColorTemperature = true; sun.colorTemperature = night ? 8000 : 5700; sun.enabled = !night && !(rain && wet); /* the moon cannot be seen between these lights, but its shadows cost 4 ms */ }
        foreach (var l in lamps) if (l && l.gameObject.activeSelf != night) l.gameObject.SetActive(night); // drawn once when it is switched on
        Bounce(); foreach (var s in shops) { s.seen = false; if (s.probe) Stored(s.probe, s.byDay, s.byNight); }
        waiting = 0; bool grey = rain && wet && !night && byRain.Length == probes.Length && probes.Length > 0 && byRain[0]; float dim = rain && wet && !night && !grey ? .4f : 1; foreach (var p in probes) if (p && p.settingsRaw.lighting.multiplier != dim) p.settingsRaw.lighting.multiplier = dim; for (int i = 0; i < probes.Length; i++) if (probes[i] && !Stored(probes[i], grey ? byRain[i] : i < byDay.Length ? byDay[i] : null, i < byNight.Length ? byNight[i] : null)) waiting = probes.Length;
        if (Application.isPlaying) { var eye = Camera.main ? Camera.main.transform.position : Vector3.zero; ShibuyaStored.Prepare(probes.Concat(shops.Select(s => s.probe)).Where(p => p).OrderBy(p => (p.transform.position - eye).sqrMagnitude)); }
    }
    /// <summary>surroundings that were drawn beforehand, see "reflections" in the editor; otherwise they are drawn while walking</summary>
    bool Stored(HDAdditionalReflectionData p, Cubemap d, Cubemap n)
    {
        var t = night ? n : d; if (!t || live) { if (p.mode != ProbeSettings.Mode.Realtime) p.mode = ProbeSettings.Mode.Realtime; return false; }
        if (p.mode != ProbeSettings.Mode.Custom) p.mode = ProbeSettings.Mode.Custom; if (p.customTexture != t) p.customTexture = t; return true;
    }
    [NonSerialized] public bool live;
    /// <summary>stored reflections are drawn again one after the other: all at once would need too much graphics memory</summary>
    public void Refresh()
    {
        if (waiting > 0) { if (Application.isPlaying && sliced && Time.frameCount % 8 != 0) return; if (probes[--waiting] && probes[waiting].mode == ProbeSettings.Mode.Realtime) probes[waiting].RequestRenderNextUpdate(); return; }
        if (Application.isPlaying && !sliced) { sliced = true; foreach (var p in probes) if (p) p.settingsRaw.timeSlicing = true; foreach (var s in shops) if (s.probe) s.probe.settingsRaw.timeSlicing = true; } // from now on one side of the surroundings per frame
    }
    // what costs a noticeable moment is done one after the other: switching lights and drawing their shadows
    readonly Queue<(Light light, int what)> work = new Queue<(Light, int)>(); bool sliced;
    void Do((Light light, int what) w) { if (!w.light) return; if (w.what < 2) w.light.gameObject.SetActive(w.what == 1); else if (w.light.gameObject.activeSelf) w.light.GetComponent<HDAdditionalLightData>().RequestShadowMapRendering(); }
    void Later(Light l, int what, bool now) { if (now || !Application.isPlaying) Do((l, what)); else work.Enqueue((l, what)); }
    /// <summary>1 inside a shop: the eye gets used to the lower light</summary>
    float Inside(Vector3 eye)
    {
        foreach (var s in shops) { if (!s.probe || (s.at - eye).sqrMagnitude > 400) continue; var p = s.probe.transform.InverseTransformPoint(eye); var half = s.probe.influenceVolume.boxSize / 2; if (Mathf.Abs(p.x) < half.x && Mathf.Abs(p.y) < half.y && Mathf.Abs(p.z) < half.z) return 1; } return 0;
    }
    /// <summary>what happened lately, for measuring</summary>
    public static readonly List<(float time, string what)> News = new List<(float, string)>(); static void Tell(string s) { if (Application.isPlaying) { if (News.Count > 400) News.RemoveAt(0); News.Add((Time.realtimeSinceStartup, s)); } }
    // the baked light arrives a moment after the scene, so this is asked again and again
    void Bounce() { if (!baked) return; var v = ProbeReferenceVolume.instance; string want = night || rain && wet ? "Night" : "Day"; /* in the rain no sun bounces from the walls; the light of the clouds comes on top of what is stored */ if (v.lightingScenario != null && v.lightingScenario != want) v.lightingScenario = want; }
    /// <summary>switches everything for somebody standing at this place</summary>
    public void Around(Vector3 eye) { Bounce(); if (indoors) indoors.weight = Inside(eye); foreach (var s in shops) Near(s, eye, true); Pour(eye); if (drops && rain && !Application.isPlaying) { drops.Simulate(1.6f, true, true); drops.Pause(); } }
    /// <summary>streaks of rain around the visitor, none under the roof of a shop</summary>
    void Pour(Vector3 eye)
    {
        bool want = rain && drop && !(indoors && indoors.weight > .5f); if (!drops)
        {
            if (!want) return; var g = new GameObject("Rain") { hideFlags = HideFlags.DontSave, layer = ShibuyaPeople.Moving }; g.transform.SetParent(transform, false); drops = g.AddComponent<ParticleSystem>(); drops.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var m = drops.main; m.simulationSpace = ParticleSystemSimulationSpace.World; m.startSpeed = new ParticleSystem.MinMaxCurve(8, 9.5f); m.startLifetime = 1; m.startSize = new ParticleSystem.MinMaxCurve(.0022f, .0042f); m.maxParticles = 7000; m.playOnAwake = false; m.prewarm = false; var e = drops.emission; e.rateOverTime = 6000; var s = drops.shape; s.shapeType = ParticleSystemShapeType.Box; s.rotation = new Vector3(86, 0, 0); s.scale = new Vector3(17, 17, .1f);
            var r = g.GetComponent<ParticleSystemRenderer>(); r.renderMode = ParticleSystemRenderMode.Stretch; r.velocityScale = .034f; r.lengthScale = 1; r.sharedMaterial = drop; r.shadowCastingMode = ShadowCastingMode.Off; r.receiveShadows = false; r.motionVectorGenerationMode = MotionVectorGenerationMode.Camera;
        }
        drops.transform.position = eye + Vector3.up * 5.5f; if (want && !drops.isPlaying) drops.Play(); else if (!want && (drops.isPlaying || drops.particleCount > 0)) drops.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
    }
    void Start() { if (Application.isPlaying && Camera.main) Around(Camera.main.transform.position); }
    void Update() { if (!Application.isPlaying || shops.Length == 0) return; var c = Camera.main; if (!c) return; Bounce(); Refresh(); Pour(c.transform.position); if (work.Count > 0) Do(work.Dequeue()); if (indoors && Time.frameCount % 5 == 0) indoors.weight = Mathf.MoveTowards(indoors.weight, Inside(c.transform.position), .12f); if (night) { var l = lamps.Length > 0 ? lamps[Time.frameCount % lamps.Length] : null; if (l) l.GetComponent<HDAdditionalLightData>().alwaysDrawDynamicShadows = Vector3.Distance(l.transform.position, c.transform.position) < moving; } for (int k = 0; k < 4; k++) Near(shops[turn = (turn + 1) % shops.Length], c.transform.position, false); }
    /// <summary>both parts: Unity keeps finding a probe whose HDRP part alone is off, and more than the limit of 128 in view would leave shops that mirror the sky</summary>
    public static void Use(HDAdditionalReflectionData p, bool on) { p.enabled = on; p.GetComponent<ReflectionProbe>().enabled = on; }
    void Near(Shop s, Vector3 eye, bool first)
    {
        float d = Vector3.Distance(eye, s.at), slack = first ? 0 : 6;
        if (s.stock) { if (d < goods) { if (!s.stock.Open) Tell("goods of " + s.name + " " + s.stock.Count); s.stock.Show(true); } else if (d > goods + slack && Application.isPlaying) { if (s.stock.Open) Tell("no goods of " + s.name); s.stock.Show(false); } }
        if (s.probe) { bool on = d < goods; if (first || s.probe.enabled != on) Use(s.probe, on); if (!on) s.seen = false; else if (!s.seen) { s.seen = true; if (s.probe.mode == ProbeSettings.Mode.Realtime) { Tell("reflection of " + s.name); s.probe.RequestRenderNextUpdate(); } } }
        bool near = d < lit + (first ? 0 : 4); if (first || s.near != near) { s.near = near; Tell((near ? "lights of " : "no lights of ") + s.name); foreach (var l in s.lights) if (l && (l.gameObject.activeSelf != near || !first)) Later(l, near ? 1 : 0, first); }
        if (near && s.stock && s.stock.Complete != s.drawn) { s.drawn = s.stock.Complete; foreach (var l in s.lights) if (l) Later(l, 2, first); } // once more with the goods
    }
}
