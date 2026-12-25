# S1 spike scene description (engine-neutral)

Format `silt-and-sun.spike-scene`, version 1. One JSON file describes everything the S1
render-budget scene shows, so that the Babylon.js spike and the Godot spike load the **same
file** (POR-M1, POR-M2). The TypeScript types are in `sceneDescription.ts`; the generator is
`generateScene.ts` (seeded, deterministic, no engine code).

| File | Content |
|---|---|
| `apps/game/public/spike/base.json` | 1,000 buildings of 20 meshes, 300 walkers, 160x160 terrain with a river |
| `apps/game/public/spike/stress.json` | same terrain and meshes, 2,000 buildings, 600 walkers |

Regenerate with `pnpm --filter @rc/shots gen`; `pnpm --filter @rc/shots gen:check` fails if a
file on disk differs from what the generator produces. Both files are throwaway spike data in
the project's own grey-box look; they are not game content.

## Conventions

- Grid: `gx` grows to the east, `gy` to the north, heights upwards. One tile is one world
  unit. Tile (gx, gy) covers [gx, gx+1] x [gy, gy+1].
- Local space of meshes and of the figure: x = east, y = up, z = north, origin on the ground
  at the centre of the footprint. Babylon.js uses (gx, height, gy) directly as (x, y, z). In a
  right-handed y-up engine such as Godot use (gx, height, -gy) and mirror z of local
  coordinates in the same way.
- Angles are degrees. A positive turn around y takes north towards east (clockwise seen from
  above): x' = x cos a + z sin a, z' = -x sin a + z cos a.
- Colours are `#rrggbb`, used as written (no colour-space conversion in the Babylon spike).
- Arrays under `buildings` and `walkers` are structures of arrays: entry i of every array
  belongs to instance i.

## Sections

**`terrain`** `size` tiles per side, `chunkSize` tiles per chunk (render in 25 chunks),
`heights`: (size+1)^2 corner heights as integers, index `gy * (size+1) + gx`, world height =
value x `heightStep`. `kinds`: size^2 tile kinds, index `gy * size + gx`, with `kindNames` and
`kindColors`. A tile is drawn as two triangles in one flat colour.

**`water`** One sheet over the whole map at
`level(t) = baseLevel + amplitude * sin(2 pi t / periodSeconds)`. Water is visible where the
level is above the terrain. Colour goes from `shallowColor` to `deepColor` with depth, towards
`siltColor` as the level rises, with a `foamColor` line at the shore.

**`sun`** `direction` is where the light travels, in (east, up, north); plus colours and
intensities of the sun and of a sky/ground ambient light.

**`buildingMeshes`** 20 part lists. Two primitives:

- `box`: `center`, `size`, optional `topScale` (scales the top face in x and z about the
  centre; battered walls). 12 triangles.
- `cylinder`: regular prism or frustum with `sides` corners, first corner towards +x; `base`
  is the centre of the bottom face; `bottomRadius`, `topRadius`, `height`. Walls are 2 x sides
  triangles, each cap sides - 2. With `topRadius` 0 it is a cone: sides wall triangles and no
  top cap.

Every face is flat-shaded with its own vertices and one colour. `triangles` is the count these
rules give (300 to 1,200 per mesh); an engine can check its own mesh against it.

**`buildings`** `mesh` (index into `buildingMeshes`), `gx`, `gy` (south-west tile of the
footprint), `turns` (quarter turns around the footprint centre), `height` (ground height).
World position of the mesh origin: (gx + footprint/2, height, gy + footprint/2).

