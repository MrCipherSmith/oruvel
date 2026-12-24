// Screenshot and measurement tools for the render spike. The scripts are run through the
// package scripts (`gen`, `shot`, `measure`, `diff`); this entry only shares the PNG helpers.
export { decodePng, differingPixelShare, distinctColors, lumaVariance, type Image } from "./png.js";
