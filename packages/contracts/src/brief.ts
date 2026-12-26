import { z } from 'zod';
import { NonBlankTextSchema } from './ids-and-times.js';

/** An age range in whole years, both ends included. Meta's ads accept 13 to 65. */
export const AgeRangeSchema = z
  .object({
    min: z.int().min(13).max(65),
    max: z.int().min(13).max(65),
  })
  .refine((range) => range.min <= range.max, {
    message: 'min must not be greater than max',
    path: ['max'],
  });
export type AgeRange = z.infer<typeof AgeRangeSchema>;

/** Who the ads are for. */
export const AudienceSchema = z.object({
  areas: z.array(NonBlankTextSchema).min(1).describe('Where the ads are shown (delivery areas)'),
  ageRange: AgeRangeSchema,
  interests: z.array(NonBlankTextSchema).describe('Interests to target; may be empty'),
});
export type Audience = z.infer<typeof AudienceSchema>;
