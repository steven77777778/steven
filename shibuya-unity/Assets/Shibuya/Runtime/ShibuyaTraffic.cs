using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using Random = System.Random;

/// <summary>Cars on twelve ways through the crossing: they keep their distance, stop at red lights and for people.</summary>
public class ShibuyaTraffic : MonoBehaviour
{
    public const int Usual = 44; public ShibuyaFleet fleet; public ShibuyaCity city; public ShibuyaCrowd crowd; [Range(0, 60)] public int count = Usual; [Tooltip("cars whose headlamps light the road")] public int beams = 8;
    class Car { public ShibuyaFleet.Model model; public int route, level = -1, turn, plate; public float s, v, top, x, z, a, steer, brake; public bool slow, lit; public Vector4 state; public Transform root; public Transform[] wheels; public float[] side, axle; public MeshRenderer body; public MeshFilter shape; public MeshFilter[] tyres; public Material paint; public Material[][] looks; public float near; public ShibuyaPeople.Body driver; }
    readonly List<Car> cars = new List<Car>(); Light[] lamps = new Light[0]; Random random = new Random(11); float blink, share; static readonly int Paint = Shader.PropertyToID("_ShibuyaPaint"), State = Shader.PropertyToID("_ShibuyaCar");
    float R() => (float)random.NextDouble();

    // what drives through Shibuya: share, then linear colours with the metal in them
    static readonly Vector4 White = new Vector4(.78f, .78f, .76f, .05f), Black = new Vector4(.008f, .008f, .009f, .12f), Silver = new Vector4(.42f, .43f, .44f, .55f), Grey = new Vector4(.07f, .075f, .08f, .5f), Indigo = new Vector4(.006f, .012f, .042f, .15f);
    static readonly Dictionary<string, (float share, Vector4[] paints)> Mix = new Dictionary<string, (float, Vector4[])>
    {
        ["jpntaxi"] = (8, new[] { Indigo, Indigo, Indigo, Black }), ["alphard"] = (4, new[] { Black, Black, White, White }), ["prius"] = (4, new[] { White, Silver, Grey, new Vector4(.36f, .012f, .012f, .35f), new Vector4(.03f, .09f, .2f, .4f) }), ["crown"] = (3, new[] { Black, Black, White, Silver }), ["nbox"] = (3, new[] { White, new Vector4(.6f, .52f, .36f, .1f), new Vector4(.03f, .2f, .26f, .2f), Black, new Vector4(.42f, .2f, .2f, .15f) }),
        ["hiace"] = (3, new[] { White, White, Silver }), ["gtr"] = (1, new[] { new Vector4(.42f, .012f, .016f, .4f), Silver, new Vector4(.02f, .06f, .36f, .4f), Grey }), ["elf"] = (2, new[] { White, White, new Vector4(.05f, .14f, .36f, .05f) }), ["bus"] = (2, new[] { White })
    };

