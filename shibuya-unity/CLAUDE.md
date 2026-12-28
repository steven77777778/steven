# Shibuya in Unity 6.7 (HDRP)

A walkable Shibuya with real shop interiors, for one person with **no programming experience**. Answer in Traditional Chinese, short, no jargon. The goal is a realistic look; show pictures at every step and say plainly what is not good yet.

Computer: i5-14400, 16 GB DDR4-2666, RTX 2060 6 GB, Windows. Memory is the tightest limit: one Unity at a time, close browsers before imports and bakes.

## State
Scripts were compiled against Unity's public sources (6000.7.1f1, HDRP 17.7.0) and the shader with DXC. **Nothing has run in a real Unity yet.** Expect to fix small things in the first run. Do not claim a frame rate before `-bench` measured it.

## Orders
All steps are words, `;` between them (see `Assets/Shibuya/Editor/Shibuya.cs`):

    setup | materials | build center|all | light | time day|night [rain] | quality play|photo | pictures [gate street plaza above shop:<name> at:x,y,z,x,y,z] | check | player | wait <s>

Editor closed (PowerShell, from the project folder; no `-quit`, no `-nographics`). Exit code 0 = good:

    $u = (Get-ChildItem "C:\Program Files\Unity\Hub\Editor\6000.7*\Editor\Unity.exe")[-1].FullName
    Start-Process $u -Wait -ArgumentList '-batchmode','-projectPath','.','-accept-apiupdate','-executeMethod','Shibuya.Batch','-do','"setup"','-logFile','ShibuyaWork\unity.log'

Only one Unity can have the project open: close the editor before a `-batchmode` run.

Editor open: write the line to `ShibuyaWork\do.txt`, wait for `ShibuyaWork\done.txt`. Results: `ShibuyaWork\log.txt`, `check.txt`, `*.png`. Look at every picture yourself before showing it.

Unity's own command line comes with the Hub: `unity editors -i`, `unity install lts`, `unity open .`, `unity doctor`. With `unity auth login` (the person signs in) and `unity pipeline install` it can also steer an open editor (`unity command`). Optional here, `do.txt` needs neither. Docs: https://docs.unity.com/en-us/unity-cli/llms.txt

## First run
1. Free disk, driver, `nvidia-smi`, page file. Unity version: any 6000.7; if it differs from `ProjectSettings/ProjectVersion.txt`, that is fine.
2. `setup` (first import, long). Start Unity again afterwards: Direct3D 12 and keyboard input need it.
3. `build center; time day; check; pictures`, then `time night; pictures`.
4. `light` (bakes day and night as two APV scenarios), pictures again.
5. `player`, then `ShibuyaWork\Game\Shibuya.exe -bench C:\...\bench.txt` (walks 80 s, writes fps by day and night).

## How it fits together
- `Models/**/*.smesh`: own format, read by `ShibuyaImport.cs`. Metres, Y up. Texture V points **down**; the shader flips it. UV3 is the palette texel. Never re-export by hand; the converter is `shibuya-immersive/tools/unity/export.py` in the repository.
- `Layouts~/*.json`: where everything stands. Unity ignores the folder on purpose.
- `Generated/`: made by `setup` out of the installed HDRP's own Lit shader. Do not edit; change `Shaders/ShibuyaData.hlsl` or `Editor/ShibuyaShaderText.cs`, then run `setup`.
- Goods are not saved in the scene. `ShibuyaStock` makes them within 42 m; the number of an article goes through `Renderer.SetShaderUserValue`.
- `_ShibuyaNight`, `_ShibuyaWet` are global shader values set by `ShibuyaCity`.
- Glow is in cd/m2 (table `Glow` in `ShibuyaSetup.cs`), lamps in lumen, sun 90,000 lux.

## Watch in the first run
- APV bake: meshes have no lightmap UVs, so bounced colour may be wrong. If indoor walls stay black after `light`, look at the albedo the baker sees first.
- `HDRenderPipelineGlobalSettings.Ensure` is called by reflection. If that fails: Window > Rendering > HDRP Wizard > Fix All.
- `-batchmode` pictures: 90 rendered frames per view for GI and reflections to settle. Grain or ghosts: raise it.
- GPU Resident Drawer and article numbers: check that packets differ in play mode as in the editor.
- Memory over 14 GB while importing: Preferences > Asset Pipeline > fewer import workers.

## Next, in this order, with pictures each time
1. Light: exposure by day and night, shop interiors, reflections in glass and wet ground.
2. Façades and ground: depth (parallax or geometry), dirt, decals, edges that are not perfectly sharp; leaves that let light through.
3. People: Japanese crowd, varied clothes, walking animation. `staff` positions are in the layouts, streets in `path`.
4. Cars of real Japanese types, traffic lights.
5. Sound, rain drops, steam, the whole city (`build all`) with loading by distance.

Large new downloads or paid assets: ask first, with size and price.
