# Dims the sun in a photographed sky (.hdr), because the sun of the scene is a light of its own: python sky.py in.hdr out.hdr [brightest]
import re, sys
src, out, cap = open(sys.argv[1], 'rb').read(), sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 8.0
i = src.index(b'\n\n') + 2; o = src.index(b'\n', i) + 1; h, w = map(int, re.findall(rb'\d+', src[i:o])); done = [src[:o]]; dimmed = 0
for y in range(h):
    start = o; assert src[o] == 2 and src[o + 1] == 2; o += 4; row = []
    for c in range(4):
        line = bytearray()
        while len(line) < w:
            n = src[o]
            if n > 128: line += src[o + 1:o + 2] * (n - 128); o += 2
            else: line += src[o + 1:o + 1 + n]; o += 1 + n
        row.append(line)
    r, g, b, e = row; hit = False
    if max(e) >= 128:
        for x in range(w):
            if e[x] < 128: continue
            f = 2.0 ** (e[x] - 136); light = (.2126 * r[x] + .7152 * g[x] + .0722 * b[x]) * f
            if light > cap:
                hit = True; dimmed += 1; v = [p * f * cap / light for p in (r[x], g[x], b[x])]; k = 0
                while max(v) >= 2.0 ** k: k += 1
                r[x], g[x], b[x] = (min(255, int(p * 2.0 ** (8 - k))) for p in v); e[x] = k + 128
    if not hit: done.append(src[start:o]); continue
    done.append(src[start:start + 4])
    for line in row:
        for s in range(0, w, 128): done.append(bytes([len(line[s:s + 128])]) + bytes(line[s:s + 128]))
open(out, 'wb').write(b''.join(done)); print(w, 'x', h, dimmed, 'points dimmed')