    void Start() { var c = Camera.main; if (c) Fill(c.transform.position); }
    void OnDisable() => Empty();
    static void Remove(UnityEngine.Object o) { if (Application.isPlaying) Destroy(o); else DestroyImmediate(o); }
    // driver's seat: to the right, height of the cushion, ahead
    static readonly Dictionary<string, Vector3> Seats = new Dictionary<string, Vector3> { ["jpntaxi"] = new Vector3(.36f, .6f, .42f), ["alphard"] = new Vector3(.4f, .66f, .38f), ["prius"] = new Vector3(.38f, .44f, .19f), ["crown"] = new Vector3(.39f, .48f, .17f), ["nbox"] = new Vector3(.31f, .56f, .33f), ["hiace"] = new Vector3(.45f, .78f, 1.13f), ["gtr"] = new Vector3(.41f, .4f, -.16f), ["elf"] = new Vector3(.46f, 1.05f, 1.85f), ["bus"] = new Vector3(.62f, .98f, 3.9f) };
    ShibuyaPeople Folk => crowd && crowd.people && crowd.people.Ready ? crowd.people : null;
    bool Seated(Car c) => c.driver != null && Folk && c.driver.slot < Folk.bodies.Length && Folk.bodies[c.driver.slot] == c.driver;
    void Drive(Car c, float dt, Vector3 eye)
    {
        var folk = Folk; if (!folk) { c.driver = null; return; } if (!Seated(c)) c.driver = null; if (c.driver == null) { if (c.near > 24) return; c.driver = folk.Enter(f => !f.rare && !f.female || f.suit && R() < .2f); if (c.driver == null) return; folk.Begin(c.driver, "sit", R()); } else if (c.near > 27) { folk.Leave(c.driver); c.driver = null; return; }
        folk.Advance(c.driver, dt, 0); var s = Seats[c.model.name]; folk.Place(c.driver, c.root.TransformPoint(new Vector3(s.x, s.y - .44f, s.z)), c.a, 1, eye);
    }
    void Drop(Car c) { if (Seated(c)) Folk.Leave(c.driver); Remove(c.paint); Remove(c.root.gameObject); cars.Remove(c); }
    public void Empty() { while (cars.Count > 0) Drop(cars[cars.Count - 1]); foreach (var l in lamps) if (l) Remove(l.gameObject); lamps = new Light[0]; Touch(); }
    void Touch() { ShibuyaTouch.Begin(); foreach (var c in cars) if (c.level < 3) ShibuyaTouch.Car(c.root.position, c.a, c.model.width, c.model.length, c.near); ShibuyaTouch.End(); }
    public void Fill(Vector3 eye)
    {
        Empty(); if (!fleet) return; share = 0; foreach (var r in fleet.routes) share += r.share; for (int i = 0; i < count; i++) Enter(true); lamps = new Light[beams];
        for (int i = 0; i < beams; i++)
        {
            var g = new GameObject("Headlamps") { hideFlags = HideFlags.DontSave }; g.transform.SetParent(transform, false); var l = g.AddComponent<Light>(); l.type = LightType.Spot; var h = g.AddComponent<HDAdditionalLightData>(); HDAdditionalLightData.InitDefaultHDAdditionalLightData(h); l.lightUnit = LightUnit.Candela; l.intensity = 16000; l.color = new Color(1, .95f, .87f); l.useColorTemperature = false; l.spotAngle = 90; l.innerSpotAngle = 88; h.range = 55; if (fleet.beam) h.SetCookie(fleet.beam); h.affectsVolumetric = false; l.shadows = LightShadows.None; g.SetActive(false); lamps[i] = l;
        }
        Step(1 / 60f, eye);
    }
    /// <summary>every model once, parked side by side at one level of detail, for pictures</summary>
    public void Row(int level, Vector3 at, Vector3 side, float yaw, Vector3 eye)
    {
        Empty(); only = level; float along = 0; foreach (var m in fleet.models) { var p = Mix[m.name].paints; var c = Make(m, p[p.Length > 2 ? 2 : 0]); c.a = yaw; along += m.width / 2; var q = at + side * along; along += m.width / 2 + .7f; c.x = q.x; c.z = q.z; c.plate = 2; cars.Add(c); Show(c, eye); } only = -1; Touch();
    }
    int only = -1;
    void Update() { var c = Camera.main; if (c && cars.Count > 0 && Time.deltaTime > 0) { if (!crowd || !crowd.isActiveAndEnabled) ShibuyaSignals.Step(Time.deltaTime); Step(Mathf.Min(Time.deltaTime, .1f), c.transform.position); } }

