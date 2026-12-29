using System;
using UnityEngine;

/// <summary>The surveyed ground in squares of half a metre: 0 building, 1 pavement, 2 road, 3 6 7 crossing, 4 shopping street, 5 square; 128 added: something stands there. And the way to 18 destinations.</summary>
public class ShibuyaGround
{
    public readonly int w, h, nw, nh; public readonly float x0, z0; public readonly Vector2[] goals; readonly byte[] kind, wall; readonly ushort[] way;
    public ShibuyaGround(byte[] b)
    {
        w = BitConverter.ToInt32(b, 0); h = BitConverter.ToInt32(b, 4); goals = new Vector2[BitConverter.ToInt32(b, 8)]; x0 = BitConverter.ToSingle(b, 12); z0 = BitConverter.ToSingle(b, 16); nw = w / 2; nh = h / 2; int o = 20; for (int i = 0; i < goals.Length; i++, o += 8) goals[i] = new Vector2(BitConverter.ToSingle(b, o), BitConverter.ToSingle(b, o + 4));
        kind = new byte[w * h]; wall = new byte[w * h]; way = new ushort[goals.Length * nw * nh]; Buffer.BlockCopy(b, o, kind, 0, w * h); Buffer.BlockCopy(b, o + w * h, wall, 0, w * h); Buffer.BlockCopy(b, o + 2 * w * h, way, 0, way.Length * 2);
    }
    public int Raw(float x, float z) { int i = Mathf.FloorToInt((x - x0) * 2), j = Mathf.FloorToInt((z - z0) * 2); return i < 0 || j < 0 || i >= w || j >= h ? 0 : kind[j * w + i]; }
    public static bool Crossing(int k) => k == 3 || k == 6 || k == 7; public static bool Pavement(int k) => k == 1 || k == 4 || k == 5;
    public float Height(float x, float z) { int k = Raw(x, z) & 127; return k == 1 || k == 5 || k == 0 ? .12f : k == 4 ? .03f : 0; }
    /// <summary>metres to the nearest wall or obstacle</summary>
    public float Room(float x, float z)
    {
        float u = (x - x0) * 2 - .5f, v = (z - z0) * 2 - .5f; int i = Mathf.FloorToInt(u), j = Mathf.FloorToInt(v); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0; float a = u - i, b = v - j; int o = j * w + i;
        return ((wall[o] * (1 - a) + wall[o + 1] * a) * (1 - b) + (wall[o + w] * (1 - a) + wall[o + w + 1] * a) * b) / 20;
    }
    /// <summary>direction to a destination; returns the metres that are left, or a huge number where there is no way</summary>
    public float Way(int goal, float x, float z, out Vector2 dir)
    {
        float u = x - x0 - .5f, v = z - z0 - .5f; int i = Mathf.FloorToInt(u), j = Mathf.FloorToInt(v); dir = Vector2.zero; if (i < 1 || j < 1 || i >= nw - 2 || j >= nh - 2) return 1e9f; int f = goal * nw * nh; int ci = Mathf.FloorToInt(x - x0), cj = Mathf.FloorToInt(z - z0); int here = way[f + cj * nw + ci]; if (here == 65535) return 1e9f;
        float a = u - i, b = v - j, gx = 0, gz = 0; for (int q = 0; q < 4; q++) { int p = i + (q & 1), r = j + (q >> 1); float k = ((q & 1) == 0 ? 1 - a : a) * (q < 2 ? 1 - b : b); int o = f + r * nw + p; float V(int c) => way[c] == 65535 ? here + 140 : way[c]; gx += (V(o + 1) - V(o - 1)) * k; gz += (V(o + nw) - V(o - nw)) * k; }
        dir = -new Vector2(gx, gz).normalized; return here / 64f;
    }
}

/// <summary>One clock for lamps, cars and walkers: 84 seconds, all walkers go at the same time.</summary>
public static class ShibuyaSignals
{
    public static float time = 46; static readonly int Lamps = Shader.PropertyToID("_ShibuyaLamps"); public static int A, B; public static bool walk, flash; public static float left;
    public static void Step(float dt)
    {
        time = Mathf.Repeat(time + dt, 84); float t = time; B = t < 22 ? 2 : t < 25 ? 1 : 0; A = t >= 27 && t < 47 ? 2 : t >= 47 && t < 50 ? 1 : 0; walk = t >= 52.5f && t < 75; flash = t >= 75 && t < 81; left = walk ? 75 - t : t < 52.5f ? 52.5f - t : 136.5f - t;
        Shader.SetGlobalVector(Lamps, new Vector4(A, B, walk ? 2 : flash ? t * 2.2f % 1 < .5f ? 2 : 3 : 0, 1)); // 0 red, 1 yellow, 2 green, 3 dark
    }
    /// <summary>0 stop, 1 caution, 2 go</summary>
    public static int Group(char g) => g == 'A' ? A : g == 'B' ? B : time < 50 ? 2 : time < 52 ? 1 : 0;
}
