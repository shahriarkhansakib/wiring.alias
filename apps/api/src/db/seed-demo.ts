import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { RunStage } from '@alias/contracts';
import { createApiApp } from '../app.js';
import { createContainer } from '../composition/container.js';
import type { AuthenticatedIdentity } from '../modules/authn/index.js';
import { type AppEnvConfig, loadEnv } from '../shared/env.js';
import { describeDatabaseError } from './connection-error.js';
import { assertSafeNonProductionDatabase } from './env-guard.js';

export const DEMO_PASSWORD_MIN_LENGTH = 8;

export interface DemoSeedUserDef {
  readonly email: string;
  readonly name: string;
}

export interface DemoSeedCampaignDef {
  readonly name: string;
  readonly stage: RunStage;
}

export interface DemoSeedOrganisationDef {
  readonly name: string;
  readonly ownerEmail: string;
  readonly memberEmails: readonly string[];
  readonly campaigns: readonly DemoSeedCampaignDef[];
}

/**
 * Fictional client users on `@demo.alias.local` addresses (8 owners, 2 members). Never includes
 * `super_admin`, `platform_admin`, or any other staff account.
 */
export const DEMO_USERS: readonly DemoSeedUserDef[] = [
  { email: 'farzana@demo.alias.local', name: 'Farzana Akter' },
  { email: 'arif@demo.alias.local', name: 'Arif Hossain' },
  { email: 'rashed@demo.alias.local', name: 'Rashed Karim' },
  { email: 'mitu@demo.alias.local', name: 'Mitu Begum' },
  { email: 'tariq@demo.alias.local', name: 'Tariq Mahmud' },
  { email: 'kamrul@demo.alias.local', name: 'Kamrul Islam' },
  { email: 'nadia@demo.alias.local', name: 'Nadia Chowdhury' },
  { email: 'samira@demo.alias.local', name: 'Samira Rahman' },
  { email: 'fahim@demo.alias.local', name: 'Fahim Ahmed' },
  { email: 'mahmud@demo.alias.local', name: 'Mahmudul Hasan' },
];

/**
 * Nine invented Bangladeshi client organisations and their campaigns across a spread of stages.
 */
export const DEMO_ORGANISATIONS: readonly DemoSeedOrganisationDef[] = [
  {
    name: 'Kanchan Bake House',
    ownerEmail: 'farzana@demo.alias.local',
    memberEmails: ['arif@demo.alias.local'],
    campaigns: [
      { name: 'Kanchan Bake House: Eid cookie boxes', stage: 'results' },
      { name: 'Kanchan Bake House: Monsoon birthday cakes', stage: 'brief' },
    ],
  },
  {
    name: 'Kanchan Catering',
    ownerEmail: 'farzana@demo.alias.local',
    memberEmails: [],
    campaigns: [{ name: 'Kanchan Catering: Corporate lunch boxes', stage: 'intake' }],
  },
  {
    name: 'Shapla Weaves',
    ownerEmail: 'rashed@demo.alias.local',
    memberEmails: ['mitu@demo.alias.local'],
    campaigns: [{ name: 'Shapla Weaves: Handloom sarees and scarves', stage: 'live' }],
  },
  {
    name: 'Padma Pottery House',
    ownerEmail: 'tariq@demo.alias.local',
    memberEmails: [],
    campaigns: [{ name: 'Padma Pottery House: Terracotta dinnerware launch', stage: 'creatives' }],
  },
  {
    name: 'Sreemangal Leaf Co.',
    ownerEmail: 'kamrul@demo.alias.local',
    memberEmails: [],
    campaigns: [{ name: 'Sreemangal Leaf Co.: First-flush orthodox tea', stage: 'plan' }],
  },
  {
    name: 'Karnafuli Leatherworks',
    ownerEmail: 'nadia@demo.alias.local',
    memberEmails: [],
    campaigns: [{ name: 'Karnafuli Leatherworks: Full-grain office bags', stage: 'publishing' }],
  },
  {
    name: 'Banani Botanicals',
    ownerEmail: 'samira@demo.alias.local',
    memberEmails: [],
    campaigns: [{ name: 'Banani Botanicals: Cold-pressed hair oil', stage: 'creatives' }],
  },
  {
    name: 'Uttara Fitwear',
    ownerEmail: 'fahim@demo.alias.local',
    memberEmails: [],
    campaigns: [{ name: 'Uttara Fitwear: Summer cotton activewear', stage: 'plan' }],
  },
  {
    name: 'Gazipur Green Nursery',
    ownerEmail: 'mahmud@demo.alias.local',
    memberEmails: [],
    campaigns: [{ name: 'Gazipur Green Nursery: Indoor foliage planters', stage: 'brief' }],
  },
];

