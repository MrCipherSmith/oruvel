# Engine API notes (Babylon.js)

Facts about the Babylon.js API that were **checked in practice** while building the S1 render
spike (M0-18, M0-19, M0-20, M0-28), for the coding agent and for anyone who touches
`packages/render-babylon`. Each fact names how it was checked. Things that were only read in
the package source, or not checked at all, are listed separately at the end.

- Engine package: `@babylonjs/core` **9.40.0**, pinned exactly in
  `packages/render-babylon/package.json` and in the lockfile (REN-M1, INF-M2).
- Checked on: headless Chromium 159 with software WebGL2 (ANGLE on SwiftShader), Linux, in the
  agent sandbox. **Nothing here was checked on the target Mac, in Safari, or on a real GPU.**
- The documentation site was not reachable from the sandbox. The sources of truth were the
  type declarations and the JavaScript in `node_modules/@babylonjs/core`.

## Where the spike lives and how to run it

| Part | Place |
|---|---|
| Scene description types, generator, format notes | `packages/render-babylon/src/spike/` (`sceneDescription.ts`, `generateScene.ts`, `SCENE-FORMAT.md`) |
| Babylon.js scene | `packages/render-babylon/src/spike/` (`spikeView.ts`, `terrain.ts`, `water.ts`, `buildings.ts`, `walkers.ts`, `thinInstancer.ts`, `tintMaskPlugin.ts`, `cameraRig.ts`, `measure.ts`) |
| Kit models in the scene | `packages/render-babylon/src/spike/` (`kitGlb.ts` reader, `kitLoader.ts`, `kitShowcase.ts`), `apps/game/vite.config.ts` (publishes `assets/built/**/*.glb` under `kit/`) |
| Page, URL parameters, dev overlay | `apps/game/` (`src/main.ts`, `src/params.ts`, `src/overlay.ts`) |
| Generated scene files | `apps/game/public/spike/base.json`, `stress.json` |
| Screenshot and measurement tools | `tools/shots/src/` |

- `pnpm dev`: Vite dev server. `pnpm build`: static build in `apps/game/dist/web`.
- `pnpm --filter @rc/shots gen`: regenerate the scene files (`gen:check` verifies them).
- `pnpm shot [--repeat 3] [--scene stress] [--time 12] [--cam gx,gy,zoom,deg] [--lineup]
  [--no-build] [--url http://localhost:5173/]`: PNG files in `shots-out/`.
- `pnpm shot --kit`: close-up of the built kit models, `shots-out/kit-closeup.png`.
  `pnpm shot --kit town`: the usual view with the kit models in place of five stand-ins.
  `pnpm measure --kit`: the camera path with them. All three need `pnpm assets` first.
- `pnpm measure [--scene stress] [--mode short|full|soak] [--soak 900]`: plays the camera
  path and writes `shots-out/measure-<scene>-<mode>-software.json`. Use `pnpm -s measure` when
  only the JSON should reach standard output. On the target Mac add
  `--gpu --headed --channel chrome` (not tried yet), or open the page with `?debug=1&run=full` and use
  the "Save" link it shows at the end.
- Page parameters are listed at the top of `apps/game/src/params.ts`. The page exposes
  `window.__spike` (`ready`, `error`, `loadMs`, `stats`, `info`, `result`) for automation.
- Playwright is not a dependency of the repository. The tools load the machine's global
  install; CI needs the same, or a decision to add it.

## Imports and bundling

- Use deep imports with the file name, for example
  `import { Engine } from "@babylonjs/core/Engines/engine.js"`. Never import from
  `@babylonjs/core` itself (the barrel). The package has no `exports` map, so every file path
  under it resolves; TypeScript (`moduleResolution: Bundler`) and Vite both accept the `.js`
  suffix.
- 9.x splits many modules into `name.pure.js` (no side effects) and `name.js` (re-exports the
  pure part and registers it). Import the plain `name.js` unless you know the registration is
  not needed.
