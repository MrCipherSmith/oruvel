// The map-sized ground-state texture (REN-M10): one RGBA8 texel per tile, sampled by the
// terrain and water shaders. The view keeps a CPU mirror and uploads only the rectangle that
// changed (`texSubImage2D`), so a flood that moves along one band does not re-send the map.
//
//   R  flood depth of the tile in height steps, as the simulation's `flood` layer says
//   G  fertility, 0..255
//   B  two things in one byte (see `highlightByte` in groundMath.ts): the tile highlight
//      (0 none, HIGHLIGHT_OK, HIGHLIGHT_BLOCKED, HIGHLIGHT_WARN: the ghost's footprint;
//      HIGHLIGHT_CLEAR: what a clearing would remove; HIGHLIGHT_OFF_LEVEL and
//      HIGHLIGHT_ON_LEVEL: a footprint on two levels), the reach wash (the ground a
//      water source serves) and the placement mark (where the tool in hand may stand).
//      Each is written without touching the others.
//   A  ground height in steps (static; the water shader reads its depth from it)

import { Constants } from "@babylonjs/core/Engines/constants.js";
import type { ThinEngine } from "@babylonjs/core/Engines/thinEngine.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import type { Scene } from "@babylonjs/core/scene.js";

import {
  HIGHLIGHT_SCALE, WASH_VALUE, copyLayerToChannel, emptyRect, highlightByte, markByte, rectIsEmpty, type LayerLike, type TileRect,
} from "./groundMath.js";

export const CHANNEL_FLOOD = 0;
export const CHANNEL_FERTILITY = 1;
export const CHANNEL_HIGHLIGHT = 2;
export const CHANNEL_HEIGHT = 3;
/** Flood depths above this many steps read the same in the shader. */
export const FLOOD_DEPTH_MAX = 15;
export { HIGHLIGHT_BLOCKED, HIGHLIGHT_CLEAR, HIGHLIGHT_NONE, HIGHLIGHT_OFF_LEVEL, HIGHLIGHT_OK, HIGHLIGHT_ON_LEVEL, HIGHLIGHT_SCALE, HIGHLIGHT_WARN, MARK_FAIR, MARK_GOOD, MARK_MAX, MARK_NONE, MARK_POOR, MARK_ROAD_FIRST, WASH_CODE } from "./groundMath.js";

/** A rectangle of tiles without a code (the reach wash). */
export interface WashRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A rectangle of tiles (north-west corner and size) and the highlight code it gets. */
export interface HighlightMark {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly code: number;
}

export class GroundState {
  readonly texture: RawTexture;
  readonly width: number;
  readonly height: number;
  /** RGBA per tile, row-major. The view's own copy; the simulation never sees it. */
  readonly mirror: Uint8Array;
  /**
   * What the ground is covered with, one texel per tile, read with linear filtering so that
   * neighbours run into each other in one read: the colour of the kind of ground, and in the
   * alpha channel the fertility again. `setCover` gives the colours, once.
   */
  readonly cover: RawTexture;
  private readonly coverMirror: Uint8Array;
  /** Number of sub-rectangle uploads and of texels sent since creation (for the dev overlay). */
  uploads = 0;
  texelsUploaded = 0;
  private readonly scratch: Uint8Array;
  /** The rectangles that carry the reach wash now. */
  private washed: readonly WashRect[] = [];
  private readonly dirty: TileRect = { x0: 1, y0: 1, x1: 0, y1: 0 };
  private readonly engine: ThinEngine;

