# Build a human opening book from real games: for each rating band, which moves people play
# in the first plies, kept only where enough games reach the position.
import pyarrow.parquet as pq, re, json, sys, collections, time
SRCS, OUT = sys.argv[1:-1], sys.argv[-1]
MAXPLY = 16
BANDS = [(0, 1000), (1000, 1400), (1400, 1800), (1800, 2200), (2200, 4000)]
MIN_NODE = 40      # games that must reach a position for it to be in the book
MIN_MOVE = 6       # games a move needs
MIN_SHARE = 0.04   # and at least 4% of the games from that position
TOP = 8
band_of = lambda e: next(i for i, (a, b) in enumerate(BANDS) if a <= e < b)
num_re = re.compile(r'^\d+\.+$')
t0 = time.time()
games = []  # (white band, black band, tuple of SAN)
skipped = collections.Counter()
for f, rg in ((f, rg) for f in map(pq.ParquetFile, SRCS) for rg in range(f.metadata.num_row_groups)):
    t = f.read_row_group(rg, columns=['Event', 'WhiteElo', 'BlackElo', 'TimeControl', 'movetext']).to_pydict()
    for ev, we, be, tc, mt in zip(t['Event'], t['WhiteElo'], t['BlackElo'], t['TimeControl'], t['movetext']):
        if not ev or not ev.startswith('Rated'): skipped['unrated'] += 1; continue
        try: base = int(tc.split('+')[0]); inc = int(tc.split('+')[1])
        except Exception: skipped['tc'] += 1; continue
        if base + 40 * inc < 180: skipped['bullet'] += 1; continue
        try: we, be = int(we), int(be)
        except Exception: skipped['elo'] += 1; continue
        mt = re.sub(r'\{[^}]*\}', ' ', mt)
        toks = []
        for x in mt.split():
            if num_re.match(x) or x in ('1-0', '0-1', '1/2-1/2', '*'): continue
            toks.append(sys.intern(x.rstrip('!?')))
            if len(toks) >= MAXPLY: break
        if len(toks) < 6: skipped['short'] += 1; continue
        games.append((band_of(we), band_of(be), tuple(toks)))
print('games', len(games), dict(skipped), f'{time.time()-t0:.0f}s', flush=True)
books = [dict() for _ in BANDS]
live = {()}   # positions reached by enough games of any rating
for ply in range(MAXPLY):
    allc = collections.defaultdict(collections.Counter)
    bandc = [collections.defaultdict(collections.Counter) for _ in BANDS]
    for wb, bb, toks in games:
        if len(toks) <= ply: continue
        pre = toks[:ply]
        if pre not in live: continue
        m = toks[ply]
        allc[pre][m] += 1
        bandc[wb if ply % 2 == 0 else bb][pre][m] += 1
    nxt = set()
    for pre, c in allc.items():
        for m, n in c.items():
            if n >= MIN_NODE: nxt.add(pre + (m,))
    for b in range(len(BANDS)):
        for pre, c in bandc[b].items():
            tot = sum(c.values())
            if tot < MIN_NODE: continue
            keep = [(m, n) for m, n in c.most_common(TOP) if n >= MIN_MOVE and n / tot >= MIN_SHARE]
            if keep: books[b][pre] = dict(keep)
    live = nxt
    print('ply', ply, 'live', len(live), [len(x) for x in books], f'{time.time()-t0:.0f}s', flush=True)
json.dump({'bands': [a for a, _ in BANDS], 'maxPly': MAXPLY,
           'books': [{' '.join(k): v for k, v in nodes.items()} for nodes in books]}, open(OUT, 'w'), separators=(',', ':'))