- Features that patch a prototype need their module imported once for the side effect. Used
  here: `import "@babylonjs/core/Meshes/thinInstanceMesh.js"` (all `thinInstance*` members of
  `Mesh`). The spike always imports it; what happens without it was not tried.
- `StandardMaterial` loads its shader code with a dynamic `import()`. Vite turns that into
  separate chunks (GLSL and WGSL variants; only the one for the active engine is fetched).
  Consequence: the first frame cannot be drawn synchronously. Wait for
  `scene.whenReadyAsync(true)` before the first `scene.render()` that matters (screenshots,
  load-time measurement).
- Build result of the spike page (Vite 8, minified): main chunk 1,303 kB (314 kB gzip), plus
  lazy shader chunks of about 30 to 120 kB each. Texture-loader chunks (dds, ktx, env, exr,
  hdr, basis, tga, ies) are emitted but never requested by the spike.
- Modules used by the spike, all confirmed to exist and to work with deep imports:
  `Engines/engine`, `Engines/constants`, `Engines/shaderStore`, `scene`,
  `Cameras/arcRotateCamera`, `Cameras/camera`, `Lights/directionalLight`,
  `Lights/hemisphericLight`, `Materials/standardMaterial`, `Materials/shaderMaterial`,
  `Materials/Textures/rawTexture`, `Maths/math.vector`, `Maths/math.color`, `Meshes/mesh`,
  `Meshes/mesh.vertexData`, `Meshes/thinInstanceMesh`, `Buffers/buffer`, `Bones/skeleton`,
  `Bones/bone`, `BakedVertexAnimation/bakedVertexAnimationManager`,
  `BakedVertexAnimation/vertexAnimationBaker`, `Instrumentation/sceneInstrumentation`,
  `Materials/materialPluginBase`.

## Engine and scene set-up

- `new Engine(canvas, antialias, options, adaptToDeviceRatio)`. The spike passes
  `(canvas, true, { stencil: false, alpha: false, powerPreference: "high-performance" }, false)`
  and sets the resolution itself: `engine.setHardwareScalingLevel(1 / pixelRatio)` where
  `pixelRatio = min(devicePixelRatio, cap)` (REN-M12). With ratio 1 and a 1280x720 canvas,
  `engine.getRenderWidth()` and `getRenderHeight()` report 1280 and 720.
- `engine.resize()` must be called when the canvas size changes; the orthographic bounds must
  then be recomputed from the new aspect ratio (the camera does not do it).
- `engine.webGLVersion` is 2 and `engine.extractDriverInfo()` returns the renderer string
  (useful in measurement files).
- `Engine.Version` is the version string ("9.40.0").
- The spike calls `scene.detachControl()` and sets `scene.skipPointerMovePicking = true` right
  after creating the scene, because the game never uses engine picking (REN-M8, REN-X2) and
  owns all input. With this set-up the page ran with pointer, wheel and key input and no
  engine error, without importing the ray or picking modules.
- Coordinates: Babylon is left-handed with y up. The spike maps the grid as x = east (gx),
  y = up, z = north (gy).
- Matrices are stored row-major for row vectors (`v' = v * M`): the translation is in
  elements 12, 13, 14. A turn around y by angle a that takes north (+z) towards east (+x) is
  `m[0] = cos a, m[2] = -sin a, m[8] = sin a, m[10] = cos a`. `Matrix.RotationX/Y/Z` follow the
  usual formulas, and in a product the **leftmost** factor is applied first.
- Front faces: a triangle (a, b, c) is front-facing when the plain cross product
  `(b - a) x (c - a)` points **against** the outward normal. Meshes built in code must be
  wound that way (`buildSoup(parts, true)`), otherwise back-face culling removes them.

## Camera (REN-M3)

- `ArcRotateCamera(name, alpha, beta, radius, target, scene)` with
  `camera.mode = Camera.ORTHOGRAPHIC_CAMERA` works as planned. The camera sits at
  `target + radius * (cos(alpha) sin(beta), cos(beta), sin(alpha) sin(beta))`: `beta` is the
  angle from straight down, `alpha` the compass angle of the camera seen from the target
  (from east towards north).
