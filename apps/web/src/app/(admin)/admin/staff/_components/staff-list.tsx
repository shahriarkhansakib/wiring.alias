'use client';

import { UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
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
import { listClientsFor, listStaff } from '@/lib/data/organisations';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';

/** Every staff member with the clients they see: all of them for an admin (D2). */
async function readStaff() {
  const staff = await listStaff();
  return Promise.all(
    staff.map(async (person) => ({
      person,
      clients: person.role === 'admin' ? null : await listClientsFor(person.id),
    })),
  );
}

/** The read-only staff `Table` (name, role, assigned clients) and **Open inbox** (D5). */
export function StaffList() {
  const t = useTranslations('adminStaff');
  const labels = useTranslations('adminLabels');
  const staff = useDemoQuery(readStaff, []);

  if (staff.status === 'loading') return <LoadingState />;
  if (staff.status === 'error')
    return <ErrorState message={t('loadError')} onRetry={staff.retry} />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/inbox" className={buttonVariants()}>
          {t('openInbox')}
        </Link>
      </div>
      {staff.data.length === 0 ? (
        <EmptyState icon={UsersRound} title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <Table label={t('tableLabel')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('columns.name')}</TableHead>
              <TableHead>{t('columns.role')}</TableHead>
              <TableHead>{t('columns.clients')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.data.map(({ person, clients }) => (
              <TableRow key={person.id}>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <Avatar size="sm" aria-hidden="true">
                      <AvatarFallback>{initialsOf(person.name)}</AvatarFallback>
                    </Avatar>
                    {person.name}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant={person.role === 'admin' ? 'info' : 'neutral'}>
                    {labels(`role.${person.role}`)}
                  </Badge>
                </TableCell>
                <TableCell>
                  {clients === null
                    ? labels('allClients')
                    : clients.length > 0
                      ? clients.map((client) => client.name).join(', ')
                      : t('noClients')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
