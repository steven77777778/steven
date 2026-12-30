using System;
using UnityEngine;

/// <summary>The cars and the ways they take, made by the step "cars".</summary>
public class ShibuyaFleet : ScriptableObject
{
    [Serializable] public class Model { public string name; public float length, width, height, radius, inset, tyre; public int dual; public float[] axles; public string[] slots; public Mesh[] body, wheel; }
    [Serializable] public class Route { public float[] points; public float[] stops; public string groups; public float share; }
    [Serializable] public class Info { public Model[] cars; public Route[] routes; }
    [Serializable] public class Rails { public float step; public float[] points; }
    public Mesh[] train = new Mesh[0]; [Tooltip("x and z of the left track")] public float[] track = new float[0]; public float trackStep = 1; public Material trainPaint;
    public Model[] models; public Route[] routes; public Material paint, glass, dark, front, red; public Texture2D beam;
}
