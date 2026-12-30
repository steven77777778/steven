using System;
using System.Collections.Generic;
using Unity.Burst;
using Unity.Collections;
using Unity.Jobs;
using UnityEngine;
using UnityEngine.Jobs;
using UnityEngine.Rendering;
using Random = System.Random;

/// <summary>Bodies in motion. Every bone hangs directly on its person and is moved by the captured poses, blended on all processor cores.</summary>
public partial class ShibuyaPeople : MonoBehaviour
{
    public const int Bones = 52, LeftHand = 9, RightHand = 28, Moving = 29; /* layer of people and cars: not in the stored reflections */ public const int Nothing = 0, Umbrella = 1, Text = 2, Call = 3, Bag = 4;
    public ShibuyaCast cast; [Tooltip("people at the same time, staff of the shops included")] public int capacity = 320;
    public struct Key { public Quaternion q; public Vector3 p; }
    public struct Pose { public int on, a0, a1, b0, b1, o0, o1, mask, female; public float a, b, o, mix, hold, look, nod; }
    public class Body
    {
        public int slot, face, level = -1, now, holdClip = -1, holdKind, gait; public float scale = .92f, mix, hold, holdPhase, look, nod, seed, fade = -1, near; public bool used, female; public readonly int[] clip = new int[2]; public readonly float[] phase = new float[2];
        public Transform root; public Transform[] bones; public SkinnedMeshRenderer skin; public Material[] paint; public int bag; public bool brolly, clear; public float shade; public readonly List<Item> items = new List<Item>();
    }
    public Body[] bodies = new Body[0]; NativeArray<Key> keys; NativeArray<Pose> poses; NativeArray<Key> bent; NativeArray<Vector3> pivots; TransformAccessArray bones; readonly Dictionary<string, List<int>> clips = new Dictionary<string, List<int>>(); public Random random = new Random(7);
    static readonly int Top = Shader.PropertyToID("_ShibuyaTop"), Bottom = Shader.PropertyToID("_ShibuyaBottom"), Hair0 = Shader.PropertyToID("_ShibuyaHair0"), Hair1 = Shader.PropertyToID("_ShibuyaHair1"), Skin = Shader.PropertyToID("_ShibuyaSkin"), Colour = Shader.PropertyToID("_BaseColorMap"), Normal = Shader.PropertyToID("_NormalMap"), Mask = Shader.PropertyToID("_MaskMap");
    public float R() => (float)random.NextDouble(); public bool Ready => keys.IsCreated;

    public void Open()
    {
        if (Ready || !cast || !cast.motion) return; var raw = cast.motion.GetData<short>(); int n = raw.Length / 7; keys = new NativeArray<Key>(n, Allocator.Persistent, NativeArrayOptions.UninitializedMemory); const float u = 1 / 32767f;
        for (int i = 0, k = 0; i < n; i++, k += 7) { float x = raw[k] * u, y = raw[k + 1] * u, z = raw[k + 2] * u, w = raw[k + 3] * u, l = 1 / Mathf.Sqrt(x * x + y * y + z * z + w * w); keys[i] = new Key { q = new Quaternion(x * l, y * l, z * l, w * l), p = new Vector3(raw[k + 4], raw[k + 5], raw[k + 6]) * (3 * u) }; }
        clips.Clear(); for (int i = 0; i < cast.clips.Length; i++) { var name = cast.clips[i].kind + cast.clips[i].female; if (!clips.TryGetValue(name, out var l)) clips[name] = l = new List<int>(); l.Add(i); }
        poses = new NativeArray<Pose>(capacity, Allocator.Persistent); bent = new NativeArray<Key>(capacity * Bones, Allocator.Persistent); pivots = new NativeArray<Vector3>(cast.joints, Allocator.Persistent); bodies = new Body[capacity]; var all = new Transform[capacity * Bones]; for (int s = 0; s < capacity; s++) { bodies[s] = Make(s); bodies[s].bones.CopyTo(all, s * Bones); } bones = new TransformAccessArray(all); Grips();
    }
    public void Close()
    {
        if (bones.isCreated) bones.Dispose(); if (keys.IsCreated) keys.Dispose(); if (poses.IsCreated) poses.Dispose(); if (bent.IsCreated) bent.Dispose(); if (pivots.IsCreated) pivots.Dispose();
        foreach (var b in bodies) { if (b.paint != null) foreach (var m in b.paint) Remove(m); if (b.root) Remove(b.root.gameObject); } bodies = new Body[0]; Forget();
    }
    static void Remove(UnityEngine.Object o) { if (Application.isPlaying) Destroy(o); else DestroyImmediate(o); }
    void OnDisable() => Close();

