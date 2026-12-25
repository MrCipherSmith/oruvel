// Shell values of the settings and of the cost of the picture. None of them reaches the
// simulation. Each with the reason for its starting value; all are provisional until the game
// has been measured on the devices it is for (the software renderer of the browser checks
// counts pixels and triangles exactly and says nothing about a graphics card's speed).

import type { PicturePreset } from "@rc/ui";

export interface PresetTunables {
  /** Render pixels per CSS pixel: this share of the display's own ... */
  readonly ofDisplay: number;
  /** ... and never more than this (REN-M12). */
  readonly mostRatio: number;
  /** The light form of fires and smoke on every device; without it only a device pressed by a finger gets it. */
  readonly lightFires: boolean;
  /** People have their simple bodies below this many pixels a tile; 0 leaves it to the table of figures (30). */
  readonly simplePeopleBelow: number;
}

export const PRESETS: Readonly<Record<PicturePreset, PresetTunables>> = {
  // Two pixels a side is where a phone's or a laptop's dense display stops looking sharper from
  // an arm's length; a phone's own 3 would be 2.25 times the pixels again.
  sharp: { ofDisplay: 1, mostRatio: 2, lightFires: false, simplePeopleBelow: 0 },
  // What the game drew before there was a choice: the cap REN-M12 names.
  balanced: { ofDisplay: 1, mostRatio: 1.5, lightFires: false, simplePeopleBelow: 0 },
  // Three quarters of a plain display is 56 % of its pixels, and names of things are the
  // interface's, which stays as sharp as it was; on a dense display one pixel for one CSS pixel
  // is 44 % of the usual picture or less. 60 pixels a tile takes in the zoom steps up to 54,
  // where a figure is some 30 pixels tall: there the simple bodies were compared by eye; the two
  // nearest steps show few people and keep the full ones.
  fast: { ofDisplay: 0.75, mostRatio: 1, lightFires: true, simplePeopleBelow: 60 },
};

export interface DrawTunables {
  /** A standing town is drawn at the full rate for so long after the last sign of the player. */
  readonly idleAfterMs: number;
  /** After that a new frame comes no sooner than this. */
  readonly idleFrameMs: number;
}

export const DRAW_TUNABLES: DrawTunables = {
  // Long enough for the eased end of any move of the view and for a hand that only paused.
  idleAfterMs: 2000,
  // Four a second: whatever changes without the player (a sign, a card's glow on the map) is
  // there within a quarter of a second, for a fifteenth of the work of a 60 Hz display.
  idleFrameMs: 250,
};

export interface SlowTunables {
  /** The first frames after a town opens are not judged: shaders are compiled then. */
  readonly warmUpMs: number;
  /** One look at the rate: the frames of so much running time. */
  readonly windowMs: number;
  /** Fewer frames a second than this in a look is slow. */
  readonly slowBelowFps: number;
  /** So many slow looks one after the other, and the picture stays slow. */
  readonly looks: number;
}

export const SLOW_TUNABLES: SlowTunables = {
  warmUpMs: 10_000,
  windowMs: 10_000,
  // FR-SET-03 says "below 30". A device that saves its battery is held at exactly 30 and draws
  // without strain, and its frames count out at 29 and a bit: two below keeps it out.
  slowBelowFps: 28,
  // Half a minute on end: a large fire or another program for a moment is no reason to ask.
  looks: 3,
};

/** The least room a size of the interface needs, in CSS pixels at 100 %, by the shape of the window. */
export interface RoomTunables {
  readonly width: number;
  readonly height: number;
}

export const ROOM: Readonly<Record<"full" | "low" | "tall", RoomTunables>> = {
  // 130 % on 1280x800 must hold (FR-A11Y-01): that is a window of 984 x 615 at 100 %.
  full: { width: 980, height: 610 },
  // The narrowest phone held sideways the low arrangement was drawn for is 667 px wide, and
  // 330 px high is what two rows of controls and a readable map between them take.
  low: { width: 667, height: 320 },
  // The upright arrangement was drawn for 360 px and more. At 349 (115 % on 402) the last
  // button of the dock is cut: looked at in the browser check. Phones from 414 px have 115 %.
  tall: { width: 360, height: 640 },
};

/** The page waits so long at most for the settings: a store that does not answer must not hold the title up. */
export const SETTINGS_WAIT_MS = 400;
/** A picture that was taken away and is not back after this is not waited for any longer: the page offers to start again. */
export const PICTURE_BACK_MS = 10_000;
