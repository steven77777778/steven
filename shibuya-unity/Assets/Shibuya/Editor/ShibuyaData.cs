using System;
using System.IO;
using UnityEngine;

/// <summary>The lists in Layouts~, written by tools/unity/export.py. Metres, Y up, left handed.</summary>
public static class ShibuyaData
{
    [Serializable] public class Paint { public string slot, master, bc, normal, orm, glowKind; public float[] tint, rough, sheet; public float opacity, bump, dye, glow; }
    [Serializable] public class Paints { public Paint[] materials; }
    [Serializable] public class Model { public string name; public float[] min, max; public int triangles; public string[] slots; }
    [Serializable] public class Models { public Model[] models; }
    [Serializable] public class Group { public string mesh; public int count; public float[] trs; public int[] article; }
    [Serializable] public class Leaf { public string mesh; public float[] trs; }
    [Serializable] public class Lamp { public float[] at, along, size, color; public float lumens; }
    [Serializable] public class Person { public string role; public float[] at; public float yaw; }
    [Serializable] public class Shop { public int index; public string name; public float[] at, into, slide, entry; public float width, depth; public Group[] room, goods; public Leaf[] doors; public Lamp[] lights; public Person[] staff; }
    [Serializable] public class Piece { public string mesh; public float[] at; }
    [Serializable] public class City { public Piece[] city; public Group[] street; public Shop[] shops; public float[] lamps, path, sun, start, facing; }

    public static T Load<T>(string name) => JsonUtility.FromJson<T>(File.ReadAllText($"Assets/Shibuya/Layouts~/{name}.json"));
    public static Vector3 V(float[] a, int i = 0) => new Vector3(a[i], a[i + 1], a[i + 2]);
}
