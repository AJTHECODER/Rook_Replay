# Find my Elo: how the numbers were made

`src/elo-find.js` judges a player's moves with `MODEL`, and Echo, the bot on `/find-my-elo`, picks its own moves with the
same numbers. These scripts fit and test them. The site doesn't need them to run.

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
- The site's other bots are not on this scale. Judged the same way, the 400 and 1000 bots play like people rated about
  1900 or more, and the 1600 bot like 2300: they nearly always see a free piece and rarely choose a slightly worse move.
