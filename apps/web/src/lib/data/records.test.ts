import { describe, expect, it } from 'vitest';
import { addMinutes, BASE_TIME } from '@/mocks/demo-clock';
import { createStartState } from '@/mocks/start-state';
import { findById, latestVersion, nextId, tick } from './records';

describe('record helpers and the demo clock', () => {
  describe('happy paths', () => {
    it('nextId numbers after the collection size', () => {
      expect(nextId('brief', [{ id: 'brief-shapla-1-v1' }])).toBe('brief-2');
      expect(nextId('run', [])).toBe('run-1');
    });

    it('addMinutes prints Dhaka time with +06:00', () => {
      expect(addMinutes(BASE_TIME, 5)).toBe('2026-11-01T10:05:00+06:00');
      expect(addMinutes('2026-11-01T04:00:00Z', 0)).toBe('2026-11-01T10:00:00+06:00');
    });

    it('tick moves the clock on by one minute and returns the new time', () => {
      const { state, now } = tick(createStartState());
      expect(now).toBe('2026-11-01T10:01:00+06:00');
      expect(state.clock).toBe(now);
    });

    it('latestVersion picks the highest version', () => {
      expect(latestVersion([{ version: 1 }, { version: 3 }, { version: 2 }])).toEqual({
        version: 3,
      });
    });
  });

  describe('edge cases', () => {
    it('nextId skips an id that is already taken', () => {
      expect(nextId('message', [{ id: 'message-2' }, { id: 'message-x' }])).toBe('message-3');
      expect(nextId('message', [{ id: 'message-1' }])).toBe('message-2');
      expect(nextId('m', [{ id: 'm-2' }, { id: 'm-3' }])).toBe('m-4');
    });

    it('addMinutes crosses midnight, months and years, and goes backwards', () => {
      expect(addMinutes('2026-12-31T23:30:00+06:00', 45)).toBe('2027-01-01T00:15:00+06:00');
      expect(addMinutes(BASE_TIME, -24 * 60)).toBe('2026-10-31T10:00:00+06:00');
    });

    it('latestVersion of nothing is null', () => {
      expect(latestVersion([])).toBeNull();
    });
  });

  describe('error cases', () => {
    it('findById throws not_found naming what it looked for', () => {
      expect(() => findById([{ id: 'run-1' }], 'run-9', 'run')).toThrowError(
        expect.objectContaining({ code: 'not_found', message: 'No run with id "run-9".' }),
      );
    });
  });
});
