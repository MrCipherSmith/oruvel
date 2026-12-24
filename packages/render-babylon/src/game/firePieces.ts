// The meshes behind `LookSink`: one for all tongues of flame, sparks and embers, one for all puffs
// of smoke, steam and dust (`smoke.ts`). Two draw calls for every fire of the town, however many there are.
// There is no particle object: `fireLook.ts` says where each piece stands, and it is written
// into buffers that are kept and grown by doubling, so a frame allocates nothing.

import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { ThinInstancer } from "../spike/thinInstancer.js";
import type { LookSink, Puff } from "./fireLook.js";
import { createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import { mixColor, slotColor, type Rgb } from "./look.js";
import { Smoke } from "./smoke.js";

type Point = readonly [number, number, number];

/** Flat faces around a middle, away from which each of them looks. */
function facets(faces: readonly { readonly points: readonly [Point, Point, Point]; readonly colours: readonly [Rgb, Rgb, Rgb] }[], middle: Point): SourceGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const { points, colours } of faces) {
    const [a, b, c] = points;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const length = Math.hypot(...n) || 1;
    const out = n[0] * (a[0] - middle[0]) + n[1] * (a[1] - middle[1]) + n[2] * (a[2] - middle[2]) >= 0 ? 1 : -1;
    const first = positions.length / 3;
    const k = out / length;
    points.forEach((point, i) => {
      positions.push(...point);
      normals.push(n[0] * k, n[1] * k, n[2] * k);
      colors.push(...(colours[i] ?? colours[0]), 1);
    });
    // Clockwise seen from the front, as the engine's left-handed frame wants it.
    if (out > 0) indices.push(first, first + 2, first + 1);
    else indices.push(first, first + 1, first + 2);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors), indices: new Uint32Array(indices), triangles: faces.length };
}

/** The licks a tongue is made of: foot, sides, height, thickness, and where the tip points. The first is the tongue itself. */
const LICKS = [
  { x: 0, z: 0, sides: 5, height: 1, thick: 1, tipX: 0.12, tipZ: 0.05, turn: 0 },
  { x: 0.27, z: 0.14, sides: 4, height: 0.62, thick: 0.6, tipX: 0.2, tipZ: 0.1, turn: 0.4 },
  { x: -0.24, z: -0.2, sides: 4, height: 0.5, thick: 0.62, tipX: -0.16, tipZ: -0.12, turn: 1.1 },
] as const;

/**
 * A flame of width 1 and height 1: one tongue with two small licks at its foot. Its colours run up
 * from yellow to ember without a border, and neighbouring faces differ a little, so that it has
 * a form although nothing lights it.
 */
export function flameGeometry(): SourceGeometry {
  // Share of the thickness, and share of the way to the leaning tip, at each height.
  const rings: readonly (readonly [number, number, number])[] = [[0.34, 0, 0], [0.5, 0.22, 0], [0.34, 0.55, 0.35], [0, 1, 1]];
  const yellow = mixColor(slotColor("crop_gold"), slotColor("accent_white"), 0.25);
  const saffron = slotColor("accent_saffron");
  const ember = slotColor("ember_glow");
  const colours: readonly Rgb[] = [yellow, mixColor(yellow, saffron, 0.6), mixColor(saffron, ember, 0.45), ember];
  const faces: { points: readonly [Point, Point, Point]; colours: readonly [Rgb, Rgb, Rgb] }[] = [];
  const all: SourceGeometry[] = [];
  for (const lick of LICKS) {
    faces.length = 0;
    const at = (ring: number, side: number): Point => {
      const [radius, height, tip] = rings[ring] ?? [0, 0, 0];
      const angle = lick.turn + ((side + ring * 0.5) / lick.sides) * 2 * Math.PI;
      return [lick.x + Math.cos(angle) * radius * lick.thick + lick.tipX * tip, height * lick.height, lick.z + Math.sin(angle) * radius * lick.thick + lick.tipZ * tip];
    };
    const tone = (ring: number, side: number): Rgb => mixColor(colours[ring] ?? saffron, ember, side % 2 === 0 ? 0 : 0.28);
    for (let ring = 0; ring < 3; ring++) {
      for (let side = 0; side < lick.sides; side++) {
        const [low, high] = [tone(ring, side), tone(ring + 1, side)];
        faces.push({ points: [at(ring, side), at(ring, side + 1), at(ring + 1, side)], colours: [low, low, high] });
        if (ring < 2) faces.push({ points: [at(ring + 1, side), at(ring + 1, side + 1), at(ring, side + 1)], colours: [high, high, low] });
      }
    }
    all.push(facets(faces, [lick.x, 0.4 * lick.height, lick.z]));
  }
  return joined(all);
}

