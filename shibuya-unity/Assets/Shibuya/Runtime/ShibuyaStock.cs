using System;
using System.Collections;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>The articles of one shop. Only positions are saved in the scene; the objects are made when somebody comes near, which keeps memory and loading time low.</summary>
[ExecuteAlways]
public class ShibuyaStock : MonoBehaviour
{
    [Serializable] public class Lot { public Mesh mesh; public Material[] materials; public float[] trs; public int[] article; public bool solid, shadow; }
    public Lot[] lots = new Lot[0]; [Tooltip("also visible while editing")] public bool preview = true;
    Transform box; Coroutine work;
    public bool Open => box != null; public bool Complete => box != null && work == null;
    public int Count { get { int n = 0; foreach (var l in lots) n += l.article.Length; return n; } }

    void OnEnable() { if (!Application.isPlaying && preview) Show(true); }
    void OnDisable() => Show(false);
    public void Show(bool on)
    {
        if (on == Open) return;
        if (!on) { if (work != null) StopCoroutine(work); work = null; if (Application.isPlaying && isActiveAndEnabled) StartCoroutine(Clear(box)); else if (Application.isPlaying) Destroy(box.gameObject); else DestroyImmediate(box.gameObject); box = null; return; }
        box = new GameObject("Articles") { hideFlags = HideFlags.DontSave | HideFlags.NotEditable | HideFlags.HideInHierarchy }.transform; box.SetParent(transform, false);
        if (Application.isPlaying) work = StartCoroutine(Fill(false)); else for (var i = Fill(true); i.MoveNext();) { }
    }
    static IEnumerator Clear(Transform old) { while (old && old.childCount > 0) { for (int i = old.childCount - 1, n = 0; i >= 0 && n < 80 && Time_(1.2f); i--, n++) Destroy(old.GetChild(i).gameObject); yield return null; } if (old) Destroy(old.gameObject); }
    // all shops together may use this much of a frame, otherwise walking stutters where several shops open at once
    static readonly System.Diagnostics.Stopwatch clock = new System.Diagnostics.Stopwatch(); static int frame = -1;
    static bool Time_(float milliseconds) { if (frame != Time.frameCount) { frame = Time.frameCount; clock.Restart(); } return clock.Elapsed.TotalMilliseconds < milliseconds; }
    IEnumerator Fill(bool atOnce)
    {
        foreach (var l in lots)
            for (int i = 0; i < l.article.Length; i++)
            {
                var g = new GameObject(l.mesh.name) { hideFlags = box.gameObject.hideFlags, layer = gameObject.layer }; g.transform.SetParent(box, false); Place(g.transform, l.trs, i);
                g.AddComponent<MeshFilter>().sharedMesh = l.mesh; var r = g.AddComponent<MeshRenderer>(); r.sharedMaterials = l.materials; r.lightProbeUsage = LightProbeUsage.BlendProbes; r.staticShadowCaster = true; r.shadowCastingMode = l.shadow ? ShadowCastingMode.On : ShadowCastingMode.Off; r.motionVectorGenerationMode = MotionVectorGenerationMode.Camera; r.SetShaderUserValue((uint)l.article[i]);
                if (l.solid) { var c = g.AddComponent<BoxCollider>(); c.center = l.mesh.bounds.center; c.size = l.mesh.bounds.size; }
                while (!atOnce && !Time_(1.2f)) yield return null;
            }
        work = null;
    }
    /// <summary>position 3, quaternion 4, scale 3 per copy</summary>
    public static void Place(Transform t, float[] v, int i) { i *= 10; t.localPosition = new Vector3(v[i], v[i + 1], v[i + 2]); t.localRotation = new Quaternion(v[i + 3], v[i + 4], v[i + 5], v[i + 6]); t.localScale = new Vector3(v[i + 7], v[i + 8], v[i + 9]); }
}
