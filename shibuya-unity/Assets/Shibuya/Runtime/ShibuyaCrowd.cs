using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>Who walks where: ways through the streets, making room for each other, waiting at red lights, standing around, talking; staff and guests in the shops nearby.</summary>
public class ShibuyaCrowd : MonoBehaviour
{
    [Serializable] public class Post { public int shop; public string role; public Vector3 at; public float yaw; }
    public ShibuyaCity city; public ShibuyaPeople people; [Range(0, 320)] public int count = 240; [Tooltip("metres around the visitor")] public float radius = 62; public Post[] posts = new Post[0];
    enum State { Walk, Wait, Stand }
    class One { public ShibuyaPeople.Body body; public State state; public float x, z, y, yaw, vx, vz, pace, timer, fade, seed, lag, face; public int goal, gait, group = -1, habit; public Post post; public float next; }
    readonly List<One> walkers = new List<One>(), inside = new List<One>(); readonly Dictionary<int, List<One>> squares = new Dictionary<int, List<One>>(); readonly HashSet<int> open = new HashSet<int>(); ShibuyaGround ground; bool quick; float clock; Vector3 eye; Vector2 look;
    static readonly HashSet<string> Clerks = new HashSet<string> { "f04", "m16", "m02", "f05", "m13" }, Never = new HashSet<string> { "f04", "f01", "f02", "m13", "m14" }, Kitchens = new HashSet<string>("burger gyoza udon ramen yakiniku yakitori gyudon izakaya sushi curry tempura crepe donut".Split(' '));
    public readonly List<Vector2> OnRoad = new List<Vector2>(); // walkers the cars have to wait for
    float R() => people.R();

    void Start() { var c = Camera.main; if (c) Fill(c.transform.position, c.transform.forward); }
    void OnDisable() => Empty();
    public void Empty() { walkers.Clear(); inside.Clear(); open.Clear(); OnRoad.Clear(); if (people) people.Close(); ShibuyaTouch.Feet(null); }
    /// <summary>people everywhere around this place at once</summary>
    public void Fill(Vector3 at, Vector3 ahead)
    {
        Empty(); if (!people || !people.cast) return; people.Open(); ground ??= new ShibuyaGround(people.cast.ground.bytes); eye = at; look = new Vector2(ahead.x, ahead.z).normalized; ShibuyaSignals.Step(0);
        for (int i = 0; i < count; i++) { var o = new One { body = people.Enter() }; if (o.body == null) break; if (!Appear(o, true)) { people.Leave(o.body); continue; } walkers.Add(o); } Gather(); Shops(true); float now = ShibuyaSignals.time; ShibuyaSignals.time = Mathf.Repeat(now - 40, 84); quick = true; for (int i = 0; i < 400; i++) { ShibuyaSignals.Step(.1f); Step(.1f, at, ahead); } quick = false; ShibuyaSignals.time = now; ShibuyaSignals.Step(0); Step(1 / 60f, at, ahead);
    }
    void Update() { var c = Camera.main; if (c && people && people.Ready && Time.deltaTime > 0) { ShibuyaSignals.Step(Time.deltaTime); Step(Mathf.Min(Time.deltaTime, .1f), c.transform.position, c.transform.forward); } }

