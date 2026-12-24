// Pointing at a sign over a building, or at the building under it.
//
//   mouse   resting on either shows the label; a click on the sign opens the panel (the tool's
//           own click, which asks `under` first); leaving takes the label away.
//   finger  a tap on the sign shows the label, which stays; a second tap on the same sign, or
//           the label's button, opens the panel. A tap anywhere else, a move of the view
//           or a tool taken in hand takes the label away. A tap on the BUILDING selects it as
//           ever: the panel says the same and more.
//
// While a building is pointed at its sign is drawn in full and before the others, so that a
// small one can be read and nobody doubts whose it is.
//
// Pure logic over the ports: the shell joins it to the view and to the guidance.

export interface SignPointerPorts {
  /** The building whose sign is under a point, with so many pixels around it, or -1. */
  signAt(x: number, y: number, reach: number): number;
  /** The building whose body is under a point, or -1. */
  bodyAt(x: number, y: number): number;
  hasSign(building: number): boolean;
  /** Something nearer to the player is under the point: a person has a label of their own. */
  personAt(x: number, y: number): boolean;
  light(building: number): void;
  /** The label is wanted at this building, or nowhere (null). */
  show(pointed: { readonly building: number; readonly pinned: boolean } | null): void;
  /** Opens the building's panel. */
  open(building: number): void;
  /** Changes whenever the view shows the ground at another place or size. */
  pose(): string;
  /** A tool is in hand: the map is the tool's. */
  busy(): boolean;
  /** Pixels around a sign that still count to it for a finger. */
  readonly reach: number;
}

export interface SignPointer {
  /** A mouse or a pen moves over the map. True when it is at a sign or a building with one. */
  move(x: number, y: number): boolean;
  /** It left the map, or the map is another's now. A label a finger asked for stays. */
  leave(): void;
  /** A finger tapped the map. True when the tap was for a sign. */
  tap(x: number, y: number): boolean;
  /** The building whose sign is under a point, or -1: what a click there means. */
  under(x: number, y: number): number;
  /** The label's own button: the panel of its building. */
  open(): void;
  /** Once a frame: the view may have moved under a resting pointer or a label. */
  frame(): void;
  /** Whether the pointer rests on a sign itself: a press there opens something. */
  readonly onSign: boolean;
}

export function createSignPointer(ports: SignPointerPorts): SignPointer {
  let building = -1;
  let pinned = false;
  let onSign = false;
  let rest: { readonly x: number; readonly y: number } | null = null;
  let pose = "";

  const point = (next: number, pin: boolean): void => {
    if (next === building && pin === pinned) return;
    building = next;
    pinned = next >= 0 && pin;
    ports.light(next);
    ports.show(next < 0 ? null : { building: next, pinned });
  };

  const move = (x: number, y: number): boolean => {
    rest = { x, y };
    pose = ports.pose();
    const sign = ports.signAt(x, y, 0);
    onSign = sign >= 0;
    const body = onSign || ports.personAt(x, y) ? -1 : ports.bodyAt(x, y);
    const found = onSign ? sign : body >= 0 && ports.hasSign(body) ? body : -1;
    point(found, false);
    return found >= 0;
  };
  const open = (): void => {
    const asked = building;
    point(-1, false);
    if (asked >= 0) ports.open(asked);
  };

  return {
    move,
    leave() {
      rest = null;
      onSign = false;
      if (!pinned) point(-1, false);
    },
    tap(x, y) {
      const sign = ports.signAt(x, y, ports.reach);
      rest = null;
      onSign = false;
      if (sign >= 0 && pinned && sign === building) {
        open();
        return true;
      }
      point(sign, true);
      pose = ports.pose();
      return sign >= 0;
    },
    under: (x, y) => ports.signAt(x, y, 0),
    open,
    frame() {
      if (ports.busy()) {
        rest = null;
        onSign = false;
        point(-1, false);
        return;
      }
      if (rest === null && building < 0) return;
      if (ports.pose() === pose) return;
      if (pinned) point(-1, false);
      else if (rest !== null) move(rest.x, rest.y);
    },
    get onSign() {
      return onSign;
    },
  };
}
