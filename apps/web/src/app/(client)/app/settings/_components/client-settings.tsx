'use client';

import {
  type ApiMetaConnectionResponse,
  ORGANISATION_NAME_MAX_LENGTH,
  type Organisation,
} from '@alias/contracts';
import {
  Building2,
  Check,
  CircleCheck,
  Monitor,
  Moon,
  Palette,
  PlugZap,
  Sun,
  Unplug,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from 'react';
import { toast } from 'sonner';
import { DetailField } from '@/app/_components/detail-field';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { useSession } from '@/components/session-provider';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspaces } from '@/components/workspace-provider';
import { authClient } from '@/lib/auth-client';
import { initialsOf } from '@/lib/initials';
import { OrganisationsApiError } from '@/lib/organisations-api';
import { disconnectMetaApi, getMetaConnectionApi, PublishingApiError } from '@/lib/publishing-api';
import { cn } from '@/lib/utils';
import { ConnectMetaDialog } from './connect-meta-dialog';

type SettingsSection = 'meta' | 'business' | 'appearance' | 'profile';

const SETTINGS_SECTIONS = [
  { id: 'meta', icon: PlugZap },
  { id: 'business', icon: Building2 },
  { id: 'appearance', icon: Palette },
  { id: 'profile', icon: User },
] as const satisfies readonly { id: SettingsSection; icon: typeof PlugZap }[];

type MetaLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; connection: ApiMetaConnectionResponse };

/** `false` while rendering on the server and during hydration, `true` once mounted in the browser. */
function useIsMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/**
 * Settings (`/app/settings`): backed by real REST APIs and Better Auth:
 * - Meta ad account: `getMetaConnectionApi`, `connectMetaApi`, `disconnectMetaApi`
 * - Business: rename via `PATCH /api/v1/organisations/{id}`
 * - Appearance: light/dark/system theme selector
 * - Profile: real Better Auth user name & email (`authClient.updateUser`)
 */