**`figure`** The stand-in walker: `bones` (parent index, joint `pivot` in the rest pose,
parents first), `parts` (boxes, each bound rigidly to one bone; colour `"tint"` means the
walker's tint colour, and only those parts take it: the other parts keep their own colour),
`clips` and `tints`; `scale` converts figure units to world units (0.44: the figure is 1.025
units tall, which gives the style guide's walker height of 0.45 tiles). The figure faces
north (+z) at rest.

A clip has `frames` distinct frames per loop at `framesPerSecond`. Each track adds
`offset + amplitude * sin(2 pi * (cycles * frame / frames + phase))` to one channel of one
bone: `rx`, `ry`, `rz` are rotations about the bone's pivot in degrees, applied in the order
x, y, z with the usual formulas (rx: y' = y cos a - z sin a, z' = y sin a + z cos a; rz:
x' = x cos a - y sin a, y' = x sin a + y cos a; ry as above); `ty` moves the bone up in figure
units.

**`walkers`** `paths` are closed loops of points (`points` = gx, gy pairs; the last point
connects to the first) at one `height`. At render time t walker i is at distance
`(start[i] + speed[i] * t) mod pathLength` along `paths[path[i]]`, facing along its segment,
playing `figure.clips[clip[i]]` with `frameOffset[i]` frames of offset and tint
`figure.tints[tint[i]]`.

`checkRow` describes the verification mode for "per-instance clip and offset": the first
`count` walkers stand still in a west-to-east row centred on (gx, gy), `spacing` apart, facing
south, `scale` times larger; the first half plays clip 0 and the second half clip 1, and
walker k of a half has frame offset `floor(k * frames / (count / 2))`. The row stands in an
empty block. `camera.check` frames it.

**`camera`** Orthographic. `tiltDeg` is the angle between the view direction and straight
down. A pose is the ground point looked at (`gx`, `gy`), `zoom` (half of the visible height in
world units) and `headingDeg` (the horizontal direction from that point to the camera, from
east towards north). `headingsDeg` are the four headings, `zoomSteps` the four zoom levels,
`shot` the fixed screenshot pose. `path` is the scripted 60-second measurement path: values
between two keys are interpolated with smoothstep, `s = u * u * (3 - 2u)`.

## Render time

Everything that moves (water level, ripples, walker positions and poses) is a function of one
render-time value `t` in seconds. Screenshots are taken with `t` fixed; measurements let it
follow the clock.

## Kit models (a viewer mode, not part of the file)

The files above always describe 20 grey-box meshes. A viewer can replace some of them by the
models of this project's asset build (`pnpm assets`, `assets/built/<category>/<name>.glb`)
without any change to the JSON. The table is `KIT_MODEL_SLOTS` in `kitShowcase.ts`:

| Mesh index | Stand-in footprint | Kit file |
|---|---|---|
| 0 | 1x1 | `buildings/well.glb` |
| 6 | 2x2 | `buildings/house_lot_tier2.glb` |
| 7 | 2x2 | `buildings/house_lot_tier4.glb` |
| 8 | 2x2 | `buildings/kiln_working.glb` |
| 15 | 3x3 | `buildings/chalk_quarry.glb` |

- Kit files are right-handed glTF: x right, y up, z towards the viewer, front = +z, origin on
  the ground at the footprint centre, 1 unit = 1 tile. Mesh-local scene space is (east, up,
  north), so a kit point (x, y, z) is the scene-local point (x, y, -z): the front faces south
  at 0 turns. A right-handed y-up engine that already maps north to -z uses the kit
  coordinates unchanged.
- COLOR_0 is linear light; the `#rrggbb` colours of this format are sRGB.
- Placement, turns and height are those of the stand-in's instances.
- The close-up (`kitShowcase` in the same file) puts one copy of each model, 0 turns, in the
  6x6 yard of the empty block (south-west tile = check row position minus 3 in gx and gy), at
  yard offsets well (3, 0), tier 2 (0, 0), tier 4 (4, 4), kiln (4, 0), quarry (0, 3). The first
  six walkers stand still at normal size: one 0.3 tiles south of each model's `door` attach
  point facing south, one at yard offset (3.5, 2.5) facing east. Camera: target at yard offset
  (2, 3.6), zoom 3.5, heading 315 (from the south-east, the view of the asset contact sheets).

In the Babylon.js page: `?debug=1&kit=1` and `?debug=1&kit=closeup`; `pnpm shot --kit` writes
`shots-out/kit-closeup.png`.
