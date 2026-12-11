'use client';

import { Building2, Megaphone, MessagesSquare } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { assignedStaffNames } from '@/app/(admin)/admin/_components/staff-names';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getOrganisationConversation } from '@/lib/data/conversations';
import { getMetaConnection } from '@/lib/data/meta';
import { listClientsFor, listStaff } from '@/lib/data/organisations';
import { getCurrentRun } from '@/lib/data/runs';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';
import { cn } from '@/lib/utils';

/** Each visible client with its current run, Meta connection, conversation and assigned staff. */
async function readClients() {
  const [clients, staff] = await Promise.all([listClientsFor(), listStaff()]);
  return Promise.all(
    clients.map(async (organisation) => {
      const [run, meta, conversation] = await Promise.all([
        getCurrentRun(organisation.id),
        getMetaConnection(organisation.id),
        getOrganisationConversation(organisation.id),
      ]);
      return {
        organisation,
        stage: run?.stage ?? null,
        metaStatus: meta.status,
        conversationId: conversation?.id ?? null,
        staffNames: assignedStaffNames(organisation.assignedStaffIds, staff),
      };
    }),
  );
}

/** The clients `Table` with direct workflow actions (Campaign, Chat, Profile). */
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
        {clients.data.map((client) => {
          const chatHref = client.conversationId
            ? `/admin/inbox?conversation=${client.conversationId}`
            : '/admin/inbox';
          return (
            <TableRow key={client.organisation.id}>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <Avatar size="sm" aria-hidden="true" className="shrink-0">
                    <AvatarFallback>{initialsOf(client.organisation.name)}</AvatarFallback>
                  </Avatar>
                  <Link
                    href={`/admin/clients/${client.organisation.id}`}
                    className="rounded-sm font-medium underline-offset-4 hover:underline"
                  >
                    {client.organisation.name}
                  </Link>
                </div>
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
                <div className="flex items-center justify-end gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        href={`/admin/campaign?client=${client.organisation.id}`}
                        aria-label={t('openCampaign', { name: client.organisation.name })}
                        className={cn(
                          buttonVariants({ variant: 'ghost', size: 'icon' }),
                          'size-8 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <Megaphone aria-hidden="true" className="size-4" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent>{t('campaign')}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        href={chatHref}
                        aria-label={t('openChat', { name: client.organisation.name })}
                        className={cn(
                          buttonVariants({ variant: 'ghost', size: 'icon' }),
                          'size-8 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <MessagesSquare aria-hidden="true" className="size-4" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent>{t('chat')}</TooltipContent>
                  </Tooltip>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
