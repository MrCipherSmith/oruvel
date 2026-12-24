// Evaluates the stand-in figure's clips (pure). The description stores clips as sine tracks;
// this turns one frame into bone channel values. Engines build their own bone matrices.

import type { FigureClip, FigureDescription } from "./sceneDescription.js";

/** Per bone: rx, ry, rz in radians and ty in figure units, 4 numbers per bone. */
export function evaluateClipFrame(figure: FigureDescription, clip: FigureClip, frame: number, out: Float32Array): void {
  out.fill(0, 0, figure.bones.length * 4);
  for (const track of clip.tracks) {
    const value = track.offset + track.amplitude * Math.sin(2 * Math.PI * ((track.cycles * frame) / clip.frames + track.phase));
    const slot = track.bone * 4;
    if (track.channel === "rx") {
      out[slot] = (out[slot] ?? 0) + (value * Math.PI) / 180;
    } else if (track.channel === "ry") {
      out[slot + 1] = (out[slot + 1] ?? 0) + (value * Math.PI) / 180;
    } else if (track.channel === "rz") {
      out[slot + 2] = (out[slot + 2] ?? 0) + (value * Math.PI) / 180;
    } else {
      out[slot + 3] = (out[slot + 3] ?? 0) + value;
    }
  }
}
