'use client';

import {
  CreatePlatformInviteResponseSchema,
  ListPlatformInvitesResponseSchema,
  type PlatformInviteItem,
  type PlatformInviteStatus,
  RevokePlatformInviteResponseSchema,
} from '@alias/contracts';
import { Copy, Link2, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const STATUS_BADGE_VARIANT: Record<
  PlatformInviteStatus,
  'info' | 'success' | 'destructive' | 'neutral'
> = {
  pending: 'info',
  used: 'success',
  revoked: 'destructive',
  expired: 'neutral',
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka',
  });
}

/**
 * Super-admin panel on `/admin/staff` to create, copy, list, and revoke single-use staff invite
 * links.
 */
export function StaffInvites() {
  const t = useTranslations('adminStaff.invites');
  const labels = useTranslations('adminLabels');

  const expirySelectId = useId();
  const latestLinkId = useId();

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [invites, setInvites] = useState<PlatformInviteItem[]>([]);
  const [expiryHours, setExpiryHours] = useState<'24' | '168' | '720'>('168');
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [latestLink, setLatestLink] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    setStatus('loading');
    try {
      const response = await fetch('/api/v1/platform/invites', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) {
        setStatus('error');
        return;
      }
      const payload: unknown = await response.json();
      const parsed = ListPlatformInvitesResponseSchema.parse(payload);
      setInvites(parsed.invites);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  async function handleCreate() {
    setCreating(true);
    try {
      const response = await fetch('/api/v1/platform/invites', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          roleKey: 'platform_admin',
          expiresInHours: Number(expiryHours),
        }),
      });
      if (!response.ok) {
        toast.error(t('createError'));
        return;
      }
      const payload: unknown = await response.json();
      const parsed = CreatePlatformInviteResponseSchema.parse(payload);
      const url = `${window.location.origin}/invite/${parsed.token}`;
      setLatestLink(url);
      setInvites((current) => [parsed.invite, ...current]);
      toast.success(t('createdToast'));
    } catch {
      toast.error(t('createError'));
    } finally {
      setCreating(false);
    }
  }

  async function handleCopyLatestLink() {
    if (!latestLink) return;
    try {
      await navigator.clipboard.writeText(latestLink);
      toast.success(t('copiedToast'));
    } catch {
      toast.error(t('copyError'));
    }
  }

  async function handleRevoke(id: string) {
    setRevokingId(id);
    try {
      const response = await fetch(`/api/v1/platform/invites/${id}/revoke`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        toast.error(t('revokeError'));
        return;
      }
      const payload: unknown = await response.json();
      const parsed = RevokePlatformInviteResponseSchema.parse(payload);
      setInvites((current) =>
        current.map((item) => (item.id === parsed.invite.id ? parsed.invite : item)),
      );
      toast.success(t('revokedToast'));
    } catch {
      toast.error(t('revokeError'));
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('title')}</h2>
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={expirySelectId}>{t('expiryLabel')}</Label>
            <Select
              value={expiryHours}
              onValueChange={(value) => setExpiryHours(value as '24' | '168' | '720')}
            >
              <SelectTrigger id={expirySelectId} className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="24">{t('expiry24h')}</SelectItem>
                <SelectItem value="168">{t('expiry7d')}</SelectItem>
                <SelectItem value="720">{t('expiry30d')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="button" variant="secondary" loading={creating} onClick={handleCreate}>
            <Plus aria-hidden="true" className="size-4" />
            {t('create')}
          </Button>
        </div>

        {latestLink ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted p-3">
            <Label htmlFor={latestLinkId}>{t('latestLinkLabel')}</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={latestLinkId}
                type="text"
                readOnly
                value={latestLink}
                className="min-w-0 flex-1 font-mono text-xs"
              />
              <Button type="button" variant="outline" size="sm" onClick={handleCopyLatestLink}>
                <Copy aria-hidden="true" className="size-3.5" />
                {t('copyLink')}
              </Button>
            </div>
          </div>
        ) : null}

        {status === 'loading' ? (
          <LoadingState />
        ) : status === 'error' ? (
          <ErrorState message={t('loadError')} onRetry={loadInvites} />
        ) : invites.length === 0 ? (
          <EmptyState icon={Link2} title={t('emptyTitle')} description={t('emptyDescription')} />
        ) : (
          <Table label={t('tableLabel')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('columns.role')}</TableHead>
                <TableHead>{t('columns.status')}</TableHead>
                <TableHead>{t('columns.expires')}</TableHead>
                <TableHead>{t('columns.usedBy')}</TableHead>
                <TableHead>{t('columns.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invites.map((invite) => (
                <TableRow key={invite.id}>
                  <TableCell>
                    {invite.roleKey === 'super_admin'
                      ? labels('role.admin')
                      : labels('role.operator')}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE_VARIANT[invite.status]}>
                      {t(`status.${invite.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDateTime(invite.expiresAt)}</TableCell>
                  <TableCell>
                    {invite.usedByUser
                      ? `${invite.usedByUser.name} (${invite.usedByUser.email})`
                      : t('notUsedYet')}
                  </TableCell>
                  <TableCell>
                    {invite.status === 'pending' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={revokingId === invite.id}
                        onClick={() => handleRevoke(invite.id)}
                      >
                        {revokingId === invite.id ? t('revoking') : t('revoke')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