export function ClientSettings({ title }: { title: string }) {
  const t = useTranslations('clientSettings');
  const format = useFormatter();
  const session = useSession();
  const {
    status: workspacesStatus,
    organisations,
    selectedOrganisation,
    renameWorkspace,
    retry: retryWorkspaces,
  } = useWorkspaces();

  const [section, setSection] = useState<SettingsSection>('meta');
  const [metaState, setMetaState] = useState<MetaLoadState>({ status: 'loading' });
  const [metaAttempt, setMetaAttempt] = useState(0);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  const selectedOrgId = selectedOrganisation?.id ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `metaAttempt` triggers manual retry.
  useEffect(() => {
    if (!selectedOrgId) {
      setMetaState({ status: 'loading' });
      return;
    }

    let cancelled = false;
    setMetaState({ status: 'loading' });
    setDisconnectOpen(false);
    setDisconnectError(null);

    getMetaConnectionApi(selectedOrgId)
      .then((connection) => {
        if (cancelled) return;
        setMetaState({ status: 'ready', connection });
      })
      .catch(() => {
        if (cancelled) return;
        setMetaState({ status: 'error' });
      });

    return () => {
      cancelled = true;
    };
  }, [selectedOrgId, metaAttempt]);

  const retryMeta = useCallback(() => {
    setMetaAttempt((count) => count + 1);
  }, []);

  if (session.status === 'error' || workspacesStatus === 'error') {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <ErrorState
          message={t('loadError')}
          onRetry={session.status === 'error' ? session.retry : retryWorkspaces}
        />
      </div>
    );
  }

  if (session.status !== 'authenticated' || workspacesStatus === 'loading') {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <LoadingState />
      </div>
    );
  }

  const user = session.access.user;
  const meta = metaState.status === 'ready' ? metaState.connection : null;
  const canManageWorkspace =
    meta?.canManage ??
    (selectedOrganisation ? selectedOrganisation.createdByUserId === user.userId : false);

  async function handleDisconnect() {
    if (!selectedOrganisation || disconnecting) return;
    setDisconnecting(true);
    setDisconnectError(null);
    try {
      const updated = await disconnectMetaApi(selectedOrganisation.id);
      setMetaState({ status: 'ready', connection: updated });
      setDisconnectOpen(false);
      toast.success(t('disconnected'));
    } catch (error) {
      if (error instanceof PublishingApiError && error.status === 403) {
        setDisconnectError(t('memberOnlyReason'));
      } else {
        setDisconnectError(t('disconnectError'));
      }
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 md:flex-row md:gap-8">
      <nav
        aria-label={t('navLabel')}
        className="border-b border-border md:sticky md:top-8 md:w-52 md:shrink-0 md:self-start md:border-b-0"
      >
        <p
          aria-hidden="true"
          className="hidden px-3 pb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase md:block"
        >
          {t('navHeading')}
        </p>
        <ul className="flex overflow-x-auto md:flex-col md:gap-0.5 md:overflow-visible">
          {SETTINGS_SECTIONS.map(({ id, icon: Icon }) => {
            const active = section === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setSection(id)}
                  className={cn(
                    'flex w-full items-center gap-2 border-b-2 border-transparent px-3 py-2 text-left text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground md:rounded-r-md md:border-b-0 md:border-l-2 md:hover:bg-accent',
                    active && 'border-primary font-medium text-foreground md:bg-accent',
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="flex-1">{t(`nav.${id}`)}</span>
                  {id === 'meta' && meta && meta.status !== 'connected' ? (
                    <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="min-w-0 flex-1">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{t(`nav.${section}`)}</h1>
              {section === 'meta' && meta ? (
                meta.status === 'connected' ? (
                  <Badge variant="success">
                    <CircleCheck aria-hidden="true" />
                    {t('connected')}
                  </Badge>
                ) : (
                  <Badge variant="neutral">
                    <Unplug aria-hidden="true" />
                    {t('notConnected')}
                  </Badge>
                )
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground break-words">
              {section === 'meta'
                ? !selectedOrganisation
                  ? t('noWorkspaceDescription')
                  : meta?.status === 'connected'
                    ? t('connectedDescription')
                    : t('notConnectedDescription', { organisation: selectedOrganisation.name })
                : section === 'business'
                  ? t('businessDescription')
                  : section === 'appearance'
                    ? t('appearanceDescription')
                    : t('profileDescription')}
            </p>
          </div>

          {section === 'meta' ? (
            !selectedOrganisation ? (
              <EmptyState
                icon={Building2}
                title={t('noWorkspaceTitle')}
                description={t('noWorkspaceDescription')}
                action={
                  <Link href="/app" className={buttonVariants({ size: 'sm' })}>
                    {t('createWorkspaceAction')}
                  </Link>
                }
              />
            ) : metaState.status === 'loading' ? (
              <Card role="region" aria-label={t('metaTitle')}>
                <CardContent className="flex flex-col gap-3">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-9 w-36" />
                </CardContent>
              </Card>
            ) : metaState.status === 'error' ? (
              <ErrorState message={t('metaLoadError')} onRetry={retryMeta} />
            ) : (
              <Card role="region" aria-label={t('metaTitle')}>
                <CardContent className="flex flex-col gap-4">
                  {metaState.connection.status === 'connected' ? (
                    <>
                      <dl className="grid gap-4 sm:grid-cols-2">
                        <DetailField label={t('adAccount')}>
                          {metaState.connection.adAccountName}
                        </DetailField>
                        <DetailField label={t('adAccountId')}>
                          {metaState.connection.adAccountId}
                        </DetailField>
                        <DetailField label={t('page')}>{metaState.connection.pageName}</DetailField>
                        {metaState.connection.connectedAt ? (
                          <DetailField label={t('connectedAt')}>
                            {format.dateTime(new Date(metaState.connection.connectedAt), {
                              dateStyle: 'medium',
                            })}
                          </DetailField>
                        ) : null}
                      </dl>
                      <div className="flex flex-col gap-2">
                        <div>
                          <Dialog
                            open={disconnectOpen}
                            onOpenChange={(next) => {
                              setDisconnectOpen(next);
                              if (!next) setDisconnectError(null);
                            }}
                          >
                            <DialogTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!canManageWorkspace}
                              >
                                {t('disconnect')}
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>{t('disconnectTitle')}</DialogTitle>
                                <DialogDescription>{t('disconnectDescription')}</DialogDescription>
                              </DialogHeader>
                              {disconnectError ? (
                                <div
                                  role="alert"
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                                >
                                  <span>{disconnectError}</span>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={disconnecting}
                                    onClick={() => void handleDisconnect()}
                                  >
                                    {t('retry')}
                                  </Button>
                                </div>
                              ) : null}
                              <DialogFooter>
                                <DialogClose asChild>
                                  <Button type="button" variant="outline" disabled={disconnecting}>
                                    {t('cancel')}
                                  </Button>
                                </DialogClose>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  loading={disconnecting}
                                  onClick={() => void handleDisconnect()}
                                >
                                  {t('disconnectConfirm')}
                                </Button>
                              </DialogFooter>
                            </DialogContent>
                          </Dialog>
                        </div>
                        {!canManageWorkspace ? (
                          <p className="text-xs text-muted-foreground">{t('memberOnlyReason')}</p>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-start gap-2">
                      <ConnectMetaDialog
                        key={selectedOrganisation.id}
                        organisationId={selectedOrganisation.id}
                        disabled={!canManageWorkspace}
                        onConnected={(connection) => setMetaState({ status: 'ready', connection })}
                      />
                      {!canManageWorkspace ? (
                        <p className="text-xs text-muted-foreground">{t('memberOnlyReason')}</p>
                      ) : null}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          ) : null}

          {section === 'business' ? (
            !selectedOrganisation ? (
              <EmptyState
                icon={Building2}
                title={t('noWorkspaceTitle')}
                description={t('noWorkspaceDescription')}
                action={
                  <Link href="/app" className={buttonVariants({ size: 'sm' })}>
                    {t('createWorkspaceAction')}
                  </Link>
                }
              />
            ) : (
              <BusinessDetailsCard
                key={selectedOrganisation.id}
                organisation={selectedOrganisation}
                canManage={canManageWorkspace}
                onRename={renameWorkspace}
              />
            )
          ) : null}

          {section === 'appearance' ? <AppearanceSection /> : null}

          {section === 'profile' ? (
            <ProfileSection
              key={`${user.userId}-${user.name}`}
              name={user.name}
              email={user.email}
              workspaceCount={organisations.length}
              onRefreshSession={session.refresh}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function BusinessDetailsCard({
  organisation,
  canManage,
  onRename,
}: {
  organisation: Organisation;
  canManage: boolean;
  onRename: (organisationId: string, name: string) => Promise<Organisation>;
}) {
  const t = useTranslations('clientSettings');
  const inputId = useId();
  const [name, setName] = useState(organisation.name);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setName(organisation.name);
  }, [organisation.name]);

  const trimmed = name.trim();
  const dirty = trimmed !== organisation.name;
  const valid = trimmed.length > 0 && trimmed.length <= ORGANISATION_NAME_MAX_LENGTH;

  async function submitRename() {
    if (!canManage || !dirty || !valid || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await onRename(organisation.id, trimmed);
      setName(updated.name);
      toast.success(t('businessSaved'));
    } catch (error) {
      if (error instanceof OrganisationsApiError && error.status === 403) {
        setSaveError(t('businessMemberOnlyReason'));
      } else {
        setSaveError(t('businessSaveError'));
      }
    } finally {
      setSaving(false);
    }
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitRename();
  }

  return (
    <Card role="region" aria-label={t('businessTitle')}>
      <CardContent>
        <form onSubmit={handleSave} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={inputId}>{t('businessName')}</Label>
            <Input
              id={inputId}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (saveError) setSaveError(null);
              }}
              maxLength={ORGANISATION_NAME_MAX_LENGTH}
              disabled={!canManage || saving}
            />
          </div>

          {!canManage ? (
            <p className="text-xs text-muted-foreground">{t('businessMemberOnlyReason')}</p>
          ) : null}

          {saveError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span>{saveError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => void submitRename()}
              >
                {t('retry')}
              </Button>
            </div>
          ) : null}

          <div>
            <Button type="submit" loading={saving} disabled={!canManage || !dirty || !valid}>
              {t('saveBusiness')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** Mini UI skeleton rendered using Alias's own `.light` or `.dark` design tokens. */
function ThemeSkeletonMockup({ mode }: { mode: 'light' | 'dark' }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        mode,
        'flex h-28 flex-col overflow-hidden rounded-lg border border-border bg-background p-2.5 text-foreground',
      )}
    >
      <div className="flex items-center justify-between border-b border-border pb-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-8 rounded-full bg-foreground/80" />
          <span className="h-2 w-10 rounded-full bg-muted-foreground/30" />
        </div>
        <span className="size-3.5 rounded-full bg-muted" />
      </div>
      <div className="mt-2 flex flex-1 gap-2">
        <div className="flex w-10 flex-col gap-1.5">
          <span className="h-2 w-full rounded-sm bg-primary/80" />
          <span className="h-2 w-4/5 rounded-sm bg-muted-foreground/25" />
          <span className="h-2 w-3/4 rounded-sm bg-muted-foreground/25" />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex flex-1 flex-col justify-between rounded-md border border-border bg-card p-1.5">
            <span className="h-2 w-1/2 rounded-full bg-foreground/70" />
            <div className="flex items-center justify-between gap-1">
              <span className="h-1.5 w-2/3 rounded-full bg-muted-foreground/30" />
              <span className="h-2.5 w-6 rounded-sm bg-primary" />
            </div>
          </div>
          <div className="h-4 rounded-md border border-border bg-card" />
        </div>
      </div>
    </div>
  );
}

const APPEARANCE_OPTIONS = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
] as const;

function AppearanceSection() {
  const t = useTranslations('clientSettings');
  const { theme, setTheme } = useTheme();
  const mounted = useIsMounted();
  const groupName = useId();
  const active = mounted ? (theme ?? 'system') : undefined;

  return (
    <Card role="region" aria-label={t('appearanceTitle')}>
      <CardContent>
        <fieldset className="border-0 p-0">
          <legend className="sr-only">{t('appearanceTitle')}</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            {APPEARANCE_OPTIONS.map(({ value, icon: Icon }) => {
              const selected = active === value;
              return (
                <label
                  key={value}
                  className={cn(
                    'group relative flex cursor-pointer flex-col gap-3 rounded-xl border border-border bg-card p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring hover:border-foreground/30',
                    selected && 'border-primary ring-2 ring-primary/20',
                  )}
                >
                  <input
                    type="radio"
                    name={groupName}
                    value={value}
                    checked={selected}
                    onChange={() => setTheme(value)}
                    className="sr-only"
                  />
                  {value === 'system' ? (
                    <div
                      aria-hidden="true"
                      className="grid h-28 grid-cols-2 overflow-hidden rounded-lg border border-border"
                    >
                      <div className="overflow-hidden border-r border-border">
                        <ThemeSkeletonMockup mode="light" />
                      </div>
                      <div className="overflow-hidden">
                        <ThemeSkeletonMockup mode="dark" />
                      </div>
                    </div>
                  ) : (
                    <ThemeSkeletonMockup mode={value} />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-card-foreground">
                        <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
                        {t(`appearance.${value}.label`)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(`appearance.${value}.description`)}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                        selected
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-input bg-background',
                      )}
                    >
                      {selected ? <Check className="size-3" strokeWidth={3} /> : null}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>
      </CardContent>
    </Card>
  );
}

function ProfileSection({
  name: initialName,
  email,
  workspaceCount,
  onRefreshSession,
}: {
  name: string;
  email: string;
  workspaceCount: number;
  onRefreshSession: () => Promise<unknown>;
}) {
  const t = useTranslations('clientSettings');
  const nameId = useId();
  const emailId = useId();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const trimmed = name.trim();
  const dirty = trimmed !== initialName;
  const valid = trimmed.length > 0;

  async function submitProfile() {
    if (!dirty || !valid || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { error } = await authClient.updateUser({ name: trimmed });
      if (error) {
        setSaveError(t('profile.saveError'));
        return;
      }
      await onRefreshSession();
      toast.success(t('profile.saved'));
    } catch {
      setSaveError(t('profile.saveError'));
    } finally {
      setSaving(false);
    }
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitProfile();
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-6" noValidate>
      <Card role="region" aria-label={t('profileTitle')}>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar size="lg" aria-hidden="true">
              <AvatarFallback>{initialsOf(trimmed || initialName)}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-card-foreground break-words">
                  {trimmed || initialName}
                </p>
                <Badge variant="neutral">{t('profile.roleBadge')}</Badge>
              </div>
              <p className="text-sm text-muted-foreground break-all">{email}</p>
              <p className="text-xs text-muted-foreground">
                {t('profile.workspacesCount', { count: workspaceCount })}
              </p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={nameId}>{t('name')}</Label>
              <Input
                id={nameId}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (saveError) setSaveError(null);
                }}
                disabled={saving}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={emailId}>{t('email')}</Label>
              <Input id={emailId} type="email" value={email} disabled />
            </div>
          </div>

          {saveError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span>{saveError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => void submitProfile()}
              >
                {t('retry')}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={saving} disabled={!dirty || !valid}>
          {t('profile.save')}
        </Button>
        {dirty ? (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              setName(initialName);
              setSaveError(null);
            }}
          >
            {t('profile.reset')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