    void At(int route, float s, out float x, out float z, out float a)
    {
        var p = fleet.routes[route].points; int n = p.Length / 2 - 1; float f = Mathf.Clamp(s * 2, 0, n - .001f); int i = (int)f; float t = f - i; x = p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t; z = p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t; int u = Mathf.Max(0, i - 2), w = Mathf.Min(n, i + 3); a = Mathf.Atan2(p[w * 2] - p[u * 2], p[w * 2 + 1] - p[u * 2 + 1]);
    }
    float Length(int route) => (fleet.routes[route].points.Length / 2 - 1) * .5f;
    static float Bend(float a) => Mathf.Atan2(Mathf.Sin(a), Mathf.Cos(a));
    void Enter(bool first)
    {
        float u = R() * 30; string name = "jpntaxi"; foreach (var m in Mix) if ((u -= m.Value.share) < 0) { name = m.Key; break; } if (name == "gtr" && cars.Exists(c => c.model.name == name)) name = "prius"; var model = Array.Find(fleet.models, m => m.name == name);
        for (int tries = 0; tries < 12; tries++)
        {
            float q = R() * share; int r = 0; while (r < fleet.routes.Length - 1 && (q -= fleet.routes[r].share) > 0) r++; if (name == "bus" && (r == 8 || r == 9)) continue; float s = first ? R() * (Length(r) - 30) : 0; At(r, s, out float x, out float z, out float a);
            if (cars.Exists(c => Vector2.Distance(new Vector2(c.x, c.z), new Vector2(x, z)) < (c.model.length + 9) * .62f + 2) || first && (Vector2.Distance(new Vector2(x, z), new Vector2(2, -2)) < 22 || Array.Exists(fleet.routes[r].stops, q0 => s > q0 - model.length / 2 - 1 && s < q0 + 45))) continue;
            bool slow = name == "bus" || name == "elf"; var car = Make(model, Mix[name].paints[random.Next(Mix[name].paints.Length)]); car.route = r; car.s = s; car.v = first ? 4 : 8; car.x = x; car.z = z; car.a = a; car.slow = slow; car.top = 7.6f + R() * 3 - (slow ? 1.6f : 0); car.turn = r == 8 || r == 9 ? 1 : 0; car.plate = name == "jpntaxi" || slow ? 7 + random.Next(4) : name == "nbox" ? 11 + random.Next(5) : random.Next(7); cars.Add(car); return;
        }
    }
    Car Make(ShibuyaFleet.Model m, Vector4 colour)
    {
        var g = new GameObject(m.name) { hideFlags = HideFlags.DontSave, layer = ShibuyaPeople.Moving }; g.transform.SetParent(transform, false); var c = new Car { model = m, root = g.transform, paint = new Material(fleet.paint) { hideFlags = HideFlags.DontSave }, state = new Vector4(-1, 0, 0, 0) }; c.paint.SetVector(Paint, colour); c.shape = g.AddComponent<MeshFilter>(); c.body = g.AddComponent<MeshRenderer>(); Draw(c.body); var box = g.AddComponent<BoxCollider>(); box.center = new Vector3(0, m.height / 2 + .1f, 0); box.size = new Vector3(m.width, m.height - .2f, m.length);
        c.looks = Array.ConvertAll(m.slots, s => Array.ConvertAll(s.Split('|'), n => n == "Car" ? c.paint : n == "Glass" ? fleet.glass : n == "Dark" ? fleet.dark : n == "Front" ? fleet.front : fleet.red)); var wheels = new List<Transform>(); var tyres = new List<MeshFilter>(); var side = new List<float>(); var axle = new List<float>();
        for (int i = 0; i < m.axles.Length; i++) foreach (int f in new[] { 1, -1 }) for (int d = 0; d <= (m.dual != 0 && i == m.axles.Length - 1 ? 1 : 0); d++)
        {
            var w = new GameObject("Wheel") { hideFlags = HideFlags.DontSave, layer = ShibuyaPeople.Moving }; w.transform.SetParent(g.transform, false); w.transform.localPosition = new Vector3(f * (m.width / 2 - m.inset - d * m.tyre * 1.12f - (m.dual != 0 && m.length < 7 && i > 0 ? -.06f : 0)), m.radius, m.axles[i]); tyres.Add(w.AddComponent<MeshFilter>()); var r = w.AddComponent<MeshRenderer>(); Draw(r); r.sharedMaterial = fleet.paint; wheels.Add(w.transform); side.Add(f); axle.Add(i);
        }
        c.wheels = wheels.ToArray(); c.tyres = tyres.ToArray(); c.side = side.ToArray(); c.axle = axle.ToArray(); return c;
    }
    static void Draw(MeshRenderer r) { r.motionVectorGenerationMode = MotionVectorGenerationMode.Object; r.lightProbeUsage = LightProbeUsage.BlendProbes; r.shadowCastingMode = ShadowCastingMode.On; }

