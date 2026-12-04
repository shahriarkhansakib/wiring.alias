import { z } from 'zod';

/**
 * An amount of Bangladeshi taka, stored as a whole number of poisha (1 BDT = 100 poisha).
 *
 * Money is never stored as a decimal: `125000` means ৳1,250.00. `z.int()` also rejects values
 * outside JavaScript's safe-integer range, so every accepted amount is exact.
 */
export const BdtAmountSchema = z
  .int()
  .nonnegative()
  .describe('Amount in poisha (1 BDT = 100 poisha); a whole, non-negative number');
export type BdtAmount = z.infer<typeof BdtAmountSchema>;

/**
 * Groups the digits of a whole taka amount the Bangladeshi way (lakh and crore): the last three
 * digits form one group, every group before it has two digits. `12345678` → `1,23,45,678`.
 */
function groupTaka(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const pairs = rest.replace(/\B(?=(\d{2})+$)/g, ',');
  return `${pairs},${lastThree}`;
}

/**
 * Formats an amount in poisha for display: `৳` + taka with lakh/crore grouping + two-digit poisha.
 * `125000` → `৳1,250.00`, `1234567890` → `৳1,23,45,678.90`.
 *
 * Works on the integer only (no floating-point maths), so the same input gives the same text in
 * every browser and in Node. Throws if the amount is not a valid `BdtAmount`, so a bug can never
 * print `৳NaN`.
 */
export function formatBdt(amount: BdtAmount): string {
  const poisha = BdtAmountSchema.parse(amount);
  const taka = Math.floor(poisha / 100);
  const remainder = poisha % 100;
  return `৳${groupTaka(String(taka))}.${String(remainder).padStart(2, '0')}`;
}
