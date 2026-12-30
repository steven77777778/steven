"""The sounds of the city, all computed, none recorded: python -I sound.py <Assets/Shibuya/Sound>   (needs numpy, scipy and ffmpeg)
Loops run round without a seam because everything is made on a circle: noise is shaped in the frequency domain, events wrap over the end."""
import os, subprocess, sys
import numpy as np
from scipy.signal import lfilter
OUT = sys.argv[1]; R = 44100; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(20)
def write(name, x, peak=.7, q=5, loop=True):
    x = np.atleast_2d(x.T).T
    if loop: x = x / x.std(); x = 4 * np.tanh(x / 4) # rounds off the peaks
    x = x / np.abs(x).max() * peak; p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(R), '-ac', str(x.shape[1]), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libvorbis', '-q:a', str(q), os.path.join(OUT, name + '.ogg')], input=x.astype('<f4').tobytes()); assert p.returncode == 0; print(f'{name}: {len(x) / R:.1f} s, rms {20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9):.0f} dB')
def noise(sec, shape, ch=1):
    """noise on a circle, of standard loudness; shape(f) is the amplitude at each frequency"""
    n = int(sec * R); f = np.fft.rfftfreq(n, 1 / R); s = shape(np.maximum(f, 1)); x = np.stack([np.fft.irfft(s * np.exp(2j * np.pi * rng.random(len(f))) * rng.rayleigh(1, len(f)), n) for _ in range(ch)], 1); return x / x.std()
band = lambda lo, hi, a=2: lambda f: 1 / np.sqrt(1 + (lo / f) ** (2 * a)) / np.sqrt(1 + (f / hi) ** (2 * a))
slow = lambda sec, per, lo, hi, ch=1: (lambda x: lo + (hi - lo) * np.clip(.5 + .28 * x / x.std(), 0, 1))(noise(sec, lambda f: np.where(f < per, 1., 0) * np.where(f > .5 / sec, 1, 0), ch) if per > 1 else wave(sec, per, ch))
def wave(sec, per, ch):
    n = int(sec * R); t = np.arange(n) / n; k = np.arange(1, max(2, int(sec * per) + 1)); return np.stack([sum(np.cos(2 * np.pi * (i * t + rng.random())) * rng.normal() for i in k) for _ in range(ch)], 1)
def put(track, at, x, gain=1., pan=0.):
    """adds an event, round the end if need be"""
    n = len(track); i = (int(at * R) + np.arange(len(x))) % n; l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    if track.shape[1] == 2: np.add.at(track[:, 0], i, x * gain * l); np.add.at(track[:, 1], i, x * gain * r)
    else: np.add.at(track[:, 0], i, x * gain)
def room(x, sec, dark=3500, wet=.5):
    """echo between the houses, on the circle"""
    n = len(x); t = np.arange(n) / R; ir = rng.normal(size=(n, x.shape[1])) * np.exp(-6.9 * t / sec)[:, None] * (t > .012)[:, None]; f = np.fft.rfftfreq(n, 1 / R); H = np.fft.rfft(ir, axis=0) / np.sqrt((ir ** 2).sum(0)) / np.sqrt(1 + (f / dark) ** 2)[:, None]; return x + wet * np.fft.irfft(np.fft.rfft(x, axis=0) * H, n, axis=0)

# people talking all around, too many to understand one of them
VOWEL = dict(a=(800, 1250, 2700), i=(300, 2250, 3000), u=(340, 1300, 2400), e=(480, 1950, 2650), o=(480, 850, 2600))
def mora(f0, f1, v, dur, size, breath):
    n = int(dur * R); t = np.arange(n) / R; f = np.linspace(f0, f1, n); ph = np.cumsum(f / R) % 1; src = np.where(ph < .6, ph / .6 * (1 - ph / .6) * 4, 0); src = np.diff(src, prepend=0) * 30 + rng.normal(size=n) * breath
    y = np.zeros(n)
    for F, bw, g in zip(VOWEL[v], (90, 120, 180), (1, .6, .3)): F *= size; r = np.exp(-np.pi * bw / R); y += g * lfilter([1 - r], [1, -2 * r * np.cos(2 * np.pi * F / R), r * r], src)
    e = np.minimum(1, np.minimum(t / .02, (dur - t) / .035)); return y * np.clip(e, 0, 1)
