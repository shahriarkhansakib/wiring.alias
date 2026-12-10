'use client';

import { ArrowRight, Building2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { assignedStaffNames } from '@/app/(admin)/admin/_components/staff-names';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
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
import { getMetaConnection } from '@/lib/data/meta';
import { listClientsFor, listStaff } from '@/lib/data/organisations';
import { getCurrentRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { cn } from '@/lib/utils';

/** Each visible client with its current run, Meta connection and assigned staff. */
async function readClients() {
  const [clients, staff] = await Promise.all([listClientsFor(), listStaff()]);
  return Promise.all(
    clients.map(async (organisation) => {
      const [run, meta] = await Promise.all([
        getCurrentRun(organisation.id),
        getMetaConnection(organisation.id),
      ]);
      return {
        organisation,
        stage: run?.stage ?? null,
        metaStatus: meta.status,
        staffNames: assignedStaffNames(organisation.assignedStaffIds, staff),
      };
    }),
  );
}

/** The clients `Table` (name, city, current run stage, Meta status, assigned staff). */
export function ClientList() {
  const t = useTranslations('adminClients');
  const labels = useTranslations('adminLabels');
  const clients = useDemoQuery(readClients, []);

  if (clients.status === 'loading') return <LoadingState />;
  if (clients.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={clients.retry} />;
  }
  if (clients.data.length === 0) {
    return (
      <EmptyState icon={Building2} title={t('emptyTitle')} description={t('emptyDescription')} />
    );
  }

  return (
    <Table label={t('tableLabel')}>
      <TableHeader>
        <TableRow>
          <TableHead>{t('columns.name')}</TableHead>
          <TableHead>{t('columns.city')}</TableHead>
          <TableHead>{t('columns.stage')}</TableHead>
          <TableHead>{t('columns.meta')}</TableHead>
          <TableHead>{t('columns.staff')}</TableHead>
          <TableHead className="text-right">{t('columns.actions')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {clients.data.map((client) => (
          <TableRow key={client.organisation.id}>
            <TableCell>
              <Link
                href={`/admin/clients/${client.organisation.id}`}
                className="rounded-sm font-medium underline-offset-4 hover:underline"
              >
                {client.organisation.name}
              </Link>
            </TableCell>
            <TableCell>{client.organisation.city}</TableCell>
            <TableCell>{labels(`runStage.${client.stage ?? 'none'}`)}</TableCell>
            <TableCell>
              <Badge variant={client.metaStatus === 'connected' ? 'success' : 'neutral'}>
                {labels(`metaStatus.${client.metaStatus}`)}
              </Badge>
            </TableCell>
            <TableCell>
              {client.staffNames.length > 0 ? client.staffNames.join(', ') : labels('unassigned')}
            </TableCell>
            <TableCell className="text-right">
              <Link
                href={`/admin/clients/${client.organisation.id}`}
                aria-label={t('inspectClient', { name: client.organisation.name })}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
              >
                <span>{t('inspect')}</span>
                <ArrowRight aria-hidden="true" />
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
