#!/bin/bash
# pominis/dev/walk.sh [zh|en|ja|ko|es] [part]...   walks the whole Studio as a person would, with stand-ins: no key, no money, no network, nothing on the screen.
# Parts: steps auto board places cut play share home export words, and the detours (detours.mjs): first second doors outline speak plugin typed rescue windows, and an editor's (detours-cut.mjs): caption clip takes, a scene that becomes a film (detours-film.mjs): film series way byhand onepicture, what a story needs to go on (detours-more.mjs): episode changed later weight subjects, the way back of what an AI changed (detours-undo.mjs): back broken whole, and what one meets first (detours-first.mjs): front fills kind hand off, and whose name one reads (detours-eye.mjs): eye, and a newer version of ours (detours-update.mjs): updates (all of them without a word). A line for each thing looked at, "ok" or "BAD"; pictures in .dev/walk.
# In ja, ko and es: steps, auto and tongue (detours-tongue.mjs); every picture is read there, too, for signs that are cut off and for words of another language.
# film, way, byhand, onepicture, changed and subjects are walked over the example of pictures and voices: POMINIS_SAMPLE="$PWD/story-kit/examples/last-train" (the one in the sources is a film already).
# And `key`, in a Studio of its own that has no assistant and no key; without a word it is walked last. `onward` (detours-onward.mjs) is walked there, too, when it is named: everything handed over to a writer that speaks too early.
# Needs the page (pominis/build.sh light). POMINIS_PORT: another port than 4840 (also used: +6, and for the stand-ins +20 and +21, or POMINIS_STAND_IN and the one after it). A browser has to lie outside ~/Desktop
# (sandbox.sh says why): POMINIS_ALSO: a folder with `browsers` in it, as Playwright keeps them.
# POMINIS_APP="<path>/Pominis Studio.app": the same with the files and the Node of the built app (app.sh), as it runs from a terminal.
# POMINIS_START=1: started by pominis/start.sh, as a person starts it. In each case the assistant has the sign-in that lies in the home folder.
cd "$(dirname "$0")/../.."
pominis/dev/sandbox.sh run node pominis/dev/ours.mjs || exit 1; STUDIO=(node .dev/ours/pominis/web/server.mjs); R="$POMINIS_APP/Contents/Resources"; [ -z "$POMINIS_APP" ] || STUDIO=("$R/runtime/node/node" "$R/app.asar.unpacked/node_modules/openfilm/pominis/app/terminal.mjs" --no-open)
RUN=(pominis/dev/sandbox.sh run "${STUDIO[@]}"); [ -z "$POMINIS_START" ] || { pominis/build.sh old; RUN=(env POMINIS_TRY=1 pominis/start.sh); }
export POMINIS_PORT="${POMINIS_PORT:-4840}" POMINIS_ALSO; S="${POMINIS_STAND_IN:-$((POMINIS_PORT + 20))}"; B="$PWD/.dev/box"
taken() { (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; } # whether something listens there
for P in "$POMINIS_PORT" $((POMINIS_PORT + 6)) "$S" $((S + 1)); do if taken "$P"; then echo "port $P is in use"; exit 1; fi; done
rm -rf .dev/walk; rm -f "$B/data/home/pominis/maker.json"; mkdir -p "$B/home/.claude" .dev/walk; echo '{"email":"ada@example.invalid"}' > "$B/home/.claude/.credentials.json"; echo "export PATH=\"$PWD/pominis/dev/stand-in/bin:\$PATH\"" > "$B/home/.zprofile"
export POMINIS_BIN="$PWD/pominis/dev/stand-in/bin"
pominis/dev/sandbox.sh run node pominis/dev/stand-in/openrouter.mjs "$S" .dev/box/data/stand-in > .dev/walk/stand-in.log 2>&1 < /dev/null & A=$!
HAS="POMINIS_AGENTS=claude OPENROUTER_API_KEY=stand-in-key ELEVENLABS_API_KEY=stand-in-key"
case " $* " in *" key "*|*" onward "*) rm -rf "$B/data/no-key" "$B/data/no-key-stories"; HAS="POMINIS_AGENTS=byok POMINIS_HOME=$B/data/no-key OPENFILM_HOME=$B/data/no-key OPENFILM_SHARED_HOME=$B/data/no-key OPENFILM_LIBRARY=$B/data/no-key-stories";; esac
POMINIS_ENV="$HAS OPENFILM_COMMUNITY_LIBRARY_URL=http://127.0.0.1:$((S + 1))/v1 OPENFILM_OPENROUTER_URL=http://127.0.0.1:$S OPENFILM_ELEVENLABS_URL=http://127.0.0.1:$S" \
  "${RUN[@]}" > .dev/walk/studio.log 2>&1 < /dev/null & C=$!
trap 'kill "$A" "$C" 2>/dev/null; wait 2>/dev/null' EXIT
for N in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25; do grep -q 'open?ticket' .dev/walk/studio.log && break; sleep 1; done
grep -q 'open?ticket' .dev/walk/studio.log || { echo "BAD the Studio does not start"; tail -20 .dev/walk/studio.log; exit 1; }
POMINIS_ENV="POMINIS_STAND_IN=$S" pominis/dev/sandbox.sh run node pominis/dev/walk.mjs "$@" < /dev/null; BAD=$?
case "$*" in ""|zh|en) kill "$A" "$C" 2>/dev/null; wait 2>/dev/null; trap - EXIT; WAS="$BAD"; mkdir -p .dev/walked; cp -R .dev/walk/. .dev/walked/; "$0" "${1:-zh}" key; BAD=$?; cp -R .dev/walked/. .dev/walk/; rm -rf .dev/walked; [ "$WAS" = 0 ] || BAD="$WAS";; esac
exit "$BAD"
