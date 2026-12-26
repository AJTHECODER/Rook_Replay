// The messages at a daily limit and at the parts that only Pro has: they say what is going on, bring up Pro once a day, and can be closed.
import { asGuest, expect, newAccount, post, test } from './helpers.mjs';

const use = async (page, kind, n) => { for (let i = 0; i < n; i++) await post(page, '/api/quota', { kind, ref: 'test-' + i }); };
const box = page => page.locator('#limit-box');
const close = page => page.getByRole('button', { name: 'Close', exact: true });
// The day in the tests' own time zone ends at another hour than in India.
const RESET = /at (midnight|\d+:\d\d)/;

test('a free player: Pro comes up with the first limit of the day, and later limits only say when they reset', async ({ page }) => {
  await newAccount(page, { free: true });
  await use(page, 'puzzle', 15); await use(page, 'gif', 3);
  await page.goto('/puzzles');
  await expect(page.locator('#status-text')).toContainText(RESET);
  await expect(box(page)).toContainText('You’ve used today’s 15 rated puzzles.');
  await expect(box(page)).toContainText(RESET);
  await expect(box(page)).toContainText('Do more with Pro');
  await expect(box(page).getByRole('link', { name: 'See what Pro gives' })).toHaveAttribute('href', '/pro');
  await expect(box(page)).not.toContainText(/Get Pro|buy|₹/i);
  await close(page).click();
  await expect(box(page)).toBeEmpty();
  // The same limit again, and another one on another page: the limit, without Pro.
  await page.reload();
  await expect(box(page)).toContainText('You’ve used today’s 15 rated puzzles.');
  await expect(box(page)).not.toContainText('Pro');
  await page.goto('/gif');
  await expect(box(page)).toContainText('You’ve used today’s 3 GIFs and videos.');
  await expect(box(page)).not.toContainText('Pro');
  // The next day it may come up again.
  await page.evaluate(() => localStorage.setItem('cb-pro-said', '2020-01-01 x'));
  await page.reload();
  await expect(box(page)).toContainText('Do more with Pro');
});

test('a visitor hears about a free account first', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles');
  await page.evaluate(() => localStorage.setItem('cb-guest-use', JSON.stringify({ day: new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), items: { puzzle: ['a', 'b', 'c'] } })));
  await page.reload();
  await expect(box(page)).toContainText('You’ve used today’s 3 free rated puzzles.');
  await expect(box(page)).toContainText(RESET);
  await expect(box(page).getByRole('link')).toHaveText(['Sign up free']);
  await page.goto('/puzzles?mode=mistakes');
  await expect(box(page).getByRole('link')).toHaveText(['Sign up free']);
  await page.goto('/mates');
  await page.locator('.list button', { hasText: 'Pro' }).first().click();
  await expect(page.locator('.next')).toContainText('New accounts get Pro free for 7 days');
  await expect(page.locator('.next .btn')).toHaveAttribute('href', /signup=1/);
  await page.goto('/lessons?l=reti');
  await expect(page.locator('#l-text').getByRole('link')).toHaveText(['Sign up free']);
});

const REVIEW = {
  en: ['You’ve used today’s 5 game reviews.', 'Do more with Pro', 'See what Pro gives', 'Close'],
  hi: ['आज के 5 गेम रिव्यू पूरे हो गए।', 'Pro के साथ और भी बहुत कुछ करें', 'देखें, Pro में क्या मिलता है', 'बंद करें'],
  ta: ['இன்றைய 5 ஆட்ட அலசல்களைப் பயன்படுத்திவிட்டீர்கள்.', 'Pro உடன் இன்னும் நிறைய செய்யுங்கள்', 'Pro-இல் என்ன உள்ளது?', 'மூடு'],
  de: ['Du hast deine 5 Partieanalysen für heute verbraucht.', 'Mehr machen mit Pro', 'Das bietet Pro', 'Schließen'],
  it: ['Hai usato le 5 analisi di oggi.', 'Fai di più con Pro', 'Scopri cosa offre Pro', 'Chiudi'],
};
for (const zone of ['Asia/Kolkata', 'Europe/Berlin']) test.describe(zone, () => {
  test.use({ timezoneId: zone, viewport: { width: 360, height: 688 } });
  test('the game review limit fits on a phone, closes, and comes in every language', async ({ page }) => {
    await newAccount(page, { free: true });
    await use(page, 'review', 5);
    const { id } = await post(page, '/api/games', { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'white', preset: 'e1000', result: 'loss', key: 'limit-' + Date.now() });
    for (const [lang, words] of Object.entries(REVIEW)) {
      await page.goto('/other');
      await page.evaluate(l => { localStorage.removeItem('cb-pro-said'); localStorage.setItem('cb-lang', l); }, lang);
      await page.goto('/board?review=' + id);
      const flash = page.locator('#flash');
      for (const w of words) await expect(flash).toContainText(w);
      if (lang !== 'en') await expect(flash).not.toContainText(/reset|unlimited|Review/);
      await expect(flash).toContainText(zone === 'Asia/Kolkata' ? { en: 'midnight', hi: 'आधी रात', ta: 'நள்ளிரவு', de: 'Mitternacht', it: 'mezzanotte' }[lang] : /[78]:30/);
      const b = await flash.boundingBox();
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(360);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/review-${zone.slice(0, 4)}-${lang}.png` });
      await flash.getByRole('button').click();
      await expect(flash).toBeHidden();
    }
  });
});
