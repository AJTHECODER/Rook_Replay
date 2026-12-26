// The pop-up when a player runs out of something, and the messages at the parts that only Pro has.
import { asGuest, expect, newAccount, post, test } from './helpers.mjs';

const use = async (page, kind, n) => { for (let i = 0; i < n; i++) await post(page, '/api/quota', { kind, ref: 'test-' + i }); };
const box = page => page.locator('#limit-box'), pop = page => page.locator('#limit-pop');
const RESET = /at (midnight|\d+:\d\d)/; // the tests' own time zone ends its day at another hour than India
const rated = page => page.locator('#t-rated');

test('a free player: a pop-up each time they ask for more, which closes in every way and changes nothing', async ({ page }) => {
  await newAccount(page, { free: true });
  await use(page, 'puzzle', 15); await use(page, 'rush', 5);
  await page.goto('/puzzles');
  // The page has only just opened: a message in it, and no pop-up.
  await expect(box(page)).toContainText('You’ve used today’s 15 rated puzzles.');
  await expect(box(page)).toContainText(RESET);
  await expect(pop(page)).toHaveCount(0);

  await rated(page).click();
  await expect(pop(page)).toBeVisible();
  await expect(pop(page)).toHaveAccessibleName('You’ve used today’s 15 rated puzzles.');
  await expect(pop(page)).toHaveAccessibleDescription(/They reset at .* Do more with Pro/);
  await expect(pop(page).locator('svg')).toBeVisible();
  await expect(pop(page).getByRole('link', { name: 'See what Pro gives' })).toHaveAttribute('href', '/pro');
  await expect(pop(page)).not.toContainText(/Get Pro|buy|₹/i);
  await expect(pop(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(pop(page)).toHaveCount(0);
  await expect(page.locator('#status-text')).toContainText(RESET);
  await expect(rated(page)).toBeFocused();

  await page.keyboard.press('Enter'); // again, by keyboard
  await expect(pop(page)).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(pop(page)).toBeVisible(); // the second click of a double click
  await page.waitForTimeout(450);
  await pop(page).locator('h2').click();
  await expect(pop(page)).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(pop(page)).toHaveCount(0);

  await page.locator('#t-rush').click(); // something else that is used up
  await page.locator('#rush-start').click();
  await expect(pop(page)).toContainText('You’ve used today’s 5 Puzzle Sprint runs.');
  await pop(page).getByRole('button', { name: 'Close' }).click();
  await expect(pop(page)).toHaveCount(0);
  await expect(page.locator('#t-rush')).toHaveClass(/on/);
});

test('a visitor hears about a free account first', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles');
  await page.evaluate(() => localStorage.setItem('cb-guest-use', JSON.stringify({ day: new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), items: { puzzle: ['a', 'b', 'c'] } })));
  await page.reload();
  await expect(box(page)).toContainText('You’ve used today’s 3 free rated puzzles.');
  await rated(page).click();
  await expect(pop(page)).toContainText('You’ve used today’s 3 free rated puzzles.');
  await expect(pop(page)).not.toContainText('Pro');
  await expect(pop(page).getByRole('link')).toHaveText(['Sign up free']);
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
const MIDNIGHT = { en: 'midnight', hi: 'आधी रात', ta: 'நள்ளிரவு', de: 'Mitternacht', it: 'mezzanotte' };
for (const [zone, viewport] of [['Asia/Kolkata', { width: 320, height: 560 }], ['Europe/Berlin', { width: 360, height: 688 }]]) test.describe(zone, () => {
  test.use({ timezoneId: zone, viewport });
  test('game reviews: the pop-up fits on a small phone in every language', async ({ page }) => {
    await newAccount(page, { free: true });
    await use(page, 'review', 5);
    const { id } = await post(page, '/api/games', { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'white', preset: 'e1000', result: 'loss', key: 'limit-' + Date.now() });
    for (const [lang, words] of Object.entries(REVIEW)) {
      await page.goto('/other');
      await page.evaluate(l => localStorage.setItem('cb-lang', l), lang);
      await page.goto('/board?review=' + id);
      for (const w of words) await expect(pop(page)).toContainText(w);
      if (lang !== 'en') await expect(pop(page)).not.toContainText(/reset|unlimited|Review/);
      await expect(pop(page)).toContainText(zone === 'Asia/Kolkata' ? MIDNIGHT[lang] : /[78]:30/);
      expect(await pop(page).evaluate(d => [d.scrollHeight - d.clientHeight, d.scrollWidth - d.clientWidth]), `${lang}: all of it is on the screen`).toEqual([0, 0]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/review-${zone.slice(0, 4)}-${lang}.png` });
      await pop(page).getByRole('button').click();
      await expect(pop(page)).toHaveCount(0);
    }
  });
});
