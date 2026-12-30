using System;
using System.Collections.Generic;
using System.Reflection;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

/// <summary>HDRP filters a stored reflection when it is seen for the first time. Several at once make a picture late, so all of them are filtered one after the other, one per picture, before anybody gets there.</summary>
public static class ShibuyaStored
{
    static readonly Queue<HDProbe> wait = new Queue<HDProbe>(); static object cache, pipe; static MethodInfo fetch, fresh; static bool on;
    public static int Left => wait.Count;
    public static void Prepare(IEnumerable<HDProbe> probes) { wait.Clear(); foreach (var p in probes) wait.Enqueue(p); if (on) return; on = true; RenderPipelineManager.endContextRendering += Step; }
    static bool Find()
    {
        var now = RenderPipelineManager.currentPipeline; if (now == null) return false; if (cache != null && pipe == (object)now) return true; const BindingFlags any = BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic; var caches = now.GetType().GetField("m_TextureCaches", any).GetValue(now);
        cache = caches.GetType().GetProperty("reflectionProbeTextureCache", any).GetValue(caches); fetch = cache.GetType().GetMethod("FetchCubeReflectionProbe", any); fresh = cache.GetType().GetMethod("NewFrame", any); pipe = now; return true;
    }
    /// <summary>before every picture in the editor: HDRP counts reflections per frame, and the editor draws several pictures in one frame. Those above the limit would mirror the sky.</summary>
    public static void Fresh() { if (Find()) fresh.Invoke(cache, null); }
    static void Step(ScriptableRenderContext context, List<Camera> cameras)
    {
        if (wait.Count == 0 || !Application.isPlaying) return;
        try
        {
            if (!Find()) return;
            HDProbe p = null; while (wait.Count > 0 && !(p && p.mode == ProbeSettings.Mode.Custom && p.customTexture)) p = wait.Dequeue(); if (!p || !p.customTexture) return;
            var cmd = CommandBufferPool.Get("Stored reflection"); fetch.Invoke(cache, new object[] { cmd, p, 0 }); context.ExecuteCommandBuffer(cmd); context.Submit(); CommandBufferPool.Release(cmd);
        }
        catch (Exception e) { Debug.Log("reflections are not prepared: " + (e.InnerException ?? e).Message); wait.Clear(); }
    }
}
