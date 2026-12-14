import type { Persona } from '@alias/contracts';
import {
  ORG_BANANI_BOTANICALS,
  ORG_GAZIPUR_NURSERY,
  ORG_KANCHAN_BAKE_HOUSE,
  ORG_KANCHAN_CATERING,
  ORG_KARNAFULI_LEATHER,
  ORG_PADMA_POTTERY,
  ORG_SHAPLA_WEAVES,
  ORG_SREEMANGAL_LEAF,
  ORG_UTTARA_FITWEAR,
} from './organisations';

/** Fixture persona ids. Every name is invented (D1). */
export const PERSONA_FARZANA = 'persona-farzana';
export const PERSONA_TANVIR = 'persona-tanvir';
export const PERSONA_NUSRAT = 'persona-nusrat';
export const PERSONA_RASHED = 'persona-rashed';
export const PERSONA_TARIQ = 'persona-tariq';
export const PERSONA_KAMRUL = 'persona-kamrul';
export const PERSONA_NADIA = 'persona-nadia';
export const PERSONA_SAMIRA = 'persona-samira';
export const PERSONA_FAHIM = 'persona-fahim';
export const PERSONA_MAHMUD = 'persona-mahmud';

/** The emails the story signs in with. The `.example` domain is reserved: it never delivers. */
export const FARZANA_EMAIL = 'farzana@kanchanbakehouse.example';
export const TANVIR_EMAIL = 'tanvir@alias.example';
export const NUSRAT_EMAIL = 'nusrat@alias.example';

export const personas: Persona[] = [
  {
    id: PERSONA_FARZANA,
    name: 'Farzana Akter',
    email: FARZANA_EMAIL,
    role: 'client',
    organisationIds: [ORG_KANCHAN_BAKE_HOUSE, ORG_KANCHAN_CATERING],
  },
  {
    id: PERSONA_TANVIR,
    name: 'Tanvir Hasan',
    email: TANVIR_EMAIL,
    role: 'operator',
    organisationIds: [],
  },
  {
    id: PERSONA_NUSRAT,
    name: 'Nusrat Jahan',
    email: NUSRAT_EMAIL,
    role: 'admin',
    organisationIds: [],
  },
  {
    id: PERSONA_RASHED,
    name: 'Rashed Karim',
    email: 'rashed@shaplaweaves.example',
    role: 'client',
    organisationIds: [ORG_SHAPLA_WEAVES],
  },
  {
    id: PERSONA_TARIQ,
    name: 'Tariq Mahmud',
    email: 'tariq@padmapottery.example',
    role: 'client',
    organisationIds: [ORG_PADMA_POTTERY],
  },
  {
    id: PERSONA_KAMRUL,
    name: 'Kamrul Islam',
    email: 'kamrul@sreemangalleaf.example',
    role: 'client',
    organisationIds: [ORG_SREEMANGAL_LEAF],
  },
  {
    id: PERSONA_NADIA,
    name: 'Nadia Chowdhury',
    email: 'nadia@karnafulileather.example',
    role: 'client',
    organisationIds: [ORG_KARNAFULI_LEATHER],
  },
  {
    id: PERSONA_SAMIRA,
    name: 'Samira Rahman',
    email: 'samira@bananibotanicals.example',
    role: 'client',
    organisationIds: [ORG_BANANI_BOTANICALS],
  },
  {
    id: PERSONA_FAHIM,
    name: 'Fahim Ahmed',
    email: 'fahim@uttarafitwear.example',
    role: 'client',
    organisationIds: [ORG_UTTARA_FITWEAR],
  },
  {
    id: PERSONA_MAHMUD,
    name: 'Mahmudul Hasan',
    email: 'mahmud@gazipurnursery.example',
    role: 'client',
    organisationIds: [ORG_GAZIPUR_NURSERY],
  },
];

/**
 * The personas in the demo toolbar's "View as" list and on `/sign-in`, in that order: the client
 * owner, the operator, the admin. Rashed, Tariq, Kamrul, Nadia, Samira, Fahim, and Mahmud exist in
 * the data (and can sign in by typed email) but are not offered in "View as".
 */
export const VIEW_AS_PERSONA_IDS = [PERSONA_FARZANA, PERSONA_TANVIR, PERSONA_NUSRAT];

/** The client every intake signs in as at the email step (see `/chat` in the screen map). */
export const DEMO_CLIENT_OWNER_ID = PERSONA_FARZANA;
