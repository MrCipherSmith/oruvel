// Engine-neutral description of the S1 render-budget scene (M0-17, POR-M1, POR-M2).
//
// Nothing in this file or in the JSON it describes depends on a rendering engine. The same
// file is loaded by the Babylon.js spike and by the Godot spike. The written format notes are
// in `SCENE-FORMAT.md` next to this file.
//
// Conventions
// - Grid: `gx` grows to the east, `gy` grows to the north, heights grow upwards. One tile is
//   one world unit. Tile (gx, gy) covers the square [gx, gx+1] x [gy, gy+1].
// - Mesh-local and figure-local space: x = east, y = up, z = north, origin on the ground at the
//   centre of the footprint. Angles in degrees. A positive turn around y is clockwise when seen
//   from above (north towards east).
// - Colours are "#rrggbb" strings in sRGB.

export const SPIKE_SCENE_FORMAT = "silt-and-sun.spike-scene";
export const SPIKE_SCENE_VERSION = 1;

export type Vec3 = readonly [number, number, number];

/** A box. `center` is the centre of the box. `topScale` shrinks the top face (battered walls). */
export interface BoxPart {
  readonly shape: "box";
  readonly center: Vec3;
  readonly size: Vec3;
  readonly topScale?: number;
  readonly color: string;
}

/**
 * A straight or tapered prism with a regular polygon base. `base` is the centre of the bottom
 * face. `topRadius` 0 gives a cone (no top cap). The first corner points to +x.
 */
export interface CylinderPart {
  readonly shape: "cylinder";
  readonly base: Vec3;
  readonly sides: number;
  readonly bottomRadius: number;
  readonly topRadius: number;
  readonly height: number;
  readonly color: string;
}

export type MeshPart = BoxPart | CylinderPart;

export interface BuildingMeshDescription {
  readonly name: string;
  /** Side of the square footprint in tiles. */
  readonly footprint: number;
  /** Triangle count that the part list produces with the rules of `primitives.ts`. */
  readonly triangles: number;
  readonly parts: readonly MeshPart[];
}

export interface TerrainDescription {
  /** Tiles per side. */
  readonly size: number;
  /** Tiles per chunk side. */
  readonly chunkSize: number;
  /** World units per height integer. */
  readonly heightStep: number;
  /** (size+1) x (size+1) corner heights as integers, row by row: index = gy * (size+1) + gx. */
  readonly heights: readonly number[];
  /** size x size tile kinds: index = gy * size + gx. */
  readonly kinds: readonly number[];
  readonly kindNames: readonly string[];
  readonly kindColors: readonly string[];
}

/** Water level in world units at render time t: base + amplitude * sin(2 pi t / period). */
export interface WaterDescription {
  readonly baseLevel: number;
  readonly amplitude: number;
  readonly periodSeconds: number;
  readonly shallowColor: string;
  readonly deepColor: string;
  readonly siltColor: string;
  readonly foamColor: string;
}

export interface SunDescription {
  /** Direction the light travels, in (east, up, north). Not normalised. */
  readonly direction: Vec3;
  readonly color: string;
  readonly intensity: number;
  readonly skyColor: string;
  readonly groundColor: string;
  readonly ambientIntensity: number;
}

/** Structure of arrays: entry i of every array belongs to building i. */
export interface BuildingInstances {
  readonly count: number;
  readonly mesh: readonly number[];
  /** South-west tile of the footprint. */
  readonly gx: readonly number[];
  readonly gy: readonly number[];
  /** Quarter turns around the footprint centre, 0 to 3. */
  readonly turns: readonly number[];
  /** Ground height under the building in world units. */
  readonly height: readonly number[];
}

export interface FigureBone {
  readonly name: string;
  /** Index of the parent bone, or -1. Parents come before children. */
  readonly parent: number;
  /** Joint position in figure space in the rest pose. */
  readonly pivot: Vec3;
}

/** A box rigidly bound to one bone. `center` is in figure space in the rest pose. */
export interface FigurePart {
  readonly bone: number;
  readonly center: Vec3;
  readonly size: Vec3;
  /** Either a colour or the word "tint": then the per-walker tint colour is used. */
  readonly color: string;
}

/**
 * One sine track: value(frame) = offset + amplitude * sin(2 pi * (cycles * frame / frames + phase)).
 * "rx", "ry", "rz" rotate the bone around its pivot (degrees, applied in the order x, then y,
 * then z). "ty" moves the bone up (world units).
 */
export interface FigureTrack {
  readonly bone: number;
  readonly channel: "rx" | "ry" | "rz" | "ty";
  readonly amplitude: number;
  readonly offset: number;
  readonly phase: number;
  readonly cycles: number;
}

