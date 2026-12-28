"""Packs faces, interiors and atlases into compact WebP for the bundle. The Poly Haven surface scans are packed by surfaces.py."""
import sys, os, numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
OUT, DST = sys.argv[1:3]
os.makedirs(DST, exist_ok=True)
def lin(a): return np.power(a / 255.0, 2.2)
# interiors: crop to each opening -> 8 cells 576 px
A = Image.open('art/shops-a.jpg').convert('RGB'); Bm = Image.open('art/shops-b.jpg').convert('RGB'); c = 768
crop = [(A, 0, 0, .095, 0, .912, .872), (A, 1, 0, .005, 0, .995, .90), (A, 0, 1, .085, .0, .955, .855), (A, 1, 1, .072, .025, .912, .86), (Bm, 0, 0, .088, .065, .925, .912), (Bm, 1, 0, .036, .048, .925, .905), (Bm, 0, 1, .05, .002, .955, .898), (Bm, 1, 1, .066, .012, .932, .912)]
S = 576; sheet = Image.new('RGB', (S * 4, S * 2)); avg = []
for i, (im, cx, cy, x0, y0, x1, y1) in enumerate(crop):
    t = im.crop((int((cx + x0) * c), int((cy + y0) * c), int((cx + x1) * c), int((cy + y1) * c))).resize((S, S), Image.LANCZOS); sheet.paste(t, ((i % 4) * S, (i // 4) * S)); avg.append([round(float(v), 4) for v in lin(np.asarray(t, np.float32)).mean((0, 1))])
sheet.save(f'{DST}/rooms.webp', quality=74, method=6); print('rooms', os.path.getsize(f'{DST}/rooms.webp') // 1024, 'KB', avg)
# faces: crop to a common eye line / scale
F = Image.open('art/faces.jpg').convert('RGB'); cw, ch = 384, 768; sheet = Image.new('RGB', (4 * 192, 2 * 256)); skin = []
for i in range(8):
    cx, cy = i % 4, i // 4; ex = cx * cw + 192; ey = cy * ch + (370 if cy == 0 else 337); t = F.crop((ex - 140, ey - 170, ex + 140, ey + 203)).resize((192, 256), Image.LANCZOS); sheet.paste(t, (cx * 192, cy * 256))
    a = lin(np.asarray(t, np.float32)); ck = np.concatenate([a[150:172, 52:72].reshape(-1, 3), a[150:172, 120:140].reshape(-1, 3)]); skin.append([round(float(v), 4) for v in ck.mean(0)])
sheet.save(f'{DST}/faces.webp', quality=82, method=6); sheet.save('art/_preview/faces_a.jpg'); print('faces', os.path.getsize(f'{DST}/faces.webp') // 1024, 'KB skin', skin)
Image.open(f'{OUT}/signs.png').convert('RGB').save(f'{DST}/signs.webp', quality=80, method=5); print('signs', os.path.getsize(f'{DST}/signs.webp') // 1024)
Image.open(f'{OUT}/ads.png').convert('RGB').save(f'{DST}/ads.webp', quality=78, method=5); print('ads', os.path.getsize(f'{DST}/ads.webp') // 1024)
Image.open(f'{OUT}/foliage.png').save(f'{DST}/foliage.webp', quality=78, method=6); print('foliage', os.path.getsize(f'{DST}/foliage.webp') // 1024)