export interface DemoSeedGuardOptions {
  databaseUrl: string;
  nodeEnv: string | undefined;
  dbEnv: string | undefined;
  allowedRemoteHost?: string | undefined;
}

export interface DemoSeedOptions extends DemoSeedGuardOptions {
  demoPassword?: string | undefined;
  env?: AppEnvConfig;
}

export interface DemoSeedResult {
  usersCreated: number;
  organisationsCreated: number;
  membershipsCreated: number;
  campaignsCreated: number;
  nothingToDo: boolean;
}

/**
 * Verifies the target database is marked `dev` or `staging`, does not look like production, and is
 * on a local host (unless `ALIAS_SEED_ALLOWED_HOST` matches the remote hostname exactly).
 */
export function assertSafeDemoSeedDatabase(options: DemoSeedGuardOptions): void {
  assertSafeNonProductionDatabase({
    databaseUrl: options.databaseUrl,
    nodeEnv: options.nodeEnv,
    dbEnv: options.dbEnv,
    command: 'db:seed:demo',
    requireLocalHost: true,
    allowedRemoteHost: options.allowedRemoteHost,
  });
}

/**
 * Validates `DEMO_SEED_PASSWORD` from the caller's environment. Never falls back to a default
 * password in code because this repository is public.
 */
export function requireDemoSeedPassword(password: string | undefined): string {
  const trimmed = password?.trim();
  if (!trimmed) {
    throw new Error(
      'Refusing db:seed:demo: DEMO_SEED_PASSWORD is unset. Set DEMO_SEED_PASSWORD (at least 8 characters) in your environment before running the demo seed.',
    );
  }
  if (trimmed.length < DEMO_PASSWORD_MIN_LENGTH) {
    throw new Error(
      `Refusing db:seed:demo: DEMO_SEED_PASSWORD must be at least ${DEMO_PASSWORD_MIN_LENGTH} characters long.`,
    );
  }
  return trimmed;
}

function toIdentity(record: {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
}): AuthenticatedIdentity {
  return {
    userId: record.id,
    sessionId: `demo-seed-${record.id}`,
    email: record.email,
    name: record.name,
    emailVerified: record.emailVerified,
    mfaEnabled: record.twoFactorEnabled,
  };
}

/**
 * Guards and idempotently seeds the nine demo client organisations, their `@demo.alias.local`
 * owners/members, and campaigns across a spread of stages through the real application services.
 */