function joined(parts: readonly SourceGeometry[]): SourceGeometry {
  const list = (of: (part: SourceGeometry) => Float32Array): Float32Array => Float32Array.from(parts.flatMap((part) => [...of(part)]));
  let first = 0;
  const indices: number[] = [];
  for (const part of parts) {
    for (const index of part.indices) indices.push(index + first);
    first += part.positions.length / 3;
  }
  return {
    positions: list((part) => part.positions), normals: list((part) => part.normals), colors: list((part) => part.colors),
    indices: new Uint32Array(indices), triangles: parts.reduce((sum, part) => sum + part.triangles, 0),
  };
}

export class FirePieces implements LookSink {
  private readonly flames: ThinInstancer;
  private readonly smoke: Smoke;

  constructor(scene: Scene) {
    // Fire gives light and takes none: the sun must not shade it (style guide, section 10).
    const burning = new StandardMaterial("flame", scene);
    burning.disableLighting = true;
    burning.emissiveColor = Color3.White();
    const mesh = createSourceMesh(scene, "fire:flames", flameGeometry(), burning);
    mesh.alwaysSelectAsActiveMesh = true;
    this.flames = new ThinInstancer(mesh, 256, [{ kind: VertexBuffer.ColorKind, stride: 4 }]);
    mesh.setEnabled(false);
    this.smoke = new Smoke(scene);
  }

  get count(): number {
    return this.flames.count + this.smoke.count;
  }

  begin(): void {
    this.flames.count = 0;
    this.smoke.begin();
  }

  end(): void {
    const { flames } = this;
    const shown = flames.count > 0;
    if (flames.mesh.isEnabled() !== shown) flames.mesh.setEnabled(shown);
    if (shown) {
      flames.commit();
      flames.commitExtra(0);
    }
    this.smoke.end();
  }

  flame(x: number, y: number, z: number, width: number, height: number, leanX: number, leanZ: number, heat: number): void {
    const at = this.place(this.flames, x, y, z, width, height, width);
    const m = this.flames.matrices;
    // The upright axis leans: the foot stays, the tip goes aside.
    m[at * 16 + 4] = leanX;
    m[at * 16 + 6] = leanZ;
    // A cooler flame is redder, not greyer.
    this.colour(this.flames, at, 0.72 + 0.28 * heat, 0.3 + 0.7 * heat, 0.2 + 0.8 * heat);
  }

  puff(puff: Puff): void {
    this.smoke.add(puff);
  }

  private place(instancer: ThinInstancer, x: number, y: number, z: number, sx: number, sy: number, sz: number): number {
    const at = instancer.count;
    instancer.ensureCapacity(at + 1);
    const m = instancer.matrices;
    const o = at * 16;
    m.fill(0, o, o + 16);
    m[o] = sx;
    m[o + 5] = sy;
    m[o + 10] = sz;
    m[o + 12] = x;
    m[o + 13] = y;
    m[o + 14] = z;
    m[o + 15] = 1;
    instancer.count = at + 1;
    return at;
  }

  private colour(instancer: ThinInstancer, at: number, r: number, g: number, b: number): void {
    const colors = instancer.extras[0];
    if (colors === undefined) return;
    const o = at * 4;
    colors[o] = r;
    colors[o + 1] = g;
    colors[o + 2] = b;
    colors[o + 3] = 1;
  }
}
