import { PNG } from "pngjs";
import type { PreviewImage } from "../preview";

/** PNG bytes of an RGBA picture. */
export function encodePng(image: PreviewImage): Uint8Array {
  const png = new PNG({ width: image.width, height: image.height });
  png.data.set(image.rgba);
  return PNG.sync.write(png);
}
