# Silt and Sun («Ил и Солнце»)

An original single-player city-building game in real-time 3D, set on the invented river Oruvel.
You are a steward sent to found a town: lay roads, mark out house lots, dig wells, sow the flood
plain and live with a river that rises every year. There is no combat. The title is a working one.

**Play it in the browser:** <https://game.mrciphersmith.com> (Russian; add `?lang=en` for English).
There is no server side and no account: saves stay in your browser.

## Status

In development. Mission 1, "First Furrow", is playable; the plan for version 1.0 has eight
missions. The current milestone is M1, the vertical slice (`docs/planning/roadmap.md`). The engine,
Babylon.js, is still a provisional choice until performance is measured on real hardware
(`docs/m0/status.md`).

## Run it

You need Node.js 22 or newer and pnpm 10.28.0.

```bash
pnpm install
pnpm assets   # builds the models and icons from their recipes, and the portraits of people
pnpm dev      # http://localhost:5173
```

| Command | What it does |
|---|---|
| `pnpm check` | type-check, lint and tests |
| `pnpm assets:lint` | checks the built models, icons and portraits against their budgets |
| `pnpm origin-check` | checks that every shipped asset has an origin record |
| `pnpm build` | production build in `apps/game/dist/web` |
| `pnpm desktop` | packs that build as a program for Windows, macOS and Linux (`apps/desktop`, a trial) |

## Find your way

- `packages/sim-core`: the rules, deterministic and independent of the engine.
- `packages/content`: the numbers, missions and texts as data.
- `packages/render-babylon`, `packages/ui`, `apps/game`: the 3D view, the interface and the app.
- `assets/recipes`: the models, described as data; `assets/origin-log`: where each asset comes from.
- `docs/planning`: specification, architecture, roadmap and `decisions.md`, where later entries
  supersede earlier ones. `summary-ru.md` is a short overview in Russian.
- `docs/originality-checklist.md` and `CLAUDE.md`: the originality and engineering rules.
- `docs/deploy/server-setup-ru.md`: hosting on your own server (in Russian).

## Licence and terms

- **Code:** MIT, see `LICENSE`.
- **Art, texts, voice, maps, story and names:** all rights reserved, see `LICENSE-ASSETS.md`.
- **Playing the published game:** `TERMS.md`.
- **Third-party material:** `THIRD_PARTY_NOTICES.md`.

Bug reports and changes: `CONTRIBUTING.md`.
