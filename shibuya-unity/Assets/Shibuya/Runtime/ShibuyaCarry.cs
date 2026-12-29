using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Things people carry. Phones and rucksacks are fixed to a bone, bags and umbrellas stay upright under or over the hand.</summary>
public partial class ShibuyaPeople
{
    public const int Brolly = 0, Phone = 1, Pack = 2, Handbag = 3, Tote = 4, Paper = 5, Case = 6;
    /// <summary>it rains: set by the city</summary>
    public static bool raining;
    public class Item { public int kind; public Transform at; public MeshFilter shape; public MeshRenderer look; public bool on; }
    struct Grip { public Vector3 at; public Quaternion turn; }
    readonly Grip[] grips = new Grip[16]; readonly Dictionary<(int, Color), Material[]> looks = new Dictionary<(int, Color), Material[]>();
    // colours as in the streets: much black and navy, canvas white, some brown and red
    static readonly float[][] Colours =
    {
        new[] { .012f, .012f, .014f, .012f, .018f, .05f, .22f, .03f, .035f, .05f, .07f, .05f, .3f, .27f, .22f, .02f, .05f, .12f, .35f, .2f, .22f }, new[] { .02f, .02f, .024f, .6f, .6f, .58f }, new[] { .014f, .014f, .016f, .014f, .014f, .016f, .025f, .035f, .07f, .09f, .1f, .075f, .1f, .1f, .11f, .28f, .23f, .16f },
        new[] { .015f, .013f, .013f, .17f, .085f, .04f, .34f, .27f, .19f, .5f, .45f, .38f, .14f, .03f, .035f }, new[] { .55f, .5f, .4f, .02f, .02f, .022f, .12f, .14f, .09f, .62f, .6f, .56f }, new[] { .62f, .62f, .6f, .36f, .24f, .13f, .03f, .03f, .035f, .5f, .04f, .05f, .04f, .14f, .26f }, new[] { .012f, .011f, .011f, .06f, .03f, .018f },
    };
    static int HandOf(int kind) => kind == Brolly ? LeftHand : kind == Pack || kind == Tote ? 3 : RightHand;
    static bool Hangs(int kind) => kind == Brolly || kind == Handbag || kind == Paper || kind == Case;
    /// <summary>the right hand already holds something</summary>
    public static bool Busy(Body b) => b.bag == Handbag || b.bag == Paper || b.bag == Case;

