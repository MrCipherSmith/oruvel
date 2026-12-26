# The guests from far lands: a sheet for whoever draws them

A sheet in words for the figures, animals, goods and portraits of the three peoples of `D_far_guests`
(`docs/planning/caravans-of-own-towns.md`, section 8). There is no picture of a real costume, person or place beside it, and none is
to be looked for. Everything follows from the land each people comes from.

The figures are drawn (`D_far_guests_figures`). The last section says where each part lives and where the drawing departs from this sheet.

## For all three

- **They are guests, not traders.** Two people each, who came a long way and are at ease. They stand, look around and wait; they show no goods.
- **How we see them.** They know something the valley does not. Nothing about them is funny, poor, wild or mysterious. The joke is always on our town.
- **Their build is ours.** The same proportions, the same two tones of skin mixed as in the town, the same simple face. What tells
  them apart is outline first, then one colour, then what they have with them.
- **Read from far away.** An adult is 24 to 60 pixels high on the map. One large shape per people has to carry it: the long coat with a
  point of light, the wide hat beside a cart, the short cape over long legs with goats.
- **Colours** are slots of the palette (`docs/style-guide.md`). No accent of a service: no turquoise, saffron, madder, indigo, copper green
  and no white with gold.

**What must not appear**, on any of them:

- nothing that points to a real people, past or present: no known hat, robe, veil, weave, tattoo, face paint, hair style, jewellery or pattern
  somebody could name;
- no sign of a faith or a rank: no emblem, amulet, staff of office, crown, halo, mask, and no raised open hands;
- no letters, numbers or marks that look like writing;
- no weapons, no bare or ragged bodies, no begging gesture, no bowing to the player;
- no features drawn to tell a people by face or skin.

If somebody sees a real people in one of them, that guest is drawn again.

## The Ilmeshta (ильмешта), who walk by night

| | |
|---|---|
| Land | behind high mountains; the sun shows itself for half the year; cold, dry, very clear nights |
| Clothes | a long quilted coat down to the ankles, straight, with a plain high collar and closed at the side with three cords; quilted in broad cross bands, no diamonds. Dark blue-green. The palette has no such slot: `river_mid` stands in, and one more slot is worth asking for |
| On the head | nothing; the collar comes up to the ears. No hood drawn over the face |
| With them | a small lamp of horn on a cord before the chest: a pale yellow pane between a dark lid and a dark foot. It is lit, by day as well |
| Animal | one, slow, broad and woolly: a barrel on short legs, a coat that hangs to the knees, a low heavy head, short ears, no horns. It is made up. It must not be read as a yak, a camel or a sheep |
| Load | a lamp on each side, larger than those of the people, over a cloth in the colour of the coats |
| How they move | without haste, close together, the animal on a loose cord |
| How they stand | upright, hands before the lamp. **Greeting:** the lamp is lifted to the height of the face, once, and lowered again |
| At the granary | the animal lies down if there is a clip for it, else it stands with a lowered head |

## The Dorruvan (дорруваны), who carry seeds

| | |
|---|---|
| Land | a plain without a river, wide wind, few trees, every one of them brought by somebody |
| Clothes | a coat to the knee, sewn all over with small pockets in even rows, each closed with a little flap. Olive green (`marsh_olive`), the flaps darker (`palm_green_dark`). Plain trousers |
| On the head | a very wide, flat hat of woven bark strips, wider than the shoulders, brown (`wood_warm`), the weave coarse enough to be seen. Not a cone and not the field hands' reed hat |
| With them | a two-wheeled cart: one pulls it by a bar, the other steers from behind. Large plain wheels, a flat bed with trays |
| Load | trays of seedlings and small tied bags; nothing in rows of shining goods |
| Animal | none, and that is what tells them apart from afar |
| How they move | in step, the one behind looks past the cart at the ground. Two people and the cart have to pass a bend of the road |
| How they stand | one sits on the bar of the cart, the other bends down and looks at whatever grows there. **Greeting:** a closed hand held out and opened: a seed lies in it |
| **The sapling** | what they leave. A young broad-leaved tree of about an adult's height, a slim trunk tied to a stick, a loose round crown in two greens. It stands at the front of a garden bed or of the granary, to the left, so its foot takes no more than a sixth of a tile. It is no palm: the valley has palms |

