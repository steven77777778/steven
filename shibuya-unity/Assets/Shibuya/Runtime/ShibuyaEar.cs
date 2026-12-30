using System.Collections.Generic;
using System.IO;
using UnityEngine;

/// <summary>Writes down what the loudspeakers play: Shibuya.exe -listen sound.wav visits a few places and saves what one hears there.</summary>
public class ShibuyaEar : MonoBehaviour
{
    readonly List<float> heard = new List<float>(48000 * 160); volatile bool on; int channels = 2, rate;
    public void Begin() { rate = AudioSettings.outputSampleRate; on = true; }
    public float Seconds { get { lock (heard) return heard.Count / (float)(rate * channels); } }
    void OnAudioFilterRead(float[] data, int n) { if (!on) return; channels = n; lock (heard) heard.AddRange(data); }
    public void Save(string file)
    {
        on = false; lock (heard) using (var w = new BinaryWriter(File.Create(file)))
        {
            int bytes = heard.Count * 4; w.Write(0x46464952); w.Write(36 + bytes); w.Write(0x45564157); w.Write(0x20746d66); w.Write(16); w.Write((short)3); w.Write((short)channels); w.Write(rate); w.Write(rate * channels * 4); w.Write((short)(channels * 4)); w.Write((short)32); w.Write(0x61746164); w.Write(bytes); foreach (float f in heard) w.Write(f);
        }
    }
}
