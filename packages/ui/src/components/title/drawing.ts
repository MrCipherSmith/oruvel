/** The title's picture while it is on the page, however it is drawn. */
export interface Drawing {
  /** Nothing moves until `wake`: a sheet is read over the picture. */
  rest(): void;
  wake(): void;
  /** A town is being opened: what is drawn stays, and the graphics memory is given back. */
  settle(): void;
  stop(): void;
}
