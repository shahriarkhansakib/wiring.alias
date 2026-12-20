import { buildEmptyClientFacts } from '@alias/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  AdminFactsApiError,
  createKnowledgeFact,
  deleteKnowledgeFact,
  fetchClientFacts,
  fetchKnowledgeFacts,
  patchClientFacts,
  updateKnowledgeFact,
} from './admin-facts-api';
import { clientFactPatchFromInput } from './client-facts-helpers';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const FACT_ID_1 = '22222222-2222-4222-8222-222222222222';
const FACT_ID_2 = '33333333-3333-4333-8333-333333333333';
const USER_ID = '44444444-4444-4444-8444-444444444444';
const NOW = '2026-12-20T10:00:00.000Z';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('admin-facts-api', () => {
  it('fetches and parses ClientFacts including empty 45-field defaults', async () => {
    const empty = buildEmptyClientFacts(ORG_ID);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        clientFacts: empty,
        createdAt: null,
        updatedAt: null,
      }),
    );

    const result = await fetchClientFacts(ORG_ID, fetchMock);
    expect(result.clientFacts).toEqual(empty);
    expect(result.createdAt).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/organisations/${ORG_ID}/client-facts`,
      expect.objectContaining({ credentials: 'same-origin', cache: 'no-store' }),
    );
  });

  it('patches ClientFacts with text, list, and money inputs and propagates AdminFactsApiError', async () => {
    const updated = {
      ...buildEmptyClientFacts(ORG_ID),
      website: 'https://kanchan.example',
      brandColors: ['Crimson', 'Gold'],
      totalBudget: 2_500_000,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ clientFacts: updated, createdAt: NOW, updatedAt: NOW }))
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'FORBIDDEN', message: 'Staff only' } }, 403),
      );

    const patch = clientFactPatchFromInput({
      organisationId: ORG_ID,
      kind: 'money',
      field: 'totalBudget',
      value: 2_500_000,
    });
    expect(patch).toEqual({ totalBudget: 2_500_000 });

    const ok = await patchClientFacts(ORG_ID, patch, fetchMock);
    expect(ok.clientFacts.totalBudget).toBe(2_500_000);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/v1/organisations/${ORG_ID}/client-facts`,
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ totalBudget: 2_500_000 }),
      }),
    );

    await expect(patchClientFacts(ORG_ID, { website: 'https://x.com' }, fetchMock)).rejects.toEqual(
      expect.objectContaining({
        name: 'AdminFactsApiError',
        status: 403,
        code: 'FORBIDDEN',
        message: 'Staff only',
      }),
    );
  });

  it('rejects invalid clientFactPatchFromInput values before hitting the network', () => {
    expect(() =>
      clientFactPatchFromInput({
        organisationId: ORG_ID,
        kind: 'text',
        field: 'website',
        value: '   ',
      }),
    ).toThrow();

    expect(() =>
      clientFactPatchFromInput({
        organisationId: ORG_ID,
        kind: 'list',
        field: 'brandColors',
        value: [],
      }),
    ).toThrow();

    expect(() =>
      clientFactPatchFromInput({
        organisationId: ORG_ID,
        kind: 'money',
        field: 'totalBudget',
        value: -100,
      }),
    ).toThrow();
  });

  it('paginates fetchKnowledgeFacts across multiple pages', async () => {
    const fact1 = {
      id: FACT_ID_1,
      organisationId: ORG_ID,
      campaignId: null,
      statement: 'Open 10 am to 10 pm daily.',
      source: 'chat',
      createdByUserId: USER_ID,
      learnedAt: NOW,
    };
    const fact2 = {
      id: FACT_ID_2,
      organisationId: ORG_ID,
      campaignId: null,
      statement: 'Delivers across Dhaka in 24 hours.',
      source: 'brief',
      createdByUserId: null,
      learnedAt: NOW,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          items: [fact1],
          pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: [fact2],
          pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
        }),
      );

    const facts = await fetchKnowledgeFacts(ORG_ID, fetchMock);
    expect(facts).toHaveLength(2);
    expect(facts.map((f) => f.id)).toEqual([FACT_ID_1, FACT_ID_2]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('creates, updates, and deletes a KnowledgeFact with validation', async () => {
    const created = {
      id: FACT_ID_1,
      organisationId: ORG_ID,
      campaignId: null,
      statement: 'Handmade pottery shipped nationwide.',
      source: 'chat',
      createdByUserId: USER_ID,
      learnedAt: NOW,
    };
    const updated = { ...created, statement: 'Handmade pottery shipped across all 64 districts.' };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ fact: created }, 201))
      .mockResolvedValueOnce(jsonResponse({ fact: updated }))
      .mockResolvedValueOnce(jsonResponse({ deleted: true, id: FACT_ID_1 }))
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'NOT_FOUND', message: 'Missing' } }, 404),
      );

    const added = await createKnowledgeFact(
      ORG_ID,
      { statement: '  Handmade pottery shipped nationwide.  ' },
      fetchMock,
    );
    expect(added.statement).toBe('Handmade pottery shipped nationwide.');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/v1/organisations/${ORG_ID}/knowledge-facts`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          statement: 'Handmade pottery shipped nationwide.',
          campaignId: null,
          source: 'chat',
        }),
      }),
    );

    const edited = await updateKnowledgeFact(
      ORG_ID,
      FACT_ID_1,
      { statement: 'Handmade pottery shipped across all 64 districts.' },
      fetchMock,
    );
    expect(edited.statement).toBe('Handmade pottery shipped across all 64 districts.');

    const deleted = await deleteKnowledgeFact(ORG_ID, FACT_ID_1, fetchMock);
    expect(deleted).toEqual({ deleted: true, id: FACT_ID_1 });

    await expect(deleteKnowledgeFact(ORG_ID, FACT_ID_1, fetchMock)).rejects.toBeInstanceOf(
      AdminFactsApiError,
    );
  });

  it('rejects non-UUID organisation ids and blank knowledge statements before fetch', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    await expect(fetchClientFacts('not-a-uuid', fetchMock)).rejects.toThrow();
    await expect(createKnowledgeFact(ORG_ID, { statement: '   ' }, fetchMock)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
