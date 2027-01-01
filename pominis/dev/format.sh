#!/bin/bash
# pominis/dev/format.sh [--check] [file]...   puts our own code in one form (all of it, or these files), or says what is not in it (format.mjs); never OpenFilm's
cd "$(dirname "$0")/../.." || exit 1
CHECK=(); if [ "$1" = --check ]; then CHECK=(--check); shift; fi
FILES=("$@"); if [ $# = 0 ]; then while IFS= read -r ONE; do FILES+=("$ONE"); done < <(git ls-files pominis plugins/story plugins/play story-kit); fi
pominis/dev/sandbox.sh run node pominis/dev/format.mjs "${CHECK[@]}" "${FILES[@]}" < /dev/null 2>&1 | cat; exit "${PIPESTATUS[0]}"
