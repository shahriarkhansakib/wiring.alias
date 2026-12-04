import type { ApprovalStatus, BdtAmount } from '@alias/contracts';
import { getTranslations } from 'next-intl/server';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { Money } from '@/components/money';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DesignSection } from './design-section';

const ROWS: {
  key: 'padma' | 'jamuna' | 'karnaphuli';
  status: ApprovalStatus;
  budget: BdtAmount;
}[] = [
  { key: 'padma', status: 'approved', budget: 2_500_000 },
  { key: 'jamuna', status: 'client_review', budget: 12_000_000 },
  { key: 'karnaphuli', status: 'draft', budget: 750_000 },
];

const PEOPLE = [
  { key: 'nusrat', initials: 'NA', size: 'sm' },
  { key: 'afridi', initials: 'AH', size: 'md' },
  { key: 'tania', initials: 'TR', size: 'lg' },
] as const;

/** A Table with a number column, Avatars in three sizes, Skeleton shapes and Separators. */
export async function DataDisplaySection() {
  const t = await getTranslations('design.dataDisplay');

  return (
    <DesignSection id="data-display" title={t('title')} howToUse={t('howToUse')}>
      <Table label={t('tableCaption')}>
        <TableCaption>{t('tableCaption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('columns.client')}</TableHead>
            <TableHead>{t('columns.campaign')}</TableHead>
            <TableHead>{t('columns.status')}</TableHead>
            <TableHead className="text-right tabular-nums">{t('columns.budget')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map(({ key, status, budget }) => (
            <TableRow key={key}>
              <TableCell className="font-medium">{t(`rows.${key}.client`)}</TableCell>
              <TableCell>{t(`rows.${key}.campaign`)}</TableCell>
              <TableCell>
                <ApprovalStatusBadge status={status} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <Money amount={budget} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ul className="flex flex-wrap items-center gap-4">
        {PEOPLE.map(({ key, initials, size }) => (
          <li key={key} className="flex items-center gap-2 text-sm">
            <Avatar size={size} aria-hidden="true">
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            {t(`people.${key}`)}
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
      <div className="flex flex-col gap-3 text-sm">
        <p>{t('before')}</p>
        <Separator />
        <div className="flex h-5 items-center gap-3">
          <span>{t('after')}</span>
          <Separator orientation="vertical" />
          <span>{t('beside')}</span>
        </div>
      </div>
    </DesignSection>
  );
}
