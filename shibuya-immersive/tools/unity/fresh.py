"""Pictures for food in the convenience stores and for the backs of shelves: python fresh.py <folder with fonts> <output folder>
T_ShopFresh_BC.jpg: 12 rice balls (4 x 3 of 512 x 384), 8 sandwiches (4 x 2 of 512 x 320), 16 labels of lunch boxes (8 x 2 of 256 x 128). T_ShopPoster_BC.jpg: 6 posters (3 x 2). T_ShopHeader_BC.jpg: 8 signs for the tops of shelves (1024 x 128 each).
Everything is drawn here, names and prices are invented. Fonts: Google Fonts (OFL)."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates
FONTS, OUT = sys.argv[1:3]; rng = np.random.default_rng(11); Z = 2 # drawn at twice the size
F = lambda n, s: ImageFont.truetype(os.path.join(FONTS, n), int(s * Z)); DELA, ROUND, MIN, YUSEI, POTTA = 'DelaGothicOne-Regular.ttf', 'MPLUSRounded1c-ExtraBold.ttf', 'ShipporiMincho-ExtraBold.ttf', 'YuseiMagic-Regular.ttf', 'PottaOne-Regular.ttf'
def noise(h, w, sy, sx=None): n = gaussian_filter(rng.standard_normal((h, w)), (sy, sx or sy), mode='wrap'); return n / (n.std() + 1e-9)
def img(a): return Image.fromarray(np.clip(a, 0, 255).astype('u1'))
def text(d, at, s, font, size, fill, anchor='mm', fit=None, edge=None):
    f = F(font, size); w = d.textlength(s, font=f) / Z
    if fit and w > fit: f = F(font, size * fit / w)
    d.text((at[0] * Z, at[1] * Z), s, font=f, fill=fill, anchor=anchor, **(dict(stroke_width=int(edge[1] * Z), stroke_fill=edge[0]) if edge else {}))
def film(a, lines, strong=1.):
    """clear foil: soft folds that catch the light"""
    h, w = a.shape[:2]; g = np.zeros((h, w))
    for _ in range(lines):
        im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); x, y = rng.uniform(0, w), rng.uniform(0, h); t = rng.uniform(0, np.pi); l = rng.uniform(.1, .4) * w; b = rng.uniform(-.3, .3); p = [(x + np.cos(t + b * s) * l * s, y + np.sin(t + b * s) * l * s) for s in np.linspace(-.5, .5, 9)]; d.line(p, fill=int(rng.uniform(60, 200)), width=int(rng.uniform(1, 3) * Z)); g += gaussian_filter(np.asarray(im, 'f8'), rng.uniform(.8, 2.5) * Z)
    return a + (g * .55 * strong)[..., None] + (np.maximum(0, noise(h, w, 40 * Z)) * 7 * strong)[..., None]

def grains(h, w, base, tint=(255, 253, 246), dark=(214, 204, 184), size=6.):
    """boiled rice"""
    im = Image.new('RGB', (w, h), base); d = ImageDraw.Draw(im)
    for _ in range(int(w * h / (size * Z) ** 2 * 1.9)):
        x, y, t = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(0, np.pi); l, r = size * Z * rng.uniform(.8, 1.15), size * Z * .36; c, s = np.cos(t), np.sin(t); k = rng.uniform(.93, 1.)
        for o, col in ((1.6 * Z * .5, dark), (0, tuple(int(v * k) for v in tint))): d.line([(x - c * l / 2 + o, y - s * l / 2 + o), (x + c * l / 2 + o, y + s * l / 2 + o)], fill=col, width=int(r * 2)); [d.ellipse((x + e * c * l / 2 + o - r, y + e * s * l / 2 + o - r, x + e * c * l / 2 + o + r, y + e * s * l / 2 + o + r), fill=col) for e in (-1, 1)]
    return np.asarray(im.filter(ImageFilter.GaussianBlur(.6 * Z)), 'f8')

RICE = [('紅しゃけ', '手巻', (232, 92, 56), (238, 132, 96), 138), ('ツナマヨ', '手巻', (28, 86, 168), (226, 200, 160), 128), ('明太子', '手巻', (206, 30, 60), (232, 82, 84), 158), ('日高昆布', '手巻', (46, 98, 58), (52, 44, 30), 128), ('紀州梅', '手巻', (190, 40, 92), (198, 44, 66), 138), ('おかか', '手巻', (150, 92, 40), (166, 110, 62), 128),
        ('いくら', '手巻', (196, 150, 44), (240, 96, 24), 218), ('赤飯', 'もち米', (150, 34, 44), None, 148), ('鶏五目', '炊き込み', (206, 124, 34), None, 148), ('焼たらこ', '手巻', (226, 96, 118), (238, 160, 150), 158), ('わかめ', '混ぜごはん', (24, 128, 106), None, 118), ('海老マヨ', '手巻', (236, 110, 44), (246, 176, 140), 148)]
def rice(k):
    name, sort, tone, inside, price = RICE[k]; w, h = 512 * Z, 384 * Z; y, x = np.mgrid[:h, :w]
    if inside: a = np.array([20, 26, 21.]) + noise(h, w, 1.1 * Z, 3.2 * Z)[..., None] * np.array([3, 4, 3]) + noise(h, w, 14 * Z)[..., None] * np.array([3.5, 5, 3.5]) # seaweed
    else:
        a = grains(h, w, (232, 222, 200), **({7: dict(tint=(196, 122, 116), dark=(140, 74, 74)), 8: dict(tint=(226, 186, 128), dark=(168, 122, 70)), 10: {}}[k])); im = img(a); d = ImageDraw.Draw(im)
        for _ in range(230): # beans, vegetables or seaweed in it
            c = {7: [(92, 26, 34)], 8: [(222, 108, 36), (120, 82, 50), (176, 142, 96)], 10: [(26, 84, 52), (38, 104, 66), (232, 120, 90)]}[k]; px, py = rng.uniform(0, w), rng.uniform(0, h); t = rng.uniform(0, 3.14); l = rng.uniform(4, 11) * Z; d.line([(px, py), (px + np.cos(t) * l, py + np.sin(t) * l)], fill=c[rng.integers(len(c))], width=int(rng.uniform(4, 7) * Z))
        a = np.asarray(im.filter(ImageFilter.GaussianBlur(.5 * Z)), 'f8')
    im = img(film(a, 9, .6)); d = ImageDraw.Draw(im); T = np.array(tone)
    # the printed strip over the front: narrow at the top, wide below
    strip = [(212, 0), (300, 0), (366, 384), (146, 384)]; m = Image.new('L', (w, h)); ImageDraw.Draw(m).polygon([(px * Z, py * Z) for px, py in strip], fill=255); shade = 1.08 - .3 * y / h; im.paste(img(T * shade[..., None]), (0, 0), m); d = ImageDraw.Draw(im)
    for l in ((212, 0, 146, 384), (300, 0, 366, 384)): d.line([v * Z for v in l], fill=(250, 240, 214), width=3 * Z)
    d.line([256 * Z, 0, 256 * Z, 92 * Z], fill=(250, 246, 236), width=2 * Z); d.ellipse([v * Z for v in (243, 34, 269, 60)], fill=(255, 255, 255)); text(d, (256, 47), '1', ROUND, 19, tuple(tone)); text(d, (256, 104), sort, ROUND, 19, (255, 246, 214), fit=88)
    d.rounded_rectangle([v * Z for v in (150, 128, 362, 206)], 10 * Z, fill=(253, 250, 240)); text(d, (256, 167), name, DELA if k % 3 else POTTA, 58, (24, 22, 20), fit=196)
    if inside: # the filling
        g = Image.new('L', (w, h)); q = ImageDraw.Draw(g); q.ellipse([v * Z for v in (178, 216, 334, 302)], fill=255); g = g.filter(ImageFilter.GaussianBlur(1.2 * Z)); b = grains(h, w, (236, 228, 208)); n = noise(h, w, 5 * Z); blob = np.exp(-(((x / Z - 256) / 52.) ** 2 + ((y / Z - 256) / 27.) ** 2) ** 2) + n * .10 > .42; b[blob] = (np.array(inside) * (1 + noise(h, w, 2.4 * Z) * .13)[..., None])[blob]; im.paste(img(b), (0, 0), g); d = ImageDraw.Draw(im)
    else: text(d, (256, 252), {7: 'ごま塩', 8: 'だし香る', 10: '国産米'}[k], MIN, 44, (255, 246, 220), fit=180)
    d.rectangle([0, 318 * Z, w, h], fill=(250, 247, 238)); d.rectangle([0, 318 * Z, w, 322 * Z], fill=tuple(tone)); text(d, (228, 344), str(price), DELA, 38, (200, 24, 30)); text(d, (296, 349), '円', ROUND, 20, (200, 24, 30)); text(d, (72, 346), '国産米使用', ROUND, 17, (70, 60, 50), fit=118); text(d, (420, 346), f'税込{int(price * 1.08)}円', ROUND, 17, (70, 60, 50))
    a = np.asarray(im, 'f8').copy(); c = int(.24 * h), int(.2 * w) # the corner of the picture that the narrow sides show
    if inside: a[:c[0], :c[1]] = np.array([20, 26, 21.]) + noise(c[0], c[1], 1.2 * Z, 3 * Z)[..., None] * 3.5
    a[:c[0], int(c[1] * .42):int(c[1] * .58)] = T * .95
    return film(a, 5, .5)

def bread(h, w):
    a = np.array([247, 236, 214.]) + noise(h, w, 1.3 * Z)[..., None] * np.array([2.5, 3.5, 5]) + noise(h, w, 7 * Z)[..., None] * np.array([2, 3, 4]); holes = np.maximum(0, noise(h, w, 1.5 * Z, 2.3 * Z) - 1.35); return a - holes[..., None] * np.array([20, 27, 38])
def band(a, y0, y1, colour, rough=2.5, wave=14, blur=.8, speck=.05, alpha=None):
    """one layer between y0 and y1 (pixels of the picture) with an uneven edge and a little shadow under it"""
    h, w = a.shape[:2]; y = np.mgrid[:h, :w][0]; e0 = y0 * Z + gaussian_filter(rng.standard_normal(w), wave * Z, mode='wrap') * np.sqrt(wave * Z) * rough * Z * 1.8; e1 = y1 * Z + gaussian_filter(rng.standard_normal(w), wave * Z, mode='wrap') * np.sqrt(wave * Z) * rough * Z * 1.8
    m = np.clip(np.minimum(y - e0, e1 - y) / (blur * Z) + .5, 0, 1)[..., None]; s = np.exp(-np.clip(y - e1, 0, None) / (3. * Z)) * (y >= e1); a = a * (1 - .28 * s)[..., None]; c = np.array(colour, 'f8') if np.ndim(colour) == 1 else colour; t = np.clip((y - e0) / np.maximum(e1 - e0, 1), 0, 1); c = c * (1.06 - .22 * t + noise(h, w, 2.2 * Z, 5 * Z) * speck)[..., None]; return a * (1 - m) + c * m
def bits(a, y0, y1, n, colours, size, flat=.7, blur=.6):
    im = img(a); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = rng.uniform(0, a.shape[1]), rng.uniform(y0, y1) * Z; r = size * Z * rng.uniform(.6, 1.3); c = np.array(colours[rng.integers(len(colours))]) * rng.uniform(.9, 1.04); d.ellipse((x - r, y - r * flat + Z, x + r, y + r * flat + Z), fill=tuple(int(min(255, v * .78)) for v in c)); d.ellipse((x - r, y - r * flat, x + r, y + r * flat), fill=tuple(int(min(255, v)) for v in c))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(blur * Z)), 'f8')
def lettuce(a, y0, y1):
    for j in range(3): t = y0 + (y1 - y0) * j / 3; a = band(a, t, t + (y1 - y0) / 2.4, [(126, 176, 62), (168, 204, 96), (98, 152, 50)][j], 4.5, 5, .7, .12)
    return a
def filling(a, kind, y, h):
    e = y + h
    if kind == 'egg': return bits(bits(band(a, y, e, (249, 214, 96), 2.5), y + 4, e - 4, 260, [(255, 250, 238), (255, 246, 228), (253, 226, 120)], 5.5), y + 5, e - 5, 160, [(244, 190, 58), (252, 222, 110)], 3)
    if kind == 'ham':
        a = lettuce(a, y, y + h * .42)
        for j in range(4): a = band(a, y + h * (.40 + j * .15), y + h * (.53 + j * .15), (240, 158, 150) if j % 2 else (246, 178, 168), 1.6, 20)
        return a
    if kind == 'tuna': a = bits(band(a, y, y + h * .7, (226, 200, 166), 2.5), y + 5, y + h * .66, 330, [(232, 208, 176), (206, 174, 138), (246, 232, 210)], 4.5, .55); return band(band(a, y + h * .7, e, (92, 142, 60), 1.2, 30), y + h * .74, e - 2, (204, 224, 160), 1., 30)
    if kind == 'cutlet': a = band(a, y, y + h * .24, (184, 212, 130), 3, 5, .7, .2); a = band(a, y + h * .2, e, (176, 104, 42), 2.4, 6, .8, .2); a = band(a, y + h * .32, e - h * .13, (232, 208, 184), 1.8, 24, 1.2, .07); return band(a, y + h * .18, y + h * .26, (74, 34, 16), 1.6, 10)
    if kind == 'blt': a = lettuce(a, y, y + h * .38); a = band(a, y + h * .34, y + h * .7, (206, 46, 34), 1.5, 26, .8, .1); a = bits(a, y + h * .42, y + h * .62, 60, [(238, 150, 96), (226, 88, 60)], 3.6); a = band(a, y + h * .68, y + h * .84, (150, 60, 44), 2.4, 9, .7, .18); return band(a, y + h * .82, e, (222, 146, 118), 2.4, 9, .7, .15)
    if kind == 'fruit':
        a = band(a, y, e, (254, 250, 242), 1.5, 30, 1., .01); im = img(a); d = ImageDraw.Draw(im)
        for j, x in enumerate(np.linspace(40, 474, 7)):
            c, i = [((212, 28, 40), (252, 190, 178)), ((110, 160, 40), (220, 232, 150)), ((248, 150, 30), (255, 206, 110))][(0, 1, 0, 2, 0, 1, 0)[j]]; r = h * .4; cy = y + h / 2
            for f, col in ((1, c), (.62, i), (.3, c if j % 2 == 0 else (250, 246, 214))): d.ellipse([v * Z for v in (x - r * 1.05 * f, cy - r * f, x + r * 1.05 * f, cy + r * f)], fill=col)
        return np.asarray(im.filter(ImageFilter.GaussianBlur(1.1 * Z)), 'f8')
    if kind == 'shrimp': a = lettuce(a, y, y + h * .4); a = band(a, y + h * .36, e, (250, 226, 196), 2, 14); return bits(a, y + h * .46, e - 6, 46, [(244, 150, 112), (250, 196, 170), (252, 220, 200)], 10, .75, 1.)
    a = lettuce(a, y, y + h * .4); a = band(a, y + h * .36, e, (238, 214, 184), 2, 12, .8, .07); return bits(a, y + h * .45, e - 5, 120, [(246, 228, 204), (224, 192, 154)], 7, .5)
BREAD = [('ミックスサンド', ('egg', 'ham'), (214, 40, 44), 298), ('たまごサンド', ('egg', 'egg'), (244, 170, 20), 248), ('ツナ＆ハム', ('tuna', 'ham'), (30, 96, 176), 278), ('ロースカツサンド', ('cutlet', 'cutlet'), (120, 50, 24), 368), ('ＢＬＴサンド', ('blt', 'blt'), (40, 128, 60), 338), ('フルーツサンド', ('fruit', 'fruit'), (232, 84, 128), 348), ('海老とレタス', ('shrimp', 'shrimp'), (236, 104, 50), 328), ('チキンサラダ', ('chicken', 'egg'), (96, 150, 40), 288)]
def sandwich(k):
    name, two, tone, price = BREAD[k]; w, h = 512 * Z, 320 * Z; a = bread(h, w)
    for j, kind in enumerate(two): top = 6 + j * 156; a = filling(a, kind, top + 40, 72)
    y = np.mgrid[:h, :w][0] / Z; a *= (1 - .55 * np.exp(-((y - 159) / 2.6) ** 2))[..., None] # between the two halves
    im = img(film(a, 14, .9)); d = ImageDraw.Draw(im); box = (292, 214, 500, 308); s = Image.new('L', (w, h)); ImageDraw.Draw(s).rounded_rectangle([v * Z + 3 * Z for v in box], 8 * Z, fill=90); im.paste((30, 24, 20), (0, 0), s.filter(ImageFilter.GaussianBlur(3 * Z))); d = ImageDraw.Draw(im)
    d.rounded_rectangle([v * Z for v in box], 8 * Z, fill=(253, 251, 245)); d.rounded_rectangle([v * Z for v in (292, 214, 500, 258)], 8 * Z, fill=tone); d.rectangle([v * Z for v in (292, 248, 500, 258)], fill=tone); text(d, (396, 236), name, ROUND, 31, (255, 255, 255), fit=194); text(d, (346, 284), str(price), DELA, 35, (200, 24, 30)); text(d, (393, 289), '円', ROUND, 18, (200, 24, 30))
    x = 420.
    while x < 488: b = rng.choice([1.4, 2.2, 3.2]); d.rectangle([v * Z for v in (x, 267, x + b, 300)], fill=(20, 20, 20)); x += b + rng.choice([1.6, 2.4])
    return film(np.asarray(im, 'f8'), 5, .8)
LUNCH = '幕の内弁当 のり弁当 唐揚げ弁当 焼鮭弁当 ハンバーグ弁当 牛カルビ弁当 とんかつ弁当 三色そぼろ 天ぷら弁当 すき焼き弁当 チキン南蛮 銀だら西京焼 中華弁当 オムライス 炭火焼鳥丼 生姜焼き弁当'.split()
def lunch(k):
    w, h = 256 * Z, 128 * Z; tone = [(150, 28, 34), (24, 60, 44), (214, 110, 20), (30, 66, 120), (96, 48, 26)][k % 5]; im = Image.new('RGB', (w, h), (251, 248, 238)); d = ImageDraw.Draw(im); price = (498, 398, 458, 528, 548, 598)[k % 6]
    d.rectangle([0, 0, w, 74 * Z], fill=tone); d.rectangle([v * Z for v in (5, 5, 251, 69)], outline=(236, 206, 130), width=Z); text(d, (128, 38), LUNCH[k], MIN if k % 2 else YUSEI, 46, (255, 248, 226), fit=226); text(d, (66, 102), str(price), DELA, 38, (200, 24, 30)); text(d, (118, 107), '円', ROUND, 19, (200, 24, 30)); text(d, (30 + 110, 88), '電子レンジ 500W 1分30秒', ROUND, 11, (80, 70, 60), 'lm', 108); x = 142.
    while x < 246: b = rng.choice([1.2, 2., 3.]); d.rectangle([v * Z for v in (x, 98, x + b, 122)], fill=(20, 20, 20)); x += b + rng.choice([1.4, 2.2])
    return np.asarray(im, 'f8')

def poster(k):
    W_, H_ = 680, 1020; w, h = W_ * Z, H_ * Z; y, x = np.mgrid[:h, :w] / Z
    def rays(a, b, cx, cy, n): t = np.arctan2(y - cy, x - cx); return img(np.where((np.floor(t / np.pi * n) % 2 == 0)[..., None], a, b).astype('f8'))
    def star(d, cx, cy, r, n, fill, deep=.86): d.polygon([((cx + np.cos(t) * r * (1 if i % 2 else deep)) * Z, (cy + np.sin(t) * r * (1 if i % 2 else deep)) * Z) for i, t in enumerate(np.linspace(0, 2 * np.pi, n * 2, endpoint=False))], fill=fill)
    if k == 0:
        im = rays((232, 26, 36), (212, 14, 28), 340, 420, 22); d = ImageDraw.Draw(im); text(d, (340, 130), '毎日が', DELA, 92, (255, 255, 255)); text(d, (340, 312), 'お買得', DELA, 230, (255, 226, 30), edge=((120, 0, 10), 9), fit=620); star(d, 340, 590, 168, 24, (255, 255, 255)); text(d, (340, 530), '最大', DELA, 50, (40, 30, 30)); text(d, (326, 620), '30', DELA, 130, (212, 14, 28)); text(d, (436, 650), '%', DELA, 52, (212, 14, 28)); d.rectangle([0, 780 * Z, w, h], fill=(255, 255, 255)); text(d, (340, 850), 'まとめて買うと', ROUND, 62, (40, 30, 30)); text(d, (340, 945), 'もっとお得', DELA, 84, (212, 14, 28))
    elif k == 1:
        im = img(np.array([20, 150, 84.]) + (y / H_)[..., None] * np.array([-14, -56, -30])); d = ImageDraw.Draw(im); d.rectangle([v * Z for v in (0, 0, 680, 150)], fill=(255, 255, 255)); text(d, (340, 76), '毎週 火・金', DELA, 88, (14, 120, 66), fit=600); star(d, 340, 470, 292, 30, (255, 232, 60)); text(d, (340, 330), 'ポイント', DELA, 96, (30, 30, 30)); text(d, (280, 500), '5', DELA, 280, (222, 30, 40)); text(d, (468, 550), '倍', DELA, 130, (222, 30, 40)); text(d, (340, 850), 'アプリ会員さま限定', ROUND, 64, (255, 255, 255), fit=600); text(d, (340, 940), 'レジで画面をご提示ください', ROUND, 40, (222, 246, 230), fit=600)
    elif k == 2:
        im = img(np.array([34, 96, 200.]) + (1 - y / H_)[..., None] * np.array([90, 104, 50])); d = ImageDraw.Draw(im)
        for i in range(60): q, e, r = rng.uniform(0, 680), rng.uniform(200, 1020), rng.uniform(5, 46); d.ellipse([v * Z for v in (q - r, e - r, q + r, e + r)], outline=(214, 236, 255), width=int(2 * Z)); d.ellipse([v * Z for v in (q - r * .5, e - r * .55, q - r * .2, e - r * .3)], fill=(236, 248, 255))
        text(d, (340, 150), '新登場', DELA, 170, (255, 255, 255), fit=560, edge=((24, 70, 170), 6)); d.rounded_rectangle([v * Z for v in (214, 330, 466, 800)], 46 * Z, fill=(250, 252, 255)); d.rounded_rectangle([v * Z for v in (270, 262, 410, 340)], 14 * Z, fill=(24, 70, 170)); d.rectangle([v * Z for v in (214, 470, 466, 690)], fill=(24, 110, 210)); text(d, (340, 545), 'うるおう', ROUND, 54, (255, 255, 255)); text(d, (340, 625), '泡洗顔', DELA, 66, (255, 236, 90)); text(d, (340, 900), 'もこもこ泡で、すっきり。', ROUND, 52, (255, 255, 255), fit=620)
    elif k == 3:
        im = rays((255, 214, 40), (255, 200, 10), 340, 520, 18); d = ImageDraw.Draw(im); text(d, (340, 130), 'よりどり', DELA, 120, (200, 20, 30)); text(d, (240, 340), '3', DELA, 300, (200, 20, 30), edge=((255, 255, 255), 10)); text(d, (450, 390), '点で', DELA, 120, (200, 20, 30), edge=((255, 255, 255), 8)); star(d, 340, 680, 220, 24, (212, 20, 32)); text(d, (322, 670), '10', DELA, 210, (255, 255, 255)); text(d, (500, 730), '%', DELA, 90, (255, 255, 255)); text(d, (340, 940), '割引いたします', DELA, 78, (60, 30, 10), fit=600)
    elif k == 4:
        im = img(np.array([252, 224, 232.]) + noise(h // 4, w // 4, 30).repeat(4, 0).repeat(4, 1)[..., None] * 3); d = ImageDraw.Draw(im)
        for i in range(46):
            q, e, r, t = rng.uniform(0, 680), rng.uniform(0, 1020), rng.uniform(12, 30), rng.uniform(0, 6)
            for j in range(5): u = t + j * 1.2566; d.ellipse([v * Z for v in (q + np.cos(u) * r * .7 - r * .5, e + np.sin(u) * r * .7 - r * .5, q + np.cos(u) * r * .7 + r * .5, e + np.sin(u) * r * .7 + r * .5)], fill=(248, 178, 200))
        d.rounded_rectangle([v * Z for v in (60, 200, 620, 800)], 30 * Z, fill=(255, 252, 250)); text(d, (340, 110), '春の新色', MIN, 110, (190, 40, 96)); text(d, (340, 320), 'くちびるに、', MIN, 74, (90, 40, 60)); text(d, (340, 430), 'ひと花。', MIN, 104, (190, 40, 96))
        for i, c in enumerate(((196, 34, 60), (226, 92, 110), (170, 50, 84), (238, 130, 110))): q = 142 + i * 132; d.rectangle([v * Z for v in (q - 34, 640, q + 34, 770)], fill=(36, 30, 34)); d.rectangle([v * Z for v in (q - 28, 600, q + 28, 640)], fill=(214, 180, 110)); d.polygon([v * Z for v in (q - 24, 600, q - 24, 545, q + 24, 515, q + 24, 600)], fill=c)
        text(d, (340, 900), 'Lumière', 'Pacifico-Regular.ttf', 84, (190, 40, 96))
    else:
        im = Image.new('RGB', (w, h), (250, 250, 246)); d = ImageDraw.Draw(im); d.rectangle([0, 0, w, 190 * Z], fill=(24, 60, 130)); text(d, (340, 96), 'お客さまへ', ROUND, 92, (255, 255, 255))
        for i, (a, b) in enumerate((('レジ袋は有料です', '1枚 3円（税込）'), ('店内は禁煙です', 'ご協力ください'), ('24時間営業中', '深夜もお気軽にどうぞ'), ('防犯カメラ作動中', '安全のため録画しています'))): e = 290 + i * 190; d.ellipse([v * Z for v in (48, e - 50, 148, e + 50)], fill=((24, 60, 130), (206, 30, 40), (240, 150, 20), (40, 130, 80))[i]); text(d, (98, e), str(i + 1), DELA, 58, (255, 255, 255)); text(d, (180, e - 22), a, ROUND, 52, (30, 34, 44), 'lm', 470); text(d, (180, e + 36), b, ROUND, 32, (100, 104, 116), 'lm', 470); d.line([v * Z for v in (40, e + 95, 640, e + 95)], fill=(210, 212, 216), width=2 * Z)
    return np.asarray(im, 'f8')

SIGNS = [('お買い得コーナー', (214, 24, 34), (255, 232, 60)), ('新商品', (24, 96, 190), (255, 255, 255)), ('人気ランキング', (245, 186, 20), (70, 30, 10)), ('季節のおすすめ', (40, 140, 80), (255, 255, 255)), ('まとめ買いでお得', (228, 96, 30), (255, 255, 255)), ('店長のイチオシ', (150, 30, 90), (255, 236, 180)), ('毎日の必需品', (30, 130, 150), (255, 255, 255)), ('数量限定', (30, 30, 34), (255, 206, 60))]
def header(k):
    s, tone, ink = SIGNS[k]; w, h = 1024 * Z, 128 * Z; im = Image.new('RGB', (w, h), tone); d = ImageDraw.Draw(im); light = tuple(min(255, int(v * .8 + 60)) for v in tone)
    for x in range(-2, 30): d.polygon([v * Z for v in (x * 40, 128, x * 40 + 14, 128, x * 40 + 60, 0, x * 40 + 46, 0)], fill=tuple(int(v * .93) for v in tone))
    d.rectangle([v * Z for v in (0, 0, 1024, 7)], fill=light); d.rectangle([v * Z for v in (0, 121, 1024, 128)], fill=light); text(d, (512, 63), s, DELA, 82, ink, fit=760); n = d.textlength(s, font=F(DELA, 82)) / Z / 2
    for e in (-1, 1): x = 512 + e * (min(n, 380) + 62); d.polygon([(x * Z + np.cos(t) * r * Z, 63 * Z + np.sin(t) * r * Z) for i, t in enumerate(np.linspace(-np.pi / 2, 1.5 * np.pi, 10, endpoint=False)) for r in [34 if i % 2 == 0 else 14]], fill=ink)
    return np.asarray(im, 'f8')
def sheet(cells, name, size=2048):
    a = np.zeros((size, size, 3), 'u1')
    for x, y, w, h, p in cells: a[y:y + h, x:x + w] = np.asarray(img(p).resize((w, h), Image.LANCZOS))
    Image.fromarray(a).save(os.path.join(OUT, name + '.jpg'), quality=92, subsampling=0); print(name)
if __name__ == '__main__':
    sheet([(k % 4 * 512, k // 4 * 384, 512, 384, rice(k)) for k in range(12)] + [(k % 4 * 512, 1152 + k // 4 * 320, 512, 320, sandwich(k)) for k in range(8)] + [(k % 8 * 256, 1792 + k // 8 * 128, 256, 128, lunch(k)) for k in range(16)], 'T_ShopFresh_BC')
    e = [0, 683, 1365, 2048]; sheet([(e[k % 3], k // 3 * 1024, e[k % 3 + 1] - e[k % 3], 1024, poster(k)) for k in range(6)], 'T_ShopPoster_BC'); sheet([(0, k * 128, 1024, 128, header(k)) for k in range(8)], 'T_ShopHeader_BC', 1024)