## The Berrolum (берролумы), from the springs

| | |
|---|---|
| Land | far above the last rapids, where the Oruvel is narrow enough to step across; wet stone, birch, wind |
| Clothes | a short stiff cape of grey felt to the elbow with a cut edge, over a plain pale tunic; boots of birch bark up to the knee, white with dark strokes. The boots are the bright part of them |
| Colours | cape `chalkstone_shade`, tunic `lime_wash_shade`, boots `accent_white` is not free, so `lime_wash` with `soil_wet` strokes |
| On the head | a band round the hair in the colour of the cape |
| With them | a cup of bark at the belt; hands are free |
| Animals | two goats with long legs and a narrow body, one pale, one brown, with short straight horns pointing back and no long beard |
| Load | a full skin of water on each flank, brown (`wood_warm`), tied at the neck |
| How they move | light and with long steps; the goats now and then step out of the file |
| How they stand | one squats and tastes water from the cup, the other waits. **Greeting:** the cup is offered with one hand |

## Portraits

Each people has two, as the other callers have: `<people>` whole, for the Almanac at 96 pixels, and `<people>_face` from the chest up,
for the head of the window at 40 to 60 pixels. In the small one a single thing must be enough: the lit lamp under the chin, the edge
of the hat that touches both sides of the picture, the stiff shoulders of the cape. Two people may stand in the whole picture; one in the small one.

## What was drawn, and where it lives

`figure/` stands for `packages/render-babylon/src/game/figure/`.

| What | Where |
|---|---|
| Clothes, colours, hats, height and company of the three | `packages/content/data/figures.json`, `kinds`; cuts `quilt`, `pockets`, `felt` |
| Quilted coat, coat of pockets, cape; long sleeves and the two kinds of boots | `figure/guestGarments.ts`, `figure/body.ts` |
| Lamp, bark hat, sprout in the hand, cup, the cloths on the ground | `figure/guestThings.ts`, placed by `figure/carry.ts` |
| How they walk, stand and greet | `figure/gait.ts` (`lampPose`, `seedPose`, `tendPose`, `offerPose`, `tastePose`), `figure/clips.ts` |
| Woolly animal, goats, cart | `figure/guestBeasts.ts`; their number, sizes, colours and distances in `packages/content/data/pack-animals.json`, `animals` |
| The sapling, and the young trees on the cart | `figure/giftTree.ts`, `figure/guestTree.ts`; where it stands: `saplingLayer.ts` |
| Portraits | `packages/content/data/portraits.json` |
| The sign over them, one for all three | `packages/content/data/sign-pictures.json`, `guests`; it stays |

Where the drawing departs from the sheet:

- **Colours.** Two slots were added: `night_teal` for the coats of the Ilmeshta and `felt_grey` for the capes. `chalkstone_shade` is the colour of a road's
  edge, of clothes in the town and of those who leave it.
- **The lamp is carried in the hand** by its cord, not hung round the neck, so it can be lifted.
- **The first Dorruvan stands** at the bar and does not sit on it: whoever sits is lost behind the people of the street.
- **The middle row of pockets is set over the gaps** of the two others. In straight columns the coat read as a chequered cloth at 60 pixels.
- **Three goats, not two**: the third is a kid without a load.
- **What the sheet did not ask for**: the cloth on the ground, the greater height, and room made by those who pass.

The rules know one walker per people. Its walker kinds, texts, windows and saves did not change with the drawing.
The words `street.thing.lampBeast`, `seedCart` and `waterGoats` say what is seen with them and have to stay true.
After a change: `pnpm shot --far-guests` shows all three on the map and in their windows; new files need their records in
`assets/origin-log/`, and `docs/originality-checklist.md` is applied to each people by itself.
