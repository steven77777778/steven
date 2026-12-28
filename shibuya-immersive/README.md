# SHIBUYA IMMERSIVE

A full-screen, Traditional Chinese, browser-based 3D walking experience built with React, TypeScript, Three.js and Sculta-generated city geometry.

## Run

```sh
npm install
npm run dev
npm run build
```

`src/App.tsx` contains the game UI. `src/engine/engine.ts` coordinates the renderer and simulation. Vite builds the application into `dist/index.html` with embedded assets.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Walk |
| Shift | Walk faster |
| Click the street, then move the mouse | Look around |
| Hold and drag the mouse | Look-around fallback |
| C | Switch first / third person |
| Mouse wheel | Third-person camera distance |
| M / F / T / G | Destinations / weather / time / graphics |
| H | Hide or restore the entire HUD |
| P | Photo mode |
| Space in photo mode | Download an interface-free PNG |
| Esc | Release the mouse / close a panel / pause |

On touch devices, drag on the left of the street to move and swipe on the right to look. The joystick appears only while touching. Two-finger camera zoom is available in third person. Settings drawers scroll independently of the street and have their own close buttons. Display elements and toolbar items can also be hidden individually in settings. Preferences are saved locally.

## Rendering

- Scanned PBR textures, surface normal detail, procedural interior mapping and weather-dependent surface response.
- ACES Filmic tone mapping, HDR rendering, restrained high-threshold bloom and exposure compensation.
- Cascaded sun shadows, atmosphere scattering, volumetric irradiance probes, environment-map lighting and a live planar wet-ground reflection.
- Optional **actual BVH geometry ray tracing** using `three-mesh-bvh`: static-world ambient occlusion and an approximate one-bounce indirect-light contribution. This supplements the rasterized renderer; it is not hardware RTX or a full path tracer. Moving people and cars retain rasterized lighting and shadows.
- GPU-instanced props, animated instanced people, distance-based pedestrian detail, locked pixel-ratio presets and selectable 30 / 60 / 120 FPS caps. A frame cap is a limit, not a guaranteed rate. Actual performance depends on device and scene complexity.

### Desktop ultra preset

Chosen by default on desktops whose browser reports a capable discrete GPU (for example an RTX 2060); it can be changed under Graphics (G).

- 2K ground and 1K wall scans on a discrete GPU (other devices load them at half or quarter size), with roughness, height, occlusion and normals stored as separate greyscale channels so compression no longer mixes them.
- Parallax occlusion mapping on ground and masonry, procedural micro detail close to the camera, 16x anisotropic filtering and a negative mip bias matched to the render scale.
- 4096 px cascaded shadow maps with contact-hardening (PCSS) penumbrae, ambient occlusion with coloured multi-bounce, half-resolution volumetric light and a 512 px environment capture.
- **Temporal super resolution** (`src/engine/tsr.ts`): sub-pixel camera jitter, per-object motion vectors for people, cars and signs, history rejection and Lanczos reconstruction, followed by contrast-adaptive sharpening. Render scales: native AA 1.0, quality 0.667, balanced 0.58, performance 0.5. An optional dynamic resolution lowers the internal scale when a frame exceeds the frame-rate budget.
- With ray tracing enabled, its result is accumulated along motion vectors instead of restarting whenever the camera moves.

This is **not NVIDIA DLSS**. DLSS needs the NVIDIA NGX runtime and a native Direct3D or Vulkan device, neither of which a web page can reach. The method here is the same family as DLSS 2 / FSR 2, but with hand-written heuristics instead of a neural network, and it runs on any WebGL 2 GPU.

If the graphics panel shows an integrated GPU (the i5-14400 has one), set the browser to "High performance" under Windows Settings > System > Display > Graphics.

The scene is a stylized real-time reconstruction, not photographic footage, a survey-grade digital twin or a native Unreal Engine application. Ambient audio is synthesized locally through Web Audio and starts only after a user gesture.

## Sculta Model Provenance

`sculta/generated/` contains 318 Sculta-Pipe modelling scripts for buildings, streets, signs, people, cars, the Hachiko statue and street furniture. `sculta/lib/engine.mjs` evaluates the source with the installed `sculta-3d` WASM library and decodes the resulting GLB solids. `src/assets/world.bin` is the compressed, runtime-ready geometry and irradiance data. The model packaging source is in `sculta/build.mjs`.

The model build expects the intermediate metric ground raster and height field produced by `tools/prep_osm.py`. Those intermediate files are not required to run the delivered application. `tools/atlas.mjs` and `tools/textures.py` document the source-art and texture-atlas preparation, `tools/surfaces.py` packs the ground and wall scans.

## Verification

```sh
npx playwright install chromium
npx playwright test
npx tsc --noEmit
npm run build
```

The interaction tests cover keyboard walking and collision clearance, touch movement and look input, first / third person, weather, time, destination changes, graphics presets individual / global UI hiding, BVH lighting, a real PNG download, and the ultra preset with super resolution and dynamic scaling. Headless tests use software WebGL and are not a mobile GPU performance benchmark.

## Sources And Licenses

- Map geometry: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- PBR scans: [Poly Haven](https://polyhaven.com/license), CC0.
- Geometry modelling: [Sculta](https://github.com/wrong-nebula/sculta), GPL-3.0-or-later. The application ships generated mesh data, not a browser-embedded Sculta binary.
- Street research: [Tokyu historical QFRONT description](https://www.tokyu.co.jp/history/chapter07_5_1/), [Shibuya Crossing](https://ja.wikipedia.org/wiki/渋谷スクランブル交差点), [QFRONT](https://ja.wikipedia.org/wiki/QFRONT), [Shibuya 109](https://en.wikipedia.org/wiki/Shibuya_109) and [Hachiko, Shibuya Library](https://www.lib.city.shibuya.tokyo.jp/shibuya/about-shibuya/hachiko/).
- UI fonts: Anton, Barlow and Noto Sans TC, SIL Open Font License. The local subsets preserve the original font metadata.
- Billboard artwork, face references and shop interiors are original generated visual assets, not representations of current real advertisements.