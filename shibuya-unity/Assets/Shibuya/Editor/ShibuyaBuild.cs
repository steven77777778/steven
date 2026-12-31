using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using V3 = UnityEngine.Vector3;

// scene, light, pictures, checks, game
public static partial class Shibuya
{
    const string Scenes = Root + "/Scenes"; static string SceneFile => Scenes + "/Shibuya.unity";
    static Dictionary<string, string> meshFiles; static Dictionary<string, Material[]> looks;

    static Mesh MeshOf(string name)
    {
        meshFiles ??= Directory.GetFiles(Root + "/Models", "*.smesh", SearchOption.AllDirectories).ToDictionary(Path.GetFileNameWithoutExtension, f => f.Replace('\\', '/')); if (!meshFiles.TryGetValue(name, out var file)) throw new Exception("model missing: " + name);
        var m = AssetDatabase.LoadAssetAtPath<Mesh>(file); if (!m) throw new Exception("model not imported: " + file); return m;
    }
    static Material[] LooksOf(string name)
    {
        looks ??= ShibuyaData.Load<ShibuyaData.Models>("models").models.ToDictionary(m => m.name, m => m.slots.Select(s => m.name == "SM_bike" && s.StartsWith("City_Signal") ? "City_Solid" /* reflector, not a lamp */ : s).Select(s => AssetDatabase.LoadAssetAtPath<Material>(MaterialPath(s)) ?? throw new Exception("material missing: " + s)).ToArray()); return looks[name];
    }
    static bool Bulky(Mesh m, V3 scale) { var s = V3.Scale(m.bounds.size, scale); return s.y > .35f && s.x > .4f && s.z > .4f && !new[] { "glass", "leaf", "bush", "lantern", "panel" }.Any(m.name.Contains); }

    // small things and lamps with a light of their own: the baker can do without them
    static readonly string[] Unbaked = { "SM_chiller", "SM_guard", "SM_ac", "SM_mh", "SM_cam", "SM_pb", "SM_planter", "SM_bollard", "SM_bike", "SM_cone", "SM_ub", "SM_pole", "SM_lamp", "SM_plamp", "SM_bush", "SM_mailbox", "SM_bin", "SM_hachiko" };
    static GameObject Put(string mesh, Transform parent, V3 at, Quaternion turn, V3 scale, bool still = true)
    {
        var m = MeshOf(mesh); var g = new GameObject(mesh); g.transform.SetParent(parent, false); g.transform.SetPositionAndRotation(at, turn); g.transform.localScale = scale; g.AddComponent<MeshFilter>().sharedMesh = m; var r = g.AddComponent<MeshRenderer>(); r.sharedMaterials = LooksOf(mesh); bool glass = mesh.EndsWith("__glass");
        r.receiveGI = ReceiveGI.LightProbes; r.lightProbeUsage = LightProbeUsage.BlendProbes; r.motionVectorGenerationMode = still ? MotionVectorGenerationMode.Camera : MotionVectorGenerationMode.Object; r.staticShadowCaster = still; r.shadowCastingMode = glass ? ShadowCastingMode.Off : ShadowCastingMode.On;
        if (still) GameObjectUtility.SetStaticEditorFlags(g, (glass || Unbaked.Any(mesh.StartsWith) ? 0 : StaticEditorFlags.ContributeGI) | StaticEditorFlags.ReflectionProbeStatic); return g;
    }
    static List<GameObject> PutAll(ShibuyaData.Group g, Transform parent)
    {
        var list = new List<GameObject>(); for (int i = 0; i < g.count; i++) { var o = Put(g.mesh, parent, V3.zero, Quaternion.identity, V3.one); ShibuyaStock.Place(o.transform, g.trs, i); if (g.article[i] != 0) o.GetComponent<MeshRenderer>().SetShaderUserValue((uint)g.article[i]); list.Add(o); } return list;
    }
    static Transform Box(string name, Transform parent = null) { var t = new GameObject(name).transform; t.SetParent(parent, false); return t; }

    static IEnumerator Build(string size)
    {
        if (size != "center" && size != "heart" && size != "all") throw new Exception("build heart, build center or build all"); meshFiles = null; looks = null; if (!AssetDatabase.LoadAssetAtPath<HDRenderPipelineAsset>(Asset)) throw new Exception("run setup first");
        var data = ShibuyaData.Load<ShibuyaData.City>(size == "center" ? "center" : "all"); bool heart = size == "heart"; float[] way = data.path;
        if (heart) // all buildings, but shops and things only around the crossing and along Center-gai
        {
            var c = ShibuyaData.Load<ShibuyaData.City>("center"); way = c.path; var line = Points(way); bool By(float x, float z, float alongWay, float around) => x * x + z * z < around * around || line.Any(p => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < alongWay * alongWay); data.shops = data.shops.Where(s => By(s.at[0], s.at[2], 42, 95)).ToArray();
            foreach (var g in data.street) { var keep = Enumerable.Range(0, g.count).Where(i => By(g.trs[i * 10], g.trs[i * 10 + 2], 45, 110)).ToArray(); g.trs = keep.SelectMany(i => g.trs.Skip(i * 10).Take(10)).ToArray(); g.article = keep.Select(i => g.article[i]).ToArray(); g.count = keep.Length; } data.street = data.street.Where(g => g.count > 0).ToArray();
            data.lamps = Enumerable.Range(0, data.lamps.Length / 3).Where(i => By(data.lamps[i * 3], data.lamps[i * 3 + 2], 60, 135)).SelectMany(i => data.lamps.Skip(i * 3).Take(3)).ToArray(); data.start = new[] { 13f, .2f, -15f }; data.facing = new[] { -30f, 0, 29 };
        }
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single); Directory.CreateDirectory(Scenes); double pause = EditorApplication.timeSinceStartup; bool Tired() { if (EditorApplication.timeSinceStartup - pause < .3) return false; pause = EditorApplication.timeSinceStartup; return true; }
        var city = new GameObject("Shibuya").AddComponent<ShibuyaCity>(); city.enabled = false; var root = city.transform; Transform town = Box("City", root), street = Box("Street", root), shops = Box("Shops", root);

        foreach (var p in data.city) { var g = Put(p.mesh, town, ShibuyaData.V(p.at), Quaternion.identity, V3.one); if (!p.mesh.EndsWith("__glass") && !p.mesh.EndsWith("_screen")) g.AddComponent<MeshCollider>().sharedMesh = MeshOf(p.mesh); if (Tired()) { EditorUtility.DisplayProgressBar("Shibuya", "city", .2f); yield return null; } }
        foreach (var g in data.street) { foreach (var o in PutAll(g, street)) if (Bulky(MeshOf(g.mesh), o.transform.localScale)) { var m = MeshOf(g.mesh); if (g.mesh.StartsWith("SM_tree") || g.mesh.StartsWith("SM_lamp") || g.mesh.StartsWith("SM_pole")) { var c = o.AddComponent<CapsuleCollider>(); c.radius = .15f; c.height = 3; c.center = new V3(0, 1.5f, 0); } else { var c = o.AddComponent<BoxCollider>(); c.center = m.bounds.center; c.size = m.bounds.size; } } if (Tired()) { EditorUtility.DisplayProgressBar("Shibuya", "street", .4f); yield return null; } }

        var list = new List<ShibuyaCity.Shop>(); int k = 0, filled = 0; rows.Clear();
        foreach (var s in data.shops)
        {
            var box = Box($"{s.index:000} {s.name}", shops); V3 at = ShibuyaData.V(s.at), into = ShibuyaData.V(s.into), middle = at + into * (s.depth / 2) + V3.up * 1.5f; var shop = new ShibuyaCity.Shop { name = s.name, at = middle };
            foreach (var g in s.room) foreach (var o in PutAll(g, box)) if (!g.mesh.EndsWith("__glass")) o.AddComponent<MeshCollider>().sharedMesh = MeshOf(g.mesh);
            var stock = Box("Goods", box).gameObject.AddComponent<ShibuyaStock>(); stock.enabled = false; stock.preview = V3.Distance(middle, new V3(-28, 0, 23)) < 45; stock.lots = Stocked(s, out int extra).Select(g => { var one = g.mesh.Split('#')[0]; var m = MeshOf(one); bool big = Bulky(m, new V3(g.trs[7], g.trs[8], g.trs[9])); return new ShibuyaStock.Lot { mesh = RowOf(g.mesh), materials = LooksOf(one), trs = g.trs, article = g.article, solid = big, shadow = !g.mesh.EndsWith("__glass") && m.bounds.size.magnitude > .3f }; }).ToArray(); shop.stock = stock; filled += extra;
            if (s.doors.Length > 0) { var d = Box("Door", box).gameObject.AddComponent<ShibuyaDoor>(); d.entry = ShibuyaData.V(s.entry); d.slide = ShibuyaData.V(s.slide); var leaves = s.doors.SelectMany(l => Enumerable.Range(0, l.trs.Length / 10).Select(i => { var o = Put(l.mesh, d.transform, V3.zero, Quaternion.identity, V3.one, false); ShibuyaStock.Place(o.transform, l.trs, i); return (i, o.transform); })).ToArray(); d.left = leaves.Where(x => x.i == 0).Select(x => x.transform).ToArray(); d.right = leaves.Where(x => x.i == 1).Select(x => x.transform).ToArray(); }
            shop.lights = s.lights.Select(l => CeilingLight(l, box, s.depth + 3)).ToArray(); var p = Probe("Reflection", box, middle, new V3(Mathf.Max(1, s.width + .3f), 3.4f, s.depth + .3f), Quaternion.LookRotation(into), false); ShibuyaCity.Use(p, false); shop.probe = p; list.Add(shop); if (++k % 8 == 0 || Tired()) { EditorUtility.DisplayProgressBar("Shibuya", $"shop {k} of {data.shops.Length}", .5f + .5f * k / data.shops.Length); yield return null; }
        }
        city.shops = list.ToArray(); city.path = heart ? new[] { new V3(13, 0, -15), new V3(-17, 0, 14) }.Concat(Points(way)).ToArray() : Points(way); var beam = ShibuyaData.V(data.sun); beam.y = 0; city.sunlight = beam.normalized * Mathf.Cos(48.5f * Mathf.Deg2Rad) + V3.down * Mathf.Sin(48.5f * Mathf.Deg2Rad); // as high as in the picture of the sky

