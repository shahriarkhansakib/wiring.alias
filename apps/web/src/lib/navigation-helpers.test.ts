import { afterEach, describe, expect, it } from 'vitest';
import { CAMPAIGN_PREFIXES } from '@/components/shell/client-shell';
import { isCurrentPath } from '@/components/shell/nav-link';
import { initialsOf } from './initials';
import { homeFor } from './persona-home';
import {
  endSessionNavigation,
  isSessionNavigationPending,
  startSessionNavigation,
} from './session-navigation';

// The small pure helpers behind the shells, the guards and View as.

afterEach(() => {
  endSessionNavigation();
});

describe('happy paths', () => {
  it('homeFor sends clients to /app and staff to /admin', () => {
    expect(homeFor('client')).toBe('/app');
    expect(homeFor('operator')).toBe('/admin');
    expect(homeFor('admin')).toBe('/admin');
  });

  it('a View as move is pending on the page being left, and not at its destination', () => {
    startSessionNavigation('/admin', '/app/brief');
    expect(isSessionNavigationPending('/app/brief')).toBe(true);
    expect(isSessionNavigationPending('/admin')).toBe(false);
    endSessionNavigation();
    expect(isSessionNavigationPending('/app/brief')).toBe(false);
  });

  it('isCurrentPath marks a section on its own page and on the pages below it', () => {
    expect(isCurrentPath('/app/campaigns', { href: '/app/campaigns' })).toBe(true);
    expect(isCurrentPath('/app/campaigns/campaign-2', { href: '/app/campaigns' })).toBe(true);
  });

  it('isCurrentPath with matchPrefixes matches every Campaign route', () => {
    const campaign = { href: '/app/campaigns', matchPrefixes: CAMPAIGN_PREFIXES };
    expect(isCurrentPath('/app/brief', campaign)).toBe(true);
    expect(isCurrentPath('/app/plan', campaign)).toBe(true);
    expect(isCurrentPath('/app/creatives', campaign)).toBe(true);
    expect(isCurrentPath('/app/history', campaign)).toBe(true);
    expect(isCurrentPath('/app/campaigns/campaign-1', campaign)).toBe(true);
  });

  it('initialsOf takes the first letters of the first two names', () => {
    expect(initialsOf('Farzana Akter')).toBe('FA');
  });
});

describe('edge cases', () => {
  it('homeFor sends someone signed out to the landing page', () => {
    expect(homeFor(null)).toBe('/');
  });

  it('a move to the page already open is never pending (nothing would end it)', () => {
    startSessionNavigation('/admin', '/admin');
    expect(isSessionNavigationPending('/admin')).toBe(false);
    expect(isSessionNavigationPending('/admin/inbox')).toBe(false);
  });

  it('an exact item (a home) is current only on itself', () => {
    expect(isCurrentPath('/app', { href: '/app', exact: true })).toBe(true);
    expect(isCurrentPath('/app/brief', { href: '/app', exact: true })).toBe(false);
  });

  it('initialsOf copes with one name, extra spaces, lower case and three names', () => {
    expect(initialsOf('Nusrat')).toBe('N');
    expect(initialsOf('  tanvir   hasan ')).toBe('TH');
    expect(initialsOf('Md Rashed Karim')).toBe('MR');
  });
});

describe('error cases', () => {
  it('a path that only starts with the same letters is not current', () => {
    expect(isCurrentPath('/app/campaignsx', { href: '/app/campaigns' })).toBe(false);
    const campaign = { href: '/app/campaigns', matchPrefixes: CAMPAIGN_PREFIXES };
    expect(isCurrentPath('/app/briefx', campaign)).toBe(false);
    expect(isCurrentPath('/app/settings', campaign)).toBe(false);
  });

  it('initialsOf of an empty name is empty', () => {
    expect(initialsOf('')).toBe('');
    expect(initialsOf('   ')).toBe('');
  });

  it('nothing is pending before any move', () => {
    expect(isSessionNavigationPending('/app')).toBe(false);
  });
});
