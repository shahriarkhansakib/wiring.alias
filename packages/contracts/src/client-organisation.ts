import { z } from 'zod';
import { EntityIdSchema, NonBlankTextSchema } from './ids-and-times.js';

/**
 * A client of Alias: one business (a brand). Staff are assigned to clients; an operator sees
 * only the clients they are assigned to, an admin sees all (D2 in docs/screen-map.md).
 */
export const ClientOrganisationSchema = z.object({
  id: EntityIdSchema,
  name: NonBlankTextSchema.describe('Business name, as the client writes it'),
  city: NonBlankTextSchema.describe('Where the business is, for example "Dhanmondi, Dhaka"'),
  industry: NonBlankTextSchema.describe('What the business does, in a few words'),
  assignedStaffIds: z
    .array(EntityIdSchema)
    .describe('Operators assigned to this client. Empty: only admins see it'),
});
export type ClientOrganisation = z.infer<typeof ClientOrganisationSchema>;
