import { type BdtAmount, formatBdt } from '@alias/contracts';
import { cn } from '@/lib/utils';

/**
 * An amount of taka, from a whole number of poisha (`125000` → `৳1,250.00`), with `tabular-nums`
 * so digits line up in tables. It inherits its size from the surrounding text.
 *
 * It takes only the integer amount, never a formatted string. `formatBdt` throws on a fraction, a
 * negative number or `NaN`, and so does this component, on purpose: the prototype's data is
 * typed and validated, so a bad amount is a bug, and a loud error beats printing `৳NaN`.
 */
export function Money({ amount, className }: { amount: BdtAmount; className?: string }) {
  return <span className={cn('tabular-nums', className)}>{formatBdt(amount)}</span>;
}
