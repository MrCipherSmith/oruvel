# Kurem-Dovar: what was played

Everything here was played by the scripted settler in the real core, not by hand. Where a style needed a decision that the script does not know, it was
added by a small wrapper that gives ordinary commands of the game. Money is what stands in the purse at a year's end.

## 1. The styles

### The plan (seeds 1 to 10)

Half of the order's risk is taken, the bread that is missing is bought, no more. Won on all ten seeds, years 7.9 to 19.4 (`reasons.md`, section 3).
The course is the same everywhere: the first tools in the second year, the tightest purse in years 3 to 5 (between -430 and +60 at the worst year's end), relief when the pots
raise the first houses of tier 4, stone in year 6, and then the store.

### The careful one (seeds 1 and 2)

Four plots at once, few lots, half of the order, 30 tools kept back, a granary for every 200 people. Surplus tools, pots and baskets go to the caravan at each visit; whatever is above 600 rings buys bread in Ear and Thresh.

| | Seed 1 (thin floods) | Seed 2 |
|---|---|---|
| Won | year 9.5 (the plan: 16.7) | not in 20 years: six of seven goals by year 7.6, one strand stayed at one knot of two. Which knot was missing, and why, was not looked into |
| Years 3 and 4 | +62, +4 | +64, +1 |
| Store in year 10 | 587 | 1,689 |

**In its first version this player died.** It bought bread to the roof and sold nothing but the order: a debt of 860 to 950 rings in year 4, and at the end of the run 169 (seed 1), 416 (seed 2) and 479 (seed 6) tools lying in the yard, 4,000 to 10,000 rings that nobody offered to the caravan.
The way back was in the player's hands and nothing said so. That is the most useful thing these runs found:

- The design now lists it as a fourth way to go wrong, and `core-needs.md` (last section) asks that the town sheet says it: tools lie in the yard, the purse is empty, the caravan would buy.
- With the surplus sold, the same player on the same two seeds ends no year in debt before year 14.
- It does not end well for all that: on seed 1 the town falls from 706 to 424 people after its victory and sits at a debt of 600 from year 15 on; on seed 2 it falls to 424 in year 18 with money in the purse.

### The hasty one (seeds 1, 2 and 6)

Twelve lots at a time, one plot, all tools away, workshops before there are hands for them.

| | Seed 1 | Seed 2 | Seed 6 |
|---|---|---|---|
| Won | year 12.1 | year 9.5 | year 11.6 |
| Lowest purse | -600 | -600 | -416 |
| Years ended in debt | 17 of 20 | 5 | 4 |

It sits in debt from year 2 to year 6 and longer, its houses go up and down, and it comes out: tools are still made, and a town in debt may still build
what earns. Set back, not beaten. On seed 1 the debt stays small and never ends; that town wins and is not a pleasant one.

### The one who ignores the turn, and the one who has read the letter (`turn.ts`, the river closed in year 8)

Food in stores at the month's beginning. The river was closed on seeds 1, 2 and 6; seed 2 is not in the table. No town was lost.

| Month | Seed 6, open | closed, unprepared | closed, store filled | Seed 1, open | closed, unprepared |
|---|---|---|---|---|---|
| Dust, year 7 | 233 | 233 | 453 | 63 | 63 |
| Firstwater | 217 | 217 | 437 | 24 | 24 |
| Ebb | 140 | 76 | 229 | 0 | 0 |
| Sprout | 176 | 16 | 89 | 12 | 0 |
| Sickle | 212 | 28 | 28 | 28 | 0 |
| Dust, year 8 | 236 | 120 | 104 | 115 | 164 |
| Dust, year 9 | 196 | 97 | 135 | 118 | 52 |

- **It costs a store, not a town.** On seed 6 up to 200 units are missing in the year of the closed river and about 100 a year later. Through the closed season both towns kept their people and their houses of tier 4. In the year after it they shrank, from about 720 to 657 and from 689 to 645, while the towns with an open river stayed near 660: a small late price, or chance; two seeds cannot tell.
- **For the prepared player** the bread bought before (1,300 rings on seed 6) carries the season; afterwards both stand alike.
- **Seed 1 had no money to prepare with** (60 rings in Dust): for such a town the letter comes too late. That is why the design shows the first sign in Sickle, when the harvest and the visit of Thresh are still ahead.
- **It is milder than the brief's turn.** In the draft only the lentils and one visit of four are lost; at 1,800 people a third of the year's bread comes by the river. On today's core this cannot be made sharper honestly.

## 2. What was changed because of the runs

| Seen | Changed |
|---|---|
| Two of the first seeds died in debt by year 8 to 10 | purse 2,400, one gift of 600, diggings and smith from 50 people, 5 plots |
| Mats sold away in the order, houses falling to tier 2 | the order asks for tools alone |
| Learning took the workshops' hands | order of the sectors |
| Flax and sesame filled every yard | exchange yards at half the pace |
| Blocks without a place | a block yard in the plan and in the guide's step "Stone and tools" |
| River 2 met on day 144 | the knot of a year in store left out, 300 lentils as a goal of their own |
| Tier 5 stopped where water ended | the map was made anew with the river's bend beside the streets (seed 85) |

**Not solved.** Some towns fall back to tier 2 long after their victory (the careful one in years 14 to 18). My guess, not traced: all yards are full of lentils, oil and pots, so no reeds
go in and no mats come out. If so, a player sees "nowhere to deliver" and sets a limit; the script does not. If hand play shows the same, a store should keep a little room for each good.

## 3. Pictures

Taken with `pnpm draft shot` at 1280x800 and 402x874, in Russian; no page error was printed. They are not in the repository.

- **New town, 1280x800.** Dry ochre steps climbing to the right, a flag of the entry road at the left edge. On the small map the river swings in from the top corner with a thin green seam, bare rock lies opposite. Over it the letter "Медные холмы" with seven goals under it; the button lies below the fold and one scrolls to it.
- **New town, 402x874.** The letter fills the lower three quarters and fits to the last line, the button "За дело" under it. Behind it the same steps; the panels do not overlap.
- **Grown town (seed 2, end of year 11), 1280x800.** Streets of tier 3 and 4 with lit hearths, wardens, carters with reeds, sellers in yellow cloths; the smith with his dark chimney stands beside two basket weavers. 596 people, 4,795 rings. Pink boxes are kinds whose models other missions draw (exchange yards, oil press, music stage, small statues).
  The panel says that a house lacks baskets and that hands are short (191 of 220): the late trouble described above, in view.
- **Grown town, 402x874.** One street and the row of pink boxes behind it; the signs "nobody works here" are readable. One thing to mend elsewhere: the notice of the order still says that Naveth asks for household ware, while this mission's order is for tools.
