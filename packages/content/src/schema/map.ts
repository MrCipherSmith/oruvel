// Map and mission documents handed to `createSim`. Plain data only.

/**
 * A map as the simulation receives it. Terrain values are indices into the map's own
 * `terrainIds` table, so a map file stays valid when content tables are reordered or
 * extended; `createSim` remaps them to the current ContentDb.
 */
export interface MapDoc {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  /** Terrain string ids in the index order used by `layers.terrain`. */
  readonly terrainIds: readonly string[];
  readonly layers: {
    /** Row-major, `index = y * width + x`; values index `terrainIds`. */
    readonly terrain: Uint8Array;
    /** Row-major elevation in steps; the river bed is lowest. */
    readonly height: Uint8Array;
    /** Optional starting fertility, 0..255, row-major. Absent: every tile starts at 0. */
    readonly fertility?: Uint8Array;
    /** Optional resource spots, row-major: 0 = nothing, else index into `resourceIds` plus one. */
    readonly resource?: Uint8Array;
  };
  /** Resource string ids in the index order used by `layers.resource`. Absent: none. */
  readonly resourceIds?: readonly string[];
  /**
   * Optional height step of the water surface at low water on this map: river tiles lie at
   * or below it. When given it wins over the flood table's `lowWaterLevel` for this city.
   */
  readonly lowWaterLevel?: number;
  /**
   * Optional: the tile where migrant families walk in, and the tile where leaving families
   * walk out. Absent: the simulation takes the first walkable tile on the map's edge, going
   * round clockwise from the north-west corner, for both.
   */
  readonly entry?: { readonly x: number; readonly y: number };
  readonly exit?: { readonly x: number; readonly y: number };
}

/**
 * The least a mission is: what `createSim` asks for. A compiled mission file is a
 * `MissionSpec` (schema/types.ts), which extends this with start values, allowed buildings,
 * goals and the reference plan.
 */
export interface MissionDef {
  readonly id: string;
}
