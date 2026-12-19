import { describe, expect, it } from 'vitest';
import { createNoopRateLimiter } from './rate-limit.js';

describe('createNoopRateLimiter', () => {
  describe('happy paths', () => {
    it('always allows requests when rate limiting is disabled', async () => {
      const limiter = createNoopRateLimiter();
      const result = await limiter.consume('tenancy:org:create:user-1', {
        windowMs: 60_000,
        maxRequests: 1,
      });
      expect(result).toEqual({ allowed: true, count: 0, retryAfterSeconds: 0 });
    });
  });

  describe('edge cases', () => {
    it('continues allowing requests across repeated calls', async () => {
      const limiter = createNoopRateLimiter();
      for (let i = 0; i < 5; i += 1) {
        const result = await limiter.consume('tenancy:org:create:user-1', {
          windowMs: 60_000,
          maxRequests: 1,
        });
        expect(result.allowed).toBe(true);
      }
    });
  });

  describe('error cases', () => {
    it('handles zero maxRequests without throwing', async () => {
      const limiter = createNoopRateLimiter();
      const result = await limiter.consume('tenancy:org:create:user-1', {
        windowMs: 60_000,
        maxRequests: 0,
      });
      expect(result.allowed).toBe(true);
    });
  });
});
