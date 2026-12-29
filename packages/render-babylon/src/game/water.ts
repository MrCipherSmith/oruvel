// Water (shared material "water", REN-M11): one quad over the whole map whose height is the
// `waterLevel` uniform, set every frame from the simulation's level interpolated between two
// ticks (REN-M10). The fragment shader reads the ground height of the tile under it from the
// ground-state texture and derives depth, colour, alpha and a foam line along dry neighbours;
// no depth pre-pass, no reflection or refraction target (REN-X3).

import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { Constants } from "@babylonjs/core/Engines/constants.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector2 } from "@babylonjs/core/Maths/math.vector.js";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { BED_STEPS_MAX, smoothBed, type GroundCurve } from "./groundCurve.js";
import { WATER_SURFACE_LIFT_STEPS, type GroundField } from "./groundMath.js";
import type { GroundState } from "./groundState.js";
import type { GameLook } from "./look.js";

const SHADER_NAME = "rcWater";

ShaderStore.ShadersStore[`${SHADER_NAME}VertexShader`] = `
precision highp float;
attribute vec3 position;
attribute vec2 cell;
uniform mat4 world;
uniform mat4 viewProjection;
uniform float waterLevel;
varying vec2 vGround;
varying vec2 vCell;
void main(void) {
  vec4 worldPosition = world * vec4(position.x, waterLevel, position.z, 1.0);
  vGround = worldPosition.xz;
  vCell = cell;
  gl_Position = viewProjection * worldPosition;
}
`;

ShaderStore.ShadersStore[`${SHADER_NAME}FragmentShader`] = `
precision highp float;
varying vec2 vGround;
varying vec2 vCell;
uniform sampler2D groundState;
uniform sampler2D smoothBed;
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
  // The grid the ground is curved from (x east, y south, as the layers are stored): the sheet
  // is bent like the ground, so the shore below follows the curved bank.
  vec2 tile = vCell;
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
  // The colour follows a smoothed bed, not the steps of it.
  float bed = surfaceSteps - texture2D(smoothBed, tile / mapSize).r * ${BED_STEPS_MAX.toFixed(1)};
  float deep = clamp(bed / 3.5, 0.0, 1.0);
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
  /** Bends the sheet again after the curve of the ground changed. */
  reshape(): void;
  /** `levelSteps`: the simulation's level in height steps (fractions allowed). No allocation. */
  update(levelSteps: number, lowWaterSteps: number, renderTime: number): void;
}

export function createWater(scene: Scene, field: GroundField, groundState: GroundState, look: GameLook, curve: GroundCurve): Water {
  const material = new ShaderMaterial(
    "water",
    scene,
    { vertex: SHADER_NAME, fragment: SHADER_NAME },
    {
      attributes: ["position", "cell"],
      uniforms: ["world", "viewProjection", "waterLevel", "mapSize", "surfaceSteps", "flood", "renderTime", "shallowColor", "deepColor", "floodColor", "siltColor", "foamColor"],
      samplers: ["groundState", "smoothBed"],
      needAlphaBlending: true,
    },
  );
  material.setTexture("groundState", groundState.texture);
  const bed = RawTexture.CreateRGBATexture(smoothBed(field), field.width, field.height, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  bed.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  bed.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  material.setTexture("smoothBed", bed);
  material.setVector2("mapSize", new Vector2(field.width, field.height));
  material.setColor3("shallowColor", new Color3(...look.waterShallow));
  material.setColor3("deepColor", new Color3(...look.waterDeep));
  material.setColor3("floodColor", new Color3(...look.waterFlood));
  material.setColor3("siltColor", new Color3(...look.waterSilt));
  material.setColor3("foamColor", new Color3(...look.waterFoam));
  material.backFaceCulling = false;

  const mesh = new Mesh("water", scene);
  const data = new VertexData();
  // One corner per corner of the tile grid, moved like the ground's.
  const across = field.width + 1;
  const positions = new Float32Array(across * (field.height + 1) * 3);
  const cells = new Float32Array(across * (field.height + 1) * 2);
  const indices = new Uint32Array(field.width * field.height * 6);
  const place = (): void => {
    for (let y = 0; y <= field.height; y++) {
      for (let x = 0; x <= field.width; x++) {
        const c = y * across + x;
        positions[c * 3] = x + curve.dx(x, y);
        positions[c * 3 + 2] = field.height - y - curve.dy(x, y);
      }
    }
  };
  place();
  for (let y = 0; y <= field.height; y++) {
    for (let x = 0; x <= field.width; x++) {
      const c = y * across + x;
      cells[c * 2] = x;
      cells[c * 2 + 1] = y;
      if (x < field.width && y < field.height) indices.set([c, c + 1, c + across + 1, c, c + across + 1, c + across], (y * field.width + x) * 6);
    }
  }
  data.positions = positions;
  data.indices = indices;
  data.applyToMesh(mesh, true);
  mesh.setVerticesData("cell", cells, false, 2);
  mesh.material = material;
  mesh.isPickable = false;
  // The shader moves the quad, so the CPU bounds would be wrong: never cull it.
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();

  return {
    mesh,
    reshape(): void {
      place();
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
    },
    update(levelSteps: number, lowWaterSteps: number, renderTime: number): void {
      const surface = levelSteps + WATER_SURFACE_LIFT_STEPS;
      material.setFloat("waterLevel", surface * field.heightStep);
      material.setFloat("surfaceSteps", surface);
      material.setFloat("flood", Math.min(1, Math.max(0, (levelSteps - lowWaterSteps) / 3)));
      material.setFloat("renderTime", renderTime);
    },
  };
}
