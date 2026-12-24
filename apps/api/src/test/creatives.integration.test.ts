import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.js';
import { type AppContainer, createContainer } from '../composition/container.js';
import { resetLocalDatabase } from '../db/reset-schema.js';
import {
  auditLogs,
  briefs,
  budgetPlans,
  campaigns,
  clientFacts,
  creativeBoardAssets,
  creativeBoardFolderAssets,
  creativeBoardFolders,
  creativeBoardFolderTextFiles,
  creativeBoardIdeas,
  creativeSetApprovals,
  creativeSets,
  creatives,
  knowledgeFacts,
  organisationMembers,
  organisations,
  platformRoleAssignments,
  session,
  user,
} from '../db/schema.js';
import type { PlatformRoleKey } from '../modules/authz/index.js';
import { loadEnv } from '../shared/env.js';
import { generateId } from '../shared/id.js';
import type { MailerPort } from '../shared/ports.js';
import { openTestDatabase, type TestDatabase } from './database.js';

const TRUSTED_ORIGIN = 'http://localhost:3000';

function extractCookiePairs(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join('; ');
}

describe('creatives PostgreSQL HTTP integration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_URL: TRUSTED_ORIGIN,
    WEB_ORIGIN: TRUSTED_ORIGIN,
    TRUSTED_ORIGINS: TRUSTED_ORIGIN,
    AUTH_RATE_LIMIT_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
    LOG_LEVEL: 'silent',
  });

  const noopMailer: MailerPort = { async sendEmail() {} };

  let container: AppContainer;
  let database: TestDatabase;
  let api: ReturnType<typeof createApiApp>;

  async function signUpUser(name: string, platformRole?: PlatformRoleKey) {
    const email = `creatives-${generateId()}@example.com`;
    const password = 'StrongPassword123!';
    const res = await api.app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: TRUSTED_ORIGIN },
      body: JSON.stringify({ name, email, password }),
    });
    expect(res.status).toBe(200);
    const cookie = extractCookiePairs(res);
    const payload = (await res.json()) as { user: { id: string } };
    const userId = payload.user.id;

    if (platformRole) {
      const role = await container.authz.authorizationRepository.findRoleByKey(platformRole);
      if (!role) throw new Error(`Missing seeded role: ${platformRole}`);
      await container.authz.authorizationRepository.createPlatformRoleAssignment({
        userId,
        roleId: role.id,
        roleKey: platformRole,
        grantedByUserId: null,
        grantedReason: 'creatives integration test',
      });
    }

    return { id: userId, email, name, cookie };
  }

  function authHeaders(cookie: string, withJson = true): Record<string, string> {
    return {
      cookie,
      origin: TRUSTED_ORIGIN,
      ...(withJson ? { 'content-type': 'application/json' } : {}),
    };
  }

  async function createOrgAndCampaign(clientCookie: string, orgName: string, campaignName: string) {
    const orgRes = await api.app.request('/api/v1/organisations', {
      method: 'POST',
      headers: authHeaders(clientCookie),
      body: JSON.stringify({ name: orgName }),
    });
    expect(orgRes.status).toBe(201);
    const { organisation } = (await orgRes.json()) as { organisation: { id: string } };

    const campRes = await api.app.request(`/api/v1/organisations/${organisation.id}/campaigns`, {
      method: 'POST',
      headers: authHeaders(clientCookie),
      body: JSON.stringify({ name: campaignName }),
    });
    expect(campRes.status).toBe(201);
    const { campaign } = (await campRes.json()) as { campaign: { id: string } };
    return { orgId: organisation.id, campaignId: campaign.id };
  }

  async function approveBrief(
    clientCookie: string,
    staffCookie: string,
    orgId: string,
    campaignId: string,
  ) {
    const genBrief = await api.app.request(`/api/v1/organisations/${orgId}/briefs`, {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ campaignId }),
    });
    expect(genBrief.status).toBe(201);
    const { brief } = (await genBrief.json()) as { brief: { id: string } };

    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/briefs/${brief.id}/approve`, {
          method: 'POST',
          headers: authHeaders(staffCookie),
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/briefs/${brief.id}/approve`, {
          method: 'POST',
          headers: authHeaders(clientCookie),
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(200);
  }

  async function seedApprovedPlan(
    clientCookie: string,
    staffCookie: string,
    orgId: string,
    campaignId: string,
  ) {
    await approveBrief(clientCookie, staffCookie, orgId, campaignId);

    const genPlan = await api.app.request(`/api/v1/organisations/${orgId}/plans`, {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ campaignId }),
    });
    expect(genPlan.status).toBe(201);
    const { plan } = (await genPlan.json()) as { plan: { id: string } };

    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
          method: 'POST',
          headers: authHeaders(staffCookie),
          body: JSON.stringify({ internalOnly: true }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
          method: 'POST',
          headers: authHeaders(staffCookie),
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api.app.request(`/api/v1/organisations/${orgId}/plans/${plan.id}/approve`, {
          method: 'POST',
          headers: authHeaders(clientCookie),
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(200);
  }

  beforeAll(async () => {
    await resetLocalDatabase(env.databaseUrl);
    container = createContainer(env, { mailer: noopMailer });
    database = openTestDatabase(env);
    api = createApiApp(container);
  });

  beforeEach(async () => {
    await database.db.delete(auditLogs);
    await database.db.delete(creativeBoardFolderTextFiles);
    await database.db.delete(creativeBoardFolderAssets);
    await database.db.delete(creativeBoardFolders);
    await database.db.delete(creativeBoardIdeas);
    await database.db.delete(creativeBoardAssets);
    await database.db.delete(creativeSetApprovals);
    await database.db.delete(creatives);
    await database.db.delete(creativeSets);
    await database.db.delete(budgetPlans);
    await database.db.delete(briefs);
    await database.db.delete(knowledgeFacts);
    await database.db.delete(clientFacts);
    await database.db.delete(campaigns);
    await database.db.delete(organisationMembers);
    await database.db.delete(organisations);
    await database.db.delete(platformRoleAssignments);
    await database.db.delete(session);
    await database.db.delete(user);
  });

  afterAll(async () => {
    await container.close();
    await database.close();
  });

  describe('happy paths', () => {
    it('supports full creative set lifecycle and staff creative board CRUD', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const client = await signUpUser('Farzana');
      const { orgId, campaignId } = await createOrgAndCampaign(
        client.cookie,
        'Kanchan Bake House',
        'Eid Cakes',
      );
      await seedApprovedPlan(client.cookie, staff.cookie, orgId, campaignId);

      // Staff generates v1, edits copy, regenerates, internally approves, sends to client.
      const genRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/generate`,
        { method: 'POST', headers: authHeaders(staff.cookie, false) },
      );
      expect(genRes.status).toBe(201);
      const { creativeSet: v1 } = (await genRes.json()) as {
        creativeSet: {
          id: string;
          status: string;
          creatives: { id: string; imageSrc: string; headline: string; primaryText: string }[];
        };
      };
      expect(v1.status).toBe('staff_review');
      expect(v1.creatives).toHaveLength(4);
      for (const creative of v1.creatives) {
        expect(creative.imageSrc).toBe('/demo/creative-placeholder.svg');
      }

      const firstCreativeId = v1.creatives[0]?.id ?? '';
      const editRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${v1.id}/creatives/${firstCreativeId}`,
        {
          method: 'PATCH',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({
            primaryText: 'Custom cakes for Eid',
            headline: 'Eid Cake Offer',
            callToAction: 'order_now',
            textAlign: 'center',
            scrim: true,
            imageSrc: 'https://cdn.example.com/custom-ad.png',
          }),
        },
      );
      expect(editRes.status).toBe(200);

      // Regenerating preserves staff-chosen image and never leaks feedback text into ad copy.
      const regenRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${v1.id}/creatives/${firstCreativeId}/regenerate`,
        {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({ feedback: 'INTERNAL_FEEDBACK_ONLY emphasize speed' }),
        },
      );
      expect(regenRes.status).toBe(200);
      const { creativeSet: afterRegen } = (await regenRes.json()) as {
        creativeSet: {
          creatives: { id: string; imageSrc: string; headline: string; primaryText: string }[];
        };
      };
      const regeneratedFirst = afterRegen.creatives.find((c) => c.id === firstCreativeId);
      expect(regeneratedFirst?.imageSrc).toBe('https://cdn.example.com/custom-ad.png');
      expect(regeneratedFirst?.primaryText).not.toContain('INTERNAL_FEEDBACK_ONLY');
      expect(regeneratedFirst?.headline).not.toContain('INTERNAL_FEEDBACK_ONLY');

      const sendRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${v1.id}/approve`,
        { method: 'POST', headers: authHeaders(staff.cookie, false) },
      );
      expect(sendRes.status).toBe(200);

      // Client requests changes -> creates immutable v2.
      const changeRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${v1.id}/request-changes`,
        {
          method: 'POST',
          headers: authHeaders(client.cookie),
          body: JSON.stringify({ comment: 'Please shorten the headline' }),
        },
      );
      expect(changeRes.status).toBe(200);
      const { nextVersion: v2 } = (await changeRes.json()) as {
        nextVersion: { id: string; version: number; status: string };
      };
      expect(v2.version).toBe(2);
      expect(v2.status).toBe('staff_review');

      // Staff sends v2, client approves v2.
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${v2.id}/approve`,
            { method: 'POST', headers: authHeaders(staff.cookie, false) },
          )
        ).status,
      ).toBe(200);
      const finalApprove = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/${v2.id}/approve`,
        { method: 'POST', headers: authHeaders(client.cookie, false) },
      );
      expect(finalApprove.status).toBe(200);

      // Client approval advances campaign stage from creatives to publishing.
      const campAfterApproveRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}`,
        { headers: authHeaders(client.cookie, false) },
      );
      expect(campAfterApproveRes.status).toBe(200);
      const { campaign: campAfterApprove } = (await campAfterApproveRes.json()) as {
        campaign: { stage: string };
      };
      expect(campAfterApprove.stage).toBe('publishing');

      // Creative board: add assets, create folder & contents, create idea, select final.
      const prodRes = await api.app.request(
        `/api/v1/organisations/${orgId}/creative-board/assets`,
        {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({
            kind: 'product',
            label: 'Custom Cake',
            imageSrc: '/demo/board/cake-product.jpg',
            tag: 'taken_from_brief',
          }),
        },
      );
      expect(prodRes.status).toBe(201);
      const bgRes = await api.app.request(`/api/v1/organisations/${orgId}/creative-board/assets`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          kind: 'background',
          label: 'Warm Studio',
          imageSrc: 'https://cdn.example.com/studio.jpg',
          tag: 'added_by_us',
        }),
      });
      expect(bgRes.status).toBe(201);
      const boardAfterAssets = (await bgRes.json()) as {
        products: { id: string }[];
        backgrounds: { id: string }[];
      };

      const folderRes = await api.app.request(
        `/api/v1/organisations/${orgId}/creative-board/folders`,
        {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({ name: 'Eid Assets' }),
        },
      );
      expect(folderRes.status).toBe(201);
      const { folders } = (await folderRes.json()) as { folders: { id: string }[] };
      const folderId = folders[0]?.id ?? '';

      const saveFolderRes = await api.app.request(
        `/api/v1/organisations/${orgId}/creative-board/folders/${folderId}/contents`,
        {
          method: 'PUT',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({
            products: [
              { label: 'Cake', imageSrc: '/demo/board/cake-product.jpg', tag: 'added_by_us' },
            ],
            backgrounds: [],
            textFiles: [{ name: 'copy.txt', content: 'ঈদ মোবারক!' }],
          }),
        },
      );
      expect(saveFolderRes.status).toBe(200);
      const savedBoard = (await saveFolderRes.json()) as {
        folders: { textFiles: { content: string }[] }[];
      };
      expect(savedBoard.folders[0]?.textFiles[0]?.content).toBe('ঈদ মোবারক!');

      const ideaRes = await api.app.request(`/api/v1/organisations/${orgId}/creative-board/ideas`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          name: 'Cake Launch',
          productAssetId: boardAfterAssets.products[0]?.id,
          backgroundAssetId: boardAfterAssets.backgrounds[0]?.id,
          description: 'Warm lighting',
        }),
      });
      expect(ideaRes.status).toBe(201);
    });
  });

  describe('edge cases', () => {
    it('starts blank and keeps exactly one selected idea under concurrent select-final calls', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const client = await signUpUser('Owner');
      const { orgId, campaignId } = await createOrgAndCampaign(
        client.cookie,
        'Blank Org',
        'First Campaign',
      );

      // Fresh org has zero creative sets and empty board.
      const listRes = await api.app.request(
        `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets`,
        { headers: authHeaders(staff.cookie, false) },
      );
      expect(listRes.status).toBe(200);
      expect(await listRes.json()).toEqual({ items: [], total: 0 });

      const emptyBoardRes = await api.app.request(`/api/v1/organisations/${orgId}/creative-board`, {
        headers: authHeaders(staff.cookie, false),
      });
      expect(emptyBoardRes.status).toBe(200);
      expect(await emptyBoardRes.json()).toEqual({
        products: [],
        backgrounds: [],
        ideas: [],
        folders: [],
        selectedIdeaId: null,
      });

      // Seed 1 product, 1 background, 2 ideas, then fire two concurrent select-final requests.
      await api.app.request(`/api/v1/organisations/${orgId}/creative-board/assets`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          kind: 'product',
          label: 'Cake',
          imageSrc: '/demo/board/cake-product.jpg',
          tag: 'added_by_us',
        }),
      });
      const withBg = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/creative-board/assets`, {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({
            kind: 'background',
            label: 'Studio',
            imageSrc: '/demo/board/studio-bg.jpg',
            tag: 'added_by_us',
          }),
        })
      ).json()) as { products: { id: string }[]; backgrounds: { id: string }[] };
      const productId = withBg.products[0]?.id ?? '';
      const backgroundId = withBg.backgrounds[0]?.id ?? '';

      await api.app.request(`/api/v1/organisations/${orgId}/creative-board/ideas`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({
          name: 'Idea A',
          productAssetId: productId,
          backgroundAssetId: backgroundId,
        }),
      });
      const withTwoIdeas = (await (
        await api.app.request(`/api/v1/organisations/${orgId}/creative-board/ideas`, {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({
            name: 'Idea B',
            productAssetId: productId,
            backgroundAssetId: backgroundId,
          }),
        })
      ).json()) as { ideas: { id: string }[] };

      const ideaAId = withTwoIdeas.ideas[0]?.id ?? '';
      const ideaBId = withTwoIdeas.ideas[1]?.id ?? '';

      const [resA, resB] = await Promise.all([
        api.app.request(
          `/api/v1/organisations/${orgId}/creative-board/ideas/${ideaAId}/select-final`,
          { method: 'POST', headers: authHeaders(staff.cookie, false) },
        ),
        api.app.request(
          `/api/v1/organisations/${orgId}/creative-board/ideas/${ideaBId}/select-final`,
          { method: 'POST', headers: authHeaders(staff.cookie, false) },
        ),
      ]);
      expect(resA.status).toBe(200);
      expect(resB.status).toBe(200);

      const selectedRows = await database.db
        .select()
        .from(creativeBoardIdeas)
        .where(eq(creativeBoardIdeas.organisationId, orgId));
      const selectedCount = selectedRows.filter((row) => row.isSelectedFinal).length;
      expect(selectedCount).toBe(1);

      // Deleting the product asset deletes dependent ideas and clears selectedIdeaId in one tx.
      const deleteRes = await api.app.request(
        `/api/v1/organisations/${orgId}/creative-board/assets/${productId}`,
        { method: 'DELETE', headers: authHeaders(staff.cookie, false) },
      );
      expect(deleteRes.status).toBe(200);
      const afterDelete = (await deleteRes.json()) as {
        ideas: unknown[];
        selectedIdeaId: string | null;
      };
      expect(afterDelete.ideas).toEqual([]);
      expect(afterDelete.selectedIdeaId).toBeNull();
    });
  });

  describe('error cases', () => {
    it('enforces cross-tenant 404, role 403, unsafe imageSrc 400, and DB check constraint', async () => {
      const staff = await signUpUser('Staff', 'platform_admin');
      const clientA = await signUpUser('Client A');
      const clientB = await signUpUser('Client B');
      const orgA = await createOrgAndCampaign(clientA.cookie, 'Org A', 'Campaign A');

      // Cross-tenant client gets 404.
      expect(
        (
          await api.app.request(
            `/api/v1/organisations/${orgA.orgId}/campaigns/${orgA.campaignId}/creative-sets`,
            { headers: authHeaders(clientB.cookie, false) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.orgId}/creative-board`, {
            headers: authHeaders(clientB.cookie, false),
          })
        ).status,
      ).toBe(404);

      // Same-org client gets 403 on staff creative board.
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgA.orgId}/creative-board`, {
            headers: authHeaders(clientA.cookie, false),
          })
        ).status,
      ).toBe(403);

      // Unsafe imageSrc rejected with 400.
      const badImgRes = await api.app.request(
        `/api/v1/organisations/${orgA.orgId}/creative-board/assets`,
        {
          method: 'POST',
          headers: authHeaders(staff.cookie),
          body: JSON.stringify({
            kind: 'product',
            label: 'XSS',
            imageSrc: 'javascript:alert(1)',
            tag: 'added_by_us',
          }),
        },
      );
      expect(badImgRes.status).toBe(400);

      // DB check constraint directly rejects unsafe image_src even outside API validation.
      await expect(
        database.db.insert(creativeBoardAssets).values({
          id: generateId(),
          organisationId: orgA.orgId,
          kind: 'product',
          label: 'Raw SQL XSS',
          imageSrc: 'data:image/svg+xml;base64,PHN2Zz4=',
          tag: 'added_by_us',
          position: 0,
        }),
      ).rejects.toThrow();
    });

    it('rejects generate with 409 when no plan exists or plan is staff_review, client_review, or changes_requested, and succeeds once approved', async () => {
      const staff = await signUpUser('Staff Gate', 'platform_admin');
      const client = await signUpUser('Client Gate');
      const { orgId, campaignId } = await createOrgAndCampaign(
        client.cookie,
        'Plan Gate Bakery',
        'Gate Campaign',
      );

      const generate = () =>
        api.app.request(
          `/api/v1/organisations/${orgId}/campaigns/${campaignId}/creative-sets/generate`,
          { method: 'POST', headers: authHeaders(staff.cookie, false) },
        );

      // 1. No plan exists -> 409
      const noPlanRes = await generate();
      expect(noPlanRes.status).toBe(409);
      const noPlanPayload = (await noPlanRes.json()) as { error: { message: string } };
      expect(noPlanPayload.error.message).toBe(
        'A creative set can only be generated after the budget plan is approved.',
      );

      // 2. Plan v1 in staff_review -> 409
      await approveBrief(client.cookie, staff.cookie, orgId, campaignId);
      const genPlanRes = await api.app.request(`/api/v1/organisations/${orgId}/plans`, {
        method: 'POST',
        headers: authHeaders(staff.cookie),
        body: JSON.stringify({ campaignId }),
      });
      expect(genPlanRes.status).toBe(201);
      const { plan: v1 } = (await genPlanRes.json()) as { plan: { id: string } };
      expect((await generate()).status).toBe(409);

      // 3. Plan v1 in client_review -> 409
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/approve`, {
            method: 'POST',
            headers: authHeaders(staff.cookie),
            body: JSON.stringify({ internalOnly: true }),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/approve`, {
            method: 'POST',
            headers: authHeaders(staff.cookie),
            body: JSON.stringify({}),
          })
        ).status,
      ).toBe(200);
      expect((await generate()).status).toBe(409);

      // 4. Client requests changes (v1 changes_requested, v2 staff_review) -> 409
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v1.id}/request-changes`, {
            method: 'POST',
            headers: authHeaders(client.cookie),
            body: JSON.stringify({ comment: 'Shift more budget to Stories' }),
          })
        ).status,
      ).toBe(200);
      expect((await generate()).status).toBe(409);

      // 5. Staff approves and sends v2, client approves v2 -> generate succeeds with 201
      const listPlansRes = await api.app.request(
        `/api/v1/organisations/${orgId}/plans?campaignId=${campaignId}`,
        { headers: authHeaders(staff.cookie, false) },
      );
      expect(listPlansRes.status).toBe(200);
      const { items } = (await listPlansRes.json()) as {
        items: { id: string; version: number }[];
      };
      const v2 = items.find((item) => item.version === 2);
      if (!v2) throw new Error('Expected v2 budget plan');

      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v2.id}/approve`, {
            method: 'POST',
            headers: authHeaders(staff.cookie),
            body: JSON.stringify({ internalOnly: true }),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v2.id}/approve`, {
            method: 'POST',
            headers: authHeaders(staff.cookie),
            body: JSON.stringify({}),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await api.app.request(`/api/v1/organisations/${orgId}/plans/${v2.id}/approve`, {
            method: 'POST',
            headers: authHeaders(client.cookie),
            body: JSON.stringify({}),
          })
        ).status,
      ).toBe(200);

      const okRes = await generate();
      expect(okRes.status).toBe(201);
    });

    it('generates distinct copy naming each business and offer for two campaigns with different briefs', async () => {
      const staff = await signUpUser('Staff Diff', 'platform_admin');
      const clientA = await signUpUser('Owner Alpha');
      const clientB = await signUpUser('Owner Beta');
      const orgA = await createOrgAndCampaign(clientA.cookie, 'Shapla Bookshop', 'Book Campaign');
      const orgB = await createOrgAndCampaign(clientB.cookie, 'Rupsha Solar', 'Solar Campaign');

      await seedApprovedPlan(clientA.cookie, staff.cookie, orgA.orgId, orgA.campaignId);
      await seedApprovedPlan(clientB.cookie, staff.cookie, orgB.orgId, orgB.campaignId);

      await database.db
        .update(briefs)
        .set({
          businessName: 'Shapla Bookshop',
          offer: '20% off Bangla fiction bundles',
          keyMessage: 'Curated books — Revised per feedback: INTERNAL_BRIEF_NOTE',
        })
        .where(eq(briefs.campaignId, orgA.campaignId));
      await database.db
        .update(briefs)
        .set({
          businessName: 'Rupsha Solar',
          offer: 'Free rooftop site assessment',
          keyMessage: '5-year warranty for home solar',
        })
        .where(eq(briefs.campaignId, orgB.campaignId));

      const resA = await api.app.request(
        `/api/v1/organisations/${orgA.orgId}/campaigns/${orgA.campaignId}/creative-sets/generate`,
        { method: 'POST', headers: authHeaders(staff.cookie, false) },
      );
      const resB = await api.app.request(
        `/api/v1/organisations/${orgB.orgId}/campaigns/${orgB.campaignId}/creative-sets/generate`,
        { method: 'POST', headers: authHeaders(staff.cookie, false) },
      );
      expect(resA.status).toBe(201);
      expect(resB.status).toBe(201);

      const payloadA = (await resA.json()) as {
        creativeSet: { creatives: { headline: string; primaryText: string; imageSrc: string }[] };
      };
      const payloadB = (await resB.json()) as {
        creativeSet: { creatives: { headline: string; primaryText: string; imageSrc: string }[] };
      };

      expect(payloadA.creativeSet.creatives[0]?.headline).toContain('Shapla Bookshop');
      expect(payloadA.creativeSet.creatives[0]?.primaryText).toContain(
        '20% off Bangla fiction bundles',
      );
      expect(payloadA.creativeSet.creatives[0]?.primaryText).not.toContain('INTERNAL_BRIEF_NOTE');
      expect(payloadA.creativeSet.creatives[0]?.primaryText).not.toContain('Revised per feedback');
      expect(payloadA.creativeSet.creatives[0]?.imageSrc).toBe('/demo/creative-placeholder.svg');

      expect(payloadB.creativeSet.creatives[0]?.headline).toContain('Rupsha Solar');
      expect(payloadB.creativeSet.creatives[0]?.primaryText).toContain(
        'Free rooftop site assessment',
      );
      expect(payloadB.creativeSet.creatives[0]?.headline).not.toBe(
        payloadA.creativeSet.creatives[0]?.headline,
      );
    });
  });
});
