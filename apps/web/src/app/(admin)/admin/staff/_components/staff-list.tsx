'use client';

import type { PlatformAdminItem } from '@alias/contracts';
import { UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { initialsOf } from '@/lib/initials';
import { fetchPlatformAdmins } from '@/lib/platform-admins-api';

type StaffLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; admins: PlatformAdminItem[] };

/**
 * Staff roster (`/admin/staff`): reads real platform administrators from
 * `GET /api/v1/platform/admins`. The invites panel lives alongside this component on the page.
 */
export function StaffList() {
  const t = useTranslations('adminStaff');
  const [state, setState] = useState<StaffLoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` triggers manual retry.
  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    fetchPlatformAdmins()
      .then((admins) => {
        if (!cancelled) setState({ status: 'ready', admins });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={retry} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/inbox" className={buttonVariants()}>
          {t('openInbox')}
        </Link>
      </div>
      {state.admins.length === 0 ? (
        <EmptyState icon={UsersRound} title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <Table label={t('tableLabel')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('columns.name')}</TableHead>
              <TableHead>{t('columns.email')}</TableHead>
              <TableHead>{t('columns.role')}</TableHead>
              <TableHead>{t('columns.status')}</TableHead>
              <TableHead>{t('columns.mfa')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.admins.map((admin) => (
              <TableRow key={admin.assignmentId}>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <Avatar size="sm" aria-hidden="true">
                      <AvatarFallback>{initialsOf(admin.name)}</AvatarFallback>
                    </Avatar>
                    <span className="font-medium">{admin.name}</span>
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{admin.email}</TableCell>
                <TableCell>
                  <Badge variant={admin.roleKey === 'super_admin' ? 'info' : 'neutral'}>
                    {t(`roles.${admin.roleKey}`)}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={admin.status === 'active' ? 'success' : 'neutral'}>
                    {t(`statuses.${admin.status}`)}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {admin.mfaEnabled ? t('mfaEnabled') : t('mfaNotSet')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
