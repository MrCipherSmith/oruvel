// Per-instance tint on part of a mesh only (walker clothing, REN-M7).
//
// `StandardMaterial` multiplies the instance colour into the vertex colour of the whole mesh.
// This material plugin adds one line at the end of the vertex shader that redoes the mix with
// a mask: the alpha of the vertex colour. Alpha 1 takes the instance colour (as before), alpha
// 0 keeps the vertex colour as it is. The mesh must keep `hasVertexAlpha = false`, so the
// alpha value is never used for transparency. No extra attribute, uniform, texture or draw
// call. GLSL only (WebGL2 is the baseline, REN-M2).

import type { Material } from "@babylonjs/core/Materials/material.js";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase.js";

const TINT_MASK_CODE = `
#if defined(VERTEXCOLOR) && defined(INSTANCESCOLOR) && defined(INSTANCES)
vColor.rgb=colorUpdated.rgb*mix(vec3(1.0),instanceColor.rgb,colorUpdated.a);
#endif
`;

export class TintMaskPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    // Priority 200 as in the engine's own examples; added to the material and enabled at once.
    super(material, "TintMask", 200, undefined, true, true);
  }

  override getClassName(): string {
    return "TintMaskPlugin";
  }

  override getCustomCode(shaderType: string): { [pointName: string]: string } | null {
    return shaderType === "vertex" ? { CUSTOM_VERTEX_MAIN_END: TINT_MASK_CODE } : null;
  }
}
