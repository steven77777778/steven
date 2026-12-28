#!/bin/bash
# go.sh "<views>" cars... : build and preview
S=/tmp/claude-0/s/339932951451/scratchpad; v=$1; shift; cd $S/build
for c in "$@"; do ( [ -z "$NB" ] && VOX=${VOX:-.016} $S/venv/bin/python $S/cars/cars.py $c 2>&1 | tail -8; $S/bl/bin/python -I $S/cars/view.py $S/out/car_$c.png "$v" $S/cars/out/$c.npz $S/cars/out/${c}_w.npz 2>&1 | grep -A3 Error ) & done; wait
