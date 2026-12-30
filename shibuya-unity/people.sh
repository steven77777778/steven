#!/bin/bash
# People (and cars) for this project: takes the data packs of the web version from the public repository at one fixed commit and converts them here.
#   bash people.sh <commit> [people] [textures] [nav] [cars]
#   bash people.sh <commit> tidy      puts small things of the city right (paint, posts, railings, large windows, bins)
#   bash people.sh <commit> train     the train on the viaduct
# Needs Python 3. numpy, scipy and Pillow go into ShibuyaWork/python, nothing is installed on the computer itself.
cd "$(dirname "$0")" || exit 1; [[ "$1" =~ ^[0-9a-f]{40}$ ]] || { echo "the full commit number is needed"; exit 2; }; at=$1; shift; d=ShibuyaWork/source; mkdir -p $d
py=ShibuyaWork/python/Scripts/python.exe; [ -f $py ] || py=ShibuyaWork/python/bin/python; [ -f $py ] || { python -m venv ShibuyaWork/python || exit 1; py=ShibuyaWork/python/Scripts/python.exe; [ -f $py ] || py=ShibuyaWork/python/bin/python; }
$py -c "import numpy, scipy, PIL" 2> /dev/null || $py -m pip install --quiet --disable-pip-version-check --only-binary :all: numpy scipy Pillow || exit 1
get() { curl -sS -f --retry 3 -o "$2.new" "https://raw.githubusercontent.com/steven77777778/steven/$at/shibuya-immersive/$1" && mv "$2.new" "$2" || { echo "failed: $1"; exit 1; }; }
if [ "$1" = tidy ]; then get tools/unity/tidy.py $d/tidy.py; sha256sum $d/tidy.py | cut -c1-16; $py -I $d/tidy.py Assets/Shibuya; exit; fi
if [ "$1" = train ]; then get tools/unity/train.py $d/train.py; sha256sum $d/train.py | cut -c1-16; $py -I $d/train.py Assets/Shibuya/Cars; exit; fi
get tools/unity/people.py $d/people.py; for f in people people_t0 people_t1 people_t2 people_t3 cars; do [ -f $d/$f.js ] || get public/data/$f.js $d/$f.js; done; [ -f $d/world.bin ] || get src/assets/world.bin $d/world.bin
sha256sum $d/people.py | cut -c1-16; $py -I $d/people.py $d $d/world.bin . "$@"
