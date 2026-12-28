# Find my Elo: how the numbers were made

`src/elo-find.js` judges a player's moves with `JUDGE`. The bots, and Echo on `/find-my-elo`, pick their moves with `MODEL`, an older
fit of the same kind; their levels are measured with it, so don't change it. These scripts fit and test them. The site doesn't need them to run.

1. `python3 games.py <two files of the dataset>` picks games by people of known rating from Lichess's open database
   (needs `pyarrow`).
2. `node judge.mjs 0 4`, `1 4`, `2 4` and `3 4`, at the same time: the site's own Stockfish looks at every move from the
   6th on (about an hour).
3. `python3 fit.py judged-*.jsonl` prints `JUDGE`, and how close the estimate gets for players it hasn't seen (a
   minute; needs `numpy` and `scipy`).
4. `node simulate.mjs 500,900,1300,1700,2100 5 4` lets simulated players play Echo.

Data: 1,248 rapid games of September 2025 from the Lichess open database (CC0), read from its copy on Hugging Face; 36,283 judged
moves. Nearly half are by people of about 300 to 1000 on Chess.com. (`MODEL` was fitted on 836 games, fewer of them by beginners and no short ones.)

## Why it guessed too high for beginners (changed in December 2026)

A player of about 600 was told 1150. On the moves of real people, the older sums put players of 400 to 800 some 500 points too high after
one game. Three causes: the guess started from 1100, the middle of the scale; `MODEL` reads people below about 900 some 200 points too high; and
easy moves in a game that was already won counted as strong ones. Now it starts from 700, the middle of Chess.com's players, with more room above than
below; `JUDGE` knows how decided a position is; and no number is shown before three games.

How close it gets. The moves are real, by people who were not used in the fit. The results are drawn, against an Echo that follows as on the site:
the first number is for results as sure as in ratings, the second for twice as many upsets.

| Rated | Games | Off by, before | Off by, now | Too high (+) or low, before | Now | Range holds it, now |
|---|---|---|---|---|---|---|
| 400 to 800 | 1 | 343, 385 | 278, 316 | +324, +365 | +233, +267 | 92%, 86% |
| | 3 | 199, 242 | 162, 197 | +145, +192 | +97, +125 | 94%, 88% |
| | 6 | 152, 190 | 128, 164 | +101, +142 | +74, +98 | 97%, 92% |
| 800 to 1500 | 3 | 191, 214 | 171, 195 | +20, +18 | -30, -29 | 96%, 92% |
| | 6 | 147, 178 | 136, 165 | +8, +4 | -29, -31 | 96%, 92% |
| 1500 to 1900 | 3 | 171, 204 | 194, 218 | -89, -114 | -101, -121 | 93%, 90% |
| | 6 | 114, 144 | 122, 167 | -67, -93 | -86, -113 | 98%, 92% |
| 1900 and up | 3 | 189, 226 | 181, 213 | -131, -172 | -71, -108 | 90%, 84% |
| | 6 | 136, 165 | 124, 152 | -98, -127 | -52, -78 | 99%, 92% |

A page that shows no number after one game is part of the change: a beginner's first number used to be off by 343 to 385, now by 162 to 197.

What to keep in mind:

- Ratings are converted from Lichess to Chess.com with `SCALE`, made from a published comparison of about 20,000 players
  (https://chessiro.com/chess-rating-converter). Below about 800 it is stretched on from there, so low numbers are the
  least certain.
- The people in the test played other people with a clock; Echo has none, and people may play better with time to think.
- The moves of a 600 and a 1000 look nearly the same, so for beginners most of the guess comes from the results. It is only as good as Echo's
  label, which was set by how much people lose per move and never by games against people of known rating. A 600
  who wins half their games against Echo at 1000 still comes out near 1000.
- A bot that draws its moves straight from `MODEL` loses more than people do from about 1000 up. So Echo aims higher than its label,
  like the other bots (`pickEchoMove` in `src/weak-play.js`). Before 25 December 2026 it didn't, and its 1600 played about 1300.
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

# Harder bots, and the levels from 2000 up (28 December 2026)

**Below 2000, and Echo.** Losing as much per move as people of the same rating made the bots too easy to beat. In the unaided games saved since
24 December the owner of the site, about 600 by their own account, scored 9.5 out of 13 against bots and Echo at 800 to 1200, and other players
9 out of 11 against bots at 200 to 800. Why isn't known: there is no clock in most of those games, and a bot's mistakes come at random, while a person's come
when the position is hard. So `playsAt` in `src/elo-find.js` makes every bot below 1900 play some levels up (600 plays as 850 did). Up to 800 that is
between the bots before 24 December and those after. **It is a judgement, not a fit**: few games, and nobody of confirmed rating. When there are more
games, change the numbers in `HARDER` only. The tables above are about the levels as measured, which are on the right in `HARDER`.

Echo moved along, so that a number means the same everywhere. A game against Echo from before (`v` 1 or 2) counts at what that level is called now.

| | Against the bot of 24 to 28 December | Against the one before 24 December |
|---|---|---|
| 400 | 65% (10 games) | 0% (14) |
| 600 | 85% (10) | 12% (13) |
| 800 | 67% (9) | 35% (13) |

Each level against the one 400 higher: 200 scores 24%, 600 39%, 1000 24% and 1400 21% (33 to 36 games each).

**From 2000 up.** Stockfish holds itself back by answering with a weaker move, but its lines still show the best ones. The page chose from the lines
("Balanced Variety"), so the limit did nothing: the 2000 bot scored 75% against Stockfish's real 2000 (12 games), 44% against its 2800 (8) and 83%
against the 1900 bot (12). Now its answer is played. 1900 scores 30% against 2000 (15), 2000 17% against 2400 (9), 2400 22% against 2800 (9). The variants had the
same fault; there a crazyhouse bot at 2000 still beat the one at 1900 in all 12 games. Bughouse already played the answer.
