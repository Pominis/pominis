#!/bin/bash
# pominis/dev/test.sh [form|types|rights|secrets|rules|box|cut|orders|pictures|sound|library|alone|shots|whole|kept|back|kit]...   our tests, in parts that take less than a minute each (rules: a few seconds); without a word all of them
set -e
cd "$(dirname "$0")/../.."
M=pominis/money/test
for PART in "${@:-form types rights secrets rules box cut orders pictures sound library alone shots whole kept back kit}"; do for ONE in $PART; do
  case "$ONE" in
    form) echo "== form"; pominis/dev/format.sh --check; continue;; # our code is in its one form
    types) echo "== types"; pominis/dev/sandbox.sh run node pominis/dev/types.mjs < /dev/null 2>&1 | cat; [ "${PIPESTATUS[0]}" = 0 ]; continue;; # our pages by their types (half a minute)
    rights) echo "== rights"; node pominis/dev/rights.mjs; continue;; # whose every file is, and the licences of the packages
    secrets) echo "== secrets"; node pominis/dev/secrets.mjs; continue;; # no key, no token, nobody's home folder
    rules) FILES="plugins/story/test/*.test.mjs pominis/web/test/*.test.mjs pominis/app/test/*.test.mjs $M/prices.test.mjs $M/listen.test.mjs $M/till.test.mjs $M/queue.test.mjs $M/sums.test.mjs $M/former.test.mjs $M/room.test.mjs $M/sent.test.mjs"; pominis/dev/sandbox.sh run node pominis/dev/ours.mjs < /dev/null | cat;;
    box) echo "== box"; node pominis/dev/ours.mjs; H="$PWD/.dev/box/tmp/home"; mkdir -p "$H" # the box around our assistant's commands is the system's sandbox, and none stands in another: outside of ours, with an empty home and nothing of this person's surroundings
      env -i HOME="$H" TMPDIR="$H" LANG=en_US.UTF-8 PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$(dirname "$(node -p process.execPath)")" node --test --test-timeout=100000 pominis/web/test/box.test.mjs < /dev/null 2>&1 | cat; [ "${PIPESTATUS[0]}" = 0 ]; continue;;
    cut) FILES="plugins/story/test/cut/*.test.mjs";; # what somebody does in Cut and a story that goes on
    orders) FILES="$M/money.test.mjs $M/account.test.mjs $M/trial.test.mjs";;
    pictures) FILES="$M/story.test.mjs $M/faces.test.mjs";;
    whole) FILES="$M/whole.test.mjs";;
    sound) FILES="$M/sound.test.mjs $M/lost.test.mjs $M/voices.test.mjs";;
    kept) FILES="$M/kept.test.mjs";;
    back) FILES="$M/back.test.mjs";; # what an assistant has changed is taken back
    library) FILES="$M/library.test.mjs";;
    alone) FILES="$M/alone.test.mjs";;
    shots) FILES="$M/shots.test.mjs";; # a clip goes to its line
    kit) FILES="story-kit/test/*.test.mjs"; pominis/dev/sandbox.sh run node story-kit/build.mjs < /dev/null 2>&1 | cat;; # what others get without the Studio, and that it is the Studio's
    *) echo "form, types, rights, secrets, rules, box, cut, orders, pictures, sound, library, alone, shots, whole, kept, back or kit"; exit 1;;
  esac
  echo "== $ONE"; pominis/dev/sandbox.sh run node --test --test-timeout=100000 $FILES < /dev/null 2>&1 | cat; [ "${PIPESTATUS[0]}" = 0 ]
done; done
