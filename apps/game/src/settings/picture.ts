// The cost of the picture: what a preset asks of the view on this device, how often a frame is
// drawn, and whether the picture stays slow. Pure rules: no page, no clock, no engine here.

import type { PicturePreset, UiScale } from "@rc/ui";
import { UI_SCALES } from "@rc/ui";
import type { GameViewQuality } from "@rc/render-babylon";

import { DRAW_TUNABLES, PRESETS, ROOM, SLOW_TUNABLES, type DrawTunables, type SlowTunables } from "./tunables";

export interface DeviceFacts {
  /** The display's pixels for one CSS pixel. */
  readonly pixelRatio: number;
  /** The main pointer is a finger. */
  readonly byFinger: boolean;
}

export function qualityOf(preset: PicturePreset, device: DeviceFacts): GameViewQuality {
  const { ofDisplay, mostRatio, lightFires, simplePeopleBelow } = PRESETS[preset];
  const display = device.pixelRatio > 0 ? device.pixelRatio : 1;
  return {
    pixelRatio: Math.min(display * ofDisplay, mostRatio),
    // The sharp picture is asked for by name: a phone then gets the full fires as well.
    lightFires: lightFires || (device.byFinger && preset !== "sharp"),
    simplePeopleBelow,
  };
}

export interface DrawMoment {
  readonly paused: boolean;
  /** The page cannot be seen. */
  readonly hidden: boolean;
  /** Something on the picture moves by itself although the town stands. */
  readonly moving: boolean;
}

export interface DrawRate {
  /** The player did something, or something changed that must be seen at once. */
  touched(nowMs: number): void;
  /** Whether this frame is drawn. */
  draws(nowMs: number, moment: DrawMoment): boolean;
}

/** Every frame while the town runs or the player is at it, a few a second while it stands alone, none unseen (NFR-PERF-05). */
export function createDrawRate(tunables: DrawTunables = DRAW_TUNABLES): DrawRate {
  let touchedMs = Number.NEGATIVE_INFINITY;
  let drawnMs = Number.NEGATIVE_INFINITY;
  return {
    touched(nowMs) {
      touchedMs = nowMs;
    },
    draws(nowMs, { paused, hidden, moving }) {
      if (hidden) return false;
      if (!paused || moving) touchedMs = nowMs;
      if (nowMs - touchedMs >= tunables.idleAfterMs && nowMs - drawnMs < tunables.idleFrameMs) return false;
      drawnMs = nowMs;
      return true;
    },
  };
}

export interface SlowWatch {
  /** Every frame of a running town that is seen. True once, when the picture has stayed slow. */
  frame(sinceLastMs: number): boolean;
  /** The town stood or was out of sight: the frames before say nothing about those after. */
  broken(): void;
}

export function createSlowWatch(tunables: SlowTunables = SLOW_TUNABLES): SlowWatch {
  let warm = 0;
  let frames = 0;
  let passed = 0;
  let slow = 0;
  let told = false;
  const start = (): void => {
    frames = 0;
    passed = 0;
  };
  return {
    broken() {
      start();
      slow = 0;
    },
    frame(sinceLastMs) {
      if (told) return false;
      if (warm < tunables.warmUpMs) {
        warm += sinceLastMs;
        return false;
      }
      frames += 1;
      passed += sinceLastMs;
      if (passed < tunables.windowMs) return false;
      slow = (frames * 1000) / passed < tunables.slowBelowFps ? slow + 1 : 0;
      start();
      told = slow >= tunables.looks;
      return told;
    },
  };
}

/** The sizes of the interface a window has room for: 100 % always, a larger one where nothing is cut off. */
export function roomFor(box: { readonly width: number; readonly height: number }, shape: "full" | "low" | "tall"): UiScale[] {
  const least = ROOM[shape];
  return UI_SCALES.filter((scale) => scale === 100 || ((box.width * 100) / scale >= least.width && (box.height * 100) / scale >= least.height));
}

/** The chosen size, or the largest below it that this window has room for. */
export function shownScale(chosen: UiScale, room: readonly UiScale[]): UiScale {
  return [...room].reverse().find((scale) => scale <= chosen) ?? 100;
}