    Body Make(int slot)
    {
        var b = new Body { slot = slot, seed = R() }; var g = new GameObject("Person " + slot) { hideFlags = HideFlags.DontSave, layer = Moving }; b.root = g.transform; b.root.SetParent(transform, false); b.bones = new Transform[Bones];
        for (int i = 0; i < Bones; i++) { var t = new GameObject(i.ToString()) { hideFlags = HideFlags.DontSave }.transform; t.SetParent(b.root, false); b.bones[i] = t; }
        b.skin = g.AddComponent<SkinnedMeshRenderer>(); b.skin.rootBone = b.root; b.skin.bones = b.bones; b.skin.quality = SkinQuality.Bone4; b.skin.updateWhenOffscreen = false; b.skin.skinnedMotionVectors = true; b.skin.motionVectorGenerationMode = MotionVectorGenerationMode.Object; b.skin.localBounds = new Bounds(new Vector3(0, .95f, 0), new Vector3(1.7f, 2.2f, 1.7f)); b.skin.lightProbeUsage = LightProbeUsage.BlendProbes; g.SetActive(false); return b;
    }

    // linear dyes; clothes keep the folds and stitching of the scan and only change pigment
    static readonly float[] Tops = { .012f, .012f, .014f, .012f, .012f, .014f, .028f, .03f, .036f, .62f, .61f, .58f, .7f, .69f, .67f, .2f, .2f, .21f, .014f, .022f, .06f, .42f, .33f, .23f, .075f, .09f, .06f, .16f, .022f, .028f, .3f, .4f, .56f, .55f, .36f, .38f, .24f, .15f, .09f, .42f, .26f, .05f, .035f, .09f, .075f, .28f, .25f, .36f };
    static readonly float[] Bottoms = { .011f, .011f, .013f, .011f, .011f, .013f, .022f, .032f, .07f, .045f, .075f, .14f, .17f, .24f, .35f, .18f, .16f, .13f, .36f, .31f, .24f, .05f, .05f, .055f, .5f, .48f, .44f, .055f, .05f, .035f };
    static float Light(float l) => Mathf.Max(.012f, Mathf.Pow((l + 16) / 116, 3));

    /// <summary>an unused body with a new look, or null. who: picks from the faces, or null for the mix of a street</summary>
    public Body Enter(Predicate<ShibuyaCast.Face> who = null)
    {
        Body b = null; foreach (var x in bodies) if (!x.used) { b = x; break; } if (b == null) return null; b.used = true; b.seed = R(); b.fade = -1; b.level = -1; b.look = b.nod = b.hold = b.mix = 0; b.now = 0; b.holdKind = 0; b.holdClip = -1; int f = 0;
        for (int k = 0; k < 4000; k++) { f = random.Next(cast.faces.Length); var x = cast.faces[f]; if (who != null ? who(x) : !(x.uniform || x.suit && R() < .35f || x.rare && R() < .8f)) break; }
        Dress(b, f); Pocket(b, cast.faces[f]); b.root.gameObject.SetActive(true); return b;
    }
    public void Leave(Body b) { b.used = false; Drop(b); b.root.gameObject.SetActive(false); }
    void Dress(Body b, int f)
    {
        var c = cast.faces[f]; b.face = f; b.female = c.female; b.scale = c.female ? .875f + R() * .075f : .905f + R() * .085f; b.root.localScale = Vector3.one * b.scale; if (b.paint == null) b.paint = new Material[3]; var bases = new[] { cast.body, cast.head, cast.strands };
        for (int i = 0; i < 3; i++) if (!b.paint[i]) b.paint[i] = new Material(bases[i]) { hideFlags = HideFlags.DontSave }; var (body, head, hair) = (b.paint[0], b.paint[1], b.paint[2]);
        body.SetTexture(Colour, c.bodyColour); body.SetTexture(Normal, c.bodyNormal); body.SetTexture(Mask, c.bodyMask); head.SetTexture(Colour, c.headColour); head.SetTexture(Normal, c.headNormal); head.SetTexture(Mask, c.headMask); if (c.hair) hair.SetTexture(Colour, c.hair);
        Vector4 Dye(float[] from, float of, float strength) { int k = random.Next(from.Length / 3) * 3; float j = (.85f + R() * .35f) / Light(of); return new Vector4(from[k] * j, from[k + 1] * j, from[k + 2] * j, strength); }
        body.SetVector(Top, Dye(Tops, c.top, c.suit || c.uniform || R() < .22f ? 0 : .9f)); body.SetVector(Bottom, Dye(Bottoms, c.bottom, c.suit || c.uniform || R() < .45f ? 0 : .92f));
        // black or nearly black hair for most, dyed brown for some
        float q = c.dark ? R() * .8f : R(), aim = q < .8f ? .016f + R() * .02f : q < .95f ? .045f + R() * .03f : .11f, grey = q < .8f ? .6f : .15f, l = c.hair1.x * .3f + c.hair1.y * .6f + c.hair1.z * .1f, dark = Mathf.Min(1, aim / Mathf.Max(l, 1e-3f));
        Vector4 Tone(Vector3 h) { float y = h.x * .3f + h.y * .6f + h.z * .1f; return Vector3.Lerp(h, new Vector3(1.08f, .98f, .92f) * y, grey) * dark; } head.SetVector(Hair0, Tone(c.hair0)); head.SetVector(Hair1, Tone(c.hair1)); hair.SetVector(Hair0, Tone(c.hair0)); hair.SetVector(Hair1, Tone(c.hair1));
        // skin: what people in Japan have, a little different for everybody; photographs are corrected to it
        float bright = .88f + R() * .24f, warm = (R() - .5f) * .06f; var aimAt = c.female ? new Vector3(.445f, .287f, .205f) : new Vector3(.415f, .252f, .17f);
        Vector4 Like(Vector3 was) { float K(float to, float from) => from > .01f ? Mathf.Clamp(to * bright / from, .45f, 1.7f) : bright * .7f; return new Vector4(K(aimAt.x * (1 + warm), was.x), K(aimAt.y, was.y), K(aimAt.z * (1 - warm), was.z), 1); }
        body.SetVector(Skin, Like(c.bodySkin)); head.SetVector(Skin, Like(c.headSkin)); hair.SetVector(Skin, Vector4.one);
    }

