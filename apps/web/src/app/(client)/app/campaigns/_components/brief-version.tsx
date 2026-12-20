import type { Brief, BriefDto } from '@alias/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { DetailField } from '@/app/_components/detail-field';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { Money } from '@/components/money';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type BriefFieldValues = Pick<
  BriefDto,
  'offer' | 'goal' | 'audience' | 'budget' | 'durationDays' | 'tone' | 'keyMessage'
>;

/** The brief's fields, as the client reads them. */
export function BriefFields({ brief }: { brief: BriefFieldValues }) {
  const t = useTranslations('clientBrief.fields');
  const format = useFormatter();
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <DetailField label={t('offer')}>{brief.offer}</DetailField>
      <DetailField label={t('goal')}>{brief.goal}</DetailField>
      <DetailField label={t('areas')}>{format.list(brief.audience.areas)}</DetailField>
      <DetailField label={t('ageRange')}>{t('ageValue', brief.audience.ageRange)}</DetailField>
      <DetailField label={t('interests')}>
        {brief.audience.interests.length > 0
          ? format.list(brief.audience.interests)
          : t('noInterests')}
      </DetailField>
      <DetailField label={t('budget')}>
        <Money amount={brief.budget} />
      </DetailField>
      <DetailField label={t('duration')}>
        {t('durationValue', { days: brief.durationDays })}
      </DetailField>
      <DetailField label={t('tone')}>{brief.tone}</DetailField>
      <DetailField label={t('keyMessage')} className="sm:col-span-2">
        {brief.keyMessage}
      </DetailField>
    </dl>
  );
}

/**
 * An earlier version, read-only: its status, the comment the client sent when they asked for
 * changes on it (D6), and its fields.
 */
export function EarlierBriefVersion({ brief }: { brief: Brief | BriefDto }) {
  const t = useTranslations('clientBrief');
  const changeRequestComment =
    'clientComment' in brief
      ? brief.clientComment
      : (brief.approvals.findLast((record) => record.decision === 'changes_requested')?.comment ??
        null);
  const headingId = `brief-version-${brief.version}`;

  return (
    <Card aria-labelledby={headingId} role="region">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>
            <h3 id={headingId}>{t('versionTitle', { version: brief.version })}</h3>
          </CardTitle>
          <ApprovalStatusBadge status={brief.status} />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {changeRequestComment ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">{t('yourComment')}</p>
            <blockquote className="border-l-2 pl-3 whitespace-pre-wrap">
              {changeRequestComment}
            </blockquote>
          </div>
        ) : null}
        <BriefFields brief={brief} />
      </CardContent>
    </Card>
  );
}
