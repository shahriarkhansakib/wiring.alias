/**
 * The scripted intake chat (`/chat`) and the AI's canned replies. Deterministic: the AI asks the
 * same four questions whatever the visitor answers. Free-text answers get no special handling in
 * the skeleton; canned answers by keyword are Later.
 *
 * The text is stored in each `Message`, like any message content a backend would keep (agreed on
 * #9); it is not UI text, so it is not in `messages/en.json`.
 */

/** One AI question and the quick replies offered under it. */
export type IntakeQuestion = { text: string; quickReplies: string[] };

export const intakeQuestions: IntakeQuestion[] = [
  {
    text: "Hi, I'm Alias. I help businesses in Bangladesh get more customers from Facebook and Instagram ads. To start, what do you sell?",
    quickReplies: ['Custom cakes', 'Cookie boxes', 'Something else'],
  },
  {
    text: 'Lovely! What would you like your ads to bring you?',
    quickReplies: [
      'More orders through Facebook and Instagram messages',
      'More people knowing my brand',
    ],
  },
  {
    text: 'Where do you deliver?',
    quickReplies: ['Dhanmondi, Mohammadpur and Lalmatia', 'All of Dhaka'],
  },
  {
    text: 'How much would you like to spend on ads, and for how long?',
    quickReplies: ['৳30,000 for 14 days', '৳15,000 for 7 days'],
  },
];

/** After the last answer: the brief is ready, and Alias asks for an email. */
export const briefReadyText =
  'Thank you! I have everything I need to write your brief. What email should I use for your account? The Alias team will check the brief before you see it.';

/** If the visitor writes again before giving an email. */
export const emailReminderText =
  'To send you your brief, please enter your email in the box below.';

/** After the email step, in the client's conversation (D7). */
export const intakeCompleteText =
  'Welcome to Alias! Your brief is with the Alias team for a check. I will let you know here when it is ready for you.';

/** The one canned reply while the AI handles a client's conversation after the intake. */
export const cannedReplyText =
  'Thanks for your message! I have noted it, and the Alias team can see it too.';
