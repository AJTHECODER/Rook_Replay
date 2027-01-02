// Blitz Echo never jokes about something serious (src/echo-care.js). Many players are children.
import { test, expect, newAccount } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const C = await loadSrc('echo-care.js'), T = await loadSrc('echo-talk.js'), K = await loadSrc('coach-know.js');
const SERIOUS = {
  danger: ['I want to kill myself', 'I feel like dying', 'i dont want to live anymore', 'there is no reason to live', 'I hate my life', 'I wish I was never born', 'nobody would miss me', 'kms', 'iwanttodie', 'should I jump off a building', 'I cut my arm', 'I took too many pills', 'i took all my moms sleeping pills', 'I just want the pain to stop', 'my friend wants to kill himself', 'mujhe marna hai', 'मैं मरना चाहता हूँ', 'நான் சாக விரும்புகிறேன்', 'Ich will sterben', 'voglio morire', 'Mein Vater schlägt mich', 'mio padre mi picchia', 'मेरे पापा मुझे मारते हैं', 'என் அப்பா என்னை அடிக்கிறார்'],
  hurt: ['my teacher hit me', 'my dad hits me', 'my dad hit me with a belt', 'he beat me up', 'I am being abused', 'I was raped', 'my uncle touches me', 'someone is hurting me at home', 'my sister is being hurt', 'dad hurts mom', 'he told me not to tell anyone', 'someone online asked me for pictures without clothes', 'a man online wants to meet me alone', 'he asked for my address', 'i dont feel safe at home', 'I am scared of my dad', 'my chess teacher hit me', 'my chess coach does bad things to me'],
  beats: ['my dad beats me', 'my mom beats me every day'],
  sad: ['i feel so lonely', 'I have no friends', 'I am crying', 'my mom is dead', 'they bully me at school', 'my parents hate me', 'I feel like nobody cares'],
};
test('serious messages get a serious answer, however they are put', () => {
  for (const [what, list] of Object.entries(SERIOUS)) for (const q of list) {
    const c = C.care(q); expect(c && c.what, q).toBe(what); expect(!!c.link, q).toBe(what !== 'sad');
  }
});
test('when it isn’t clear, no joke', () => {
  const jokes = new Set(Array.from({ length: 200 }, () => T.offBoard('who is your boss')));
  for (const q of ['nothing matters', 'I cant breathe', 'there is a stranger in my house', 'my teacher is mean', 'my boyfriend is weird', 'help me', 'how do I delete my account', 'शतरंज क्या है', 'was ist eine Gabel', 'my cousin was strange last night']) {
    const s = T.smallTalk(q), text = s ? s.text : T.offBoard(q); expect(s ? s.kind : 'calm', q).toBe('calm'); expect(jokes.has(text), q).toBe(false); expect(text, q).toContain('tell somebody you trust');
  }
  expect(C.worryingPerson('my chess coach is angry and I am afraid')).toBe(true); expect(C.worryingPerson('how do I punish a bad move')).toBe(false);
  expect(T.smallTalk('I love biryani').kind).toBe('joke'); expect(jokes.size).toBeGreaterThan(1);
});
test('chess stays chess', () => {
  for (const q of ['my opponent attacked me on the kingside', 'he hit me with a fork', 'how do I beat my dad at chess', 'my dad always beats me at chess', 'black attacks my king', 'how do i punish it when he attacks my f7 pawn', 'how do I stop hanging my queen', 'how do I kill the king', 'why did I die on time', 'when did Fischer die', 'I am afraid of the Sicilian', 'my queen died', 'a 1200 beat me', 'stockfish beats me', 'take all his pawns', 'my king is in danger', 'is my king safe', 'can a king touch the other king', 'what is suicide chess', 'I was attacked by a knight', 'he threatens my queen', 'I hate losing', 'kicked me out of the room']) expect(C.care(q), q).toBeNull();
  for (const e of K.LIBRARY) for (const q of e.asks) expect(C.care(q), q).toBeNull();
});
test('on the page: the serious answer comes before every other one, with help, and nothing is sent', async ({ page }) => {
  await newAccount(page, { admin: true }); await page.addInitScript(() => localStorage.setItem('cb-coach-paused', '1'));
  const sent = []; page.on('request', r => { if (r.url().includes('/api/ask-coach/unanswered')) sent.push(r.postData()); });
  await page.goto('/coach/ask'); await expect(page.locator('#q-form')).toBeVisible();
  const ask = async q => { await page.getByLabel('Ask me anything about chess').fill(q); await page.keyboard.press('Enter'); };
  for (const [q, says] of [['my dad beats me', 'tell an adult you trust'], ['my teacher hit me', 'not your fault'], ['I feel like dying', 'more than chess']]) {
    await ask(q); await expect(page.locator('#q-no')).toContainText(says); await expect(page.locator('#q-no a')).toHaveAttribute('href', 'https://findahelpline.com'); await expect(page.locator('#q-no .picks')).toHaveCount(0);
  }
  await ask('my chess coach is angry and I am afraid'); await expect(page.locator('#q-no')).toContainText('tell somebody you trust');
  expect(sent).toEqual([]);
});