    public int Pick(string kind, bool female, int n = -1) { if (!clips.TryGetValue(kind + (female ? 1 : 0), out var l) && !clips.TryGetValue(kind + (female ? 0 : 1), out l)) return 0; return l[n >= 0 ? Mathf.Min(n, l.Count - 1) : random.Next(l.Count)]; }
    /// <summary>the walk whose steps fit this pace best</summary>
    public int Gait(Body b, float pace) { var l = clips["walk" + (b.female ? 1 : 0)]; int best = l[0]; float d = 9; foreach (int i in l) { float e = Mathf.Abs(cast.clips[i].speed * b.scale - pace) + R() * .25f; if (e < d) { d = e; best = i; } } return best; }
    public void Begin(Body b, string kind, float phase) { int c = Pick(kind, b.female); b.clip[0] = b.clip[1] = c; b.phase[0] = b.phase[1] = phase * cast.clips[c].count; b.mix = b.now = 0; }
    public void Change(Body b, int to, bool inStep = false) { int n = 1 - b.now; var was = cast.clips[b.clip[b.now]]; var c = cast.clips[to]; b.phase[n] = c.speed > 0 ? was.speed > 0 ? b.phase[b.now] / was.count * c.count : 0 : R() * c.count; b.clip[n] = to; b.now = n; }
    public bool Settled(Body b) => b.mix == b.now;
    /// <summary>advances both layers; steps follow the ground covered, so feet do not slide</summary>
    public void Advance(Body b, float dt, float pace, float blend = .38f)
    {
        b.mix = Mathf.MoveTowards(b.mix, b.now, dt / blend); for (int l = 0; l < 2; l++) { var c = cast.clips[b.clip[l]]; b.phase[l] = Wrap(c, b.phase[l] + (c.speed > 0 ? Mathf.Max(pace, l == b.now ? 0 : .5f) / (c.speed * b.scale) * 30 : c.fps) * dt); }
        if (b.holdClip >= 0) { var c = cast.clips[b.holdClip]; b.holdPhase = Wrap(c, b.holdPhase + c.fps * dt); }
    }
    static float Wrap(ShibuyaCast.Clip c, float p) => Mathf.Repeat(p, c.swing != 0 ? Mathf.Max(1, c.count * 2 - 2) : c.count);
    /// <summary>what the hands do on top of the gait</summary>
    public void Hold(Body b, int kind, float dt)
    {
        if (kind != b.holdKind) { b.hold = Mathf.Max(0, b.hold - dt * 3.2f); if (b.hold > 0) return; b.holdKind = kind; if (kind == 0) { b.holdClip = -1; return; } b.holdClip = Pick(kind == Umbrella ? "umb" : kind == Text ? "text" : kind == Call ? "call" : "bag", b.female); b.holdPhase = R() * 60; }
        else if (kind != 0) b.hold = Mathf.Min(1, b.hold + dt * 2.6f);
    }
    void Frame(int clip, float p, out int i, out int j, out float t) { var c = cast.clips[clip]; if (c.swing != 0 && p > c.count - 1) p = c.count * 2 - 2 - p; int k = Mathf.Clamp((int)p, 0, c.count - 1); i = c.start + k; j = c.start + (c.swing != 0 ? Mathf.Min(c.count - 1, k + 1) : (k + 1) % c.count); t = Mathf.Clamp01(p - k); }

