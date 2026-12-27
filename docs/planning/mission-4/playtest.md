# Mission 4, Dalmuth: playtest

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26). What was built, what changed and the measurement on the
> real rules are in `docs/planning/decisions.md`: `D_valley_share_and_requests`, `D_trade_routes`, `D_seen_routes`, `D_trade_pages`, `D_valley_map` and `D_mission_4`.
> The goal is 1,000 residents, not the 1,200 named here.

Played by the scripted settler with different plans, each on seeds 1, 2 and 3 for fourteen years. **Nobody has played the mission by hand.**
What is said here about figures is measured; what is said about a player's feelings is not in here for that reason.

## 1. The styles

| Style | How it plays |
|---|---|
| steady | the plan of `settler-plan.json`: all of the order but forty of each ware kept, fields for 80 % of the bread, the caravan's whole load, takes a request only when it looks within reach |
| careful | half of every order and 120 kept, fields for 100 % of the bread, 200 rings held back, takes every request |
| hasty | all of every order, nothing kept, also baskets and oil; fields for 60 %; more lots at a time; 20 rings held back; takes every request |
| ignores the turn | the steady plan, says yes to every request and then does nothing for it |
| without the caravan | the steady plan, buys nothing |

| Style | Seed | People in years 2, 4, 6, 8, 10, 12 | Rings in the same years | Victory in year | Request of year 5 |
|---|---|---|---|---|---|
| steady | 1, 2, 3 | see `reasons.md` | | 11.1, 12.2, 11.0 | declined; met 227 of 260 at the asking; missed |
| careful | 1 | 272 397 402 531 704 858 | 5 3 73 3 5 2,356 | 14.1 | missed (0 in store of 240 when asked) |
| careful | 2 | 306 427 593 784 817 972 | 2 70 3 6 808 3,880 | 13.0 | missed (475 of 600) |
| careful | 3 | 275 343 484 657 791 767 | -111 5 4 5 3 656 | not in 14 | asked in year 6, met (576 of 580) |
| hasty | 1 | 282 442 596 715 745 856 | -33 -55 -14 599 5,815 11,223 | 10.0 | missed (38 of 610) |
| hasty | 2 | 306 490 635 797 794 883 | 3 1 5 2,139 7,723 14,092 | 9.7 | met (8 of 280) |
| hasty | 3 | 325 493 683 713 764 698 | -46 6 3 3,362 7,388 12,220 | 9.2 | missed (95 of 670) |
| ignores the turn | 1 | 272 387 549 733 812 819 | 5 5 208 740 4,437 10,160 | 11.1 | missed |
| ignores the turn | 2 | 304 452 639 767 804 862 | 4 -41 189 807 4,535 10,001 | 11.1 | met without trying (227 of 260) |
| ignores the turn | 3 | 264 353 548 795 835 967 | -104 0 170 4 3,485 10,970 | 11.5 | missed |
| without the caravan | 1 | 272 425 716 767 859 796 | 8 165 2,038 7,758 15,373 25,616 | 11.0 | declined |
| without the caravan | 2 | 304 461 708 750 807 783 | 11 307 2,132 7,739 15,928 24,463 | 13.8 | met (225 of 270) |
| without the caravan | 3 | 264 463 647 722 746 858 | -104 155 1,709 6,425 14,303 23,668 | 12.1 | declined |

"x of y" is what lay in the store when the request was put, and what it asked for.

## 2. What the styles show

- **The mission holds every style.** No town was lost. Selling everything is the fast way, and it is dear in the first four years: the hasty purse stands between -55 and 6 rings at the end of years 2 and 4 on all three seeds, and on seeds 1 and 2 the granary held 0 to 38 units at the end of years 3 and 4.
- **Care costs one to three years, or more.** The careful town ends with 1,800 units of bread, which is all its granaries hold, and a thin purse. Little of what it saves is ever needed: no route buys its grain. That is the clearest sign of what the exports of the finished game are for.
- **The turn is announced, asked and survived, but it does not bite.** A steward who says yes and does nothing wins in the same year as one who decides (11.1, 11.1, 11.5 against 11.1, 12.2, 11.0). A broken word costs nothing in today's core, and a kept one costs nothing either, because the grain stays. The draft can show the asking; the weight of it needs the Kept Word and grain that leaves (`core-needs.md`, 2).
- **The caravan is a choice, not a need.** Without it the chest fills three years earlier and the painted street comes three to six years later (year 11.0 to 13.8 instead of 7.3 to 8.9). Both ways win.

## 3. What was changed because of it

| Seen | Changed |
|---|---|
| Reeds, then clay, filled every goods yard and the town fell to mud huts for good, in years 12 to 18 on nearly every seed, after it had won | camps and pits never outnumber weavers and kilns in the plan; the rule that is missing is in `core-needs.md`, 8 |
| The painted street stood empty for want of a second food while a caravan with lentils stood in the town | the settler takes the whole load; the goal went from 150 back to 250 people, the chest from 12,000 back to the real 6,000 |
| A request for 70 % of a year's bread was missed by the careful style in 16 years of 19 | 35 % |
| With 35 % careful towns had the grain already and were never asked | a second, larger request for a town with full granaries |
| Many lots stood dry: services had taken the ground wells need | a wider middle strip in the plan; the ninth street stays dry, which is the settler's limit, not the map's |

## 4. The pictures

Taken with `pnpm draft shot`; no page error was printed. The grown town is seed 5 at the end of year 10.

- **New town, 1280x800.** The Council's letter lies in the middle, every line of it fits, the four goals stand under it (800, 6,000, 250, 2). Behind it sand, low terraces, bushes and the flag at the entry in the lower left. The overview shows the whole valley: the river's bend, green on both sides, brown rock in two corners.
- **New town, 402x874.** The letter fills the lower two thirds and fits without scrolling in both languages. When it is closed only sand, a few bushes and the flag are left; no green and no river is in sight.
- **Grown town, 1280x800.** White courtyard and painted houses close to each other, the hall with its green awnings in the middle, a well-filled street of carriers, wardens and families, garden beds, a paved strip, two plazas' basins in the upper left. The bar reads 873 people, 4,916 of 6,000 rings, 268 of 250 in painted houses, River 3 of 2. On the left Naveth's order for 190 wares and the warning that a house fell because baskets or pots are missing: the decision of section 2 of the design, on one screen. On the right the letter and the caravan wait with their days.
- **Grown town, 402x874.** The same street, readable; three of four goals met; the same two callers under the bar; the Herald's line above the buttons covers nothing important.
- **The northern fields.** Brown ridged barley plots on the green, a field road with small bridges over the terrace edges. Beside it the sesame and lentil plots.

What is wrong in them:

1. The first look has nothing of the valley in it, though the first hint speaks of the green plain (`core-needs.md`, 8).
2. The sesame, lentil and flax plots are flat pink slabs, and the tutor's porch, the oil press and the jetty pink boxes (`handoff.md`, 8). In the fields they are the loudest thing on the screen. Whoever shows this draft to a player should know it.
3. The guide's hint in year 11 counts only barley plots ("12 plots, 16 needed") and does not know the lentil fields or the caravan's bread. It asks for fields that the town does not need.
