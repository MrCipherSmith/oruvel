// Terrain meshes and the terrain material (one of the shared materials of REN-M11). The
// material is the project's own small shader: vertex colour, the game's one sun and its
// two-colour ambient light, and the ground-state texture for what changes at run time (wet
// ground, silt left by the flood, tile highlights). Nothing here is rebuilt when the flood
// moves: only texels of the ground-state texture change (REN-M10).

import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { Constants } from "@babylonjs/core/Engines/constants.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector2, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { noiseSheet, patchAt, type GroundCurve } from "./groundCurve.js";
import type { GroundField, LayerLike } from "./groundMath.js";
import { HIGHLIGHT_SCALE, MARK_ROAD_FIRST, WASH_CODE, type GroundState } from "./groundState.js";
import type { GameLook } from "./look.js";
import { buildTerrainChunk, type TerrainLook } from "./terrainGeometry.js";

const SHADER_NAME = "rcTerrain";
export const TERRAIN_CHUNK_TILES = 32;
const NOISE_SIZE = 256;
const NOISE_CELLS = 16;

ShaderStore.ShadersStore[`${SHADER_NAME}VertexShader`] = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
attribute vec2 cell;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec4 vColor;
varying vec3 vNormal;
varying vec2 vTileUv;
varying vec2 vCell;
varying vec3 vWorld;
void main(void) {
  vec4 worldPosition = world * vec4(position, 1.0);
  vColor = color;
  vCell = cell;
  vNormal = normal;
  vTileUv = uv;
  vWorld = worldPosition.xyz;
  gl_Position = viewProjection * worldPosition;
}
`;

ShaderStore.ShadersStore[`${SHADER_NAME}FragmentShader`] = `
precision highp float;
varying vec4 vColor;
varying vec3 vNormal;
varying vec2 vTileUv;
varying vec2 vCell;
varying vec3 vWorld;
uniform sampler2D groundState;
uniform sampler2D groundCover;
uniform sampler2D noiseSheet;
uniform vec2 mapSize;
uniform vec3 sunToward;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform vec3 groundColor;
uniform vec3 siltColor;
uniform vec3 wetColor;
uniform vec3 okColor;
uniform vec3 blockedColor;
uniform vec3 warnColor;
uniform vec3 reachColor;
uniform vec3 lineDark;
uniform float levelLines;
float groundSteps(vec2 offset) {
  return texture2D(groundState, vTileUv + offset / mapSize).a * 255.0;
}
// The square tile under this point, for the signs of a tool in hand: they show the true grid.
vec2 squareUv() {
  return (floor(vec2(vWorld.x, mapSize.y - vWorld.z)) + 0.5) / mapSize;
}
// 1.0 when the tile at this offset carries the reach wash.
float washAt(vec2 offset) {
  return step(${(WASH_CODE - 0.5).toFixed(1)}, floor(texture2D(groundState, squareUv() + offset / mapSize).b * 255.0 / ${HIGHLIGHT_SCALE.toFixed(1)} + 0.5));
}
// The placement mark of the tile at this offset: 0 none, else a grade (1..3), plus
// ${MARK_ROAD_FIRST.toFixed(1)} when a road must come first. It is what is left of the byte below the highlight's scale.
float markAt(vec2 offset) {
  float byte = floor(texture2D(groundState, squareUv() + offset / mapSize).b * 255.0 + 0.5);
  return byte - ${HIGHLIGHT_SCALE.toFixed(1)} * floor(byte / ${HIGHLIGHT_SCALE.toFixed(1)});
}
void main(void) {
  vec4 state = texture2D(groundState, vTileUv);
  state.b = texture2D(groundState, squareUv()).b;
  float top = step(0.5, vNormal.y);
  vec2 ground = vec2(vWorld.x, mapSize.y - vWorld.z);
  // Kinds of ground and the silt run into each other over about half a tile, along a ragged
  // line: the reader mixes the four nearest tiles, with weights sharpened here and moved by a little noise.
  vec3 uneven = texture2D(noiseSheet, ground * 0.107).rgb * 2.0 - 1.0;
  vec2 ragged = uneven.rg * 0.32;
  vec2 q = clamp(vCell + ragged, vec2(0.5), mapSize - 0.5) - 0.5;
  vec2 q0 = floor(q);
  vec4 cover = texture2D(groundCover, (q0 + 0.5 + smoothstep(0.22, 0.78, q - q0)) / mapSize);
  vec3 kind = cover.rgb;
  float silt = cover.a;
  // A fine grain; the large, quiet patches are in the colours of the cover, see patchAt.
  vec3 base = mix(vColor.rgb, kind * vColor.a, top) * (1.0 + 0.02 * uneven.b);
  // Silt left by the flood darkens and enriches the ground; ground under water is wet.
  base = mix(base, siltColor, silt * 0.45);
  base = mix(base, wetColor, step(0.002, state.r) * 0.3);
  // Terraces must read from every heading, also where their risers face away: a soft shadow
  // at the foot of a higher neighbour and a thin light lip above a lower one. The distances
  // are taken in the grid the ground is curved from, so the pair follows the curved edge.
  vec2 f = clamp(vCell - floor(vTileUv * mapSize), 0.0, 1.0);
  float here = state.a * 255.0;
  // Only the three neighbours on this point's side of the middle can be within reach of a mark.
  vec2 side = vec2(f.x < 0.5 ? -1.0 : 1.0, f.y < 0.5 ? -1.0 : 1.0);
  vec2 rest = 0.5 - abs(f - 0.5);
  vec3 there = vec3(groundSteps(vec2(side.x, 0.0)), groundSteps(vec2(0.0, side.y)), groundSteps(side)) - here;
  vec3 away = vec3(rest.x, rest.y, length(rest));
  vec3 higher = mix(vec3(2.0), away, step(0.5, there));
  vec3 lower = mix(vec3(2.0), away, step(0.5, -there));
  float toHigher = min(higher.x, min(higher.y, higher.z));
  float toLower = min(lower.x, min(lower.y, lower.z));
  float foot = 1.0 - smoothstep(0.0, 0.42, toHigher);
  float lip = 1.0 - smoothstep(0.04, 0.1, toLower);
  base *= 1.0 - top * 0.2 * foot;
  base += top * 0.05 * lip * (1.0 - foot);
  // While something that needs level ground is in hand: a pale line along the edge of every
  // terrace and a dark band at the foot of it, wide enough for the farthest view. The strength
  // of the pair tells up from down.
  float edgeUp = 1.0 - step(0.13, toLower);
  float edgeDown = 1.0 - step(0.2, toHigher);
  vec3 light = sunColor * max(dot(vNormal, sunToward), 0.0) + mix(groundColor, skyColor, vNormal.y * 0.5 + 0.5);
  vec3 lit = base * light;
  float stateByte = floor(state.b * 255.0 + 0.5);
  float mark = stateByte - ${HIGHLIGHT_SCALE.toFixed(1)} * floor(stateByte / ${HIGHLIGHT_SCALE.toFixed(1)});
  float raw = floor(stateByte / ${HIGHLIGHT_SCALE.toFixed(1)});
  float wash = step(${(WASH_CODE - 0.5).toFixed(1)}, raw);
  float code = raw - ${WASH_CODE.toFixed(1)} * wash;
  // From here on the square tile counts, not the curved one.
  f = fract(ground);
  if (wash > 0.5 && top > 0.5) {
    // The ground a water source serves: an even wash in the water accent, a fine dot in the
    // middle of every tile (so that it is not told by colour alone) and a line along the
    // edge of the reach.
    vec2 w = fract(vWorld.xz);
    float edge = 0.0;
    edge = max(edge, (1.0 - washAt(vec2(1.0, 0.0))) * (1.0 - step(0.1, 1.0 - f.x)));
    edge = max(edge, (1.0 - washAt(vec2(-1.0, 0.0))) * (1.0 - step(0.1, f.x)));
    edge = max(edge, (1.0 - washAt(vec2(0.0, 1.0))) * (1.0 - step(0.1, 1.0 - f.y)));
    edge = max(edge, (1.0 - washAt(vec2(0.0, -1.0))) * (1.0 - step(0.1, f.y)));
    float pip = 1.0 - step(0.09, length(w - vec2(0.5)));
    lit = mix(lit, reachColor, 0.3 + 0.5 * edge + 0.3 * pip);
  }
  if (mark > 0.5 && top > 0.5) {
    // Where the tool in hand may stand. The sign must read on the pale dry ground and on the
    // green plain alike, so it is a pair like the terrace lines: a light shape with a dark
    // rim. The grade is told by the shape, not by colour alone, and the shapes differ in how
    // much of the tile is light, so that they still differ when a tile is a few pixels wide
    // (D_round_3_first_player): a big filled lozenge on lightened ground (it will work here),
    // a wide thin outline whose middle is plain ground (it may stand; something is still to
    // come), a bar in the warning colour (it may stand and will not work well). The marked
    // ground has a dark-and-light line along its edge, which is what is left of it in the
    // farthest view. Ground that only wants a road has the same signs, smaller and fainter,
    // and no edge line.
    float roadFirst = step(${(MARK_ROAD_FIRST - 0.5).toFixed(1)}, mark);
    float grade = mark - ${MARK_ROAD_FIRST.toFixed(1)} * roadFirst;
    float poor = step(2.5, grade);
    float fair = step(1.5, grade) * (1.0 - poor);
    vec2 c = abs(f - vec2(0.5));
    float size = 0.36 - 0.08 * roadFirst;
    float lozenge = c.x + c.y;
    float shape = 1.0 - step(size, lozenge);
    // The outline has no dark rim: with one it would be as heavy as the filled sign.
    float rim = (1.0 - step(size + 0.07, lozenge)) * (1.0 - shape) * (1.0 - fair);
    // Hollow: the inside of the lozenge is cut out.
    float hole = fair * (1.0 - step(size - 0.07, lozenge));
    // Poor: a short bar instead of the lozenge.
    float barSize = size - 0.09;
    float bar = (1.0 - step(barSize, c.x)) * (1.0 - step(0.07, c.y));
    float barRim = (1.0 - step(barSize + 0.06, c.x)) * (1.0 - step(0.13, c.y)) * (1.0 - bar);
    shape = mix(shape * (1.0 - hole), bar, poor);
    rim = mix(rim, barRim, poor);
    float strength = 1.0 - 0.5 * roadFirst;
    vec3 signColor = mix(okColor, warnColor, poor);
    // The tile's own tone says the same as the shape (D_no_traps_in_building): lightened where it
    // will work, darkened where something is still to come or it will not work well.
    lit = mix(lit, okColor, 0.4 * (1.0 - 0.6 * roadFirst) * (1.0 - poor) * (1.0 - fair));
    lit = mix(lit, lineDark, 0.2 * (1.0 - 0.6 * roadFirst) * max(poor, fair));
    // The edge of ground that takes the tool now (not of ground that waits for a road).
    float edgeOut = 0.0;
    float edgeIn = 0.0;
    float here1 = 1.0 - roadFirst;
    float e = 1.0 - step(0.5, markAt(vec2(1.0, 0.0))) + step(${(MARK_ROAD_FIRST - 0.5).toFixed(1)}, markAt(vec2(1.0, 0.0)));
    edgeOut = max(edgeOut, e * (1.0 - step(0.06, 1.0 - f.x)));
    edgeIn = max(edgeIn, e * (1.0 - step(0.13, 1.0 - f.x)));
    e = 1.0 - step(0.5, markAt(vec2(-1.0, 0.0))) + step(${(MARK_ROAD_FIRST - 0.5).toFixed(1)}, markAt(vec2(-1.0, 0.0)));
    edgeOut = max(edgeOut, e * (1.0 - step(0.06, f.x)));
    edgeIn = max(edgeIn, e * (1.0 - step(0.13, f.x)));
    e = 1.0 - step(0.5, markAt(vec2(0.0, 1.0))) + step(${(MARK_ROAD_FIRST - 0.5).toFixed(1)}, markAt(vec2(0.0, 1.0)));
    edgeOut = max(edgeOut, e * (1.0 - step(0.06, 1.0 - f.y)));
    edgeIn = max(edgeIn, e * (1.0 - step(0.13, 1.0 - f.y)));
    e = 1.0 - step(0.5, markAt(vec2(0.0, -1.0))) + step(${(MARK_ROAD_FIRST - 0.5).toFixed(1)}, markAt(vec2(0.0, -1.0)));
    edgeOut = max(edgeOut, e * (1.0 - step(0.06, f.y)));
    edgeIn = max(edgeIn, e * (1.0 - step(0.13, f.y)));
    lit = mix(lit, okColor, here1 * edgeIn * 0.85);
    lit = mix(lit, lineDark, here1 * edgeOut * 0.8);
    lit = mix(lit, lineDark, rim * 0.7 * strength);
    lit = mix(lit, signColor, shape * 0.92 * strength);
  }
  // The riser itself is dark too, so that the pair stays one line from every heading.
  lit = mix(lit, lineDark, levelLines * max(top * edgeDown * 0.75, (1.0 - top) * 0.6));
  lit = mix(lit, okColor, levelLines * top * edgeUp * 0.9);
  if (code > 0.5 && top > 0.5) {
    // Tile highlight: a tint, a frame along the tile's edge and, for a refusal, a hatch, so
    // that "cannot build here" is never told by colour alone. A warning (code 4) has its own
    // colour and a sparse hatch the other way.
    vec2 f = fract(vWorld.xz);
    float frame = 1.0 - step(0.07, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    // What a clearing would remove (code 3) has the refusal's colour as an even tint, without
    // hatch or tile frames: the overlay draws the outline of the whole thing.
    // A footprint on two levels: its main level (code 6) in the refusal's colour without a
    // hatch, the tiles off that level (code 5) with a dense cross-hatch.
    float onLevel = step(5.5, code);
    float offLevel = step(4.5, code) * (1.0 - onLevel);
    float warned = step(3.5, code) * (1.0 - step(4.5, code));
    float clearing = step(2.5, code) * (1.0 - step(3.5, code));
    frame *= 1.0 - clearing;
    float blocked = step(1.5, code) * (1.0 - clearing) * (1.0 - warned);
    float hatch = blocked * step(0.5, fract((vWorld.x + vWorld.z) * 3.0));
    hatch = max(hatch, warned * step(0.72, fract((vWorld.x - vWorld.z) * 2.0)));
    float cross = max(step(0.55, fract((vWorld.x + vWorld.z) * 3.0)), step(0.55, fract((vWorld.x - vWorld.z) * 3.0)));
    hatch = mix(hatch * (1.0 - onLevel), cross, offLevel);
    vec3 tint = mix(mix(okColor, blockedColor, max(blocked, clearing)), warnColor, warned);
    lit = mix(lit, tint, 0.34 - 0.12 * onLevel + 0.16 * clearing + 0.5 * max(frame * (1.0 - 0.5 * onLevel), hatch));
  }
  gl_FragColor = vec4(lit, 1.0);
}
`;

export interface Terrain {
  readonly chunks: readonly Mesh[];
  readonly material: ShaderMaterial;
  readonly triangles: number;
  /** Shapes the chunks again that hold corners of these tiles (inclusive rectangle). */
  reshape(x0: number, y0: number, x1: number, y1: number): void;
}

export function createTerrain(scene: Scene, field: GroundField, terrainLayer: LayerLike, groundState: GroundState, look: GameLook, terrainLook: TerrainLook, curve: GroundCurve): Terrain {
  const material = new ShaderMaterial(
    "terrain",
    scene,
    { vertex: SHADER_NAME, fragment: SHADER_NAME },
    {
      attributes: ["position", "normal", "color", "uv", "cell"],
      uniforms: ["world", "viewProjection", "mapSize", "sunToward", "sunColor", "skyColor", "groundColor", "siltColor", "wetColor", "okColor", "blockedColor", "warnColor", "reachColor", "lineDark", "levelLines"],
      samplers: ["groundState", "groundCover", "noiseSheet"],
    },
  );
  material.setTexture("groundState", groundState.texture);
  groundState.setCover((t) => {
    const [r, g, b] = terrainLook.kindColors[terrainLayer[t] ?? 0] ?? [1, 0, 1];
    const patch = 1 + patchAt(t % field.width, Math.floor(t / field.width)) * 0.05;
    return [Math.min(1, r * patch), Math.min(1, g * patch), Math.min(1, b * patch)];
  });
  material.setTexture("groundCover", groundState.cover);
  const noise = RawTexture.CreateRGBATexture(noiseSheet(NOISE_SIZE, NOISE_CELLS), NOISE_SIZE, NOISE_SIZE, scene, true, false, Constants.TEXTURE_LINEAR_LINEAR_MIPNEAREST);
  noise.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE;
  noise.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  material.setTexture("noiseSheet", noise);
  material.setVector2("mapSize", new Vector2(field.width, field.height));
  material.setVector3("sunToward", new Vector3(...look.sunToward).normalize());
  material.setColor3("sunColor", new Color3(...look.sunColor));
  material.setColor3("skyColor", new Color3(...look.skyColor));
  material.setColor3("groundColor", new Color3(...look.groundColor));
  material.setColor3("siltColor", new Color3(...look.silt));
  material.setColor3("wetColor", new Color3(...look.wetGround));
  material.setColor3("okColor", new Color3(...look.highlightOk));
  material.setColor3("blockedColor", new Color3(...look.highlightBlocked));
  material.setColor3("warnColor", new Color3(...look.highlightWarned));
  material.setColor3("reachColor", new Color3(...look.reach));

  material.setColor3("lineDark", new Color3(...look.levelLine));
  material.setFloat("levelLines", 0);

  const chunks: Mesh[] = [];
  let triangles = 0;
  for (let cy = 0; cy < field.height; cy += TERRAIN_CHUNK_TILES) {
    for (let cx = 0; cx < field.width; cx += TERRAIN_CHUNK_TILES) {
      const geometry = buildTerrainChunk(field, terrainLayer, terrainLook, cx, cy, TERRAIN_CHUNK_TILES, curve);
      const mesh = new Mesh(`terrain-${cx / TERRAIN_CHUNK_TILES}-${cy / TERRAIN_CHUNK_TILES}`, scene);
      const data = new VertexData();
      data.positions = geometry.positions;
      data.normals = geometry.normals;
      data.colors = geometry.colors;
      data.uvs = geometry.uvs;
      data.indices = geometry.indices;
      data.applyToMesh(mesh, true);
      mesh.setVerticesData("cell", geometry.cells, false, 2);
      mesh.hasVertexAlpha = false;
      mesh.material = material;
      mesh.isPickable = false;
      mesh.freezeWorldMatrix();
      chunks.push(mesh);
      triangles += geometry.triangles;
    }
  }
  const reshape = (x0: number, y0: number, x1: number, y1: number): void => {
    let index = 0;
    for (let cy = 0; cy < field.height; cy += TERRAIN_CHUNK_TILES) {
      for (let cx = 0; cx < field.width; cx += TERRAIN_CHUNK_TILES) {
        const mesh = chunks[index++];
        if (!mesh || x1 + 1 < cx || y1 + 1 < cy || x0 > cx + TERRAIN_CHUNK_TILES || y0 > cy + TERRAIN_CHUNK_TILES) continue;
        const geometry = buildTerrainChunk(field, terrainLayer, terrainLook, cx, cy, TERRAIN_CHUNK_TILES, curve);
        mesh.updateVerticesData(VertexBuffer.PositionKind, geometry.positions);
        mesh.updateVerticesData(VertexBuffer.NormalKind, geometry.normals);
        mesh.updateIndices(geometry.indices);
      }
    }
  };
  return { chunks, material, triangles, reshape };
}