    /// <summary>where each thing sits, measured from the captured movements themselves</summary>
    void Grips()
    {
        for (int f = 0; f < 2; f++)
        {
            Vector3 J(int b) => cast.joints[(f == 1 ? 0 : Bones) + b]; Key Mid(string kind, int bone) { var c = cast.clips[Pick(kind, f == 1, 0)]; return keys[(c.start + c.count / 2) * Bones + bone]; }
            (Vector3, Vector3) Palm(int w) { Vector3 a = J(w), m = J(w + 7), n = Vector3.Cross(m - a, J(w + 4) - J(w + 13)).normalized; return (Vector3.Lerp(a, m, .78f), n.x * a.x > 0 ? -n : n); } void Set(int kind, Vector3 at, Quaternion turn) => grips[kind * 2 + f] = new Grip { at = at, turn = turn };
            var (left, leftUp) = Palm(LeftHand); var (right, rightUp) = Palm(RightHand);
            { var g = left + leftUp * .022f; var m = Mid("umb", LeftHand); var h = Mid("umb", 5); Vector3 hand = m.q * g + m.p, head = h.q * (J(5) + new Vector3(0, .1f, .02f)) + h.p, top = new Vector3(head.x * .75f + hand.x * .25f, 2.06f, head.z * .75f + hand.z * .25f); Set(Brolly, g, Quaternion.FromToRotation(Vector3.up, top - hand)); }
            for (int k = 0; k < 2; k++)
            {
                var m = Mid(k == 0 ? "text" : "call", RightHand); var h = Mid(k == 0 ? "text" : "call", 5); Vector3 palm = m.q * (right + rightUp * .02f) + m.p, n = m.q * rightUp, eye = h.q * (J(5) + new Vector3(0, .07f, .09f)) + h.p, ear = h.q * (J(5) + new Vector3(.08f, .06f, .01f)) + h.p;
                Vector3 z = k == 0 ? Vector3.Lerp((eye - palm).normalized, n, .35f) : Vector3.Lerp(Vector3.left, n, .3f), y = k == 0 ? Vector3.up : ear - palm + new Vector3(0, .05f, 0); var turn = Quaternion.LookRotation(z, y); var back = Quaternion.Inverse(m.q); var grip = new Grip { at = back * (palm + turn * Vector3.up * .035f - m.p), turn = back * turn }; grips[(k == 0 ? Phone : 7) * 2 + f] = grip;
            }
            Set(Pack, J(3), Quaternion.identity); Set(Tote, J(3), Quaternion.identity); var under = right + rightUp * .02f + (J(RightHand + 7) - right) * .6f; foreach (int k in new[] { Handbag, Paper, Case }) Set(k, under, Quaternion.Euler(0, 90, 0));
        }
    }
    /// <summary>what this person has along; only decides, the thing itself is made when it is first seen</summary>
    void Pocket(Body b, ShibuyaCast.Face c)
    {
        float u = R(); b.bag = c.uniform ? 0 : c.suit && !c.female ? u < .55f ? Case : 0 : u < .2f ? Pack : u < .3f ? c.female ? Handbag : Pack : u < .42f ? Tote : u < .52f ? Paper : 0; b.brolly = R() < .86f; b.clear = R() < .5f; b.shade = R();
    }
    Item Give(Body b, int kind)
    {
        foreach (var x in b.items) if (x.kind == kind) return x; if (cast.things == null || kind >= cast.things.Length || !cast.things[kind].mesh) return null;
        var g = new GameObject("Thing " + kind) { hideFlags = HideFlags.DontSave, layer = Moving }; g.SetActive(false); var s = g.AddComponent<MeshFilter>(); s.sharedMesh = cast.things[kind].mesh; var r = g.AddComponent<MeshRenderer>(); r.motionVectorGenerationMode = MotionVectorGenerationMode.Object; r.shadowCastingMode = kind == Phone ? ShadowCastingMode.Off : ShadowCastingMode.On; var i = new Item { kind = kind, at = g.transform, shape = s, look = r }; b.items.Add(i); return i;
    }
    Material[] Looks(int kind, float pick, bool clear)
    {
        var from = Colours[kind]; int k = Mathf.Min((int)(pick * from.Length / 3), from.Length / 3 - 1) * 3; var colour = kind == Brolly && clear ? Color.clear : new Color(from[k], from[k + 1], from[k + 2]).gamma; if (looks.TryGetValue((kind, colour), out var l)) return l;
        var own = kind == Brolly && clear ? cast.vinyl : new Material(cast.own[kind]) { hideFlags = HideFlags.DontSave }; if (own != cast.vinyl) own.SetColor("_BaseColor", colour); var parts = cast.things[kind].looks; l = new Material[parts.Length]; for (int i = 0; i < l.Length; i++) l[i] = parts[i] == 0 ? own : cast.parts[parts[i] - 1]; return looks[(kind, colour)] = l;
    }
    void Show(Body b, int kind, bool on)
    {
        Item i = null; foreach (var x in b.items) if (x.kind == kind) { i = x; break; } if (i == null && (!on || (i = Give(b, kind)) == null) || i.on == on) { if (i != null && on && kind == Phone) Fix(b, i); /* from reading to calling */ return; } i.on = on;
        if (on) { if (kind == Pack) i.shape.sharedMesh = cast.faces[b.face].pack; /* the straps follow this body */ i.look.sharedMaterials = Looks(kind, Mathf.Repeat(b.shade * (3 + kind * 2), 1), b.clear); if (Hangs(kind)) i.at.SetParent(b.root, false); else Fix(b, i); } i.at.gameObject.SetActive(on);
    }
    void Fix(Body b, Item i) { var bone = b.bones[HandOf(i.kind)]; var g = grips[(i.kind == Phone && b.holdKind == Call ? 7 : i.kind) * 2 + (b.female ? 1 : 0)]; if (i.at.parent != bone) i.at.SetParent(bone, false); i.at.SetLocalPositionAndRotation(g.at, g.turn); }
    /// <summary>after the poses: shows what is near enough and lets bags hang from the hands</summary>
    void Carry()
    {
        if (cast.things == null || cast.things.Length < 7) return; foreach (var b in bodies)
        {
            if (!b.used) continue; bool sheltered = b.holdKind == Umbrella && b.hold > .5f; Show(b, Phone, b.near < 22 && b.hold > .3f && (b.holdKind == Text || b.holdKind == Call)); Show(b, Brolly, b.near < 70 && sheltered); if (b.bag != 0) Show(b, b.bag, b.near < 45);
            foreach (var i in b.items)
            {
                if (!i.on || !Hangs(i.kind)) { if (i.on && i.kind != b.bag && i.kind != Phone) Show(b, i.kind, false); continue; } if (i.kind != Brolly && i.kind != b.bag) { Show(b, i.kind, false); continue; }
                var g = grips[i.kind * 2 + (b.female ? 1 : 0)]; var hand = b.root.InverseTransformPoint(b.bones[HandOf(i.kind)].TransformPoint(g.at)); // a bag swings a little behind the hand
                i.at.SetLocalPositionAndRotation(hand, i.kind == Brolly ? g.turn : Quaternion.Euler(Mathf.Clamp(hand.z * 32, -11, 11), 0, 0) * g.turn);
            }
        }
    }
    void Drop(Body b) { foreach (var i in b.items) { i.on = false; i.at.gameObject.SetActive(false); } }
    void Forget() { foreach (var l in looks.Values) foreach (var m in l) if (m && (m.hideFlags & HideFlags.DontSave) != 0) Remove(m); looks.Clear(); }
}
