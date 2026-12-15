import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  createPaginatedResponseSchema,
  PaginationMetaSchema,
  PaginationQuerySchema,
} from './index.js';

describe('pagination contracts', () => {
  describe('happy paths', () => {
    it('parses a page and limit', () => {
      expect(PaginationQuerySchema.parse({ page: 2, limit: 50 })).toEqual({ page: 2, limit: 50 });
    });

    it('coerces query-string values to numbers', () => {
      expect(PaginationQuerySchema.parse({ page: '3', limit: '10' })).toEqual({
        page: 3,
        limit: 10,
      });
    });

    it('defaults to page 1 and limit 20', () => {
      expect(PaginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    });

    it('parses pagination meta', () => {
      const meta = { page: 1, limit: 20, total: 45, totalPages: 3 };
      expect(PaginationMetaSchema.parse(meta)).toEqual(meta);
    });

    it('builds a paginated response schema around an item schema', () => {
      const schema = createPaginatedResponseSchema(z.object({ id: z.string() }));
      const body = {
        items: [{ id: 'a' }],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      expect(schema.parse(body)).toEqual(body);
    });
  });

  describe('edge cases', () => {
    it('accepts the minimum page and limit', () => {
      expect(PaginationQuerySchema.parse({ page: 1, limit: 1 })).toEqual({ page: 1, limit: 1 });
    });

    it('accepts the maximum limit of 100', () => {
      expect(PaginationQuerySchema.parse({ limit: 100 }).limit).toBe(100);
    });

    it('accepts an empty result: zero total and zero pages', () => {
      const meta = { page: 1, limit: 20, total: 0, totalPages: 0 };
      expect(PaginationMetaSchema.parse(meta)).toEqual(meta);
    });

    it('accepts an empty items list', () => {
      const schema = createPaginatedResponseSchema(z.string());
      const body = { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
      expect(schema.parse(body).items).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('rejects page 0', () => {
      expect(PaginationQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    });

    it('rejects limit 0', () => {
      expect(PaginationQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
    });

    it('rejects a limit above 100', () => {
      expect(PaginationQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
    });

    it('rejects a fractional page', () => {
      expect(PaginationQuerySchema.safeParse({ page: 1.5 }).success).toBe(false);
    });

    it('rejects a non-numeric limit', () => {
      expect(PaginationQuerySchema.safeParse({ limit: 'many' }).success).toBe(false);
    });

    it('rejects a negative total in the meta', () => {
      expect(
        PaginationMetaSchema.safeParse({ page: 1, limit: 20, total: -1, totalPages: 0 }).success,
      ).toBe(false);
    });

    it('rejects a paginated response whose item does not match', () => {
      const schema = createPaginatedResponseSchema(z.object({ id: z.string() }));
      expect(
        schema.safeParse({
          items: [{ id: 1 }],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        }).success,
      ).toBe(false);
    });
  });
});