- Zoom is set through `orthoTop`, `orthoBottom`, `orthoLeft`, `orthoRight` (bottom and left
  negative). `radius` does not change the picture in this mode, only the clip range; the spike
  uses radius 400, `minZ` 1, `maxZ` 1000.
- `camera.inputs.clear()` removes all built-in inputs; `attachControl` is never called. The
  project's own input (`CameraInput` in `spike/cameraRig.ts`) listens to DOM pointer, wheel
  and key events. Writing `camera.alpha`, `camera.beta`, `camera.radius` and
  `camera.target.copyFromFloats(...)` every frame is enough; the view updates without any
  other call.
- Screen axes on the ground for panning: with `f = (-cos alpha, -sin alpha)` (the horizontal
  view direction in x, z), screen-right is `(f.z, -f.x)` and screen-up is `f` stretched by
  `1 / cos(beta)`. Checked with key and drag input in the browser.
- The scroll setting (`?scroll=zoom` or `?scroll=pan`) was checked with synthetic wheel
  events. The input treats a `wheel` event with `ctrlKey` as a pinch (the browser convention
  for trackpads); that was **not** checked on a real trackpad.

## Thin instances (REN-M4, REN-M5, REN-M6)

- `mesh.thinInstanceSetBuffer("matrix", float32Array, 16, staticBuffer)` hands a
  project-owned array to the engine without copying it. Later writes go into the same array,
  followed by `mesh.thinInstanceBufferUpdated("matrix")`.
- **Pitfall:** `thinInstanceSetBuffer("matrix", ...)` sets `thinInstanceCount` to the full
  capacity of the buffer. Set `mesh.thinInstanceCount = used` right after it. The count setter
  silently ignores a value larger than the buffer capacity.
- **Pitfall:** the same call refreshes the bounds immediately unless
  `mesh.doNotSyncBoundingInfo = true`. The spike sets that flag and calls
  `mesh.thinInstanceRefreshBoundingInfo(true)` itself after structural changes.
- Use `staticBuffer = false` for anything that changes: a static buffer is not updatable.
- With a pre-sized buffer and a smaller count only `count` instances are drawn and counted.
  Checked: the triangle counter of the base scene equals the sum computed from the
  description to the last triangle (547,296 in the screenshot pose).
- Growth: allocate a larger array, copy, call `thinInstanceSetBuffer` again. The spike counts
  those calls: 23 after loading the base scene (20 building meshes, plus 3 buffers of the
  walker mesh) and still 23 after the 60 s camera path and after a 125 s soak run. Adding 300
  copies of one mesh at run time (`?add=300`) raised the counter by 2 (two doublings).
- Extra per-instance attributes use the same call with their own name and stride. Used:
  `"bakedVertexAnimationSettingsInstanced"` (stride 4) and `"color"` (stride 4, the engine
  renames it to its instance-colour kind internally; pass `"color"` to both
  `thinInstanceSetBuffer` and `thinInstanceBufferUpdated`).
- The instance colour **multiplies** the vertex colour of the whole mesh in
  `StandardMaterial`; there is no built-in mask. The spike tints only the walker's clothing
  with a small material plugin, see "Material plugins" below.
- One thin-instanced mesh is one draw call and is culled as **one object**: active meshes and
  draw calls were equal in every frame, and the triangle count did not drop when the camera
  zoomed in on a few buildings. If close-zoom waste matters, instancers must be split by map
  region.
- `mesh.alwaysSelectAsActiveMesh = true` is used for the walker mesh and for the water quad.

## Material plugins: tint on part of a mesh (REN-M7)

- `class X extends MaterialPluginBase` with
  `super(material, "Name", 200, undefined, true, true)` (add to the material, enabled at
  once) and `getCustomCode(shaderType)` returning `{ CUSTOM_VERTEX_MAIN_END: "<glsl>" }` for
  `"vertex"` is enough to add code to `StandardMaterial`'s vertex shader. Import
  `Materials/materialPluginBase.js` (the plain file, which registers the plugin support).
  Create the plugin before the material is first used. `isCompatible` of the base class
  accepts GLSL only, which is what WebGL2 uses.
