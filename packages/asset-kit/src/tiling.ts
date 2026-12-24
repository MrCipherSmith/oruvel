// Which path piece stands on a tile, and how it is turned, given the tile's four neighbours.
//
// A path kind (the dirt path now, the paved road later) is one recipe with six variants. In the
// recipe's frame their arms reach these tile edges:
//
//   single    none (a lone patch)
//   end       +Z
//   straight  +Z and -Z
//   corner    +Z and +X
//   tee       +Z, +X and -X
//   cross     all four
//
// The contact sheet's tiling preview uses this table, and the renderer can use it too, so that
// the pieces are always joined the way they were drawn.

export const PATH_PIECES = ["single", "end", "straight", "corner", "tee", "cross"] as const;

export type PathPiece = (typeof PATH_PIECES)[number];

/** Arms of a piece in its recipe frame, in the order +Z, +X, -Z, -X. */
export const PATH_PIECE_ARMS: Readonly<Record<PathPiece, readonly [boolean, boolean, boolean, boolean]>> = {
  single: [false, false, false, false],
  end: [true, false, false, false],
  straight: [true, false, true, false],
  corner: [true, true, false, false],
  tee: [true, true, false, true],
  cross: [true, true, true, true],
};

export interface PathPlacement {
  readonly piece: PathPiece;
  /** Rotation about +Y in degrees; positive turns +Z towards +X, as in a recipe placement. */
  readonly rotY: 0 | 90 | 180 | 270;
}

const QUARTER_TURNS = [0, 90, 180, 270] as const;

/**
 * The piece and rotation for a tile whose neighbours on the +Z, +X, -Z and -X sides are path
 * tiles (true) or not. Of several equal answers the smallest rotation is returned.
 */
export function pathPlacement(pz: boolean, px: boolean, nz: boolean, nx: boolean): PathPlacement {
  const want = [pz, px, nz, nx];
  for (const piece of PATH_PIECES) {
    const arms = PATH_PIECE_ARMS[piece];
    for (let turns = 0; turns < 4; turns++) {
      // A quarter turn moves the arm at +Z to +X, the one at +X to -Z and so on.
      if (arms.every((arm, i) => want[(i + turns) % 4] === arm)) return { piece, rotY: QUARTER_TURNS[turns] ?? 0 };
    }
  }
  throw new Error("pathPlacement: no piece fits (unreachable)");
}
