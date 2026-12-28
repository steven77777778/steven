"""Packs the Poly Haven surface scans (CC0) into the ground / wall layers used by src/engine/assets.ts.

usage: python tools/surfaces.py <scan dir> src/assets/surface
The scan dir holds the 2K JPGs named <asset>_{diff,nor,rough,disp,ao}.jpg ("nor" is Poly Haven's nor_gl).

WebP stores colour at half resolution and mixes the channels, so data maps packed as RGB bleed into each other: the relief of a
tiled wall used to end up in its roughness. Every data channel therefore gets a greyscale tile of its own:
  <set>_<layer>_a  albedo detail, neutral multiplier stored at .4 linear
  <set>_<layer>_n  normal x, y         (tiles stacked vertically; z is rebuilt when loading)
  <set>_<layer>_m  roughness, height, occlusion
"""
import os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

GROUND = [('asphalt_04', .5), ('rectangular_paving', .35), ('granite_tile', .4), ('concrete_pavers_02', .4)]
WALL = [('painted_concrete_02', .5), ('rectangular_facade_tiles', .4), ('long_white_tiles', .6), ('concrete_tile_facade', .3),
        ('box_profile_metal_sheet', .1), ('sakura_bark', .7), ('concrete_wall_008', .6), ('square_tiled_wall', .15)]
# size, then WebP quality of albedo / normal / material
SETS = {'ground': (GROUND, 2048, 44, 58, 40), 'wall': (WALL, 1024, 62, 72, 60)}


def pack(job):
    src, dst, group, index, name, sat, size, qa, qn, qm = job
    load = lambda kind: np.asarray(Image.open(f'{src}/{name}_{kind}.jpg').convert('RGB').resize((size, size), Image.LANCZOS))
    lin = np.power(load('diff').astype(np.float32) / 255, 2.2); grey = lin.mean(2, keepdims=True)
    detail = grey / grey.mean() * (1 - sat) + lin / lin.mean((0, 1), keepdims=True) * sat
    albedo = (np.clip(np.power(np.clip(detail * .4, 0, 1), 1 / 2.2), 0, 1) * 255 + .5).astype(np.uint8)
    nor = load('nor'); h = load('disp')[..., 0].astype(np.float32); h = ((h - h.min()) / max(1, h.max() - h.min()) * 255 + .5).astype(np.uint8)
    out = 0
    for kind, img, q in (('a', albedo, qa), ('n', np.vstack([nor[..., 0], nor[..., 1]]), qn), ('m', np.vstack([load('rough')[..., 0], h, load('ao')[..., 0]]), qm)):
        path = f'{dst}/{group}_{index}_{kind}.webp'; Image.fromarray(img).convert('RGB').save(path, quality=q, method=6); out += os.path.getsize(path)
    return f'{group}_{index} {name}: {out // 1024} KB', out


if __name__ == '__main__':
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
    jobs = [(src, dst, g, i, n, sat, *rest) for g, (names, *rest) in SETS.items() for i, (n, sat) in enumerate(names)]
    with ProcessPoolExecutor() as pool:
        total = 0
        for line, size in pool.map(pack, jobs): print(line); total += size
    print('total', total // 1024, 'KB')
