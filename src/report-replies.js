// The automatic answers people see right after they send a report or a contact message. Ready-made words, no AI.
// They never promise an answer, a fix or a time, and only the person who sent the report sees them.
const SHOWN = 'This is an automatic reply.';

// kind: 'player' (their profile or a chat message), 'page' (a shared game or puzzle) or 'club'.
export function reportReply(reason, kind, blocked) {
  const it = kind === 'club' ? 'the club' : kind === 'page' ? 'this page' : 'what happened';
  const said = {
    cheating: 'A person will look at it. Winning a lot doesn’t always mean cheating, so we check before we do anything.',
    username: 'A person will look at the name.',
    behaviour: `A person will look at ${it}. ` + (kind === 'player' && !blocked ? 'You don’t have to answer someone who is unkind, and you can block them. ' : '') + 'If anyone makes you feel unsafe, tell an adult you trust.',
    pretending: `A person will look at ${it}. Never give anyone your password or private details, whoever they say they are.`,
    other: `A person will look at ${it}.`,
  }[reason];
  return `Your report was sent. ${said}\n\n${kind === 'club' ? 'Nobody in the club is' : 'The player isn’t'} told about your report. ${SHOWN} You may not hear from us again about it.`;
}

const CONTACT = {
  help: ['Thank you for your question!', 'It has arrived, and a person will read it.'],
  bug: ['Thank you for telling us about this problem!', 'Your message has arrived, and a person will read it. Until then, it can help to reload the page or try another browser.'],
  idea: ['Thank you for your idea!', 'It has arrived, and a person will read it. We can’t build every idea, but we’re glad to have them all.'],
  payment: ['Thank you for your message!', 'It has arrived, and a person will read it. If you have a receipt, keep it: the payment ID on it helps us find your payment. We never need your password or card number.'],
  refund: ['Your refund request has arrived.', 'A person will read it. If you left out your username or the date you paid, please send them in another message. The Refunds page, linked below, says how refunds work.'],
  other: ['Thank you for your message!', 'It has arrived, and a person will read it.'],
};
// username: the account they were logged in to; email: the address they gave. Either can be missing.
// ticket: the number of the message, which the owner sees next to it on /admin.
export function contactReply(topic, username, email, ticket) {
  const [title, text] = CONTACT[topic];
  const here = `at the top of CheckBlitz when you’re logged in as ${username}`;
  const back = username && email ? `If we have news for you, it will come to ${email} or show ${here}.`
    : username ? `If we have news for you, it will show ${here}.`
      : email ? `If we write back, it will be to ${email}.`
        : 'You weren’t logged in and didn’t leave an email address, so we can’t write back. If you’d like an answer, log in or add your email address and send it again.';
  return { title, ticket, lines: [text, back, SHOWN] };
}
