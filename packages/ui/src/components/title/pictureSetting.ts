// How the title's picture is drawn on this device: pure decisions, no page and no canvas here.
// The numbers are for the picture alone and touch no rule of the game. They are first values,
// chosen so that a phone draws about a third of what a desktop does; none has been measured on
// a real graphics card yet.

/** The shape of the window a picture is composed for, as `data-rc-window` names it. */
export type PictureShape = "full" | "tall" | "low";

export function pictureShape(width: number, height: number): PictureShape {
  if (width < 500) return "tall";
  return height < 500 ? "low" : "full";
}

/** What the page's address may ask for: the painted still picture, or the moving one whatever the device says. */
export type PictureAsked = "still" | "living";

export interface PictureFacts {
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  /** The player's system asks for less movement. */
  readonly lessMovement: boolean;
  /** "software": the browser draws 3D without a graphics card. */
  readonly graphics: "none" | "software" | "hardware";
  /** Processor cores the browser tells of, or null. */
  readonly cores: number | null;
  readonly asked: PictureAsked | null;
}

/**
 * living: drawn on and on. held: drawn once by the same renderer. painted: drawn once
 * without WebGL.
 */
export type PictureWay = "living" | "held" | "painted";

export interface PictureSetting {
  readonly way: PictureWay;
  /** Drawn pixels to one pixel of the page. */
  readonly pixelRatio: number;
  readonly figures: number;
  /** Shortest time from one drawn frame to the next. */
  readonly frameMs: number;
  readonly shadowSide: number;
  /** The shadows are drawn anew with every so many frames. */
  readonly shadowEvery: number;
}

/** Whether the name a browser gives its renderer is that of a program and not of a graphics card. */
export function drawsInSoftware(renderer: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
}

interface Load {
  readonly mostRatio: number;
  readonly mostPixels: number;
  readonly figures: number;
  readonly frameMs: number;
  readonly shadowSide: number;
  readonly shadowEvery: number;
}

const FULL: Load = { mostRatio: 2, mostPixels: 2_600_000, figures: 5, frameMs: 1000 / 30, shadowSide: 2048, shadowEvery: 1 };
const LIGHT: Load = { mostRatio: 1.5, mostPixels: 1_100_000, figures: 3, frameMs: 1000 / 24, shadowSide: 1024, shadowEvery: 3 };
/** Without a graphics card one core draws every pixel. */
const PAINTED: Load = { mostRatio: 1.5, mostPixels: 1_100_000, figures: 3, frameMs: 0, shadowSide: 512, shadowEvery: 1 };
/** From this pixel ratio on a display is taken for a handheld's. */
const DENSE = 2.5;
const FEW_CORES = 4;

function settingOf(way: PictureWay, load: Load, facts: PictureFacts): PictureSetting {
  const area = Math.max(1, facts.width * facts.height);
  return {
    way,
    pixelRatio: Math.min(facts.pixelRatio > 0 ? facts.pixelRatio : 1, load.mostRatio, Math.sqrt(load.mostPixels / area)),
    figures: load.figures, frameMs: load.frameMs, shadowSide: load.shadowSide, shadowEvery: load.shadowEvery,
  };
}

/** A small or dense display, or few cores: the lighter load from the first frame. */
function wantsLight(facts: PictureFacts): boolean {
  return pictureShape(facts.width, facts.height) !== "full" || facts.pixelRatio >= DENSE || (facts.cores !== null && facts.cores <= FEW_CORES);
}

export function pictureSetting(facts: PictureFacts): PictureSetting {
  if (facts.graphics === "none" || facts.asked === "still") return settingOf("painted", PAINTED, facts);
  const load = wantsLight(facts) ? LIGHT : FULL;
  if (facts.lessMovement) return settingOf("held", load, facts);
  if (facts.asked === "living") return settingOf("living", load, facts);
  return facts.graphics === "software" ? settingOf("held", LIGHT, facts) : settingOf("living", load, facts);
}

/** What follows when the frames come too slowly: the lighter load, and after it a picture that stands. */
export function lighterSetting(setting: PictureSetting, facts: PictureFacts): PictureSetting {
  if (setting.way !== "living") return setting;
  const light = settingOf("living", LIGHT, facts);
  return setting.figures > light.figures || setting.pixelRatio > light.pixelRatio ? light : { ...setting, way: "held" };
}

const FEWEST_GAPS = 4;
const ENOUGH_GAPS = 12;
const ENOUGH_MS = 1500;
/** So many times the wanted time between two frames is too slow to look alive. */
const TOO_SLOW = 1.7;
/** Two frames in a row this far apart: no lighter load helps, and nobody should wait to have that measured. */
const HOPELESS_MS = 700;

/** Judges the times between drawn frames. The middle one counts, so one long stop (code being read) does not. */
export function judgeFrames(gaps: readonly number[], frameMs: number): "wait" | "fine" | "slow" | "hopeless" {
  if (gaps.length >= 2 && gaps.slice(-2).every((gap) => gap >= HOPELESS_MS)) return "hopeless";
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  if (gaps.length < FEWEST_GAPS || (gaps.length < ENOUGH_GAPS && total < ENOUGH_MS)) return "wait";
  const middle = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)] ?? 0;
  return middle > frameMs * TOO_SLOW ? "slow" : "fine";
}