  constructor(scene: Scene, engine: ThinEngine, width: number, height: number, heightSteps: LayerLike) {
    this.engine = engine;
    this.width = width;
    this.height = height;
    this.mirror = new Uint8Array(width * height * 4);
    this.scratch = new Uint8Array(width * height * 4);
    for (let t = 0; t < width * height; t++) {
      this.mirror[t * 4 + CHANNEL_HEIGHT] = Math.min(255, Math.max(0, heightSteps[t] ?? 0));
    }
    this.coverMirror = new Uint8Array(width * height * 4);
    const make = (name: string, data: Uint8Array, sampling: number): RawTexture => {
      const texture = RawTexture.CreateRGBATexture(data, width, height, scene, false, false, sampling, Constants.TEXTURETYPE_UNSIGNED_BYTE);
      texture.name = name;
      texture.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
      texture.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
      return texture;
    };
    this.texture = make("ground-state", this.mirror, Constants.TEXTURE_NEAREST_SAMPLINGMODE);
    this.cover = make("ground-cover", this.coverMirror, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  }

  /** The colour of every tile's kind of ground, sRGB 0..1. */
  setCover(colorOf: (tile: number) => readonly [number, number, number]): void {
    for (let t = 0; t < this.width * this.height; t++) {
      const color = colorOf(t);
      for (let i = 0; i < 3; i++) this.coverMirror[t * 4 + i] = Math.round((color[i] ?? 0) * 255);
    }
    this.send(this.cover, this.coverMirror, { x0: 0, y0: 0, x1: this.width - 1, y1: this.height - 1 });
  }

  /** Brings one channel in line with a simulation layer and uploads what changed. */
  syncLayer(channel: number, layer: LayerLike, maxValue: number): void {
    copyLayerToChannel(layer, this.width, this.height, this.mirror, channel, maxValue, this.dirty);
    this.upload(this.dirty);
    if (channel === CHANNEL_FERTILITY && !rectIsEmpty(this.dirty)) {
      for (let y = this.dirty.y0; y <= this.dirty.y1; y++) {
        for (let x = this.dirty.x0; x <= this.dirty.x1; x++) {
          const at = (y * this.width + x) * 4;
          this.coverMirror[at + 3] = this.mirror[at + CHANNEL_FERTILITY] ?? 0;
        }
      }
      this.send(this.cover, this.coverMirror, this.dirty);
    }
  }

  /** Writes a highlight code into a tile rectangle (clipped to the map) and uploads it. */
  setHighlight(x0: number, y0: number, x1: number, y1: number, code: number): void {
    const rect = this.dirty;
    rect.x0 = Math.max(0, x0);
    rect.y0 = Math.max(0, y0);
    rect.x1 = Math.min(this.width - 1, x1);
    rect.y1 = Math.min(this.height - 1, y1);
    if (rectIsEmpty(rect)) {
      return;
    }
    for (let y = rect.y0; y <= rect.y1; y++) {
      for (let x = rect.x0; x <= rect.x1; x++) {
        const at = (y * this.width + x) * 4 + CHANNEL_HIGHLIGHT;
        this.mirror[at] = highlightByte(this.mirror[at] ?? 0, code);
      }
    }
    this.upload(rect);
    emptyRect(rect);
  }

  /**
   * Writes several highlight rectangles, later ones over earlier ones, and uploads their
   * common bounds once (a road drag changes dozens of single tiles per pointer move).
   */
  setHighlights(marks: readonly HighlightMark[]): void {
    const bounds = this.dirty;
    emptyRect(bounds);
    for (const mark of marks) {
      const x0 = Math.max(0, mark.x);
      const y0 = Math.max(0, mark.y);
      const x1 = Math.min(this.width - 1, mark.x + mark.w - 1);
      const y1 = Math.min(this.height - 1, mark.y + mark.h - 1);
      if (x0 > x1 || y0 > y1) {
        continue;
      }
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const at = (y * this.width + x) * 4 + CHANNEL_HIGHLIGHT;
          this.mirror[at] = highlightByte(this.mirror[at] ?? 0, mark.code);
        }
      }
      const fresh = rectIsEmpty(bounds);
      bounds.x0 = fresh ? x0 : Math.min(bounds.x0, x0);
      bounds.y0 = fresh ? y0 : Math.min(bounds.y0, y0);
      bounds.x1 = fresh ? x1 : Math.max(bounds.x1, x1);
      bounds.y1 = fresh ? y1 : Math.max(bounds.y1, y1);
    }
    this.upload(bounds);
    emptyRect(bounds);
  }

  /**
   * The reach wash: these rectangles (clipped to the map) carry it and no other tile does.
   * Highlights keep their codes. An empty list takes the wash away.
   */
  setWash(rects: readonly WashRect[]): void {
    if (this.washed.length === 0 && rects.length === 0) {
      return;
    }
    const bounds = this.dirty;
    emptyRect(bounds);
    const write = (rect: WashRect, on: boolean): void => {
      const x0 = Math.max(0, rect.x);
      const y0 = Math.max(0, rect.y);
      const x1 = Math.min(this.width - 1, rect.x + rect.w - 1);
      const y1 = Math.min(this.height - 1, rect.y + rect.h - 1);
      if (x0 > x1 || y0 > y1) {
        return;
      }
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const at = (y * this.width + x) * 4 + CHANNEL_HIGHLIGHT;
          const code = (this.mirror[at] ?? 0) % WASH_VALUE;
          this.mirror[at] = on ? code + WASH_VALUE : code;
        }
      }
      const fresh = rectIsEmpty(bounds);
      bounds.x0 = fresh ? x0 : Math.min(bounds.x0, x0);
      bounds.y0 = fresh ? y0 : Math.min(bounds.y0, y0);
      bounds.x1 = fresh ? x1 : Math.max(bounds.x1, x1);
      bounds.y1 = fresh ? y1 : Math.max(bounds.y1, y1);
    };
    for (const rect of this.washed) write(rect, false);
    for (const rect of rects) write(rect, true);
    this.washed = rects.map(({ x, y, w, h }) => ({ x, y, w, h }));
    this.upload(bounds);
    emptyRect(bounds);
  }

  /**
   * The placement marks: one value per tile (MARK_*), or null for none. Only the rows and
   * columns in which a mark changed are uploaded. Returns the number of marked tiles.
   */
  setMarks(marks: ArrayLike<number> | null): number {
    const bounds = this.dirty;
    emptyRect(bounds);
    let marked = 0;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const tile = y * this.width + x;
        const at = tile * 4 + CHANNEL_HIGHLIGHT;
        const old = this.mirror[at] ?? 0;
        const next = markByte(old, marks === null ? 0 : (marks[tile] ?? 0));
        if (next % HIGHLIGHT_SCALE !== 0) marked += 1;
        if (next === old) continue;
        this.mirror[at] = next;
        const fresh = rectIsEmpty(bounds);
        bounds.x0 = fresh ? x : Math.min(bounds.x0, x);
        bounds.y0 = fresh ? y : Math.min(bounds.y0, y);
        bounds.x1 = fresh ? x : Math.max(bounds.x1, x);
        bounds.y1 = fresh ? y : Math.max(bounds.y1, y);
      }
    }
    this.upload(bounds);
    emptyRect(bounds);
    return marked;
  }

  /** Sends the whole mirror again: after the graphics memory was lost. */
  uploadAll(): void {
    const all = { x0: 0, y0: 0, x1: this.width - 1, y1: this.height - 1 };
    this.upload(all);
    this.send(this.cover, this.coverMirror, all);
  }

  private upload(rect: TileRect): void {
    if (!this.send(this.texture, this.mirror, rect)) return;
    this.uploads++;
    this.texelsUploaded += (rect.x1 - rect.x0 + 1) * (rect.y1 - rect.y0 + 1);
  }

  private send(texture: RawTexture, mirror: Uint8Array, rect: TileRect): boolean {
    const internal = texture.getInternalTexture();
    if (rectIsEmpty(rect) || !internal) {
      return false;
    }
    const w = rect.x1 - rect.x0 + 1;
    const h = rect.y1 - rect.y0 + 1;
    const rowBytes = w * 4;
    for (let row = 0; row < h; row++) {
      const from = ((rect.y0 + row) * this.width + rect.x0) * 4;
      this.scratch.set(mirror.subarray(from, from + rowBytes), row * rowBytes);
    }
    this.engine.updateTextureData(internal, this.scratch, rect.x0, rect.y0, w, h);
    return true;
  }
}
