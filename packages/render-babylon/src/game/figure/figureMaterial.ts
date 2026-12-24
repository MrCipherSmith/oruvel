// How the shared `walker` material draws people (REN-M7): the shader reads a person's pose from
// the pose table, dresses them, and fades them in and out. One plugin on one material; no draw
// call, no material per person.
//
// Why not the engine's own reader of baked animations: it shows one whole frame of one clip. A
// person needs two rows and a share between them, for steps that stay smooth from near and for
// a change of clip without a jump. The table, the per-instance numbers and the frames worked
// out from the simulation's time are what REN-M7 and REN-M15 ask for; only the reader is ours.
//
// Per vertex   `figureBones`: two bones and the share of the second.
//              The alpha of the vertex colour: whose colour it takes (`MASK_*` of body.ts).
// Per instance `figurePose`: row A, row B, the share of B, and how much of the person is there.
//              `figureCloth`: the garment's colour, and the skin's as one packed number.
//              `figureAccent`: the accent colour. A carried thing takes this as its tint and its
//              alpha as how much of it is there.
//
// A person who fades is not see-through: pixels are left out in a fixed 4 x 4 pattern, which
// needs no sorting and no second material. GLSL only (WebGL2 is the baseline, REN-M2).

import { Constants } from "@babylonjs/core/Engines/constants.js";

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines.js";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { ClipTable } from "./clips.js";

export const BONES_KIND = "figureBones";
export const POSE_KIND = "figurePose";
export const CLOTH_KIND = "figureCloth";
export const ACCENT_KIND = "figureAccent";

/** Three texels per bone: the rows of its matrix with the shift at the end of each. */
const TEXELS = 3;

const VERTEX_DEFINITIONS = `
attribute vec4 figureAccent;
varying float vFigureShown;
#ifdef FIGUREBODY
attribute vec3 figureBones;
attribute vec4 figurePose;
attribute vec4 figureCloth;
uniform highp sampler2D figurePoses;
mat3x4 figureBone(int bone,int row){
return mat3x4(texelFetch(figurePoses,ivec2(bone*3,row),0),texelFetch(figurePoses,ivec2(bone*3+1,row),0),texelFetch(figurePoses,ivec2(bone*3+2,row),0));
}
mat3x4 figureRow(int row){
mat3x4 first=figureBone(int(figureBones.x),row);
return figureBones.z>0.0?first*(1.0-figureBones.z)+figureBone(int(figureBones.y),row)*figureBones.z:first;
}
#endif
`;

const VERTEX_POSITION = `
#ifdef FIGUREBODY
mat3x4 figureSkin=figureRow(int(figurePose.x));
if(figurePose.z>0.0){figureSkin=figureSkin*(1.0-figurePose.z)+figureRow(int(figurePose.y))*figurePose.z;}
positionUpdated=vec4(positionUpdated,1.0)*figureSkin;
#endif
`;

const VERTEX_NORMAL = `
#if defined(FIGUREBODY) && defined(NORMAL)
normalUpdated=normalize(vec4(normalUpdated,0.0)*figureSkin);
#endif
`;

const VERTEX_END = `
#ifdef FIGUREBODY
vFigureShown=figurePose.w;
{
float skin=figureCloth.a;
vec3 skinColor=vec3(floor(skin/65536.0),floor(mod(skin,65536.0)/256.0),mod(skin,256.0))/255.0;
float mask=color.a;
vec3 worn=mask>0.75?figureCloth.rgb:mask>0.375?figureAccent.rgb:mask>0.125?skinColor:vec3(1.0);
vColor.rgb=color.rgb*worn;
}
#else
vFigureShown=figureAccent.a;
vColor.rgb=color.rgb*figureAccent.rgb;
#endif
`;

const FRAGMENT_DEFINITIONS = `
varying float vFigureShown;
`;

const FRAGMENT_BEGIN = `
if(vFigureShown<0.999){
ivec2 cell=ivec2(gl_FragCoord.xy)&3;
int x=cell.x^cell.y;
int rank=((x&1)<<3)|((cell.y&1)<<2)|((x&2))|((cell.y&2)>>1);
if((float(rank)+0.5)/16.0>vFigureShown) discard;
}
`;

/** The matrices of the table as texels. */
function posesTexture(scene: Scene, table: ClipTable): RawTexture {
  const bones = table.rowLength / 16;
  const texels = new Float32Array(table.rowCount * bones * TEXELS * 4);
  for (let bone = 0; bone < table.rowCount * bones; bone++) {
    for (let axis = 0; axis < TEXELS; axis++) {
      for (let k = 0; k < 4; k++) texels[(bone * TEXELS + axis) * 4 + k] = table.rows[bone * 16 + k * 4 + axis] ?? 0;
    }
  }
  const texture = new RawTexture(texels, bones * TEXELS, table.rowCount, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  texture.name = "figure-poses";
  return texture;
}

export class FigurePlugin extends MaterialPluginBase {
  readonly poses: RawTexture;

  constructor(material: Material, scene: Scene, table: ClipTable) {
    super(material, "Figure", 200, { FIGUREBODY: false }, true, true);
    this.poses = posesTexture(scene, table);
  }

  override getClassName(): string {
    return "FigurePlugin";
  }

  /** The same material draws bodies and what they carry; only a body has bones. */
  override prepareDefines(defines: MaterialDefines, _scene: Scene, mesh: AbstractMesh): void {
    defines["FIGUREBODY"] = mesh.isVerticesDataPresent(BONES_KIND);
  }

  override getAttributes(attributes: string[], _scene: Scene, mesh: AbstractMesh): void {
    attributes.push(ACCENT_KIND);
    if (mesh.isVerticesDataPresent(BONES_KIND)) attributes.push(BONES_KIND, POSE_KIND, CLOTH_KIND);
  }

  override getSamplers(samplers: string[]): void {
    samplers.push("figurePoses");
  }

  override isReadyForSubMesh(): boolean {
    return this.poses.isReady();
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.setTexture("figurePoses", this.poses);
  }

  override dispose(forceDisposeTextures?: boolean): void {
    if (forceDisposeTextures === true) this.poses.dispose();
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === "vertex") {
      return {
        CUSTOM_VERTEX_DEFINITIONS: VERTEX_DEFINITIONS, CUSTOM_VERTEX_UPDATE_POSITION: VERTEX_POSITION,
        CUSTOM_VERTEX_UPDATE_NORMAL: VERTEX_NORMAL, CUSTOM_VERTEX_MAIN_END: VERTEX_END,
      };
    }
    return shaderType === "fragment" ? { CUSTOM_FRAGMENT_DEFINITIONS: FRAGMENT_DEFINITIONS, CUSTOM_FRAGMENT_MAIN_BEGIN: FRAGMENT_BEGIN } : null;
  }
}

/** A colour as one number for `figureCloth`: three bytes fit a float exactly. */
export function packColor(rgb: readonly [number, number, number]): number {
  return Math.round(rgb[0] * 255) * 65536 + Math.round(rgb[1] * 255) * 256 + Math.round(rgb[2] * 255);
}
