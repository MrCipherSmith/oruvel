# Style guide v0

Status: **v0, written for spike S2** (roadmap M0-10). Values are provisional until the v1 freeze
(M1-02). Section 14 lists the choices left open for the S2 verdict (M0-23). Asset batch A1 (M1-41,
M1-42) added the `ground` category, six kit parts, the tiling rules of section 11 and the record in
section 13. Asset batch A2 (M1-44, and a stand-in for M1-43) added the `figures` and `goods`
categories, six kit parts, the icon and glyph rules of section 11 and its own record in section 13.

This guide turns PRD section 5.5 ("Art direction in words") into rules and numbers. It was written
from that text and from this project's own pipeline needs. No image, game or existing palette was
used as a reference (FR-ORG-01, FR-ORG-05).

Two files hold the values; this guide explains them:

| What | Single source |
|---|---|
| Colours | `packages/asset-kit/src/palette.ts` |
| Every other number below (scale, budgets, light, camera) | `packages/asset-kit/src/style.ts` |

A test (`tools/asset-build/src/style-guide.test.ts`) fails when the palette table or the key
numbers in this guide differ from those files.

## 1. The look

A painted clay model of a town on a table: chunky, clean, slightly toy-like, lit by one warm sun.
No realism, no grime, no texture noise. Colour comes in flat areas from one palette. Every object
is assembled from the same kit of parts, so a new one cannot stand out (pillar PIL-5).

## 2. Scale and file conventions (AST-M5)

| Rule | Value |
|---|---|
| Unit | 1 tile = 1 world unit = 1 glTF unit (the glTF "metre" is used unscaled) |
| Up axis | +Y |
| Origin | the centre of the footprint, on the ground (y = 0). See open choice 14.4 |
| Footprint | `[w, d]` tiles: x in [-w/2, w/2], z in [-d/2, d/2]. Nothing may reach outside it |
| Front | +Z is the default road side; the door attach point lies on that edge |
| Ground | the lowest point is at y = 0; no face lies on the ground plane (no hidden bottom faces) |
| Position grid | every vertex is snapped to 1/1024 unit |
| File | one `.glb` per (recipe, variant, slice): one scene, one node with no transform, one mesh, one triangle primitive |
| File name | `<id>.glb`, `<id>_<variant>.glb`, `<id>_p<slice>.glb`, in `assets/built/<category>/` |
| Categories | `buildings`, `props`, `monuments`; `ground`: flat one-tile pieces that join edge to edge (path pieces, field tiles); `figures`: one static figure per walker role, carried things included, facing +Z, origin between the feet; `goods`: one small model per good |
| Icons | `assets/built/icons/`: rendered icons, glyph atlases and two index files (section 11) |
| Portraits | `assets/built/portraits/`: pictures of people and their index (section 11) |
| People of the title | `assets/built/title/people.bin`, and `leaving.bin` for the last screen of a lost town (section 11) |
| Node extras | `rc`: `id`, `variant`, `slice`, `category`, `footprint`, `recipe`, `paletteVersion`, `attach` |

## 3. Proportions

The vertical scale is exaggerated by about a third, and doors and people are oversized against a
storey, so that silhouettes and walkers read at the farthest zoom.

| Measure | Units | Why |
|---|---|---|
| storey height | 0.8 | a plain storey would be about 0.6 of a tile; a third is added |
| door height | 0.5 | over half a storey, so the dark opening shows from far away |
| door width | 0.3 | |
| walker height | 0.45 | more than half a storey; a person is almost as tall as a door |
| terrain level | 0.25 | one step of the ground, and what one ramp climbs |
| minimum feature size | 0.04 | 1.4 screen pixels at the default zoom step (36 pixels per unit) |
| wall batter | 0.08 per unit of height, each side | walls lean inwards; a 0.8 wall is 0.064 narrower per side at the top |
| parapet | 0.1 high, 0.07 thick | low rim around every flat roof |

Rules:

- Chunky first. A detail that is under the minimum feature size is made bigger or left out.
- Corners are crisp. Curves are few and bold: domes, jars, round well heads, column shafts.
- A building fills its footprint as a small scene (floor slab, main mass, one or two props), not
  as one box.

## 4. Silhouette cues

A category must be told apart at the farthest zoom step (16 pixels per unit) by silhouette and one
colour. The contact sheet shows every item at that size.

| Category | Cue | Accent slot |
|---|---|---|
| Houses | courtyard notch (yard wall around an L-shaped plan); tier read from height and roof colour | none |
| Water services | coloured canopy or awning, with open blue water | `accent_turquoise` |
| Food services | coloured awning | `accent_saffron` |
| Health and safety | coloured awning | `accent_madder` |
| Learning and leisure | coloured awning | `accent_indigo` |
| Worship | tall mast with the Keeper's emblem | `accent_white` with `gold_leaf` |
| Trade and administration | coloured awning | `accent_copper_green` |
| Storage | rows of domes or jars | none |
| Workshops and raw materials | a chimney, a timber frame, or the material itself at giant size (stooks, a half-woven basket, a red cut in a green bank) | none |
| Monuments | large, pale, simple masses (`chalkstone_pale`, `granite_pink`) | none |
| Rubble | a low, ragged patch on a dark pad (`rock_umber`): broken wall stubs, loose brick, fallen beams; no roof | none |

Housing tiers built so far, read from roof colour and height alone:

| Tier | Roof | Colour | Top of the mesh |
|---|---|---|---|
| 1 Reed shelter | pitched reed mats in two yellows, behind a reed fence | `reed_dry`, `reed_dark` | 0.57 |
| 2 Mud hut | flat, bare mud | `mud_brick_light` | 0.82 |
| 3 Brick cottage | flat, bare mud inside a white edge, a small upper room, reeds or a reed shade on it | `mud_brick_light` in `lime_wash` | 1.31 |
| 4 Courtyard house | flat, plastered, with an upper room | `lime_wash_shade` | 1.56 |

Tiers 3 and 4 have a second build each (`house_lot_tier3b`, `house_lot_tier4b`) with the same colours and
another massing, so that a street of one tier is no row of copies. The yard wall, the gate, the door
and the clear place of the hearth are the same in every build. Painted bands are kept for tier 5.

A lot of the lowest tier has three looks, and only the last has a jar, a hearth or a roof:

| State of the lot | Model | Cue |
|---|---|---|
| nobody lives there | `house_lot_empty` | bare earth, four pegs and a white cord |
| a family is on the way | `house_lot_awaited` | the pegs and cord, first poles, a bundle of reeds |
| lived in | `house_lot_tier1` | the reed shelter |

**Signs of work.** A service building shows without a click whether it works. Every sign follows
the simulation's report on the building (`game/workSigns.ts`, `buildingStage`):

| Building | At work | Otherwise |
|---|---|---|
| Well | full jars on the rim, a bucket going slowly down and up, while somebody lives in its reach | bare rim |
| Food stall | goods on the counter (`food_stall_stocked`) | bare counter |
| Granary | grain, jars and sacks in the yard in three steps of stock | swept yard (`granary_empty`) |
| Watch post | the warden on the platform, looking around | empty platform |

That a building stands idle, and why, is not told by a thing at the building but by a sign over it (below).

**Signs over buildings.** A message of the game must not look like a thing in the town: the first
signs were small models over the roofs, and were taken for objects that float. So a sign over a
building is flat, faces the player, keeps its size on the screen, casts no shadow and never moves
(`game/buildingSigns.ts`, `game/signPlan.ts`; pictures in `packages/content/data/sign-pictures.json`,
numbers in `packages/content/data/view-signs.json`).

- One plate for all: the interface's dark face with a pale rim, and a pointer whose tip stands on the
  building's own roof. Plates are drawn over the whole scene, so no neighbour hides one.
- One grammar: white is what is there, saffron is what is missing or not there yet. A sign is told by
  its shapes; the colour only helps.
- Every sign has a full picture and a simpler small one, for the many. The interface draws the same
  data (`BuildingSign`), so the sign in a label, on a card and in the Almanac is the sign in the town.

| Sign | Full picture | Small picture | It says |
|---|---|---|---|
| `noHands` | a white bench, behind it the outline of a person who is not there | head and shoulders behind the bench | nobody works here |
| `noRoad` | a white house with a door, a road that breaks off before it, the missing pieces in saffron | the house and the gap | no road leads here |
| `noGoods` | a white bowl, over it the broken outline of a heap in saffron | the bowl and the outline | this stall has nothing to sell |
| `fireRisk` | a flame inside a saffron triangle | the same, the flame larger in it | a fire may break out here; nothing burns yet |
| `worn` | a white wall with a saffron crack through it | the wall and the crack, thicker | the walls are worn; the building still stands |
| `sick` | a white bed, somebody in it under a saffron blanket | the same with fewer parts | people are ill in this house |
| `guests` | somebody on foot, white, with a saffron bundle on a stick over the shoulder | the same without the stick | guests from a far land stand here (D_far_guests). One sign for every people, with nothing of anybody's dress |
| `caravan` | a white donkey with a saffron load, walking to the right | the same, the load without its strap | a caravan stands here and trades. The one sign that stands over people and not over a building: it warns of nothing, stays large, and a press on it opens the shop. The plate at the edge of the view shows the same picture |