    public void Place(Body b, Vector3 at, float yaw, float fade, Vector3 eye)
    {
        b.root.SetPositionAndRotation(at, Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0)); if (Mathf.Abs(b.fade - fade) > .004f) { b.fade = fade; foreach (var m in b.paint) { var s = m.GetVector(Skin); s.w = fade; m.SetVector(Skin, s); } }
        float d = b.near = Vector3.Distance(at + Vector3.up, eye), slack = b.level < 0 ? 0 : .06f; int want = d < 5.5f ? 0 : d < 15 ? 1 : d < 34 ? 2 : d < 70 ? 3 : 4; if (want > b.level && b.level >= 0 && d < new[] { 5.5f, 15, 34, 70 }[b.level] * (1 + slack)) want = b.level;
        if (want == b.level) return; b.level = want; var mesh = cast.faces[b.face].levels[want]; b.skin.sharedMesh = mesh; b.skin.sharedMaterials = mesh.subMeshCount > 2 ? b.paint : new[] { b.paint[0], b.paint[1] }; b.skin.shadowCastingMode = d < 45 ? ShadowCastingMode.On : ShadowCastingMode.Off;
    }
    /// <summary>bodies whose fingers are not at their hands, for finding faults</summary>
    public string Loose()
    {
        var text = ""; foreach (var b in bodies) if (b.used) foreach (int h in new[] { LeftHand, RightHand }) { Vector3 J(int k) => cast.joints[(b.female ? 0 : Bones) + k]; Vector3 At(int k) => b.bones[k].localRotation * J(k) + b.bones[k].localPosition; float worst = 0; for (int k = h + 1; k < h + 16; k++) worst = Mathf.Max(worst, Vector3.Distance(At(k), At(h)) / Vector3.Distance(J(k), J(h))); if (worst > 1.3f) text += $"{b.slot} {cast.faces[b.face].id} {worst:0.0}, "; } return text;
    }
    /// <summary>blends and applies all poses</summary>
    public void Flush()
    {
        if (!Ready) return;
        for (int s = 0; s < bodies.Length; s++)
        {
            var b = bodies[s]; var p = new Pose { on = b.used ? 1 : 0 }; if (b.used)
            {
                Frame(b.clip[0], b.phase[0], out p.a0, out p.a1, out p.a); Frame(b.clip[1], b.phase[1], out p.b0, out p.b1, out p.b); p.mix = b.mix; p.female = b.female ? 1 : 0; p.look = b.look; p.nod = b.nod;
                if (b.holdClip >= 0) { Frame(b.holdClip, b.holdPhase, out p.o0, out p.o1, out p.o); p.hold = b.hold; p.mask = b.holdKind == Umbrella ? 2 : b.holdKind == Text ? 5 : 1; }
            }
            poses[s] = p;
        }
        var bend = new Bend { keys = keys, poses = poses, pivots = pivots, to = bent }.Schedule(bodies.Length, 8); new Job { from = bent, poses = poses, headF = cast.headF, neckF = cast.neckF, headM = cast.headM, neckM = cast.neckM }.Schedule(bones, bend).Complete(); Carry();
    }
    static Key Mix(Key a, Key b, float t)
    {
        float s = a.q.x * b.q.x + a.q.y * b.q.y + a.q.z * b.q.z + a.q.w * b.q.w < 0 ? -t : t, r = 1 - t; float x = a.q.x * r + b.q.x * s, y = a.q.y * r + b.q.y * s, z = a.q.z * r + b.q.z * s, w = a.q.w * r + b.q.w * s, l = 1 / Mathf.Sqrt(x * x + y * y + z * z + w * w);
        return new Key { q = new Quaternion(x * l, y * l, z * l, w * l), p = a.p * r + b.p * t };
    }
    static Key Mul(Key a, Key b) => new Key { q = a.q * b.q, p = a.p + a.q * b.p };
    static Key Back(Key a) { var q = new Quaternion(-a.q.x, -a.q.y, -a.q.z, a.q.w); return new Key { q = q, p = -(q * a.p) }; }
    /// <summary>the bone this one hangs on; arms hang on the chest</summary>
    static int Parent(int b) { if (b == 6 || b == 25) return 3; if (b == 44 || b == 48) return 0; int hand = b >= 10 && b < 25 ? LeftHand : b >= 29 && b < 44 ? RightHand : -1; return hand > 0 && (b - hand - 1) % 3 == 0 ? hand : b - 1; }

    /// <summary>One body: mixes two movements joint by joint from the hips outwards. Mixing every bone on its own tears hands apart when the movements differ by more than half a turn.</summary>
    [BurstCompile]
    struct Bend : IJobParallelFor
    {
        [ReadOnly] public NativeArray<Key> keys; [ReadOnly] public NativeArray<Pose> poses; [ReadOnly] public NativeArray<Vector3> pivots; [NativeDisableParallelForRestriction] public NativeArray<Key> to; int j; /* pivots of a woman or a man */
        Key At(int f, int g, float t, int b) => Join(keys[f * Bones + b], keys[g * Bones + b], t, pivots[j + b]);
        /// <summary>between two positions against the bone it hangs on; the joint itself moves on a straight line</summary>
        static Key Join(Key a, Key b, float t, Vector3 pivot) { var m = Mix(a, b, t); m.p = Vector3.Lerp(a.q * pivot + a.p, b.q * pivot + b.p, t) - m.q * pivot; return m; }
        public void Execute(int s)
        {
            var p = poses[s]; if (p.on == 0) return; bool two = p.mix > .002f, hold = p.hold > .002f; int o = s * Bones; j = p.female != 0 ? 0 : Bones;
            for (int b = 0; b < Bones; b++)
            {
                var m = At(p.a0, p.a1, p.a, b); int up = b == 0 ? -1 : Parent(b);
                if (two) { var n = At(p.b0, p.b1, p.b, b); m = up < 0 ? Join(m, n, p.mix, pivots[j]) : Mul(to[o + up], Join(Mul(Back(At(p.a0, p.a1, p.a, up)), m), Mul(Back(At(p.b0, p.b1, p.b, up)), n), p.mix, pivots[j + b])); }
                to[o + b] = m;
            }
            if (!hold) return;
            for (int side = 0; side < 2; side++)
            {
                if ((p.mask & (side == 0 ? 2 : 1)) == 0) continue; int first = side == 0 ? 6 : 25; var was = new NativeArray<Key>(19, Allocator.Temp); for (int k = 0; k < 19; k++) was[k] = to[o + first + k];
                for (int k = 0; k < 19; k++) { int b = first + k, up = Parent(b); var old = up == 3 ? to[o + 3] : was[up - first]; to[o + b] = Mul(to[o + up], Join(Mul(Back(old), was[k]), Mul(Back(At(p.o0, p.o1, p.o, up)), At(p.o0, p.o1, p.o, b)), p.hold, pivots[j + b])); }
                was.Dispose();
            }
            if ((p.mask & 4) != 0) { Key was4 = to[o + 4], was5 = to[o + 5]; to[o + 4] = Mul(to[o + 3], Join(Mul(Back(to[o + 3]), was4), Mul(Back(At(p.o0, p.o1, p.o, 3)), At(p.o0, p.o1, p.o, 4)), p.hold, pivots[j + 4])); to[o + 5] = Mul(to[o + 4], Join(Mul(Back(was4), was5), Mul(Back(At(p.o0, p.o1, p.o, 4)), At(p.o0, p.o1, p.o, 5)), p.hold, pivots[j + 5])); }
        }
    }
    [BurstCompile]
    struct Job : IJobParallelForTransform
    {
        [ReadOnly] public NativeArray<Key> from; [ReadOnly] public NativeArray<Pose> poses; public Vector3 headF, neckF, headM, neckM;
        static Key Turn(Vector3 pivot, float yaw, float nod) { float a = yaw * .5f, b = nod * .5f; var q = new Quaternion(0, Mathf.Sin(a), 0, Mathf.Cos(a)) * new Quaternion(Mathf.Sin(b), 0, 0, Mathf.Cos(b)); return new Key { q = q, p = pivot - q * pivot }; }
        public void Execute(int i, TransformAccess t)
        {
            var p = poses[i / Bones]; int b = i % Bones; if (p.on == 0) return; var m = from[i];
            if (b == 5) m = Mul(m, Turn(p.female != 0 ? headF : headM, p.look, p.nod)); else if (b == 4) m = Mul(m, Turn(p.female != 0 ? neckF : neckM, p.look * .4f, p.nod * .4f)); t.SetLocalPositionAndRotation(m.p, m.q);
        }
    }
}
