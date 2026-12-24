# M0 status (work in progress)

Verified in the cloud container only (Linux, software WebGL). Nothing here has been measured on the target Mac.

| Task | State | Evidence |
|---|---|---|
| M0-01 owner answers | partly | Mac type and music source answered; repository is local git only; no Cloudflare project yet |
| M0-02..M0-04 skeleton, rules, CI file | done locally | `pnpm check` green; CI workflow written, never run (no remote) |
| M0-05..M0-09 kernel | done | 109 tests; golden replay hash `0x191daddb` |
| M0-10..M0-14 style guide, kit, build, lint, origin log | done | `pnpm assets`, `pnpm assets:lint` (0 errors), `pnpm origin-check` (100%) |
| M0-15 three buildings | built, not timed | `docs/m0/buildings-sheet.png`, `docs/m0/kit-closeup.png`; kit `.glb` files load with no per-model fix-up; the 60-minute stopwatch needs a human |
| M0-16 walker base (CC0 rig) | not started | the spike uses a procedural stand-in figure |
| M0-17..M0-20 Babylon.js scene and harness | done | `docs/m0/spike-base.png`; 33 draw calls, 547,296 triangles |
| M0-21 measurements on the target Mac | not started | needs the player's Mac |
| M0-22 Godot spike | not started | Godot is not installed in this environment |
| M0-23 S2 verdict | open | owner judges the contact sheet |
| M0-24 save package | done in Node | 74 tests; a 1.9 MB document round-trips hash-equal (103 kB gzipped); real-browser IndexedDB behaviour not verified |
| M0-25..M0-27 deploy, persistence, rehearsal | installable page and automated S3 done; deploy live | hosting moved to the owner's server (D_hosting): release script, server configs and a disabled deploy workflow are in `deploy/server/` and `docs/deploy/server-setup-ru.md`; the game is live at https://game.mrciphersmith.com since 2026-12-23 (D_hosting_setup). Automated browser checks (12 of 12) are in `docs/m0/s3-automated.md`; persistence over days, Safari and the installed app need the target Mac |
| M0-28 `pnpm shot` | done | 3 runs pixel-identical (reported by the spike agent) |
| M0-29 agent edit-verify loop | done locally | recipe colour change to visible screenshot in about 7 s of tool time; CI budget not measured (no remote) |
| M0-30 naming check | round 1 done | `docs/naming-check.md`: 6 colliding roots with proposals; renames await the owner |
| M0-31, M0-32 report and engine gate | not started | blocked by M0-21 |

Known deviations and follow-ups:

- The 3x3 sample building is `chalk_quarry` (a later-mission building): the catalogue has no 3x3 in missions 1-2.
- Asset origin is the footprint centre; AST-M5 says reference corner. To settle at the S2 verdict.
- The kernel contains a temporary patrol system so that the golden replay depends on rule constants; M1 replaces it.
- ESLint now bans `Map`, `Set` and object-key iteration in rule code (SIM-M6); the kernel passes.
- The spike scene JSON files and content data files have no origin-log records yet.
- Five kit models load into the Babylon scene (opt-in `kit` mode); the other 15 building meshes are grey-box stand-ins.
- Kit front (+Z) faces scene south while the default camera heading shows backs; the default heading is to be decided.
- Scene lighting differs from the style guide's description.
