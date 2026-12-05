import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, NonBlankTextSchema } from './ids-and-times.js';

/** Whether the client has connected their Meta ad account. */
export const MetaConnectionStatusSchema = z.enum(['not_connected', 'connected']);
export type MetaConnectionStatus = z.infer<typeof MetaConnectionStatusSchema>;

const NotConnectedSchema = z.object({
  organisationId: EntityIdSchema,
  status: z.literal('not_connected'),
  adAccountName: z.null(),
  adAccountId: z.null(),
  pageName: z.null(),
  connectedAt: z.null(),
  connectedBy: z.null(),
});

const ConnectedSchema = z.object({
  organisationId: EntityIdSchema,
  status: z.literal('connected'),
  adAccountName: NonBlankTextSchema,
  adAccountId: NonBlankTextSchema.describe('A fake ad account id, for example act_1000000001'),
  pageName: NonBlankTextSchema.describe('The Facebook Page the ads run from'),
  connectedAt: IsoDateTimeSchema,
  connectedBy: EntityIdSchema.describe('The client persona who connected it'),
});

/**
 * An organisation's (simulated) Meta connection. Alias runs ads on the **client's own** ad
 * account. When `not_connected`, every other field is `null`; when `connected`, all are set.
 */
export const MetaConnectionSchema = z
  .discriminatedUnion('status', [NotConnectedSchema, ConnectedSchema])
  .describe('The client organisation’s Meta ad account connection');
export type MetaConnection = z.infer<typeof MetaConnectionSchema>;
