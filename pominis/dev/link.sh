#!/bin/bash
# pominis/dev/link.sh       in a working tree beside the main one: links the main tree's packages (a second, no download, 1 MB). It stops when
#                           this tree's lock file asks for packages the main tree has not got; then:
# pominis/dev/link.sh own   packages of its own: the main tree's and its store as copies that share their room on the disk (macOS; half a minute,
#                           0.4 GB), then pnpm fetches what is new and nothing else, and compares it with the checksums of this lock file
set -e
cd "$(dirname "$0")/../.."; HERE="$(pwd -P)"
MAIN="$(cd "$(git rev-parse --git-common-dir)/.." && pwd -P)"
[ "$MAIN" != "$HERE" ] || { echo "this is the main tree"; exit 1; }
if [ "$1" = own ]; then
  [ ! -e node_modules ] || { echo "there are packages here already"; exit 1; }
  mkdir -p .dev/box; cp -c -R "$MAIN/node_modules" node_modules; cp -c -R "$MAIN/.dev/box/pnpm-store" .dev/box/pnpm-store
  sed -i '' "s#^storeDir: .*#storeDir: $HERE/.dev/box/pnpm-store/v3#" node_modules/.modules.yaml
  exec pominis/dev/sandbox.sh install pnpm install --frozen-lockfile --ignore-scripts --prefer-offline < /dev/null
fi
packages() { sed -n '/^packages:/,$p' "$1"; } # versions and checksums, without the list of workspace folders
[ "$(packages pnpm-lock.yaml | shasum)" = "$(packages "$MAIN/node_modules/.pnpm/lock.yaml" | shasum)" ] || [ "$(packages pnpm-lock.yaml | shasum)" = "$(packages "$MAIN/pnpm-lock.yaml" | shasum)" ] || { echo "other packages than in $MAIN: pominis/dev/link.sh own"; exit 1; }
mkdir -p node_modules/.vite-temp; [ -e node_modules/.pnpm ] || ln -s "$MAIN/node_modules/.pnpm" node_modules/.pnpm
(cd "$MAIN" && find . -maxdepth 4 -name node_modules -type d -not -path './node_modules/*' -not -path './.dev/*' -prune) | while read -r AT; do
  [ -f "$(dirname "$AT")/package.json" ] && [ ! -e "$AT" ] || continue; cp -RP "$MAIN/$AT" "$AT"; done
cp -RP "$MAIN/node_modules/.bin" node_modules/ 2>/dev/null || true
echo "linked to $MAIN"
