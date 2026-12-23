// Which lessons each plan can open. Guests: the first lesson of every section. Free: the basics plus the first
// tactics, mates and endgame idea. Pro: everything. (tier: 'guest', 'free' or 'pro')
import LESSONS from './lesson-data.json';

const FREE_PER_GROUP = { 'The pieces': 99, 'Special rules': 99, 'Opening principles': 99, 'Tactics': 4, 'Checkmate patterns': 3, 'Endgame ideas': 1 };
export function lessonOpenFor(l, tier) {
  if (tier === 'pro') return true;
  const i = LESSONS.filter(x => x.group === l.group).indexOf(l);
  return i < (tier === 'guest' ? 1 : (FREE_PER_GROUP[l.group] ?? 1));
}
