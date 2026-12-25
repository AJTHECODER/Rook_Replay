# Find my Elo: how the numbers were made

`src/elo-find.js` judges a player's moves with `MODEL`, and Echo, the bot on `/find-my-elo`, picks its own moves with the
same numbers, aiming a bit higher. These scripts fit and test them. The site doesn't need them to run.

1. `python3 games.py <two files of the dataset>` picks games by people of known rating from Lichess's open database
   (needs `pyarrow`).
2. `node judge.mjs 0 4`, `1 4`, `2 4` and `3 4`, at the same time: the site's own Stockfish looks at every move from the
   6th on (about 40 minutes).
3. `python3 fit.py judged-*.jsonl` prints `MODEL`, and how close the estimate gets for players it hasn't seen (needs
   `numpy` and `scipy`).
4. `node simulate.mjs 500,900,1300,1700,2100 5 4` lets simulated players play Echo.

Data: 836 rapid games of September 2025 from the Lichess open database (CC0), read from its copy on Hugging Face; 26,061
judged moves.

How close it gets, from moves alone, for people who were not used in the fit (average distance from the real rating):

| Games | Everyone | Range holds it | Rated 500 to 1900 | Range holds it |
|---|---|---|---|---|
| 1 | 492 | 67% | 317 | 92% |
| 2 | 403 | 71% | 285 | 93% |
| 4 | 319 | 73% | 235 | 90% |

With 20 simulated players (500, 900, 1300, 1700 and 2100, four each) in full games against Echo, it was off by 366 after
one game, 234 after three and 165 after five, and the range held the real level for 19 of 20. That is a kinder test: the
simulated players go wrong exactly as `MODEL` says people do. It shows that the whole thing hangs together.

What to keep in mind:

- Ratings are converted from Lichess to Chess.com with `SCALE`, made from a published comparison of about 20,000 players
  (https://chessiro.com/chess-rating-converter). Below about 800 it is stretched on from there, so low numbers are the
  least certain.
- The people in the test played other people with a clock. Nobody of known rating has played Echo yet.
- A bot that draws its moves straight from `MODEL` loses more than people do from about 1000 up. So Echo aims higher than its label,
  like the other bots (`pickEchoMove` in `src/weak-play.js`). Before 25 December 2026 it didn't, and its 1600 played about 1300.
  The simulated games above are from then.
- From 1900 up Echo is set by games against Stockfish's own limit (`sf:2200` in `bots.mjs`). Above 2200 it is not measured.

# The other bots below 2000

They pick their moves the same way (`pickHumanMove` in `src/weak-play.js`), with `AIM` turning a bot's rating into the Echo level
that loses as much per move as people of that rating. Variants and Bughouse still use the older `pickWeakMove`.

1. `python3 people.py <a file of the dataset> 32 > people.jsonl` takes 32 games each by people of about 400, 1000 and 1600.
2. `node look.mjs 0 4 people.jsonl > look-0.jsonl`, and the same for 1, 2 and 3: Stockfish looks at every second move (3 minutes).
3. `node calibrate.mjs look-*.jsonl` prints how much people, the older bots, the bots and Echo lose in those positions.
4. `node bots.mjs 12 old:400 new:600 > games.jsonl` lets bots play each other (about 20 seconds a game).

Winning chances lost per move, in the same 1,104 positions:

| Rating | People | Older bot | Bot now |
|---|---|---|---|
| 400 | 8.1% | 5.7% | 8.1% |
| 1000 | 5.8% | 5.5% | 5.8% |
| 1600 | 3.3% | 3.5% | 3.3% |

Against each other the older 400, 600, 800 and 1000 bots all played like the new 1000 (59%, 55%, 58% and 56%, 16 to 38 games each):
they nearly never missed a chance to punish a mistake. The new 600 scores 57% against the new 400 and scored 17% against the
older one (54 and 57 games). The new 1900 scored 50% against the 2000 bot, which is Stockfish's own limit (13 games).

`AIM` was measured at three ratings. Below 400 and between them it's a straight line.