export interface FigureClip {
  readonly name: string;
  /** Number of distinct frames in one loop. */
  readonly frames: number;
  readonly framesPerSecond: number;
  readonly tracks: readonly FigureTrack[];
}

export interface FigureDescription {
  readonly name: string;
  /** Uniform scale from figure space to world units. */
  readonly scale: number;
  readonly bones: readonly FigureBone[];
  readonly parts: readonly FigurePart[];
  readonly clips: readonly FigureClip[];
  readonly tints: readonly string[];
}

/** A closed loop of tile-centre points; the last point connects back to the first. */
export interface WalkerPath {
  /** gx, gy pairs in world units. */
  readonly points: readonly number[];
  readonly height: number;
}

/**
 * Structure of arrays. At render time t walker i is at distance
 * (start[i] + speed[i] * t) mod pathLength along `paths[path[i]]`, facing along the segment.
 */
export interface WalkerInstances {
  readonly count: number;
  readonly paths: readonly WalkerPath[];
  readonly path: readonly number[];
  readonly start: readonly number[];
  readonly speed: readonly number[];
  /** Index into `figure.clips`. */
  readonly clip: readonly number[];
  /** Animation offset in frames, 0 <= offset < clip.frames. */
  readonly frameOffset: readonly number[];
  /** Index into `figure.tints`. */
  readonly tint: readonly number[];
  /** Optional verification mode, see `WalkerCheckRow`. */
  readonly checkRow: WalkerCheckRow;
}

/**
 * Verification mode for "per-instance clip and offset" (S1 Must row 4). When an engine is
 * asked to show the check row, the first `count` walkers stand still in one west-to-east row
 * centred on (gx, gy), facing south, drawn `scale` times larger. The first half plays clip 0,
 * the second half clip 1; within each half walker k has frame offset
 * floor(k * clip.frames / (count / 2)). All other walkers behave as usual.
 */
export interface WalkerCheckRow {
  readonly gx: number;
  readonly gy: number;
  readonly height: number;
  readonly spacing: number;
  readonly count: number;
  readonly scale: number;
}

export interface CameraPose {
  readonly gx: number;
  readonly gy: number;
  /** Half of the visible height in world units (orthographic). */
  readonly zoom: number;
  /** Horizontal direction from the target to the camera, in degrees from east towards north. */
  readonly headingDeg: number;
}

export interface CameraKey extends CameraPose {
  /** Seconds from the start of the path. */
  readonly t: number;
}

export interface CameraDescription {
  /** Angle between the view direction and straight down. */
  readonly tiltDeg: number;
  readonly headingsDeg: readonly number[];
  readonly zoomSteps: readonly number[];
  /** Fixed pose for screenshots. */
  readonly shot: CameraPose;
  /** Fixed pose that frames the walker check row. */
  readonly check: CameraPose;
  /** Scripted path. Values between keys are interpolated with smoothstep. */
  readonly path: { readonly durationSeconds: number; readonly keys: readonly CameraKey[] };
}

export interface SpikeSceneDescription {
  readonly format: typeof SPIKE_SCENE_FORMAT;
  readonly version: typeof SPIKE_SCENE_VERSION;
  readonly name: string;
  readonly seed: number;
  readonly terrain: TerrainDescription;
  readonly water: WaterDescription;
  readonly sun: SunDescription;
  readonly buildingMeshes: readonly BuildingMeshDescription[];
  readonly buildings: BuildingInstances;
  readonly figure: FigureDescription;
  readonly walkers: WalkerInstances;
  readonly camera: CameraDescription;
}

/** Minimal structural check for a loaded file. Throws with a readable reason. */
export function assertSpikeScene(value: unknown): asserts value is SpikeSceneDescription {
  if (typeof value !== "object" || value === null) {
    throw new Error("Scene description is not an object.");
  }
  const scene = value as Partial<SpikeSceneDescription>;
  if (scene.format !== SPIKE_SCENE_FORMAT || scene.version !== SPIKE_SCENE_VERSION) {
    throw new Error(`Unsupported scene description: ${String(scene.format)} v${String(scene.version)}.`);
  }
  const terrain = scene.terrain;
  if (!terrain || terrain.heights.length !== (terrain.size + 1) * (terrain.size + 1)) {
    throw new Error("Scene description: terrain heights have the wrong length.");
  }
  if (terrain.kinds.length !== terrain.size * terrain.size) {
    throw new Error("Scene description: terrain kinds have the wrong length.");
  }
  if (!scene.buildings || scene.buildings.mesh.length !== scene.buildings.count) {
    throw new Error("Scene description: building arrays have the wrong length.");
  }
  if (!scene.walkers || scene.walkers.path.length !== scene.walkers.count) {
    throw new Error("Scene description: walker arrays have the wrong length.");
  }
}
