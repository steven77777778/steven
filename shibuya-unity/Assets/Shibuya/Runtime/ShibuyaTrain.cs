using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Eleven cars on the viaduct beside the crossing, every half minute, on the left track in each direction.</summary>
public class ShibuyaTrain : MonoBehaviour
{
    public ShibuyaFleet fleet; [Tooltip("metres per second")] public float speed = 12.5f; [Tooltip("top of the rails")] public float rails = 6.5f;
    const int Cars = 11; const float Long = 20, Bogie = 6.9f; Transform[] cars; MeshFilter[] shapes; MeshRenderer[] looks; readonly int[] level = new int[Cars]; float at, wait = 5; int dir = 1; readonly System.Random random = new System.Random(4);
    /// <summary>where the sound comes from</summary>
    [System.NonSerialized] public Vector3 nearest; public bool Running => cars != null && wait <= 0;
    float End => (fleet.track.Length / 2 - 1) * fleet.trackStep;

    void Start() { var c = Camera.main; if (c) Fill(c.transform.position, false); }
    void OnDisable() => Empty();
    public void Empty() { if (cars != null) foreach (var c in cars) if (c) { if (Application.isPlaying) Destroy(c.gameObject); else DestroyImmediate(c.gameObject); } cars = null; }
    /// <summary>here: a train is just passing the crossing, for pictures</summary>
    public void Fill(Vector3 eye, bool here)
    {
        Empty(); if (!fleet || fleet.train == null || fleet.train.Length < 8 || fleet.track.Length < 4) return; cars = new Transform[Cars]; shapes = new MeshFilter[Cars]; looks = new MeshRenderer[Cars];
        for (int i = 0; i < Cars; i++)
        {
            var g = new GameObject("Train " + (i + 1)) { hideFlags = HideFlags.DontSave, layer = ShibuyaPeople.Moving }; g.transform.SetParent(transform, false); cars[i] = g.transform; shapes[i] = g.AddComponent<MeshFilter>(); var r = looks[i] = g.AddComponent<MeshRenderer>(); r.sharedMaterials = new[] { fleet.trainPaint, fleet.glass }; r.motionVectorGenerationMode = MotionVectorGenerationMode.Object; r.lightProbeUsage = LightProbeUsage.BlendProbes; r.enabled = false; level[i] = -1;
        }
        if (here) { dir = 1; wait = 0; float best = 1e9f; for (int i = 0; i < fleet.track.Length / 2; i++) { float d = Mathf.Abs(fleet.track[i * 2 + 1]); if (d < best) { best = d; at = i * fleet.trackStep + Long * 3; } } }
        Step(0, eye);
    }
    void Update() { var c = Camera.main; if (c && cars != null && Time.deltaTime > 0) Step(Mathf.Min(Time.deltaTime, .1f), c.transform.position); }

    /// <summary>the next train starts now</summary>
    public void Come() { dir = 1; at = End * .35f; wait = 0; }
    Vector3 Track(float s, float side)
    {
        var t = fleet.track; int n = t.Length / 2 - 1; float f = Mathf.Clamp(s / fleet.trackStep, 0, n - .001f); int i = (int)f; f -= i; return new Vector3(Mathf.Lerp(t[i * 2], t[i * 2 + 2], f) + side, rails, Mathf.Lerp(t[i * 2 + 1], t[i * 2 + 3], f));
    }
    public void Step(float dt, Vector3 eye)
    {
        if (cars == null) return; float all = End; if (wait > 0) { if ((wait -= dt) > 0) return; dir = random.NextDouble() < .5 ? 1 : -1; at = 0; }
        at += speed * dt; float side = dir > 0 ? 0 : 4, best = 1e9f; for (int i = 0; i < Cars; i++)
        {
            float s = at - i * Long; if (dir < 0) s = all - s; bool there = s > Long / 2 && s < all - Long / 2; if (looks[i].enabled != there) looks[i].enabled = there; if (!there) continue; Vector3 a = Track(s - Bogie, side), b = Track(s + Bogie, side), way = (b - a) * (i == Cars - 1 ? -dir : dir); cars[i].SetPositionAndRotation((a + b) / 2, Quaternion.LookRotation(way));
            float d = Vector3.Distance(eye, cars[i].position); int want = d < 70 ? 0 : level[i] == 0 && d < 76 ? 0 : 1; if (want != level[i]) { level[i] = want; shapes[i].sharedMesh = fleet.train[(i == 0 ? 0 : i == Cars - 1 ? 3 : i % 3 == 2 ? 2 : 1) * 2 + want]; }
            var p = cars[i].InverseTransformPoint(eye); p = cars[i].TransformPoint(new Vector3(0, 1, Mathf.Clamp(p.z, -10, 10))); float q = Vector3.Distance(p, eye); if (q < best) { best = q; nearest = p; }
        }
        if (at - Cars * Long > all) { wait = 18 + (float)random.NextDouble() * 24; foreach (var r in looks) r.enabled = false; }
    }
}
