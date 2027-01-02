// The program's icon for macOS and Windows: both kinds of file are a small table around PNG
// pictures, here around the game's own icon (`apps/game/public/icons`).

/** An `.icns` with the one picture of 512 x 512 pixels. */
export function icnsOf(png512: Uint8Array): Uint8Array {
  const file = Buffer.alloc(16 + png512.byteLength);
  file.write("icns", 0, "latin1");
  file.writeUInt32BE(file.byteLength, 4);
  file.write("ic09", 8, "latin1");
  file.writeUInt32BE(8 + png512.byteLength, 12);
  file.set(png512, 16);
  return file;
}

/** An `.ico` with one picture of at most 256 x 256 pixels. */
export function icoOf(png: Uint8Array, size: number): Uint8Array {
  const file = Buffer.alloc(22 + png.byteLength);
  file.writeUInt16LE(1, 2); // an icon
  file.writeUInt16LE(1, 4); // one picture
  file.writeUInt8(size % 256, 6);
  file.writeUInt8(size % 256, 7);
  file.writeUInt16LE(1, 10); // colour planes
  file.writeUInt16LE(32, 12); // bits per pixel
  file.writeUInt32LE(png.byteLength, 14);
  file.writeUInt32LE(22, 18);
  file.set(png, 22);
  return file;
}
