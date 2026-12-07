import type { Creative } from '@alias/contracts';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { ChatBubble } from '../src/components/chat-bubble';
import { CreativePreview } from '../src/components/creative-preview';
import { DesignSystemLink } from '../src/components/design-system-link';
import { MetricTile } from '../src/components/metric-tile';
import { Money } from '../src/components/money';

// DesignSystemLink reads the current path with usePathname, which needs Next's router. Each test
// sets the path it wants here.
const navigation = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));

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

describe('DesignSystemLink rendered to HTML', () => {
  describe('happy paths', () => {
    it('renders a real link to /design with the "Design system" label', () => {
      navigation.pathname = '/';
      const html = render(<DesignSystemLink />);
      expect(html).toMatch(/^<a [^>]*href="\/design"/);
      expect(html).toContain('>Design system</span>');
    });

    it('marks the link as the current page on /design', () => {
      navigation.pathname = '/design';
      expect(render(<DesignSystemLink />)).toContain('aria-current="page"');
    });
  });

  describe('edge cases', () => {
    it('hides the label visually below sm but keeps it for screen readers, and hides the icon', () => {
      navigation.pathname = '/';
      const html = render(<DesignSystemLink />);
      expect(html).toContain('<span class="sr-only sm:not-sr-only">Design system</span>');
      expect(html).toMatch(/<svg [^>]*aria-hidden="true"/);
    });

    // Only an exact `/design` counts as the current page.
    it.each([
      ['a path below /design', '/design/colours'],
      ['a path that only starts like /design', '/designs'],
    ])('does not mark %s as the current page', (_label, pathname) => {
      navigation.pathname = pathname;
      expect(render(<DesignSystemLink />)).not.toContain('aria-current');
    });
  });

  describe('error cases', () => {
    it.each([
      ['the home page', '/'],
      ['an unknown route', '/this-route-does-not-exist'],
    ])('leaves aria-current out on %s', (_label, pathname) => {
      navigation.pathname = pathname;
      expect(render(<DesignSystemLink />)).not.toContain('aria-current');
    });
  });
});

const FEED: Creative = {
  id: 'creative-feed',
  placement: 'feed',
  imageSrc: '/demo/kanchan-custom-cake-feed.svg',
  imageAlt: 'A two-tier birthday cake',
  primaryText: 'Custom cakes, baked fresh.',
  headline: 'Order your cake',
  callToAction: 'send_message',
};

describe('CreativePreview and MetricTile rendered to HTML', () => {
  describe('happy paths', () => {
    it('CreativePreview shows the image with its alt text, the copy and the call to action', () => {
      const html = render(<CreativePreview creative={FEED} />);
      expect(html).toContain('alt="A two-tier birthday cake"');
      expect(html).toContain('/demo/kanchan-custom-cake-feed.svg');
      expect(html).toContain('Custom cakes, baked fresh.');
      expect(html).toContain('Order your cake');
      expect(html).toContain('Send message');
      expect(html).toContain('aspect-square');
    });

    it('MetricTile shows its label and a tabular-nums value', () => {
      const html = render(<MetricTile label="Impressions" value="182,400" />);
      expect(html).toContain('<dt class="text-xs text-muted-foreground">Impressions</dt>');
      expect(html).toMatch(/<dd class="[^"]*tabular-nums[^"]*">182,400<\/dd>/);
    });
  });

  describe('edge cases', () => {
    it('a Story creative uses the 9:16 frame', () => {
      const html = render(
        <CreativePreview creative={{ ...FEED, placement: 'story', callToAction: 'order_now' }} />,
      );
      expect(html).toContain('aspect-9/16');
      expect(html).toContain('Story · 9:16');
      expect(html).toContain('Order now');
    });

    it('MetricTile takes Money as its value', () => {
      expect(render(<MetricTile label="Spend" value={<Money amount={2_845_000} />} />)).toContain(
        '৳28,450.00',
      );
    });

    it('long Bangla copy renders as text', () => {
      const primaryText = 'ঈদের জন্য কুকি বক্স। '.repeat(20);
      expect(render(<CreativePreview creative={{ ...FEED, primaryText }} />)).toContain(
        primaryText.trim(),
      );
    });
  });

  describe('error cases', () => {
    it('the call to action is a label, never a button or a link (a preview)', () => {
      const html = render(<CreativePreview creative={FEED} />);
      expect(html).not.toContain('<button');
      expect(html).not.toContain('<a ');
    });

    it('copy with HTML renders as text, never as markup', () => {
      const html = render(<CreativePreview creative={{ ...FEED, headline: '<b>Cake</b>' }} />);
      expect(html).toContain('&lt;b&gt;Cake&lt;/b&gt;');
    });
  });
});
