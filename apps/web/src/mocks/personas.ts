import type { Persona } from '@alias/contracts';
import { ORG_KANCHAN_BAKE_HOUSE, ORG_KANCHAN_CATERING, ORG_SHAPLA_WEAVES } from './organisations';

/** Fixture persona ids. Every name is invented (D1). */
export const PERSONA_FARZANA = 'persona-farzana';
export const PERSONA_TANVIR = 'persona-tanvir';
export const PERSONA_NUSRAT = 'persona-nusrat';
export const PERSONA_RASHED = 'persona-rashed';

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
];

/**
 * The personas in the demo toolbar's "View as" list and on `/sign-in`, in that order: the client
 * owner, the operator, the admin. Rashed Karim exists in the data but is not offered.
 */
export const VIEW_AS_PERSONA_IDS = [PERSONA_FARZANA, PERSONA_TANVIR, PERSONA_NUSRAT];

/** The client every intake signs in as at the email step (see `/chat` in the screen map). */
export const DEMO_CLIENT_OWNER_ID = PERSONA_FARZANA;
