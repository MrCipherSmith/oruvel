// A small software rasteriser for contact sheets: orthographic camera, depth buffer, back-face
// culling, the style guide's sun and hemispheric ambient. It exists so that a sheet can be made
// in Node with no GPU; it is a review tool, not the game renderer.

import { CAMERA, LIGHT, linearToSrgbByte } from "@rc/asset-kit";

export interface RasterMesh {
  readonly positions: ArrayLike<number>;
  readonly normals: ArrayLike<number>;
  /** Linear-light RGB per vertex. */
  readonly colours: ArrayLike<number>;
  readonly indices: ArrayLike<number>;
}

export interface View {
  /** Screen position (in output pixels) of the world origin. */
  readonly originX: number;
  readonly originY: number;
  /** Output pixels per world unit. */
  readonly scale: number;
  readonly headingDegrees?: number;
  readonly tiltFromVertical?: number;
}

type V3 = readonly [number, number, number];

export interface Basis {
  readonly right: V3;
  readonly up: V3;
  /** From the scene towards the eye. */
  readonly toEye: V3;
}

export function cameraBasis(headingDegrees: number = CAMERA.headingDegrees, tiltFromVertical: number = CAMERA.tiltFromVertical): Basis {
  const az = (headingDegrees * Math.PI) / 180;
  const el = ((90 - tiltFromVertical) * Math.PI) / 180;
  const toEye: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const right: V3 = [Math.cos(az), 0, -Math.sin(az)];
  // up = toEye x right
  const up: V3 = [
    toEye[1] * right[2] - toEye[2] * right[1],
    toEye[2] * right[0] - toEye[0] * right[2],
    toEye[0] * right[1] - toEye[1] * right[0],
  ];
  return { right, up, toEye };
}

function dot(a: V3, x: number, y: number, z: number): number {
  return a[0] * x + a[1] * y + a[2] * z;
}

const SUN_LENGTH = Math.hypot(LIGHT.sunDirection[0], LIGHT.sunDirection[1], LIGHT.sunDirection[2]);
const SUN: V3 = [LIGHT.sunDirection[0] / SUN_LENGTH, LIGHT.sunDirection[1] / SUN_LENGTH, LIGHT.sunDirection[2] / SUN_LENGTH];

/** Linear-light shading of the style guide: hemispheric ambient plus one sun. */
export function shade(albedo: V3, nx: number, ny: number, nz: number): V3 {
  const sun = Math.max(0, dot(SUN, nx, ny, nz)) * LIGHT.sunIntensity;
  const k = 0.5 + 0.5 * ny;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const ambient = (LIGHT.ambientGround[c] ?? 0) * (1 - k) + (LIGHT.ambientSky[c] ?? 0) * k;
    out[c] = (albedo[c] ?? 0) * (ambient + sun * (LIGHT.sunColour[c] ?? 0));
  }
  return out;
}

/** A linear-light colour buffer with a depth buffer, supersampled for smooth edges. */
export class Canvas {
  readonly w: number;
  readonly h: number;
  private readonly colour: Float32Array;
  private readonly depth: Float32Array;

  constructor(readonly width: number, readonly height: number, readonly supersample = 3) {
    this.w = width * supersample;
    this.h = height * supersample;
    this.colour = new Float32Array(this.w * this.h * 3).fill(-1);
    this.depth = new Float32Array(this.w * this.h).fill(-Infinity);
  }

