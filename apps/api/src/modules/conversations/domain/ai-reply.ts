export const CANNED_AI_REPLY_TEXT =
  'Thanks for your message! I have noted it, and the Alias team can see it too.';

export function buildWelcomeGreetingText(organisationName?: string | null): string {
  const trimmed = organisationName?.trim();
  if (trimmed) {
    return `Hi! Tell me what you want to promote for ${trimmed} and I will help put together your campaign brief.`;
  }
  return 'Hi! Tell me what you want to promote and I will help put together your campaign brief.';
}
