#!/bin/bash
# Takes files of this project from its public repository, exactly as they were in one commit: bash get.sh <commit> <file> ...
cd "$(dirname "$0")" || exit 1; [[ "$1" =~ ^[0-9a-f]{40}$ ]] || { echo "the full commit number is needed"; exit 2; }; at=$1; shift
web() { printf %s "$1" | od -An -v -tx1 | tr -d " \n" | sed "s/../%&/g; s/%2f/\//g"; } # names with Chinese characters
for f in "$@"; do mkdir -p "$(dirname "$f")"; curl -sS -f --retry 3 -o "$f.new" "https://raw.githubusercontent.com/steven77777778/steven/$at/shibuya-unity/$(web "$f")" && mv "$f.new" "$f" && echo "$(sha256sum "$f" | cut -c1-16) $f" || { echo "failed: $f"; rm -f "$f.new"; exit 1; }; done
