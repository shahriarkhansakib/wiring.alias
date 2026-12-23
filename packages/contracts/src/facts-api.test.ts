import { describe, expect, it } from 'vitest';
import {
  buildEmptyClientFacts,
  ClientFactsResponseSchema,
  CreateKnowledgeFactRequestSchema,
  KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH,
  ListKnowledgeFactsQuerySchema,
  normalizeClientFactsData,
  UpdateClientFactsRequestSchema,
  UpdateKnowledgeFactRequestSchema,
} from './facts-api.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000001';
const CAMPAIGN_ID = '01955e6a-0000-7000-8000-000000000002';
const NOW = '2026-12-20T10:00:00.000Z';

describe('facts-api contracts', () => {
  describe('happy paths', () => {
    it('builds valid empty 45-field ClientFacts and normalizes partial JSONB data', () => {
      const empty = buildEmptyClientFacts(ORG_ID);
      expect(empty.organisationId).toBe(ORG_ID);
      expect(empty.companyName).toBeNull();
      expect(empty.brandColors).toEqual([]);
      expect(Object.keys(empty)).toHaveLength(46);

      const normalized = normalizeClientFactsData(ORG_ID, {
        companyName: 'Kanchan Bake House',
        totalBudget: 1_500_000,
        brandColors: ['Cream', 'Terracotta'],
      });
      expect(
        ClientFactsResponseSchema.parse({
          clientFacts: normalized,
          createdAt: NOW,
          updatedAt: NOW,
        }).clientFacts.totalBudget,
      ).toBe(1_500_000);
    });

    it('accepts partial updates for single or multiple ClientFacts fields across all types', () => {
      expect(UpdateClientFactsRequestSchema.parse({ companyName: '  Kanchan  ' })).toEqual({
        companyName: 'Kanchan',
      });
      expect(
        UpdateClientFactsRequestSchema.parse({
          website: null,
          brandColors: ['  Indigo  ', 'Gold'],
          totalBudget: 500_000,
          expectedLaunchDate: NOW,
        }),
      ).toEqual({
        website: null,
        brandColors: ['Indigo', 'Gold'],
        totalBudget: 500_000,
        expectedLaunchDate: NOW,
      });
    });

    it('accepts valid KnowledgeFacts requests and queries', () => {
      expect(
        CreateKnowledgeFactRequestSchema.parse({
          statement: '  Delivers across Dhaka  ',
          campaignId: CAMPAIGN_ID,
          source: 'chat',
        }),
      ).toEqual({
        statement: 'Delivers across Dhaka',
        campaignId: CAMPAIGN_ID,
        source: 'chat',
      });
      expect(UpdateKnowledgeFactRequestSchema.parse({ statement: '  Updated fact  ' })).toEqual({
        statement: 'Updated fact',
      });
      expect(ListKnowledgeFactsQuerySchema.parse({ page: '2', limit: '10' })).toEqual({
        page: 2,
        limit: 10,
      });
    });
  });

  describe('error cases', () => {
    it('rejects empty patches, unknown keys, blank text, invalid integers/dates, and invalid arrays on ClientFacts', () => {
      expect(UpdateClientFactsRequestSchema.safeParse({}).success).toBe(false);
      expect(UpdateClientFactsRequestSchema.safeParse({ unknownKey: 'x' }).success).toBe(false);
      expect(UpdateClientFactsRequestSchema.safeParse({ organisationId: ORG_ID }).success).toBe(
        false,
      );
      expect(UpdateClientFactsRequestSchema.safeParse({ companyName: '   ' }).success).toBe(false);
      expect(UpdateClientFactsRequestSchema.safeParse({ brandColors: ['   '] }).success).toBe(
        false,
      );
      expect(UpdateClientFactsRequestSchema.safeParse({ totalBudget: -100 }).success).toBe(false);
      expect(UpdateClientFactsRequestSchema.safeParse({ totalBudget: 12.5 }).success).toBe(false);
      expect(
        UpdateClientFactsRequestSchema.safeParse({ expectedLaunchDate: '2026-12-20' }).success,
      ).toBe(false);
    });

    it('rejects empty/oversized statements and unknown sources on KnowledgeFacts', () => {
      expect(CreateKnowledgeFactRequestSchema.safeParse({ statement: '  ' }).success).toBe(false);
      expect(
        CreateKnowledgeFactRequestSchema.safeParse({
          statement: 'a'.repeat(KNOWLEDGE_FACT_STATEMENT_MAX_LENGTH + 1),
        }).success,
      ).toBe(false);
      expect(
        CreateKnowledgeFactRequestSchema.safeParse({
          statement: 'Valid',
          source: 'manual',
        }).success,
      ).toBe(false);
      expect(UpdateKnowledgeFactRequestSchema.safeParse({ statement: '' }).success).toBe(false);
    });
  });
});
