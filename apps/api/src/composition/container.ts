import { createDrizzleAuditLog } from '../db/audit-log-repository.js';
import { createDatabase, type DatabaseOptions } from '../db/client.js';
import { createDrizzleRateLimiter } from '../db/rate-limit-repository.js';
import { type AuthnInfrastructure, createAuthnInfrastructure } from '../modules/authn/index.js';
import { type AuthzInfrastructure, createAuthzInfrastructure } from '../modules/authz/index.js';
import {
  type BriefsUseCases,
  createBriefsInfrastructure,
  createBriefsUseCases,
} from '../modules/briefs/index.js';
import {
  type CampaignsUseCases,
  createCampaignsInfrastructure,
  createCampaignsUseCases,
} from '../modules/campaigns/index.js';
import {
  type ConversationsUseCases,
  createConversationsInfrastructure,
  createConversationsUseCases,
} from '../modules/conversations/index.js';
import {
  type CreativesUseCases,
  createCreativesInfrastructure,
  createCreativesUseCases,
  createObjectStorageFromEnv,
} from '../modules/creatives/index.js';
import {
  createFactsInfrastructure,
  createFactsUseCases,
  type FactsUseCases,
} from '../modules/facts/index.js';
import {
  createPlansInfrastructure,
  createPlansUseCases,
  type PlansUseCases,
} from '../modules/plans/index.js';
import {
  createPlatformAdminUseCases,
  type PlatformAdminUseCases,
} from '../modules/platform-admin/index.js';
import {
  createDrizzlePublishingRepository,
  createPublishingUseCases,
  type PublishingUseCases,
} from '../modules/publishing/index.js';
import {
  createTenancyInfrastructure,
  createTenancyUseCases,
  DEFAULT_ORGANISATION_CREATE_RATE_LIMIT,
  type TenancyInfrastructure,
  type TenancyUseCases,
} from '../modules/tenancy/index.js';
import type { AuditLogPort } from '../shared/audit.js';
import {
  createNodemailerMailer,
  DEVELOPMENT_SMTP_TIMEOUTS,
} from '../shared/email/nodemailer-mailer.js';
import type { AppEnvConfig } from '../shared/env.js';
import { createLogger, type Logger } from '../shared/logger.js';
import type { MailerPort } from '../shared/ports.js';
import { createNoopRateLimiter } from '../shared/rate-limit.js';

/** What tests may replace. Everything else comes from the env. */
export interface ContainerOverrides {
  /** Replaces the nodemailer adapter, e.g. with a capturing mailer in tests. */
  mailer?: MailerPort;
  /** Replaces the Drizzle audit log, e.g. with one that fails after writing in tests. */
  auditLog?: AuditLogPort;
  /** Better Auth rate limiting. Default: `env.authRateLimitEnabled`. */
  rateLimitEnabled?: boolean;
  /** Organisation creation rate limiting. Default: `rateLimitEnabled ?? env.authRateLimitEnabled`. */
  organisationCreateRateLimit?: {
    enabled?: boolean;
    windowMs?: number;
    maxRequests?: number;
  };
  /** Whether email verification is required before sign-in. Default: `env.requireEmailVerification`. */
  requireEmailVerification?: boolean;
  /** Platform 2FA policy when no settings row exists. Default: on, except in development. */
  defaultRequirePlatformMfa?: boolean;
  /** Shorter database bounds or a smaller pool, for the timeout tests. Default: production values. */
  database?: Pick<
    DatabaseOptions,
    'statementTimeoutMs' | 'queryTimeoutMs' | 'connectionTimeoutMs' | 'max'
  >;
}

type Database = ReturnType<typeof createDatabase>;

export interface AppContainer {
  env: AppEnvConfig;
  logger: Logger;
  /**
   * No raw Drizzle client: modules reach the database only through their own repositories and
   * `unitOfWork`. Tests that need raw SQL open their own handle (`src/test/database.ts`).
   */
  database: Pick<Database, 'unitOfWork' | 'ping'>;
  mailer: MailerPort;
  /** The shared, transaction-aware audit log. Any module may be given it, `authn` included. */
  auditLog: AuditLogPort;
  authn: AuthnInfrastructure;
  authz: AuthzInfrastructure;
  tenancy: TenancyInfrastructure;
  tenancyUseCases: TenancyUseCases;
  briefs: BriefsUseCases;
  campaigns: CampaignsUseCases;
  conversations: ConversationsUseCases;
  creatives: CreativesUseCases;
  facts: FactsUseCases;
  plans: PlansUseCases;
  publishing: PublishingUseCases;
  platformAdmin: PlatformAdminUseCases;
  /** Ends the database pool. Safe to call more than once. */
  close(): Promise<void>;
}

