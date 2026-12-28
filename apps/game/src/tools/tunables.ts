// Shell values of the tools (PRD 7.1 tunables). They never reach the core.

export interface ToolTunables {
  /** `ui.demolishConfirmCount`: a demolish of more buildings than this asks first (FR-ROAD-07). */
  readonly demolishConfirmCount: number;
  /** A demolish of more road tiles than this asks first: a long stretch of street is a slip more often than a wish. */
  readonly demolishConfirmRoadTiles: number;
  /**
   * Ticks after a clearing in which it can still be taken back (`clearingUndo.ts`): the town
   * lives these ticks again in one frame when it is.
   */
  readonly undoClearingTicks: number;
  /** The longest path, in new tiles, that a building placed off the road brings along to work (D_no_traps_in_building). */
  readonly ownPathTiles: number;
}

export const TOOL_TUNABLES: ToolTunables = {
  // The PRD's provisional value: a slip of the hand over a few sheds is forgiven by the
  // refund window, a swept-away block is asked about.
  demolishConfirmCount: 8,
  // Twice the eight of the buildings: a street between two crossings of a first town is 6 to
  // 12 tiles, and a drag that takes more than one such stretch is asked about. Provisional.
  demolishConfirmRoadTiles: 16,
  // The undo chip stands for twenty seconds (`undoChipSeconds`): 200 ticks at 1x, 800 at 4x.
  // A town of 250 residents goes back and lives 800 ticks again in 4 ms (median; worst of
  // fifteen 20 ms; `pnpm --filter @rc/settler save-cost`): one frame at worst, and nothing
  // at all for the usual "oh no" within two seconds. The copy of the town kept for it takes
  // 0.1 ms at the clearing. Provisional.
  undoClearingTicks: 800,
  // The traps seen in play were one and two tiles wide: a stall set beside a street and not at it.
  // Four covers those with room for a bend round a neighbour, and costs less than a stall; what
  // lies farther off is a street of its own, which the player should draw. Provisional.
  ownPathTiles: 4,
};

/**
 * Tiles around the valley's entry that belong to its waymark: the post and its ring are drawn
 * larger than their tile, so the pointer shows the entry's name there, and a click there
 * opens the entry's panel (when no building or walker stands on the tile). 1 covers the ring
 * at the nearer zoom steps and the foot of the post at the far ones.
 */
export const ENTRY_REACH_TILES = 1;
