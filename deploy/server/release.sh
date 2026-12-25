#!/usr/bin/env bash
# Silt and Sun: build the latest commit of a branch on the server and publish it.
#
# Layout under $SILT_ROOT (default /srv/silt-and-sun):
#   repo/        a clone of the repository (read-only deploy key)
#   releases/    one folder per published build
#   current      symlink to the served release; the web server's root
#
# Usage: release.sh [--force]
#   SILT_ROOT    base folder                       (default /srv/silt-and-sun)
#   SILT_BRANCH  branch to publish                 (default main)
#   SILT_KEEP    number of releases kept on disk   (default 5)
#   SILT_CHECK   1 = run the full test suite first (default 0; CI already runs it)
set -euo pipefail

ROOT="${SILT_ROOT:-/srv/silt-and-sun}"
BRANCH="${SILT_BRANCH:-main}"
KEEP="${SILT_KEEP:-5}"
REPO="$ROOT/repo"
FORCE="${1:-}"

mkdir -p "$ROOT/releases"
exec 9>"$ROOT/.release.lock"
if ! flock -n 9; then
  echo "another release is running; nothing done"
  exit 0
fi

cd "$REPO"
git fetch --quiet origin "$BRANCH"
SHA="$(git rev-parse FETCH_HEAD)"
LIVE="$(cat "$ROOT/current/version.txt" 2>/dev/null || true)"
if [ "$SHA" = "$LIVE" ] && [ "$FORCE" != "--force" ]; then
  echo "up to date: $SHA"
  exit 0
fi

echo "building $SHA"
git checkout --quiet --detach "$SHA"
pnpm install --frozen-lockfile
# The models first: the checks then see those of this commit, not of the one before.
pnpm assets
if [ "${SILT_CHECK:-0}" = "1" ]; then
  pnpm check
fi
pnpm assets:lint
pnpm origin-check
RC_BUILD_ID="${SHA:0:10}" pnpm build

OUT="apps/game/dist/web"
test -f "$OUT/index.html"
printf '%s\n' "$SHA" > "$OUT/version.txt"

NAME="$(date -u +%Y%m%dT%H%M%SZ)-${SHA:0:10}"
cp -a "$OUT" "$ROOT/releases/$NAME"

# Atomic switch: a visitor gets either the old release or the new one, never a mix.
ln -sfn "releases/$NAME" "$ROOT/current.new"
mv -Tf "$ROOT/current.new" "$ROOT/current"
echo "published $NAME"

# Keep the newest releases only.
cd "$ROOT/releases"
ls -1dt -- */ | tail -n "+$((KEEP + 1))" | xargs -r rm -rf --
