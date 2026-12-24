// The view port: everything the input layer asks of the map view. The renderer implements
// it at the join (M1-27, M1-28); the input router and the tools never see the engine.
// Screen points are CSS pixels from the top-left corner of the window.

/** A tile of the map. */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

/** Camera position: the tile under the middle of the view, one of the fixed zoom steps, one of four headings. */
export interface CameraPose {
  /** Map coordinates of the view's centre; fractions are allowed. */
  readonly centreX: number;
  readonly centreY: number;
  /** Zoom step, counted from 0, the nearest (FR-UI-08); the view knows how many there are. */
  readonly zoomStep: number;
  /** Heading as a quarter-turn count, 0 to 3. */
  readonly heading: number;
}

export interface ViewPort {
  /**
   * Moves the view by a distance measured on the screen: `dx` pixels to the right, `dy`
   * pixels down. A drag of the ground passes the pointer's movement negated; a scroll in
   * "move view" passes the scroll deltas as they are.
   */
  panByPixels(dx: number, dy: number): void;
  /**
   * Keeps moving the view in a screen direction until told otherwise: held pan keys. Each
   * part is -1, 0 or 1; `right` 1 moves the view right, `up` 1 moves it up the screen.
   * (0, 0) stops. The view chooses the speed for its zoom step and clamps to the map; `pace`
   * multiplies it (1 when it is left out).
   */
  setPanVelocity(right: number, up: number, pace?: number): void;
  /**
   * One fixed zoom step: 1 nearer, -1 farther. With a screen point the change
   * is centred on it (the pointer); without one, on the middle of the view.
   */
  zoomStep(direction: 1 | -1, anchorX?: number, anchorY?: number): void;
  /** A quarter turn: 1 clockwise, -1 counter-clockwise; the centre tile stays. */
  rotateStep(direction: 1 | -1): void;
  /** The tile under a screen point, or null when the point is not over the map. */
  pickTile(x: number, y: number): Tile | null;
  /** The pose now; for the save's interface section and for tests. */
  camera(): CameraPose;
  /** Jumps to a pose ("go to", loading a save); parts left out stay as they are. */
  setCamera(pose: Partial<CameraPose>): void;
}
