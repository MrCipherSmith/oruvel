// Water (shared material "water", REN-M11): one quad over the whole map whose height is the
// `waterLevel` uniform, set every frame from the simulation's level interpolated between two
// ticks (REN-M10). The fragment shader reads the ground height of the tile under it from the
// ground-state texture and derives depth, colour, alpha and a foam line along dry neighbours;
// no depth pre-pass, no reflection or refraction target (REN-X3).

import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector2 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { GroundField } from "./groundMath.js";
import type { GroundState } from "./groundState.js";
import type { GameLook } from "./look.js";

const SHADER_NAME = "rcWater";

/**
 * The surface is drawn this many height steps above the simulation's level. A tile whose
 * height equals the level counts as under water in the simulation, so the surface has to
 * stand a little above the tile's top to cover it.
 */
export const WATER_SURFACE_LIFT_STEPS = 0.35;

ShaderStore.ShadersStore[`${SHADER_NAME}VertexShader`] = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
uniform float waterLevel;
varying vec2 vGround;
void main(void) {
  vec4 worldPosition = world * vec4(position.x, waterLevel, position.z, 1.0);
  vGround = worldPosition.xz;
  gl_Position = viewProjection * worldPosition;
}
`;

ShaderStore.ShadersStore[`${SHADER_NAME}FragmentShader`] = `
precision highp float;
varying vec2 vGround;
uniform sampler2D groundState;
uniform vec2 mapSize;
uniform float surfaceSteps;
uniform float flood;
uniform float renderTime;
uniform vec3 shallowColor;
uniform vec3 deepColor;
uniform vec3 floodColor;
uniform vec3 siltColor;
uniform vec3 foamColor;
float groundSteps(vec2 cell) {
  return texture2D(groundState, (cell + 0.5) / mapSize).a * 255.0;
}
void main(void) {
  // Tile space: x east, y south, as the layers are stored.
  vec2 tile = vec2(vGround.x, mapSize.y - vGround.y);
  vec2 cell = floor(tile);
  vec2 f = tile - cell;
  float depth = surfaceSteps - groundSteps(cell);
  if (depth <= 0.0) {
    discard;
  }
  // Distance, in tiles, to the nearest neighbour that stands out of the water.
  float shore = 1.0;
  if (groundSteps(cell + vec2(1.0, 0.0)) >= surfaceSteps) shore = min(shore, 1.0 - f.x);
  if (groundSteps(cell - vec2(1.0, 0.0)) >= surfaceSteps) shore = min(shore, f.x);
  if (groundSteps(cell + vec2(0.0, 1.0)) >= surfaceSteps) shore = min(shore, 1.0 - f.y);
  if (groundSteps(cell - vec2(0.0, 1.0)) >= surfaceSteps) shore = min(shore, f.y);
  float deep = clamp(depth / 3.5, 0.0, 1.0);
  vec3 color = mix(shallowColor, deepColor, deep);
  color = mix(color, floodColor, flood * 0.6);
  color = mix(color, siltColor, flood * (1.0 - deep) * 0.3);
  // Two slow wave trains that cross at an angle to the tile grid.
  float ripple = sin(dot(vGround, vec2(1.31, 0.57)) + renderTime * 1.3) * sin(dot(vGround, vec2(-0.43, 1.17)) - renderTime * 1.1);
  color += ripple * 0.014;
  float foam = 1.0 - smoothstep(0.04, 0.16, shore + ripple * 0.03);
  color = mix(color, foamColor, foam * 0.65);
  float alpha = max(mix(0.7, 0.94, deep), foam * 0.9);
  gl_FragColor = vec4(color, alpha);
}
`;

export interface Water {
  readonly mesh: Mesh;
  /** `levelSteps`: the simulation's level in height steps (fractions allowed). No allocation. */
  update(levelSteps: number, lowWaterSteps: number, renderTime: number): void;
}

export function createWater(scene: Scene, field: GroundField, groundState: GroundState, look: GameLook): Water {
  const material = new ShaderMaterial(
    "water",
    scene,
    { vertex: SHADER_NAME, fragment: SHADER_NAME },
    {
      attributes: ["position"],
      uniforms: ["world", "viewProjection", "waterLevel", "mapSize", "surfaceSteps", "flood", "renderTime", "shallowColor", "deepColor", "floodColor", "siltColor", "foamColor"],
      samplers: ["groundState"],
      needAlphaBlending: true,
    },
  );
  material.setTexture("groundState", groundState.texture);
  material.setVector2("mapSize", new Vector2(field.width, field.height));
  material.setColor3("shallowColor", new Color3(...look.waterShallow));
  material.setColor3("deepColor", new Color3(...look.waterDeep));
  material.setColor3("floodColor", new Color3(...look.waterFlood));
  material.setColor3("siltColor", new Color3(...look.waterSilt));
  material.setColor3("foamColor", new Color3(...look.waterFoam));
  material.backFaceCulling = false;

  const mesh = new Mesh("water", scene);
  const data = new VertexData();
  data.positions = new Float32Array([0, 0, 0, field.width, 0, 0, 0, 0, field.height, field.width, 0, field.height]);
  data.indices = new Uint32Array([0, 1, 3, 0, 3, 2]);
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  // The shader moves the quad, so the CPU bounds would be wrong: never cull it.
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();

  return {
    mesh,
    update(levelSteps: number, lowWaterSteps: number, renderTime: number): void {
      const surface = levelSteps + WATER_SURFACE_LIFT_STEPS;
      material.setFloat("waterLevel", surface * field.heightStep);
      material.setFloat("surfaceSteps", surface);
      material.setFloat("flood", Math.min(1, Math.max(0, (levelSteps - lowWaterSteps) / 3)));
      material.setFloat("renderTime", renderTime);
    },
  };
}
