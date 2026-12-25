// The drawing of the portraits (docs/style-guide.md, "Portraits of people"): a small software
// rasteriser with the light a face needs. Orthographic, a depth buffer, the palette's colours
// under one sun that casts a shadow, and a sky that reaches a hollow less than an open place.
// No engine, no graphics card, no clock and no chance: the same people give the same picture.
//
// Frame of the scene: x is a figure's right, y up, z ahead of it (left-handed, as the view's).

import { linearToSrgbByte } from "@rc/asset-kit";

type V3 = readonly [number, number, number];

export interface PortraitMesh {
  readonly positions: ArrayLike<number>;
  readonly normals: ArrayLike<number>;
  /** RGBA per vertex, sRGB 0..1. */
  readonly colors: ArrayLike<number>;
  readonly indices: ArrayLike<number>;
}

export interface PortraitLight {
  /** Where the sun stands: degrees to the right of the eye (to the left below 0), and above the ground. */
  readonly sunTurn: number;
  readonly sunLift: number;
  /** Linear light of the sun, of the open sky above and of the ground below: white under the sun shows the sum. */
  readonly sun: V3;
  readonly sky: V3;
  readonly ground: V3;
  /** From how many sides the sky is asked for. */
  readonly skyRays: number;
  /** How dark the ground is where neither reaches it, 0 to 1, and the colour of that dark, sRGB 0..1. */
  readonly shadow: number;
  readonly shadowColour: V3;
}

export interface PortraitView {
  /** Where the eye stands: degrees round from straight ahead towards the figure's right, and above the ground. */
  readonly turn: number;
  readonly lift: number;
  /** Clear margin on every side of the people, as a share of the picture's side: nothing they carry is ever cut. */
  readonly margin: number;
  /** Frames the picture from this height up and lets its edge cut what lies lower. Default 0: everything is seen. */
  readonly bust?: number;
}

interface Basis { readonly right: V3; readonly up: V3; readonly toward: V3 }

/** The axes of a screen whose eye stands `turn` degrees to the figure's right and `lift` above the ground. */
function basisOf(turn: number, lift: number): Basis {
  const a = (turn * Math.PI) / 180;
  const e = (lift * Math.PI) / 180;
  return {
    // Seen from the front, the figure's right is on the left of the screen.
    right: [-Math.cos(a), 0, Math.sin(a)],
    up: [-Math.sin(e) * Math.sin(a), Math.cos(e), -Math.sin(e) * Math.cos(a)],
    toward: [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)],
  };
}

const dot = (a: V3, x: number, y: number, z: number): number => a[0] * x + a[1] * y + a[2] * z;

/** Depth of what is nearest to a far light, on a square that holds the whole scene. */
class LightMap {
  private readonly depth: Float32Array;
  private readonly basis: Basis;
  private readonly scale: number;
  constructor(mesh: PortraitMesh, turn: number, lift: number, readonly cells: number, private readonly middle: V3, reach: number) {
    this.basis = basisOf(turn, lift);
    this.scale = cells / (2 * reach);
    this.depth = new Float32Array(cells * cells).fill(-Infinity);
    fill(mesh, this.basis, middle, this.scale, cells / 2, cells / 2, cells, false, (o, z) => {
      if (z > (this.depth[o] ?? 0)) this.depth[o] = z;
    });
  }
  get toward(): V3 {
    return this.basis.toward;
  }
  /** Share of the light that reaches a point, 0 to 1, over a small square of cells. */
  reaches(x: number, y: number, z: number, bias: number, spread: number): number {
    const [mx, my, mz] = this.middle;
    const c = this.cells / 2 + dot(this.basis.right, x - mx, y - my, z - mz) * this.scale - 0.5;
    const r = this.cells / 2 - dot(this.basis.up, x - mx, y - my, z - mz) * this.scale - 0.5;
    const own = dot(this.basis.toward, x - mx, y - my, z - mz) + bias;
    let open = 0;
    let asked = 0;
    for (let j = -spread; j <= spread; j++) {
      for (let i = -spread; i <= spread; i++) {
        const cx = Math.round(c + i);
        const cy = Math.round(r + j);
        asked += 1;
        if (cx < 0 || cy < 0 || cx >= this.cells || cy >= this.cells || (this.depth[cy * this.cells + cx] ?? 0) <= own) open += 1;
      }
    }
    return open / asked;
  }
}