- Names that exist at that injection point (read in `Shaders/default.vertex.js` and
  `ShadersInclude/vertexColorMixing.js`, then used): `colorUpdated` (vec4 vertex colour, when
  `VERTEXCOLOR`), `instanceColor` (vec4, when `INSTANCESCOLOR` and `INSTANCES`), `vColor` (the
  varying the fragment shader multiplies into the base colour).
- `spike/tintMaskPlugin.ts` replaces the mix by
  `vColor.rgb = colorUpdated.rgb * mix(vec3(1.0), instanceColor.rgb, colorUpdated.a)`: the
  **alpha of the vertex colour is the tint mask** (1 = takes the instance colour, 0 = keeps its
  own). The mesh keeps `hasVertexAlpha = false`, so alpha never means transparency. The walker
  mesh writes alpha 1 on the figure's `"tint"` parts (chest cloth and head cloth) and 0 on the
  rest (skin, wrap, sandals; a carried load would be 0 as well). No extra attribute, texture or
  draw call. Checked in the check-row and close-up screenshots: only the two cloth parts change
  colour between walkers; the page reports no shader error; it works together with the baked
  vertex animation.
- Not checked: the plugin on WebGPU (it would need a WGSL variant), and on Safari.

## Baked vertex animation on thin instances (REN-M7) — works

What is in the spike: **VAT**, not the rigid-part fallback. 300 (base) and 600 (stress)
walkers are thin instances of one skinned mesh with one skeleton; the figure is a procedural
stand-in (9 bones, 12 boxes, 144 triangles, 2 clips) until the CC0 rig of M0-16 exists.

Order that works:

1. Build the mesh with `matricesIndices` and `matricesWeights` (4 floats per vertex each) and
   assign `mesh.skeleton`. `mesh.numBoneInfluencers = 1` is enough for rigid binding.
2. Fill a `Float32Array` with one row per frame; a row holds `(bones + 1)` 4x4 matrices in the
   layout of `skeleton.getTransformMatrices(mesh)`.
3. `new VertexAnimationBaker(scene, mesh).textureFromBakedVertexData(data)` returns a
   `RawTexture` of width `(bones + 1) * 4` and one texel row per frame (RGBA float, nearest
   filtering). For the stand-in: 40 x 58 texels.
4. `const manager = new BakedVertexAnimationManager(scene); manager.texture = texture;
   mesh.bakedVertexAnimationManager = manager;`
5. Create the thin-instance buffers, including `bakedVertexAnimationSettingsInstanced`.
6. Every frame: `manager.time = seconds`.

Facts:

- The per-instance buffer must be named exactly `bakedVertexAnimationSettingsInstanced`; the
  shader reads it as `(firstRow, lastRow, offset, framesPerSecond)`. **The offset is in
  frames, not seconds.**
- The shader skips a clip's first row after the first loop (`frameCorrection` in
  `Shaders/ShadersInclude/bakedVertexAnimation.js`). Bake `frames + 1` rows per clip where the
  last row repeats the first pose; then the loop is seamless. One loop takes
  `(frames + 1) / framesPerSecond` seconds.
- **Pitfall when capturing poses yourself:** after changing bone matrices, call
  `skeleton.prepare(true)` before `skeleton.getTransformMatrices(mesh)`. Without the `true`
  the skeleton recomputes at most once per render id and returns stale matrices, so every
  baked frame would hold the same pose. Pose a bone with
  `bone.getLocalMatrix().copyFrom(matrix); bone.markAsDirty();`.
- `Bone(name, skeleton, parentBone, localMatrix)`: create parents before children.
- Baking the stand-in at load time takes about 6 ms in the sandbox; no pre-baked file is
  needed at this size.
- Per-instance clip, offset and tint were checked with the "check row" of the scene
  description (`?debug=1&lineup=1`): 16 enlarged, stationary walkers, half on each clip with evenly
  spread offsets. Screenshots at two render times show different poses per instance and per
  time, two clearly different clips, and other walkers moving independently.
