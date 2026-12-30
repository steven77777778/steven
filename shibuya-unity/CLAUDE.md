# Shibuya in Unity 6.7 (HDRP)

A walkable Shibuya with real shop interiors, people, cars, a train and sound, for one person with **no programming experience**. Answer in Traditional Chinese, short, no jargon. The goal is a realistic look; look at every picture yourself and say plainly what is not good yet.

Computer: i5-14400, 16 GB DDR4-2666, RTX 2060 6 GB, 2560x1440, Windows 11, Unity 6000.7.1f1, HDRP 17.7.0. Memory is the tightest limit: one Unity at a time, browsers closed before imports and bakes.

## State (30 December 2026)
Everything runs on that computer. Built: the heart of the city (`build heart`: 367 pieces, 165 shops, about 87,000 articles), 240 people, cars, the train, day, night and rain. Measured with `-bench` in the finished game, average / slowest 1 %:

| | frames per second | drawn at |
|---|---|---|
| day | 75 / 64 | DLSS from 67 % |
| night | 78 / 69 | 67 % |
| day, rain | 82 / 75 | 67 % |
| night, rain | 70 / 61 | 66 % |

Measured with nothing else open. With a video playing in Chrome and the moving wallpaper: 66 to 70 by day and by night, 64 to 67 at night in the rain, slowest 1 % from 51 to 63; the game before the last additions (passengers, ten more cars, food) reached the same 69 under these conditions. Look at `nvidia-smi pmon -c 1 -s u` before comparing two measurements.

Never tell a frame rate that `-bench` did not measure.

## Orders
`run.sh` starts Unity without a window, waits up to 9 minutes and prints the log; without words it goes on waiting. Close the editor first.

    bash run.sh "look; time night; pictures gate street shop:konbini"

| step | what it does |
|---|---|
| `setup` | project settings, shaders, all imports; start Unity again afterwards |
| `materials`, `people`, `cars` | materials and data of each group; needed after changes in `Shaders/` |
| `build heart` (`center`, `all`) | makes a **new** scene: `light` and `reflections` have to follow |
| `light [quick] [day or night]` | bakes bounced light, 208 s |
| `reflections` | draws and stores the surroundings of every shop and road by day, night and rain, 110 s |
| `look` | light, colours, exposure; also the number of people and cars. Cheap: 1 to 6 s |
| `time day` / `time night`, `rain` | time of day of the scene |
| `pictures <views>` | `gate street plaza crossing road above shop:<name> faces:<n> bodies:<n> cars:<0-2> at:x,y,z,x,y,z`. `@20` after a view: second of the signals (people walk from 52 to 75, at 20 they wait) |
| `try <name> Bloom.intensity=.1 ...` | other values for the next pictures only; the files begin with that name |
| `without spec gi ao fog ssr lamps ...` | leaves effects out of the next pictures |
| `player [dev]` | makes `ShibuyaWork/Game/Shibuya.exe` |
| `check baker memory probes slow deform` | for finding faults |

Pictures: `ShibuyaWork/<name>_<view>_<day or night>[_rain].png`. Log: `ShibuyaWork/log.txt`, Unity's own `ShibuyaWork/unity.log`. **Read warnings that repeat in `unity.log`**; one of them had explained wrong reflections in many shops for days.

Editor open instead: write the line to `ShibuyaWork/do.txt` and wait for `ShibuyaWork/done.txt`.

The game: `-bench <file> [-seconds n] [-day]`, `-each <file>` (every shop and street once), `-listen <file.wav>` (records 80 s of sound), `-logFile <file>`.

Files from the public repository: `bash get.sh <commit> <file> ...`, `bash people.sh <commit> [people] [textures] [nav] [cars]`, `... tidy` (puts small things of the city right, food and signs of the shops, may run twice), `... train` (after `people`: the passengers are made from them; then the step `cars`).

"No valid Unity Editor license found" or only "Unity closed": the Unity Hub has to be running, for example after a restart of the computer.

