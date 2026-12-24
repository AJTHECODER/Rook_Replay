"""Original loops for the CheckBlitz home screen. Every note and sound here is made by this script: no samples, no borrowed tunes.
Run: python3 make_music.py OUTDIR   (needs numpy, scipy and ffmpeg)
Everything is written onto a circle (a note that rings past the end lands on the start), so each tune loops without a gap."""
import sys, re, subprocess, os, wave
import numpy as np
from scipy.signal import lfilter, butter, sosfilt
SR = 44100
rng = np.random.default_rng(64)
NAMES = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def hz(n):
    m = re.fullmatch(r'([A-G])(#|b)?(\d)', n)
    return 440 * 2 ** ((NAMES[m[1]] + {'#': 1, 'b': -1, None: 0}[m[2]] + 12 * (int(m[3]) + 1) - 69) / 12)
def octave(n, k): return n[:-1] + str(int(n[-1]) + k)

# ---- instruments: each returns a mono note
def pluck(f, dur, bright=.5, ring=.996):                      # a string (ukulele, harp, pizzicato)
    n = int(dur * SR); s = .5 - .38 * bright; p = SR / f - s; N = int(p); fr = p - N
    x = np.zeros(n); b = rng.uniform(-1, 1, N); b -= b.mean()
    b = lfilter([.35 + .5 * bright], [1, -(.65 - .5 * bright)], b); x[:N] = b
    a = np.zeros(N + 3); a[0] = 1; a[N:N + 3] = -ring * np.convolve([1 - fr, fr], [1 - s, s])
    y = lfilter([1], a, x); y /= np.abs(y).max() + 1e-9
    return y * fade(n, .001, .06)
def fade(n, a, r):
    e = np.ones(n); A = max(1, int(a * SR)); R = min(n, int(r * SR))
    e[:A] = np.linspace(0, 1, A); e[-R:] *= np.linspace(1, 0, R) ** 2; return e
def bars(f, parts, dur, knock=.03):                           # struck bars (marimba, kalimba)
    n = int(dur * SR); t = np.arange(n) / SR
    y = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in parts if f * r < 12000)
    k = min(n, 900); y[:k] += knock * rng.normal(size=k) * np.exp(-np.arange(k) / 160)
    return y * fade(n, .002, .08)
def marimba(f): s = (440 / f) ** .5; return bars(f, [(1, 1, .42 * s), (3.95, .22, .09 * s), (9.6, .05, .03)], 1.8)
def kalimba(f): s = (440 / f) ** .4; return bars(f, [(1, 1, .75 * s), (2, .12, .4 * s), (5.4, .07, .06)], 2.6, .02)
def blow(f, dur, h, breath=.012, att=.07):                    # flute, clarinet
    n = int((dur + .1) * SR); t = np.arange(n) / SR
    vib = .0035 * np.clip((t - .25) / .4, 0, 1) * np.sin(2 * np.pi * 4.8 * t)
    ph = 2 * np.pi * f * (t + np.cumsum(vib) / SR)
    y = sum(a * np.sin(k * ph) for k, a in h)
    y += breath * sosfilt(butter(2, [800, 5000], 'band', fs=SR, output='sos'), rng.normal(size=n))
    return y * fade(n, att, .13)
def flute(f, d): return blow(f, d, [(1, 1), (2, .22), (3, .07)])
def clarinet(f, d): return blow(f, d, [(1, 1), (2, .04), (3, .34), (5, .13), (7, .05)], .006, .03)
def bass(f, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + .32 * np.sin(4 * np.pi * f * t) + .1 * np.sin(6 * np.pi * f * t)) * np.exp(-t / .8) * fade(n, .008, .09)
def pad(f, dur):
    n = int((dur + 1.2) * SR); t = np.arange(n) / SR
    y = sum(np.sin(2 * np.pi * f * c * k * t + k * c) / k ** 1.8 for c in (.9982, 1, 1.0018) for k in (1, 2, 3, 4)) / 3
    return y * fade(n, .7, 1.2)
def shaker(v=1):
    n = int(.09 * SR); t = np.arange(n) / SR
    return v * sosfilt(butter(2, 5500, 'high', fs=SR, output='sos'), rng.normal(size=n)) * np.minimum(t / .015, 1) * np.exp(-t / .022)
