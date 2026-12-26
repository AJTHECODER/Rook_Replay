# CheckBlitz

A chess learning website by Rook_Replay: play the bots (Stockfish), game review, puzzles, lessons, endgames, openings and more. Live at https://checkblitz.com.

- `public/` is the website Cloudflare Pages serves (build output directory: `public`, no build command).
- `public/_worker.js` handles logins, invite codes and the admin API. It needs a D1 binding named `DB`.
- `src/` holds the source files; `cd tools && npm install && npm run build` regenerates `public/`.
- `wrangler.jsonc` lets the same repo deploy as a Cloudflare Worker (D1 binding included).
- `schema.sql` creates the database tables.

## Checks

Every pull request is tested by `.github/workflows/checks.yml`: `public/` must match `src/`, and the tests in `tests/`
must pass in Chrome and in Safari's engine. They run on a private copy of the site with an empty database. To run them:
`cd tests && npm install && npx playwright install chromium webkit && npm test`.

## Licence

CheckBlitz is free software under the **GNU General Public License, version 3** (see `LICENSE`), the same licence as
Stockfish, Fairy-Stockfish and chessops, which it is built on. You may use, change and share it under that licence.
Credits for the engines, piece sets and chess data are on https://checkblitz.com/credits.
Piece sets, fonts and data by other people keep their own licences, listed there. The pieces drawn for CheckBlitz (Brass, Pirates, Reef,
Origami, and the king and queen of Islands) are under the GPL version 3 like the code. The files in `public/engine/` are unchanged copies
from npm: `stockfish` 19.0.2, `fairy-stockfish-nnue.wasm` 1.1.12 and `stockfish.js` 10.0.2.

No passwords, tokens or keys are stored in this repository: they live in Cloudflare (Worker secrets and the D1 database).
