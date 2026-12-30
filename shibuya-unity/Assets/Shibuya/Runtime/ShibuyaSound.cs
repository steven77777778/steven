using System;
using UnityEngine;

/// <summary>What the city sounds like: traffic, voices, rain, the birds of the crossing, trains, cars that pass, steps. Everything is computed by tools/unity/sound.py, nothing is recorded. M switches it off.</summary>
public class ShibuyaSound : MonoBehaviour
{
    public AudioClip city, crowd, rain, tyres, engine, train, indoors, piyo, kakko, door; public AudioClip[] steps = new AudioClip[0], splashes = new AudioClip[0]; public ShibuyaCity place; public ShibuyaTrain line; public ShibuyaTraffic traffic; [Range(0, 1)] public float volume = .8f;
    class Layer { public AudioSource source; public AudioLowPassFilter filter; public float want; }
    Layer town, voices, wet, room, wheels; AudioSource once, west, east; AudioSource[] roll = new AudioSource[0], motor = new AudioSource[0]; int[] whose; float shut, covered, call, inside; bool other, silent, off; static ShibuyaSound here;

    Layer Loop(string name, AudioClip clip, bool around)
    {
        var g = new GameObject(name) { hideFlags = HideFlags.DontSave }; g.transform.SetParent(transform, false); var s = g.AddComponent<AudioSource>(); s.clip = clip; s.loop = true; s.playOnAwake = false; s.volume = 0; s.spatialBlend = around ? 0 : 1; if (!around) Space(s, 6, 160); var f = g.AddComponent<AudioLowPassFilter>(); f.cutoffFrequency = 20000; if (clip) { s.Play(); s.time = clip.length * UnityEngine.Random.value * .9f; } return new Layer { source = s, filter = f };
    }
    static void Space(AudioSource s, float near, float far) { s.spatialBlend = 1; s.rolloffMode = AudioRolloffMode.Logarithmic; s.minDistance = near; s.maxDistance = far; s.dopplerLevel = .6f; s.spread = 25; }
    AudioSource Voice(string name, Vector3 at, AudioClip clip, float near) { var g = new GameObject(name) { hideFlags = HideFlags.DontSave }; g.transform.SetParent(transform, false); g.transform.position = at; var s = g.AddComponent<AudioSource>(); s.playOnAwake = false; s.clip = clip; Space(s, near, 90); s.dopplerLevel = 0; return s; }
    void Start()
    {
        here = this; var a = Environment.GetCommandLineArgs(); silent = Array.IndexOf(a, "-bench") >= 0 || Array.IndexOf(a, "-each") >= 0; if (silent) { AudioListener.volume = 0; return; }
        town = Loop("City", city, true); voices = Loop("Voices", crowd, true); wet = Loop("Rain on the street", rain, true); room = Loop("Indoors", indoors, true); wheels = Loop("Train", train, false); wheels.source.minDistance = 9; wheels.source.maxDistance = 260;
        once = Voice("Close", Vector3.zero, null, 1); once.spatialBlend = 0; west = Voice("Crossing, west", new Vector3(-13, 2.8f, 11), piyo, 5); east = Voice("Crossing, east", new Vector3(16, 2.8f, -15), kakko, 5);
        roll = new AudioSource[4]; motor = new AudioSource[4]; whose = new[] { -1, -1, -1, -1 }; for (int i = 0; i < 4; i++) { roll[i] = Loop("Tyres " + i, tyres, false).source; Space(roll[i], 2.2f, 70); motor[i] = Loop("Engine " + i, engine, false).source; Space(motor[i], 1.6f, 45); }
    }
    void OnDestroy() { if (here == this) here = null; }
    static void Go(AudioSource s, float want, float dt, float speed = 3) => s.volume = Mathf.MoveTowards(s.volume, want, dt * speed * Mathf.Max(.05f, Mathf.Abs(want - s.volume) + .05f));

    void Update()
    {
        if (silent || town == null) return; var c = Camera.main; if (!c) return; if (Input.GetKeyDown(KeyCode.M)) off = !off; AudioListener.volume = Mathf.MoveTowards(AudioListener.volume, off ? 0 : volume, Time.unscaledDeltaTime * 2); float dt = Time.deltaTime; var eye = c.transform.position;
        if (Time.frameCount % 10 == 0) shut = Physics.Raycast(eye + Vector3.up * .3f, Vector3.up, 9, 1, QueryTriggerInteraction.Ignore) ? 1 : 0; float was = inside; inside = place && place.indoors ? place.indoors.weight : 0; covered = Mathf.MoveTowards(covered, shut, dt * 2.5f); if (was < .5f && inside >= .5f && door) once.PlayOneShot(door, .35f);
        float dampen = Mathf.Lerp(20000, 900, inside), open = 1 - inside; foreach (var l in new[] { town, wet, wheels }) l.filter.cutoffFrequency = dampen; voices.filter.cutoffFrequency = Mathf.Lerp(20000, 1800, inside);
        int near = 0; if (place && place.crowd) near = place.crowd.Near(eye, 18); float square = Mathf.Clamp01(1 - new Vector2(eye.x - 2, eye.z + 2).magnitude / 130); bool rains = place && place.rain;
        Go(town.source, (.16f + .16f * square) * (1 - .55f * inside), dt); Go(voices.source, Mathf.Clamp01(near / 45f) * .3f * (1 - .6f * inside) * (rains ? .7f : 1), dt, 1.5f); Go(wet.source, rains ? Mathf.Lerp(.42f, .13f, Mathf.Max(covered * .8f, inside)) : 0, dt, 2); Go(room.source, inside * .11f, dt, 2);
        bool runs = line && line.Running; if (runs) wheels.source.transform.position = line.nearest; Go(wheels.source, runs ? .95f * (1 - .5f * inside) : 0, dt, 1.2f); wheels.source.pitch = line ? line.speed / 13.5f : 1;
        if (traffic) for (int i = 0; i < roll.Length; i++)
        {
            bool any = traffic.Nearest(i, eye, out int id, out var at, out float v, out float rev); if (any && whose[i] != id) { if (roll[i].volume > .02f || motor[i].volume > .02f) any = false; /* fades out before it moves to another car */ else whose[i] = id; }
            if (any) { roll[i].transform.position = motor[i].transform.position = at; roll[i].pitch = .72f + v * .035f; motor[i].pitch = .8f + rev; } Go(roll[i], any ? Mathf.Clamp01(v / 9) * (rains ? .85f : .6f) * (1 - .6f * inside) : 0, dt, 5); Go(motor[i], any ? .28f * (1 - .7f * inside) : 0, dt, 5);
        }
        // the birds that tell the blind when to walk: from both ends in turn
        if (ShibuyaSignals.walk) { if ((call -= dt) < 0) { call = 1.15f; other = !other; var s = other ? west : east; s.volume = .32f * (1 - .7f * inside); s.pitch = 1; s.Play(); } } else call = .3f;
    }
    /// <summary>a step of the visitor</summary>
    public static void Step(float hard)
    {
        var s = here; if (!s || s.silent || !s.once || s.steps.Length == 0) return; bool puddles = s.place && s.place.rain && s.covered < .5f && s.splashes.Length > 0; var set = puddles ? s.splashes : s.steps; s.once.pitch = 1; s.once.PlayOneShot(set[UnityEngine.Random.Range(0, set.Length)], (puddles ? .16f : .13f) * hard * UnityEngine.Random.Range(.8f, 1.1f));
    }
}
