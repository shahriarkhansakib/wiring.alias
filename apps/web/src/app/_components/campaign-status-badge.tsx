import type { CampaignStatus } from '@alias/contracts';
import { CircleCheck, CirclePause, Radio } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

/** Each status has its own text and icon, so colour never carries the meaning alone. */
const STYLES = {
  live: { variant: 'success', Icon: Radio },
  paused: { variant: 'warning', Icon: CirclePause },
  ended: { variant: 'neutral', Icon: CircleCheck },
} as const;

/** A campaign's status, on the client's screens and the admin campaign and publishing screens. */
export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  const t = useTranslations('campaignStatus');
  const { variant, Icon } = STYLES[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {t(status)}
    </Badge>
  );
}
