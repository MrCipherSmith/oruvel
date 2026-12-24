// What lies on walls and ground: soot, dust, and the light of a fire (material `stain`,
// docs/style-guide.md section 10). A stained building is its own model drawn once more, a hair
// in front, by a shader that leaves everything clear but the stain; a stained tile is a
// flat square. So a stain needs no second set of models and no texture.
//
// One overlay mesh per model in use, made the first time it is needed; every stained thing is a
// thin instance with eight numbers of its own. Soot starts at the top, where the fire comes out,
// and works its way down in hard-edged patches; dust lies on what faces up; light falls off with the
// distance from the fire and is strongest on the sides that face it.

import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { Scene } from "@babylonjs/core/scene.js";
import "@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js";
import "@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js";

import { writeTurnedMatrix } from "../spike/buildings.js";
import { ThinInstancer } from "../spike/thinInstancer.js";
import { createSourceMesh, type InstanceSet, type SourceGeometry } from "./instanceSet.js";
import { mixColor, slotColor, type GameLook } from "./look.js";

const SHADER_NAME = "rcStain";

ShaderStore.ShadersStore[`${SHADER_NAME}VertexShader`] = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 stain;
attribute vec4 stainFire;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec3 vPlace;
varying vec3 vNormal;
varying float vHigh;
varying vec4 vStain;
varying vec4 vFire;
void main(void) {
#include<instancesVertex>
  vec4 place = finalWorld * vec4(position, 1.0);
  vPlace = place.xyz;
  vNormal = normalize(mat3(finalWorld) * normal);
  vHigh = position.y;
  vStain = stain;
  vFire = stainFire;
  gl_Position = viewProjection * place;
}
`;

ShaderStore.ShadersStore[`${SHADER_NAME}FragmentShader`] = `
precision highp float;
varying vec3 vPlace;
varying vec3 vNormal;
varying float vHigh;
/* soot, dust, light (0 to 1 each), a number of its own */
varying vec4 vStain;
/* where the fire is; w: height of the model, or 0 for a tile of ground */
varying vec4 vFire;
uniform vec3 sootColor;
uniform vec3 dustColor;
uniform vec3 fireColor;
uniform vec3 sunToward;
uniform float reach;
float lot(vec3 cell) {
  vec3 p = fract(cell * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
/* Slow humps, no grain: a patch is a quarter of a tile or larger. */
float humps(vec3 place) {
  vec3 cell = floor(place);
  vec3 f = place - cell;
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(lot(cell), lot(cell + vec3(1, 0, 0)), f.x), mix(lot(cell + vec3(0, 1, 0)), lot(cell + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(lot(cell + vec3(0, 0, 1)), lot(cell + vec3(1, 0, 1)), f.x), mix(lot(cell + vec3(0, 1, 1)), lot(cell + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
void main(void) {
  bool ground = vFire.w <= 0.0;
  vec3 n = normalize(vNormal);
  vec3 toFire = vFire.xyz - vPlace;
  float away = ground ? length(toFire.xz) : length(toFire);
  float patches = humps(vPlace * vec3(3.1, 2.3, 3.1) + vStain.w * 17.0);
  /* What soot takes first: the top of a building, the ground right beside it. */
  float first = ground ? clamp(1.0 - away / 2.6, 0.0, 1.0) * 1.25 : clamp(vHigh / vFire.w, 0.0, 1.0) * 0.62;
  float taken = vStain.x <= 0.0 ? 0.0 : first + patches * (ground ? 0.38 : 0.55) + vStain.x * (ground ? 0.4 : 1.02);
  /* On a wall in patches with a paler rim; on the ground it thins out. */
  float sootAlpha = ground ? 0.5 * smoothstep(0.86, 1.25, taken) : max(step(1.0, taken) * 0.84, step(0.9, taken) * 0.4);
  float dustAlpha = vStain.y * (0.25 + 0.6 * max(0.0, n.y)) * step(1.0 - vStain.y * 1.05, patches * 0.8 + 0.2);
  float near = clamp(1.0 - away / reach, 0.0, 1.0);
  float faces = ground ? 0.8 : 0.25 + 0.75 * max(0.0, dot(n, toFire / max(away, 0.001)));
  /* Strong beside the fire, and gone without a visible edge. */
  float light = near * near * (3.0 - 2.0 * near) * faces * vStain.z;
  float shade = 0.72 + 0.34 * max(0.0, dot(n, sunToward));
  float alpha = max(sootAlpha, dustAlpha);
  vec3 color = sootAlpha >= dustAlpha ? sootColor * shade : dustColor * shade;
  float both = 1.0 - (1.0 - alpha) * (1.0 - light);
  if (both < 0.01) discard;
  gl_FragColor = vec4((color * alpha * (1.0 - light) + fireColor * light) / both, both);
}
`;

/** One tile, facing up. */
const TILE: SourceGeometry = {
  positions: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]),
  normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  colors: new Float32Array(16).fill(1),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  triangles: 2,
};
/** Over a road piece, which is 0.04 thick. */
const LIFT = 0.05;

export interface Stained { soot: number; dust: number; light: number; own: number; fireX: number; fireY: number; fireZ: number }

export class Stains {
  private readonly material: ShaderMaterial;
  private readonly overlays = new Map<InstanceSet, ThinInstancer>();
  private readonly ground: ThinInstancer;

  constructor(private readonly scene: Scene, look: GameLook, reach: number) {
    const material = new ShaderMaterial("stain", scene, { vertex: SHADER_NAME, fragment: SHADER_NAME }, {
      attributes: ["position", "normal", "stain", "stainFire"],
      uniforms: ["world", "viewProjection", "sootColor", "dustColor", "fireColor", "sunToward", "reach"],
      needAlphaBlending: true,
    });
    const color = (rgb: readonly [number, number, number]): Color3 => new Color3(...rgb);
    material.setColor3("sootColor", color(mixColor(slotColor("opening_dark"), [0, 0, 0], 0.25)));
    material.setColor3("dustColor", color(mixColor(slotColor("soil_dry"), slotColor("granite_dark"), 0.42)));
    material.setColor3("fireColor", color(mixColor(slotColor("ember_glow"), slotColor("accent_saffron"), 0.45)));
    const [x, y, z] = look.sunToward;
    material.setVector3("sunToward", new Vector3(x, y, z).normalize());
    material.setFloat("reach", Math.max(0.01, reach));
    material.disableDepthWrite = true;
    material.zOffset = -1;
    this.material = material;
    this.ground = this.instancer("stain:ground", TILE);
  }

  /** Overlays that are drawn now: the draw calls of the stains. */
  get drawn(): number {
    let count = this.ground.count > 0 ? 1 : 0;
    for (const instancer of this.overlays.values()) if (instancer.count > 0) count += 1;
    return count;
  }

  begin(): void {
    this.ground.count = 0;
    for (const instancer of this.overlays.values()) instancer.count = 0;
  }

  /** Stains the thing that the instance in a slot of a set draws. */
  addModel(set: InstanceSet, slot: number, height: number, stained: Stained): void {
    let instancer = this.overlays.get(set);
    if (instancer === undefined) {
      const from = set.instancer.mesh;
      const data = (kind: string): Float32Array => new Float32Array(from.getVerticesData(kind) ?? []);
      instancer = this.instancer(`stain:${set.name}`, {
        positions: data("position"), normals: data("normal"), colors: data("color"), indices: new Uint32Array(from.getIndices() ?? []), triangles: set.triangles,
      });
      this.overlays.set(set, instancer);
    }
    const at = instancer.count;
    instancer.ensureCapacity(at + 1);
    const from = set.instancer.matrices;
    for (let i = 0; i < 16; i++) instancer.matrices[at * 16 + i] = from[slot * 16 + i] ?? 0;
    this.write(instancer, at, height, stained);
  }

  addTile(x: number, y: number, z: number, stained: Stained): void {
    const { ground } = this;
    const at = ground.count;
    ground.ensureCapacity(at + 1);
    writeTurnedMatrix(ground.matrices, at, x, y + LIFT, z, 0);
    this.write(ground, at, 0, stained);
  }

  end(): void {
    commit(this.ground);
    for (const instancer of this.overlays.values()) commit(instancer);
  }

  private write(instancer: ThinInstancer, at: number, height: number, stained: Stained): void {
    const [own, fire] = instancer.extras;
    if (own === undefined || fire === undefined) return;
    const o = at * 4;
    own[o] = stained.soot;
    own[o + 1] = stained.dust;
    own[o + 2] = stained.light;
    own[o + 3] = stained.own;
    fire[o] = stained.fireX;
    fire[o + 1] = stained.fireY;
    fire[o + 2] = stained.fireZ;
    fire[o + 3] = height;
    instancer.count = at + 1;
  }

  private instancer(name: string, source: SourceGeometry): ThinInstancer {
    const mesh = createSourceMesh(this.scene, name, source, this.material);
    mesh.alwaysSelectAsActiveMesh = true;
    const instancer = new ThinInstancer(mesh, 16, [{ kind: "stain", stride: 4 }, { kind: "stainFire", stride: 4 }]);
    mesh.setEnabled(false);
    return instancer;
  }
}

function commit(instancer: ThinInstancer): void {
  // A mesh with zero thin instances would be drawn once as an ordinary mesh: switch it off.
  const shown = instancer.count > 0;
  if (instancer.mesh.isEnabled() !== shown) instancer.mesh.setEnabled(shown);
  if (!shown) return;
  instancer.commit();
  instancer.commitExtra(0);
  instancer.commitExtra(1);
}
