// The updates testers can try on the private test page before everyone gets them. Only the worker reads this list.
// An update is ordinary code in this repository. While it is here, src/beta.js answers its addresses (`paths`: its pages and its API) only
// for testers and admins; for anyone else they don't exist. On /admin each one is "Testers", "Everyone" or "Off" (then only admins).
// To add one: build it as usual, put it in this list, and put what leads to it from a public page (`on`) between
// <!--update:id--> and <!--/update:id-->: that part is only there for everyone's updates.
// What it saves goes into the same database as everything else, so it must not touch ratings, streaks or boards while it is being tried.
// When it has been public for a while, take it out of the list and its marks out of the page.
export const UPDATES = [
  { id: 'past-self', name: 'Play your past self', text: 'A bot made from your own saved games. It opens like you did and plays at about the strength you had.',
    start: '/legends/you', paths: /^\/legends\/you(\.html)?\/?$|^\/api\/past-self$/, on: ['/legends'], account: true },
  { id: 'ask-coach', name: 'Blitz Echo', text: 'Every game has an echo. Our chess chatbot: ask for the best move, who is winning, about your own games, why you lost, ideas and rules, when a famous game was played, and how often a move is played.',
    start: '/coach/ask', paths: /^\/coach\/ask(\.html)?\/?$|^\/api\/ask-coach(\/|$)/, on: ['/coach'], account: true },
];
export const STAGES = ['testers', 'everyone', 'off'];
