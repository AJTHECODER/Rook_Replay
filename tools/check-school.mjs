// Checks the chess school's exercises with Stockfish and writes src/school-exercises.json for the page.
//   node check-school.mjs          checks all of them (about 5 minutes) and writes the file
//   node check-school.mjs forks    checks one topic, shows more, and writes nothing
// What it checks is in check-exercises.mjs.
import TOPICS from './school-exercises.mjs';
import { checkAll } from './check-exercises.mjs';

const only = process.argv[2];
checkAll({ jobs: Object.entries(TOPICS).filter(([t]) => !only || t === only).flatMap(([t, list]) => list.map((x, i) => [`${t}-${i + 1}`, x])), only, file: 'school-exercises.json' });
