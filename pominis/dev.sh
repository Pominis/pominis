#!/bin/bash
# pominis/dev.sh         starts Pominis Studio in the sandbox and says the address to open in a browser (Ctrl-C stops it)
# pominis demo, or pominis/dev.sh demo    the same with stand-ins: an assistant without a model, a picture service that costs nothing and a small free library (pominis/dev/stand-in)
# POMINIS_PORT: another port than 4899.
set -e
cd "$(dirname "$0")/.."
[ -d node_modules ] || { echo "First: pominis/dev/sandbox.sh install pnpm install --frozen-lockfile --ignore-scripts"; exit 1; }
taken() { (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; } # whether something listens there
P="${POMINIS_PORT:-4899}"; TAKEN=""; for ONE in "$P" $((P + 6)) $([ "$1" = demo ] && echo $((P + 20))); do if taken "$ONE"; then TAKEN="$ONE"; break; fi; done
[ -z "$TAKEN" ] || { echo "Port $TAKEN is in use, by another Studio that runs already? Stop that first, or take another: POMINIS_PORT=4950 pominis${1:+ $1}"; exit 1; }
pominis/build.sh old
pominis/dev/sandbox.sh run node pominis/dev/ours.mjs
# the browser that draws films, for their size, an export and a look at them; the network is closed in here, so it is copied (as pominis/start.sh does)
if [ -z "$POMINIS_ALSO" ] && [ ! -d .dev/box/browsers ] && [ -d "$POMINIS_BROWSERS" ]; then mkdir -p .dev/box; cp -Rc "$POMINIS_BROWSERS" .dev/box/browsers; fi
if [ "$1" = demo ]; then
  export POMINIS_BIN="$PWD/pominis/dev/stand-in/bin" POMINIS_ENV="POMINIS_AGENTS=claude OPENFILM_COMMUNITY_LIBRARY_URL=http://127.0.0.1:$((${POMINIS_PORT:-4899} + 21))/v1 OPENROUTER_API_KEY=stand-in-key OPENFILM_OPENROUTER_URL=http://127.0.0.1:$((${POMINIS_PORT:-4899} + 20)) ELEVENLABS_API_KEY=stand-in-key OPENFILM_ELEVENLABS_URL=http://127.0.0.1:$((${POMINIS_PORT:-4899} + 20)) ${POMINIS_ENV:-}"
  mkdir -p .dev/box/home; echo "export PATH=\"$POMINIS_BIN:\$PATH\"" > .dev/box/home/.zprofile # where their code looks for assistants
  pominis/dev/sandbox.sh run node pominis/dev/stand-in/openrouter.mjs $((${POMINIS_PORT:-4899} + 20)) .dev/box/data/stand-in &
  trap 'kill $(jobs -p) 2>/dev/null' EXIT
  pominis/dev/sandbox.sh run node .dev/ours/pominis/web/server.mjs
  exit
fi
exec pominis/dev/sandbox.sh run node .dev/ours/pominis/web/server.mjs