- The time uniform is a 32-bit float. For very long sessions the render time handed to the
  manager should be wrapped at a common multiple of the loop lengths (not done in the spike).

## Water and custom shaders (REN-M10, REN-X3)

- `ShaderMaterial(name, scene, { vertex: "x", fragment: "x" }, options)` takes its sources
  from `ShaderStore.ShadersStore["xVertexShader"]` and `["xFragmentShader"]`.
- Sources written in GLSL ES 1 style (`attribute`, `varying`, `texture2D`, `gl_FragColor`)
  are converted for WebGL2 by the engine. List every uniform and sampler in `options`;
  `needAlphaBlending: true` puts the mesh in the blended pass.
- `world` and `viewProjection` are filled in by the engine when they are listed in
  `uniforms`. Own uniforms are set with `material.setFloat(name, value)` each frame.
- The water is one quad whose height comes from a `waterLevel` uniform. Depth, shoreline foam
  and alpha come from a map-sized height texture
  (`RawTexture.CreateRGBATexture(uint8Array, w, h, scene, false, false,
  Constants.TEXTURE_BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_UNSIGNED_BYTE)`), so no depth
  pre-pass and no render target is used. Because the shader moves the quad, the mesh is set to
  always active.

## Loading kit .glb files

Roadmap M0-15 and M0-18: the five built kit models (`assets/built/buildings/*.glb`: `well`,
`house_lot_tier2`, `house_lot_tier4`, `kiln`, `chalk_quarry`) shown in the S1 scene.

**Verdict on "loads with correct scale, axes and colours and no manual fix-up": met**, with
the two loader rules listed under "Conversions" below. All five files are used exactly as the
asset build writes them. No file was edited, there is no per-model offset, rotation, scale or
colour correction anywhere in the code, and the asset build did not have to change. Limits of
this statement: it was checked in software-rendered headless Chromium, by the coding agent
looking at `shots-out/kit-closeup.png` next to the contact sheet and by the numeric checks
below; the developer has not judged it, and nothing was run on the target Mac.

How it works

- **Mode, not scene data.** `?debug=1&kit=1` replaces five of the 20 source meshes (table
  `KIT_MODEL_SLOTS` in `spike/kitShowcase.ts`: mesh 0 well, 6 and 7 the two house tiers, 8
  kiln, 15 quarry; each replaces a stand-in of the same footprint). `?kit=closeup` also puts
  one copy of each in the scene's empty block with six walkers standing beside them and
  points the camera there. The scene JSON files are unchanged, and without the parameter the
  page loads no kit file. Reason: the kit models have 160 to 422 triangles, under the S1
  scene's 300 to 1,200, so the S1 contract numbers stay on the stand-ins unless `--kit` is
  asked for.
- **Where the files come from.** `assets/built/` stays the single source; nothing is copied
  into the source tree. A small Vite plugin in `apps/game/vite.config.ts` serves
  `/kit/<category>/<name>.glb` from `assets/built/` in the dev server (read on every request)
  and emits every `.glb` found there into `dist/web/kit/` in `vite build`. `pnpm shot` rebuilds
  the app by default, so `pnpm assets` followed by `pnpm shot --kit` always shows the current
  models. Without `assets/built/` the build still succeeds (with a warning); the page fails
  with a readable message only when kit models are asked for.
- **Reader.** `spike/kitGlb.ts` parses the file itself (about 330 lines with its checks, engine-free, unit
  tested). `@babylonjs/loaders` was **not** added: it brings the PBR material and one material
  per file, and the spike needs plain vertex data on the one shared `palette-lit`
  `StandardMaterial`. The reader accepts only the profile the asset lint guarantees (mesh
  nodes without transform or children, triangle lists, float POSITION and NORMAL, COLOR_0 as
  floats or normalised integers, any index width) and throws a readable error otherwise.
