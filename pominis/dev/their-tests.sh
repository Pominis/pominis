#!/bin/bash
# pominis/dev/their-tests.sh : OpenFilm's own tests around the lines we changed. It says only what is new: a failure that is not in
# their-tests.known (tests that count which plugins, skills and services come with OpenFilm; a fork with two more and one less fails them).
cd "$(dirname "$0")/../.."
FILES="studio/server/get-out.test.mjs studio/server/media-transfer.test.mjs studio/server/media-made.test.mjs studio/server/plugin-servers.test.mjs studio/server/zero-plugins.test.mjs studio/server/core-skills.test.mjs scripts/plugin-boundary.test.mjs src/plugins.test.mjs src/plugin-manifest.test.mjs src/skill-file.test.mjs studio/server/keys.test.mjs studio/server/providers/index.test.mjs studio/server/voice-route.test.mjs"
mkdir -p .dev; pominis/dev/sandbox.sh run /bin/sh -c "cd packages/openfilm && node --test --test-concurrency=1 --test-timeout=120000 $FILES" 2>&1 | grep -E '^✖|^ℹ (pass|fail)' | sed -E 's/ \([0-9.]+ms\)$//' | grep -v '^✖ failing tests' | sort -u > .dev/their-tests.txt
grep '^ℹ' .dev/their-tests.txt
grep '^✖' .dev/their-tests.txt | cut -c1-160 > .dev/their-failures.txt
[ "$1" = keep ] && cp .dev/their-failures.txt pominis/dev/their-tests.known
grep -vxF -f pominis/dev/their-tests.known .dev/their-failures.txt && exit 1; echo "nothing new fails"
