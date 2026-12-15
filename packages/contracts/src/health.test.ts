import { describe, expect, it } from 'vitest';
import {
  HealthOkResponseSchema,
  HealthResponseSchema,
  HealthUnavailableResponseSchema,
} from './index.js';

const ok = {
  status: 'ok',
  service: 'alias-api',
  database: 'connected',
  timestamp: '2026-12-15T10:00:00.000Z',
};

const unavailable = { ...ok, status: 'unavailable', database: 'disconnected' };

describe('health contracts', () => {
  describe('happy paths', () => {
    it('parses the 200 body', () => {
      expect(HealthOkResponseSchema.parse(ok)).toEqual(ok);
    });

    it('parses the 503 body', () => {
      expect(HealthUnavailableResponseSchema.parse(unavailable)).toEqual(unavailable);
    });

    it('parses either body through the union', () => {
      expect(HealthResponseSchema.parse(ok).status).toBe('ok');
      expect(HealthResponseSchema.parse(unavailable).status).toBe('unavailable');
    });
  });

  describe('edge cases', () => {
    it('keeps the two bodies apart: an ok status never parses as unavailable', () => {
      expect(HealthUnavailableResponseSchema.safeParse(ok).success).toBe(false);
      expect(HealthOkResponseSchema.safeParse(unavailable).success).toBe(false);
    });

    it('does not accept a mixed body through the union', () => {
      expect(HealthResponseSchema.safeParse({ ...ok, database: 'disconnected' }).success).toBe(
        false,
      );
    });
  });

  describe('error cases', () => {
    it('rejects an unknown status', () => {
      expect(HealthResponseSchema.safeParse({ ...ok, status: 'degraded' }).success).toBe(false);
    });

    it('rejects another service name', () => {
      expect(HealthResponseSchema.safeParse({ ...ok, service: 'other' }).success).toBe(false);
    });

    it('rejects a missing timestamp', () => {
      const { timestamp: _omitted, ...withoutTimestamp } = ok;
      expect(HealthResponseSchema.safeParse(withoutTimestamp).success).toBe(false);
    });

    it('rejects a non-string timestamp', () => {
      expect(HealthResponseSchema.safeParse({ ...ok, timestamp: 1765792800000 }).success).toBe(
        false,
      );
    });
  });
});
