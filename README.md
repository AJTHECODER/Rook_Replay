# Chess Ascent

Chess and Chess960 against Stockfish, with invite-only accounts and an admin page.

- `public/` is the website Cloudflare Pages serves (build output directory: `public`, no build command).
- `public/_worker.js` handles logins, invite codes and the admin API. It needs a D1 binding named `DB`.
- `src/` holds the source files; `cd tools && npm install && npm run build` regenerates `public/`.
- `wrangler.jsonc` lets the same repo deploy as a Cloudflare Worker (D1 binding included).
- `schema.sql` creates the database tables.
