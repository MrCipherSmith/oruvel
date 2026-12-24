# People in the game view: the study behind the figures

Written on 24 December 2026 as a proposal, after the owner had played the live build and found
the people badly drawn and badly animated. **The owner chose ways (a) and (d) of section 2 the same
day**, and the figures are built: what was decided, built and measured is in
`D_figures_own_code` (`docs/planning/decisions.md`), how people look and are told apart in
`docs/style-guide.md` ("People in the game view"). This page keeps what the choice rested on: the
findings, the ways compared and the prompts of the design sheets.

## 1. What was wrong with the first figure

- **The technique is the planned one, the figure is a stand-in.** Bodies are one draw call of
  thin instances with poses baked into a texture (REN-M7), tunic colour per person, props as
  separate instanced meshes (REN-X7). The body itself was 15 boxes, 180
  triangles, each box tied to one of 9 bones; the CC0 rig of `D_walkers` was never taken
  (M0-16 is not started). Every pose is a sum of sine waves.
- **The walk is not a walk.** The knee is bent about 39 degrees while the leg goes back (when
  it should carry the body) and straight while it comes forward. Measured without a picture
  (`game/figure/slide.ts`): the foot that bears the weight slides 1.84 times the distance covered at
  the default zoom and 1.31 times at the closest; a planted walk scores 0. The soles also sink
  0.036 of a body height into the ground.
- **Step rate ignores body size.** A loop is tied to the tile (1.6 loops a tile), while the
  body is drawn 0.80 tile tall at the default zoom and 0.48 at the closest. At the game's
  1 tile a second a person covers 1.25 body heights a second by default and 2.08 up close:
  a brisk walk and a run, drawn with the same strolling legs.
- **One body for everybody.** No elbows, hands or neck; the tunic is a box that the legs pass
  through; arms are straight pendulums. Professions differ by headcloth colour and a prop that
  floats at a fixed offset beside the body. A child is the adult scaled to 0.66. Skin is the
  wall colour `mud_brick_dark`, so a person in front of a mud wall has little contrast.
- **Motion on the map.** Rule walkers go down the middle of the tile in single file, turn by a
  straight blend over 30% of a tile, appear and vanish at doors, and switch between walking
  and standing in one frame (the shader shows whole frames, 24 to a loop). Townspeople already
  have lanes and softened turns (`streetLife.ts`); rule walkers do not.

## 2. Four ways to do better

One session is one working session with review. Costs were estimates made before the choice; what was tried is said. The Blender script was a trial and is no longer in the repository.

| Way | What it gives | Cost for all people | Risk | What the rules ask |
| --- | --- | --- | --- | --- |
| **(a) Own code (chosen)**: body and clips computed in the renderer package | Tried in a study: 486 triangles, 13 bones, two bones a vertex, clips built from the feet up. Every number is ours | 5 to 6 sessions | Low. The look stays "carved toy"; every new action is code | Code only: no shipped file, no origin record. Passes the checklist as own work |
| (b) Blender run by scripts, no window | Tried here: the Python module installs from the package registry in 5 seconds (1.0 GB on disk); a 150-line script grows a body round the same skeleton, weighs it by itself and writes 480 triangles in 1.7 seconds. Rounder shapes and automatic weights; later, a way in for clips made elsewhere | (a) plus 2 sessions for the pipeline | Medium. Nobody looks at the viewport, so a script in Blender is still code; the first body came out softer but less tidy than the code one. 1 GB more in every headless CI run, or built files committed against today's rule; output may change between tool versions | AST-S3 allows it for walkers. Each built file needs an origin record (method `code`, tool and version, licence `own-work`) |
| (c) A CC0 skeleton and clips, restyled (the first plan, `D_walkers`) | Not tried; nothing was downloaded. Clips made by hand or from recorded motion: the largest gain in motion for the hour, if they fit | 3 to 4 sessions, needs (b) to fit clips to our short legs | Medium to high. Our figure has legs of 0.42 body height; borrowed steps slide again until refitted. Style may not match the clay look. Someone must check that the pack does not derive from a game (AST-X2) | AST-M13: source address, licence text read and the date (`licenceUrl`, `licenceReadOn`), one record per file, restyled before release |
| **(d) Pictures from the owner's image tool (chosen, as design sheets)** | Cannot be the people: they are 3D bodies seen from four headings, 24 to 47 pixels tall; a flat picture cannot walk or turn. Can be (1) a design sheet that modelling follows, (2) flat art elsewhere: portraits for the reference book, the title screen, letter headers | 1 session to turn sheets into measures; flat art is its own line | Low for sheets (a guide, not shipped). Such tools drift from a palette and from each other | Prompt names no game, studio, artist or soundtrack; no picture of another game as input. A shipped picture needs a record with tool, model, prompt, seed, date, human edits and the tool's terms (AST-M12); palette and style rules apply. A sheet kept only as a guide is not shipped, but log its prompt all the same |

