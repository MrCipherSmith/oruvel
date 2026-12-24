// Numbers of the saves' shell side that are nobody's rule: how many yearly checkpoints a
// city keeps, how long a name may be, how long a notice stays. Each with the reason for its
// starting value; all provisional until a player has used them.

export interface SaveTunables {
  /** Yearly checkpoints kept per city; the oldest is replaced (FR-SAVE-03). */
  readonly checkpointRingSize: number;
  /** Longest name of a manual save, in characters as typed. */
  readonly maxNameLength: number;
  /** Real milliseconds the quill shows after the game saved by itself. */
  readonly quillMs: number;
  /** Real milliseconds "saved" stays after the player saved by hand. */
  readonly doneNoticeMs: number;
  /** Real milliseconds a failure stays unless it is put away: it has a sentence and a next step to read. */
  readonly failedNoticeMs: number;
  /** Real milliseconds a notice of the title and saves screens stays. */
  readonly frontNoticeMs: number;
}

export const SAVE_TUNABLES: SaveTunables = {
  // FR-SAVE-03 names three: this year's start, last year's and the one before.
  checkpointRingSize: 3,
  // A line of the saves list at the widest layout holds about 40 letters beside the kind;
  // the store itself takes up to 80 (`MAX_SAVE_NAME_LENGTH`).
  maxNameLength: 40,
  // Long enough to be seen at a glance, short enough to be gone before the next autosave of
  // a player who builds without a pause (1.5 s after a command, `AUTOSAVE_TUNABLES`).
  quillMs: 900,
  // One short line: read in a second, then two more to be sure it was seen.
  doneNoticeMs: 3500,
  // Two sentences, the second a thing to do; about fifteen words a language.
  failedNoticeMs: 12_000,
  // The same two sentences on a screen where nothing else moves; it also goes when a town is opened.
  frontNoticeMs: 9000,
};
