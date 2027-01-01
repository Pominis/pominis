#!/bin/bash
# Pominis Studio in one line, for people who like a terminal (a Mac):   curl -fsSL <address>/install.sh | bash
# Fetches the same release as the app, compares its checksum, puts it in ~/.pominis-studio/app and starts the Studio in the browser; afterwards:
# pominis-studio. The same line again takes a newer version. Away again: delete ~/.pominis-studio/app and ~/.pominis-studio/bin.
#   POMINIS_FROM=<https address or folder>   where the release lies (a folder: for trying)
#   bash -s -- --no-open                     says the address and opens no browser;  --no-start: puts it there only
set -e
main() {
  FROM="${POMINIS_FROM:-@@DOWNLOADS@@}"; OWN="${POMINIS_HOME:-$HOME/.pominis-studio}"; APPS="$OWN/app"; START=yes; [ "$1" != --no-start ] || START=
  stop() { echo "Pominis Studio: $1" >&2; exit 1; }
  [ "$(uname -s)" = Darwin ] || stop "this line is for a Mac. For Windows and Linux there is an installer: https://pominis.com"
  ARCH=x64; if [ "$(uname -m)" = arm64 ] || [ "$(/usr/sbin/sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ]; then ARCH=arm64; fi
  case "$FROM" in https://*|/*) ;; *) stop "no address to fetch it from (POMINIS_FROM)";; esac
  get() { case "$FROM" in https://*) curl -fL --proto '=https' --proto-redir '=https' --retry 2 $3 -o "$2" "$FROM/$1";; *) cp "$FROM/$1" "$2";; esac || stop "could not fetch $1"; }
  WORK="$(mktemp -d "${TMPDIR:-/tmp}/pominis.XXXXXX")"; trap 'rm -rf "$WORK"' EXIT
  get SHA256SUMS "$WORK/sums" -sS; LINE="$(grep -E "^[0-9a-f]{64}  Pominis-Studio-[0-9A-Za-z.-]+-$ARCH-mac\.zip$" "$WORK/sums" | tail -1)"; [ -n "$LINE" ] || stop "there is none for this kind of Mac ($ARCH) at $FROM"
  SUM="${LINE%% *}"; FILE="${LINE##* }"; VERSION="${FILE#Pominis-Studio-}"; VERSION="${VERSION%-$ARCH-mac.zip}"
  if [ "$(cat "$APPS/$VERSION/.sum" 2>/dev/null)" = "$SUM" ]; then echo "Pominis Studio $VERSION is here already."
  else
    [ "$(df -Pk "$HOME" | awk 'NR == 2 { print int($4 / 1024) }')" -gt 2500 ] || stop "it needs 2.5 GB of free disk while it is put in place"
    echo "Pominis Studio $VERSION ($ARCH)"; get "$FILE" "$WORK/$FILE" --progress-bar
    [ "$(/usr/bin/shasum -a 256 "$WORK/$FILE" | cut -d' ' -f1)" = "$SUM" ] || stop "$FILE is not the file its release names; nothing was changed. Try again."
    mkdir -p "$APPS"; rm -rf "$APPS/$VERSION.part" "$APPS/$VERSION"; /usr/bin/ditto -x -k "$WORK/$FILE" "$APPS/$VERSION.part"; rm -f "$WORK/$FILE"; echo "$SUM" > "$APPS/$VERSION.part/.sum"; mv "$APPS/$VERSION.part" "$APPS/$VERSION"
  fi
  ln -sfn "$VERSION" "$APPS/now"; find "$APPS" -mindepth 1 -maxdepth 1 -type d ! -name "$VERSION" -exec rm -rf {} + # an older one
  mkdir -p "$OWN/bin"; RUN="$OWN/bin/pominis-studio"
  printf '#!/bin/sh\nR="%s/now/Pominis Studio.app/Contents/Resources"\nexec "$R/runtime/node/node" --disable-sigusr1 "$R/app.asar.unpacked/node_modules/openfilm/pominis/app/terminal.mjs" "$@"\n' "$APPS" > "$RUN"; chmod 755 "$RUN"
  case ":$PATH:" in *":$HOME/.local/bin:"*) mkdir -p "$HOME/.local/bin"; ln -sf "$RUN" "$HOME/.local/bin/pominis-studio"; echo "Next time: pominis-studio";;
    *) echo "Next time: $RUN"; echo "(or once: echo 'export PATH=\"$OWN/bin:\$PATH\"' >> ~/.zshrc, then in a new window: pominis-studio)";; esac
  [ -n "$START" ] || exit 0; trap - EXIT; rm -rf "$WORK"
  if [ -t 1 ] && [ -r /dev/tty ]; then exec "$RUN" "$@" < /dev/tty; else exec "$RUN" "$@" < /dev/null; fi
}
main "$@" # the last line: a file that came only half does nothing