## How it fits together
- `Models/**/*.smesh`: own format, `ShibuyaImport.cs`. Metres, Y up. Texture V points **down**; the shader flips it. UV3 is the palette texel. Made by `shibuya-immersive/tools/unity/export.py`.
- `Layouts~/*.json`: where everything stands. Unity ignores the folder on purpose.
- `Generated/`: made by the steps. Do not edit. The shaders there are HDRP's own Lit with `Shaders/ShibuyaData.hlsl`, `ShibuyaPeople.hlsl`, `ShibuyaCar.hlsl` put in by `Editor/ShibuyaShaderText.cs`.
- Goods are not in the scene. `ShibuyaStock` and `ShibuyaShelves` fill the shelves within 42 m; the number of an article goes through `Renderer.SetShaderUserValue`.
- People: `ShibuyaPeople` (bodies, captured movement, Burst), `ShibuyaCrowd` (who goes where, kerbs, signals, staff), `ShibuyaCarry` (bags, phones, umbrellas), `ShibuyaTouch` (soft shade under feet and wheels). The distance to the road comes from `ground.bytes`.
- Movements are mixed joint by joint from the hips outwards (`Bend`). Mixing every bone on its own tears hands apart.
- Cars: `ShibuyaTraffic`, `ShibuyaFleet`, `ShibuyaSignals`. Train: `ShibuyaTrain`, 11 coaches, waits 18 to 42 s.
- Pictures of rice balls, sandwiches, lunch boxes, posters and signs: `tools/unity/fresh.py`, drawn here, stored in `Textures/T_Shop{Fresh,Poster,Header}_BC.jpg`; `tidy.py` makes their models. Materials are chosen by `Layouts~/models.json`, not by the names in the model: `tidy.py` keeps that list up to date.
- Sound: `ShibuyaSound`, 22 files made by `tools/unity/sound.py`.
- Windows of upper floors show a room that exists only in the shader (`WindowRoom`).
- Glow is in cd/m2 (table `Glow` in `ShibuyaSetup.cs`), lamps in lumen, sun 95,000 lux.

## Learned the hard way
- Light bake: 32-bit normals and UVs, or everything stays black. Another cell layout: clear and delete `Probes*.bytes`. `probeVolumeMemoryBudget` medium: the small one leaves parts of the city without bounced light.
- Reflections: the atlas has to hold all of one time of day (8192x4096), otherwise 35 ms per picture. At most 128 in view; switch off **both** `HDAdditionalReflectionData` and `ReflectionProbe` (`ShibuyaCity.Use`). A shop above the limit mirrors the sky: white haze, black things look white. The game filters one stored reflection per picture (`ShibuyaStored`).
- Rough surfaces mirror less than HDRP assumes (`specularOcclusion` in `ShibuyaData.hlsl` and `ShibuyaPeople.hlsl`). `MicroShadowing` reads the same value and must stay off, or the sun disappears.
- Samplers: the surface shader has its own (`sampler_trilinear_repeat_aniso8`). Borrowing the one of the colour map fails in the passes for depth and motion, which have no colour.
- A shader error during `player` is remembered in `Library`: `materials` fails until the shader changes.
- The first night picture after Unity has opened is far too bright (brightness about 144 instead of 70): it still has the light of the day. Take it again; the game is not affected.
- Unity compiles C# 9: no `ref` locals inside step functions with `yield`.
- The lamps of a shop draw their shadows once, when the goods are complete.

## Checks without Unity
In the public repository, `shibuya-immersive/tools/unity/`: `scripts/` compiles all C# against Unity's public sources (editor and `player`), `test_shader.py` compiles the shader variants with Microsoft's compiler, `check_kit.py` looks at triangles and places. Changed tools have to be in that folder, not only on the computer.

## Not good yet
- Lunch boxes and the food in restaurants are simple shapes.
- The passengers of the train do not move.
- Large office fronts look grey at night.
- Faces are fine from 1.5 m, not in close-ups.
- Only the heart of the city is built. `build all` (514 shops) was never tried in full with light and reflections.

Large new downloads or paid assets: ask first, with size and price.