The signs of worn walls and of sickness are large on three buildings at most: neither is urgent. A
building that falls in shows only its rubble and settling dust, no smoke and no soot.

The danger sign is a warning before the fire. It is not red, shows no burning house, and a building
that burns has no sign: its fire is drawn on the building itself.

A sign is large on the few buildings that matter first and small on the rest: `fullSigns` and
`fullSignSpacing` say how many and how far apart, so that a street with one trouble is one large sign
with small ones about it. A small sign that is pointed at becomes large.

**Fire.** A burning building is told by its own look and by nothing over it (`game/troubleLayer.ts`,
numbers in `packages/content/data/trouble-look.json`). The course follows the simulation's count of
days, so a pause stops it:

| Moment | What is seen |
|---|---|
| first day | pale smoke, the first soot at the top; no flame |
| second day | flames out of the door, dark smoke, soot in patches |
| third and fourth day | flames over the whole roof, sparks, black walls, firelight on the street and on walls that face it |
| last day | the walls sink, the flames get lower |
| the walls fall | a cloud of dust that runs out along the ground, embers for two days, smoke that thins for eight days, soot that goes with it |
| a fire leaps | burning brands fly in an arc from one roof to the next |
| a fire is put out | the flames are gone, white steam for a day and a half, then the soot clears from the ground up over twelve days |

Smoke, steam and dust are the one thing here without edges. A column is some forty flat patches of
very different sizes that overlap into one body: it leaves the roof narrow and dark, leans with the one
wind of the valley, swells and gets paler as it rises, tears into holes and dissolves. Lumps with facets
were tried first and read as boulders in the air. Its colours stay the flat greys of the palette and its
light is one soft step from the sun's side to the other. Flames run from yellow at the foot to `ember_glow` at the
tip without a border: bands of flat colour looked like sweets. No accent is used but `accent_saffron`
inside the flame. Nothing changes faster than three times a second at the fastest speed (the reader
of the data file refuses it), and nobody is shown burning.

**Signs of want.** What a house has, seen from the street (`game/homeLook.ts`):

| State of the house | Yard and gate | House |
|---|---|---|
| food in the larder | a lit hearth, now and then a thread of pale smoke | clean |
| no food | cold ash, the pot on its side, an empty basket | a film of dust |
| water in reach | a full jar with a turquoise neck at the gate | |
| no water | dry jars, one on its side, nothing turquoise | |
| neither | both of the above | more dust |
| somebody is ill | a low bed under a plain linen cloth on four poles, beside the gate | |
| the walls are worn | | a film of dust that grows with the wear, on every kind of building |
| nobody lives there any more | crossed poles over the gate | dust all over |

The smoke of a hearth is pale, thin, wavering and less than half as tall as that of a fire. Each house
cooks at hours of its own, so that fewer than half the hearths of a street smoke at a time; the
lit hearth is the sign, its smoke only draws the eye to it. An empty stall and an
empty granary show a toppled jar and an empty basket. Fires, smoke and the things of the yard are
drawn larger than life from far away, as people are.

Accents are used sparingly and by meaning only. A house never carries a service accent.

Walker roles of mission 1 as the sheets show them (static stand-in figures, section 11; what
the game draws in the streets is in "People in the game view" there: the same cues in
the same colours). A role must be told apart at the
farthest zoom step by three things at once; `figures_lineup.png` shows the seven side by side at
that size on a dirt path, on floodplain grass and on dry ground.

| Role | Silhouette cue | Carried | Colour |
|---|---|---|---|
| `vendor` | a wide tray held out in front | tray with a jar, a loaf and a basket | `accent_saffron` (food): headcloth, sash, tray cloth |
| `warden` | a pole taller than the head, pennant at its top | fire pole, bucket of water | `accent_madder` (safety): headcloth, sash, pennant |
| `carter` | a long low mass in front of the person | hand-cart with two sacks and a jar | no accent: the pale `linen_undyed` load |
| `buyer` | a wide basket on the head | covered basket, empty basket at the hip | `accent_copper_green` (trade): tunic, headcloth, basket cloth |
| `migrant_family` | three people abreast, the child in front | bundle high on a pole, a jar | `blossom_pink` headcloths and sashes on pale linen |
| `leaving_family` | three people in single file, the child last | bundle on a pole, a sack | `granite_dark` headcloths on grey `chalkstone_shade` |
| `field_hand` | a wide sun hat, a hoe slanting up behind | hoe, sheaf under the arm | `crop_gold` hat and sheaf over a `palm_green` kilt |

Skin is `skin_tan` or `skin_deep` and hair `hair_dark`. These three slots were added on 24 December 2026:
skin used to be the colour of a mud wall, and a person in front of one was lost in it.

`night_teal` and `felt_grey` were added on 26 December 2026 for the coats of the Ilmeshta and the capes of the
Berrolum (D_far_guests_figures). Contrast against `packed_earth`, `dune_ochre` and `lime_wash`: 3.2, 4.3 and 6.6
for the first, 2.2, 2.9 and 4.5 for the second. The nearest slot to either is more than twice as far away as the
closest pairs that were there before. No townsperson, building or good uses them.

## 5. Palette (AST-M4)

One palette of 32 to 48 named slots; it has 45. Recipes name slots, never raw colours; the recipe
schema rejects anything that is not a slot name. The slot order is stable: new slots are appended.
The interface uses the same slots for lens and icon colours.

How the values were chosen: base materials are warm and low in saturation so that the brown town
reads as one mass; nature colours are a step more saturated; the six accents are the most
saturated colours in the set and are spread around the hue circle so that hue alone tells a
service category.

<!-- palette-table:begin (generated: pnpm --filter @rc/asset-build palette-table) -->
| # | Slot | sRGB | Group | Use |
|---|---|---|---|---|
| 0 | `mud_brick_light` | `#DDBB8E` | base | sunlit mud brick, bare mud roofs |
| 1 | `mud_brick_mid` | `#C49A6C` | base | ordinary mud-brick walls |
| 2 | `mud_brick_dark` | `#9C7450` | base | plinths, wall feet, old brick |
| 3 | `lime_wash` | `#F5EEDD` | base | plastered walls of better houses and services |
| 4 | `lime_wash_shade` | `#E0D5BD` | base | plastered roofs, parapets, worn plaster |
| 5 | `chalkstone_pale` | `#E6E3D6` | base | pale chalkstone blocks, monuments |
| 6 | `chalkstone_shade` | `#C4C0B0` | base | chalkstone in shade, quarry faces, rubble |
| 7 | `granite_pink` | `#BBA09C` | base | grey-pink granite |
| 8 | `granite_dark` | `#8F7A78` | base | granite bases and joints |
| 9 | `wood_warm` | `#AD7743` | base | poles, beams, frames, doors |
| 10 | `wood_dark` | `#724C2B` | base | old timber, scaffolds, hulls |
| 11 | `reed_dry` | `#D2BA6E` | base | reed mats, thatch, baskets |
| 12 | `reed_dark` | `#A58F4C` | base | reed bundles in shade, bindings |
| 13 | `linen_undyed` | `#EAE1C8` | base | plain cloth, sacks, sails |
| 14 | `packed_earth` | `#BFA47C` | base | yards, lot floors, dirt paths |
| 15 | `terracotta` | `#B9643E` | base | fired pots, jars, painted house bands |
| 16 | `copper_metal` | `#C37D48` | base | copper rings, tools, fittings |
| 17 | `gold_leaf` | `#E4B63F` | base | worship trim (with accent_white) |
| 18 | `river_clear` | `#55A8C8` | nature | river at low water, wells, pools |
| 19 | `river_mid` | `#6497A0` | nature | river as the flood rises |
| 20 | `river_silt` | `#8D8162` | nature | flood water full of silt |
| 21 | `floodplain_green` | `#82A853` | nature | floodplain grass, young crops |
| 22 | `crop_gold` | `#E2BF52` | nature | ripe grain, stubble, sheaves |
| 23 | `dune_ochre` | `#E0BE7A` | nature | dry upland ground |
| 24 | `rock_umber` | `#8E6E50` | nature | rock outcrops, cliffs |
| 25 | `marsh_olive` | `#7E8549` | nature | marsh, thicket |
| 26 | `palm_green` | `#518C47` | nature | palm fronds, garden plants |
| 27 | `palm_green_dark` | `#3C6E3C` | nature | fronds in shade, dense leaves |
| 28 | `reed_green` | `#9DB25C` | nature | living reeds, flax, lentils |
| 29 | `soil_wet` | `#5D4838` | nature | soil just left by the flood |
| 30 | `soil_dry` | `#AB8E68` | nature | dried field soil, road dust |
| 31 | `blossom_pink` | `#D98A8A` | nature | garden flowers |
| 32 | `accent_turquoise` | `#30B7AA` | accent | water services |
| 33 | `accent_saffron` | `#F2A530` | accent | food |
| 34 | `accent_madder` | `#C4483E` | accent | health and safety |
| 35 | `accent_indigo` | `#414F9E` | accent | learning and leisure |
| 36 | `accent_white` | `#FCF9F1` | accent | worship (with gold_leaf) |
| 37 | `accent_copper_green` | `#509D84` | accent | trade and administration |
| 38 | `opening_dark` | `#40342C` | utility | door and window recesses, chimney mouths, jar mouths |
| 39 | `ember_glow` | `#F27C2C` | utility | kiln and hearth fire |
| 40 | `skin_tan` | `#B56C41` | people | skin, the lighter of two tones |
| 41 | `skin_deep` | `#8C4C2E` | people | skin, the deeper of two tones |
| 42 | `hair_dark` | `#2A1F1C` | people | hair and eyes |
| 43 | `night_teal` | `#2A5A66` | people | quilted coats of the Ilmeshta, the cloth on their animal |
| 44 | `felt_grey` | `#666E73` | people | felt capes of the Berrolum |
<!-- palette-table:end -->

