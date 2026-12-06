import { z } from 'zod';
import { EntityIdSchema, NonBlankTextSchema } from './ids-and-times.js';

/**
 * What a person may do: `client` (a member of one or more client organisations), `operator`
 * (Alias staff, sees the clients assigned to them) or `admin` (Alias staff, sees every client).
 */
export const PersonaRoleSchema = z
  .enum(['client', 'operator', 'admin'])
  .describe('client: a client member; operator and admin: Alias staff');
export type PersonaRole = z.infer<typeof PersonaRoleSchema>;

/**
 * A user of the prototype. All personas are invented (D1). Staff have no `organisationIds`; a
 * client belongs to at least one organisation (one person can belong to several).
 */
export const PersonaSchema = z
  .object({
    id: EntityIdSchema,
    name: NonBlankTextSchema,
    email: z.email().describe('Sign-in email; fixtures use the reserved .example domain'),
    role: PersonaRoleSchema,
    organisationIds: z
      .array(EntityIdSchema)
      .describe('Client organisations this person belongs to. Empty for staff'),
  })
  .refine((persona) => persona.role !== 'client' || persona.organisationIds.length > 0, {
    message: 'A client belongs to at least one organisation',
    path: ['organisationIds'],
  })
  .refine((persona) => persona.role === 'client' || persona.organisationIds.length === 0, {
    message: 'Staff do not belong to client organisations; assign them on the organisation',
    path: ['organisationIds'],
  });
export type Persona = z.infer<typeof PersonaSchema>;
