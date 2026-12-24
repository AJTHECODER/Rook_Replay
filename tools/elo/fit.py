# Fits MODEL in src/elo-find.js on the games judged by judge.mjs, then checks the whole estimate on players it
# hasn't seen.   python3 fit.py judged-*.jsonl
import json, re, sys
import numpy as np
from scipy.optimize import minimize

js = open(__file__.rsplit('/', 1)[0] + '/../../src/elo-find.js' if '/' in __file__ else '../../src/elo-find.js').read()
number = lambda name: float(re.search(name + r'\D+?([\d.]+)', js).group(1))
WEIGHT, STYLE = number('GAME_WEIGHT ='), number('STYLE_SD =')
PRIOR = [float(x) for x in re.search(r'PRIOR = \{ mean: (\d+), sd: (\d+)', js).groups()]
SCALE = np.array(json.loads(re.search(r'SCALE = (\[\[.*?\]\]);', js).group(1)), float)
def convert(x, a, b):
    k = np.clip(np.searchsorted(SCALE[:, a], x), 1, len(SCALE) - 1); p, q = SCALE[k - 1], SCALE[k]
    return p[..., b] + (q[..., b] - p[..., b]) * (x - p[..., a]) / (q[..., a] - p[..., a])

games = [g for f in sys.argv[1:] for g in map(json.loads, open(f)) if len(g['mv']) >= 8]
cp = lambda v: 1000 if v == '+' else -1000 if v == '-' else max(-1000, min(1000, v))
loss, real, plain, others, worst, pick, game = [], [], [], [], [], [], []
for k, g in enumerate(games):
    for m in g['mv']:
        n, w = len(m['l']), [1 / (1 + np.exp(-0.00368208 * cp(v))) for v in m['l']]
        if n < 2 or (m['i'] < 0 and m['n'] <= n): continue
        d = [max(w) - x for x in w]
        loss.append(d + [0] * (10 - n)); real.append([True] * n + [False] * (10 - n)); plain.append([j in m['o'] for j in range(10)]); others.append(max(0, m['n'] - n)); worst.append(max(d)); pick.append(m['i'] if m['i'] >= 0 else 10); game.append(k)
loss, real, plain, others, worst, pick, game = map(np.array, (loss, real, plain, others, worst, pick, game))
lichess = np.array([g['elo'] for g in games], float); test = np.array([g['test'] for g in games]) == 1

def likelihood(p, rating, at=slice(None)):
    x = (np.broadcast_to(rating, len(loss))[at] - 1500) / 1000
    s, c, other, slip = np.exp(p[0] + p[1] * x + p[2] * x * x), np.exp(p[3] + p[4] * x), p[5] + p[6] * x, 1 / (1 + np.exp(-(p[7] + p[8] * x)))
    say = np.where(real[at], np.exp(-((loss[at] + 1e-9) / s[:, None]) ** c[:, None] + plain[at] * (p[9] + p[10] * x)[:, None]), 0)
    rest = np.where(others[at] > 0, np.exp(other - (worst[at] / s) ** c) * np.sqrt(others[at]), 0)
    every = np.column_stack([say, rest]); i = np.arange(len(x)); hit = pick[at]
    chance = np.where(hit == 10, others[at], 1) / (real[at].sum(1) + others[at])
    return np.log((1 - slip) * every[i, hit] / every.sum(1) + slip * chance)

learn = np.where(~test[game])[0]
fit = minimize(lambda p: -likelihood(p, lichess[game], learn).mean(), [-3.8, -.2, -.4, -.75, .15, 0, -.3, -3, -1.3, 1, 0], method='L-BFGS-B',
               bounds=[(-8, 2), (-4, 3), (-2, 2), (-2, 1.5), (-1, 1), (-6, 4), (-3, 3), (-8, 0), (-3, 3), (-2, 5), (-3, 3)])
print(len(games), 'games,', len(loss), 'moves'); print('const MODEL =', [round(v, 3) for v in fit.x.tolist()])

grid = np.arange(100, 2801, 100.)
LL = np.array([np.bincount(game, likelihood(fit.x, convert(g, 0, 1)), len(games)) for g in grid]).T
elo, pid = convert(lichess, 1, 0), np.array([g['pid'] for g in games])
# The moves alone. The results are left out: these people were paired with others of their own rating, so knowing who
# they played would give the answer away.
def estimate(I, weight, style):
    log = -.5 * ((grid - PRIOR[0]) / PRIOR[1]) ** 2 + weight * LL[I].sum(0)
    P = np.exp(-.5 * ((grid[:, None] - grid) / style) ** 2) @ np.exp(log - log.max()); P /= P.sum(); cum = np.r_[0, np.cumsum(P)]
    return P @ grid, *np.interp([.1, .9], cum, np.r_[50, grid + 50])
def check(name, among, n, weight, style):
    rows = []
    for q in np.unique(pid[among]):
        I = np.where(pid == q)[0]
        rows += [(elo[J].mean(), *estimate(J, weight, style)) for J in np.split(I[:len(I) // n * n], len(I) // n) if len(J)] if len(I) >= n else []
    r, e, lo, hi = np.array(rows).T
    print(f'{name}: {len(r)} checks, off by {abs(e - r).mean():.0f} on average (half within {np.median(abs(e - r)):.0f}), {e.mean() - r.mean():+.0f} overall, '
          f'range ±{(hi - lo).mean() / 2:.0f} holds the rating {100 * ((lo <= r) & (r <= hi)).mean():.0f}%')
for n in (1, 2, 4): check(f'new players, {n} game(s)', test, n, WEIGHT, STYLE)
middle = (elo > 500) & (elo < 1900)
for n in (1, 2, 4): check(f'new players rated 500 to 1900, {n} game(s)', test & middle, n, WEIGHT, STYLE)
# How WEIGHT and STYLE were chosen: on the learning half, the range should hold the rating about 80% of the time.
for w in (.4, .6, .8):
    for s in (100, 200, 250):
        for n in (1, 4): check(f'learning half, weight {w} style {s}, {n} game(s)', ~test, n, w, s)
