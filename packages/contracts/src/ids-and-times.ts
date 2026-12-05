import { z } from 'zod';

/**
 * The id of any record: a non-empty string. Ids are opaque: never parse meaning out of one.
 * Fixtures use readable fixed ids (`org-kanchan-bake-house`); records created by the data layer
 * get `<prefix>-<n>` (`brief-3`).
 */
export const EntityIdSchema = z.string().min(1).describe('Id of a record: a non-empty string');
export type EntityId = z.infer<typeof EntityIdSchema>;

/**
 * A moment in time as an ISO 8601 string **with an offset** (`2026-11-01T10:00:00+06:00` or
 * `2026-11-01T04:00:00Z`). A time without an offset would be read as each runtime's local time,
 * so the server and the browser could disagree; it is rejected.
 */
export const IsoDateTimeSchema = z.iso
  .datetime({ offset: true })
  .describe('ISO 8601 date and time with an offset (Z or ±hh:mm)');
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

/** A short piece of text a person reads: not empty and not only spaces. */
export const NonBlankTextSchema = z
  .string()
  .refine((text) => text.trim().length > 0, { message: 'Must not be blank' })
  .describe('Text that is not empty and not only white space');
