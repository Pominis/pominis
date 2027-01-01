#!/bin/bash
# pominis setup, or pominis/dev/first.sh   the first start on a new computer: looks whether everything is there, fetches the packages (in the sandbox, no
# install script of theirs runs), and starts the Studio (pominis/start.sh, which builds the page). Later pominis/start.sh is enough.
#   pominis/dev/first.sh ready   the same without starting
cd "$(dirname "$0")/../.." || exit 1
no() { echo "$1"; MISSING=1; }
case "$(uname)" in Darwin|Linux) ;;
  *) echo "The Studio starts on a Mac or Linux; on Windows only under WSL, untried. story-kit/ runs everywhere: see story-kit/README.md"; exit 1;; esac
VERSION="$(node -p 'const [a, b] = process.versions.node.split(".").map(Number); a > 22 || (a === 22 && b >= 18) ? "" : process.version' 2>/dev/null)" || no "Missing: Node.js 22.18 or newer. https://nodejs.org, or: brew install node"
[ -z "$VERSION" ] || no "Node.js is $VERSION, it has to be 22.18 or newer."
command -v pnpm > /dev/null || no "Missing: pnpm: npm install -g pnpm; or: brew install pnpm"
command -v ffmpeg > /dev/null && command -v ffprobe > /dev/null || no "Missing: ffmpeg. https://ffmpeg.org, or: brew install ffmpeg"
[ -z "$MISSING" ] || exit 1
FREE="$(df -k . | awk 'NR==2 {print int($4 / 1048576)}')"; [ "$FREE" -ge 6 ] || { echo "$FREE GB of disk are free; packages and page need about 4, and macOS some for itself: 6."; exit 1; }
if [ ! -d node_modules/.pnpm ]; then echo "Fetching the packages (a minute or less, 2 GB on the disk) …"; pominis/dev/sandbox.sh install pnpm install --frozen-lockfile --ignore-scripts || exit 1; fi
FOUND=""; for ONE in claude codex kimi qwen; do command -v "$ONE" > /dev/null && FOUND="$FOUND$ONE "; done
if [ -n "$FOUND" ]; then echo "Assistants on this computer: $FOUND(they work with the sign-in they have)"
else echo "No assistant found on this computer. To have stories written, install Claude Code (https://claude.com/claude-code) or Codex, or connect a key or a model of your own in Settings. By hand, and with the examples, everything works without."; fi
P="$(command -v pominis > /dev/null && echo pominis || echo "node pominis/cli.mjs")"; [ "$1" = ready ] && { [ -n "$POMINIS_GOES_ON" ] || echo "Ready: $P start, or $P demo to look without any account."; exit 0; }
echo "Starting. The first time the page is built, which takes a minute …"
exec pominis/start.sh
