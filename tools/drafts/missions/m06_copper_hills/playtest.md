# Kurem-Dovar: what was played

Everything here was played by the scripted settler in the real core, not by hand. Where a style needed a decision that the script does not know, it was
added by a small wrapper that gives ordinary commands of the game. Money is what stands in the purse at a year's end.

## 1. The styles

**"Won" here is the game's own victory:** all goals hold in the same moment. Earlier versions of this page used the year in which the last goal was first met, which is years earlier and
can stand where no victory came. All runs below were made on the final settings with `main` at `45b3e56`, and again with `main` at `ba4be04`: every printed line was the same.

### The plan (seeds 1 to 10)

Half of the order is promised, 30 tools are kept, the surplus is sold, missing bread is bought. Won on nine of ten seeds, years 7.0 to 15.8 (`reasons.md`, section 3).
The course is the same everywhere: the first tools in the second year, the tightest purse in years 3 to 6, relief when the pots
raise the first houses of tier 4, then stone and the store. After year 8 money is no longer the question.

### The careful one (seeds 1 and 2)

Four plots at once, few lots, half of the order, 30 tools kept back, a granary for every 200 people. Surplus tools, pots and baskets go to the caravan at each visit; whatever is above 600 rings buys bread in Ear and Thresh.

| | Seed 1 (thin floods) | Seed 2 |
|---|---|---|
| Won | not in 20 years: no street of tier 5 (best 90 of 100), 12 blocks of 20 | not in 20 years: best 637 people of 650, nobody in tier 5 |
| Years 3 and 4 | +65, +61 | +60, +129 |
| Store in year 10 | 504 | 1,498 |
| Years ended in debt | 2, the last two | 0 |
| People in year 20 | 424 | 424 |

**Careful is safe and too small.** It has bread for years and money in hand, and stops building at about 210 jobs; from year 18 the baskets fail and the houses fall to tier 2.
A player would see the unmet goals in the panel and build; the script does not look at them. So this style shows that caution alone does not lose the town, not that a careful player cannot win.

**In its first version this player died** (measured on the older core). It bought bread to the roof and sold nothing but the order: a debt of 860 to 950 rings in year 4, and at the end of the run 169 to 479 tools lying in the yard,
4,000 to 10,000 rings that nobody offered to the caravan. The design now lists it as a fourth way to go wrong, and `core-needs.md` (last section) asks that the town sheet says it: tools lie in the yard, the purse is empty, the caravan would buy.

### The hasty one (seeds 1, 2 and 6)

Twelve lots at a time, one plot, the whole order and no tool kept, only bread bought and nothing sold beside the order, workshops before there are hands for them.

| | Seed 1 | Seed 2 | Seed 6 |
|---|---|---|---|
| Won | not in 20 years: every goal was met once by year 11.9, never all together | year 11.3 | year 8.7 |
| Lowest purse | -600 | -600 | -529 |
| Years ended in debt | 17 of 20 | 5 | 4 |
| People in year 20 | 424 | 526 | 613 |

It sits in debt from year 2 or 3 to year 6 and longer, its houses go up and down, and on two seeds of three it comes out: tools are still made, and a town in debt may still build
what earns. On seed 1 it does not come out: it stands at the debt limit with 424 people from year 14 on. The town is not lost, but the ladder's "set back, not beaten" does not hold there.

### The one who ignores the turn, and the one who has read the letter (`turn.ts`, the river closed in year 8)

Food in stores at the month's beginning; the towns play the final plan. No town was lost.

| Month | Seed 6, open | closed, unprepared | closed, store filled | Seed 1, open | closed, unprepared | closed, store filled | Seed 2, open | closed, unprepared |
|---|---|---|---|---|---|---|---|---|
| Dust, year 7 | 285 | 285 | 505 | 20 | 20 | 220 | 304 | 304 |
| Firstwater | 264 | 264 | 449 | 28 | 28 | 144 | 300 | 300 |
| Ebb | 260 | 164 | 249 | 24 | 0 | 0 | 296 | 204 |
| Sprout | 256 | 64 | 80 | 24 | 0 | 0 | 312 | 124 |
| Sickle | 240 | 88 | 100 | 16 | 12 | 12 | 276 | 84 |
| Dust, year 8 | 244 | 189 | 116 | 163 | 172 | 184 | 312 | 139 |
| Dust, year 9 | 212 | 181 | 103 | 147 | 172 | 184 | 254 | 124 |

- **It costs a store, not a town.** About 190 units are missing in Sprout on seeds 2 and 6; people and houses of tier 4 do not fall in the closed season. A year later seed 6 has 652 people against 700 with an open river, seeds 1 and 2 have a few more than with an open one: chance, as far as three seeds can tell.
- **It can cost the victory its year.** Seed 6 wins in year 8.0 with an open river; with the river closed it had not won when the run ended after year 9, prepared or not, because the 300 lentils were eaten.
- **For the prepared player** the bread bought before carries the season to Ebb; from Sprout on both stand alike.
- **Seed 1 has money to prepare with now** (1,324 rings in Dust), and still runs dry by Ebb: 220 units are not four months for 690 people.
- **It is milder than the brief's turn.** In the draft only the lentils and one visit of four are lost; at 1,800 people a third of the year's bread comes by the river. On today's core this cannot be made sharper honestly.

## 2. What was changed because of the runs

| Seen | Changed |
|---|---|
| Two of the first seeds died in debt by year 8 to 10 | purse 2,400, one gift of 600, diggings and smith from 50 people, 5 plots |
| Mats sold away in the order, houses falling to tier 2 | the order asks for tools alone |
| Learning took the workshops' hands | order of the sectors |
| Flax and sesame filled every yard | exchange yards at half the pace |
| Blocks without a place | a block yard in the plan and in the guide's step "Stone and tools" |
| All goals once met, no victory for years | the goal of 15 tools taken out, a year in store as a third knot, half of the order promised, the surplus sold |
| Tier 5 stopped where water ended | the map was made anew with the river's bend beside the streets (seed 85) |

**Not solved.** Some towns fall back to tier 2 late (two of ten with the plan, both careful ones). The cause is traced (`reasons.md`, section 6): the basket weavers stand empty at the first shortage of hands, though the stores are full of reeds.
A player can move the workshops up in the order of labour; the script does not. The game should say it early: "two workshops have reeds and no hands".

## 3. Pictures

Taken with `pnpm draft shot` at 1280x800 and 402x874, in Russian; no page error was printed. They are not in the repository.

- **New town, 1280x800.** Dry ochre steps climbing to the right, a flag of the entry road at the left edge. On the small map the river swings in from the top corner with a thin green seam, bare rock lies opposite. Over it the letter "Медные холмы" with six goals under it; the button "За дело" is cut by the lower edge and one scrolls a little to it.
- **New town, 402x874.** The letter fills the lower three quarters and fits, the button "За дело" under it. Behind it the same steps; the panels do not overlap.
- **Grown town (seed 2, end of year 11), 1280x800.** Streets of tier 3 and 4 with lit hearths, wardens, carters with reeds, sellers in yellow cloths; the smith with his dark chimney stands beside two basket weavers. 622 people, 3,456 rings, three goals of six held at that moment. Pink boxes are kinds whose models other missions draw (exchange yards, oil press, music stage, small statues).
  Hands are short (201 of 233), the late trouble described above, in view. The one open card says that the order's time ran out with 0 tools of 15 sent and that next year 30 will be asked for: the plan sells its tools to the caravan and the yards, and lets the order fall to its floor.
- **Grown town, 402x874.** One street and the row of pink boxes behind it; the signs "nobody works here" are readable.