def crowd(sec=24, voices=54):
    x = np.zeros((int(sec * R), 2)); hiss = np.diff(rng.normal(size=int(.09 * R)), prepend=0)
    for _ in range(voices):
        low = rng.random() < .5; base = rng.uniform(100, 145) if low else rng.uniform(190, 265); size = rng.uniform(.95, 1.02) if low else rng.uniform(1.1, 1.2); pan = rng.uniform(-1, 1); far = rng.uniform(.12, 1) ** 1.6; at = rng.uniform(0, sec); left = sec * rng.uniform(.35, .7)
        while left > 0:
            m = rng.integers(4, 17); rate = rng.uniform(.105, .15); f = base * rng.uniform(1, 1.3)
            for k in range(m): # the pitch falls through the sentence and rises at the end of a question
                g = f * (1 - .25 * k / m) * (1.25 if k == m - 1 and m % 3 == 0 else 1) * rng.uniform(.95, 1.07); d = rate * rng.uniform(.8, 1.25) * (1.5 if k == m - 1 else 1); put(x, at, mora(g, g * rng.uniform(.94, 1.05), rng.choice(list('aiueo'), p=[.3, .18, .14, .16, .22]), d, size, .02), far, pan)
                if rng.random() < .4: h = hiss[:int(rng.uniform(.02, .07) * R)]; put(x, at - .02, h * np.hanning(len(h)), .03 * far, pan)
                at += d
            p = rng.uniform(.25, 1.6); at += p; left -= m * rate + p
        if rng.random() < .16: # somebody laughs
            for k in range(5): put(x, at + k * .16, mora(base * 1.7, base * 1.45, 'a', .11, size, .12), .8 * far, pan)
    f = np.fft.rfftfreq(len(x), 1 / R); x = room(x, .9, 2600, .8); x = np.fft.irfft(np.fft.rfft(x, axis=0) * (band(170, 4200, 1)(np.maximum(f, 1)))[:, None], len(x), axis=0); x /= x.std(); steps = np.zeros_like(x)
    for _ in range(int(sec * 26)): put(steps, rng.uniform(0, sec), step(rng.random() < .25), rng.uniform(.05, .5) ** 2, rng.uniform(-1, 1))
    return x + room(steps, .5, 5000, .3) / steps.std() * .22 * .5
def step(heel=False, wet=False):
    n = int(.26 * R); t = np.arange(n) / R; hit = lambda at, lo, hi, dec, g: g * np.where(t > at, np.exp(-np.maximum(t - at, 0) / dec), 0) * np.interp(np.arange(n), np.arange(n), noise(.26, band(lo, hi, 2))[:n, 0])
    x = hit(.0, 700 if heel else 90, 4200 if heel else 900, .010 if heel else .016, 1.) + hit(rng.uniform(.05, .075), 500, 5200, .022, .35) + np.sin(2 * np.pi * (150 - 300 * t) * t) * np.exp(-t / .02) * (.25 if heel else .7)
    if wet: x = x * .7 + hit(.004, 1400, 9000, .05, .9) * (1 + .6 * np.sin(2 * np.pi * 37 * t)) + sum(np.sin(2 * np.pi * rng.uniform(900, 2600) * (1 + 2 * (t - a)) * (t - a)) * np.where(t > a, np.exp(-np.maximum(t - a, 0) / .012), 0) * .12 for a in rng.uniform(.02, .14, 5))
    return x * np.minimum(1, (.26 - t) / .03)

city = noise(40, lambda f: band(38, 420, 1)(f) * (1 + 2 * np.exp(-((f - 62) / 16) ** 2)), 2) * slow(40, .25, .6, 1.1, 2) * 1.0 + noise(40, band(500, 2600, 1.5), 2) * slow(40, .2, .10, .34, 2) + noise(40, band(3000, 9000, 1), 2) * .05
for _ in range(7): # vehicles that pass some streets away
    n = int(9 * R); t = np.linspace(-1, 1, n); put(city, rng.uniform(0, 40), noise(9, band(90, rng.uniform(500, 1100), 1))[:, 0] * np.exp(-(t / .33) ** 2), .5, rng.uniform(-.9, .9))
for at, f in ((11.3, 415), (29.8, 348)): # a horn far away
    n = int(.34 * R); t = np.arange(n) / R; put(city, at, sum(np.sin(2 * np.pi * f * k * h * t) / h for k in (1, 1.26) for h in range(1, 6)) * np.clip(np.minimum(t / .02, (.34 - t) / .06), 0, 1), .10, .4)
