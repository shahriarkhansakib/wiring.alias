'use client';

import {
  AcceptPlatformInviteResponseSchema,
  type PreviewPlatformInviteResponse,
  PreviewPlatformInviteResponseSchema,
} from '@alias/contracts';
import { Link2Off, ShieldAlert, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { useSession } from '@/components/session-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { homeForPrincipal, SIGN_IN_PATH } from '@/lib/persona-home';
import { withNextParam } from '@/lib/safe-redirect';

type InvitePreviewState =
  | { status: 'loading' }
  | { status: 'valid'; preview: PreviewPlatformInviteResponse }
  | { status: 'invalid' };

function formatExpiry(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka',
  });
}

export function InviteAcceptCard({ token }: { token: string }) {
  const t = useTranslations('staffInvite');
  const labels = useTranslations('adminLabels');
  const router = useRouter();
  const session = useSession();

  const [previewState, setPreviewState] = useState<InvitePreviewState>({ status: 'loading' });
  const [submitting, setSubmitting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  useEffect(() => {
    if (session.status === 'unauthenticated') {
      router.replace(withNextParam(SIGN_IN_PATH, `/invite/${token}`));
    }
  }, [session.status, token, router]);

  useEffect(() => {
    if (session.status !== 'authenticated') return;
    if (session.access.principalType === 'admin') return;

    let active = true;
    setPreviewState({ status: 'loading' });

    fetch('/api/v1/platform/invites/preview', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) {
          setPreviewState({ status: 'invalid' });
          return;
        }
        const payload: unknown = await response.json();
        const parsed = PreviewPlatformInviteResponseSchema.parse(payload);
        setPreviewState({ status: 'valid', preview: parsed });
      })
      .catch(() => {
        if (!active) return;
        setPreviewState({ status: 'invalid' });
      });

    return () => {
      active = false;
    };
  }, [session.status, session.access, token]);

  if (session.status === 'loading') {
    return <LoadingState label={t('checking')} />;
  }

  if (session.status === 'unauthenticated') {
    return <LoadingState label={t('redirectingToSignIn')} />;
  }

  if (session.status === 'error' || !session.access) {
    return <ErrorState message={t('acceptError')} onRetry={session.retry} />;
  }

  const { access } = session;

  if (access.principalType === 'admin') {
    return (
      <EmptyState
        icon={ShieldAlert}
        title={t('alreadyAdminTitle')}
        description={t('alreadyAdminDescription')}
        action={
          <Link href="/admin" className={buttonVariants()}>
            {t('goToAdmin')}
          </Link>
        }
      />
    );
  }

  if (previewState.status === 'loading') {
    return <LoadingState label={t('checking')} />;
  }

  if (previewState.status === 'invalid') {
    return (
      <EmptyState
        icon={Link2Off}
        title={t('invalidTitle')}
        description={t('invalidDescription')}
        action={
          <Link
            href={homeForPrincipal(access.principalType)}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('goHome')}
          </Link>
        }
      />
    );
  }

  async function handleAccept() {
    setAcceptError(null);
    setSubmitting(true);
    try {
      const response = await fetch('/api/v1/platform/invites/accept', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        const code = body?.error?.code;
        if (code === 'VALIDATION_ERROR') {
          setPreviewState({ status: 'invalid' });
          return;
        }
        if (code === 'USER_NOT_VERIFIED') {
          setAcceptError(t('verifyEmailDescription'));
          return;
        }
        if (code === 'USER_ALREADY_ADMIN') {
          await session.refresh();
          return;
        }
        setAcceptError(t('acceptError'));
        return;
      }

      const payload: unknown = await response.json();
      AcceptPlatformInviteResponseSchema.parse(payload);
      await session.refresh();
      toast.success(t('acceptedToast'));
      router.push('/admin');
    } catch {
      setAcceptError(t('acceptError'));
    } finally {
      setSubmitting(false);
    }
  }

  const roleLabel =
    previewState.preview.roleKey === 'super_admin' ? labels('role.admin') : labels('role.operator');

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-foreground">
          <UserPlus aria-hidden="true" className="size-5 shrink-0" />
          <CardTitle>{t('title')}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">{t('invitedRoleLabel')}</dt>
            <dd>
              <Badge variant="info">{roleLabel}</Badge>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">{t('expiresLabel')}</dt>
            <dd className="font-medium text-foreground">
              {formatExpiry(previewState.preview.expiresAt)}
            </dd>
          </div>
        </dl>

        {acceptError ? (
          <p role="alert" className="text-sm text-destructive">
            {acceptError}
          </p>
        ) : null}
      </CardContent>
      <CardFooter>
        <Button type="button" loading={submitting} onClick={handleAccept} className="w-full">
          {t('accept')}
        </Button>
      </CardFooter>
    </Card>
  );
}
