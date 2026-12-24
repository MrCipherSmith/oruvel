// Water: one quad over the whole map. The vertex shader lifts it to the `waterLevel` uniform;
// the fragment shader reads the terrain height from a map-sized texture and derives depth,
// shoreline foam, colour and alpha from it, so no depth pre-pass and no render target is used
// (REN-M10, REN-X3).

import { Constants } from "@babylonjs/core/Engines/constants.js";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector4 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { TerrainDescription, WaterDescription } from "./sceneDescription.js";

const SHADER_NAME = "spikeWater";
// Heights outside this range are clamped in the texture; the water never reaches them.
const HEIGHT_MIN = -1.25;
const HEIGHT_RANGE = 2.5;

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
uniform sampler2D heightMap;
uniform vec4 heightInfo;
uniform float waterLevel;
uniform float flood;
uniform float renderTime;
uniform vec3 shallowColor;
uniform vec3 deepColor;
uniform vec3 siltColor;
uniform vec3 foamColor;
void main(void) {
  vec2 uv = (vGround + 0.5) * heightInfo.x;
  float ground = heightInfo.y + texture2D(heightMap, uv).r * heightInfo.z;
  float depth = waterLevel - ground;
  if (depth <= 0.0) {
    discard;
  }
  float deep = clamp(depth / 1.1, 0.0, 1.0);
  vec3 color = mix(shallowColor, deepColor, deep);
  color = mix(color, siltColor, flood * 0.5);
  float ripple = sin(vGround.x * 2.3 + renderTime * 1.3) * sin(vGround.y * 1.9 - renderTime * 1.1);
  color += ripple * 0.02;
  float foam = 1.0 - smoothstep(0.0, 0.05, depth);
  color = mix(color, foamColor, foam * 0.7);
  float alpha = max(mix(0.6, 0.94, deep), foam);
  gl_FragColor = vec4(color, alpha);
}
`;

export interface Water {
  readonly mesh: Mesh;
  /** Sets the level for render time `t` (seconds). No allocation. */
  update(t: number): void;
}

export function createWater(scene: Scene, terrain: TerrainDescription, water: WaterDescription): Water {
  const { size, heights, heightStep } = terrain;
  const side = size + 1;
  const texels = new Uint8Array(side * side * 4);
  for (let i = 0; i < side * side; i++) {
    const height = (heights[i] ?? 0) * heightStep;
    const encoded = Math.round(Math.min(1, Math.max(0, (height - HEIGHT_MIN) / HEIGHT_RANGE)) * 255);
    texels[i * 4] = encoded;
    texels[i * 4 + 3] = 255;
  }
  const heightMap = RawTexture.CreateRGBATexture(
    texels,
    side,
    side,
    scene,
    false,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  );
  heightMap.name = "terrain-height";
  heightMap.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  heightMap.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;

  const material = new ShaderMaterial(
    "water",
    scene,
    { vertex: SHADER_NAME, fragment: SHADER_NAME },
    {
      attributes: ["position"],
      uniforms: [
        "world",
        "viewProjection",
        "waterLevel",
        "flood",
        "renderTime",
        "heightInfo",
        "shallowColor",
        "deepColor",
        "siltColor",
        "foamColor",
      ],
      samplers: ["heightMap"],
      needAlphaBlending: true,
    },
  );
  material.setTexture("heightMap", heightMap);
  material.setVector4("heightInfo", new Vector4(1 / side, HEIGHT_MIN, HEIGHT_RANGE, 0));
  material.setColor3("shallowColor", Color3.FromHexString(water.shallowColor));
  material.setColor3("deepColor", Color3.FromHexString(water.deepColor));
  material.setColor3("siltColor", Color3.FromHexString(water.siltColor));
  material.setColor3("foamColor", Color3.FromHexString(water.foamColor));
  material.backFaceCulling = false;

  const mesh = new Mesh("water", scene);
  const data = new VertexData();
  data.positions = new Float32Array([0, 0, 0, size, 0, 0, 0, 0, size, size, 0, size]);
  data.indices = new Uint32Array([0, 1, 3, 0, 3, 2]);
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  // The shader moves the quad, so the CPU bounds would be wrong: never cull it.
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();

  const low = water.baseLevel - water.amplitude;
  const span = Math.max(1e-6, 2 * water.amplitude);
  return {
    mesh,
    update(t: number): void {
      const level = water.baseLevel + water.amplitude * Math.sin((2 * Math.PI * t) / water.periodSeconds);
      material.setFloat("waterLevel", level);
      material.setFloat("flood", (level - low) / span);
      material.setFloat("renderTime", t);
    },
  };
}
