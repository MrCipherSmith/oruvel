# Mission 4, Dalmuth, "The Road-Keeper's Port": design

> **Written before the rules were built**, while the mission was a draft on stand-ins (2026-12-26). What was built, what changed and the measurement on the
> real rules are in `docs/planning/decisions.md`: `D_valley_share_and_requests`, `D_trade_routes`, `D_seen_routes`, `D_trade_pages`, `D_valley_map` and `D_mission_4`.
> The goal is 1,000 residents, not the 1,200 named here.

Dalmuth has little soil, much clay and a place where the land road meets the river. The town makes what
others cannot make and never has quite enough bread, so everything on its shelves is wanted by three hands
at once: by a buyer, by its own houses, and by a neighbour who asks. It is the first town that is *asked*.

**What is new:** *others need what you have.* In missions 1 to 3 a good had one right place to go. Here
every load has three, and each visit asks the same question: **sell it, keep it for the houses, or keep it
for the one who asked?**

## 1. The player's path

About 120 minutes at mixed speed (a year is 16 minutes at 1x; most players run the quiet months at 2x or 4x).

| Phase | Years | Minutes | What the player does | What is decided |
|---|---|---|---|---|
| 1. The camp on the clay | 1 | 14 | street, wells, fields; reed camp, weaver, yard; the clay pit | where the short strip of black soil gets its road |
| 2. The first shelf | 2 | 14 | baskets and pots reach the houses, the hall opens, brick houses pay | which hands rest while grain is cut |
| 3. The first buyer | 3 to 4 | 20 | the first order for ware arrives, the land caravan comes twice a year | all of the order, half, or none |
| 4. Three crops, one strip | 4 to 6 | 24 | flax, sesame and lentils want the ground barley stands on; oil press, brewery, loom | what is sown; what is bought instead |
| 5. The letter from Orrin Marsh | 5 | 12 | a request for a hundred of grain within ten months | take it on, decline it, take it on late |
| 6. The good street | 6 to 9 | 20 | tutor, oil, gardens; painted houses | the ware that brought rings now goes to the houses, or not |
| 7. The full chest | 9 to 11 | 16 | the treasury is left to fill | what is *not* built, so that rings stay |

## 2. The decision that repeats every year

On the first day of the year the buyer names an amount. The player looks at the yard, at the houses and at
the open request, and answers all, half or nothing. The next order follows what was sent, so a good year of
selling is an offer to sell more next year. In Sprout and in Thresh the land caravan stands in the town: it
buys what has been brewed and woven and it sells lentils, bread for those who sowed for the market. The same barley is bread, beer or a kept word; the
same strip of field is barley, flax or sesame. Nothing about it is hidden and no answer is wrong for ever.

How the choice looks in the figures, a unit of field at the starting prices:

| A 4x4 field sown with | gives a year | as bread it feeds | sold as it is or made up | keeps a street content |
|---|---|---|---|---|
| barley | 67 barley | 67 people | 214 rings (export of grain) | - |
| barley, brewed | 67 beer | nobody | 590 rings | the beer of 268 people in garden houses |
| flax, woven | 56 linen | nobody | 806 rings | the linen of 224 people in terraces |
| sesame, pressed | 44 oil | nobody | 563 rings | the lamps of 176 people in painted houses |

Whoever sows for the market therefore buys bread: 67 people's grain costs 375 rings at the import price.
The field that sells is worth more than the field that feeds, **as long as somebody sells bread**. That
sentence is the whole mission, and the turn is the year in which it is tested.

## 3. The turn: Orrin Marsh asks for grain

- **When.** On the first day of the year after the first route has traded for a full year (year 5 for a
  steady player).
- **How it is announced.** In the opening letter: "now we shall be the ones to ask". A season before, in Dust,
  the Herald tells of carters from the marsh who look at the barley longer than at the quay, and Tavela writes early. Then the letter itself, with ten months to
  answer it in full and a month to say yes or no.
- **How to prepare.** Keep a full granary at the turn of the year; sow a field more than the town eats; or
  hold the price of the grain in the chest, about 560 rings at the import price.
- **What it costs who did not.** Declined: nothing, and the letter says so. Taken on and not met: the promise
  is broken, the Kept Word falls and the marsh families say so once; no ring, no house and no hand is lost.
  A later request can be kept instead. Taken on late: ten months are counted from the letter, so a steward who
  says yes in the last days must buy rather than sow.
- **Why it bites.** It comes while the goal is a full chest, and it is paid from the chest. The player notices
  that they are the neighbour now. In mission 1 the Council's grain stood in *their* granary on the first day.