  draw(mesh: RasterMesh, view: View): void {
    const basis = cameraBasis(view.headingDegrees, view.tiltFromVertical);
    const ss = this.supersample;
    const scale = view.scale * ss;
    const ox = view.originX * ss;
    const oy = view.originY * ss;
    const { positions: p, normals: n, colours: col, indices } = mesh;
    const sx = [0, 0, 0], sy = [0, 0, 0], sz = [0, 0, 0];
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const ids = [indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0];
      for (let v = 0; v < 3; v++) {
        const i = (ids[v] ?? 0) * 3;
        const x = p[i] ?? 0, y = p[i + 1] ?? 0, z = p[i + 2] ?? 0;
        sx[v] = ox + dot(basis.right, x, y, z) * scale;
        sy[v] = oy - dot(basis.up, x, y, z) * scale;
        sz[v] = dot(basis.toEye, x, y, z);
      }
      const [x0, x1, x2] = sx as [number, number, number];
      const [y0, y1, y2] = sy as [number, number, number];
      // Screen Y points down, so a front face (counter-clockwise in the world) has negative area here.
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (area >= 0) continue;
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
      const maxX = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
      const maxY = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1, y2)));
      const [i0, i1, i2] = ids as [number, number, number];
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          const cx = px + 0.5, cy = py + 0.5;
          const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area;
          const w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * (sz[0] ?? 0) + w1 * (sz[1] ?? 0) + w2 * (sz[2] ?? 0);
          const o = py * this.w + px;
          if (z <= (this.depth[o] ?? 0)) continue;
          this.depth[o] = z;
          let nx = w0 * (n[i0 * 3] ?? 0) + w1 * (n[i1 * 3] ?? 0) + w2 * (n[i2 * 3] ?? 0);
          let ny = w0 * (n[i0 * 3 + 1] ?? 0) + w1 * (n[i1 * 3 + 1] ?? 0) + w2 * (n[i2 * 3 + 1] ?? 0);
          let nz = w0 * (n[i0 * 3 + 2] ?? 0) + w1 * (n[i1 * 3 + 2] ?? 0) + w2 * (n[i2 * 3 + 2] ?? 0);
          const len = Math.hypot(nx, ny, nz) || 1;
          nx /= len;
          ny /= len;
          nz /= len;
          const lit = shade([col[i0 * 3] ?? 0, col[i0 * 3 + 1] ?? 0, col[i0 * 3 + 2] ?? 0], nx, ny, nz);
          this.colour[o * 3] = lit[0];
          this.colour[o * 3 + 1] = lit[1];
          this.colour[o * 3 + 2] = lit[2];
        }
      }
    }
  }

  /** Resolves to RGBA8 (sRGB). Pixels nothing was drawn on are transparent. */
  resolve(): Uint8Array {
    const ss = this.supersample;
    const out = new Uint8Array(this.width * this.height * 4);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        let r = 0, g = 0, b = 0, covered = 0;
        for (let sy = 0; sy < ss; sy++) {
          for (let sx = 0; sx < ss; sx++) {
            const o = ((y * ss + sy) * this.w + (x * ss + sx)) * 3;
            const cr = this.colour[o] ?? -1;
            if (cr < 0) continue;
            r += cr;
            g += this.colour[o + 1] ?? 0;
            b += this.colour[o + 2] ?? 0;
            covered += 1;
          }
        }
        if (covered === 0) continue;
        const o = (y * this.width + x) * 4;
        out[o] = linearToSrgbByte(r / covered);
        out[o + 1] = linearToSrgbByte(g / covered);
        out[o + 2] = linearToSrgbByte(b / covered);
        out[o + 3] = Math.round((covered / (ss * ss)) * 255);
      }
    }
    return out;
  }
}

/** Screen-space box (in output pixels, relative to the origin) of a world-space box. */
export function projectBox(
  min: V3, max: V3, scale: number, headingDegrees?: number, tiltFromVertical?: number,
): { left: number; right: number; top: number; bottom: number } {
  const basis = cameraBasis(headingDegrees, tiltFromVertical);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const x of [min[0], max[0]]) {
    for (const y of [min[1], max[1]]) {
      for (const z of [min[2], max[2]]) {
        const sx = dot(basis.right, x, y, z) * scale;
        const sy = -dot(basis.up, x, y, z) * scale;
        left = Math.min(left, sx);
        right = Math.max(right, sx);
        top = Math.min(top, sy);
        bottom = Math.max(bottom, sy);
      }
    }
  }
  return { left, right, top, bottom };
}
