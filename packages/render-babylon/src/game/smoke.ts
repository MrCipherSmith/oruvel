// Smoke, steam and dust (material `smoke`, docs/style-guide.md section 10): flat patches that
// face the camera, many small ones that overlap into one body. Each is soft at its edge, a little
// lighter on the side of the sun, and is torn into holes as it gets old, so that a column of
// them thins out and dissolves. One mesh of two triangles and one draw call for all smoke of
// the town; no texture and no particle object.
//
// The order of drawing is the order of `add`: whoever adds puffs begins with those behind.
// Between puffs of nearly one colour a wrong order is not seen.

import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import type { Scene } from "@babylonjs/core/scene.js";
import "@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js";

import { ThinInstancer } from "../spike/thinInstancer.js";
import type { Puff } from "./fireLook.js";
import { createSourceMesh, type SourceGeometry } from "./instanceSet.js";

const SHADER_NAME = "rcSmoke";

ShaderStore.ShadersStore[`${SHADER_NAME}VertexShader`] = `
precision highp float;
attribute vec3 position;
attribute vec4 smoke;
#include<instancesDeclaration>
uniform mat4 view;
uniform mat4 viewProjection;
varying vec2 vPlace;
varying vec4 vSmoke;
varying vec2 vOwn;
varying float vRound;
void main(void) {
  /* An instance is no transform here: half width, half height, a number of its own, how torn; then the middle. */
#ifdef INSTANCES
  vec4 puff = world0;
  vec3 middle = world3.xyz;
#else
  /* Compiled once like this, before the first puff. */
  vec4 puff = vec4(0.0);
  vec3 middle = vec3(0.0);
#endif
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]);
  vec3 up = vec3(view[0][1], view[1][1], view[2][1]);
  vec3 away = vec3(view[0][2], view[1][2], view[2][2]);
  vPlace = position.xy;
  vSmoke = smoke;
  vOwn = puff.zw;
  float rounded = min(1.0, puff.x / max(puff.y, 0.0001));
  vRound = rounded * rounded;
  /* A little towards the camera, so that the ground and the roof do not cut it off along a line. */
  vec3 place = middle + right * position.x * puff.x + up * position.y * puff.y - away * puff.x * 0.9;
  gl_Position = viewProjection * vec4(place, 1.0);
}
`;

ShaderStore.ShadersStore[`${SHADER_NAME}FragmentShader`] = `
precision highp float;
varying vec2 vPlace;
/* colour, and how thick it is */
varying vec4 vSmoke;
varying vec2 vOwn;
varying float vRound;
float lot(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float humps(vec2 place) {
  vec2 cell = floor(place);
  vec2 f = place - cell;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lot(cell), lot(cell + vec2(1, 0)), f.x), mix(lot(cell + vec2(0, 1)), lot(cell + vec2(1, 1)), f.x), f.y);
}
void main(void) {
  float away = length(vPlace);
  if (away > 1.0) discard;
  vec2 own = vPlace * 1.7 + vOwn.x * 61.0;
  float cloud = humps(own) * 0.65 + humps(own * 2.1 + 7.0) * 0.35;
  /* The edge bulges in and out with the cloud: no circle is seen. */
  float body = 1.0 - smoothstep(0.5, 0.95, away + (0.5 - cloud) * 0.7);
  body *= 1.0 - smoothstep(0.8, 1.0, away);
  /* Old smoke is torn: holes open where the cloud is thin. */
  body *= smoothstep(vOwn.y - 0.35, vOwn.y + 0.2, cloud + 0.2);
  float alpha = body * vSmoke.a;
  if (alpha < 0.004) discard;
  /* From above and from the left, as the sun stands in the default view; a thread of drawn-out puffs would show rungs. */
  float shade = 1.0 + 0.17 * vRound * dot(vPlace, vec2(-0.5, 0.86));
  gl_FragColor = vec4(vSmoke.rgb * shade, alpha);
}
`;

const PATCH: SourceGeometry = {
  positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
  normals: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]),
  colors: new Float32Array(16).fill(1),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  triangles: 2,
};

export class Smoke {
  private readonly puffs: ThinInstancer;

  constructor(scene: Scene) {
    const material = new ShaderMaterial("smoke", scene, { vertex: SHADER_NAME, fragment: SHADER_NAME }, {
      attributes: ["position", "smoke"], uniforms: ["view", "viewProjection"], needAlphaBlending: true,
    });
    material.disableDepthWrite = true;
    material.backFaceCulling = false;
    const mesh = createSourceMesh(scene, "fire:smoke", PATCH, material);
    mesh.alwaysSelectAsActiveMesh = true;
    // After everything else that is see-through: it writes no depth, so water would be drawn over it.
    mesh.alphaIndex = Number.POSITIVE_INFINITY;
    this.puffs = new ThinInstancer(mesh, 512, [{ kind: "smoke", stride: 4 }]);
    mesh.setEnabled(false);
  }

  get count(): number {
    return this.puffs.count;
  }

  begin(): void {
    this.puffs.count = 0;
  }

  add(puff: Puff): void {
    const { puffs } = this;
    const at = puffs.count;
    puffs.ensureCapacity(at + 1);
    const m = puffs.matrices;
    const o = at * 16;
    m.fill(0, o, o + 16);
    m[o] = puff.radius;
    m[o + 1] = puff.radius * puff.stretch;
    m[o + 2] = puff.own;
    m[o + 3] = puff.torn;
    m[o + 12] = puff.x;
    m[o + 13] = puff.y;
    m[o + 14] = puff.z;
    m[o + 15] = 1;
    const colors = puffs.extras[0];
    if (colors !== undefined) {
      const c = at * 4;
      const { colour, mix, share } = puff;
      colors[c] = colour[0] + (mix[0] - colour[0]) * share;
      colors[c + 1] = colour[1] + (mix[1] - colour[1]) * share;
      colors[c + 2] = colour[2] + (mix[2] - colour[2]) * share;
      colors[c + 3] = puff.thick;
    }
    puffs.count = at + 1;
  }

  end(): void {
    const { puffs } = this;
    const shown = puffs.count > 0;
    if (puffs.mesh.isEnabled() !== shown) puffs.mesh.setEnabled(shown);
    if (!shown) return;
    puffs.commit();
    puffs.commitExtra(0);
  }
}
