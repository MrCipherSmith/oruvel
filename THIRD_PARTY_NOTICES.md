# Third-party notices

This file covers third-party material kept in this repository. Packages installed by pnpm are not
copied here; each carries its own licence.

## Fonts (SIL Open Font License 1.1)

- Onest: `packages/ui/src/fonts/onest-*.woff2`, licence in `packages/ui/src/fonts/onest-OFL.txt`.
- Piazzolla: `packages/ui/src/fonts/piazzolla-*.woff2`, licence in
  `packages/ui/src/fonts/piazzolla-OFL.txt`.

The build publishes both licence texts next to the game, under `licences/`.

## Music (CC0 1.0)

Three pieces from opengameart.org, each published there under CC0; the author is named although the
licence does not ask for it. Masters in `assets/src/music/`, shipped files in
`apps/game/public/music/`, details in `assets/origin-log/music.jsonl`.

- "Desert theme" by yd: <https://opengameart.org/content/desert-theme>.
- "Egyptian meditation music" by brandon75689, submitted by HaelDB:
  <https://opengameart.org/content/egyptian-meditation-music>.
- "Desert Loop" by iamoneabe: <https://opengameart.org/content/desert-loop>.

## Electron (MIT) in the desktop build

The desktop build (`apps/desktop`) is shipped with Electron and Chromium, which are not kept in
this repository. Their licences lie in every packed copy: `LICENSE-Electron.txt` and
`LICENSES.chromium.html`.

## Keryx (MIT)

The development tooling files in `.metaproject/` and `.keryx/` come from Keryx. They are not part
of the game.

```
MIT License

Copyright (c) 2026 MrCipherSmith

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## agent-skills (MIT)

Source: https://github.com/addyosmani/agent-skills

Keryx adapts techniques from this library in these files of `.metaproject/skills/gdskills/`:
`quality/root-cause`, `quality/fresh-eyes`, `quality/api-truth`, `quality/deprecation-path`,
`quality/perf-check`, `planning/interviewer` and `orchestration/task-implementer`.

```
MIT License

Copyright (c) 2025 Addy Osmani

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
