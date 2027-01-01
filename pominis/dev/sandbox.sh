#!/bin/bash
# pominis/dev/sandbox.sh <run|install> command...
# Runs a command of this repository in macOS's sandbox: it sees this folder (never .git's insides to write) and the system,
# nothing else of the person's: no files, no keys, no ~/.claude, ~/.codex, ~/.aws, no keychain, no clipboard. Its HOME is .dev/box/home.
#   run      reaches this Mac's own ports only
#   install  reaches the network too, for fetching packages
# A working tree beside the main one may link the main one's packages (node_modules/.pnpm): those can be read there, not written.
# POMINIS_ALSO: one more folder it may use. A headless browser for tests has to be there and not in ~/Desktop: macOS asks the person
# before a browser's helper reads anything on the Desktop, and the helper waits for the answer.
# node, pnpm and ffmpeg are the ones the person's own terminal finds. Where nvm, fnm, volta, asdf or another keeps them in the home folder, their
# folder alone may be read. Elsewhere than on a Mac there is no such sandbox: there the command runs with the same bare surroundings and a home
# folder of its own, but nothing holds it back.
set -e
REPO="$(cd "$(dirname "$0")/../.." && pwd -P)"
MODE="$1"; shift
BOX="$REPO/.dev/box"
mkdir -p "$BOX/tmp" "$BOX/home" "$BOX/data" "$BOX/bin"
USUAL="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
OPEN=() # folders of programs that lie elsewhere
for ONE in node pnpm ffmpeg ffprobe; do
  AT="$(command -v "$ONE" 2>/dev/null || true)"
  case ":$USUAL:" in *":$(dirname "${AT:-/usr/bin/x}"):"*) rm -f "$BOX/bin/$ONE"; continue;; esac
  [ "$ONE" != node ] || AT="$("$AT" -p process.execPath)" # a version manager's `node` may be a script that looks for its own home folder
  [ "$(readlink "$BOX/bin/$ONE")" = "$AT" ] || ln -sfn "$AT" "$BOX/bin/$ONE" 2>/dev/null || true # two at once may do it at the same moment
  REAL="$(node -p 'require("fs").realpathSync(process.argv[1])' "$AT")"; DIR="$(dirname "$REAL")"
  [ "$ONE" != node ] || [ "$(basename "$DIR")" != bin ] || [ "$(dirname "$DIR")" = "$HOME" ] || DIR="$(dirname "$DIR")"
  OPEN+=("$DIR"); [ "$(dirname "$AT")" = "$DIR" ] || OPEN+=("$(dirname "$AT")")