    /// <summary>puts somebody on his way: anywhere around at the start, later only where nobody looks</summary>
    bool Appear(One o, bool first)
    {
        bool busy = eye.x * eye.x + eye.z * eye.z < 4900 && R() < .6f; /* the crossing draws people */ var g = ground; for (int tries = 0; tries < 60; tries++)
        {
            float a = R() * 6.283f, d = first ? Mathf.Sqrt(R()) * radius : radius * (.55f + .42f * R()), x = eye.x + Mathf.Sin(a) * d, z = eye.z + Mathf.Cos(a) * d; if (tries < 25 && busy) { a = R() * 6.283f; d = 14 + R() * 26; float cx = 2 + Mathf.Sin(a) * d, cz = -2 + Mathf.Cos(a) * d; if (first || (cx - eye.x) * (cx - eye.x) + (cz - eye.z) * (cz - eye.z) > 900) { x = cx; z = cz; } } int k = g.Raw(x, z); if (!ShibuyaGround.Pavement(k) || g.Room(x, z) < .45f || g.Edge(x, z) < .9f || k == 1 && first && R() < .35f) continue;
            if (!first && !busy && d < radius * .85f && Vector2.Dot(new Vector2(x - eye.x, z - eye.z).normalized, look) > .35f) continue; // in view: rather further away
            int goal = R3(g.goals.Length); if (g.Way(goal, x, z, out _) is var left && (left > 1e8f || left < 12)) continue; bool free = true; foreach (var p in walkers) if (p != o && (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < .8f) { free = false; break; } if (!free) continue;
            o.x = x; o.z = z; o.y = g.Height(x, z); o.goal = goal; o.vx = o.vz = 0; o.pace = 1.05f + R() * .55f; o.seed = R(); o.lag = 0; o.group = -1; o.state = State.Walk; o.fade = first ? 1 : 0; o.gait = people.Gait(o.body, o.pace); g.Way(goal, x, z, out var dir); o.yaw = Mathf.Atan2(dir.x, dir.y); o.habit = R() < .17f ? ShibuyaPeople.Text : R() < .06f && !o.body.female ? ShibuyaPeople.Call : 0;
            var b = o.body; b.clip[0] = b.clip[1] = o.gait; b.phase[0] = b.phase[1] = R() * people.cast.clips[o.gait].count; b.mix = b.now = 0; if (first) { b.holdKind = 0; o.vx = dir.x * o.pace; o.vz = dir.y * o.pace; }
            float room = g.Room(x, z); if (first && room < 2.2f && room > .5f && R() < .45f) { o.state = State.Stand; o.timer = 10 + R() * 60; o.vx = o.vz = 0; people.Begin(b, "idle", R()); o.yaw = Away(x, z) + (R() - .5f) * 1.2f; if (R() < .5f) o.habit = ShibuyaPeople.Text; } return true;
        }
        return false;
    }
    /// <summary>height of the ground; beside a kerb the map of half metres is too coarse and the real ground is asked</summary>
    float Under(float x, float z)
    {
        float h = ground.Height(x, z); if (!quick && ground.Edge(x, z) < .8f) for (int k = 0; k < 4; k++) { float o = ground.Height(x + (k == 0 ? .5f : k == 1 ? -.5f : 0), z + (k == 2 ? .5f : k == 3 ? -.5f : 0)); if (Mathf.Abs(o - h) > .02f) return Physics.Raycast(new Vector3(x, .45f, z), Vector3.down, out var hit, .6f, 1, QueryTriggerInteraction.Ignore) && hit.point.y < .2f ? hit.point.y : h; } return h;
    }
    /// <summary>how many people are around, for the voices</summary>
    public int Near(Vector3 at, float far) { int n = 0; foreach (var o in walkers) if ((o.x - at.x) * (o.x - at.x) + (o.z - at.z) * (o.z - at.z) < far * far) n++; return n; }
    int R3(int n) => people.random.Next(n);
    float Away(float x, float z) { const float e = .4f; return Mathf.Atan2(ground.Room(x + e, z) - ground.Room(x - e, z), ground.Room(x, z + e) - ground.Room(x, z - e)); }
    /// <summary>turns some of the people who stand around into twos and threes who talk to each other</summary>
    void Gather()
    {
        var stand = walkers.FindAll(o => o.state == State.Stand); int group = 0; for (int i = 0; i + 2 < stand.Count; i++)
        {
            if (R() > .5f) continue; int n = R() < .6f ? 2 : 3; float a0 = R() * 6.28f, cx = stand[i].x, cz = stand[i].z; bool ok = true; for (int k = 0; k < n; k++) { float a = a0 + k * 6.283f / n; if (ground.Room(cx + Mathf.Sin(a) * .52f, cz + Mathf.Cos(a) * .52f) < .35f) ok = false; } if (!ok) continue;
            for (int k = 0; k < n; k++) { var o = stand[i + k]; float a = a0 + k * 6.283f / n; o.x = cx + Mathf.Sin(a) * .52f; o.z = cz + Mathf.Cos(a) * .52f; o.y = ground.Height(o.x, o.z); o.group = group; o.habit = 0; o.face = o.yaw = a + Mathf.PI + (R() - .5f) * .4f; o.timer = R() * 6; people.Begin(o.body, k == 0 ? "talk" : "listen", R()); } i += n - 1; group++;
        }
    }
    static float Bend(float a) => Mathf.Atan2(Mathf.Sin(a), Mathf.Cos(a)); static int Square(float x, float z) => Mathf.FloorToInt(x + 1000) * 4096 + Mathf.FloorToInt(z + 1000);

    /// <summary>moves everybody on by dt seconds</summary>
    public void Step(float dt, Vector3 at, Vector3 ahead)
    {
        eye = at; look = new Vector2(ahead.x, ahead.z).normalized; clock += dt; var g = ground; foreach (var l in squares.Values) l.Clear(); foreach (var o in walkers) { int k = Square(o.x, o.z); if (!squares.TryGetValue(k, out var l)) squares[k] = l = new List<One>(); l.Add(o); }
        bool walk = ShibuyaSignals.walk, hurry = ShibuyaSignals.flash || !walk; float left = ShibuyaSignals.left; OnRoad.Clear();
        for (int i = 0; i < walkers.Count; i++)
        {
            var o = walkers[i]; float x = o.x, z = o.z, dx = 0, dz = 0, want = 0; int here = g.Raw(x, z) & 127; bool crossing = ShibuyaGround.Crossing(here); if (crossing || here == 2) OnRoad.Add(new Vector2(x, z));
            if ((x - eye.x) * (x - eye.x) + (z - eye.z) * (z - eye.z) > (radius + 6) * (radius + 6)) { if (Appear(o, false)) continue; }
            if (o.state == State.Stand) { if (o.group < 0 && (o.timer -= dt) < 0) o.state = State.Walk; if (o.group >= 0) o.yaw += Bend(o.face - o.yaw) * Mathf.Min(1, dt * 3); o.fade = Mathf.Min(1, o.fade + dt * 1.6f); }
            else
            {
                float d = g.Way(o.goal, x, z, out var way); if (d < 2.5f || d > 1e8f) { o.fade -= dt * 1.6f; if (o.fade <= 0) { o.fade = 0; Appear(o, false); continue; } } else o.fade = Mathf.Min(1, o.fade + dt * 1.6f);
                float w = .32f * Mathf.Sin(clock * .13f + o.seed * 40) + .2f * Mathf.Sin(clock * .37f + o.seed * 90), c = Mathf.Cos(w), s = Mathf.Sin(w); dx = way.x * c - way.y * s; dz = way.x * s + way.y * c; want = o.pace;
                if (!crossing)
                {
                    float far = .75f + o.seed * .35f; int next = g.Raw(x + dx * far, z + dz * far) & 127;
                    if (ShibuyaGround.Crossing(next)) { if (!(walk && left > (next == 7 ? 5 : 9) - o.seed * 4)) { want = 0; o.state = State.Wait; o.lag = o.seed * 1.4f; } else if (o.state == State.Wait) { o.lag -= dt; if (o.lag > 0) want = 0; else o.state = State.Walk; } }
                    else if (next == 2) want *= .4f; else if (o.state == State.Wait) o.state = State.Walk;
                }
                else if (hurry) want *= 1.75f;
            }
            // room for each other
            float fx = 0, fz = 0, front = 9, sa = Mathf.Sin(o.yaw), ca = Mathf.Cos(o.yaw); int cx = Mathf.FloorToInt(x + 1000), cz = Mathf.FloorToInt(z + 1000);
            for (int gx = cx - 1; gx <= cx + 1; gx++) for (int gz = cz - 1; gz <= cz + 1; gz++) if (squares.TryGetValue(gx * 4096 + gz, out var l)) foreach (var p in l)
            {
                if (p == o || o.group >= 0 && o.group == p.group) continue; float ex = x - p.x, ez = z - p.z, d2 = ex * ex + ez * ez; if (d2 > 1.4f || d2 < 1e-6f) continue; float d = Mathf.Sqrt(d2), k = Mathf.Max(0, .78f - d) * 5.2f; fx += ex / d * k; fz += ez / d * k; float f = -(ex * sa + ez * ca), side = ex * ca - ez * sa;
                if (f > 0 && Mathf.Abs(side) < .42f && f < front && p.state != State.Walk) front = f; if (f > .1f && d < 1.15f) { float s = side >= 0 ? 1 : -1; fx += ca * s * .65f; fz -= sa * s * .65f; }
            }
            if (front < .8f && o.state == State.Walk && !walk && !crossing && here != 4) want = 0;
            { float ex = x - eye.x, ez = z - eye.z, d = Mathf.Sqrt(ex * ex + ez * ez); if (d < 1.1f && d > .01f) { float k = (1.1f - d) * 7; fx += ex / d * k; fz += ez / d * k; } }
            float room = g.Room(x, z); if (room < .7f) { float a = Away(x, z), k = (.7f - room) * 6; fx += Mathf.Sin(a) * k; fz += Mathf.Cos(a) * k; }
            if (o.state == State.Stand) { fx *= .2f; fz *= .2f; if (o.group >= 0) fx = fz = 0; }
            if (want == 0 && !crossing && o.group < 0) { float far = g.Edge(x, z); if (far < .95f) { const float e = .5f; var up = new Vector2(g.Edge(x + e, z) - g.Edge(x - e, z), g.Edge(x, z + e) - g.Edge(x, z - e)); if (up.sqrMagnitude > 1e-4f) { up = up.normalized * ((.95f - far) * 6); fx += up.x; fz += up.y; } } } // not with the toes over the kerb
            float push = want > 0 ? .55f : .3f, q = 1 - Mathf.Exp(-dt * 6); o.vx += (dx * want + fx * push - o.vx) * q; o.vz += (dz * want + fz * push - o.vz) * q; float v = Mathf.Sqrt(o.vx * o.vx + o.vz * o.vz), most = o.pace * 1.8f; if (v > most) { o.vx *= most / v; o.vz *= most / v; v = most; } if (want == 0 && v < .16f) { o.vx = o.vz = 0; v = 0; }
            float nx = x + o.vx * dt, nz = z + o.vz * dt; int nk = g.Raw(nx, nz); if (nk == 0 || nk >= 128 || want == 0 && !crossing && !ShibuyaGround.Pavement(nk)) { nx = x; nz = z; o.vx *= .3f; o.vz *= .3f; } o.x = nx; o.z = nz; o.y += (Under(nx, nz) - o.y) * Mathf.Min(1, dt * 9); if (v > .25f) o.yaw += Bend(Mathf.Atan2(o.vx, o.vz) - o.yaw) * Mathf.Min(1, dt * 7);
            Animate(o, dt, v); people.Hold(o.body, ShibuyaPeople.raining && o.body.brolly ? ShibuyaPeople.Umbrella : ShibuyaPeople.Busy(o.body) ? v > .3f ? ShibuyaPeople.Bag : 0 : o.habit == ShibuyaPeople.Call && v > .5f ? 0 : o.habit, dt); Glance(o, dt); people.Place(o.body, new Vector3(o.x, o.y, o.z), o.yaw, o.fade, eye);
        }
        Shops(false); foreach (var o in inside)
        {
            if ((o.next -= dt) < 0) { o.next = 7 + R() * 14; if (o.post.role != "sit") people.Change(o.body, people.Pick(o.post.role == "staff" && R() < .5f ? "work" : "idle", o.body.female)); } people.Advance(o.body, dt, 0, .6f); people.Hold(o.body, ShibuyaPeople.Busy(o.body) ? 0 : o.habit, dt); Glance(o, dt); people.Place(o.body, o.post.at, o.yaw, 1, eye);
        }
        if (!quick) { people.Flush(); ShibuyaTouch.Feet(people.bodies); }
    }
    void Animate(One o, float dt, float v)
    {
        var b = o.body; var now = people.cast.clips[b.clip[b.now]]; bool moving = now.kind == "walk" || now.kind == "run"; if (people.Settled(b))
        {
            if (v > 1.95f * b.scale && now.kind != "run") people.Change(b, people.Pick("run", b.female, v > 2.7f ? 1 : 0)); else if (v > .22f && v < 1.75f * b.scale && now.kind != "walk") people.Change(b, o.gait);
            else if (v < .12f)
            {
                bool talks = o.group >= 0 && o.state == State.Stand; if (moving) people.Change(b, people.Pick(talks ? "listen" : "idle", b.female));
                else if (talks) { if ((o.timer -= dt) < 0) { o.timer = 5 + R() * 7; people.Change(b, people.Pick(now.kind == "talk" || R() < .45f ? "listen" : "talk", b.female)); } } else if ((b.phase[b.now] > now.count - 6 || now.count < 60) && R() < dt * .2f) people.Change(b, people.Pick("idle", b.female));
            }
        }
        people.Advance(b, dt, v);
    }
    /// <summary>some look at the visitor in passing</summary>
    void Glance(One o, float dt) { float t = 0, ex = eye.x - o.body.root.position.x, ez = eye.z - o.body.root.position.z; if (ex * ex + ez * ez < 14 && o.seed < .4f && o.habit != ShibuyaPeople.Text) { t = Bend(Mathf.Atan2(ex, ez) - o.yaw); t = Mathf.Abs(t) < 1.25f ? Mathf.Clamp(t, -.9f, .9f) : 0; } o.body.look += (t - o.body.look) * Mathf.Min(1, dt * 3.5f); }

    /// <summary>a row of people standing still, to look at them closely</summary>
    public void Row(int first, int n, Vector3 at, Vector3 right, float yaw, Vector3 eye)
    {
        Empty(); people.Open(); for (int i = 0; i < n; i++) { int f = (first + i) % people.cast.faces.Length; var face = people.cast.faces[f]; var b = people.Enter(x => x == face); if (b == null) return; people.Begin(b, "idle", R()); people.Place(b, at + right * (i - (n - 1) / 2f), yaw, 1, eye); } people.Flush(); ShibuyaTouch.Feet(people.bodies);
    }

    void Shops(bool first)
    {
        if (!city) return; if (!first && Time.frameCount % 15 != 0) return;
        for (int s = 0; s < city.shops.Length; s++)
        {
            float d = Vector3.Distance(eye, city.shops[s].at); if (d > 30 && open.Remove(s)) { for (int i = inside.Count - 1; i >= 0; i--) if (inside[i].post.shop == s) { people.Leave(inside[i].body); inside.RemoveAt(i); } }
            if (d > 25 || !open.Add(s)) continue; foreach (var p in posts)
            {
                if (p.shop != s || p.role == "mann" || p.role == "cust" && R() < .25f) continue; bool clerk = p.role == "staff"; var b = people.Enter(f => clerk ? Clerks.Contains(f.id) && (f.id != "f04" || Kitchens.Contains(city.shops[s].name)) /* the cook */ : !Never.Contains(f.id)); if (b == null) return; b.scale = b.female ? .9f : .94f; b.root.localScale = Vector3.one * b.scale;
                var o = new One { body = b, post = p, seed = R(), yaw = p.yaw + (p.role == "cust" ? (R() - .5f) * .7f : 0), next = 6 + R() * 14, habit = p.role == "cust" && R() < .3f ? ShibuyaPeople.Text : 0 }; if (p.role != "cust") b.bag = 0; people.Begin(b, p.role == "sit" ? "sit" : clerk && R() < .45f ? "work" : "idle", R()); inside.Add(o);
            }
        }
    }
}
