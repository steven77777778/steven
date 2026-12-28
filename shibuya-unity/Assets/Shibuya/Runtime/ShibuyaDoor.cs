using UnityEngine;

/// <summary>Automatic sliding door: two leaves that move apart when somebody stands in front of them.</summary>
public class ShibuyaDoor : MonoBehaviour
{
    public Transform[] left = new Transform[0], right = new Transform[0]; public Vector3 entry, slide; public float reach = 2.3f;
    Vector3[] l, r; float open;
    void Start() { l = System.Array.ConvertAll(left, t => t.localPosition); r = System.Array.ConvertAll(right, t => t.localPosition); }
    void Update()
    {
        var c = Camera.main; if (!c) return;
        var d = c.transform.position - entry; d.y = 0; float to = d.sqrMagnitude < reach * reach ? 1 : 0; if (Mathf.Approximately(open, to)) return;
        open = Mathf.MoveTowards(open, to, Time.deltaTime * 1.6f); float e = Mathf.SmoothStep(0, 1, open);
        for (int i = 0; i < left.Length; i++) left[i].localPosition = l[i] - slide * e;
        for (int i = 0; i < right.Length; i++) right[i].localPosition = r[i] + slide * e;
    }
}