        var sun = new GameObject("Sun").AddComponent<Light>(); sun.transform.SetParent(root); sun.type = LightType.Directional; sun.shadows = LightShadows.Soft; var hs = sun.gameObject.AddComponent<HDAdditionalLightData>(); HDAdditionalLightData.InitDefaultHDAdditionalLightData(hs); hs.angularDiameter = .53f; hs.interactsWithSky = true; hs.SetShadowResolutionOverride(true); hs.SetShadowResolution(2048); sun.lightmapBakeType = LightmapBakeType.Mixed; city.sun = sun;
        var lampBox = Box("Street lamps", root); city.lamps = Points(data.lamps).Select(p => StreetLamp(p, lampBox)).ToArray(); var stations = Box("Reflections", root); var walk = Points(way); city.probes = Spread(walk, 45).Select((p, i) => Probe($"Street {i}", stations, p + V3.up * 4, new V3(70, 40, 70), Quaternion.identity, true)).Concat(heart ? Open.Select((o, i) => Probe($"Road {i}", stations, new V3(o.x, 3.5f, o.y), new V3(o.z, 39, o.w), Quaternion.identity, true)) : new HDAdditionalReflectionData[0]).ToArray();

        var cast = AssetDatabase.LoadAssetAtPath<ShibuyaCast>(CastFile); if (cast)
        {
            var g = Box("People", root).gameObject; g.transform.SetParent(null); var folk = g.AddComponent<ShibuyaPeople>(); folk.cast = cast; var crowd = g.AddComponent<ShibuyaCrowd>(); crowd.city = city; crowd.people = folk; city.crowd = crowd;
            crowd.posts = data.shops.SelectMany((s, i) => (s.staff ?? new ShibuyaData.Person[0]).Select(p => new ShibuyaCrowd.Post { shop = i, role = p.role, at = ShibuyaData.V(p.at), yaw = Mathf.Atan2(-s.into[0], -s.into[2]) + p.yaw * Mathf.Deg2Rad })).ToArray();
        }

        var fleet = AssetDatabase.LoadAssetAtPath<ShibuyaFleet>(FleetFile); if (fleet) { var t = new GameObject("Traffic").AddComponent<ShibuyaTraffic>(); t.fleet = fleet; t.city = city; city.traffic = t; t.crowd = UnityEngine.Object.FindAnyObjectByType<ShibuyaCrowd>(); if (fleet.train.Length > 0) { var line = new GameObject("Train").AddComponent<ShibuyaTrain>(); line.fleet = fleet; city.train = line; } }
        if (AssetDatabase.IsValidFolder(Root + "/Sound"))
        {
            AudioClip Clip(string n) => AssetDatabase.LoadAssetAtPath<AudioClip>($"{Root}/Sound/{n}.ogg") ?? throw new Exception("sound missing: " + n); AudioClip[] Six(string n) => Enumerable.Range(0, 6).Select(i => Clip(n + i)).ToArray(); var s = new GameObject("Sound").AddComponent<ShibuyaSound>(); s.place = city; s.traffic = city.traffic; s.line = city.train;
            s.city = Clip("city"); s.crowd = Clip("crowd"); s.rain = Clip("rain"); s.tyres = Clip("tyres"); s.engine = Clip("engine"); s.train = Clip("train"); s.indoors = Clip("indoors"); s.piyo = Clip("piyo"); s.kakko = Clip("kakko"); s.door = Clip("door"); s.steps = Six("step"); s.splashes = Six("splash");
        }

        Volume Vol(string name, float priority, Action<VolumeProfile> fill) { var v = new GameObject(name).AddComponent<Volume>(); v.transform.SetParent(root); v.isGlobal = true; v.priority = priority; var file = $"{Made}/{name}.asset"; var p = AssetDatabase.LoadAssetAtPath<VolumeProfile>(file); if (!p) { p = ScriptableObject.CreateInstance<VolumeProfile>(); AssetDatabase.CreateAsset(p, file); } fill(p); v.sharedProfile = p; return v; }
        Vol("Look", 0, p => LookProfile(p, false)); city.day = Vol("Day", 1, DayProfile); city.dark = Vol("Night", 2, NightProfile); city.indoors = Vol("Indoors", 3, IndoorProfile); city.indoors.weight = 0; Shower(city);

        var body = new GameObject("Visitor"); body.transform.position = ShibuyaData.V(data.start); var facing = ShibuyaData.V(data.facing); facing.y = 0; body.transform.rotation = Quaternion.LookRotation(facing); var cc = body.AddComponent<CharacterController>(); cc.height = 1.72f; cc.radius = .24f; cc.center = new V3(0, .88f, 0); cc.stepOffset = .3f; var w = body.AddComponent<ShibuyaWalker>(); w.city = city; var cam = NewCamera("Eyes"); cam.tag = "MainCamera"; cam.transform.SetParent(body.transform, false); cam.transform.localPosition = new V3(0, 1.62f, 0); cam.gameObject.AddComponent<AudioListener>(); w.eyes = cam; var b = body.AddComponent<ShibuyaBench>(); b.city = city; b.walker = w;

