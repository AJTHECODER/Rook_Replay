// The database gives no answer (its daily limit was used up on 31 December 2026, and the whole site was down). The built worker is asked directly here, with a database that always fails.
import { test, expect } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LIMIT = 'D1_ERROR: Your account has exceeded D1\u2019s free tier daily row read limit.';
const fails = async () => { throw new Error(LIMIT); };
const statement = { bind: () => statement, first: fails, all: fails, run: fails, raw: fails };
const env = {
  DB: { prepare: () => statement, batch: fails, exec: fails },
  ASSETS: { fetch: async r => new Response('<main>file ' + new URL(r.url).pathname + '</main>', { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"1"' } }) },
};
let worker;
test.beforeAll(async () => {
  globalThis.caches ||= { default: { match: async () => undefined, put: async () => {} } };
  const m = (await import(pathToFileURL(fileURLToPath(new URL('../public/_worker.js', import.meta.url))).href)).default;
  worker = m.fetch ? m : m.default; // Playwright may wrap it once more
});
const ask = async (path, { cookie = 'rr_session=abc', method = 'GET' } = {}) => {
  const later = [];
  const res = await worker.fetch(new Request('https://checkblitz.com' + path, { method, headers: { cookie, 'user-agent': 'test' }, redirect: 'manual' }), env, { waitUntil: p => later.push(p) });
  await Promise.all(later); // nothing left behind may fail either
  return res;
};

test('pages that need nothing from the database still open for someone who is logged in', async () => {
  for (const [path, file] of [['/', '/home'], ['/board', '/'], ['/puzzles', '/puzzles'], ['/lessons', '/lessons'], ['/analysis', '/analysis'], ['/playing', '/playing'], ['/coach', '/coach'], ['/privacy', '/privacy'], ['/tour', '/tour']]) {
    const res = await ask(path);
    expect(res.status, path).toBe(200);
    expect(await res.text(), path).toContain(`file ${file}<`);
    expect(res.headers.get('set-cookie'), path + ' doesn\u2019t log anyone out').toBeNull();
  }
});
test('and for a visitor', async () => {
  expect(await (await ask('/', { cookie: '' })).text()).toContain('file /welcome<');
  expect((await ask('/puzzles', { cookie: '' })).status).toBe(200);
});
test('a page that needs the database says it is taking a break, and never shows what is for one person or for admins', async () => {
  for (const path of ['/admin', '/stats', '/profile', '/year', '/friends', '/games/1-a-vs-b', '/games']) {
    const res = await ask(path), text = await res.text();
    expect(res.status, path).toBe(503);
    expect(res.headers.get('retry-after'), path).toBe('300');
    expect(res.headers.get('cache-control'), path).toBe('no-store');
    expect(text, path).toContain('taking a break');
    expect(text, path).not.toContain('D1');
  }
});
test('the API still answers with an error, so a page keeps an unsaved game', async () => {
  const res = await ask('/api/me');
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'Something went wrong.' });
});
