#!/bin/bash
# pominis start, or pominis/start.sh   starts Pominis Studio for real use, with the assistants of this Mac and the sign-in they have, and says the address (Ctrl-C stops it)
# What it makes lies in ~/PominisStudio: Projects, Exports, Skills (plugins one has installed) and the settings (studio). POMINIS_PORT: another port than 4899.
# POMINIS_TRY=1: the same in the sandbox of pominis/dev/sandbox.sh, with the home folder there, for tests.
set -e
cd "$(dirname "$0")/.."
[ -d node_modules ] || { echo "First: pominis/dev/sandbox.sh install pnpm install --frozen-lockfile --ignore-scripts"; exit 1; }
PORT="${POMINIS_PORT:-4899}"; OWN="$HOME/PominisStudio"; [ -z "$POMINIS_TRY" ] || OWN="$PWD/.dev/box/home/PominisStudio"
taken() { (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; } # whether something listens there
if taken "$PORT"; then echo "Port $PORT is in use (the demo?). Stop that first, or take another: POMINIS_PORT=4999 pominis start"; exit 1; fi
pominis/build.sh old
node pominis/dev/ours.mjs # what runs is a copy in which OpenFilm's files say our name (app/names.mjs)
mkdir -p "$OWN/studio"; chmod 700 "$OWN" "$OWN/studio"
if [ -z "$POMINIS_TRY" ] && [ ! -d "$OWN/browsers" ]; then for FROM in "$PWD/.dev/box/browsers"; do
  if [ -d "$FROM" ]; then cp -Rc "$FROM" "$OWN/browsers" 2> /dev/null || cp -R "$FROM" "$OWN/browsers"; break; fi; done; fi # the browser that draws films; without one OpenFilm fetches it
export OPENFILM_HOME="$OWN/studio" OPENFILM_SHARED_HOME="$OWN/studio/shared" OPENFILM_LIBRARY="$OWN/Projects" OPENFILM_EXPORTS="$OWN/Exports" OPENFILM_SKILLS="$OWN/Skills"
export OPENFILM_NO_BROWSER=1 OPENFILM_STUDIO_PORT="$PORT"
START=(node --disable-sigusr1 .dev/ours/pominis/web/server.mjs) # without the signal that would let another program of the same user look into it
if [ -n "$POMINIS_TRY" ]; then POMINIS_ENV="$(env | grep '^OPENFILM_' | tr '\n' ' ')$POMINIS_ENV" exec pominis/dev/sandbox.sh run "${START[@]}"; fi
PLAYWRIGHT_BROWSERS_PATH="$OWN/browsers" exec "${START[@]}"
