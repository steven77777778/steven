using System;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

/// <summary>Day and night, rain, and what is switched on around the visitor.</summary>
[ExecuteAlways]
public class ShibuyaCity : MonoBehaviour
{
    [Serializable] public class Shop { public string name; public Vector3 at; public ShibuyaStock stock; public Light[] lights = new Light[0]; public HDAdditionalReflectionData probe; [NonSerialized] public bool seen, drawn; }
    public Shop[] shops = new Shop[0]; public Light sun; public Light[] lamps = new Light[0]; public HDAdditionalReflectionData[] probes = new HDAdditionalReflectionData[0]; public Volume day, dark; public ShibuyaCrowd crowd; public ShibuyaTraffic traffic; [HideInInspector] public Vector3[] path = new Vector3[0]; public Vector3 sunlight = new Vector3(-.353f, -.788f, .504f);
    public bool night, rain; [Tooltip("light was baked for day and night")] public bool baked; [Tooltip("metres")] public float goods = 42, lit = 45, moving = 16;
    static readonly int Night = Shader.PropertyToID("_ShibuyaNight"), Wet = Shader.PropertyToID("_ShibuyaWet"); int turn, waiting;

    void OnEnable() => Apply();
    void OnValidate() { if (isActiveAndEnabled) Apply(); }
    public void Set(bool atNight, bool inRain) { night = atNight; rain = inRain; Apply(); }
    public void Apply()
    {
        Shader.SetGlobalFloat(Night, night ? 1 : 0); Shader.SetGlobalFloat(Wet, rain ? 1 : 0);
        if (day) day.weight = night ? 0 : 1; if (dark) dark.weight = night ? 1 : 0;
        if (sun) { sun.transform.rotation = Quaternion.LookRotation(night ? new Vector3(-.35f, -.75f, -.55f) : sunlight); sun.lightUnit = LightUnit.Lux; sun.intensity = night ? .3f : rain ? 9000 : 95000; sun.useColorTemperature = true; sun.colorTemperature = night ? 8000 : 5700; }
        foreach (var l in lamps) if (l && l.gameObject.activeSelf != night) l.gameObject.SetActive(night); // drawn once when it is switched on
        Bounce(); foreach (var s in shops) s.seen = false;
        waiting = probes.Length;
    }
    /// <summary>stored reflections are drawn again one after the other: all at once would need too much graphics memory</summary>
    public void Refresh() { if (waiting > 0 && probes[--waiting]) probes[waiting].RequestRenderNextUpdate(); }
    // the baked light arrives a moment after the scene, so this is asked again and again
    void Bounce() { if (!baked) return; var v = ProbeReferenceVolume.instance; string want = night ? "Night" : "Day"; if (v.lightingScenario != null && v.lightingScenario != want) v.lightingScenario = want; }
    /// <summary>switches everything for somebody standing at this place</summary>
    public void Around(Vector3 eye) { Bounce(); foreach (var s in shops) Near(s, eye, true); }
    void Start() { if (Application.isPlaying && Camera.main) Around(Camera.main.transform.position); }
    void Update() { if (!Application.isPlaying || shops.Length == 0) return; var c = Camera.main; if (!c) return; Bounce(); Refresh(); if (night) { var l = lamps.Length > 0 ? lamps[Time.frameCount % lamps.Length] : null; if (l) l.GetComponent<HDAdditionalLightData>().alwaysDrawDynamicShadows = Vector3.Distance(l.transform.position, c.transform.position) < moving; } for (int k = 0; k < 4; k++) Near(shops[turn = (turn + 1) % shops.Length], c.transform.position, false); }
    void Near(Shop s, Vector3 eye, bool first)
    {
        float d = Vector3.Distance(eye, s.at), slack = first ? 0 : 6;
        if (s.stock) { if (d < goods) s.stock.Show(true); else if (d > goods + slack && Application.isPlaying) s.stock.Show(false); }
        if (s.probe) { bool on = d < goods; if (s.probe.enabled != on) s.probe.enabled = on; if (!on) s.seen = false; else if (!s.seen) { s.seen = true; s.probe.RequestRenderNextUpdate(); } }
        bool near = d < lit + (first ? 0 : 4); foreach (var l in s.lights) if (l && l.gameObject.activeSelf != near) l.gameObject.SetActive(near);
        if (near && s.stock && s.stock.Complete != s.drawn) { s.drawn = s.stock.Complete; foreach (var l in s.lights) if (l) l.GetComponent<HDAdditionalLightData>().RequestShadowMapRendering(); } // once more with the goods
    }
}
