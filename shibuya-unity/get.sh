#!/bin/bash
# Takes files of this project from its public repository, exactly as they were in one commit: bash get.sh <commit> <file> ...
cd "$(dirname "$0")" || exit 1; [[ "$1" =~ ^[0-9a-f]{40}$ ]] || { echo "the full commit number is needed"; exit 2; }; at=$1; shift
for f in "$@"; do mkdir -p "$(dirname "$f")"; curl -sS -f --retry 3 -o "$f.new" "https://raw.githubusercontent.com/steven77777778/steven/$at/shibuya-unity/${f// /%20}" && mv "$f.new" "$f" && echo "$(sha256sum "$f" | cut -c1-16) $f" || { echo "failed: $f"; rm -f "$f.new"; exit 1; }; done
