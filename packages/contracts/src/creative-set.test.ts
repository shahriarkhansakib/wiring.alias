import { describe, expect, it } from 'vitest';
import { CreativeSetSchema } from './creative-set.js';

const creative = {
  id: 'creative-1',
  placement: 'feed',
  imageSrc: '/demo/kanchan-custom-cake-feed.svg',
  imageAlt: 'A birthday cake',
  primaryText: 'Custom cakes for every celebration.',
  headline: 'Order your custom cake',
  callToAction: 'send_message',
};
const staffApproval = {
  by: 'persona-tanvir',
  side: 'staff',
  decision: 'approved',
  comment: null,
  at: '2026-11-02T10:00:00+06:00',
};
const set = {
  id: 'creative-set-1',
  runId: 'run-1',
  version: 1,
  status: 'client_review',
  approvals: [staffApproval],
  creatives: [creative, { ...creative, id: 'creative-2', placement: 'story' }],
};

describe('CreativeSetSchema', () => {
  describe('happy paths', () => {
    it('accepts a set of two creatives in client review', () => {
      expect(CreativeSetSchema.parse(set)).toEqual(set);
    });
  });

  describe('edge cases', () => {
    it('accepts a set with one creative', () => {
      expect(CreativeSetSchema.safeParse({ ...set, creatives: [creative] }).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['an empty set', { ...set, creatives: [] }],
      ['two creatives with the same id', { ...set, creatives: [creative, creative] }],
      ['an invalid creative inside', { ...set, creatives: [{ ...creative, imageSrc: '' }] }],
    ])('rejects %s', (_label, value) => {
      expect(CreativeSetSchema.safeParse(value).success).toBe(false);
    });
  });
});
