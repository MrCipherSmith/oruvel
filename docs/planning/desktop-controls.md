# Controls on a computer: plan

The owner plays on a laptop, with its trackpad and with a mouse, and chose three things: an
overview of the map with the map's layers, faster ways to move the map, and building by drag
and by keys. This page says what there was, what was missing and what is built. The decision
and its results are in `decisions.md` under `D_desktop_controls`.

## What there was

| Part | There already |
| --- | --- |
| Overview and layers | Nothing on screen. The PRD plans a "Valley glance" at the lower left and a lens button (9.1, FR-OVER-01..07); keys were kept for lenses (L, Shift+1..3) and did nothing. While a tool is in hand the ground shows where it may stand and what a well reaches. |
| Moving the map | W A S D and the arrows; a drag with the right or the middle button, with Space held, or with the left button and nothing in hand; two fingers on a trackpad; the wheel and a pinch zoom towards the pointer; Q and E turn. One setting: what a scroll does. |
| Building | A drag lays a block of house lots, a plot or a road, with the total price at the pointer. A digit opens a category and a letter, shown on the card, takes the building. |

## What was missing

- An overview; any layer of the map.
- Scrolling at the edge of the window; a faster pace; a choice of pace; a held pan key went on
  under an open window.
- The number of lots and the size of a plot before the button is let go; a key that takes the
  last building again. No page of the game listed its keys.

## What is built

1. **The overview of the valley.** A small map at the lower left, above the dock's row, drawn
   in the same projection as the view, so that up on it is up on the screen and the frame of
   the view is an upright rectangle. It shows ground, water, roads, buildings and fires. A
   press or a drag on it moves the view. It folds to a button (Shift+M). In a full window it
   starts open and remembers; in a low and a tall window it starts as its button, and it and
   the guide's line are never open together there.
2. **Five layers,** each from facts the simulation view already gives: water, food, fire, silt,
   flood. A row of buttons under the overview, L for the next one, Shift+1 to Shift+5 for one
   of them, the same key or Escape to clear. A layer is drawn on the ground, over the buildings
   and on the overview, with one sentence and a legend. Steps differ in lightness and size,
   never in hue alone.
3. **Moving.** The edge of the window moves the map after a short rest there: for a mouse only,
   never over a panel, outside the window or under an open window. Shift makes the keys faster.
   The menu gets a page "Controls": scrolling, the edge (on or off), the pace, and the list of keys.
4. **Building.** The hint at the pointer counts what the drag lays (lots, plot size, road
   length) beside the total price. R with nothing in hand takes the last building again.

Not built here: values under the pointer in a layer (FR-OVER-05), the other lenses of the PRD
(FR-OVER-02, 03), a key for demolishing, zoom keys that aim at the pointer (they zoom about the
middle, as before). The simulation core is not touched.