## 3. The choice

- **(a) is the base.** The faults were in proportions, clip logic and placement, and all three are
  mended in code at no cost in dependencies.
- **(d) as design sheets only**: `docs/planning/art/figure-sheets/`. The owner took a mix: the bodies
  of `01-turnaround-a` (man) and `01-turnaround-b` (woman), the trades of `02-market-*` and
  `03-trades-family-*`; `04-street-*` is the test of reading from above. They are a guide for the
  eye: nothing was traced, measured or converted from them.
- **(b) stays in reserve** for a shape or a clip that code cannot give.
- **(c) is not worth its risk now**: the walk it would bring is already planted by (a).

## 4. Design-sheet prompts for the owner's image tool

Ask for 2048x2048 (or the nearest square), plain pale background, no text, three variants each.
No reference image. Keep the prompt and the tool's name with each picture.

1. *Character design sheet for an original toy-like town of mud brick and reed in a river
   valley, ancient setting. One adult townsperson shown four times in a row: front, side,
   back, and a three-quarter view from above. Simple low-polygon shapes with flat faces and hard
   edges, like a painted clay figure: large head, short legs, about three heads tall,
   knee-long linen tunic with a cord at the waist, bare arms and legs, sandals, dark hair.
   Flat warm colours only, no outlines, no gradients, no texture: linen #EAE1C8, lime white
   #F5EEDD, skin warm brown, mud brick #C49A6C, reed yellow #D2BA6E. Even soft light, plain
   pale background, no text.*
2. *Same world and style. A line-up of five workers, front view, each clearly told apart by
   silhouette and one accent colour: a water carrier with a shoulder pole and two hanging jars
   (turquoise #30B7AA headcloth), a fire warden with a tall pole with a pennant and a bucket
   (madder red #C4483E), a food vendor with a wide tray held in front (saffron #F2A530), a
   carter pushing a low hand-cart with sacks (plain linen), a market buyer with a covered
   basket on the head (copper green #509D84). Low-polygon, flat colours, clay-toy proportions,
   plain pale background, no text.*
3. *Same world and style. A line-up of five more townspeople, front view: a field hand with a
   wide straw hat and a hoe (crop gold #E2BF52, green #518C47 kilt), a healer with a satchel
   and a small jar, a mender with a mallet and a coil of reed rope, a reckoner with a tally
   board (indigo #414F9E headcloth), and a family of three with a child and a bundle on a
   pole (pink #D98A8A headcloths). Low-polygon, flat colours, clay-toy proportions, plain
   pale background, no text.*
4. *Same world and style. Twelve tiny townspeople seen from high above at a steep angle,
   scattered on a pale sand street between mud-brick walls, each no taller than a doorway,
   carrying jars, baskets, poles and trays. The test is that each can be told apart at a
   glance from its outline and one colour. Low-polygon, flat warm colours, one warm sun from
   the upper left, no text.*
