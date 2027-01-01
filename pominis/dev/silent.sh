#!/bin/bash
# pominis/dev/silent.sh   nothing asks outside before a person asks for it. Starts the Studio in the sandbox as somebody has it who has just built it, with nothing kept from before,
# opens the first page, the places beside it, the board of the example and the player, and fails on the first request, connection or looked-up name that leads off this
# computer, of the page or of any program of the Studio (hears.mjs). Then it presses what needs Pominis, where nobody can answer in the sandbox: that has to be said in words.
# Needs the page (pominis build light) and a browser: Chrome, or POMINIS_ALSO=<folder with `browsers` in it, as Playwright keeps them>. POMINIS_PORT: another port than 4860.
cd "$(dirname "$0")/../.."
P="${POMINIS_PORT:-4860}"; HEARD="$PWD/.dev/box/tmp/heard.txt"; LOG=.dev/silent.log
[ -f apps/desktop/shell/dist/index.html ] || { echo "First: pominis build light"; exit 1; }
mkdir -p .dev/box/tmp; rm -rf .dev/box/home/PominisStudio; : > "$HEARD"
POMINIS_ENV="POMINIS_HEARS=$HEARD $POMINIS_ENV" NODE_OPTIONS="--import=file://$PWD/pominis/dev/hears.mjs" POMINIS_TRY=1 POMINIS_PORT="$P" pominis/start.sh > "$LOG" 2>&1 < /dev/null & A=$!
trap 'kill "$A" $(jobs -p) 2> /dev/null; wait 2> /dev/null' EXIT
for _ in $(seq 1 60); do grep -q 'open?ticket' "$LOG" && break; kill -0 "$A" 2> /dev/null || break; sleep 1; done
grep -q 'open?ticket' "$LOG" || { echo "BAD the Studio does not start"; tail -20 "$LOG"; exit 1; }
node pominis/dev/silent.mjs "$LOG" "$HEARD"
