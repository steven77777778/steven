using System;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

/// <summary>Day and night, rain, and what is switched on around the visitor.</summary>
[ExecuteAlways]
public class ShibuyaCity : MonoBehaviour
{
    [Serializable] public class Shop { public string name; public Vector3 at; public ShibuyaStock stock; public Light[] lights = new Light[0]; }
    public Shop[] shops = new Shop[0]; public Light sun; public Light[] lamps = new Light[0]; public HDAdditionalReflectionData[] probes = new HDAdditionalReflectionData[0]; public Volume day, dark; [HideInInspector] public Vector3[] path = new Vector3[0]; public Vector3 sunlight = new Vector3(-.353f, -.788f, .504f);
    public bool night, rain; [Tooltip("light was baked for day and night")] public bool baked; [Tooltip("metres")] public float goods = 42, lit = 45, shaded = 14;
    static readonly int Night = Shader.PropertyToID("_ShibuyaNight"), Wet = Shader.PropertyToID("_ShibuyaWet"); int turn;

    void OnEnable() => Apply();
    void OnValidate() { if (isActiveAndEnabled) Apply(); }
    public void Set(bool atNight, bool inRain) { night = atNight; rain = inRain; Apply(); }
    public void Apply()
    {
        Shader.SetGlobalFloat(Night, night ? 1 : 0); Shader.SetGlobalFloat(Wet, rain ? 1 : 0);
        if (day) day.weight = night ? 0 : 1; if (dark) dark.weight = night ? 1 : 0;
        if (sun) { sun.transform.rotation = Quaternion.LookRotation(night ? new Vector3(-.35f, -.75f, -.55f) : sunlight); sun.lightUnit = LightUnit.Lux; sun.intensity = night ? .3f : rain ? 9000 : 90000; sun.useColorTemperature = true; sun.colorTemperature = night ? 8000 : 5600; }
        foreach (var l in lamps) if (l) l.enabled = night;
        if (baked) ProbeReferenceVolume.instance.lightingScenario = night ? "Night" : "Day";
        foreach (var p in probes) if (p) p.RequestRenderNextUpdate();
    }
    void Start() { if (Application.isPlaying) for (int i = 0; i < shops.Length; i++) Near(shops[i], true); }
    void Update() { if (Application.isPlaying && shops.Length > 0) for (int k = 0; k < 4; k++) Near(shops[turn = (turn + 1) % shops.Length], false); }
    void Near(Shop s, bool first)
    {
        var c = Camera.main; if (!c) return; float d = Vector3.Distance(c.transform.position, s.at), slack = first ? 0 : 6;
        if (s.stock) { if (d < goods) s.stock.Show(true); else if (d > goods + slack) s.stock.Show(false); }
        foreach (var l in s.lights) if (l) { l.enabled = d < lit; l.shadows = d < shaded ? LightShadows.Soft : LightShadows.None; }
    }
}
