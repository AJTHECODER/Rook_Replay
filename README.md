# CheckBlitz

A chess learning website by Rook_Replay: play the bots (Stockfish), game review, puzzles, lessons, endgames, openings and more. Live at https://checkblitz.com.

- `public/` is the website Cloudflare Pages serves (build output directory: `public`, no build command).
- `public/_worker.js` handles logins, invite codes and the admin API. It needs a D1 binding named `DB`.
- `src/` holds the source files; `cd tools && npm install && npm run build` regenerates `public/`.
- `wrangler.jsonc` lets the same repo deploy as a Cloudflare Worker (D1 binding included).
- `schema.sql` creates the database tables.

## Licence

CheckBlitz is free software under the **GNU General Public License, version 3** (see `LICENSE`), the same licence as
Stockfish, Fairy-Stockfish and chessops, which it is built on. You may use, change and share it under that licence.
Credits for the engines, piece sets and chess data are on https://checkblitz.com/credits.

No passwords, tokens or keys are stored in this repository: they live in Cloudflare (Worker secrets and the D1 database).
