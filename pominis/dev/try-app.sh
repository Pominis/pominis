#!/bin/bash
# pominis/dev/try-app.sh ["<path>/Pominis Studio.app"]   starts the built Mac app and shows nothing on the screen: a copy of it that has no sign in the Dock, told to
# keep its windows to itself (pominis/app/unseen.mjs), in the sandbox (its own home, no keychain, no question of macOS's, no network), with the stand-in
# assistant and the stand-in service. What is looked at is said line by line; pictures in .dev/try-app. Ports: 4717 to 4719 are the app's own, 4729 its page for us, 4737 and 4738 the services.
cd "$(dirname "$0")/../.." || exit 1; AT="$PWD/.dev/app"; B="$PWD/.dev/box"; H="$B/app-home"
APP="${1:-$AT/src/apps/desktop/.release/arm64/out/mac-arm64/Pominis Studio.app}"; [ -d "$APP" ] || { echo "no app at $APP (pominis/dev/app.sh mac)"; exit 1; }
for P in 4717 4718 4719 4729 4737 4738; do if /usr/bin/nc -z 127.0.0.1 "$P" 2>/dev/null; then echo "port $P is in use"; exit 1; fi; done
rm -rf "$AT/try" "$H" .dev/try-app; mkdir -p "$AT/try" "$H" "$B/tmp" .dev/try-app; cp -Rc "$APP" "$AT/try/"; TRY="$AT/try/Pominis Studio.app"
/usr/bin/plutil -replace LSUIElement -bool true "$TRY/Contents/Info.plist"; /usr/bin/codesign --force --sign - "$TRY" 2>/dev/null || { echo "BAD the copy could not be signed"; exit 1; }
mkdir -p "$H/.claude"; echo '{"email":"ada@example.invalid"}' > "$H/.claude/.credentials.json" # a person's home, with their sign-in
echo "export PATH=\"$PWD/pominis/dev/stand-in/bin:\$PATH\"" > "$H/.zprofile"
pominis/dev/sandbox.sh run node pominis/dev/stand-in/openrouter.mjs 4737 "$B/app-stand-in" > .dev/try-app/stand-in.log 2>&1 < /dev/null & S=$!
export POMINIS_ENV="OPENFILM_COMMUNITY_LIBRARY_URL=http://127.0.0.1:4738/v1 OPENROUTER_API_KEY=stand-in-key OPENFILM_OPENROUTER_URL=http://127.0.0.1:4737 ELEVENLABS_API_KEY=stand-in-key OPENFILM_ELEVENLABS_URL=http://127.0.0.1:4737 CFFIXED_USER_HOME=$H HOME=$H SHELL=/bin/zsh MAC_CHROMIUM_TMPDIR=$B/tmp POMINIS_UNSEEN=1 OPENFILM_LIBRARY= OPENFILM_EXPORTS= OPENFILM_SKILLS="
export POMINIS_RULES='(deny mach-lookup (global-name "com.apple.tccd") (global-name "com.apple.tccd.system") (global-name "com.apple.usernoted.client") (global-name-regex #"^com\.apple\.lsd\."))'
pominis/dev/sandbox.sh run "$TRY/Contents/MacOS/Pominis Studio" --no-sandbox --use-mock-keychain --remote-debugging-port=4729 > .dev/try-app/app.log 2>&1 < /dev/null & A=$!
trap 'kill "$A" "$S" 2>/dev/null; wait 2>/dev/null' EXIT
unset POMINIS_RULES; export POMINIS_ENV="POMINIS_TRY=$POMINIS_TRY" # POMINIS_TRY=short: without making a story, under a minute
pominis/dev/sandbox.sh run node pominis/dev/try-app.mjs "$H" < /dev/null 2>&1 | cat; CODE="${PIPESTATUS[0]}"
kill "$A" 2>/dev/null; for N in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do kill -0 "$A" 2>/dev/null || break; sleep 1; done; if kill -0 "$A" 2>/dev/null; then echo "BAD it does not end when it is told to"; kill -9 "$A"; CODE=1; else echo "ok  it ends when it is told to"; fi
exit "$CODE"
