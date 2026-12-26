# Tehal: played towns

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26). What was built, what changed and the measurement on the
> real rules are in `docs/planning/decisions.md`, `D_works` and `D_mission_3`.

All towns here were played by the scripted settler of this repository with different plans, on the frozen map, on
today's core with the later kinds as stand-ins. **Nobody has played the mission by hand from start to end**, and
the stair, the Keepers and the vow could not be played at all. What follows is therefore about food, hands, rings and room.

## Four styles, seeds 2 and 5, eleven years, a Low flood set for the fifth harvest

The low year was set with the settler's option for floods, to have the turn at the same time in every town. The weather after
it is the seed's own, and in both seeds two more Low years follow by year 9 or 10. "All goals" is the day the simulation itself
declares victory.

| Style | What the plan does | People after the 3rd, 5th, 8th, 11th year (seed 2 / seed 5) | Food in store after the low harvest | Lowest purse | All goals |
|---|---|---|---|---|---|
| **Careful** | 350 rings always kept, 230 % of the food, lots only when nearly full, up to 14 plots | 220, 397, 789, 813 / 220, 319, 708, 775 | 600 / 539 | −233 / −289 | year 9.1 / not within 11 years (54 of 60 in painted houses) |
| **Hasty** | no reserve, 40 orders a day, lots far ahead, 3 plots at the start, 110 % of the food | 229, 431, 715, 810 / 216, 434, 760, 685 | 0 / 0 | −291 / −291 | not within 11 years |
| **Ignores the turn** | the standard first plots, then lots ahead of need and 110 % of the food, whatever the Reading says | 294, 506, 739, 786 / 294, 508, 745, 712 | 11 / 0 | −390 / −391 | not within 11 years |
| Standard plan (weather of the seed, no set flood) | as in `settler-plan.json` | see `reasons.md` | | −108 / −52 | see `reasons.md` |

### What happened

- **Careful.** Never hungry: the low harvest brought 492 for 349 eaters. It pays with growth: in seed 5 only 319 people in year 5,
  and the pots, the stone and the oil came all together in years 7 to 9. That is the right price for safety, but in the slow seed it is dear.
- **Hasty.** 260 and 255 people at the end of year 2, more than any other town, and an empty granary. In year 3 it fell to 229 and 216:
  some forty people left. It caught up by year 5 to 7 and was never in danger of being lost, but its larders were empty at the end of
  six of eleven years, so in seed 2 the second Hearth knot never came, and it did not win. The way back works without help, slowly.
- **Ignoring the Reading.** The most people of all when the low year came (506 and 508), and 11 and 0 food after it. No collapse followed: 540 to
  576 people a year later. But the store never filled again, and each later Low year emptied it. All goals were met once
  (people 8.8 and 8.4, painted houses 9.1 and 9.0), never all on one day: in seed 2 the knots of
  the Hearth came undone, in seed 5 the town also fell back under 750 people. **Set back, not beaten:**
  this is what the ladder asks for. It is perhaps too soft in the first year after the flood: see the second point below.

### What was changed because of it

1. Five first plots instead of three, and a purse of 1,200: the famine of year 3 came from the start, not from the player's choice.
2. The turn costs less in the year itself than was planned (a dip in growth, no loss of people). It was left so: the brief wants a kind step after
   mission 2. If a hand-played round finds it dull, the first thing to turn is not the flood but the size of the stair's first stage, which binds
   more hands in that very year.
3. Goods yards (see "the full yard" in `reasons.md`): the only real collapse seen, and it hit careful towns too. A guide step and a line of purpose now warn of it.
4. The trial goal for painted houses went from 100 to 60, the one for people from 900 to 750.
5. The quarry's payment comes at 6 blocks, not at 24: quarry and yard cost 210 rings, and the purse sank for three months.
6. The guide says "fields by the river" before it says "more fields".

## Where a person might wait or stumble (to try by hand)

- Year 2, between the first baskets and the hall: the tax barely covers the wages. The payment at 120 people is meant to close this gap.
- The carriers' station must stand within 6 tiles of the river. On this map that is one bank; a player who builds the main street far
  south learns it in year 4. The guide step `carriers` says it, but late.
- From year 8 on the purse has thousands of rings and nothing to buy: 2,000 to 5,000 by year 9. In the real mission the stair, the
  sanctuaries and the feasts take 1,500 to 2,000 of it. The rest is a sign that tax on tier 4 houses is generous here; not changed, for it is a rule of the core.

## Pictures

Taken with `pnpm draft shot` (new town, and seed 1 at the start of year 13), looked at in 1280x800 and 402x874. The tool printed no page error.

- **New town, 1280x800.** The letter lies in the middle over sand and one edge of the terrace; all five goals stand under it and in the top
  bar with their icons; purse 1,200. The overview shows the river in the upper left, the green strip, and the brown chalk hill in the south-east.
  When the letter is closed the view is at the flag where the families arrive: bare sand, **no water in sight**. The first thing a player of this
  mission should see is the river from the lip. The camera's first place is not in the mission data (see `core-needs.md`).
- **New town, 402x874.** The letter fills the lower two thirds, all text and the button are inside the screen, no line is cut.
- **Grown town, 1280x800.** The victory letter over the town, readable whole. With it closed (taken by hand): one dense quarter along the lip, white
  courtyard houses in the north near the water, brick cottages in the south, plots as brown stripes on the green strip, the quarry's yards on
  the way to the chalk hill, standing stones along the streets. The town reads as "on a terrace above a strip of green", as the design wants.
  **A pink box** stands on the plain: this is `sesame_plot`, the stand-in kind. The draft tool can give an own kind only a model for a whole
  building, and the field models are made per tile. It goes away with the choice of crop.
- **Grown town, 402x874.** The victory letter fits with both buttons. With it closed: houses, stalls and people are clear at the nearest zoom.
- Also seen: at the moment of the picture two buildings had fallen into ruin and "5 homes will soon go down a tier" for want of a healer. That is
  the settler's carelessness in year 13, not a fault of the page.
