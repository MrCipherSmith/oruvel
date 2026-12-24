// Typed results of the map codec and of the join with the simulation. Like the save
// package, nothing here throws for damaged or foreign data: the caller gets a failure with
// a reason code. `detail` is for logs only.

export const MAP_FAILURE_REASONS = [
  "map.corrupt.badJson",
  "map.corrupt.badField",
  "map.corrupt.badLayerTable",
  "map.corrupt.badLayersFile",
  "map.corrupt.unknownLayer",
  "map.corrupt.layerMismatch",
  "map.corrupt.layerHashMismatch",
  "map.corrupt.hashMismatch",
  "map.corrupt.badValue",
  "map.corrupt.frozenHashMismatch",
  "map.unsupported.format",
  "map.unsupported.versionTooNew",
  "map.unsupported.versionTooOld",
  "map.unsupported.notEncodable",
  "map.join.missionMismatch",
  "map.join.unknownTerrain",
  "map.join.floodMismatch",
] as const;
export type MapFailureReason = (typeof MAP_FAILURE_REASONS)[number];

export interface MapFailure {
  readonly ok: false;
  readonly reason: MapFailureReason;
  readonly detail: string;
}

export interface MapSuccess<T> {
  readonly ok: true;
  readonly value: T;
}

export type MapResult<T> = MapSuccess<T> | MapFailure;

export function mapOk<T>(value: T): MapSuccess<T> {
  return { ok: true, value };
}

export function mapFail(reason: MapFailureReason, detail = ""): MapFailure {
  return { ok: false, reason, detail };
}
