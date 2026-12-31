# Working on CheckBlitz

- **Never crawl or bulk-test the live site (checkblitz.com).** On 31 December 2026 the whole site went down because thousands of its pages were
  opened in one go and used up the database's daily limit. Test on the private copy (`cd tests && npm test`), which has its own empty database.
  To check something on the live site after an update, open at most 5 pages.
- A page must not read a whole table for every visit. Keep lists that everybody sees in the cache (see `publicGameList` in `src/worker.js`), and
  give columns that are searched an index.
- A page that needs nothing from the database must still open when the database gives no answer (`tests/no-database.spec.mjs`).
- Edit `src/`, then `cd tools && npm run build`, and commit `public/` with it.
- Others may be working on the same code: fetch `main` before starting and before pushing.