/** Visits every sample a triangle covers: its place, its depth, the triangle's corners and their shares. */
function fill(
  mesh: PortraitMesh, basis: Basis, middle: V3, scale: number, ox: number, oy: number, cells: number, frontOnly: boolean,
  visit: (o: number, z: number, a: number, b: number, c: number, wa: number, wb: number, wc: number) => void,
): void {
  const { positions: p, indices } = mesh;
  const count = p.length / 3;
  const sx = new Float64Array(count), sy = new Float64Array(count), sz = new Float64Array(count);
  for (let v = 0; v < count; v++) {
    const x = (p[v * 3] ?? 0) - middle[0], y = (p[v * 3 + 1] ?? 0) - middle[1], z = (p[v * 3 + 2] ?? 0) - middle[2];
    sx[v] = ox + dot(basis.right, x, y, z) * scale;
    sy[v] = oy - dot(basis.up, x, y, z) * scale;
    sz[v] = dot(basis.toward, x, y, z);
  }
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t] ?? 0, b = indices[t + 1] ?? 0, c = indices[t + 2] ?? 0;
    const x0 = sx[a] ?? 0, y0 = sy[a] ?? 0, x1 = sx[b] ?? 0, y1 = sy[b] ?? 0, x2 = sx[c] ?? 0, y2 = sy[c] ?? 0;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0 || (frontOnly && area > 0)) continue;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(cells - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(cells - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let row = minY; row <= maxY; row++) {
      for (let column = minX; column <= maxX; column++) {
        const cx = column + 0.5, cy = row + 0.5;
        const wa = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area;
        const wb = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area;
        const wc = 1 - wa - wb;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        visit(row * cells + column, wa * (sz[a] ?? 0) + wb * (sz[b] ?? 0) + wc * (sz[c] ?? 0), a, b, c, wa, wb, wc);
      }
    }
  }
}

/** sRGB 0..1 to linear light. */
const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** How far off its surface a point asks for the light. */
const OFF = 0.012;
/** What light a hollow the sky cannot reach still gets from the things around it. */
const HOLLOW = 0.35;
const SUN_CELLS = 640;
const SKY_CELLS = 160;
/** The golden angle spreads the rays of the sky evenly round it. */
const GOLDEN = 180 * (3 - Math.sqrt(5));

/** The share of the picture's side over which the shadow on the ground runs out before the edge. */
const SHADOW_FADE = 0.16;
/** Less dark than this is not drawn: far from everybody the ground is clear, not dim. */
const FAINT = 0.05;
const eased = (share: number): number => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
};

/**
 * Draws people as a square RGBA8 picture of `size` pixels, `supersample` samples a side per pixel.
 * The ground is clear but for the shadow they cast on it, which ends before the edge.
 */