/**
 * The composition root: the only place that constructs repositories, use cases and adapters.
 * Nothing here connects on construction; the pool opens connections on first use.
 */
export function createContainer(
  env: AppEnvConfig,
  overrides: ContainerOverrides = {},
): AppContainer {
  // A silent logger prints nothing, so it skips the pino-pretty worker thread. The worker is
  // unref'd and never keeps the process alive; skipping it only saves a thread.
  const logger = createLogger(env.logLevel, {
    pretty: env.nodeEnv === 'development' && env.logLevel !== 'silent',
  });
  const database = createDatabase(env.databaseUrl, {
    max: env.databasePoolMax,
    ...overrides.database,
    logger,
  });

  const mailer =
    overrides.mailer ??
    createNodemailerMailer({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      from: env.emailFrom,
      user: env.smtpUser,
      pass: env.smtpPass,
      timeouts: env.nodeEnv === 'development' ? DEVELOPMENT_SMTP_TIMEOUTS : undefined,
    });

  const auditLog = overrides.auditLog ?? createDrizzleAuditLog(database.db);

  const requireEmailVerification =
    overrides.requireEmailVerification ?? env.requireEmailVerification;

  const authn = createAuthnInfrastructure({
    db: database.db,
    secret: env.betterAuthSecret,
    baseUrl: env.betterAuthUrl,
    webOrigin: env.webOrigin,
    trustedOrigins: env.trustedOrigins,
    nodeEnv: env.nodeEnv,
    mailer,
    logger,
    googleClientId: env.googleClientId,
    googleClientSecret: env.googleClientSecret,
    rateLimitEnabled: overrides.rateLimitEnabled ?? env.authRateLimitEnabled,
    requireEmailVerification,
    auditLog,
  });

  const authz = createAuthzInfrastructure(database.db, {
    defaultRequirePlatformMfa: overrides.defaultRequirePlatformMfa ?? env.nodeEnv !== 'development',
    requireEmailVerification,
  });

  const tenancy = createTenancyInfrastructure(database.db);

  const orgRateLimitEnabled =
    overrides.organisationCreateRateLimit?.enabled ??
    overrides.rateLimitEnabled ??
    env.authRateLimitEnabled;
  const orgRateLimiter = orgRateLimitEnabled
    ? createDrizzleRateLimiter(database.db)
    : createNoopRateLimiter();
  const tenancyUseCases = createTenancyUseCases({
    unitOfWork: database.unitOfWork,
    organisationRepository: tenancy.organisationRepository,
    authorizationEngine: authz.authorizationEngine,
    auditLog,
    rateLimiter: orgRateLimiter,
    createRateLimit: {
      windowMs:
        overrides.organisationCreateRateLimit?.windowMs ??
        DEFAULT_ORGANISATION_CREATE_RATE_LIMIT.windowMs,
      maxRequests:
        overrides.organisationCreateRateLimit?.maxRequests ??
        DEFAULT_ORGANISATION_CREATE_RATE_LIMIT.maxRequests,
    },
  });

  const campaignsInfra = createCampaignsInfrastructure(database.db);
  const campaigns = createCampaignsUseCases({
    unitOfWork: database.unitOfWork,
    authorizationEngine: authz.authorizationEngine,
    campaignRepository: campaignsInfra.campaignRepository,
    auditLog,
  });

  const conversationsInfra = createConversationsInfrastructure(database.db);
  const conversations = createConversationsUseCases({
    unitOfWork: database.unitOfWork,
    authorizationEngine: authz.authorizationEngine,
    conversationRepository: conversationsInfra.conversationRepository,
    conversationReadRepository: conversationsInfra.conversationReadRepository,
    messageRepository: conversationsInfra.messageRepository,
    auditLog,
    findOrganisationByScope: (scope, tx) => tenancy.organisationRepository.findById(scope, tx),
  });

  const factsInfra = createFactsInfrastructure(database.db);
  const facts = createFactsUseCases({
    unitOfWork: database.unitOfWork,
    authorizationEngine: authz.authorizationEngine,
    clientFactsRepository: factsInfra.clientFactsRepository,
    knowledgeFactsRepository: factsInfra.knowledgeFactsRepository,
    auditLog,
    campaignExistsInOrg: async (scope, campaignId, tx) => {
      const campaign = await campaignsInfra.campaignRepository.findById(scope, campaignId, tx);
      return campaign !== null;
    },
  });

  const briefsInfra = createBriefsInfrastructure(database.db);
  const briefs = createBriefsUseCases({
    unitOfWork: database.unitOfWork,
    authorizationEngine: authz.authorizationEngine,
    briefRepository: briefsInfra.briefRepository,
    campaignRepository: campaignsInfra.campaignRepository,
    clientFactsRepository: factsInfra.clientFactsRepository,
    knowledgeFactsRepository: factsInfra.knowledgeFactsRepository,
    auditLog,
    findOrganisationByScope: (scope, tx) => tenancy.organisationRepository.findById(scope, tx),
  });

  const plansInfra = createPlansInfrastructure(database.db);
  const plans = createPlansUseCases({
    unitOfWork: database.unitOfWork,
    authorizationEngine: authz.authorizationEngine,
    planRepository: plansInfra.planRepository,
    auditLog,
    findCampaignInOrg: (scope, campaignId, tx) =>
      campaignsInfra.campaignRepository.findById(scope, campaignId, tx),
    findLatestBriefInOrg: (scope, campaignId, tx) =>
      briefsInfra.briefRepository.findLatestByCampaign(
        scope,
        campaignId,
        { visibility: 'all' },
        tx,
      ),
    updateCampaignStage: (scope, campaignId, stage, tx) =>
      campaignsInfra.campaignRepository.updateStage(scope, campaignId, stage, tx),
  });

  const creativesInfra = createCreativesInfrastructure(database.db);
  const objectStorage = createObjectStorageFromEnv(env, logger);
  const creatives = createCreativesUseCases({
    unitOfWork: database.unitOfWork,
    authorizationEngine: authz.authorizationEngine,
    creativesRepository: creativesInfra.creativesRepository,
    creativeBoardRepository: creativesInfra.creativeBoardRepository,
    creativeMediaRepository: creativesInfra.creativeMediaRepository,
    objectStorage,
    campaignRepository: campaignsInfra.campaignRepository,
    hasApprovedBudgetPlan: (scope, campaignId, tx) =>
      plans.hasApprovedBudgetPlan(scope, campaignId, tx),
    findApprovedBrief: async (scope, campaignId, tx) => {
      const campaignBriefs = await briefsInfra.briefRepository.listByCampaign(
        scope,
        campaignId,
        { visibility: 'all' },
        tx,
      );
      const approved = campaignBriefs
        .filter((brief) => brief.status === 'approved')
        .sort((a, b) => b.version - a.version)[0];
      if (!approved) {
        return null;
      }
      return {
        businessName: approved.businessName,
        offer: approved.offer,
        goal: approved.goal,
        keyMessage: approved.keyMessage,
        tone: approved.tone,
        audienceAreas: approved.audienceAreas,
      };
    },
    auditLog,
  });

  const publishingRepository = createDrizzlePublishingRepository(database.db);
  const publishing = createPublishingUseCases({
    unitOfWork: database.unitOfWork,
    authorizationEngine: authz.authorizationEngine,
    publishingRepository,
    auditLog,
    findCampaignInOrganisation: (scope, campaignId, tx) =>
      campaignsInfra.campaignRepository.findById(scope, campaignId, tx),
    updateCampaignStage: (scope, campaignId, stage, tx, expectedStages) =>
      campaignsInfra.campaignRepository.updateStage(scope, campaignId, stage, tx, expectedStages),
    findCreativeSetStatus: async (scope, campaignId, creativeSetId, tx) => {
      const set = await creativesInfra.creativesRepository.findSetById(
        scope,
        campaignId,
        creativeSetId,
        tx,
      );
      return set ? set.status : null;
    },
    findApprovedBudgetPlan: (scope, campaignId, tx) =>
      plans.findApprovedBudgetPlan(scope, campaignId, tx),
  });

  const platformAdmin = createPlatformAdminUseCases({
    unitOfWork: database.unitOfWork,
    authorizationRepository: authz.authorizationRepository,
    authUserLookup: authn.userLookup,
    auditLog,
    isPlatformMfaRequired: authz.authorizationEngine.isPlatformMfaRequired,
    requireEmailVerification,
  });

  let closing: Promise<void> | undefined;

  return {
    env,
    logger,
    database: { unitOfWork: database.unitOfWork, ping: database.ping },
    mailer,
    auditLog,
    authn,
    authz,
    tenancy,
    tenancyUseCases,
    briefs,
    campaigns,
    conversations,
    creatives,
    facts,
    plans,
    publishing,
    platformAdmin,
    close() {
      closing ??= database.close();
      return closing;
    },
  };
}