export async function runDemoSeed(options: DemoSeedOptions): Promise<DemoSeedResult> {
  assertSafeDemoSeedDatabase(options);
  const password = requireDemoSeedPassword(options.demoPassword);

  const baseEnv = options.env ?? loadEnv({ LOG_LEVEL: 'silent' });
  const resolvedEnv: AppEnvConfig = {
    ...baseEnv,
    databaseUrl: options.databaseUrl,
  };

  const container = createContainer(resolvedEnv, {
    rateLimitEnabled: false,
    organisationCreateRateLimit: { enabled: false },
    requireEmailVerification: false,
    defaultRequirePlatformMfa: false,
    mailer: { async sendEmail() {} },
  });
  const { app } = createApiApp(container);

  let usersCreated = 0;
  let organisationsCreated = 0;
  let membershipsCreated = 0;
  let campaignsCreated = 0;

  try {
    const identitiesByEmail = new Map<string, AuthenticatedIdentity>();

    for (const userDef of DEMO_USERS) {
      let existing = await container.authn.userLookup.findByEmail(userDef.email);
      if (!existing) {
        const res = await app.request('/api/auth/sign-up/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: resolvedEnv.webOrigin,
          },
          body: JSON.stringify({
            name: userDef.name,
            email: userDef.email,
            password,
          }),
        });
        if (!res.ok) {
          throw new Error(
            `Failed to create demo user ${userDef.email}: ${res.status} ${await res.text()}`,
          );
        }
        existing = await container.authn.userLookup.findByEmail(userDef.email);
        if (!existing) {
          throw new Error(`Demo user ${userDef.email} was not found after sign-up.`);
        }
        usersCreated += 1;
      }

      identitiesByEmail.set(userDef.email, toIdentity(existing));
    }

    for (const orgDef of DEMO_ORGANISATIONS) {
      const ownerIdentity = identitiesByEmail.get(orgDef.ownerEmail);
      if (!ownerIdentity) {
        throw new Error(`Missing demo owner identity for ${orgDef.ownerEmail}`);
      }

      const existingOrgs = await container.tenancyUseCases.listOrganisations({
        identity: ownerIdentity,
        page: 1,
        limit: 100,
      });
      let org = existingOrgs.items.find((item) => item.name === orgDef.name);
      if (!org) {
        const created = await container.tenancyUseCases.createOrganisation({
          identity: ownerIdentity,
          name: orgDef.name,
          requestId: null,
        });
        org = created.organisation;
        organisationsCreated += 1;
      }

      if (orgDef.memberEmails.length > 0) {
        const scope = await container.authz.authorizationEngine.authorizeOrganisation(
          ownerIdentity,
          org.id,
          'organisation:write',
        );
        for (const memberEmail of orgDef.memberEmails) {
          const memberIdentity = identitiesByEmail.get(memberEmail);
          if (!memberIdentity) {
            throw new Error(`Missing demo member identity for ${memberEmail}`);
          }
          const existingMember = await container.tenancy.organisationMemberRepository.findByUser(
            scope,
            memberIdentity.userId,
          );
          if (!existingMember) {
            await container.tenancy.organisationMemberRepository.add(scope, {
              userId: memberIdentity.userId,
              role: 'member',
            });
            membershipsCreated += 1;
          }
        }
      }

      const existingCampaigns = await container.campaigns.listCampaigns({
        actor: ownerIdentity,
        organisationId: org.id,
        page: 1,
        limit: 100,
      });
      const existingNames = new Set(existingCampaigns.items.map((item) => item.name));

      for (const campaignDef of orgDef.campaigns) {
        if (!existingNames.has(campaignDef.name)) {
          await container.campaigns.createCampaign({
            actor: ownerIdentity,
            organisationId: org.id,
            name: campaignDef.name,
            stage: campaignDef.stage,
            requestId: null,
          });
          campaignsCreated += 1;
        }
      }
    }

    const nothingToDo =
      usersCreated === 0 &&
      organisationsCreated === 0 &&
      membershipsCreated === 0 &&
      campaignsCreated === 0;

    return {
      usersCreated,
      organisationsCreated,
      membershipsCreated,
      campaignsCreated,
      nothingToDo,
    };
  } finally {
    await container.close();
  }
}

async function main() {
  const env = loadEnv({ LOG_LEVEL: 'silent' });
  const result = await runDemoSeed({
    databaseUrl: env.databaseUrlDirect ?? env.databaseUrl,
    nodeEnv: process.env.NODE_ENV ?? env.nodeEnv,
    dbEnv: process.env.ALIAS_DB_ENV ?? env.dbEnv,
    allowedRemoteHost: process.env.ALIAS_SEED_ALLOWED_HOST,
    demoPassword: process.env.DEMO_SEED_PASSWORD,
    env,
  });

  if (result.nothingToDo) {
    console.log(
      'Demo seed: nothing to do (all 9 demo organisations, users, memberships, and campaigns already exist).',
    );
    return;
  }

  console.log(
    `Demo seed complete: created ${result.usersCreated} users, ${result.organisationsCreated} organisations, ${result.membershipsCreated} memberships, ${result.campaignsCreated} campaigns.`,
  );
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  main().catch((error) => {
    console.error(`Demo seed failed: ${describeDatabaseError(error, process.env.DATABASE_URL)}`);
    process.exit(1);
  });
}
