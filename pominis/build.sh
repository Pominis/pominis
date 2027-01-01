#!/bin/bash
# pominis/build.sh        builds the page (about 2 minutes, 3.8 GB of memory) and our plugins (2 seconds)
# pominis/build.sh light  the same with less memory, for tests: without the libraries for diagrams, coloured code and Word files
# pominis/build.sh story  builds our plugins only
# What Vite warns of are remarks on packages of others, forty lines that look like a fault: they are kept in .dev/build.txt, and all of it is said when it fails. POMINIS_LOUD=1 shows them.
# pominis/build.sh old    builds only what is older than its sources: the page in its light form (about a minute), our plugins (two seconds)
set -e
cd "$(dirname "$0")/.."
quiet() { [ -z "$POMINIS_LOUD" ] || { "$@"; return; }; mkdir -p .dev; "$@" > .dev/build.txt 2>&1 || { cat .dev/build.txt; return 1; }; }
if [ "$1" = old ]; then
  old() { [ ! -f "$1" ] || [ -n "$(find "${@:2}" -type f -newer "$1" 2>/dev/null | head -1)" ]; }
  if old apps/desktop/shell/dist/index.html pominis/page apps/desktop/chat/src packages/openfilm/studio/ui/src; then echo "Building the page. This takes a minute or two, and only when something has changed …"; set -- light
  elif [ ! -d plugins/story/player/dist ] || old plugins/story/ui.js plugins/story/src plugins/story/studio plugins/story/player/*.* plugins/story/player/words plugins/story/build.mjs || old pominis/web/draw/made.js pominis/web/draw/*.mjs; then set -- story; else exit 0; fi
fi
if [ "$1" = light ]; then
  POMINIS_ENV="POMINIS_LIGHT=1" NODE_OPTIONS=--max-old-space-size=2300 quiet pominis/dev/sandbox.sh run /bin/sh -c 'cd apps/desktop && node_modules/.bin/vite build --config ../../pominis/page/vite.config.ts'
elif [ "$1" != story ]; then
  NODE_OPTIONS=--max-old-space-size=3800 quiet pominis/dev/sandbox.sh run /bin/sh -c 'cd apps/desktop && node_modules/.bin/vite build --config ../../pominis/page/vite.config.ts'
  echo "$POMINIS_SITE $POMINIS_SERVICE $POMINIS_COMMUNITY" > apps/desktop/shell/dist/.whole # not the light one, and for which addresses: dev/app.sh takes no other
fi
pominis/dev/sandbox.sh run node pominis/dev/names.mjs # a name nobody made would blank the page at the first press
pominis/dev/sandbox.sh run node plugins/story/build.mjs
pominis/dev/sandbox.sh run node pominis/web/draw/build.mjs # what draws and encodes a film in the maker's tab
pominis/dev/sandbox.sh run node story-kit/build.mjs # what others get, out of the same sources
[ ! -d .dev/ours ] || node pominis/dev/ours.mjs # a Studio that runs gives the new plugin out at the next loading of its page
