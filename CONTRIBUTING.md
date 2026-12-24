# Contributing

Bug reports and ideas are welcome in Issues. For a larger change, open an issue first, so that no
work is wasted.

## Pull requests

1. Create a branch from `main` and keep the change small.
2. Read the rules in `CLAUDE.md`. They hold for people too: the simulation is deterministic, rule
   numbers live in `packages/content/data`, and user-facing text goes through text keys.
3. Nothing may be copied from another game: no names, numbers, texts, art, audio, maps or code. See
   `docs/originality-checklist.md`. Every shipped file that is not code needs a record in
   `assets/origin-log/`.
4. Run `pnpm check`, then `pnpm assets` and `pnpm origin-check`. All must pass.
5. Use a conventional commit header, for example `fix(ui): keep the panel open while paused`.

By sending a change you confirm that you may do so, and you agree that your code is published under
the MIT licence (`LICENSE`) and your content under `LICENSE-ASSETS.md`, for use in this game.

## Security

Do not report a security problem in a public issue. Use "Report a vulnerability" on the repository's
Security tab.