- **One draw call per model.** All primitives of a file are merged into one vertex and index
  list (the five files have one primitive each, so the merge is only exercised by the unit
  test). The result goes through the same `VertexData` and `ThinInstancer` path as the
  stand-ins. Checked: 20 source meshes, 33 draw calls in the screenshot pose and 28 to 45 over
  the camera path, with and without `kit=1`; `thinInstanceSetBuffer` calls stay at 23,
  including the five copies added for the close-up through the run-time add path.

Conversions the reader makes (the same for every file; a stock glTF loader does both)

1. **Handedness.** glTF is right-handed with +Y up, the kit's front is +Z. The scene's
   (east, up, north) is left-handed. The reader negates z of positions, normals and attach
   points: kit (x, y, z) becomes scene (x, y, -z), so **the kit's front faces south at 0
   turns**, the same side as the stand-ins' doors. The index order is **not** changed: a
   counter-clockwise glTF triangle, mirrored in z, is exactly what this engine treats as a
   front face (see "Engine and scene set-up"). Using the coordinates unchanged would show
   every model mirrored (the house door on the wrong side of the yard).
2. **Colour space.** COLOR_0 is linear light. The spike has no linear workflow: colours go to
   the screen as written. The reader therefore converts COLOR_0 to sRGB. Checked numerically:
   every vertex colour of the five files then equals a slot of `packages/asset-kit/src/palette.ts`
   to within 0.006 of one 8-bit step. If the renderer later works in linear light, this
   conversion moves from the reader to the end of the shader.

What needed no change

- **Scale:** 1 glTF unit = 1 tile = 1 scene unit on both sides. The reader checks that the
  model's footprint in its `rc` extras equals the stand-in's and that all geometry lies inside
  it (the five files reach 0.45, 0.96 and 1.45 units from the centre for 1x1, 2x2 and 3x3).
- **Up axis and ground:** +Y on both sides; the lowest point of every file is y = 0.
- **Origin:** the centre of the footprint on the ground in the file and in the scene's
  placement rule (`gx + footprint / 2`). Quarter turns are a pure rotation.
- **Normals and winding:** all unit length and outward; no triangle faces inwards after the
  conversion (checked for every triangle at load time by `kitModelProblems`).
- `TEXCOORD_0` (palette coordinates) and `palette.png` are not used: the colour source is
  COLOR_0, as in style guide v0.

Convention gaps found on the way (none is a fix-up of a file; each needs a decision)

- **Which way is the front.** The style guide's default view ("the eye stands at +X +Z") is
  scene heading 315 (camera in the south-east). The spike's default shot heading is 45 (camera
  in the north-east), from which a building with 0 turns shows its back. The close-up uses 315
  and matches the contact sheet. The game needs one rule: the kit's +Z is world south at 0
  turns (what the reader does), and the default camera heading should be one that shows it.
- **Walker height.** The stand-in figure was 0.615 units tall; the style guide says 0.45. The
  generator now uses scale 0.44 (0.451 units), so a walker is just under a door (0.5). This
  changed `base.json` and `stress.json` (walker size only) and therefore the base screenshot.
- **Light.** The scene description's sun and ambient are not the style guide's values
  (section 7), and the spike lights in gamma space. Surface colours are exact; lit colours on
  screen differ from the contact sheet's shading.
- **Footprints.** The scene format has square footprints only (one number). Kit files carry
  `[w, d]`; a 1x2 or 2x3 building needs the format and the placement rule extended.
- **Attach points** are read and converted (the close-up puts a walker 0.3 tiles in front of
  each `door` point) but nothing else uses them yet.

Agent edit-verify loop (roadmap M0-29), run once on 2026-12-23 in the sandbox

The coding agent alone changed one slot reference in one recipe (`well.json`, the canopy's
`cloth` from `accent_turquoise` to `accent_madder`), rebuilt, checked and took the close-up:

| Step | Wall-clock |
|---|---|
| edit the recipe (one `sed`) | under 0.01 s |
| `pnpm assets` (5 meshes) | 0.74 s |
| `pnpm assets:lint` (0 errors) | 0.70 s |
| `pnpm origin-check` (100%, 0 errors) | 0.59 s |
| `pnpm shot --kit` (app rebuild, browser, PNG) | 4.58 s |
| pixel count on the PNG | 0.36 s |
| **whole cycle** | **7.02 s** |