The build also writes `assets/built/palette.png`: 32x32 pixels, one 4x4 block per slot, 8 blocks
per row, in slot order from the top-left.

## 6. Colour on meshes and texel density (AST-M6)

- A mesh carries one palette slot per vertex. For now the build writes it twice: `COLOR_0`
  (linear light, 32-bit floats; **the colour source in v0**) and `TEXCOORD_0` (the centre of the
  slot's block in the palette texture). The S2 verdict keeps one of them (open choice 14.1).
- Optional surface detail (brick courses, painted bands, wear) will come from one shared detail
  atlas through a second UV set, `TEXCOORD_1`. Its density is **64 texels per world unit**, plus or
  minus 25% (48 to 80), on a 1024 atlas. Palette-only surfaces are exempt. v0 has no detail atlas:
  every surface is palette-only, and the lint rule is tested on synthetic data only.

## 7. Shading and light (AST-M7)

- One sun and one hemispheric ambient, the same in the game and on the contact sheet. No baked
  lighting and no ambient occlusion in vertex colours or textures.

| Light | Value (linear) |
|---|---|
| Direction to the sun (x, y, z), fixed in the world | (0.25, 0.8, 0.55), normalised |
| Sun colour and strength | (1.0, 0.95, 0.86) x 0.8: warm |
| Ambient from above | (0.4, 0.44, 0.52): cool |
| Ambient from below | (0.3, 0.26, 0.22): warm bounce |

  Lit colour = slot colour x (ambient mixed by the normal's height + sun x max(0, normal . sun)).
  At the default heading a roof is brightest, the front (+Z) face is mid and the right (+X) face is
  darker, so the three visible faces of a block always separate.
- Flat faces with hard edges. Smooth normals only inside a part's curved surface (dome, jar,
  shaft, ring wall). The kit computes normals; recipes cannot set them.
- No shadows in v0. Whether the game uses none, blob decals or one static shadow map is decided
  by the S1 numbers.

## 8. Camera

- Orthographic. The view direction is **55 degrees from the vertical** (architecture: 55 to 60).
- Four headings: 45 degrees + k x 90 degrees. At the default heading the eye stands at +X +Z, so
  a building's front and right side show.
- Zoom steps, in logical pixels per world unit: **16, 24, 36, 54, 81, 120**. The default is 36. The two closest steps were added at the owner's request (D_zoom_closer): figures were too small at 54.

### The title's picture

The title shows the same models in another light and from another place (D_title_living_valley).

- **Hour.** The first of the day. The seen sun is low over the river's far bend; the light on the
  things comes from further left and higher, so that walls and fronds that face the river catch it.
  Shade is indigo and granite, light is saffron and lime wash; both are mixed from palette slots.
- **Order of the eye.** Sun, river, boat, town. The sun and its path on the water are the only
  white; lit doorways are the only saffron in the town; nothing else competes with them.
- **Where the words lie.** On the bank the sun has not reached: a shade multiplied over the
  picture, never a grey layer. Words and menu keep out of the part that sun, river, boat and town
  share: the right 54 % of a wide window, the band from 34 % to 64 % of the height of a tall one.
- **Distance.** Haze takes the colour of the sky behind it and is warm towards the sun. It
  separates the near reeds, the town, the palms and the table lands from each other.
- **Movement.** Slow and small, and none of it needed to read the picture: any frame must stand
  as a still.
- **Models.** By their names in the kit, with no copy and no recolouring.

## 9. Geometry budgets

Triangle budget of one mesh. Section 13 shows what the first buildings actually use.

| Footprint (tiles) | Triangles | Height limit | File size limit (bytes) |
|---|---|---|---|
| 1x1 | 300 | 1.8 | 40,096 |
| 1x2 | 450 | 2.4 | 58,096 |
| 2x2 | 700 | 2.4 | 88,096 |
| 2x3 | 900 | 3.0 | 112,096 |
| 3x3 | 1200 | 3.0 | 148,096 |
| larger (up to 4x4) | 1500 | 1.2 + 0.6 x longer side | 184,096 |
| prop | 200 | 2.5 | 28,096 |
| ground tile (1x1) | 160 | 0.5 | 23,296 |
| figure (static, 1x1, a family counts as one) | 500 | 0.9 | 64,096 |
| goods model (1x1) | 120 | 0.6 | 18,496 |
| monument (any stage) | 8000 | 12 | 964,096 |
| walker | 500, one material | 0.45 tall | set in M0-16 |

- Height limit of a building: 1.2 + 0.6 x the longer side of its footprint.
- File size limit: 4,096 + 120 bytes per triangle of the budget.
- Curved parts use 6 to 10 sides. More is waste at these sizes.
- A ground tile is repeated on every tile of a road or a field, so its budget is about half of a
  1x1 building's.
- A static figure has the walker's 500 triangles. Its body is the walker height; the height limit
  is twice that, for a carried pole or a load on the head.

## 10. Shared materials (REN-M11, AST-X5)

The baseline has these materials and no others. A new one needs a written reason in this section.

| Material | Used by | Inputs |
|---|---|---|
| `palette-lit` | buildings, props, monuments | palette colour per vertex; sun and ambient; later the detail atlas and a per-instance tint |
| `terrain` | terrain chunks | palette colours by terrain kind, blended between tiles; map data textures (wetness, fertility, lens, grid); a small noise sheet made at the start |
| `water` | river and flood sheet | the three river slots by flood state; the edge from the height texture, the colour by depth from a smoothed copy of it |
| `walker` | people and what they carry (the architecture's "walker-VAT") | palette colour per vertex; poses baked in a texture and blended; cloth, accent and skin take a colour per instance; a fade by dots |
| `contact` | the soft shadow under every person | one dark tone of `soil_wet`, alpha per vertex; not lit |
| `ghost` | placement ghost | translucent tint, green or red by validity |
| `demolish` (tint, outline, light line) | what a clearing would remove | `accent_madder` tint over the model, `accent_madder` outline of the footprint with an `accent_white` line inside |
| `flame` | flames, sparks, embers | colour per vertex and per instance, not lit |
| `smoke` | smoke, steam, dust in the air | no texture: patches that face the camera, their edge from a pattern in the shader; colour, thickness and tear per instance; translucent, not lit, drawn last |
| `stain` | soot, dust and firelight on buildings and ground | no texture: patches from the place in the world; amounts and the fire's place per instance; translucent, over the model itself |
| `mark` | the ring around the place a message points at | `accent_white` band between two `opening_dark` edges, not lit, drawn over the models for some seconds |

Why `demolish` is not `ghost`: the ghost has one tint at a time and hides behind models. The
outline has to show through the model that covers the ground, and the tint has to lie on
models that are already drawn. A refusal is the same red with a hatch and without an outline.

Why `mark` is a material of its own: the building it points at would hide the far half of a ring
painted by `terrain`, and the ring has to be told from the red of `demolish`. It exists only while shown.

Why `flame` is a material of its own: a fire gives light and takes none. On `palette-lit` the side
of a flame that faces away from the sun is brown. It is one draw call for all fires.

Why `smoke` is a material of its own: its edge has to dissolve, which no lit, opaque shape can do, and a
patch that turns to the camera needs two triangles where a lump needs twenty. It is one draw call for
all smoke of the town. It writes no depth, so puffs are handed over from the back to the front.

Why `stain` is a material of its own: soot has to grow over any model, firelight has to fall off with
the distance from a fire, and both have to go again. In the models that would be a second set of
every building; in `palette-lit` it would cost every building a few more numbers and a longer
shader for something that is rarely there. `stain` draws a stained building once more, a hair in front, and
costs one draw call per model that is stained at the moment, and one for the ground.

**Edges of the ground.** Terraces, banks and kinds of ground end in curves, not in stairs of right
angles: the corners of the tile grid are moved by at most 0.4 of a tile. Under roads and buildings the
grid stays square, and pieces keep their one-tile frame (`D_ground_without_stairs`).

**Level ground.** While a tool that needs level ground is in hand, `terrain` draws the edge of every
terrace as a pale line over a dark foot (`levelLines`). A footprint refused for its levels is
tinted evenly on its main level and cross-hatched on the tiles that lie off it.

Why `contact` is a material of its own: there are no cast shadows, and a figure of 12 to 25 pixels
without a dark spot at its feet floats over the ground or is lost in it. The spot is translucent,
so it cannot be `palette-lit`, and it lies on roads, floors and open ground alike, so it cannot be
painted by `terrain`. It is one draw call for everybody.

In a `.glb`, the only material is `palette-lit`: white base colour, metallic 0, roughness 1, opaque,
single-sided, no textures. No per-asset materials or textures.

## 11. Kit of parts and recipes (AST-M2, AST-M3, AST-M9)

Parts are pure functions in `packages/asset-kit/src/parts/`. A part takes dimensions in world
units, colour roles (each with a default slot) and a seed. It checks its params and refuses a
shape under the minimum feature size.

| Part | Use |
|---|---|
| `block` | low walls, slabs, posts, plinths |
| `battered_wall` | the main mass of every mud-brick building; optional painted band and top face |
| `flat_roof` | roof slab with a parapet |
| `doorway` | deep-set door: a frame around a dark recess, leaning with the wall |
| `awning` | cloth or mat on 0, 2 or 4 poles; optional stripes |
| `stair` | solid outside stair |
| `storage_jar` | jar with a dark mouth |
| `toppled_jar` | an empty jar on its side, its dark mouth to the front |
| `dome` | kilns, granaries, heaps |
| `column` | tapered shaft, plinth, capital |
| `palm` | seeded trunk and fronds |
| `reed_clump` | seeded blades; optional thicker blades and a low tuft at the foot, the mass that reads from far away |
| `stepped_block` | quarry faces, platforms, monument bases |
| `ramp` | quarry and building ramps |
| `block_stack` | cut blocks, seeded gaps |
| `ring_wall` | well heads, basins |
| `frame` | hoists, racks, gates |
| `path_tile` | one tile of a trodden path with an arm to each chosen tile edge |
| `path_ramp` | sloped piece of path that climbs one terrain level: packed earth between two timber kerbs, with treads across |
| `ridge_rows` | parallel raised rows that join across tiles: furrows, crop rows |
| `rock` | seeded faceted boulder |
| `rubble` | seeded broken chunks with tilted tops |
| `silo` | round grain bin: tapered drum, dome, lid |
| `ridge_roof` | pitched reed roof or A-frame shelter with a dark opening and a ridge pole |
| `figure` | a standing person in blocks: kilt, tunic or robe; arms down, forward or raised; bare head, headcloth or sun hat |
| `rod` | staffs, poles, tool handles: upright or leaning |
| `basket` | baskets and buckets, full to the rim (a dark load slot for an empty one) |
| `sack` | cloth sack, tied or open with its load heaped |
| `sheaf` | standing sheaf of cut grain |
| `hand_cart` | two-wheeled cart with a bed, low boards and handles |
| `trough` | rectangular basin with a filled inside: cisterns, soaking troughs |
| `sweep` | water sweep: a post, a long balanced beam, a weight, a line and a bucket |
| `yoke` | carrying pole with a jar hung from each end, on a stand or carried |
| `reed_stook` | tall pleated cone of reed bundles tied under flaring plumes |
| `reed_stack` | tied bundles lying along X, piled like logs |
| `woven_basket` | big-bellied basket in two-colour bands: lidded, open, or unfinished with bare stakes |
| `cut_bank` | seeded horseshoe of raised ground: turf, cut face, ledge, clay; open towards +Z |
| `ladder` | a ladder that leans back against a wall or a roof's edge |
| `hull` | an open river boat, pointed and raised at both ends |
| `cord_rack` | a timber rack hung with counting cords, rings tied into them; lengths and places are seeded |
| `balance` | a pair of scales taller than a person |
| `pennant` | a pole with a long hanging cloth in a shallow fold, or bare |
| `paved_tile` | flat piece of paved road with the outline of `path_tile`: slabs of two tones with open joints between kerbs |

A recipe is a JSON file in `assets/recipes/<category>/<id>.json`, checked against the schema in
`packages/asset-kit/src/recipe.ts`:

- `id` (the catalogue id, equal to the file name), `category`, `footprint`, `parts`, optional
  `attach` points (`door`, `smoke`, `flag`).
- Optional `icon`: what stands for the whole recipe in the interface. `{ "variant": id }` names
  one variant (default: the first; of a recipe with slices, the finished one). `{ "path": rows }`
  is for a path kind: a small map of `#` and `.` laid from the recipe's six pieces.
- A placement: `part`, `at`, `rotY` (degrees), `params`, `slots` (role to slot name), `seed`.
- **Variants** (housing tiers, emblem variants): `variants: [{ id, swap }]`. A placement with
  `only: [ids]` exists in those variants only. `swap` replaces one slot by another everywhere in
  that variant (for example bare mud brick by lime wash).
- **Progress slices** (monument stages): `progress: { slices: N }`. A placement with
  `progress: { from, until }` exists in slices `from` up to but not including `until`, so
  scaffolds can appear and go.

### Ground pieces and how they join

A ground piece is a 1x1 mesh that reaches its tile edges exactly and has no face standing on an
edge where a neighbour continues, so that pieces join with no seam.

- **Paths.** A path kind is one recipe with six flat variants and two ramps (below). Arms in the recipe frame: `single` none,
  `end` +Z, `straight` +Z and -Z, `corner` +Z and +X, `tee` +Z, +X and -X, `cross` all four.
  `pathPlacement(pz, px, nz, nx)` in `@rc/asset-kit` gives the variant and the rotation (positive
  turns +Z towards +X) for a tile's four neighbours; the tiling preview uses the same function.
  The dirt path is 0.68 wide: a `packed_earth` track inside a 0.09 `soil_dry` verge, 0.04 high.
  The paved road (`road_paved`) has the same pieces with the same outline and edge height, so the two
  kinds join and one takes the place of the other: slabs of `chalkstone_shade` and `lime_wash_shade`,
  `mud_brick_dark` joints, `granite_pink` kerbs. The slabs stand 0.012 out of the bed, so no two faces
  share a plane. Whiter slabs were tried first and shone louder than the white houses beside them.
- **Ramps.** Where a path climbs to a higher terrace, a ramp stands on the lower tile and covers the
  step: a slope of packed earth, retained by `mud_brick_dark` faces, between two `wood_dark` kerbs
  0.07 high, with `wood_warm` treads across. The dark pair of kerbs is what reads at the farthest
  zoom step; the whole looks like a small footbridge. Two more variants of the path recipe, both
  climbing one level (0.25) to +Z: `ramp`, a whole tile long, in place of a straight piece, and
  `ramp_short`, half a tile long, laid on the climbing arm of any other piece, so that a corner, a T
  or a crossing at the foot of a step stays level. Both ends have the flat piece's cross-section and
  no end face. For a step of several levels the renderer draws the same ramp steeper.
- **Fields.** `flood_plot` is one tile in seven variants. Five furrows to a tile run along X from
  edge to edge; crop rows stand on the ridges. The growth step is read from colour alone. In the month
  before the harvest every tile has its own look: the field is cut from the side with the road, and
  after the cut sheaves stand on it until the carts have taken them:

| Variant | Soil | Crop | Reads as |
|---|---|---|---|
| `bare` | `soil_dry`, `packed_earth` ridges | none | dry tan stripes |
| `sown` | `soil_wet` | small `floodplain_green` shoots | dark soil with green dots |
| `growing` | `soil_wet` | `palm_green` rows with `floodplain_green` tops | green rows |
| `ripe` | `soil_dry` | `reed_dry` rows with `crop_gold` tops, cut in two | gold blocks |
| `cut` | `soil_dry` | low `crop_gold` stubble, two sheaves in the middle | thin gold stripes with sheaves |
| `half_along`, `half_across` | `soil_dry` | the front half cut to stubble, the other half ripe; for a front along the rows and across them | the edge of the grain |

- **Rubble** is a building-category mesh per footprint (`rubble_1x1`, `rubble_2x2`, `rubble_2x3`,
  `rubble_3x3`, `rubble_4x3`, `rubble_4x4`), not a ground piece: it replaces a building and keeps its footprint.
- **Decor props** (`palm`, `reed_clump`, `rock`) have variants `a` and `b` so that a group does
  not repeat. They stand on the terrain with no slab.

### Walker figures (stand-in for M1-43)

`assets/recipes/figures/<role>.json` builds `assets/built/figures/<role>.glb`, one static mesh per
walker role with the same file conventions as a building: the person or group faces +Z, stands on
y = 0 with the origin between the feet (of a family: in the middle of the group), carried things
are part of the mesh, and the only material is `palette-lit`. The renderer moves and turns the
mesh; it has no bones and no clips. This is a stand-in: the final restyled figure with baked
animation (the `walker` material of section 10) is a separate, later task, and REN-X7's
"instanced props" is not met by a mesh with its props built in. These meshes serve the sheets
alone; the game, the title and the Almanac show people as described next.

### People in the game view

People are the project's own code (`packages/render-babylon/src/game/figure/`), and everything about
how they are built, dressed and moved is one table: `packages/content/data/figures.json`. The guide
is the project's own design sheets in `docs/planning/art/figure-sheets/`, in the mix the owner
chose: the man of `01-turnaround-a.jpg`, the woman of `01-turnaround-b.jpg`, the trades of
`02-market-*.jpg` and `03-trades-family-*.jpg`; `04-street-*.jpg` is the test of reading from above.
A sheet guides the eye. Nothing is traced, measured or converted from one, and none is shipped.

- **Body.** A carved toy a little over three heads tall: large head, hair as one cap (a woman's
  gathered in a knot), brow and small dark eyes, short thick limbs with elbows and knees, a
  knee-long sleeveless tunic with a cord whose ends hang, sandals. Two adult outlines share one skeleton;
  a child has a skeleton of its own, with a larger head and shorter legs, not a scaled-down adult's.
- **Told apart at the default zoom** by three things at once: outline, one accent colour, and what is
  carried. This matters more than any detail; the test is `figures-24px.png`.

| Who | Headwear | Carried | Clothes | Standing clip |
|---|---|---|---|---|
| `warden` | `accent_madder` headcloth | pole with a madder pennant, bucket of water | `lime_wash`, madder sash | watch: hand over the eyes |
| `vendor` | `accent_saffron` headcloth | wide tray held out in front | linen, saffron apron | serving from the tray |
| `carter` | white headband on bare hair | low hand-cart pushed ahead: empty, with sacks (barley) or jars | linen | sets the handles down |
| `buyer` | `accent_copper_green` veil | basket on the head: empty going out, covered coming home | linen, copper-green shawl | stands |
| `migrant_family` | `blossom_pink` headcloth and veil | bundle on a pole | man, woman in a shawl, child in pink | stand |
| `leaving_family` | the same in `granite_dark` | bundle on a pole | `chalkstone_shade` | stand |
| `field_hand` | wide reed hat | hoe over the shoulder | `palm_green` kilt, `crop_gold` sash | hoeing |
| `water_carrier` | `accent_turquoise` headcloth | a long pole with two great whitewashed jars, a turquoise band round each | `accent_turquoise` kilt and sash, linen chest | sets the jars down |
| `healer` | `lime_wash` veil | a basket of herbs in flower on the back, both hands free | a woman: `accent_madder` dress, `lime_wash` apron | holds out a bowl |
| `mender` | `accent_madder` band on bare hair | a ladder longer than he is tall over the shoulder, a pail of clay | grey `granite_dark` kilt, linen chest, madder sash | stands |
| `reckoner` | grey hair, no cloth | the rack of counting cords on the back, higher than the head, copper rings in the cords | an old man in a long `accent_copper_green` robe with a `lime_wash` hem and belt | stands |
| `drover` | round cap with a rolled pale brim | staff with a ring at its top and a gourd | `dune_ochre` tunic under a two-tiered `soil_wet` cape; no accent: he is no service of the town | stands, the staff upright |
| `naveth_carter` | the field hands' wide reed hat | nothing: a hand holds the lead | plain linen tunic; no accent, no cape, no staff | stands |
| `soku_carter` | a cloth wound round the head, `reed_green` | nothing: a hand holds the lead | grey `granite_dark` kilt under a linen chest, `reed_green` sash: clay and reeds, the two things of their town; no hat, no staff | stands |
| `ilmeshta` | bare hair above a collar up to the ears | a lit lamp of horn on a cord, one each | a coat quilted in cross bands, straight down to the ankles, `night_teal`; two people | the first lifts the lamp to the face once and lowers it, the second holds it before the chest |
| `dorruvan` | a flat hat of woven bark, wider than the shoulders, `wood_warm` and `wood_dark` | the bar of a two-wheeled cart; a sprout in the opened hand | a coat to the knee with rows of pockets, `marsh_olive` with flaps in `palm_green_dark`; two people, one before the cart and one behind it | the first holds out a closed hand and opens it, the second bends over the seedlings |
| `berrolum` | a band round the hair, `felt_grey` | a cup of bark, at the belt while they walk | a stiff cape down to the elbows that stands off the body, `felt_grey` with a pale cut edge, over `lime_wash_shade`; white boots of birch bark with dark strokes; two people | the first holds out the cup, the second squats and drinks |
| townspeople | cloth (a woman's falls as a veil) by house tier, or bare hair; reed hat on the way to a plot, but the pale headcloth for the ripe month, because a straw hat is lost against ripe grain | jar, basket, basket of food, hoe, sickle, sheaf | by house tier | stand, hoe, reap, take up sheaves, dip a jar at the river |
| townspeople with a shoulder pole | turquoise headcloth | two hung jars | by house tier | set the jars down |

- **Standing by clothes.** The tunics of townspeople follow the tier of their house. They wear no
  accent colour, because an accent on a person means a service as it does on a building; the one
  exception is the turquoise cloth of those who carry two jars (turquoise is water). The water carrier of the
  station differs from them by jars half as large again, white where theirs are clay, and by turquoise clothes.
- **No cloth near the colour of skin** (terracotta, `mud_brick_mid`): at 30 pixels it reads as bare.
- **Size by zoom** (`figureHeights` in `packages/content/data/street-life.json`): 0.95 of a tile at 16
  pixels per tile, 0.80 at the default 36, and 0.77, 0.75, 0.73 at the three closest steps, so that
  a free person walks there instead of trotting. Props and shadow grow with their bearer.
- **Step rate** follows the ground covered divided by the stride and the drawn height, at every step.
- **Props** (`assets/recipes/props/wear_*`, `carry_*`, `push_cart`) are instanced beside the bodies and
  sit on their bones (REN-X7); where each is held is in `figure/carry.ts`.
- **Far view.** Under `farBelow` pixels per tile a simpler body is drawn, with the same outline.
- Pictures of every kind: `pnpm shot --figures`.

### The pack donkey

The animal behind the drover is of the same kit (`figure/donkeyBody.ts`, `donkeyGait.ts`): thirteen
bones, one mesh, the people's material and pose texture. Its numbers are in
`packages/content/data/pack-animals.json`.

- **A donkey and nothing else at 30 pixels**: ears a third as long as the body, tipped dark and set
  wide; a pale muzzle; a head as large for the animal as the people's is for them; a dark stiff
  mane, a tuft at the end of the tail; a back no higher than its drover's waist. The baskets hang
  low, so that the legs and the line of the neck stay clear.
- **Coats** `granite_dark` and `rock_umber`, blankets `terracotta`, baskets `reed_dry` with jars. No accent.
- **Three loads** (`loads`, by who leads them): baskets with jars behind the drover, and behind the carter from
  Naveth three tied sacks of grain, `linen_undyed`, one on each flank and one along the back; and behind the
  carter from Soku Bend `terracotta` pots in slings, over a blanket of `linen_undyed`, so that clay lies on cloth and not on clay.
- **Walk** in four beats (left hind, left fore, right hind, right fore), a hoof on the ground for
  0.64 of the loop; it does not slide. **Standing**: weight on all four, now and then an ear, the
  tail, the head going down.
- **Budget**: under 620 triangles loaded, about six tenths of that from afar, one draw call for all of a kind.

### The guests from far lands

Three peoples (D_far_guests, D_far_guests_figures; the sheet is `docs/design/far-guests.md`), told apart by one large shape
each before any colour: a long straight coat, a hat wider than its bearer beside a cart, a short wide cape over long white
legs with goats. Code: `figure/guestGarments.ts`, `guestThings.ts`, `guestBeasts.ts`, `giftTree.ts`.

- **In a crowd** they are found by three things, none of them an outline: they are 4 to 8% taller than the town (`tall`); a cloth
  of their colour lies under them while they stand; and townspeople who pass are drawn round them (`roomTiles`).
- **The woolly animal**: a barrel twice as wide as a donkey on short legs, wool to the knees, a low heavy head, small ears, no horns;
  `wood_dark` under a cloth in `night_teal` with a lamp on each side. It lies down while its people stand. It is invented.
- **The goats**: about two thirds of a donkey's height, long legs, a narrow body, short straight horns pointing back, no long beard. Two carry a skin of
  water on each flank, the third is a kid and carries nothing. They stray a hand's breadth out of the file as they walk.
- **The cart**: two large plain wheels that turn by the way it goes, a flat bed with trays of seedlings, tied bags and two young trees.
- **The sapling**: as tall as an adult, a slim trunk, five loose rounds of leaves in two greens. What tells that it was given: it is tied with a pale
  ribbon to a stick on which a small disc of woven bark hangs, the givers' hat in small, and white stones lie round its foot. It stands on the corner at the
  front left of its building, on the ground that the model has there.
- **Budget**: every body, animal and cart under 620 triangles, about half to two thirds of that from afar. Animals count as drawn figures, the cart does not.
- **One sign** serves all three (section on signs): it stands above people who are told apart by themselves, and three signs for guests who come once in years would be three more to learn.

### Portraits of people

`pnpm assets` draws the people of the Almanac from the people of the map: `figureStill` of the renderer
(through `@rc/render-babylon/people`, which holds no engine) gives the body, clothes and load, and
`packages/content/data/portraits.json` says who is in a picture, in what pose, and from where they are
seen. The drawing is `tools/portraits`, a tool
of its own: the asset build may not depend on a package with an engine (AST-X4).

| Rule | Value |
|---|---|
| What gets one | every walker kind of the content, townspeople, the warden at the watch, and the pack donkey |
| Faces | `drover_face`, `naveth_carter_face`, `soku_carter_face` and those of the three guests: framed from the chest up (`bust`), for a place of some 60 pixels; its lower edge cuts the body |
| View | a low eye, 8 to 18 degrees above the ground (1 to 4 under the wide hat of the Dorruvan, which would hide the face), turned so that no pole, arm or load hides the face; not the game's camera, which shows the top of a hat |
| Whole | everybody and everything they carry, fitted into the square with 5% clear on every side; a family is all its people, the Ilmeshta are both |
| Size | 192 pixels square, shown at 96 CSS pixels (80 in a low window, 88 in a tall one) |
| Light | the style guide's sun, sky and ground colours, the sun from the left as on the icons; smooth, with cast shadow and darker hollows. Three flat tones, as on the icons, turn a round face into patches |
| Ground | clear, but for the people's own shadow, which ends before the edge |
| Never | text, outline, backdrop, a colour that is not on the person of the map |

Files: `assets/built/portraits/<name>.png` and `index.json` (`side`, `file`, `names`, and `busts`: those that show a face, whose edges cut the body). The lint checks size,
clear edges and that the index and the folder agree. Look at them in place: `pnpm shot --book-pictures`.

### People of the title

The people on the bank of the title's valley are the people of the map, written by `pnpm assets` into one
file, `assets/built/title/people.bin` (`tools/portraits/src/titlePeople.ts` tells its layout and who is in it).
It holds each person's mesh once and what their bones do in 16 steps of one loop; the title bends the
mesh itself (`packages/ui/src/components/title/titlePeople.ts`).

| Rule | Value |
|---|---|
| Who | a vendor, a carter with grain, an arriving family of three, a buyer and a field hand; the first three where the light load is drawn |
| Size | an adult is 0.52 of a tile tall |
| Walk | 0.3 of a tile a second for everybody, one loop to each stride of the figure, so that no foot slides |
| Way | a round on the level quay, away along the water and back along the houses, clear of palms and rocks |
| Weight | the file stays under 99 kB, what the title loaded for its people before; the lint checks it |

### Icons (M1-44)

`pnpm assets` also draws the icons, with the pipeline's own rasteriser and from the same recipes
as the models, so that an icon cannot drift from its model.

| Rule | Value |
|---|---|
| What gets one | every output of every `buildings`, `monuments`, `ground` and `goods` recipe; decor props do not, people have portraits |
| View | the game camera's direction (section 8); only the scale changes, so that the item fills the square |
| Sizes | 64 and 128 pixels square |
| Margin | 6% of the side stays clear on every side |
| Colours | flat paper in three tones of each palette slot: lit (the slot colour itself), half-lit, shaded; linear multipliers 1, 0.74, 0.52 |
| Edges | smooth against the clear background (alpha); crisp inside the drawing, where a pixel takes the colour most of it shows |
| Never | text, outline, background, shadow, gradient |

Files: `assets/built/icons/<category>/<size>/<name>.png` and `assets/built/icons/index.json`:

```json
{ "schema": 1, "sizes": [64, 128], "file": "{category}/{size}/{name}.png",
  "categories": { "buildings": { "house_lot": { "icon": "house_lot_tier2",
                                                "all": ["house_lot_empty", "house_lot_awaited", "house_lot_tier1", "house_lot_tier2", "house_lot_tier3", "house_lot_tier3b", "house_lot_tier4", "house_lot_tier4b"] } } } }
```

`categories[category][recipe id].icon` is the picture of the kind (for trays and lists); `all`
lists every icon of the recipe. The dirt path's kind icon, `road_dirt`, is a short winding path
laid from its pieces, because one flat piece does not read as a path.

### Glyph sheet v1 (M1-44)

Glyphs are drawn by code in `tools/asset-build/src/glyphs.ts`: shapes on a grid of 24 units, every
line 2 units wide with round caps and joins, nothing closer than 2 units to the edge, colours
from the palette (the ink is `opening_dark`). No letters and no digits: `info` shows two lines of
a note; the mark in `notice` and `warning` is a bar over a dot.

| Group | Glyphs |
|---|---|
| control | `pause`, `speed_1`, `speed_2`, `speed_3`, `undo`, `arrow` (pointing right; turn it for other directions) |
| severity (PRD 9.4) | `info` (round, `river_clear`), `notice` (diamond, `accent_saffron`), `warning` (triangle, `accent_madder`) |
| status | `check`, `cross`, `coin` (a ring: money is counted in rings), `people`, `mood`, `water_drop`, `flame`, `hammer` |

Files: `assets/built/icons/glyphs/glyphs_24.png` and `glyphs_48.png` (atlases of 6 columns, cells
of 24 and 48 pixels, clear background) and `glyphs.json`: `grid`, `stroke`, `columns`, `rows`,
`atlases` (`file`, `cell`, `width`, `height`) and `glyphs` (`name`, `group`, `col`, `row`). A
glyph's top-left pixel in an atlas is (`col` x `cell`, `row` x `cell`). New glyphs are appended,
so a cell never moves. The ink glyphs are dark and made for light panels; on a dark panel use an
atlas as a mask and paint it in a light colour.

## 12. Routine for a new building

1. Take the id, footprint and words from the PRD catalogue. Pick the silhouette cue (section 4).
2. Write `assets/recipes/buildings/<id>.json`: floor slab, main mass, roof, door on the +Z side,
   one or two props, attach points.
3. `pnpm assets` (build), `pnpm assets:lint` (must report 0 errors), `pnpm assets:sheet`.
4. Look at `assets/built/sheets/buildings.png`: does the cue read in the smallest picture? Does
   the item look like its neighbours? Adjust and repeat step 3.
5. Add one record to `assets/origin-log/meshes.jsonl`; `pnpm origin-check` must pass.
6. Apply `docs/originality-checklist.md`.

Asset lint rules (`tools/asset-build/src/lint.ts`); every finding is an error:

| Rule | Checks |
|---|---|
| `structure` | one scene, node, mesh and triangle primitive; POSITION, NORMAL, COLOR_0, TEXCOORD_0 and indices present; unit normals; no extensions, skins, animations or cameras; `rc` extras present |
| `triangle-budget` | triangles within the budget of section 9 |
| `bounds` | inside the footprint; under the height limit |
| `origin-axes` | node without transform; lowest point at y = 0; no face on the ground plane |
| `material` | exactly `palette-lit` as described in section 10; no textures |
| `palette` | every vertex colour is a palette slot, and its palette coordinate is that slot's |
| `texel-density` | detail UVs (if any) within 48 to 80 texels per unit |
| `size` | file size within the limit of section 9 |

Icon lint rules (`tools/asset-build/src/icon-lint.ts`), run by the same command; every finding is
an error:

| Rule | Checks |
|---|---|
| `icon-size` | a readable PNG of exactly the size its place in the index gives |
| `icon-transparency` | clear background: the edge pixels of every icon and atlas cell are fully transparent, something is drawn, and a fully transparent pixel carries no colour |
| `icon-palette` | every visible pixel is a palette slot colour: in one of the three icon tones for rendered icons, the slot colour itself for glyphs. Text, smoothed inner edges and foreign images cannot pass |
| `icon-index` | both index files are readable, every file they name exists, and the icons folder holds no other file |

Contact sheets (`assets/built/sheets/<category>.png` and `kit.png`) draw each item with a small
software rasteriser from the camera of section 8 under the light of section 7, at 72, 36 and 16
pixels per unit, on its footprint tiles; buildings also get the road row and a walker-height peg
in front. Two more sheets put built meshes together: `tiling.png` lays the path pieces out as a
network by `pathPlacement` and each field variant as a 3x2 field, and `set_m1.png` shows the
mission 1 set as one small hamlet, to judge the family look and the tier and service cues side by
side. `set_trades.png` shows the mission 2 river trades on two streets among buildings they
must not be mistaken for. `figures.png` adds a close-up before the three sizes, `figures_lineup.png` puts the walker
roles side by side on three grounds, and `icons.png` and `glyphs.png` show the built icon files
at both sizes on a light and on a dark backing.

## 13. Record of the first buildings (M0-15, untimed part)

Built on 2026-12-23 by the coding agent; lint 0 errors on all.

| Recipe | PRD id, mission | Footprint | Mesh | Triangles (budget) | Bytes |
|---|---|---|---|---|---|
| `well` | Well, M1 | 1x1 | `well.glb` | 160 (300) | 12,100 |
| `house_lot` | House lot, M1; tier 2 "Mud hut" | 2x2 | `house_lot_tier2.glb` | 184 (700) | 16,008 |
| `house_lot` | tier 4 "Courtyard house" | 2x2 | `house_lot_tier4.glb` | 318 (700) | 25,880 |
| `kiln` | Potter's kiln, M2 | 2x2 | `kiln.glb` (since 25 December 2026 `kiln_working.glb`) | 422 (700) | 23,380 |
| `chalk_quarry` | Chalkstone quarry, M3 | 3x3 | `chalk_quarry.glb` | 316 (1200) | 28,480 |

Deviations from the S2 definition, stated plainly:

- The PRD catalogue has **no 3x3 building in missions 1 and 2** (its 3x3 kinds first appear in
  missions 3 to 6). The 3x3 sample is the chalk quarry of mission 3, the earliest one.
- Tiers exist only for the house lot, which is 2x2. The two tier variants were therefore built on
  the 2x2 house lot, not on the 3x3 building. A fourth recipe (the kiln) was added so that the
  sheet also shows a dome and a chimney.
- The 60-minute stopwatch measures a person's attention and was not run. What was recorded
  instead, for the third building (the quarry): **2 agent iterations** (build, lint, look at the
  sheet). Iteration 1 passed lint and already read as a quarry; iteration 2 moved the ramp and the
  block stacks so that the tool hut did not hide the ramp. The kiln took 1 iteration. What made
  this fast is also a caveat: four parts (`stepped_block`, `ramp`, `block_stack`, `frame`) were
  added to the kit beforehand with the quarry in mind, and that work is not inside the count. A
  building that needs a new part costs a kit change, a test and a rebuild on top.
- "Visible in the running scene" is not covered here: loading the files in the S1 scene belongs
  to the render track. The origin records name the project owner as author
  (decision D_origin_log_author) and state that the files were produced by the project's code,
  written with an AI coding assistant; where a record rests on the S2 verdict it still says that
  the owner's acceptance is pending.

### Asset batch A1 (M1-41, M1-42)

Built on 2026-12-23 by the coding agent; lint 0 errors on all 28 meshes. "Iterations" counts
build, look at the sheet, fix cycles; 1 means the first look was accepted.

| Recipe | PRD id | Footprint | Meshes | Triangles (budget) | Bytes | Iterations |
|---|---|---|---|---|---|---|
| `road_dirt` | Dirt path | 1x1 | 6 pieces | 12 to 64 (160) | 2,372 to 6,716 | 1 (plus one rebuild for a winding bug in the new part, found by its triangle count) |
| `watch_post` | Watch post | 1x1 | 1 | 216 (300) | 19,008 | 1 |
| `food_stall` | Food stall | 1x1 | 1 | 236 (300) | 17,120 | 1 |
| `rubble_1x1`, `rubble_2x2`, `rubble_3x3` | rubble (FR-RISK-03) | 1x1, 2x2, 3x3 | 3 | 118 (300), 219 (700), 363 (1200) | 11,480; 19,792; 31,964 | 2 (pad darkened) |
| `palm` | decor | 1x1 | 2 | 81, 144 (200) | 7,864; 12,424 | 2 (variant b: crowns overlapped, then reached over the tile edge) |
| `reed_clump` | decor | 1x1 | 2 | 144, 144 (200) | 17,024; 17,028 | 2 (more blades) |
| `rock` | decor | 1x1 | 2 | 60, 85 (200) | 9,628; 13,080 | 2 (flatter crown) |
| `house_lot` tier 1 | House lot, "Reed shelter" | 2x2 | 1 new variant | 182 (700) | 14,768 | 1 |
| `granary` | Granary | 2x3 | 1 | 660 (900) | 39,320 | 1 |
| `flood_plot` | Flood plot | 1x1 tile | 7 states | 50, 140, 100, 150, 156, 122, 130 (160) | 6,060 to 15,844 | 2 (shoots over budget; open row ends showed at the field's edge) |

Stated plainly:

- The 60-minute criterion measures a person's attention and was not run. All of the above took
  about 11 minutes of tool time after reading the documents, kit changes included. As in M0-15,
  the kit work is the larger part: six parts, the `ground` category and the tiling previews were
  written for this batch.
- The catalogue gives no footprint for rubble, decor props or a field tile. Chosen here: rubble
  per building footprint (1x1, 2x2, 3x3), props 1x1, field tile 1x1. A 2x3 rubble (for the
  granary) does not exist yet.
- `single` (a lone path tile) is a sixth path piece that the batch list did not name; a path of
  one tile needs it.
- The well was left as it was. Tiers 2 and 4 of the house lot are byte-identical to M0-15.
- The field shows one crop look (grain). Lentils, flax and sesame will need their own colours.
- Nothing here has been seen in the running game; that belongs to the render track.

The ramps `road_dirt_ramp` (46 triangles, 5,688 bytes) and `road_dirt_ramp_short` (42, 5,332) joined
the path recipe later. Iterations: 2 (dark, narrow treads read as a ladder; now wide and warm
between dark kerbs).

### Asset batch A2 (M1-44, stand-in for M1-43, leftovers of A1)

Built on 2026-12-23 by the coding agent; lint 0 errors on 37 meshes and on 66 icon and atlas
images. "Iterations" counts build, look at the sheet, fix cycles; 1 means the first look was
accepted.

| Item | Output | Triangles (budget) | Bytes | Iterations |
|---|---|---|---|---|
| `rubble_2x3` | 1 mesh, 2x3 | 289 (900) | 26,372 | 1 |
| `reed_clump` (changed) | 2 meshes | 167, 183 (200) | 18,884; 20,300 | 1 (thicker blades and a tuft; read at 16 pixels per unit at the first look) |
| `vendor` | 1 figure | 193 (500) | 16,296 | 1 |
| `warden` | 1 figure | 146 (500) | 14,468 | 1 |
| `carter` | 1 figure | 356 (500) | 26,020 | 1 |
| `buyer` | 1 figure | 143 (500) | 13,436 | 1 |
| `migrant_family` | 1 figure of three people | 377 (500) | 31,432 | 1 |
| `leaving_family` | 1 figure of three people | 346 (500) | 28,548 | 1 |
| `field_hand` | 1 figure | 151 (500) | 13,420 | 2 (yellow hat and sheaf were lost on dry ground; green kilt added) |
| `barley` | 1 goods model | 104 (120) | 6,732 | 2 (the sheaf stood in front of the sack in the icon view) |
| rendered icons | 32 pictures in 2 sizes, `index.json` | n/a | 170,334 in all | 2 (kind icons chosen: mud hut for the house lot, green rows for the flood plot, a winding path for the dirt path) |
| glyph sheet v1 | 17 glyphs, 2 atlases, `glyphs.json` | n/a | 5,504; 11,105 | 2 (`info` showed a letter-like mark; the inner flame looked like a house) |

Stated plainly:

- The figures are static meshes without bones or clips, made because the tool for the final
  restyled rig is not installed here. They answer "which role is this" at the far zoom; they do
  not answer M1-43, and their carried things are built in, not instanced.
- "Told apart at the smallest size" was judged by the coding agent on `figures_lineup.png`,
  enlarged, on three grounds. Weakest pairs: vendor and field hand are both warm yellow and differ
  by the tray, the hat and the green kilt; the two families differ by colour and by walking abreast
  or in file, and by nothing else. Nobody has looked at them in the running game.
- The carter and the two families carry no service accent, because none belongs to them. The
  buyer's copper green borrows the trade accent; the catalogue gives the buyer no colour.
- Icons are posterised to three tones, which the PRD's "flat cut-paper shapes" suggested; pale
  buildings on a pale panel rely on those tones alone, since icons have no outline.
- The road and field icons are icons of ground pieces: every single path piece also gets an icon
  that no screen needs. Rubble icons are likewise unused so far.
- The ink glyphs disappear on a dark panel unless they are used as a mask. There is one glyph size
  pair (24 and 48) and no lens, knot, Keeper, trade or counsellor glyph yet.
- `index.json` and `glyphs.json` ship with the icons and are recorded under the `ui-image` records
  of the images they index, because the origin schema has no kind for generated data files (see
  open choice 14.11).

### River trades of mission 2

Built on 2026-12-23 by the coding agent; lint 0 errors. "Iterations" counts build, look at the sheet,
fix cycles, the accepted look included. Two variants of the set were built; the owner took the
station from one and the other three buildings from the other.

| Recipe | PRD id | Footprint | Triangles (budget) | Bytes | Iterations |
|---|---|---|---|---|---|
| `carrier_station` | Water-carriers' station | 2x2 | 564 (700) | 39,572 | 2 (jars on the yokes were lost against their posts: posts moved together, jars made larger, water shown in their mouths) |
| `reed_camp` | Reed cutters' camp | 2x2 | 680 (700) | 65,236 | 4 (hole above the tie closed, drying rows added; bundle ends separated; cut back under the budget) |
| `basket_weaver` | Basket weaver | 2x2 | 607 (700) | 44,180 | 3 (warm bands, thicker pale stakes, baskets on the roof; an awning that crowded the stakes removed, reeds added) |
| `clay_pit` | Clay pit | 2x2 | 344 (700) | 36,852 | 3 (rougher bank and a muddy pool; stack and cart moved apart) |

Stated plainly:

- A pole that rises towards the front (+Z) looks level from the default heading; one that rises
  towards the back looks steep. The station's sweep rises towards the front, over its cistern, so
  its beam looks nearly level there.
- The station is told from the well by its lime-washed room, striped awning and square cistern; the
  well has a plain canopy over a round head and no room. It is the only lime-washed one of the four.
- The clay pit is made for the default heading: seen from behind, its bank hides most of the red
  clay. The station's cistern can be hidden by a tall building on its right (+X) side.
- The reed camp has almost no triangles left for later additions.
- Nothing here has been seen in the running game.

### Buildings of mission 2

Built on 2026-12-25 by the coding agent; lint 0 errors. Nothing here is in the game's data yet: the
pictures were taken by the game's own renderer from a staged street (`pnpm shot --mission2`), and
`set_m2.png` of `pnpm assets:sheet` shows the set together. Where there are two numbers, the first is
the idle or bare look and the second the look at work.

| Recipe | Looks | Footprint | Triangles (budget) | Told by |
|---|---|---|---|---|
| `goods_yard` | `empty`, `some`, `half`, `full`, as the granary | 4x3 | 493, 576, 1081, 1250 (1500) | a long shed of three open bays with a loft on its end, a mat for every good |
| `trading_court` | `bare`, `stocked`, as the food stall | 2x2 | 413, 670 (700) | two copper-green awnings that meet in a corner, a pair of scales |
| `healer_hut` | `idle`, `working` | 1x1 | 134, 274 (300) | white walls, green herbs on the roof, a madder awning |
| `steward_hall` | `idle`, `working` | 4x4 | 730, 964 (1500) | the largest and whitest house, stepped up to the middle, on a platform with palms and poles |
| `reckoner_office` | `idle`, `working` | 2x2 | 280, 496 (700) | a rack of counting cords with copper rings, a tall narrow room |
| `mender_yard` | `idle`, `working` | 2x2 | 294, 390 (700) | a hoist and a ladder beside a madder awning |
| `kiln` | `idle` (dark mouth, two jars), `working` (as before) | 2x2 | 266, 422 (700) | dome and chimney |
| `house_lot` | `tier3`, `tier3b`, `tier4b` new | 2x2 | 256, 286, 321 (700) | section 4 |
| `garden_bed` | one | 1x1 | 200 (300) | pink and green in a square edge |
| `palm_row` | one | 1x1 | 270 (300) | two palms half a tile apart: tiles side by side make one even row |
| `road_paved` | eight pieces, as `road_dirt` | 1x1 | 28 to 84 (160) | pale slabs between pinkish kerbs |
| `road_footbridge` | `straight`, `open` | 1x1 | 150, 110 (300) | counted as a building, because it stands on piles and does not lie on the ground; planks on piles, side rails on `straight`; every span of one bridge lies at one level, a ramp on each bank |
| `rubble_4x3`, `rubble_4x4` | one | 4x3, 4x4 | 423, 497 (1500) | the rubble family |
| `clay`, `reeds`, `baskets`, `pottery` (goods) | one | 1x1 | 51, 112, 113, 99 (120) | the material itself |
| `push_cart` | `clay`, `reeds`, `baskets` new | prop | 126, 152, 188 (200) | the load; pots travel as `jars` |

Changed after looking at the pictures:

- The kiln glowed always, so one without hands would have looked at work.
- The trading court's scales stood before its counter and hid the goods; they moved to the left front.
- The counting cords were pale on a white wall and were lost; they are darker and thicker, fewer, with larger rings.
- The mender's ladder and hoist stood behind each other and read as one tangle; they stand apart now,
  the ladder in the paler `reed_dry`, the load in `lime_wash`.
- The palm of the second courtyard house stood before the hearth.

Stated plainly:

- From behind, the goods yard, the trading court and the second courtyard house show plain walls.
- The healer's hut has 26 triangles left, the trading court 30.
- The four river trades other than the kiln have one look only: nothing on them says "at work" by itself.

## 14. Open choices for the S2 verdict (M0-23)

1. **Colour source: vertex colours or palette UVs.** v0 uses `COLOR_0` and also writes
   `TEXCOORD_0`. Vertex colours show correctly in a stock glTF loader with no texture and cannot
   bleed or blur. Palette UVs allow a palette swap at run time (seasonal light, a high-contrast
   mode) by changing one 32x32 texture, and need nearest sampling without mipmaps. Flat shading
   splits vertices at hard edges either way, so neither costs extra vertices. Drop the loser.
2. **Texel density and the detail atlas.** 64 texels per unit is the architecture's provisional
   value and is untested, because v0 has no atlas. The sheets suggest palette-only surfaces may be
   enough for 1.0; decide whether the atlas is built at all.
3. **Commit built `.glb` files or build in CI.** `assets/built/` is git-ignored now. Builds are
   byte-identical for the same input on one machine (tested); positions are snapped and normals
   avoid sin/cos, so the same should hold across machines, but that is **not verified**. If files
   are not committed, CI must run `pnpm assets` before `pnpm assets:lint` and `pnpm origin-check`.
4. **Origin: footprint centre or reference corner.** AST-M5 and the architecture say "reference
   corner"; v0 uses the centre, as instructed for this spike, because rotation in four headings is
   then a pure rotation. One of the two documents must change.
5. **Camera tilt and zoom steps.** 55 degrees and 16/24/36/54 are first values; judge them in the
   S1 scene.
6. **Triangle budgets.** The first five meshes use 160 to 422 triangles, a quarter to a half of
   their budgets. The budgets could be cut, or kept as room for richer tiers.
7. **Attribute size.** Positions, normals, colours and UVs are 32-bit floats (44 bytes per
   vertex). Quantised attributes would roughly halve file size but need a glTF extension; not
   needed at these sizes.
8. **Roof colour per housing tier.** Proposal for the eight tiers: reed, bare mud, mud brick, lime
   wash, lime wash with a terracotta band, then terrace, garden and pool as added parts. Tiers 1,
   2 and 4 exist; tier 1 uses a pitched reed roof, the only roof that is not flat.
9. **Shadows.** None on the sheets. Blob or contact decals would add weight under awnings and
   palms; decided by S1.
10. **Palette values.** Chosen by reasoning, not yet checked on the target display, against the
    interface, or for colour-blind separation of the six accents.
11. **Origin-log kinds.** The schema's `kind` list has no value for generated data files such as
    a mesh manifest. Two ship since batch A2 (`icons/index.json`, `icons/glyphs/glyphs.json`); they
    are covered by the `ui-image` records of the images they index until the list has a value.

## 15. The interface: clay, cord, linen, cloth

Decision `D_clay_and_knots`. The roles are in `packages/ui/src/theme.css`, the shared pieces in
`packages/ui/src/components/plate.module.css` and `Cord.tsx`, the drawings in `packages/ui/src/clay/`.

| Material | Job | Pieces |
|---|---|---|
| Clay | what is pressed, and the panels themselves | `plate` (a slab with an uneven dark edge), `lump` (a redder raised button), `deed`, `peril`, `cross`, `key`, `fault` |
| Cord | what is counted | `Cord`, `range` (a slider), the knots of the crown, the saves and the guide |
| Linen | what is read | `linen`: letters, pages of the book and the words of the guests from far lands, dark ink |
| Cloth | the drovers | the head of the shop, green with a fringe |

**States.** Never by colour alone.

| State | Look |
|---|---|
| can be pressed | a raised lump, or a word with a line under it |
| chosen | straw gold and pressed in; a thing that must keep its colours has a ring of gold |
| the one deed of a plate | a raised lump of straw gold, one on a plate at most |
| cannot be taken back | a raised lump of madder |
| cannot be pressed now | an empty shallow print, no lump |
| notice, refusal, danger | a small lump with a sign: orange, rose, madder; a danger also has a pale ring round its card |
| something goes on (the bell) | the sign of the gravest open matter at its corner: a diamond on orange, a triangle on madder; for a danger the whole bell is madder with a pale ring. The number at the other corner is plain linen |
| all there / something lacks | a green cord with a tight knot / an orange cord with an open loop |

**Rules.**

- Figures lie in one shallow tray; the one that decides is larger. No tile lies in a tile; rows are parted by a groove.
- Straw gold is for what is chosen, for links and for the one deed. Nothing else is gold.
- Six sizes of type: `--rc-text-xs` 0.6875, `-s` 0.75, `-m` 0.875, `-figure` 1, `-l` 1.125, `-xl` 1.5 rem. Five of
  drawn signs: `--rc-sign-xs` 0.5625, `-s` 1, `-m` 1.125, `-l` 1.25, `-xl` 1.5 rem. Only the lettering of the title and of
  the lost evening stands outside them.
- Piazzolla is for letters and for the names of the book, the saves, the title and the lost evening; everything else is Onest.
- Corners come from the three roles `--rc-corners-slab`, `-lump`, `-tray`; no two corners of a thing are the same. No pills.
- A message is one card for seconds and then a line of the journal; nothing folded stays on the map. What moves towards the bell is quiet, a short way in under half a second, and does not move with reduced motion.
- Shadows are small, fall downwards and never move. No blur behind a panel, no gradient on a button, no glow.
- A drawing is a file loaded with `?no-inline`, in palette colours, without letters, filters or motion.
- The face of the clay is nearly even: its strokes are so faint that small text over them reads as on a flat ground.
- Text has a contrast of 4.5 at least, signs and cords 3; `guard/contrast.test.ts` holds it, on clay, linen and cloth.