def block(f):
    n = int(.12 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 1.51 * t)) * np.exp(-t / .018) * fade(n, .001, .03)

class Tune:
    def __init__(s, bpm, beats, swing=0):
        s.beat = 60 / bpm; s.n = round(beats * s.beat * SR); s.dry = np.zeros((2, s.n)); s.wet = np.zeros((2, s.n)); s.swing = swing
    def add(s, beat, y, vol, pan=0, wet=.2, late=0):
        b, r = divmod(beat, 1)
        if s.swing and abs(r - .5) < .01: r = .5 + s.swing
        i = (int((b + r) * s.beat * SR + late * SR) + np.arange(len(y))) % s.n
        for c, g in ((0, np.cos((pan + 1) * np.pi / 4)), (1, np.sin((pan + 1) * np.pi / 4))):
            np.add.at(s.dry[c], i, y * vol * g); np.add.at(s.wet[c], i, y * vol * g * wet)
    def master(s, room=1.6, waves=0):
        m = int(room * 1.5 * SR); t = np.arange(m) / SR; F = np.fft.rfft; I = np.fft.irfft
        out = s.dry.copy()
        for c in (0, 1):                                      # the room is worked out on the circle too
            ir = rng.normal(size=m) * np.exp(-t * 4.6 / room) * np.minimum(t / .012, 1)
            ir = sosfilt(butter(1, [250, 4200], 'band', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum())
            out[c] += I(F(s.wet[c]) * F(ir, s.n), s.n)
            fr = np.fft.rfftfreq(s.n, 1 / SR); X = F(out[c]); X *= (fr / 38) ** 2 / (1 + (fr / 38) ** 2) / np.sqrt(1 + (fr / 9500) ** 4); out[c] = I(X, s.n)
        if waves:
            fr = np.fft.rfftfreq(s.n, 1 / SR); T = np.arange(s.n) / s.n; k = round(s.n / SR / 8.5)
            for c in (0, 1):
                sp = (rng.normal(size=len(fr)) + 1j * rng.normal(size=len(fr))) * (fr / 250) / (1 + (fr / 450) ** 2.1)
                w = I(sp, s.n); w /= w.std(); out[c] += waves * w * (.25 + .75 * (.5 + .5 * np.sin(2 * np.pi * (k * T + .04 * c))) ** 2.2)
        return out

def melody(text):                                             # one bar per line: "E5:1 r:.5"
    out = []
    for bar in text.strip().split('|'):
        b = []
        for w in bar.split(): n, d = w.split(':'); b.append((n, float(d)))
        out.append(b)
    return out
def notes(bars_, size):
    for i, b in enumerate(bars_):
        assert abs(sum(d for _, d in b) - size) < 1e-6, (i + 1, b)
        t = i * size
        for n, d in b:
            if n != 'r': yield i, t, n, d
            t += d

def sunny():
    T = Tune(104, 96, swing=.12)
    M = melody("""G4:1 C5:.5 D5:.5 E5:1.5 D5:.5|C5:1 A4:2 r:1|A4:1 C5:.5 D5:.5 F5:1.5 E5:.5|D5:3 r:1
      |G4:1 C5:.5 D5:.5 E5:1.5 G5:.5|E5:1 C5:2 r:1|A5:1 G5:.5 F5:.5 D5:1 B4:1|C5:3 r:1
      |E5:.5 E5:.5 D5:.5 C5:.5 G4:1 C5:1|E5:.5 D5:.5 C5:1 A4:2|F5:.5 F5:.5 E5:.5 D5:.5 A4:1 C5:1|D5:1.5 E5:.5 D5:2
      |G5:1 E5:.5 D5:.5 C5:1 E5:1|A5:1 G5:.5 E5:.5 C5:2|D5:.5 C5:.5 A4:1 B4:.5 C5:.5 D5:1|C5:3 r:1
      |A4:1.5 C5:.5 F5:2|B4:1.5 D5:.5 G5:2|G5:1 E5:1 B4:1 G4:1|A4:1 C5:1 E5:2
      |F5:1 E5:.5 D5:.5 C5:1 A4:1|B4:1 D5:1 G5:1.5 F5:.5|E5:1 C5:1 G4:2|r:1 D5:.5 E5:.5 D5:1 B4:1""")
    H = 'C Am F G C Am F/G C C Am F G C Am F/G C F G Em Am F G C G'.split()
    V = dict(C='G4 C4 E4 C5', Am='A4 C4 E4 A4', F='A4 C4 F4 A4', G='G4 D4 G4 B4', Em='G4 E4 G4 B4')
    B = dict(C=('C3', 'G2'), Am=('A2', 'E3'), F=('F2', 'C3'), G=('G2', 'D3'), Em=('E2', 'B2'))
    for i, t, n, d in notes(M, 4):
        T.add(t, marimba(hz(n)), .30, .12, .3)
        if i >= 8: T.add(t, kalimba(hz(octave(n, 1))), .07, -.25, .5)
    for i, h in enumerate(H):
        two = h.split('/') * (1 if '/' in h else 2)
        for t, up, v in ((0, 0, 1), (1, 0, .75), (1.5, 1, .55), (2.5, 1, .6), (3, 0, .8), (3.5, 1, .5)):
            s = V[two[int(t >= 2)]].split(); s = s[::-1] if up else s
            for k, n in enumerate(s): T.add(i * 4 + t, pluck(hz(n), .75 if t != 3 else .5, .45, .991), .085 * v, -.3, .22, k * .012)
        T.add(i * 4, bass(hz(B[two[0]][0]), T.beat * 1.7), .30, 0, .05)
        T.add(i * 4 + 2, bass(hz(B[two[1]][0 if '/' in h else 1]), T.beat * 1.5), .25, 0, .05)
        for k in range(8): T.add(i * 4 + k / 2, shaker(1.0 if k % 4 == 2 else .5), .05, .4, .1)
    return T.master(1.1)

def drifting():
    T = Tune(84, 72)
    M = melody("""F#5:2 E5:1|D5:3|B4:1 D5:1 G5:1|E5:3|F#5:2 A5:1|A5:1 F#5:1 C#5:1|D5:1 B4:1 D5:1|C#5:2 r:1
      |D5:2 F#5:1|E5:1 C#5:2|B4:2 D5:1|A4:3|G4:1 B4:1 E5:1|D5:2 B4:1|C#5:1 D5:1 E5:1|E5:2 r:1
      |D5:3|r:1 C#5:1 E5:1|C#5:3|r:1 B4:1 D5:1|G5:2 F#5:1|E5:2 C#5:1|D5:3|r:3""")
    H = 'D Bm G A D F#m G A Bm F#m G D Em G A A G A F#m Bm Em A D A'.split()
    V = {'D': 'D3 A3 D4 F#4 A4 F#4', 'Bm': 'B2 F#3 B3 D4 F#4 D4', 'G': 'G2 D3 B3 D4 G4 D4', 'A': 'A2 E3 A3 C#4 E4 C#4',
         'F#m': 'F#2 C#3 A3 C#4 F#4 C#4', 'Em': 'E2 B2 G3 B3 E4 B3'}
    for i, t, n, d in notes(M, 3):
        if i < 16: T.add(t, flute(hz(n), d * T.beat), .15, .1, .55)
        else: T.add(t, kalimba(hz(octave(n, 1))), .16, .15, .7)
    for i, h in enumerate(H):
        s = V[h].split()
        for k, n in enumerate(s): T.add(i * 3 + k / 2, pluck(hz(n), 2.4, .22, .9975), (.20, .13, .13, .12, .13, .10)[k], -.35 + .12 * k, .4)
        for n in s[2:5]: T.add(i * 3, pad(hz(n), 3 * T.beat - .5), .035, 0, .6)
        T.add(i * 3, bass(hz(s[0]), 2.8 * T.beat), .16, 0, .1)
    return T.master(2.6, waves=.022)

def knight():
    T = Tune(112, 96)
    M = melody("""A4:.5 r:.5 C5:.5 r:.5 E5:1 D5:.5 C5:.5|B4:.5 r:.5 C5:.5 r:.5 A4:1 r:1|D5:.5 r:.5 F5:.5 r:.5 A5:1 G5:.5 F5:.5|E5:1.5 D#5:.5 E5:1 r:1
      |F5:.5 E5:.5 F5:.5 A5:.5 C5:1 r:1|E5:.5 D5:.5 E5:.5 G5:.5 C5:1 r:1|B4:.5 C5:.5 D5:.5 B4:.5 G#4:1 B4:1|A4:1 r:3
      |A4:.5 r:.5 C5:.5 r:.5 E5:1 D5:.5 C5:.5|B4:.5 r:.5 C5:.5 r:.5 A4:1 r:1|D5:.5 r:.5 F5:.5 r:.5 A5:1 G5:.5 F5:.5|E5:1.5 D#5:.5 E5:1 r:1
      |A5:.5 G5:.5 F5:.5 E5:.5 F5:1 C5:1|E5:.5 D5:.5 B4:.5 G#4:.5 B4:1 E5:1|A4:.5 C5:.5 E5:.5 C5:.5 A4:1 r:1|r:4
      |G5:1.5 E5:.5 C5:1 E5:1|D5:1.5 B4:.5 G4:1 B4:1|C5:1 E5:1 A5:1.5 G5:.5|E5:1 B4:1 G4:2
      |A4:.5 C5:.5 F5:1 E5:.5 D5:.5 C5:1|E5:1 G5:1 E5:2|F5:.5 E5:.5 D5:1 A4:.5 D5:.5 F5:1|E5:1 D5:.5 B4:.5 G#4:1 r:1""")
    H = 'Am Am Dm Am F C E Am Am Am Dm Am F E Am Am C G Am Em F C Dm E'.split()
    V = dict(Am='A3 C4 E4', Dm='A3 D4 F4', F='A3 C4 F4', C='G3 C4 E4', E='G#3 D4 E4', G='G3 B3 D4', Em='G3 B3 E4')
    B = dict(Am=('A2', 'E2'), Dm=('D3', 'A2'), F=('F2', 'C3'), C=('C3', 'G2'), E=('E2', 'B2'), G=('G2', 'D3'), Em=('E2', 'B2'))
    for i, t, n, d in notes(M, 4):
        if i < 8 or i >= 16: T.add(t, marimba(hz(n)), .27, .1, .3)
        if i >= 8: T.add(t, clarinet(hz(octave(n, -1) if i < 16 else n), d * T.beat * (.7 if d < 1 else .88)), .12 if i < 16 else .055, -.15, .4)
    for i, h in enumerate(H):
        for k in (0, 2):
            n = B[h][k // 2]
            T.add(i * 4 + k, pluck(hz(n), .7, .3, .985), .30, 0, .15); T.add(i * 4 + k, bass(hz(n), .32), .16, 0, .05)
            for j, m in enumerate(V[h].split()): T.add(i * 4 + k + 1, pluck(hz(m), .4, .4, .975), .11, -.35, .3, j * .006)
        for k in range(4): T.add(i * 4 + k, block(1250 if k % 2 == 0 else 940), .045, .45, .3)   # a chess clock
    for t, n in ((29, 'E5'), (29.5, 'D5'), (30, 'C5'), (30.5, 'B4'), (61, 'C5'), (62, 'D5'), (63, 'B4')): T.add(t, marimba(hz(n)), .18, .1, .3)
    return T.master(1.3)

def lufs(p):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    r = r[r.rindex('Summary'):]; return float(re.search(r'I:\s+(-?[\d.]+)', r)[1]), float(re.search(r'Peak:\s+(-?[\d.]+)', r)[1])
def save(p, y):
    with wave.open(p, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y.T, -1, 1) * 32767).astype('<i2').tobytes())
LEAD = .25   # each web file starts a quarter second early and ends a quarter second late, so the loop points are never at the file's edge
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name, make in (('1-sunny-shore', sunny), ('2-drifting-boat', drifting), ('3-sneaky-knight', knight)):
        y = make(); y *= .5 / np.abs(y).max(); wav = f'{out}/{name}.wav'
        save(wav, y); y *= 10 ** ((-19 - lufs(wav)[0]) / 20)
        save(wav, y); I, P = lufs(wav); L = int(LEAD * SR)
        save(f'{out}/{name}-web.wav', np.concatenate([y[:, -L:], y, y[:, :L]], 1))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{out}/{name}-web.wav', '-b:a', '64k', f'{out}/{name}-web.mp3'], check=True)
        seam = np.abs(y[:, 0] - y[:, -1]).max(); step = np.abs(np.diff(y)).max()
        print(name, f'{y.shape[1] / SR:.3f}s loud {I} LUFS peak {P} dB, seam jump {seam:.4f} (largest normal step {step:.4f}), {os.path.getsize(f"{out}/{name}-web.mp3") // 1024} KB')