## 4. Three ways to go wrong, and the way back

1. **Everything is sown for the market and the bread does not come.** Seen in: the granary's months of bread.
   Way back: the caravan's bread in Sprout, then one or two fields of barley more before the next sowing. The houses
   give three months' warning before they fall a tier.
2. **Everything is sold and the houses go without.** Seen in: "missing: pottery" on the street that pays
   the tax. Way back: answer the next order with half or none; the shelf fills in a season, the houses rise again.
3. **Too many workshops for the hands there are.** Seen in: the page of hands, and wages above the tax. Way back:
   switch a workshop off, its wages stop that day; or put raw materials last in the order of the sectors.
   Its quiet sister: more reeds and clay are dug than the workshops use, the goods yards fill, and baskets find no room.
   Seen in: "yard full". Way back: close a camp or a pit, or build one more weaver or kiln.

None of them needs a ring the town does not have. The floor of the purse is lower than in mission 3, and the
Council's loan covers everything a first house of brick waits for.

## 5. A fast player and a careful one

- **Fast:** all of every order, few fields, houses before savings, bread bought from the first caravan on. Wins in
  year 9 or 10, runs its first four years at the edge of an empty purse and an empty granary, and usually breaks the first
  word it gives when it gives it lightly.
- **Careful:** half of every order, a year's bread in the fields, rings held back. Wins in year 13 or later, fills its
  granaries early (on two seeds of three by year 4), and is asked for more because it has more.

(Both as measured with the scripted settler, `playtest.md`.) Both end with the same town. The fast one has met the caravan more often; the careful one has met Orrin Marsh.

## 6. The goals

| | Real goals (the finished game) | Trial goals (today's core) |
|---|---|---|
| People | 1,200 residents | 800 residents: one quarter on one bank (`reasons.md`, section 2) |
| Rings | 6,000 in the treasury | the same: what the caravan's lentils cost stands in for the share, the routes and the feasts, though only in part (`reasons.md`, section 4) |
| Order | River 3 | River 2: the third knot, Open Road, needs routes |
| Word | two promises kept (Council requests only) | not checkable; the request is played as a question of the Council |
| Houses | - | 250 residents in painted houses: a stand-in that keeps "or for the houses" worth something |

**The valley's share.** Two fifths of the year's tax leave on the last day of Dust. It must not read as a
fine: the opening letter says where it goes, the treasury shows the sum due all year long, and at the turn of
each year one line tells what it did (a well in a town that has no name yet). It is the allowance of mission 1,
seen from the other side, and it comes to an end in the ledger, never in the stores.

## 7. The map in words

128 by 128 tiles, seen from above with north at the top. The river comes in at the north edge, a third of
the way across from the west, runs almost straight, then leans east in one long bend and swings back before it
leaves in the south. The bend touches the town a little below the middle. It is narrow for this valley, and in two or more places it draws in to four tiles or less.

- **The east bank is the town's.** A wide level shelf of dry ground, four beds of clay along its edge and three pockets
  of reeds. The black soil between shelf and water lies in two fields, one north and one south of the bend; in the
  bend itself it is a strip of five tiles, and there, close to the river, stand the houses, the water carriers and later
  the port. So the fields are a walk from the houses, and every field wants a road of its own.
- **The road.** The land road enters in the south and leaves in the north, both on this bank; the shelf lies between.
- **The west bank is what the bridge is for.** The bend that starves the east bank feeds the west: the widest and
  best black soil of the map lies there, with clay and reeds of its own and a narrow strip of dry ground behind.
  Nobody has to cross. Who does gets the flax and sesame fields that no longer push the bread aside, and the choice
  of section 2 becomes easier by exactly one bridge. One narrow lies just below the town, a second at the southern
  edge of the fields: the first bridge serves the town, the second the fields.

In today's core there is no bridge, so the trial is played on the east bank alone, and that bank carries all the trial goals.

## 8. What stands in for what today

| In the finished game | In this draft |
|---|---|
| river route with quota, dock | Naveth's yearly order for ware (baskets, pots, linen, lamp oil), with mission 2's three answers |
| land route, caravan rest | one visiting caravan from Naveth, twice a year, that buys beer and linen and sells lentils |
| the request for Orrin Marsh's grain | a question of the Council: the grain must lie in the store, above what the town eats, when Dust ends; a town whose granaries are already full is asked for more |
| the crop chosen in a field's panel | three more kinds of field: flax, sesame, lentils |
| the valley's share, the Kept Word, Dovar, great feasts, footbridge, Valley Map | not played; specified in `core-needs.md` |
