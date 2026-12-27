# Picks the games to fit on: rated rapid games (10 to 20 minutes) from Lichess's open database, September 2025
# (https://huggingface.co/datasets/Lichess/standard-chess-games, CC0). Up to 10 players per 100 rating points (30 from 900
# to 1400, about 300 to 1000 on Chess.com, where most new players are) with 4 games each of at least 13 moves, opponents within 150 points, settled ratings only. Player names are not kept.
#   python3 games.py train-00005-of-00062.parquet train-00040-of-00062.parquet
import collections, json, random, re, sys
import pyarrow.compute as pc, pyarrow.parquet as pq

random.seed(7)
COLUMNS = ['White', 'Black', 'WhiteElo', 'BlackElo', 'WhiteRatingDiff', 'BlackRatingDiff', 'TimeControl', 'Termination', 'Result', 'movetext']
moves = lambda text: max([0, *map(int, re.findall(r'(\d+)\. ', text))])
players = collections.defaultdict(list)
for name in sys.argv[1:]:
    f = pq.ParquetFile(name)
    for s in range(0, f.metadata.num_row_groups, 100):
        t = f.read_row_groups(range(s, min(s + 100, f.metadata.num_row_groups)), columns=COLUMNS)
        for r in t.filter(pc.match_substring_regex(t['TimeControl'], r'^(600|900|1200)\+\d+$')).to_pylist():
            w, b = r['WhiteElo'], r['BlackElo']
            if not w or not b or abs(w - b) > 150 or r['Termination'] not in ('Normal', 'Time forfeit'): continue
            if r['WhiteRatingDiff'] is None or r['BlackRatingDiff'] is None or moves(r['movetext']) < 13: continue
            for me, you in (('White', 'Black'), ('Black', 'White')):
                if abs(r[me + 'RatingDiff']) <= 14: players[name, r[me]].append((r[me + 'Elo'], r[you + 'Elo'], me[0].lower(), r['Result'], r['movetext']))
bands = collections.defaultdict(list)
for games in players.values():
    if len(games) >= 4: bands[games[0][0] // 100].append(random.sample(games, 4))
out, pid = [], 0
for band in sorted(bands):
    if not 5 <= band <= 27: continue
    random.shuffle(bands[band])
    for i, games in enumerate(bands[band][:30 if 9 <= band < 14 else 10]):
        pid += 1
        for elo, opp, color, res, text in games:
            words = re.sub(r'\d+\.+', '', re.sub(r'\{[^}]*\}', '', text)).split()
            out.append(dict(pid=pid, elo=elo, opp=opp, color=color, res=res, test=i % 2, sans=[re.sub(r'[?!]+$', '', w) for w in words if w not in ('1-0', '0-1', '1/2-1/2', '*')]))
random.shuffle(out)
json.dump(out, open('games.json', 'w'))
print(len(out), 'games')
