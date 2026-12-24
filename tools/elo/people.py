# Games by real people near a few Chess.com rapid levels, for facts.mjs. One player of each game, each game by someone else.
#   python3 people.py train-00005-of-00062.parquet 40 > people.jsonl     (see games.py for the data)
import collections, json, re, sys
import pyarrow.compute as pc, pyarrow.parquet as pq

LEVELS = {400: 980, 1000: 1429, 1600: 1866}  # Chess.com rapid: Lichess rapid (SCALE in elo-find.js)
f, want, got = pq.ParquetFile(sys.argv[1]), int(sys.argv[2]), collections.defaultdict(set)
COLUMNS = ['White', 'Black', 'WhiteElo', 'BlackElo', 'WhiteRatingDiff', 'BlackRatingDiff', 'TimeControl', 'Termination', 'movetext']
for s in range(50, f.metadata.num_row_groups, 7):
    if len(got) == 3 and all(len(v) >= want for v in got.values()): break
    t = f.read_row_group(s, columns=COLUMNS)
    for r in t.filter(pc.match_substring_regex(t['TimeControl'], r'^(600|900|1200)\+\d+$')).to_pylist():
        if not r['WhiteElo'] or not r['BlackElo'] or abs(r['WhiteElo'] - r['BlackElo']) > 150 or r['Termination'] not in ('Normal', 'Time forfeit') or r['movetext'].count('. ') < 20: continue
        for level, elo in LEVELS.items():
            for me in ('White', 'Black'):
                d = r[me + 'RatingDiff']
                if abs(r[me + 'Elo'] - elo) > 40 or d is None or abs(d) > 14 or len(got[level]) >= want or r[me] in got[level]: continue
                got[level].add(r[me])
                words = re.sub(r'\d+\.+', '', re.sub(r'\{[^}]*\}', '', r['movetext'])).split()
                print(json.dumps(dict(who=f'people:{level}', color=me[0].lower(), sans=[re.sub(r'[?!]+$', '', w) for w in words if w not in ('1-0', '0-1', '1/2-1/2', '*')])))
                break