The change was visible: in the image region of the close-up well, turquoise-like pixels went
from 4,399 to 1 and red ones from 0 to 4,602; 2.2% of all pixels differed (the town's wells
changed too), and the agent saw the red canopies in the PNG. The time does not include the
agent's own turns (one command, one look at the image). The recipe was then restored and
rebuilt: recipe and all five `.glb` files have their earlier checksums and the close-up is
pixel-identical to the one before the change.

## Numbers and instrumentation (REN-M13)

- `new SceneInstrumentation(scene)` must exist for the draw-call counter to reset per frame;
  read `instrumentation.drawCallsCounter.current` after `scene.render()`.
- `scene.getActiveIndices() / 3` is the number of triangles submitted, instances included.
  `scene.getActiveMeshes().length` counts a thin-instanced mesh once.
- Base scene, screenshot pose: 33 draw calls = 11 visible terrain chunks + 1 water + 20
  building meshes + 1 walker mesh. Over the camera path: 28 to 45 (the terrain chunks are the
  only part that varies). With the whole map in view: 47, the maximum. The stress scene has
  the same draw-call counts with twice the instances.
- JavaScript time per frame (scene update plus draw submission, without waiting for the
  display) had a median of about 1 ms in the sandbox for both scenes. That is CPU-side only
  and from a different machine; treat it as a hint, not a result.
- Materials in the scene: 4 (terrain, palette-lit, walker-VAT, water), as REN-M11 plans.
- With `kit=1` the counts are the same (33 in the screenshot pose, 28 to 45 over the short
  path); the close-up pose has 26 draw calls. Triangles in the screenshot pose drop from
  547,296 to 486,516, because the kit models are lighter than the stand-ins they replace.

## Screenshots and determinism (TST-M7, REN-M15)

- Chromium flags for software WebGL2 that work in the sandbox:
  `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`.
- With a fixed render time, fixed camera, fixed canvas size and device pixel ratio 1, three
  separate browser launches produced byte-identical pixels (0.0000% differing), including
  antialiasing. A screenshot from the Vite dev server equals one from the built app.
- Playwright's element screenshot of the canvas works without `preserveDrawingBuffer`.

## Not checked, or read in the source only

- Performance on the target Apple Silicon Mac, in Chrome or Safari. All frame times so far
  are software-rendered and mean nothing for the budget.
- Safari: float texture sampling for the VAT, the WebGL2 path in general.
- `VertexAnimationBaker.bakeVertexData` and `bakeVertexDataSync` (the built-in capture that
  plays skeleton animation ranges and renders the scene once per frame) were **not** used.
  The spike fills the data array itself and uses the baker only to create the texture. A glTF
  rig animated through animation groups will need the same "pose, `prepare(true)`, read
  matrices" loop.
- A multi-part glTF figure merged into one mesh before baking (REN-M7) was not exercised: the
  stand-in is built as one mesh.
- Kit models: a file with more than one primitive or with integer colours (unit test only);
  `@babylonjs/loaders` (not installed); the palette-coordinate colour path (`TEXCOORD_0` with
  `palette.png`); non-square footprints; any model category other than `buildings`.
- Half-float VAT data (`Uint16Array`), the baker's JSON helpers, and baking in
  `tools/asset-build`.
- Read in the source only: the count setter ignoring values above capacity; the lazy shader
  loader choosing between GLSL and WGSL.
- WebGL context loss and restore (REN-M14), WebGPU, shadow maps, material freezing,
  `scene.freezeActiveMeshes()`, and the map-sized ground-state data textures of the terrain.
- GPU memory use and leak behaviour over a real 15-minute soak. The soak mode exists and was
  run for 125 seconds in software only.
- Whether the render loop is free of per-frame allocations (REN-X4) was checked by reading
  the spike's own code, not with a heap profile, and not for the engine's internals.