    public void Step(float dt, Vector3 eye)
    {
        blink += dt; foreach (var c in cars)
        {
            float cs = Mathf.Cos(c.a), sn = Mathf.Sin(c.a), gap = 60, ahead = c.top, half = c.model.length / 2;
            foreach (var o in cars)
            {
                if (o == c) continue; float dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 900) continue; float f = dx * sn + dz * cs, l = Mathf.Abs(dx * cs - dz * sn), same = Mathf.Cos(o.a - c.a);
                if (f > 0 && l < (same > .7f ? 1.75f : 2.6f)) { float g = f - half - o.model.length * Mathf.Max(.45f, Mathf.Abs(same)) / 2; if (g < gap) { gap = g; ahead = Mathf.Max(0, o.v * same); } }
            }
            void Person(float px, float pz, float wide, float room) { float dx = px - c.x, dz = pz - c.z; if (Mathf.Abs(dx) > 19 || Mathf.Abs(dz) > 19) return; float f = dx * sn + dz * cs, l = Mathf.Abs(dx * cs - dz * sn); if (f > 0 && l < wide && f - half - room < gap) { gap = Mathf.Max(.01f, f - half - room); ahead = 0; } }
            if (eye.y < 4) Person(eye.x, eye.z, 1.9f, 1.2f); if (crowd) foreach (var p in crowd.OnRoad) Person(p.x, p.y, c.model.width / 2 + .35f, .8f);
            var route = fleet.routes[c.route]; for (int k = 0; k < route.stops.Length; k++) { float d = route.stops[k] - c.s - half; if (d < -1.2f || d > 45) continue; int g = ShibuyaSignals.Group(route.groups[k]); if (g == 2 || g == 1 && d < c.v * c.v / 7) continue; if (d < gap) { gap = Mathf.Max(.01f, d); ahead = 0; } }
            At(c.route, c.s + 7, out _, out _, out float next); float curve = Bend(next - c.a), most = Mathf.Min(c.top, Mathf.Abs(curve) > .12f ? 7.2f - Mathf.Min(3.6f, Mathf.Abs(curve) * 4) : 99); c.steer += (Mathf.Clamp(curve * .75f, -.55f, .55f) - c.steer) * Mathf.Min(1, dt * 4);
            float want = 2.1f + Mathf.Max(0, c.v * 1.05f + c.v * (c.v - ahead) / 4.6f), push = Mathf.Clamp(2.2f * (1 - Mathf.Pow(c.v / most, 4) - Mathf.Pow(want / Mathf.Max(.3f, gap), 2)), -7.5f, 2.2f); c.v = gap < .5f ? 0 : Mathf.Max(0, c.v + push * dt); c.s += c.v * dt; c.brake += ((push < -.7f || c.v < .15f ? 1 : 0) - c.brake) * Mathf.Min(1, dt * 12);
        }
        for (int i = cars.Count - 1; i >= 0; i--) if (cars[i].s >= Length(cars[i].route) - 2) Drop(cars[i]); if (cars.Count < count && R() < dt * 1.6f) Enter(false); foreach (var c in cars) { At(c.route, c.s, out c.x, out c.z, out c.a); Show(c, eye); Drive(c, dt, eye); } Lamps(); Touch();
    }
    readonly List<Car> close = new List<Car>(); int asked = -1;
    /// <summary>the cars one hears: number, place, metres per second, how fast the engine turns</summary>
    public bool Nearest(int i, Vector3 eye, out int id, out Vector3 at, out float v, out float rev)
    {
        if (asked != Time.frameCount) { asked = Time.frameCount; close.Clear(); close.AddRange(cars); close.Sort((a, b) => a.near.CompareTo(b.near)); if (close.Count > 4) { close.RemoveRange(4, close.Count - 4); close.Sort((a, b) => a.root.GetHashCode().CompareTo(b.root.GetHashCode())); } }
        id = -1; at = default; v = rev = 0; if (i >= close.Count) return false; var c = close[i]; id = c.root.GetHashCode(); at = c.root.position + Vector3.up * .5f; v = c.v; rev = (c.slow ? -.25f : 0) + (c.v < 3 ? c.v * .16f : .28f + Mathf.Repeat(c.v, 4) * .09f); return c.near < 60;
    }
    void Show(Car c, Vector3 eye)
    {
        c.root.SetPositionAndRotation(new Vector3(c.x, 0, c.z), Quaternion.Euler(0, c.a * Mathf.Rad2Deg, 0)); float d = c.near = Vector3.Distance(c.root.position, eye); int want = d < 15 ? 0 : d < 48 ? 1 : d < 210 ? 2 : 3; if (c.level >= 0 && want > c.level && d < new[] { 15, 48, 210 }[c.level] * 1.07f) want = c.level;
        if (only >= 0) want = only; if (want != c.level) { c.level = want; bool seen = want < 3; c.body.enabled = seen; foreach (var t in c.tyres) t.GetComponent<MeshRenderer>().enabled = seen; if (seen) { c.shape.sharedMesh = c.model.body[want]; c.body.sharedMaterials = c.looks[want]; foreach (var t in c.tyres) t.sharedMesh = c.model.wheel[want]; } } if (want == 3) return;
        float roll = c.s / c.model.radius * Mathf.Rad2Deg; for (int i = 0; i < c.wheels.Length; i++) c.wheels[i].localRotation = Quaternion.Euler(0, (c.axle[i] == 0 ? c.steer * Mathf.Rad2Deg : 0) + (c.side[i] > 0 ? 0 : 180), 0) * Quaternion.Euler(roll % 360 * c.side[i], 0, 0);
        var s = new Vector4(Mathf.Round(c.brake * 8) / 8, c.turn != 0 && Mathf.Repeat(blink * 1.35f, 1) > .5f ? 1 : 0, c.plate, 0); if (s != c.state) { c.state = s; c.paint.SetVector(State, s); }
    }
    /// <summary>light of the headlamps on the road, for the nearest cars</summary>
    void Lamps()
    {
        bool dark = city && (city.night || city.rain); if (lamps.Length == 0) return; if (dark) cars.Sort((a, b) => a.near.CompareTo(b.near)); for (int i = 0; i < lamps.Length; i++) { bool on = dark && i < cars.Count && cars[i].near < 90; if (lamps[i].gameObject.activeSelf != on) lamps[i].gameObject.SetActive(on); if (on) { var c = cars[i]; lamps[i].transform.SetPositionAndRotation(c.root.position + c.root.forward * (c.model.length / 2 + .05f) + Vector3.up * .68f, c.root.rotation * Quaternion.Euler(.8f, 0, 0)); } }
    }
}
