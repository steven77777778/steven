using System;
using UnityEngine;

/// <summary>Everybody who can appear in the streets: bodies, faces, dyes, movements. Made by the step "people".</summary>
public class ShibuyaCast : ScriptableObject
{
    [Serializable] public class Face { public string id; public bool female, suit, uniform, rare, dark, strands; public Mesh[] levels; public Mesh pack; public float top, bottom; public Vector3 hair0, hair1, headSkin, bodySkin; public Texture2D bodyColour, bodyNormal, bodyMask, headColour, headNormal, headMask, hair; }
    [Serializable] public class Clip { public string kind, name; public int female, start, count, swing; public float fps, speed; }
    [Serializable] public class Info { public int rows; public string[] bones; public Clip[] clips; public Person[] chars; public float[] jointsF, jointsM; }
    [Serializable] public class Person { public string id; public int female, strands; public float top, bottom; public float[] hair; }
    public Face[] faces; public Clip[] clips; public TextAsset motion, ground; public Material body, head, strands; public Vector3 headF, neckF, headM, neckM; public Vector3[] joints;
    /// <summary>what people carry: own = the coloured part of each thing, parts = dark, steel, light, gold, screen</summary>
    public Thing[] things; public Material[] own, parts; public Material vinyl; [Serializable] public class Thing { public Mesh mesh; public int[] looks; }
}
