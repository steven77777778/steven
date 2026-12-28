#!/bin/bash
# go.sh sheet mode ids... : build + render in parallel
S=/tmp/claude-0/s/339932951451/scratchpad; o=$1; m=$2; shift 2; cd $S/ppl
[ -z "$NB" ] && { printf '%s\n' "$@" | xargs -P 4 -n $(( ($#+3)/4 )) $S/venv/bin/python build.py 2>&1 | grep -v "^[fm][0-9a-z]* {"; }
cd $S/build; h=$(( ($#+1)/2 )); a="${@:1:$h}"; b="${@:$((h+1))}"
$S/bl/bin/python -I $S/ppl/view.py $S/out/${o}_1.png $m $a >/dev/null 2>$S/out/v1.log & [ -n "$b" ] && $S/bl/bin/python -I $S/ppl/view.py $S/out/${o}_2.png $m $b >/dev/null 2>$S/out/v2.log & wait; grep -h Error $S/out/v1.log $S/out/v2.log
[ -n "$b" ] && $S/venv/bin/python -c "
from PIL import Image; a=Image.open('$S/out/${o}_1.png').convert('RGB'); b=Image.open('$S/out/${o}_2.png').convert('RGB'); o=Image.new('RGB',(max(a.width,b.width),a.height+b.height)); o.paste(a,(0,0)); o.paste(b,(0,a.height)); o.save('$S/out/$o.png')"
