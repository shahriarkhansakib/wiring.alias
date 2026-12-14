import type { ClientFacts, ClientOrganisation, MetaConnection } from '@alias/contracts';

/** Fixture organisation ids (D2 in docs/screen-map.md). */
export const ORG_KANCHAN_BAKE_HOUSE = 'org-kanchan-bake-house';
export const ORG_KANCHAN_CATERING = 'org-kanchan-catering';
export const ORG_SHAPLA_WEAVES = 'org-shapla-weaves';
export const ORG_PADMA_POTTERY = 'org-padma-pottery';
export const ORG_SREEMANGAL_LEAF = 'org-sreemangal-leaf';
export const ORG_KARNAFULI_LEATHER = 'org-karnafuli-leather';
export const ORG_BANANI_BOTANICALS = 'org-banani-botanicals';
export const ORG_UTTARA_FITWEAR = 'org-uttara-fitwear';
export const ORG_GAZIPUR_NURSERY = 'org-gazipur-nursery';

/**
 * The nine client organisations. Staff ids are written out here rather than imported from
 * `personas.ts`, because that file imports this one.
 */
export const organisations: ClientOrganisation[] = [
  {
    id: ORG_KANCHAN_BAKE_HOUSE,
    name: 'Kanchan Bake House',
    city: 'Dhanmondi, Dhaka',
    industry: 'Home bakery: custom cakes and cookie boxes',
    assignedStaffIds: ['persona-tanvir'],
  },
  {
    id: ORG_KANCHAN_CATERING,
    name: 'Kanchan Catering',
    city: 'Dhaka',
    industry: 'Event catering',
    assignedStaffIds: ['persona-tanvir'],
  },
  {
    id: ORG_SHAPLA_WEAVES,
    name: 'Shapla Weaves',
    city: 'Sylhet',
    industry: 'Handloom sarees and scarves',
    assignedStaffIds: [],
  },
  {
    id: ORG_PADMA_POTTERY,
    name: 'Padma Pottery House',
    city: 'Rajshahi',
    industry: 'Handcrafted terracotta dinnerware and planters',
    assignedStaffIds: [],
  },
  {
    id: ORG_SREEMANGAL_LEAF,
    name: 'Sreemangal Leaf Co.',
    city: 'Sreemangal',
    industry: 'Single-estate orthodox teas and herbal blends',
    assignedStaffIds: ['persona-tanvir'],
  },
  {
    id: ORG_KARNAFULI_LEATHER,
    name: 'Karnafuli Leatherworks',
    city: 'Chattogram',
    industry: 'Full-grain stitched leather bags and wallets',
    assignedStaffIds: ['persona-nusrat'],
  },
  {
    id: ORG_BANANI_BOTANICALS,
    name: 'Banani Botanicals',
    city: 'Banani, Dhaka',
    industry: 'Cold-pressed botanical skincare and hair oils',
    assignedStaffIds: ['persona-nusrat'],
  },
  {
    id: ORG_UTTARA_FITWEAR,
    name: 'Uttara Fitwear',
    city: 'Uttara, Dhaka',
    industry: 'Breathable cotton activewear and loungewear',
    assignedStaffIds: [],
  },
  {
    id: ORG_GAZIPUR_NURSERY,
    name: 'Gazipur Green Nursery',
    city: 'Gazipur',
    industry: 'Indoor foliage plants and ceramic planters',
    assignedStaffIds: ['persona-tanvir'],
  },
];

/** A ClientFacts record with all 39 fields missing, plus optional overrides. */
export function emptyClientFacts(
  organisationId: string,
  overrides: Partial<ClientFacts> = {},
): ClientFacts {
  return {
    organisationId,
    companyName: null,
    industry: null,
    website: null,
    businessDescription: null,
    businessLocation: null,
    productName: null,
    category: null,
    retailPrice: null,
    description: null,
    uniqueSellingProposition: null,
    primaryOffer: null,
    secondaryOffer: null,
    keyFeatures: [],
    mainBenefits: [],
    primaryObjective: null,
    desiredResult: null,
    secondaryObjectives: [],
    keyPerformanceIndicators: [],
    ageRange: null,
    gender: null,
    location: null,
    audienceDescription: null,
    demographics: null,
    customerPainPoints: [],
    totalBudget: null,
    currency: null,
    budgetType: null,
    flexibility: null,
    targetDuration: null,
    launchReadiness: null,
    expectedLaunchDate: null,
    importantDeadlines: [],
    brandVoice: null,
    brandPersonality: null,
    brandPositioning: null,
    brandGuidelines: null,
    brandColors: [],
    visualStyle: null,
    preferredPlatforms: [],
    competitorNames: [],
    contentTypes: [],
    previousExperience: null,
    otherClientPreferences: null,
    courierPartner: null,
    responseTime: null,
    ...overrides,
  };
}

/** A Meta connection with nothing connected yet. */
export function notConnected(organisationId: string): MetaConnection {
  return {
    organisationId,
    status: 'not_connected',
    adAccountName: null,
    adAccountId: null,
    pageName: null,
    connectedAt: null,
    connectedBy: null,
  };
}

/**
 * The one fake ad account each organisation can connect in Settings (the simulated Meta consent
 * step offers only this one). Ad account ids are invented and follow Meta's `act_` shape.
 */
export const fakeAdAccounts: Record<
  string,
  { adAccountName: string; adAccountId: string; pageName: string }
> = {
  [ORG_KANCHAN_BAKE_HOUSE]: {
    adAccountName: 'Kanchan Bake House Ads',
    adAccountId: 'act_1000000001',
    pageName: 'Kanchan Bake House',
  },
  [ORG_KANCHAN_CATERING]: {
    adAccountName: 'Kanchan Catering Ads',
    adAccountId: 'act_1000000002',
    pageName: 'Kanchan Catering',
  },
  [ORG_SHAPLA_WEAVES]: {
    adAccountName: 'Shapla Weaves Ads',
    adAccountId: 'act_1000000003',
    pageName: 'Shapla Weaves',
  },
  [ORG_PADMA_POTTERY]: {
    adAccountName: 'Padma Pottery House Ads',
    adAccountId: 'act_1000000004',
    pageName: 'Padma Pottery House',
  },
  [ORG_SREEMANGAL_LEAF]: {
    adAccountName: 'Sreemangal Leaf Co. Ads',
    adAccountId: 'act_1000000005',
    pageName: 'Sreemangal Leaf Co.',
  },
  [ORG_KARNAFULI_LEATHER]: {
    adAccountName: 'Karnafuli Leatherworks Ads',
    adAccountId: 'act_1000000006',
    pageName: 'Karnafuli Leatherworks',
  },
  [ORG_BANANI_BOTANICALS]: {
    adAccountName: 'Banani Botanicals Ads',
    adAccountId: 'act_1000000007',
    pageName: 'Banani Botanicals',
  },
  [ORG_UTTARA_FITWEAR]: {
    adAccountName: 'Uttara Fitwear Ads',
    adAccountId: 'act_1000000008',
    pageName: 'Uttara Fitwear',
  },
  [ORG_GAZIPUR_NURSERY]: {
    adAccountName: 'Gazipur Green Nursery Ads',
    adAccountId: 'act_1000000009',
    pageName: 'Gazipur Green Nursery',
  },
};