export function drawPortrait(mesh: PortraitMesh, view: PortraitView, light: PortraitLight, size: number, supersample: number): Uint8Array {
  const w = size * supersample;
  const { positions: p, normals: n, colors } = mesh;
  const basis = basisOf(view.turn, view.lift);
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] ?? 0, y = p[i + 1] ?? 0, z = p[i + 2] ?? 0;
    [x, y, z].forEach((value, k) => {
      low[k] = Math.min(low[k] ?? 0, value);
      high[k] = Math.max(high[k] ?? 0, value);
    });
    // A whole figure is fitted with what reaches under the ground too, such as the end of a pole.
    if (view.bust !== undefined && view.bust > 0 && y < view.bust) continue;
    const across = dot(basis.right, x, y, z), up = dot(basis.up, x, y, z);
    left = Math.min(left, across);
    right = Math.max(right, across);
    bottom = Math.min(bottom, up);
    top = Math.max(top, up);
  }
  if (!(right > left) || !(top > bottom)) throw new Error("A portrait needs somebody in it");
  const scale = (w * (1 - 2 * view.margin)) / Math.max(right - left, top - bottom);
  const originX = w / 2 - ((left + right) / 2) * scale;
  const originY = w / 2 + ((bottom + top) / 2) * scale;

  // The nearest triangle of every sample, and where on it the sample lies.
  const depth = new Float32Array(w * w).fill(-Infinity);
  const corner = new Int32Array(w * w * 3).fill(-1);
  const share = new Float32Array(w * w * 2);
  fill(mesh, basis, [0, 0, 0], scale, originX, originY, w, true, (o, z, a, b, c, wa, wb) => {
    if (z <= (depth[o] ?? 0)) return;
    depth[o] = z;
    corner[o * 3] = a;
    corner[o * 3 + 1] = b;
    corner[o * 3 + 2] = c;
    share[o * 2] = wa;
    share[o * 2 + 1] = wb;
  });

  const middle: V3 = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
  const reach = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2 + 0.02;
  const sun = new LightMap(mesh, view.turn - light.sunTurn, light.sunLift, SUN_CELLS, middle, reach);
  const sky: LightMap[] = [];
  for (let i = 0; i < light.skyRays; i++) {
    // Even shares of the half sphere's height are even shares of its face.
    const lift = (Math.asin((i + 0.5) / light.skyRays) * 180) / Math.PI;
    sky.push(new LightMap(mesh, i * GOLDEN, lift, SKY_CELLS, middle, reach));
  }
  /** Share of the open sky a face sees from a point. */
  const openTo = (x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    let open = 0;
    let all = 0;
    for (const ray of sky) {
      const falls = dot(ray.toward, nx, ny, nz);
      if (falls <= 0) continue;
      all += falls;
      open += falls * ray.reaches(x, y, z, 0.012, 0);
    }
    return all === 0 ? 0 : open / all;
  };

  /** Linear light of a sample a person covers, or below 0. */
  const lit = new Float32Array(w * w * 3).fill(-1);
  /** Of a sample of the ground: how dark it is. */
  const dark = new Float32Array(w * w);
  const colour = [0, 0, 0];
  /** What the sun gives level ground, by the middle channel. */
  const direct = light.sun[1] * sun.toward[1];
  for (let row = 0; row < w; row++) {
    for (let column = 0; column < w; column++) {
      const o = row * w + column;
      const a = corner[o * 3] ?? -1;
      if (a < 0) {
        // Where the eye's line meets the ground.
        const edge = Math.min(column, row, w - 1 - column, w - 1 - row) / (w * SHADOW_FADE);
        if (light.shadow <= 0 || edge <= 0.1) continue;
        const across = (column + 0.5 - originX) / scale, up = (originY - row - 0.5) / scale;
        const along = -(up * basis.up[1]) / basis.toward[1];
        const x = across * basis.right[0] + up * basis.up[0] + along * basis.toward[0];
        const z = across * basis.right[2] + up * basis.up[2] + along * basis.toward[2];
        if (x < low[0] - 1 || x > high[0] + 1 || z < low[2] - 1 || z > high[2] + 1) continue;
        const kept = direct * sun.reaches(x, 0.004, z, 0.004, 2) + light.sky[1] * openTo(x, 0.004, z, 0, 1, 0);
        dark[o] = light.shadow * Math.max(0, 1 - FAINT - kept / (direct + light.sky[1])) * eased(edge - 0.1);
        continue;
      }
      const b = corner[o * 3 + 1] ?? 0, c = corner[o * 3 + 2] ?? 0;
      const wa = share[o * 2] ?? 0, wb = share[o * 2 + 1] ?? 0, wc = 1 - wa - wb;
      let nx = wa * (n[a * 3] ?? 0) + wb * (n[b * 3] ?? 0) + wc * (n[c * 3] ?? 0);
      let ny = wa * (n[a * 3 + 1] ?? 0) + wb * (n[b * 3 + 1] ?? 0) + wc * (n[c * 3 + 1] ?? 0);
      let nz = wa * (n[a * 3 + 2] ?? 0) + wb * (n[b * 3 + 2] ?? 0) + wc * (n[c * 3 + 2] ?? 0);
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;
      nz /= length;
      // A step off the surface, so that a face does not shade itself.
      const x = wa * (p[a * 3] ?? 0) + wb * (p[b * 3] ?? 0) + wc * (p[c * 3] ?? 0) + nx * OFF;
      const y = wa * (p[a * 3 + 1] ?? 0) + wb * (p[b * 3 + 1] ?? 0) + wc * (p[c * 3 + 1] ?? 0) + ny * OFF;
      const z = wa * (p[a * 3 + 2] ?? 0) + wb * (p[b * 3 + 2] ?? 0) + wc * (p[c * 3 + 2] ?? 0) + nz * OFF;
      const facing = Math.max(0, dot(sun.toward, nx, ny, nz));
      const sunned = facing === 0 ? 0 : facing * sun.reaches(x, y, z, 0.004, 1);
      const free = HOLLOW + (1 - HOLLOW) * openTo(x, y, z, nx, ny, nz);
      const k = 0.5 + 0.5 * ny;
      for (let i = 0; i < 3; i++) {
        const own = wa * (colors[a * 4 + i] ?? 0) + wb * (colors[b * 4 + i] ?? 0) + wc * (colors[c * 4 + i] ?? 0);
        lit[o * 3 + i] = linear(own) * (((light.sky[i] ?? 0) * k + (light.ground[i] ?? 0) * (1 - k)) * free + sunned * (light.sun[i] ?? 0));
      }
    }
  }

  const out = new Uint8Array(size * size * 4);
  const shade = light.shadowColour.map(linear);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      colour.fill(0);
      let alpha = 0;
      for (let j = 0; j < supersample; j++) {
        for (let i = 0; i < supersample; i++) {
          const o = (row * supersample + j) * w + column * supersample + i;
          const covered = (lit[o * 3] ?? -1) >= 0;
          const weight = covered ? 1 : (dark[o] ?? 0);
          alpha += weight;
          for (let k = 0; k < 3; k++) colour[k] = (colour[k] ?? 0) + weight * (covered ? Math.min(1, lit[o * 3 + k] ?? 0) : (shade[k] ?? 0));
        }
      }
      const o = (row * size + column) * 4;
      out[o + 3] = Math.round((alpha / (supersample * supersample)) * 255);
      if (out[o + 3] === 0) continue;
      for (let k = 0; k < 3; k++) out[o + k] = linearToSrgbByte((colour[k] ?? 0) / alpha);
    }
  }
  return out;
}
