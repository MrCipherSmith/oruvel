// The path of a road drag (FR-ROAD-01): from tile A to tile B along an L, which is as short
// as any path between them. By default the longer leg comes first (when both are equally
// long: the east-west leg); `flip` puts the bend at the other corner. The result is the
// `path` of a "placeRoad" command: x,y pairs, each tile touching the one before by an edge.
export function roadDragPath(x0: number, y0: number, x1: number, y1: number, flip: boolean): number[] {
  const dx = x1 > x0 ? x1 - x0 : x0 - x1;
  const dy = y1 > y0 ? y1 - y0 : y0 - y1;
  const horizontalFirst = (dx >= dy) !== flip;
  const stepX = x1 > x0 ? 1 : -1;
  const stepY = y1 > y0 ? 1 : -1;
  const path: number[] = [x0, y0];
  let x = x0;
  let y = y0;
  if (horizontalFirst) {
    while (x !== x1) { x += stepX; path.push(x, y); }
    while (y !== y1) { y += stepY; path.push(x, y); }
  } else {
    while (y !== y1) { y += stepY; path.push(x, y); }
    while (x !== x1) { x += stepX; path.push(x, y); }
  }
  return path;
}
