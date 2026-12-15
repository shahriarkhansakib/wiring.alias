import { describe, expect, it } from 'vitest';
import { ApiErrorEnvelopeSchema, ErrorCodeSchema } from './index.js';

describe('error contracts', () => {
  describe('happy paths', () => {
    it('parses an envelope with details', () => {
      const envelope = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request',
          details: [{ path: 'email', message: 'Invalid email', code: 'invalid_format' }],
          requestId: 'req_123',
        },
      };
      expect(ApiErrorEnvelopeSchema.parse(envelope)).toEqual(envelope);
    });

    it('parses an envelope without details', () => {
      const envelope = { error: { code: 'NOT_FOUND', message: 'Not found', requestId: 'req_1' } };
      expect(ApiErrorEnvelopeSchema.parse(envelope)).toEqual(envelope);
    });

    it('accepts every listed error code', () => {
      for (const code of ErrorCodeSchema.options) {
        expect(ErrorCodeSchema.safeParse(code).success).toBe(true);
      }
    });
  });

  describe('edge cases', () => {
    it('accepts an empty details list', () => {
      const parsed = ApiErrorEnvelopeSchema.parse({
        error: { code: 'CONFLICT', message: 'Conflict', details: [], requestId: 'r' },
      });
      expect(parsed.error.details).toEqual([]);
    });

    it('accepts a detail without its optional code', () => {
      const parsed = ApiErrorEnvelopeSchema.parse({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid',
          details: [{ path: 'name', message: 'Required' }],
          requestId: 'r',
        },
      });
      expect(parsed.error.details?.[0]?.code).toBeUndefined();
    });

    it('accepts a Unicode message', () => {
      const message = 'অনুমতি নেই';
      const parsed = ApiErrorEnvelopeSchema.parse({
        error: { code: 'FORBIDDEN', message, requestId: 'r' },
      });
      expect(parsed.error.message).toBe(message);
    });
  });

  describe('error cases', () => {
    it('rejects an unknown error code', () => {
      expect(ErrorCodeSchema.safeParse('TEAPOT').success).toBe(false);
    });

    it('rejects a lower-case error code', () => {
      expect(ErrorCodeSchema.safeParse('not_found').success).toBe(false);
    });

    it('rejects an envelope without a request id', () => {
      expect(
        ApiErrorEnvelopeSchema.safeParse({ error: { code: 'NOT_FOUND', message: 'x' } }).success,
      ).toBe(false);
    });

    it('rejects a body that is not wrapped in "error"', () => {
      expect(
        ApiErrorEnvelopeSchema.safeParse({ code: 'NOT_FOUND', message: 'x', requestId: 'r' })
          .success,
      ).toBe(false);
    });

    it('rejects a detail with a non-string path', () => {
      expect(
        ApiErrorEnvelopeSchema.safeParse({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'x',
            details: [{ path: 1, message: 'y' }],
            requestId: 'r',
          },
        }).success,
      ).toBe(false);
    });
  });
});
