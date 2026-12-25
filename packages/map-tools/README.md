# @rc/map-tools

Maps of «Ил и Солнце» (Silt and Sun): the map format and its codec, the seeded generator,
the static validator, score sheets, preview pictures, the freeze of a picked map and its join
with the simulation. Roadmap tasks M1-08, M1-09, M1-10, M1-11;
rules MAP-* in `docs/planning/tech-bestpractices.md`; design in
`docs/planning/architecture.md`, "Map Pipeline".

Maps are made by this code from a seed and a parameter file. No map, layout or file format
of any other game is copied, traced or converted (MAP-X3). The generator is a development
tool: campaign maps are generated, validated, curated by a person and frozen (MAP-M4,
MAP-X1); the game never generates a campaign map at run time.

## Files

| File | What it does |
|---|---|
| `src/model.ts` | `MapData`: the map in memory, layer names, id tables. |
| `src/sim-join.ts` | `joinMapForSim`: a decoded frozen map and its mission as the arguments of `createSim`. |
| `src/codec.ts` | `encodeMap`, `decodeMap`, `mapHash`: the two files of a map, with every hash checked at load. |
| `src/params.ts` | Generator parameters, validator rules and score weights as data, with a checker. |
| `src/rng.ts`, `src/noise.ts`, `src/grid-ops.ts` | Seeded integer random streams, integer value noise, distances, regions, paths. |
| `src/generator/` | The eight stages and `generateMap`. |
| `src/analysis.ts`, `src/validator.ts` | Measurements of a map and the static rules, one reason code per rule. |
| `src/ground.ts` | How much ground takes a building: positions of a footprint on dry land, level ones, and those a well could serve. |
| `src/score.ts`, `src/preview.ts` | Score sheet, top-down preview and its legend (palette colours from `@rc/asset-kit`). |
| `src/cli/` | The commands `gen` (candidates, contact sheet), `freeze` (the picked map), `show` (one map with a legend) and `ground` (room for buildings, beside mission 1's map). Node only. |
| `data/missions/` | One parameter document per mission, and the origin record of its frozen map. |

`src/index.ts` exports everything except `src/cli/`. It has no Node or DOM dependency, so
the game loads maps with the same codec.

## Map format (version 1)

A map is two files in one folder (MAP-M1).

**`map.json`**: `format` (`"rc-map"`), `mapVersion`, `id`, `nameKey`, `width`, `height`,
`seed`, `generator` (`version` and `params`, or null for a map made by hand), the id tables
`terrainIds`, `resourceIds`, `decorIds`, `water` (`lowWaterLevel` and `floodSteps`), `entry`,
`exit`, `monument` (a rectangle or null), `river` (`side`, `controlPoints`), `layersFile`,
the layer table `layers` (`name`, `type`, `length`, `hash` of each layer) and `hash`.

**`layers.bin`**: one binary container of `@rc/save` (`packContainer`, magic `RCB1`: JSON
header, raw little-endian arrays, closing checksum), one section per layer in table order.
Byte offsets live in the container's own header.

| Layer | Type | Meaning | Joins the simulation as |
|---|---|---|---|
| `height` | u8 | Elevation in steps; the river bed is lowest. | grid layer `height` |
| `terrain` | u8 | Index into the map's `terrainIds`. | grid layer `terrain`, remapped by id (as `MapDoc` does today) |
| `fertility` | u8 | Starting fertility, 0..255. | start value of grid layer `fertility` (handed over; not read yet) |
| `resource` | u8 | 0 = nothing, else index into `resourceIds` plus one. | grid layer `resource`, remapped by id (handed over; not read yet) |
| `decor` (optional) | u8 | 0 = nothing, else index into `decorIds` plus one. | renderer only; never enters simulation state |

The flood is never stored (MAP-M2): the codec refuses any other layer name on both sides.
The simulation derives the flood from `height` and the river level: with `L =
water.lowWaterLevel`, river tiles lie at `L` or below, floodplain tiles from `L + 1` to
`L + floodSteps[last - 1]`, low-bank land at `L + floodSteps[last]`, and dry ground above.

**Hash.** `hash` is the 32-bit FNV-1a (`hashBytes` of `@rc/save`) of the canonical JSON of
`map.json` without its `hash` field, as eight hex digits. That text holds the hash of every
layer, so one value covers metadata and tiles. `decodeMap` recomputes everything and fails
with a reason code on any difference; pass `expectedHash` to check a frozen map against the
hash in its mission file. It is a guard against damage and drift, not a security measure.

## Generator

`generateMap({ id, nameKey, seed, params })`. Eight stages, each a pure function of the
state before it, the parameters and its own random stream (seeded from the map seed and the
stage's name). Whole-number and table arithmetic only (MAP-M3): the same seed and
parameters give the same map hash on every machine; a test holds a fixed hash.

1. `height`: dry ground from layered integer value noise, rising towards the far side.
2. `river`: a centre line through control points along one map side, a bed cut to low water.
3. `floodplain`: height bands that climb one step at a time away from the water; low bank and rise behind them.
4. `terrain`: rock on steep and high ground, dunes at the margin, marsh pockets, the flat monument rectangle.
5. `fertility`: by terrain class, height band and distance to wet ground.
6. `resources`: spots under constraints (terrain, distance to wet ground, spacing).
7. `sites`: entry and exit on map edges and a land corridor between them.
8. `decor`: palms, shrubs, reed clumps, boulders.

Three parts of the parameters are optional; without them a map comes out as it did before
they existed, byte for byte: `river.bend` (one great bend towards the town side, with a cut
bank where the plain shrinks), `bank.shelfWidth` (level ground behind the low bank) and
`terrain.backMarsh` (marsh at the outer edge of the plain, where a building on dry land can
touch it).

Raise `GENERATOR_VERSION` whenever a change makes the same input give a different map.

## Validator

`validateMap(map, rules)` returns every failed rule with a reason code and the numbers
behind it: `map.layers.invalid`, `map.size.outOfRange`, `map.heights.inconsistent`,
`map.buildable.tooSmall`, `map.floodplain.outOfRange`, `map.floodplain.bandTooSmall`,
`map.resource.unreachable`, `map.river.notContinuous`, `map.monument.noFit`,
`map.entryExit.misplaced`, `map.entryExit.notConnected`, `map.pockets.tooMany`.

Ground classes: buildable = `land`; passable = `land`, `floodplain`, `dune`; the way from
entry to exit must be dry all year (`land`, `dune`). The scripted settler (the dynamic half
of map validation) is a separate tool (M1-45).

## Candidates

```
pnpm --filter @rc/map-tools gen -- --mission m01-naveth --count 12 --seed 1
```

Writes to `assets/built/maps/<mission>/` (ignored by git): per seed a folder with
`map.json`, `layers.bin`, `preview.png` and `score.json`, plus `contact-sheet.png` and
`ranking.json` for the batch, best first. Options: `--columns`, `--scale`, `--out`. Nothing
is frozen by this command.

## Frozen maps

A candidate is picked (mission 1's by the owner, mission 2's on its measurements); `freeze` then writes that map into the mission's folder of
`@rc/content` and its origin record into `assets/origin-log/`. Paths are taken from the
repository root. The command refuses to write over existing files: a frozen map is never
regenerated (MAP-M4), and the generator values of its parameter file no longer change.

```
pnpm --filter @rc/map-tools freeze -- --mission m01-naveth --seed 10 --to packages/content/data/missions/m01_first_furrow --owner <name> --date <YYYY-MM-DD> --task <M1-11> --picked "<who picked it and by what>"
pnpm --filter @rc/map-tools show -- --map packages/content/data/missions/m01_first_furrow --out docs/m1/map-m01-frozen.png --scale 8
```

| Mission | Map id | Seed | Generator | Hash | Files |
|---|---|---|---|---|---|
| 1, `m01_first_furrow` | `naveth` | 10 | 1 | `1c0a2160` | `map.json` 3,906 bytes, `layers.bin` 46,492 bytes |
| 2, `m02_clay_and_reed` | `soku_bend` | 25 | 1 | `b3c4894c` | `map.json` 4,112 bytes, `layers.bin` 63,140 bytes |

`src/frozen-m01.test.ts` and `src/frozen-m02.test.ts` hold the size and hash of both files, load them against the
frozen hash, run the static validator, check that generator version 1 still makes the
same map from the recorded seed and parameters, and run a city on the map for a flood year.

## Join with the simulation

`joinMapForSim(content, decoded, mission)` gives `{ content, map, mission }` for
`createSim(content, map, mission, seed)`, or a failure: `map.join.missionMismatch` (the
mission names another map id, hash or size, or no frozen map yet), `map.join.unknownTerrain`,
`map.join.floodMismatch` (the map's bands were cut for other flood peaks than the content's).

`map` is a `SimMapDoc`: the simulation's `MapDoc` (terrain, height) plus `layers.fertility`,
`layers.resource`, `resourceIds`, `entry`, `exit` and `lowWaterLevel`. `createSim` ignores
the added fields today. The low-water level is the one it cannot do without: the flood
system reads it from the content's flood table, so the join returns a copy of the content
with the map's level in that table (`contentForMap`), and a city saved from it has to be
loaded with the same copy. When `MapDoc` gains the fields, `contentForMap` goes away.
