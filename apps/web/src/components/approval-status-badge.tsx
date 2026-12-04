import type { ApprovalStatus } from '@alias/contracts';
import {
  CircleCheck,
  type LucideIcon,
  MessageSquareWarning,
  PencilLine,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

type BadgeVariant = 'neutral' | 'info' | 'warning' | 'success';

/**
 * The look of each status. Every status has its own text and icon, so colour never carries the
 * meaning alone. Never `primary`: amber is the action colour, not a status.
 */
const STATUS_STYLES: Record<ApprovalStatus, { variant: BadgeVariant; Icon: LucideIcon }> = {
  draft: { variant: 'neutral', Icon: PencilLine },
  staff_review: { variant: 'info', Icon: ShieldCheck },
  client_review: { variant: 'info', Icon: UserCheck },
  changes_requested: { variant: 'warning', Icon: MessageSquareWarning },
  approved: { variant: 'success', Icon: CircleCheck },
};

/**
 * Where a brief, budget plan or set of creatives is in its approval (staff first, then the
 * client). The label comes from `approvalStatus.<status>` in messages/en.json.
 */
export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  const t = useTranslations('approvalStatus');
  const { variant, Icon } = STATUS_STYLES[status];

  return (
    <Badge variant={variant} data-status={status}>
      <Icon aria-hidden="true" />
      {t(status)}
    </Badge>
  );
}