write('city', room(city, 1.6, 1500, .5), .75); write('crowd', crowd(), .75)
drops = np.zeros((int(16 * R), 2))
for _ in range(2600): f = rng.uniform(1500, 6500); n = int(rng.uniform(.004, .014) * R); t = np.arange(n) / R; put(drops, rng.uniform(0, 16), np.sin(2 * np.pi * f * t * (1 + t * 12)) * np.exp(-t * 330), rng.uniform(.05, 1) ** 3, rng.uniform(-1, 1))
write('rain', noise(16, lambda f: band(450, 9500, 1)(f) * (f / 2000) ** -.25, 2) * slow(16, .5, .85, 1.05, 2) + drops * 1.5 + noise(16, band(60, 300, 1), 2) * .2, .8)
write('tyres', noise(8, lambda f: band(180, 1500, 1.2)(f) * (1 + 1.3 * np.exp(-((f - 850) / 260) ** 2))) * slow(8, 1, .85, 1.05) + noise(8, band(50, 190, 1.5)) * .7, .7)
n = int(6 * R); t = np.arange(n) / R; idle = sum(np.sin(2 * np.pi * 25 * h * t + rng.random() * 6) * a for h, a in ((1, .6), (2, 1), (3, .35), (4, .55), (6, .3), (8, .16), (10, .1), (14, .05))) * (1 + .12 * np.sin(2 * np.pi * 12.5 * t)); write('engine', idle[:, None] + noise(6, band(200, 1400, 1)) * .3, .7)
# the train: 20 m cars at 13.5 m/s, two bogies with two axles each; the loop holds eight cars
car = 20 / 13.5; sec = car * 8; train = noise(sec, lambda f: band(60, 700, 1)(f) + .22 * band(900, 3800, 1.5)(f)) * slow(sec, .7, .8, 1.05); t = np.arange(len(train)) / R; k = lambda f: np.round(f * sec) / sec
train[:, 0] += .13 * sum(np.sin(2 * np.pi * k(f) * t + 1.5 * np.sin(2 * np.pi * k(.5) * t)) * a for f, a in ((436, 1), (872, .5), (1310, .22)))
for c in range(8):
    for z in (-6.9 - 1.05, -6.9 + 1.05, 6.9 - 1.05, 6.9 + 1.05): n = int(.16 * R); q = np.arange(n) / R; put(train, c * car + z / 13.5, (np.sin(2 * np.pi * 92 * q) * np.exp(-q / .035) * 1.4 + noise(.16, band(300, 2600, 1))[:n, 0] * np.exp(-q / .014) * .9), rng.uniform(1.1, 1.6))
write('train', room(train, .8, 2000, .35), .8)
hum = noise(10, lambda f: band(90, 900, 1)(f)); t = np.arange(len(hum)) / R; hum[:, 0] = hum[:, 0] * .5 + sum(np.sin(2 * np.pi * 50 * h * t + h) * a for h, a in ((1, .3), (2, .5), (4, .16), (6, .08))); write('indoors', hum, .6)
def bird(notes, sec):
    x = np.zeros((int(sec * R), 1))
    for at, f0, f1, d in notes: n = int(d * R); t = np.arange(n) / R; f = f0 * (f1 / f0) ** (t / d); p = 2 * np.pi * np.cumsum(f) / R; put(x, at, (np.sin(p) + .12 * np.sin(2 * p)) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .6)
    return x
write('piyo', bird([(.0, 3300, 2050, .13), (.2, 3300, 2050, .13)], .5), .6, loop=False); write('kakko', bird([(.0, 1180, 1150, .16), (.24, 930, 915, .26)], .7), .6, loop=False)
t = np.arange(int(1.6 * R)) / R; write('door', sum(np.where(t > a, np.exp(-np.maximum(t - a, 0) / .42), 0) * sum(np.sin(2 * np.pi * f * h * (t - a)) * g for h, g in ((1, 1), (2.76, .22), (5.4, .06))) for a, f in ((0, 987.8), (.32, 784.)))[:, None] * np.minimum(1, (1.6 - t) / .1)[:, None], .55, loop=False)
for i in range(6): write(f'step{i}', step(), .7, loop=False); write(f'splash{i}', step(False, True), .7, loop=False)