        var under = new GameObject("Light under the railway").AddComponent<ProbeAdjustmentVolume>(); under.transform.SetParent(root); under.transform.position = new V3(66.5f, 5.35f, 22); under.shape = ProbeAdjustmentVolume.Shape.Box; under.size = new V3(33, 1.5f, 76) /* not the upper side of the deck, where the train runs */; under.mode = ProbeAdjustmentVolume.Mode.ApplyVirtualOffset; under.virtualOffsetRotation = new V3(90, 0, 0); under.virtualOffsetDistance = 1.9f; /* what is measured inside the bridge is measured below it, otherwise daylight comes through the concrete */
        var volume = new GameObject("Light probes").AddComponent<ProbeVolume>(); volume.transform.SetParent(root); var area = new Bounds(walk[0], V3.zero); foreach (var p in walk) area.Encapsulate(p); foreach (var s in city.shops) if (walk.Any(p => V3.Distance(p, s.at) < 48)) area.Encapsulate(s.at); area.Expand(new V3(24, 0, 24)); if (heart) { var wide = new GameObject("Light probes, wide").AddComponent<ProbeVolume>(); wide.transform.SetParent(root); wide.mode = ProbeVolume.Mode.Local; wide.transform.position = new V3(-8, 13, 0); wide.size = new V3(230, 27, 230); wide.overridesSubdivLevels = true; wide.lowestSubdivLevelOverride = 1; wide.highestSubdivLevelOverride = 3; } volume.mode = ProbeVolume.Mode.Local; volume.transform.position = new V3(area.center.x, 11, area.center.z); volume.size = new V3(area.size.x, 24, area.size.z);
        EditorUtility.ClearProgressBar(); foreach (var s in city.shops) s.stock.enabled = true; city.enabled = true; EditorSceneManager.SaveScene(scene, SceneFile); EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(SceneFile, true) }; Log($"built {size}: {data.city.Length} pieces of city, {data.shops.Length} shops, {city.shops.Sum(s => s.stock.Count)} articles ({filled} put into holes, {rows.Count} kinds of rows), {city.shops.Sum(s => s.lights.Length)} ceiling lights, {city.lamps.Length} street lamps");
    }
    // crossing, roads and the square in front of the station: middle x z, size x z. They are smaller than the ones of the narrow streets and win there
    static readonly Vector4[] Open = { new Vector4(2, -5, 60, 46), new Vector4(-62, 4, 62, 27), new Vector4(17, 62, 36, 88), new Vector4(-14, -66, 52, 76), new Vector4(39.3f, -27.2f, 42, 62), new Vector4(66, 0, 32, 30) /* under the railway */, new Vector4(41, -3, 18, 26), new Vector4(91, -3, 18, 26) };
    static V3[] Points(float[] a) => Enumerable.Range(0, a.Length / 3).Select(i => ShibuyaData.V(a, i * 3)).ToArray();
    static IEnumerable<V3> Spread(V3[] points, float apart) { var taken = new List<V3>(); foreach (var p in points) if (taken.All(q => V3.Distance(p, q) > apart)) { taken.Add(p); yield return p; } }

    static Light CeilingLight(ShibuyaData.Lamp d, Transform parent, float range)
    {
        var g = new GameObject("Ceiling light"); g.transform.SetParent(parent); V3 along = ShibuyaData.V(d.along); g.transform.SetPositionAndRotation(ShibuyaData.V(d.at), Quaternion.LookRotation(V3.down, V3.Cross(V3.down, along))); var l = g.AddComponent<Light>(); l.type = LightType.Rectangle; var h = g.AddComponent<HDAdditionalLightData>(); HDAdditionalLightData.InitDefaultHDAdditionalLightData(h);
        l.areaSize = new Vector2(d.size[0], d.size[1]); l.lightUnit = LightUnit.Lumen; l.intensity = LightUnitUtils.ConvertIntensity(l, d.lumens, LightUnit.Lumen, LightUnit.Nits); l.color = new Color(d.color[0], d.color[1], d.color[2]); l.useColorTemperature = false; h.range = range; h.fadeDistance = 60; h.shadowFadeDistance = 45; h.shadowUpdateMode = ShadowUpdateMode.OnDemand; h.affectsVolumetric = false; h.SetShadowResolutionOverride(true); h.SetShadowResolution(512); l.shadows = LightShadows.Soft; l.lightmapBakeType = LightmapBakeType.Mixed; return l;
    }
    static Light StreetLamp(V3 at, Transform parent)
    {
        var g = new GameObject("Street lamp"); g.transform.SetParent(parent); g.transform.position = at; var l = g.AddComponent<Light>(); l.type = LightType.Point; var h = g.AddComponent<HDAdditionalLightData>(); HDAdditionalLightData.InitDefaultHDAdditionalLightData(h); l.lightUnit = LightUnit.Lumen; l.intensity = LightUnitUtils.ConvertIntensity(l, at.y > 7 ? 15000 : 6500, LightUnit.Lumen, LightUnit.Candela); l.color = new Color(1, .9f, .76f); l.useColorTemperature = false; h.range = at.y > 7 ? 26 : 18; h.fadeDistance = 95; h.shadowFadeDistance = 60; h.shadowUpdateMode = ShadowUpdateMode.OnDemand; h.SetShadowResolutionOverride(true); h.SetShadowResolution(256); l.shadows = LightShadows.Soft; l.lightmapBakeType = LightmapBakeType.Mixed; return l;
    }
    static HDAdditionalReflectionData Probe(string name, Transform parent, V3 at, V3 size, Quaternion turn, bool live)
    {
        var g = new GameObject(name); g.transform.SetParent(parent); g.transform.SetPositionAndRotation(at, turn); g.AddComponent<ReflectionProbe>(); var p = g.AddComponent<HDAdditionalReflectionData>(); p.influenceVolume.shape = InfluenceShape.Box; p.influenceVolume.boxSize = size; p.influenceVolume.boxBlendDistancePositive = p.influenceVolume.boxBlendDistanceNegative = V3.one * (live ? 8 : .3f); p.settingsRaw.cubeResolution.useOverride = true; p.settingsRaw.cubeResolution.@override = live ? CubeReflectionResolution.CubeReflectionResolution256 : CubeReflectionResolution.CubeReflectionResolution128; p.settingsRaw.cameraSettings.culling.cullingMask = ~(1 << ShibuyaPeople.Moving); p.mode = ProbeSettings.Mode.Realtime; p.realtimeMode = ProbeSettings.RealtimeMode.OnDemand; return p;
    }
    /// <summary>a room has a ceiling: its floor must not mirror the sky while its surroundings are drawn</summary>
    static void Roof(HDAdditionalReflectionData p) { ref var own = ref p.settingsRaw.cameraSettings; own.customRenderingSettings = true; own.renderingPathCustomFrameSettings.SetEnabled(FrameSettingsField.SkyReflection, false); own.renderingPathCustomFrameSettingsOverrideMask.mask[(uint)FrameSettingsField.SkyReflection] = true; }
    static Camera NewCamera(string name)
    {
        var c = new GameObject(name).AddComponent<Camera>(); c.nearClipPlane = .06f; c.farClipPlane = 2500; c.fieldOfView = 58; var h = c.gameObject.AddComponent<HDAdditionalCameraData>(); h.antialiasing = HDAdditionalCameraData.AntialiasingMode.TemporalAntialiasing; h.TAAQuality = HDAdditionalCameraData.TAAQualityLevel.High; h.allowDynamicResolution = true; h.allowDeepLearningSuperSampling = true; return c;
    }

    static T Part<T>(VolumeProfile p) where T : VolumeComponent { if (!p.TryGet<T>(out var c)) { c = p.Add<T>(); c.name = typeof(T).Name; AssetDatabase.AddObjectToAsset(c, p); } c.active = true; EditorUtility.SetDirty(c); EditorUtility.SetDirty(p); return c; }
    static void Is<T>(VolumeParameter<T> p, T value) { p.overrideState = true; p.value = value; }
    static void LookProfile(VolumeProfile p, bool photo)
    {
        var gi = Part<GlobalIllumination>(p); Is(gi.enable, photo); /* costs 5 to 8 ms on an RTX 2060; the baked light does nearly the same */ Is(gi.tracing, RayCastingMode.RayMarching); gi.quality.overrideState = true; gi.quality.value = photo ? 2 : 1; var ao = Part<ScreenSpaceAmbientOcclusion>(p); Is(ao.intensity, 1); Is(ao.radius, 1.5f); ao.quality.overrideState = true; ao.quality.value = photo ? 2 : 1;
        var r = Part<ScreenSpaceReflection>(p); Is(r.enabled, true); Is(r.usedAlgorithm, ScreenSpaceReflectionAlgorithm.PBRAccumulation); r.quality.overrideState = true; r.quality.value = photo ? 2 : 1; var c = Part<ContactShadows>(p); Is(c.enable, true); Is(c.length, .12f); Is(c.maxDistance, 40);
        Is(Part<DiffusionProfileList>(p).diffusionProfiles, new[] { SkinProfile() }); var s = Part<HDShadowSettings>(p); Is(s.maxShadowDistance, photo ? 320 : 180); Is(s.cascadeShadowSplitCount, 4); var m = Part<MicroShadowing>(p); Is(m.enable, false); /* reads the same value as "rough surfaces mirror less" in the shaders and would take the sun away from them */ var b = Part<Bloom>(p); Is(b.intensity, .14f); Is(b.scatter, .65f); Is(Part<Tonemapping>(p).mode, TonemappingMode.Neutral); Is(Part<Vignette>(p).intensity, .16f); var g = Part<FilmGrain>(p); Is(g.type, FilmGrainLookup.Thin1); Is(g.intensity, .15f); Is(Part<MotionBlur>(p).intensity, 0); var color = Part<ColorAdjustments>(p); Is(color.contrast, 13); Is(Part<VolumetricClouds>(p).enable, photo); var haze = Part<Fog>(p); haze.quality.overrideState = true; haze.quality.value = photo ? 2 : 0; /* only the fineness; Day and Night say how much fog there is */
    }
    static void Exposed(VolumeProfile p, float darkest, float brightest, float up) { var e = Part<Exposure>(p); Is(e.mode, ExposureMode.AutomaticHistogram); Is(e.meteringMode, MeteringMode.CenterWeighted); Is(e.limitMin, darkest); Is(e.limitMax, brightest); Is(e.compensation, up); Is(e.adaptationSpeedDarkToLight, 3); Is(e.adaptationSpeedLightToDark, 2); }
    static void DayProfile(VolumeProfile p)
    {
        var v = Part<VisualEnvironment>(p); Is(v.skyType, (int)SkyType.HDRI); Is(v.skyAmbientMode, SkyAmbientMode.Dynamic); p.Remove<PhysicallyBasedSky>(); var sky = Part<HDRISky>(p); Is(sky.hdriSky, AssetDatabase.LoadAssetAtPath<Cubemap>(Root + "/Sky/T_Sky_Day.hdr") ?? throw new Exception("the picture of the sky is missing: Sky/T_Sky_Day.hdr")); Is(sky.skyIntensityMode, SkyIntensityMode.Multiplier); Is(sky.multiplier, 22000 / 1.462f); /* lux of the sky without sun, divided by the lux of the picture */ Is(sky.rotation, 248); Is(Part<WhiteBalance>(p).temperature, 9); var f = Part<Fog>(p); Is(f.enabled, true); Is(f.meanFreePath, 3600); Is(f.baseHeight, 0); Is(f.maximumHeight, 120); Is(f.enableVolumetricFog, true); Is(f.albedo, new Color(.9f, .94f, 1)); Exposed(p, 6.5f, 15, 1.1f);
    }
    /// <summary>added while the visitor stands in a shop. The blue light of the sky that falls in through the glass is held back: a camera set for warm lamps would show the back of the room in deep blue</summary>
    static void IndoorProfile(VolumeProfile p) { Is(Part<Exposure>(p).compensation, 1.45f); Is(Part<WhiteBalance>(p).temperature, 2); Is(Part<ColorAdjustments>(p).contrast, 16); Is(Part<ProbeVolumesOptions>(p).skyOcclusionIntensityMultiplier, .35f); }
    /// <summary>writes only the settings of the picture again; scene, light and reflections stay</summary>
    static void Look()
    {
        void Write(string name, Action<VolumeProfile> fill) => fill(AssetDatabase.LoadAssetAtPath<VolumeProfile>($"{Made}/{name}.asset") ?? throw new Exception("run build first")); Write("Look", p => LookProfile(p, false)); Write("Day", DayProfile); Write("Night", NightProfile); Write("Indoors", IndoorProfile); var c = City(); if (c.traffic) { c.traffic.count = ShibuyaTraffic.Usual; EditorUtility.SetDirty(c.traffic); } Shower(c); c.Apply(); EditorUtility.SetDirty(c); EditorSceneManager.MarkSceneDirty(c.gameObject.scene); EditorSceneManager.SaveScene(c.gameObject.scene); AssetDatabase.SaveAssets(); var crowd = City().crowd; if (crowd) { crowd.count = 240; crowd.people.capacity = 320; EditorUtility.SetDirty(crowd); EditorUtility.SetDirty(crowd.people); var sound = UnityEngine.Object.FindAnyObjectByType<ShibuyaSound>(); if (sound) { sound.volume = 1; EditorUtility.SetDirty(sound); } EditorSceneManager.MarkSceneDirty(crowd.gameObject.scene); EditorSceneManager.SaveScene(crowd.gameObject.scene); }
    }
    /// <summary>rain by day: closed clouds instead of the sun, haze, and drops. "look" adds it to a scene that was built before</summary>
    static void RainProfile(VolumeProfile p)
    {
        var sky = Part<HDRISky>(p); Is(sky.hdriSky, AssetDatabase.LoadAssetAtPath<Cubemap>(Root + "/Sky/T_Sky_Rain.hdr") ?? throw new Exception("the picture of the sky is missing: Sky/T_Sky_Rain.hdr")); Is(sky.skyIntensityMode, SkyIntensityMode.Multiplier); Is(sky.multiplier, 9000 / 4.67f); Is(sky.rotation, 40); Is(Part<WhiteBalance>(p).temperature, -4); Is(Part<ColorAdjustments>(p).contrast, 20); Is(Part<ColorAdjustments>(p).saturation, -6);
        var f = Part<Fog>(p); Is(f.meanFreePath, 420); Is(f.maximumHeight, 160); Is(f.albedo, new Color(.93f, .96f, 1)); Is(Part<Exposure>(p).compensation, .65f);
    }
    static void Shower(ShibuyaCity c)
    {
        var file = Made + "/Rain.asset"; var p = AssetDatabase.LoadAssetAtPath<VolumeProfile>(file); if (!p) { p = ScriptableObject.CreateInstance<VolumeProfile>(); AssetDatabase.CreateAsset(p, file); } RainProfile(p); if (!c.wet) { c.wet = new GameObject("Rain").AddComponent<Volume>(); c.wet.transform.SetParent(c.day.transform.parent); c.wet.isGlobal = true; c.wet.priority = 1.5f; c.wet.weight = 0; } c.wet.sharedProfile = p;
        var path = Made + "/Materials/Rain_Drop.mat"; var m = AssetDatabase.LoadAssetAtPath<Material>(path); if (!m) AssetDatabase.CreateAsset(m = new Material(UnityEngine.Shader.Find("HDRP/Unlit")), path); var soft = AssetDatabase.LoadAssetAtPath<Texture2D>(Made + "/Drop.asset"); if (!soft) { soft = new Texture2D(8, 64, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Clamp }; for (int y = 0; y < 64; y++) for (int x = 0; x < 8; x++) soft.SetPixel(x, y, new Color(1, 1, 1, Mathf.Sin((x + .5f) / 8 * Mathf.PI) * Mathf.Pow(Mathf.Sin((y + .5f) / 64 * Mathf.PI), .7f))); soft.Apply(true); AssetDatabase.CreateAsset(soft, Made + "/Drop.asset"); } m.SetTexture("_UnlitColorMap", soft); m.SetColor("_UnlitColor", new Color(.82f, .86f, .9f, .34f)); m.SetFloat("_DoubleSidedEnable", 1); HDMaterial.SetSurfaceType(m, true); HDMaterial.ValidateMaterial(m); EditorUtility.SetDirty(m); c.drop = m;
    }
    static void NightProfile(VolumeProfile p)
    {
        var v = Part<VisualEnvironment>(p); Is(v.skyType, (int)SkyType.Gradient); Is(v.skyAmbientMode, SkyAmbientMode.Dynamic); var sky = Part<GradientSky>(p); Is(sky.top, new Color(.010f, .014f, .030f)); Is(sky.middle, new Color(.085f, .070f, .080f)); Is(sky.bottom, new Color(.05f, .045f, .045f)); Is(sky.gradientDiffusion, 3); Is(sky.skyIntensityMode, SkyIntensityMode.Exposure); Is(sky.exposure, 2.5f); var f = Part<Fog>(p); Is(f.enabled, true); Is(f.meanFreePath, 500); Is(f.baseHeight, 0); Is(f.maximumHeight, 60); Is(f.enableVolumetricFog, true); Is(f.albedo, new Color(.95f, .95f, 1)); Exposed(p, 2.5f, 9.5f, -.15f); var color = Part<ColorAdjustments>(p); Is(color.contrast, 25); Is(color.saturation, 10); Is(Part<Bloom>(p).intensity, .17f); // dark sky and deep colours beside the signs
    }

    static ShibuyaCity City() { var c = UnityEngine.Object.FindAnyObjectByType<ShibuyaCity>(); if (c) return c; if (!File.Exists(SceneFile)) throw new Exception("run build center first"); EditorSceneManager.OpenScene(SceneFile); return UnityEngine.Object.FindAnyObjectByType<ShibuyaCity>(); }
    static void Time(string when, bool rain) { if (when != "day" && when != "night") throw new Exception("time day or time night"); var c = City(); c.Set(when == "night", rain); EditorUtility.SetDirty(c); EditorSceneManager.MarkSceneDirty(c.gameObject.scene); EditorSceneManager.SaveScene(c.gameObject.scene); }

    /// <summary>Light that bounces: probes every metre near walls, and how much sky each of them sees. Uses the graphics card.</summary>
    static IEnumerator Light(bool quick, bool[] times)
    {
        ShibuyaTouch.Clear();
        var c = City(); var scene = c.gameObject.scene; var file = Made + "/Probes.asset"; var set = AssetDatabase.LoadAssetAtPath<ProbeVolumeBakingSet>(file);
        if (!set) { set = ScriptableObject.CreateInstance<ProbeVolumeBakingSet>(); typeof(ProbeVolumeBakingSet).GetMethod("SetDefaults", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public)?.Invoke(set, null); AssetDatabase.CreateAsset(set, file); }
        set.minDistanceBetweenProbes = quick ? 3 : 1; set.simplificationLevels = 3; set.skyOcclusion = true; set.skyOcclusionBakingSamples = quick ? 64 : 512; set.TryAddScene(AssetDatabase.AssetPathToGUID(scene.path)); EditorUtility.SetDirty(set); var first = NewCamera("Start"); first.gameObject.hideFlags = HideFlags.DontSave; var small = new RenderTexture(64, 64, 24); first.targetTexture = small; first.Render(); yield return null; first.targetTexture = null; UnityEngine.Object.DestroyImmediate(first.gameObject); UnityEngine.Object.DestroyImmediate(small); // the probe system starts with the first picture
        ProbeReferenceVolume.instance.SetActiveBakingSet(set);
        if (times.Length > 1 || quick) // light of another layout must go first, otherwise Unity bakes nothing at all, says so in one warning only and reports success
        { var clear = typeof(AdaptiveProbeVolumes).GetMethod("Clear", System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public, null, Type.EmptyTypes, null) ?? throw new Exception("the old light cannot be cleared"); clear.Invoke(null, null); foreach (var f in Directory.GetFiles(Made, "Probes*.bytes")) AssetDatabase.DeleteAsset(f.Replace('\\', '/')); }
        var settings = new LightingSettings { name = "Shibuya", bakedGI = true, lightmapper = LightingSettings.Lightmapper.ProgressiveGPU, mixedBakeMode = MixedLightingMode.IndirectOnly, lightmapMaxSize = 256, /* size of the colour and light pictures that the baker takes of every object: 1024 needed 11.6 GB */ indirectSampleCount = quick ? 32 : 256, environmentSampleCount = quick ? 32 : 256, maxBounces = 3 }; 
#pragma warning disable 618 // the old realtime method must stay off as long as the setting exists
        settings.realtimeGI = false;
#pragma warning restore 618
        AssetDatabase.CreateAsset(settings, Made + "/Baking.lighting"); Lightmapping.lightingSettings = settings; bool was = c.night, wet = c.rain; c.baked = false;
        foreach (bool night in times) // two sets of probes: sunlight that bounces by day must not stay at night
        {
            string name = night ? "Night" : "Day"; set.TryAddScenario(name); ProbeReferenceVolume.instance.lightingScenario = name; if (ProbeReferenceVolume.instance.lightingScenario != name) throw new Exception("the light cannot be stored as " + name); c.Set(night, false); foreach (var s in c.shops) foreach (var l in s.lights) l.gameObject.SetActive(true); AssetDatabase.SaveAssets(); yield return null; double t = EditorApplication.timeSinceStartup; var start = DateTime.UtcNow; var said = new List<string>(); void Hear(string s, string _, LogType kind) { if (kind != LogType.Log && said.Count < 12) said.Add(s.Split('\n')[0]); } Application.logMessageReceived += Hear;
            if (Application.isBatchMode) { if (!Lightmapping.Bake()) throw new Exception("baking failed, see the Unity log"); }
            else { if (!Lightmapping.BakeAsync()) throw new Exception("baking did not start, see the Unity log"); while (Lightmapping.isRunning) { EditorUtility.DisplayProgressBar("Shibuya", "light: " + name, Lightmapping.buildProgress); yield return null; } EditorUtility.ClearProgressBar(); }
            Application.logMessageReceived -= Hear; Log($"light {name}: {EditorApplication.timeSinceStartup - t:0} s, {Stored(name, start)}{(said.Count > 0 ? "\n    Unity says: " + string.Join("\n    ", said) : "")}"); if (problem) { problem = false; throw new Exception("the baked light is not there"); }
        }
        c.baked = true; c.Set(was, wet); EditorUtility.SetDirty(c); EditorSceneManager.MarkSceneDirty(scene); EditorSceneManager.SaveScene(scene);
    }

    /// <summary>Unity reports success even when no light was stored, so look into the file: 128 bricks of 64 probes, first red, green, blue and one more value, all with 16 bits</summary>
    static bool problem;
    static string Stored(string name, DateTime since)
    {
        var file = $"{Made}/Probes-{name}.CellData.bytes"; if (!File.Exists(file)) return "NOTHING WAS STORED"; bool old = File.GetLastWriteTimeUtc(file) < since; var d = File.ReadAllBytes(file); var light = new List<float>(); long all = 0; const int half = 65536;
        for (int c = 0; c + half * 2 <= d.Length; c += half * 2) for (int i = 0; i < half; i += 8 * 7) { float r = Mathf.HalfToFloat(BitConverter.ToUInt16(d, c + i / 8 * 8)), g = Mathf.HalfToFloat(BitConverter.ToUInt16(d, c + i / 8 * 8 + 2)); all++; if (r + g > 1e-4f) light.Add(g); } light.Sort();
        if (old || light.Count < all / 20) problem = true; return $"{(old ? "THE FILE IS OLD, nothing new was stored; " : "")}{light.Count * 100f / Mathf.Max(1, all):0} % of the probes have light{(light.Count > 0 ? $", middle {light[light.Count / 2]:0.00}, bright {light[light.Count * 95 / 100]:0.0}" : "")}";
    }

    // ---- pictures
    static (V3 eye, V3 look) View(string name, ShibuyaCity c)
    {
        if (name.StartsWith("shop:")) { var s = ShibuyaData.Load<ShibuyaData.City>("center").shops.Where(x => x.name == name.Substring(5)).OrderByDescending(x => x.depth * x.width).FirstOrDefault() ?? throw new Exception("no such shop: " + string.Join(" ", c.shops.Select(x => x.name).Distinct())); V3 at = ShibuyaData.V(s.at), into = ShibuyaData.V(s.into); return (at + into * .5f + V3.up * 1.55f, at + into * 6 + V3.up * 1.1f); }
        if (name.StartsWith("at:")) { var v = name.Substring(3).Split(',').Select(x => float.Parse(x, System.Globalization.CultureInfo.InvariantCulture)).ToArray(); return (new V3(v[0], v[1], v[2]), new V3(v[3], v[4], v[5])); }
        if (name.StartsWith("faces:") || name.StartsWith("bodies:")) return (new V3(-38.8f, 1.52f, 38.6f), new V3(-68.2f, name[0] == 'f' ? 1.45f : -4, 62.4f)); if (name.StartsWith("cars:")) return (new V3(-17, 1.7f, -1), new V3(6, 1, -6)); switch (name) { case "gate": return (new V3(-20.5f, 1.7f, 14.5f), new V3(-40, 3.4f, 38)); case "street": return (new V3(-38.8f, 1.65f, 38.6f), new V3(-68.2f, 2.6f, 62.4f)); case "plaza": return (new V3(-3, 1.65f, -6), new V3(-24, 6, 20)); case "crossing": return (new V3(-11.3f, 1.65f, 9.7f), new V3(8, 1.7f, -8)); case "road": return (new V3(-35.5f, 1.6f, 14), new V3(-52, .9f, 4)); case "above": return (new V3(40, 48, -40), new V3(-30, 0, 25)); default: throw new Exception("views: gate street plaza crossing road above faces:<n> bodies:<n> shop:<name> at:x,y,z,x,y,z"); }
    }
    static IEnumerator Pictures(string[] names)
    {
        var c = City(); if (names.Length == 0) names = new[] { "gate", "street", "plaza", "above", "shop:konbini" }; var cam = NewCamera("Shibuya picture"); cam.gameObject.hideFlags = HideFlags.DontSave; cam.enabled = false; cam.allowDynamicResolution = false; bool slow = ShaderUtil.allowAsyncCompilation; ShaderUtil.allowAsyncCompilation = false; var best = AssetDatabase.LoadAssetAtPath<HDRenderPipelineAsset>(Asset); bool large = best && best.currentPlatformRenderPipelineSettings.dynamicResolutionSettings.forceResolution; /* quality photo: as large as the screen */ int wide = large ? 2560 : 1920, high = large ? 1440 : 1080; var rt = new RenderTexture(wide, high, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB); cam.targetTexture = rt; var quick = new GameObject("Quick exposure") { hideFlags = HideFlags.DontSave }.AddComponent<Volume>(); quick.isGlobal = true; quick.priority = 100; quick.profile = ScriptableObject.CreateInstance<VolumeProfile>(); Is(quick.profile.Add<Exposure>().adaptationMode, AdaptationMode.Fixed); Leave(quick.profile, c); Try(quick.profile);
        var crowd = UnityEngine.Object.FindAnyObjectByType<ShibuyaCrowd>(); var traffic = UnityEngine.Object.FindAnyObjectByType<ShibuyaTraffic>();
        try
        {
            foreach (var full in names)
            {
                var name = full.Split('@')[0]; float clock = full.Contains('@') ? float.Parse(full.Split('@')[1], System.Globalization.CultureInfo.InvariantCulture) : 57; // second of the signals: everybody walks from 52 to 75
                var (eye, look) = View(name, c); cam.transform.position = eye; cam.transform.LookAt(look); cam.GetComponent<HDAdditionalCameraData>().hasPersistentHistory = true; c.Apply(); c.Around(eye); ShibuyaSignals.time = clock; bool row = name.StartsWith("faces:") || name.StartsWith("bodies:");
                if (traffic && name.StartsWith("cars:")) { eye = new V3(-17, 1.7f, -1); look = new V3(6, 1, -6); cam.transform.position = eye; cam.transform.LookAt(look); var ahead = (look - eye); ahead.y = 0; ahead.Normalize(); var side = V3.Cross(V3.up, ahead); traffic.Row(int.Parse(name.Substring(5)), new V3(eye.x, .02f, eye.z) + ahead * 15 - side * 11, side, Mathf.Atan2(-ahead.x, -ahead.z) + .5f, eye); }
                else if (crowd && row) { var side = V3.Cross(V3.up, look - eye).normalized; bool close = name[0] == 'f'; crowd.Row(int.Parse(name.Substring(name.IndexOf(':') + 1)), close ? 5 : 7, new V3(eye.x, .03f, eye.z) + new V3(look.x - eye.x, 0, look.z - eye.z).normalized * (close ? 1.05f : 2.9f), side * (close ? .42f : .72f), Mathf.Atan2(eye.x - look.x, eye.z - look.z), eye); }
                else { bool walk = crowd && !without.Contains("people"), drive = traffic && !without.Contains("cars"); if (walk) crowd.Fill(eye, look - eye); if (drive) traffic.Fill(eye); if (drive && c.train) c.train.Fill(eye, true); for (int i = 0; i < 180; i++) { ShibuyaSignals.Step(1 / 30f); if (walk) crowd.Step(1 / 30f, eye, look - eye); if (drive) traffic.Step(1 / 30f, eye); } } ShibuyaSignals.Step(0);
                if (without.Contains("street")) foreach (var l in c.lamps) l.gameObject.SetActive(false); if (without.Contains("beams") && traffic) foreach (var l in traffic.GetComponentsInChildren<Light>()) l.enabled = false; if (without.Contains("moon")) c.sun.enabled = false; if (without.Contains("lamps")) foreach (var s in c.shops) foreach (var l in s.lights) l.enabled = false; if (without.Contains("probes")) foreach (var q in UnityEngine.Object.FindObjectsByType<HDAdditionalReflectionData>()) ShibuyaCity.Use(q, false);
                for (int i = 0; i < 90; i++) { c.Refresh(); cam.Render(); EditorApplication.QueuePlayerLoopUpdate(); yield return null; /* one picture per frame, otherwise the graphics memory is not given back */ }
                RenderTexture.active = rt; var t = new Texture2D(wide, high, TextureFormat.RGB24, false); t.ReadPixels(new Rect(0, 0, wide, high), 0, 0); t.Apply(); RenderTexture.active = null; var file = $"{Work}/{(tries.Length > 0 ? tries[0] + "_" : "")}{string.Concat(without.Select(x => "no-" + x + "_"))}{full.Replace(':', '_').Replace(',', '_')}_{(c.night ? "night" : "day")}{(c.rain ? "_rain" : "")}.png"; File.WriteAllBytes(file, t.EncodeToPNG()); var px = t.GetPixels32(); double mean = px.Where((_, i) => i % 97 == 0).Average(x => (x.r + x.g + x.b) / 3.0); int pink = px.Where((_, i) => i % 97 == 0).Count(x => x.r > 240 && x.g < 40 && x.b > 240); UnityEngine.Object.DestroyImmediate(t); Log($"picture {file}, brightness {mean:0} of 255{(pink > 200 ? ", PINK: a shader does not work" : "")}{(mean < 4 ? ", BLACK" : "")}"); if (crowd && crowd.people.Ready && crowd.people.Loose() is var loose && loose != "") Log("fingers out of place: " + loose);
            }
        }
        finally { if (crowd) crowd.Empty(); if (traffic) traffic.Empty(); if (c.train) c.train.Empty(); ShaderUtil.allowAsyncCompilation = slow; cam.targetTexture = null; UnityEngine.Object.DestroyImmediate(cam.gameObject); UnityEngine.Object.DestroyImmediate(quick.gameObject); rt.Release(); UnityEngine.Object.DestroyImmediate(rt); }
    }

    /// <summary>Draws the surroundings of every shop and road once by day and once by night and keeps them, so that nothing has to be drawn while walking. Compares them with the baked light: both describe the same light and should agree.</summary>
    static IEnumerator Reflections(int most)
    {
        ShibuyaTouch.Clear();
        var c = City(); bool was = c.night, rain = c.rain; var dir = Made + "/Reflections"; if (!AssetDatabase.IsValidFolder(dir)) AssetDatabase.CreateFolder(Made, "Reflections"); var cam = NewCamera("Shibuya reflections"); cam.gameObject.hideFlags = HideFlags.DontSave; cam.enabled = false; cam.allowDynamicResolution = false; cam.nearClipPlane = .05f; bool slow = ShaderUtil.allowAsyncCompilation; ShaderUtil.allowAsyncCompilation = false; var rt = new RenderTexture(64, 64, 24, RenderTextureFormat.ARGBHalf); cam.targetTexture = rt; var hd = cam.GetComponent<HDAdditionalCameraData>();
        var vol = new GameObject("Fixed exposure") { hideFlags = HideFlags.DontSave }.AddComponent<Volume>(); vol.isGlobal = true; vol.priority = 100; vol.weight = 0; vol.profile = ScriptableObject.CreateInstance<VolumeProfile>(); var e = vol.profile.Add<Exposure>(); Is(e.mode, ExposureMode.Fixed); Is(e.fixedExposure, 0); Is(e.compensation, 0); Is(vol.profile.Add<IndirectLightingController>().reflectionProbeIntensityMultiplier, 0); Is(vol.profile.Add<Fog>().enabled, false); Is(vol.profile.Add<ScreenSpaceAmbientOcclusion>().intensity, 0); Is(vol.profile.Add<ScreenSpaceReflection>().enabled, false); Is(vol.profile.Add<GlobalIllumination>().enable, false);
        var ball = GameObject.CreatePrimitive(PrimitiveType.Sphere); ball.hideFlags = HideFlags.DontSave; ball.layer = 28; ball.transform.localScale = V3.one * .2f; var white = new Material(UnityEngine.Shader.Find("HDRP/Lit")) { hideFlags = HideFlags.DontSave }; white.SetColor("_BaseColor", Color.white); white.SetFloat("_Smoothness", 0); ball.GetComponent<MeshRenderer>().sharedMaterial = white; ball.SetActive(false); var axes = new[] { V3.up, V3.down, V3.right, V3.left, V3.forward, V3.back };
        IEnumerator Frames(int n) { for (int i = 0; i < n; i++) { cam.Render(); EditorApplication.QueuePlayerLoopUpdate(); yield return null; } }
        try
        {
            c.live = true; int done = 0, all = c.probes.Length + c.shops.Length; var pictures = new[] { new Cubemap[all], new Cubemap[all], new Cubemap[c.probes.Length] };
            for (int sort = 0; sort < 3; sort++) // day, night, rain by day (streets only)
            {
                bool night = sort == 1; if (sort == 2 && !c.wet) break; var when = sort == 0 ? "day" : sort == 1 ? "night" : "rain"; c.Set(night, sort == 2); foreach (var s in c.shops) foreach (var l in s.lights) if (l) l.gameObject.SetActive(true); var text = new System.Text.StringBuilder(); for (var go = Frames(40); go.MoveNext();) yield return go.Current;
                for (int i = 0; i < Mathf.Min(pictures[sort].Length, most); i++)
                {
                    bool road = i < c.probes.Length; var s = road ? null : c.shops[i - c.probes.Length]; var p = road ? c.probes[i] : s.probe; if (!p) continue; bool open = s != null && s.stock && s.stock.Open; if (s != null && s.stock && !open) s.stock.Show(true); if (s != null) foreach (var l in s.lights) l.GetComponent<HDAdditionalLightData>().RequestShadowMapRendering(); ShibuyaCity.Use(p, true); if (!road) Roof(p); cam.transform.SetPositionAndRotation(p.transform.position, p.transform.rotation); cam.cullingMask = ~(1 << ShibuyaPeople.Moving); for (var go = Frames(3); go.MoveNext();) yield return go.Current;
                    p.RequestRenderNextUpdate(); for (var go = Frames(2); go.MoveNext();) yield return go.Current; var seen = p.realtimeTexture; if (!seen) { Debug.LogWarning("no reflection " + p.name); continue; } int w = seen.width; var cube = new Cubemap(w, TextureFormat.RGBAHalf, true) { name = $"{when}_{i:000}", filterMode = FilterMode.Trilinear }; var sum = new V3[6]; V3 mean = default; float space = 0;
                    for (int f = 0; f < 6; f++)
                    {
                        var ask = AsyncGPUReadback.Request(seen, 0, 0, w, 0, w, f, 1, TextureFormat.RGBAHalf); ask.WaitForCompletion(); if (ask.hasError) throw new Exception("the graphics card does not give the picture back"); var d = ask.GetData<ushort>(); cube.SetPixelData(d, 0, (CubemapFace)f);
                        for (int y = 0; y < w; y += 2) for (int x = 0; x < w; x += 2) { float u = (x + 1f) / w * 2 - 1, v = (y + 1f) / w * 2 - 1, r2 = 1 + u * u + v * v, sr = 1 / (r2 * Mathf.Sqrt(r2)); var n = (f switch { 0 => new V3(1, -v, -u), 1 => new V3(-1, -v, u), 2 => new V3(u, 1, v), 3 => new V3(u, -1, -v), 4 => new V3(u, -v, 1), _ => new V3(-u, -v, -1) }).normalized; int k = (y * w + x) * 4; var q = new V3(Mathf.HalfToFloat(d[k]), Mathf.HalfToFloat(d[k + 1]), Mathf.HalfToFloat(d[k + 2])); mean += q * sr; space += sr; for (int a = 0; a < 6; a++) sum[a] += q * (sr * Mathf.Max(0, V3.Dot(n, axes[a]))); }
                    }
                    cube.Apply(true); EditorUtility.CompressCubemapTexture(cube, TextureFormat.BC6H, UnityEditor.TextureCompressionQuality.Normal); var file = $"{dir}/{cube.name}.asset"; AssetDatabase.CreateAsset(cube, file); pictures[sort][i] = cube; if (s != null && s.stock && !open) s.stock.Show(false); if (!road) ShibuyaCity.Use(p, false);
                    if (road || i % 40 == 0) // the same light as the baked probes know it: a white ball that nothing else shines on
                    {
                        float Grey(V3 q) => q.x * .2126f + q.y * .7152f + q.z * .0722f; float scale = 4 * Mathf.PI / space / Mathf.PI; var lights = UnityEngine.Object.FindObjectsByType<Light>().Where(l => l.enabled && l.gameObject.activeInHierarchy).ToArray(); foreach (var l in lights) l.enabled = false; vol.weight = 1; ball.SetActive(true); ball.transform.position = p.transform.position; cam.cullingMask = 1 << 28; var baked = new float[6];
                        for (int a = 0; a < 6; a++) { cam.transform.position = ball.transform.position + axes[a] * .32f; cam.transform.rotation = Quaternion.LookRotation(-axes[a], Mathf.Abs(axes[a].y) > .5f ? V3.forward : V3.up); hd.hasPersistentHistory = false; hd.customRenderingSettings = true; hd.renderingPathCustomFrameSettings.SetEnabled(FrameSettingsField.Postprocess, false); hd.renderingPathCustomFrameSettingsOverrideMask.mask[(uint)FrameSettingsField.Postprocess] = true; for (var go = Frames(3); go.MoveNext();) yield return go.Current; var back = AsyncGPUReadback.Request(rt, 0, 30, 4, 30, 4, 0, 1, TextureFormat.RGBAFloat); back.WaitForCompletion(); V3 m = default; foreach (var q in back.GetData<Vector4>()) m += (V3)q / 16; baked[a] = Grey(m) * 1.2f; }
                        hd.renderingPathCustomFrameSettings.SetEnabled(FrameSettingsField.Postprocess, true); hd.hasPersistentHistory = true; ball.SetActive(false); vol.weight = 0; foreach (var l in lights) if (l) l.enabled = true;
                        text.Append($"\n    {(road ? p.name : s.name)}: mean {Grey(mean) / space:0.0}; up down right left ahead back, seen {string.Join(" ", sum.Select(q => (Grey(q) * scale).ToString("0.0")))}, baked {string.Join(" ", baked.Select(q => q.ToString("0.0")))}");
                    }
                    if (++done % 20 == 0) { EditorUtility.DisplayProgressBar("Shibuya", "reflections", done / 2f / all); Resources.UnloadUnusedAssets(); }
                }
                Log($"reflections {when}, in candela per square metre:{text}");
            }
            if (most >= all) { int r = c.probes.Length; c.byDay = pictures[0].Take(r).ToArray(); c.byNight = pictures[1].Take(r).ToArray(); c.byRain = pictures[2]; for (int i = 0; i < c.shops.Length; i++) { c.shops[i].byDay = pictures[0][r + i]; c.shops[i].byNight = pictures[1][r + i]; } }
        }
        finally { c.live = false; c.Set(was, rain); EditorUtility.ClearProgressBar(); ShaderUtil.allowAsyncCompilation = slow; cam.targetTexture = null; UnityEngine.Object.DestroyImmediate(cam.gameObject); UnityEngine.Object.DestroyImmediate(vol.gameObject); UnityEngine.Object.DestroyImmediate(ball); rt.Release(); UnityEngine.Object.DestroyImmediate(rt); }
        EditorUtility.SetDirty(c); EditorSceneManager.MarkSceneDirty(c.gameObject.scene); EditorSceneManager.SaveScene(c.gameObject.scene); AssetDatabase.SaveAssets(); long size = Directory.GetFiles(dir, "*.asset").Sum(f => new FileInfo(f).Length); Log($"reflections: {size >> 20} MB");
    }

    static string[] tries = new string[0]; // other values of the look for the next pictures: try soft Tonemapping.mode=Neutral Bloom.intensity=.1
    static void Try(VolumeProfile p)
    {
        foreach (var s in tries.Where(x => x.Contains('=')))
        {
            var part = s.Split('.', 2); var pair = part[1].Split('=', 2); var type = TypeCache.GetTypesDerivedFrom<VolumeComponent>().FirstOrDefault(t => t.Name == part[0]) ?? throw new Exception("no such effect: " + part[0]); if (!p.TryGet(type, out VolumeComponent c)) c = p.Add(type);
            var value = (type.GetField(pair[0])?.GetValue(c) ?? type.GetProperty(pair[0])?.GetValue(c)) as VolumeParameter ?? throw new Exception("no such value: " + s); var slot = value.GetType().GetProperty("value"); var kind = slot.PropertyType; var n = System.Globalization.CultureInfo.InvariantCulture; float[] F() => pair[1].Split('/').Select(x => float.Parse(x, n)).ToArray();
            slot.SetValue(value, kind.IsEnum ? Enum.Parse(kind, pair[1], true) : kind == typeof(Color) ? new Color(F()[0], F()[1], F()[2]) : kind == typeof(Vector4) ? new Vector4(F()[0], F()[1], F()[2], F()[3]) : Convert.ChangeType(pair[1], kind, n)); value.overrideState = true;
        }
    }
    static string[] without = new string[0]; // effects left out of the pictures, to see what each one does
    static void Leave(VolumeProfile p, ShibuyaCity c)
    {
        bool No(string n) => without.Contains(n); T Of<T>() where T : VolumeComponent => p.TryGet<T>(out var c0) ? c0 : p.Add<T>(); if (No("gi")) Is(Of<GlobalIllumination>().enable, false); if (No("ssr")) Is(Of<ScreenSpaceReflection>().enabled, false); if (No("fog")) Is(Of<Fog>().enabled, false); if (No("spec")) Is(Of<IndirectLightingController>().reflectionProbeIntensityMultiplier, 0); if (No("ao")) Is(Of<ScreenSpaceAmbientOcclusion>().intensity, 0); if (No("clouds")) Is(Of<VisualEnvironment>().cloudType, 0); if (No("bounce")) Is(Of<IndirectLightingController>().indirectDiffuseLightingMultiplier, 0);
        if (No("probes")) foreach (var q in UnityEngine.Object.FindObjectsByType<HDAdditionalReflectionData>()) ShibuyaCity.Use(q, false);
    }
    /// <summary>what the light baker sees of every object: colour and own light. Unity keeps these lists private, hence the reflection.</summary>
    static void Baker()
    {
        const System.Reflection.BindingFlags any = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public; var c = City(); if (!UnityEngine.LightTransport.InputExtraction.ExtractFromScene(out var given)) throw new Exception("the baker gives no answer");
        var b = given.GetType().GetProperty("bakeInput", any).GetValue(given); var type = b.GetType(); object Ask(string name, params object[] a) => type.GetMethods(any).First(m => m.Name == name && m.GetParameters().Length == a.Length).Invoke(b, a); uint Many(string name) => Convert.ToUInt32(type.GetProperty(name, any).GetValue(b)); T Field<T>(object o, string name) => (T)o.GetType().GetField(name, any).GetValue(o);
        (Vector4 mean, float max, int odd, uint w, uint h) Look(object t) { var d = Field<Vector4[]>(t, "data"); var r = Field<object>(t, "resolution"); Vector4 sum = default; float max = 0; int odd = 0, n = 0; foreach (var q in d) { if (float.IsNaN(q.x + q.y + q.z) || float.IsInfinity(q.x + q.y + q.z)) { odd++; continue; } if (q.w > 0 || q.x + q.y + q.z > 0) { sum += q; n++; } max = Mathf.Max(max, q.x, Mathf.Max(q.y, q.z)); } return (sum / Mathf.Max(n, 1), max, odd, Field<uint>(r, "width"), Field<uint>(r, "height")); }
        var names = new Dictionary<V3, string>(); foreach (var r in UnityEngine.Object.FindObjectsByType<MeshRenderer>()) names[r.transform.position] = r.name + " [" + string.Join(" ", r.sharedMaterials.Where(m => m && (m.globalIlluminationFlags & MaterialGlobalIlluminationFlags.BakedEmission) != 0).Select(m => m.name).Take(4)) + "]";
        uint count = Many("instanceCount"); var rows = new List<(float light, string text)>(); int bright = 0, strange = 0; var seen = new Dictionary<int, ((Vector4 mean, float max, int odd, uint w, uint h) own, (Vector4 mean, float max, int odd, uint w, uint h) colour)>();
        for (uint i = 0; i < count; i++)
        {
            var m = Field<Matrix4x4>(Ask("instance", i), "transform"); int k = (int)Ask("instanceToEmissiveIndex", i); if (k < 0) continue; if (!seen.TryGetValue(k, out var s)) seen[k] = s = (Look(Ask("GetEmissiveTextureData", (uint)k)), Look(Ask("GetAlbedoTextureData", (uint)k)));
            if (s.own.max > 0) bright++; if (s.own.odd + s.colour.odd > 0) strange++; V3 at = m.GetColumn(3); rows.Add((s.own.mean.x + s.own.mean.y + s.own.mean.z, $"{(names.TryGetValue(at, out var n) ? n : "?")} at {at.x:0} {at.z:0}: {s.own.w}x{s.own.h}, own light {s.own.mean.x:0.###} {s.own.mean.y:0.###} {s.own.mean.z:0.###}, most {s.own.max:0.#}, colour {s.colour.mean.x:0.00} {s.colour.mean.y:0.00} {s.colour.mean.z:0.00}, not a number {s.own.odd} {s.colour.odd}"));
        }
        Log($"baker, {(c.night ? "night" : "day")}: {count} objects, {Many("emissiveTextureCount")} pictures of light, {bright} objects shine, {strange} with values that are not numbers\n    " + string.Join("\n    ", rows.OrderByDescending(r => r.light).Take(14).Select(r => r.text)) + "\n  city:\n    " + string.Join("\n    ", rows.Where(r => r.text.Contains("Sign_") || r.text.Contains("Window")).Take(24).Select(r => r.text)));
    }
    /// <summary>probes shop:cafe or probes x,y,z: what the light probes around a place have stored. Unity keeps these lists private, hence the reflection.</summary>
    static IEnumerator Probes(string where)
    {
        const System.Reflection.BindingFlags any = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public; object Get(object o, string n) => o.GetType().GetField(n, any)?.GetValue(o) ?? o.GetType().GetProperty(n, any)?.GetValue(o); var c = City(); var cam = NewCamera("Start"); cam.gameObject.hideFlags = HideFlags.DontSave; var rt = new RenderTexture(64, 64, 24); cam.targetTexture = rt; V3 at, into = V3.forward; float deep = 4, wide = 4;
        if (where.StartsWith("shop:")) { var s = ShibuyaData.Load<ShibuyaData.City>("center").shops.Where(x => x.name == where.Substring(5)).OrderByDescending(x => x.depth * x.width).First(); into = ShibuyaData.V(s.into); at = ShibuyaData.V(s.at); deep = s.depth; wide = s.width; } else { var v = where.Split(',').Select(x => float.Parse(x, System.Globalization.CultureInfo.InvariantCulture)).ToArray(); at = new V3(v[0], v[1], v[2]) - into * 2; }
        cam.transform.position = at + V3.up * 1.6f; for (int i = 0; i < 30; i++) { cam.Render(); EditorApplication.QueuePlayerLoopUpdate(); yield return null; } cam.targetTexture = null; UnityEngine.Object.DestroyImmediate(cam.gameObject); UnityEngine.Object.DestroyImmediate(rt); var side = V3.Cross(V3.up, into); var rows = new List<(int y, int z, float x, string text)>(); var name = ProbeReferenceVolume.instance.lightingScenario; int bricks = 0;
        foreach (System.Collections.DictionaryEntry e in (System.Collections.IDictionary)Get(ProbeReferenceVolume.instance, "m_Cells"))
        {
            var d = Get(e.Value, "data"); var pos = (Unity.Collections.NativeArray<V3>)Get(d, "probePositions"); if (!pos.IsCreated) { Log("no positions stored"); yield break; } var valid = (Unity.Collections.NativeArray<float>)Get(d, "validity"); var moved = (Unity.Collections.NativeArray<V3>)Get(d, "offsetVectors"); var sky = (Unity.Collections.NativeArray<ushort>)Get(d, "skyOcclusionDataL0L1"); var sets = (System.Collections.IDictionary)Get(d, "scenarios"); var light = sets.Contains(name) ? (Unity.Collections.NativeArray<ushort>)Get(sets[name], "shL0L1RxData") : default; bricks += pos.Length / 64; var seen = new HashSet<V3>();
            for (int i = 0; i < pos.Length; i++) { var l = pos[i] - at; float z = V3.Dot(l, into), x = V3.Dot(l, side); if (z < -1.2f || z > deep + 1.2f || Mathf.Abs(x) > wide / 2 + 1.2f || pos[i].y < -.6f || pos[i].y > 3.6f || !seen.Add(pos[i])) continue; string L(Unity.Collections.NativeArray<ushort> a, int n) => !a.IsCreated || a.Length < (i + 1) * 4 ? "-" : string.Join("/", Enumerable.Range(0, n).Select(k => Mathf.HalfToFloat(a[i * 4 + k]).ToString("0.##"))); rows.Add((Mathf.RoundToInt(pos[i].y * 2), Mathf.RoundToInt(z), x, $"across {x:0.0} in {z:0.0} up {pos[i].y:0.0}: walls behind {valid[i]:0.00}, moved {(moved.IsCreated && moved.Length > i ? moved[i].ToString("0.00") : "-")}, light {L(light, 3)}, sky {L(sky, 1)}")); }
        }
        Log($"probes around {where} at {at}, {bricks} bricks loaded, {rows.Count} here, room {wide:0.0} x {deep:0.0}\n    " + string.Join("\n    ", rows.OrderBy(r => r.y).ThenBy(r => r.z).ThenBy(r => r.x).Select(r => r.text)));
    }
    /// <summary>who uses the graphics memory</summary>
    static void Memory()
    {
        long All<T>(string kind) where T : UnityEngine.Object { var l = Resources.FindObjectsOfTypeAll<T>().Select(o => (o, n: UnityEngine.Profiling.Profiler.GetRuntimeMemorySizeLong(o))).OrderByDescending(x => x.n).ToArray(); long sum = l.Sum(x => x.n); Log($"{kind}: {l.Length}, {sum / 1048576} MB\n    " + string.Join("\n    ", l.GroupBy(x => { var r = x.o as RenderTexture; return r ? $"{r.name} {r.width}x{r.height}x{r.volumeDepth} {r.graphicsFormat}{(r.useMipMap ? " mips" : "")}" : x.o.name; }).Select(g => (g.Key, n: g.Sum(x => x.n), c: g.Count())).OrderByDescending(g => g.n).Take(typeof(T) == typeof(RenderTexture) ? 24 : 6).Select(g => $"{g.n / 1048576.0:0.0} MB  {g.c}x {g.Key}"))); return sum; }
        long t = All<RenderTexture>("render textures") + All<Texture2D>("pictures") + All<Texture3D>("volumes") + All<Mesh>("meshes"); Log($"sum {t / 1048576} MB, graphics driver {UnityEngine.Profiling.Profiler.GetAllocatedMemoryForGraphicsDriver() / 1048576} MB");
    }

    static void Check()
    {
        var wrong = new List<string>(); meshFiles = null; looks = null; var models = ShibuyaData.Load<ShibuyaData.Models>("models").models; long triangles = 0;
        foreach (var m in models) { try { var mesh = MeshOf(m.name); long n = 0; for (int i = 0; i < mesh.subMeshCount; i++) n += mesh.GetIndexCount(i, 0) / 3; triangles += n; if (n != m.triangles || mesh.subMeshCount != m.slots.Length || (mesh.bounds.min - ShibuyaData.V(m.min)).magnitude > .01f) wrong.Add($"{m.name}: {n} triangles instead of {m.triangles}"); LooksOf(m.name); } catch (Exception e) { wrong.Add(e.Message); } }
        foreach (var n in new[] { Made + "/ShibuyaSurface.shader" }) { var s = AssetDatabase.LoadAssetAtPath<Shader>(n); if (!s) wrong.Add("missing " + n); else if (ShaderUtil.ShaderHasError(s)) wrong.AddRange(ShaderUtil.GetShaderMessages(s).Take(8).Select(m => $"shader {m.file}:{m.line} {m.message}")); }
        if (PlayerSettings.colorSpace != ColorSpace.Linear) wrong.Add("colour space is not linear"); if (!(GraphicsSettings.currentRenderPipeline is HDRenderPipelineAsset)) wrong.Add("HDRP is not active");
        var c = File.Exists(SceneFile) ? City() : null; string text = $"{models.Length} models, {triangles:N0} triangles, {(c ? $"{c.shops.Length} shops, {c.shops.Sum(s => s.stock.Count):N0} articles" : "no scene yet")}, DLSS on this card: {(HDDynamicResolutionPlatformCapabilities.DLSSDetected ? "yes" : "no")}\n" + (wrong.Count == 0 ? "all good\n" : $"{wrong.Count} problems\n" + string.Join("\n", wrong) + "\n"); File.WriteAllText(Work + "/check.txt", text); Log(text.Trim()); if (wrong.Count > 0) throw new Exception($"{wrong.Count} problems, see {Work}/check.txt");
    }

    /// <summary>player: the game. player dev: the same game that also records what the graphics card has to prepare (-states file) and what takes how long (-profiler-log-file file); its states go into the game</summary>
    static void Player(bool dev)
    {
        City(); Quality("play"); PlayerSettings.enableFrameTimingStats = true; PlayerSettings.meshDeformation = MeshDeformation.GPUBatched; PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow; var to = Work + (dev ? "/Dev" : "/Game"); var r = BuildPipeline.BuildPlayer(new BuildPlayerOptions { scenes = new[] { SceneFile }, locationPathName = to + "/Shibuya.exe", target = BuildTarget.StandaloneWindows64, options = dev ? BuildOptions.Development : BuildOptions.None });
        if (r.summary.result != BuildResult.Succeeded) throw new Exception($"the game was not made: {r.summary.totalErrors} errors, see the Unity log"); var states = Work + "/Shibuya.graphicsstate"; if (!dev && File.Exists(states)) File.Copy(states, to + "/Shibuya.graphicsstate", true); Log($"game: {to}/Shibuya.exe, {r.summary.totalSize / 1048576} MB{(dev || !File.Exists(states) ? "" : ", with prepared states")}");
    }

    /// <summary>slow file.raw: reads a recording of the development game and tells what the longest pictures were spent on</summary>
    static void Slow(string file)
    {
        typeof(UnityEditorInternal.ProfilerDriver).GetMethod("SetMaxFrameHistoryLength", System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public)?.Invoke(null, new object[] { 4000 }); if (!UnityEditorInternal.ProfilerDriver.LoadProfile(file, false)) throw new Exception("cannot read " + file); int a = UnityEditorInternal.ProfilerDriver.firstFrameIndex, z = UnityEditorInternal.ProfilerDriver.lastFrameIndex; var times = new List<(int f, float ms)>(); for (int f = a; f <= z; f++) using (var v = UnityEditorInternal.ProfilerDriver.GetRawFrameDataView(f, 0)) if (v.valid) times.Add((f, v.frameTimeMs));
        var text = new System.Text.StringBuilder($"{file}: pictures {a} to {z}, middle {times.OrderBy(t => t.ms).ElementAt(times.Count / 2).ms:0.0} ms"); double from = 0; using (var v = UnityEditorInternal.ProfilerDriver.GetRawFrameDataView(times[0].f, 0)) from = v.frameStartTimeMs;
        foreach (var (f, ms) in times.OrderByDescending(t => t.ms).Take(12).OrderBy(t => t.f))
            for (int th = 0; th < 80; th++)
                using (var v = UnityEditorInternal.ProfilerDriver.GetRawFrameDataView(f, th))
                {
                    if (!v.valid) break; if (th == 0) text.Append($"\n  picture {f} at {(v.frameStartTimeMs - from) / 1000:0.0} s: {ms:0} ms"); var own = new Dictionary<string, float>(); int n = v.sampleCount, at = 0;
                    float Walk() { int i = at++; float whole = v.GetSampleTimeMs(i), inner = 0; for (int c = v.GetSampleChildrenCount(i); c > 0; c--) inner += Walk(); if (i > 0) { var name = v.GetSampleName(i); own.TryGetValue(name, out var was); own[name] = was + whole - inner; } return whole; }
                    while (at < n) Walk(); var top = own.Where(o => o.Value > 2 && !o.Key.StartsWith("Idle")).OrderByDescending(o => o.Value).Take(7).Select(o => $"{o.Key} {o.Value:0.0}").ToArray(); if (top.Length > 0) text.Append($"\n      {v.threadGroupName} {v.threadName}: {string.Join(", ", top)}");
                }
        Log(text.ToString());
    }
}
