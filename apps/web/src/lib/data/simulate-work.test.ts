import { afterEach, describe, expect, it, vi } from 'vitest';
import { delaysAreOff, SIMULATED_DELAY_MS, simulateWork } from './simulate-work';

type DelaySwitch = { __ALIAS_DEMO_NO_DELAYS__?: boolean };
const delaySwitch = globalThis as DelaySwitch;

afterEach(() => {
  delaySwitch.__ALIAS_DEMO_NO_DELAYS__ = true; // test/setup.ts's value
  vi.useRealTimers();
});

describe('simulateWork', () => {
  describe('happy paths', () => {
    it('is off in tests (test/setup.ts sets the switch)', () => {
      expect(delaysAreOff()).toBe(true);
    });

    it('resolves at once when delays are off', async () => {
      vi.useFakeTimers();
      await expect(simulateWork('generate')).resolves.toBeUndefined();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('waits the kind’s delay when delays are on', async () => {
      delaySwitch.__ALIAS_DEMO_NO_DELAYS__ = false;
      vi.useFakeTimers();
      let done = false;
      const work = simulateWork('publish').then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(SIMULATED_DELAY_MS.publish - 1);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await work;
      expect(done).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('only `true` turns delays off', () => {
      delaySwitch.__ALIAS_DEMO_NO_DELAYS__ = undefined;
      expect(delaysAreOff()).toBe(false);
    });

    it('gives each kind a realistic delay of a second or more', () => {
      expect(Object.values(SIMULATED_DELAY_MS).every((ms) => ms >= 1000)).toBe(true);
    });
  });

  describe('error cases', () => {
    it('never rejects', async () => {
      await expect(simulateWork('reply')).resolves.toBeUndefined();
    });
  });
});
