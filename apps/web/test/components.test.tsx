import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { ChatBubble } from '../src/components/chat-bubble';
import { Money } from '../src/components/money';

/** Renders a component to HTML inside the same next-intl setup the app uses. */
function render(node: ReactNode): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="Asia/Dhaka" messages={messages}>
      {node}
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Money and ChatBubble rendered to HTML', () => {
  describe('happy paths', () => {
    it('Money renders 125000 poisha as ৳1,250.00 with tabular-nums', () => {
      expect(render(<Money amount={125_000} />)).toBe(
        '<span class="tabular-nums">৳1,250.00</span>',
      );
    });

    it('ChatBubble shows the time in Dhaka time, in a <time> with the ISO string', () => {
      const html = render(
        <ChatBubble author="client" authorName="Nusrat" sentAt="2026-03-14T09:05:00Z" text="Hi" />,
      );
      expect(html).toContain('<time dateTime="2026-03-14T09:05:00Z">3:05');
      expect(html).toContain('PM</time>');
    });
  });

  describe('edge cases', () => {
    it('Money renders zero and a crore-range amount', () => {
      expect(render(<Money amount={0} />)).toContain('৳0.00');
      expect(render(<Money amount={1_234_567_890} />)).toContain('৳1,23,45,678.90');
    });

    it('ChatBubble renders HTML in a message as text, never as markup', () => {
      const html = render(
        <ChatBubble
          author="ai"
          authorName="Alias"
          sentAt="2026-03-14T09:05:00Z"
          text="<b>hi</b>"
        />,
      );
      expect(html).toContain('&lt;b&gt;hi&lt;/b&gt;');
      expect(html).not.toContain('<b>hi</b>');
    });
  });

  describe('error cases', () => {
    // The type is `number`, so a fraction or a negative number type-checks; the runtime guard in
    // formatBdt is what stops it. These prove the guard.
    it.each([
      ['a fraction of a poisha', 1.5],
      ['a negative amount', -1],
      ['NaN', Number.NaN],
    ])('Money throws on %s', (_label, amount) => {
      expect(() => render(<Money amount={amount} />)).toThrow();
    });

    it('ChatBubble with an invalid date shows the text without a time, and logs nothing', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const html = render(
        <ChatBubble author="staff" authorName="Afridi" sentAt="not a date" text="Hello" />,
      );
      expect(html).toContain('Hello');
      expect(html).not.toContain('<time');
      expect(error).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    });

    it('ChatBubble shows no time for an ISO string without an offset (local time differs per runtime)', () => {
      const html = render(
        <ChatBubble author="client" authorName="Nusrat" sentAt="2026-03-14T09:05:00" text="Hi" />,
      );
      expect(html).toContain('Hi');
      expect(html).not.toContain('<time');
    });

    it('ChatBubble accepts a +06:00 offset and shows the same Dhaka time as Z', () => {
      const html = render(
        <ChatBubble
          author="client"
          authorName="Nusrat"
          sentAt="2026-03-14T15:05:00+06:00"
          text="Hi"
        />,
      );
      expect(html).toContain('>3:05');
    });
  });
});