done
LOGS=() # files the output goes to (`… > somewhere/log`): node looks at them before it begins, or does not begin
for FD in 0 1 2; do [ ! -f "/dev/fd/$FD" ] || LOGS+=("$(lsof -a -p $$ -d "$FD" -Fn 2>/dev/null | sed -n 's/^n//p')"); done
profile() {
  echo '(version 1)'
  echo '(allow default)'
  echo '(deny file-read* file-write* (subpath "/Users") (subpath "/private/tmp") (subpath "/private/var/folders") (subpath "/Volumes"))'
  # the names of the folders above this one, not what is in them
  P="$REPO"
  while [ "$P" != "/" ]; do P="$(dirname "$P")"; echo "(allow file-read-metadata (literal \"$P\"))"; done
  P="${POMINIS_ALSO:-/}"
  while [ "$P" != "/" ]; do P="$(dirname "$P")"; echo "(allow file-read-metadata (literal \"$P\"))"; done
  echo '(allow file-read-metadata (literal "/private/tmp") (literal "/private/var/folders"))'
  echo "(allow file-read* file-write* process-exec (subpath \"$REPO\"))"
  echo "(deny file-write* (subpath \"$REPO/.git\"))"
  for ONE in ${LOGS[@]+"${LOGS[@]}"}; do [ -z "$ONE" ] || echo "(allow file-read-metadata (literal \"$ONE\"))"; done
  for ONE in ${OPEN[@]+"${OPEN[@]}"}; do
    P="$ONE"; while [ "$P" != "/" ]; do P="$(dirname "$P")"; echo "(allow file-read-metadata (literal \"$P\"))"; done
    echo "(allow file-read* process-exec (subpath \"$ONE\"))"
  done
  PACKAGES="$(cd "$REPO/node_modules/.pnpm" 2>/dev/null && pwd -P)"
  case "$PACKAGES" in ""|"$REPO"/*) ;; *)
    P="$PACKAGES"; while [ "$P" != "/" ]; do P="$(dirname "$P")"; echo "(allow file-read-metadata (literal \"$P\"))"; done
    echo "(allow file-read* process-exec (subpath \"$PACKAGES\"))";; esac
  [ -z "$POMINIS_ALSO" ] || echo "(allow file-read* file-write* process-exec (subpath \"$POMINIS_ALSO\"))"
  echo '(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name "com.apple.securityd.xpc") (global-name "com.apple.pasteboard.1"))'
  if [ "$MODE" != install ]; then
    echo '(deny network-outbound)'
    echo '(allow network-outbound (remote ip "localhost:*") (literal "/private/var/run/mDNSResponder"))'
    echo "(allow network-outbound (subpath \"$REPO\"))"
  fi
  [ -z "$POMINIS_RULES" ] || echo "$POMINIS_RULES" # more of them, for the app as it is made and tried
  echo '(deny network-inbound)'
  echo '(allow network-inbound (local ip "localhost:*"))'
  echo "(allow network-inbound network-bind (subpath \"$REPO\"))" # a program's socket in here, as Electron has one
}
cd "$REPO"
FENCE=(); [ "$(uname)" != Darwin ] || FENCE=(sandbox-exec -p "$(profile)")
exec env -i HOME="$BOX/home" TMPDIR="$BOX/tmp" LANG=en_US.UTF-8 PATH="${POMINIS_BIN:+$POMINIS_BIN:}$BOX/bin:$USUAL" \
  XDG_CACHE_HOME="$BOX/home/.cache" PNPM_HOME="$BOX/home/pnpm" npm_config_store_dir="$BOX/pnpm-store" npm_config_cache="$BOX/npm-cache" \
  ELECTRON_SKIP_BINARY_DOWNLOAD=1 PLAYWRIGHT_BROWSERS_PATH="${POMINIS_ALSO:-$BOX}/browsers" COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=1 DO_NOT_TRACK=1 \
  OPENFILM_HOME="$BOX/data/home" OPENFILM_LIBRARY="$BOX/data/projects" OPENFILM_EXPORTS="$BOX/data/exports" OPENFILM_SHARED_HOME="$BOX/data/shared" OPENFILM_SKILLS="$BOX/data/skills" POMINIS_TRASH="$BOX/data/trash" \
  POMINIS_BOXED=1 OPENFILM_NO_UPDATE_CHECK=1 OPENFILM_NO_BROWSER=1 OPENFILM_STUDIO_WORKER=1 NODE_OPTIONS="${NODE_OPTIONS:-}" \
  OPENFILM_STUDIO_PORT="${POMINIS_PORT:-4899}" ${POMINIS_SERVICE:+POMINIS_SERVICE=$POMINIS_SERVICE} ${POMINIS_COMMUNITY:+POMINIS_COMMUNITY=$POMINIS_COMMUNITY} ${POMINIS_SITE:+POMINIS_SITE=$POMINIS_SITE} ${POMINIS_UPDATES:+POMINIS_UPDATES=$POMINIS_UPDATES} ${POMINIS_SAMPLE:+POMINIS_SAMPLE=$POMINIS_SAMPLE} ${POMINIS_ENV:-} \
  ${FENCE[@]+"${FENCE[@]}"} "$@"
