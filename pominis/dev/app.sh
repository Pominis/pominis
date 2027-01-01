#!/bin/bash
# pominis/dev/app.sh mac|win|linux [arm64|x64]   the app people download: Mac (.dmg, .zip), Windows (.exe), Linux (.deb, .AppImage), unsigned, in .dev/app/out
# OpenFilm's own release script makes it, from a copy of the sources with our rules (pominis/app/rules.mjs). It runs in the sandbox without a network;
# what it fetches (packages, Electron, Node, ffmpeg, the headless browser) comes through a proxy that knows only their addresses (only.mjs) and is
# written down in .dev/app/network.txt. Needs 4 GB of disk beside what it makes (about 5 GB while it works). Nothing is signed or uploaded.
#   POMINIS_SIGN="Name (TEAMID)" pominis/dev/app.sh mac   signed with this Developer ID and notarized with the keychain profile pominis-notary
#   (POMINIS_NOTARY: another). It needs the person's keychain, so this one build runs outside the sandbox. The addresses built in come from POMINIS_SITE, _SERVICE, _COMMUNITY and _UPDATES.
set -e
cd "$(dirname "$0")/../.."; PLATFORM="$1"; ARCH="${2:-$([ "$1" = mac ] && uname -m | sed s/x86_64/x64/ || echo x64)}"; AT="$PWD/.dev/app"
case "$PLATFORM" in mac|win|linux) ;; *) sed -n 2p "$0"; exit 1;; esac
mkdir -p "$AT"
[ "$(cat apps/desktop/shell/dist/.whole 2>/dev/null)" = "$POMINIS_SITE $POMINIS_SERVICE $POMINIS_COMMUNITY" ] && [ -z "$(find pominis/page pominis/brand.mjs apps/desktop/chat/src packages/openfilm/studio/ui/src plugins/cut/src plugins/canvas/src -type f -newer apps/desktop/shell/dist/.whole | head -1)" ] || pominis/build.sh < /dev/null
pominis/build.sh story < /dev/null
{ git ls-files -z -c -o --exclude-standard; git ls-files -z -o -i --exclude-standard plugins/story plugins/play | tr '\0' '\n' | grep -vE '(^|/)(node_modules|test)/' | tr '\n' '\0'; } > "$AT/files.txt"
cp "$(cd node_modules/.pnpm && pwd -P)/../.modules.yaml" "$AT/modules.yaml"
rm -f "$AT/port"; node pominis/dev/only.mjs "$AT/port" "$AT/network.txt" < /dev/null & ONLY=$!; trap 'kill $ONLY 2>/dev/null' EXIT
N=0; until [ -s "$AT/port" ] || [ "$((N += 1))" -gt 100 ]; do sleep 0.3; done; PROXY="http://127.0.0.1:$(cat "$AT/port")"
export POMINIS_ENV="HTTPS_PROXY=$PROXY https_proxy=$PROXY npm_config_https_proxy=$PROXY ELECTRON_BUILDER_CACHE=$AT/tools electron_config_cache=$AT/tools/electron CLANG_MODULE_CACHE_PATH=$AT/tools/clang npm_config_cache=$AT/tools/npm"
export POMINIS_RULES='(allow file-read-metadata (literal "/Volumes"))(allow file-read* file-write* (subpath "/Volumes/Pominis Studio"))' # where the .dmg is filled, unseen
if [ -n "$POMINIS_SIGN" ]; then env $POMINIS_ENV POMINIS_SIGN="$POMINIS_SIGN" ELECTRON_SKIP_BINARY_DOWNLOAD=1 node pominis/dev/app.mjs "$PLATFORM" "$ARCH" < /dev/null
else pominis/dev/sandbox.sh run node pominis/dev/app.mjs "$PLATFORM" "$ARCH" < /dev/null 2>&1 | cat; [ "${PIPESTATUS[0]}" = 0 ]; fi
# the unseen browser of an export starts in no sandbox: out of the finished app, once, with a folder of its own that goes when it ends
if [ -z "$POMINIS_SIGN" ] && [ "$PLATFORM-$ARCH" = mac-arm64 ] && [ "$(uname -m)" = arm64 ]; then
  node pominis/dev/try-pages.mjs "$AT/src/apps/desktop/.release/arm64/out/mac-arm64/Pominis Studio.app" < /dev/null; fi
if grep REFUSED "$AT/network.txt"; then echo "(asked for, not let through)"; fi
