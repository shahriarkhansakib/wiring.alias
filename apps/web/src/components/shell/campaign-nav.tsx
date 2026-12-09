'use client';

import { type NavItem, NavLink } from './nav-link';

type CampaignNavProps = {
  items: readonly NavItem[];
  /** The landmark's accessible name ("Campaign sections"), distinct from the top bar's label. */
  label: string;
  /** The visible section heading shown above the links from `md` up ("Campaign"). */
  heading: string;
};

/**
 * Navigation for the Campaign workflow routes (`/app/campaigns` and `[id]`, `/app/brief`,
 * `/app/plan`, `/app/creatives`, `/app/history`): a horizontal scrollable strip below `md`, and
 * from `md` up a sticky left column with a small section heading.
 */
export function CampaignNav({ items, label, heading }: CampaignNavProps) {
  return (
    <nav
      aria-label={label}
      className="border-b border-border md:sticky md:top-28 md:w-52 md:shrink-0 md:self-start md:border-b-0"
    >
      <p
        aria-hidden="true"
        className="hidden px-3 pb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase md:block"
      >
        {heading}
      </p>
      <ul className="flex overflow-x-auto md:flex-col md:gap-0.5 md:overflow-visible">
        {items.map((item) => (
          <li key={item.href}>
            <NavLink item={item} layout="section" />
          </li>
        ))}
      </ul>
    </nav>
  );
}
