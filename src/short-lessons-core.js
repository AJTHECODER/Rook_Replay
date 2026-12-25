// Which two-minute lesson belongs to which day: one a day, in the order of tools/short-lessons.mjs, and then again from the start.
import LESSONS from './short-lessons.json';

const START = Date.UTC(2026, 11, 25) / 86400000;
export { LESSONS };
// day: "2026-12-25".
export const lessonOf = day => { const n = Date.parse(day + 'T00:00:00Z') / 86400000 - START; return LESSONS[((n % LESSONS.length) + LESSONS.length) % LESSONS.length]; };
