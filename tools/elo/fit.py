# Fits JUDGE in src/elo-find.js on the games judged by judge.mjs, then checks the whole estimate on players it hasn't
# seen (about 2 minutes).   python3 fit.py judged-*.jsonl
import json, re, sys
import numpy as np
from scipy.optimize import minimize

js = open(__file__.rsplit('/', 1)[0] + '/../../src/elo-find.js' if '/' in __file__ else '../../src/elo-find.js').read()
number = lambda name: float(re.search(name + r'\D+?([\d.]+)', js).group(1))
STYLE, SPREAD = number('STYLE_SD ='), number('RESULT_SPREAD =')
PRIOR = [float(x) for x in re.search(r'PRIOR = \{ mean: (\d+), below: (\d+), above: (\d+)', js).groups()]
MODEL = json.loads(re.search(r'MODEL = (\[.*?\]);', js).group(1))
SCALE = np.array(json.loads(re.search(r'SCALE = (\[\[.*?\]\]);', js).group(1)), float)
def convert(x, a, b):
    k = np.clip(np.searchsorted(SCALE[:, a], x), 1, len(SCALE) - 1); p, q = SCALE[k - 1], SCALE[k]
    return p[..., b] + (q[..., b] - p[..., b]) * (x - p[..., a]) / (q[..., a] - p[..., a])

games = [g for f in sys.argv[1:] for g in map(json.loads, open(f)) if len(g['mv']) >= 8]
cp = lambda v: 1000 if v == '+' else -1000 if v == '-' else max(-1000, min(1000, v))
loss, real, plain, others, worst, pick, game, decided = [], [], [], [], [], [], [], []
for k, g in enumerate(games):
    for m in g['mv']:
        n, w = len(m['l']), [1 / (1 + np.exp(-0.00368208 * cp(v))) for v in m['l']]
        if n < 2 or (m['i'] < 0 and m['n'] <= n): continue
        d = [max(w) - x for x in w]
        loss.append(d + [0] * (10 - n)); real.append([True] * n + [False] * (10 - n)); plain.append([j in m['o'] for j in range(10)]); others.append(max(0, m['n'] - n)); worst.append(max(d)); pick.append(m['i'] if m['i'] >= 0 else 10); game.append(k); decided.append((2 * max(w) - 1) ** 2)
loss, real, plain, others, worst, pick, game, decided = map(np.array, (loss, real, plain, others, worst, pick, game, decided))
lichess, pid = np.array([g['elo'] for g in games], float), np.array([g['pid'] for g in games])
elo = convert(lichess, 1, 0)

# The same sums as paramsFor and judgeMove. p: 11 numbers (MODEL) or 16 (JUDGE).
def likelihood(p, rating, at=slice(None)):
    x, d, p = (np.broadcast_to(rating, len(loss))[at] - 1500) / 1000, decided[at], np.r_[p, np.zeros(16 - len(p))]
    s, c, slip = np.exp(p[0] + p[1] * x + p[2] * x * x + d * (p[11] + p[12] * x)), np.exp(p[3] + p[4] * x), 1 / (1 + np.exp(-(p[7] + p[8] * x)))
    other, clear = p[5] + p[6] * x + d * (p[13] + p[14] * x), p[9] + p[10] * x + d * p[15]
    say = np.where(real[at], np.exp(-((loss[at] + 1e-9) / s[:, None]) ** c[:, None] + plain[at] * clear[:, None]), 0)
    rest = np.where(others[at] > 0, np.exp(other - (worst[at] / s) ** c) * np.sqrt(others[at]), 0)
    every = np.column_stack([say, rest]); i = np.arange(len(x)); hit = pick[at]
    chance = np.where(hit == 10, others[at], 1) / (real[at].sum(1) + others[at])
    return np.log((1 - slip) * every[i, hit] / every.sum(1) + slip * chance)
fit = lambda at, start: minimize(lambda p: -likelihood(p, lichess[game], at).mean(), start, method='L-BFGS-B').x

best = fit(slice(None), np.r_[MODEL, np.zeros(5)])
print(len(games), 'games,', len(loss), 'moves'); print('const JUDGE =', [round(v, 3) for v in best.tolist()])

# To check it, every quarter of the players is judged by numbers fitted on the other three.
grid = np.arange(100, 2801, 100.)
evidence = lambda p: np.array([np.bincount(game, likelihood(p, convert(g, 0, 1)), len(games)) for g in grid]).T
new = np.zeros((len(games), len(grid)))
for f in range(4): new[pid % 4 == f] = evidence(fit(np.where(pid[game] % 4 != f)[0], best))[pid % 4 == f]
bell = lambda mean, below, above: -.5 * ((grid - mean) / np.where(grid < mean, below, above)) ** 2
# The way it was until December 2026, for comparison: MODEL, every game at 0.6, a start at 1100, results at 800, the mean.
WAYS = {'before': (evidence(MODEL) * .6, bell(1100, 1000, 1000), 800, True), 'now': (new, bell(*PRIOR), SPREAD, False)}
BLUR = np.exp(-.5 * ((grid[:, None] - grid) / STYLE) ** 2)
def read(log, mean):
    P = BLUR @ np.exp(log - log.max()); P /= P.sum(); lo, mid, hi = np.interp([.1, .5, .9], np.r_[0, np.cumsum(P)], np.r_[50, grid + 50])
    return P @ grid if mean else mid, lo, hi
# The moves are real. The results are drawn: Echo follows the player as on the site, and the better one wins as often as in
# ratings (true 400) or with twice as many upsets (true 800). It takes for granted that Echo plays at its label.
def play(way, true, seed=0, times=4):
    log_of, prior, spread, mean = WAYS[way]; rng = np.random.default_rng(seed); out = []
    people = sorted(((elo[pid == q].mean(), np.where(pid == q)[0]) for q in np.unique(pid) if (pid == q).sum() >= 3), key=lambda x: x[0])
    for a, (rating, mine) in enumerate(people):
        for _ in range(times):
            level = start = min((400, 800, 1200, 1700), key=lambda s: abs(s - rating - rng.normal(0, 300)))
            near = people[a + (1 if a == 0 or (a + 1 < len(people) and rng.random() < .5) else -1)][1]  # games 5 and on: a player next to them in rating
            log, row = prior.copy(), []
            for g in [*rng.permutation(mine), *rng.permutation(near)][:6]:
                want = read(log - prior + bell(start, 400, 400) + log_of[g] / 2, mean)[0]
                level += np.clip(round(want / 100) * 100 - level, -600, 600)
                won, e = rng.random() < 1 / (1 + 10 ** ((level - rating) / true)), 1 / (1 + 10 ** ((level - grid) / spread))
                log = log + log_of[g] + np.log(e if won else 1 - e); row.append((rating, *read(log, mean)))
            if len(row) == 6: out.append(row)
    return np.array(out)
for way in WAYS:
    for true in (400, 800):
        rows = play(way, true)
        for n in (1, 3, 6):
            r, e, lo, hi = rows[:, n - 1].T; say = []
            for a, b in ((400, 800), (800, 1500), (1500, 1900), (1900, 2700)):
                k = (r >= a) & (r < b); say.append(f'{a}-{b}: {(e - r)[k].mean():+.0f}, off by {abs(e - r)[k].mean():.0f}, range holds {100 * ((lo - 25 <= r) & (r <= hi + 25))[k].mean():.0f}%')
            print(f'{way}, upsets {true}, {n} game(s) |', ' | '.join(say))
