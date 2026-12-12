# Rook_Replay

Chess and Chess960 against Stockfish, with invite-only accounts and an admin page.

- `public/` is the website Cloudflare Pages serves (build output directory: `public`, no build command).
- `public/_worker.js` handles logins, invite codes and the admin API. It needs a D1 binding named `DB`.
- `src/` holds the source files; `npm install && npm run build` regenerates `public/`.
- `schema.sql` creates the database tables.
