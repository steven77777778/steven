#!/bin/bash
# go2.sh sheet "<views>" cars... : build all in parallel, preview two at a time, one sheet
S=/tmp/claude-0/s/339932951451/scratchpad; o=$1; v=$2; shift 2; cd $S/build; export S v
[ -z "$NB" ] && printf '%s\n' "$@" | NUMBA_NUM_THREADS=2 OMP_NUM_THREADS=1 xargs -P 4 -I{} bash -c 'VOX=${VOX:-.016} $S/venv/bin/python $S/cars/cars.py {} > $S/out/cb_{}.log 2>&1 || { echo "== {}"; tail -4 $S/out/cb_{}.log; }'
printf '%s\n' "$@" | xargs -P 3 -I{} bash -c '$S/bl/bin/python -I $S/cars/view.py $S/out/car_{}.png "$v" $S/cars/out/{}.npz $S/cars/out/{}_w.npz 2>&1 | grep -A3 Error'
n=$(echo "$v" | tr -cd ';' | wc -c); f=""; for c in "$@"; do for i in $(seq 0 $n); do f="$f car_${c}_$i.png"; done; done; $S/venv/bin/python $S/cars/sheet.py $o $f
