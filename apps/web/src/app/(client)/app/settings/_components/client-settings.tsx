'use client';

import type { Persona } from '@alias/contracts';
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
import { useFormatter, useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { type FormEvent, useId, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { DetailField } from '@/app/_components/detail-field';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { disconnectMeta, getMetaConnection, listMetaAdAccounts } from '@/lib/data/meta';
import { getOrganisation, updateOrganisation } from '@/lib/data/organisations';
import { getSession, updateProfile } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';
import { cn } from '@/lib/utils';
import { ConnectMetaDialog } from './connect-meta-dialog';

type SettingsSection = 'meta' | 'business' | 'appearance' | 'profile';

const SETTINGS_SECTIONS = [
  { id: 'meta', icon: PlugZap },
  { id: 'business', icon: Building2 },
  { id: 'appearance', icon: Palette },
  { id: 'profile', icon: User },
] as const satisfies readonly { id: SettingsSection; icon: typeof PlugZap }[];

/** `false` while rendering on the server and during hydration, `true` once mounted in the browser. */
function useIsMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/** The signed-in client, the selected workspace, its Meta connection and the accounts to pick. */
async function readSettings() {
  const { persona, selectedOrganisationId } = await getSession();
  if (!persona || !selectedOrganisationId) return null;
  const [organisation, meta, accounts] = await Promise.all([
    getOrganisation(selectedOrganisationId),
    getMetaConnection(selectedOrganisationId),
    listMetaAdAccounts(selectedOrganisationId),
  ]);
  if (!organisation) return null;
  return { persona, organisation, meta, accounts };
}

/**
 * Settings (`/app/settings`): a section sidebar (sticky left column on `md+`, horizontal strip
 * below `md`) switching between Meta ad account, Business details, Appearance (visual skeleton
 * previews), and an editable Your profile view.
 */
export function ClientSettings({ title }: { title: string }) {
  const t = useTranslations('clientSettings');
  const format = useFormatter();
  const screen = useDemoQuery(readSettings, []);
  const [section, setSection] = useState<SettingsSection>('meta');
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  if (screen.status === 'error') {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <ErrorState message={t('loadError')} onRetry={screen.retry} />
      </div>
    );
  }
  if (screen.status === 'loading' || screen.data === null) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <LoadingState />
      </div>
    );
  }

  const { persona, organisation, meta, accounts } = screen.data;

  async function handleDisconnect() {
    if (disconnecting) return;
    setDisconnecting(true);
    try {
      await disconnectMeta({ organisationId: organisation.id });
      setDisconnectOpen(false);
      toast.success(t('disconnected'));
    } catch {
      toast.error(t('disconnectError'));
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 md:flex-row md:gap-8">
      <nav
        aria-label={t('navLabel')}
        className="border-b border-border md:sticky md:top-28 md:w-52 md:shrink-0 md:self-start md:border-b-0"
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
                  {id === 'meta' && meta.status !== 'connected' ? (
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
              {section === 'meta' ? (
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
            <p className="text-sm text-muted-foreground">
              {section === 'meta'
                ? meta.status === 'connected'
                  ? t('connectedDescription')
                  : t('notConnectedDescription', { organisation: organisation.name })
                : section === 'business'
                  ? t('businessDescription')
                  : section === 'appearance'
                    ? t('appearanceDescription')
                    : t('profileDescription')}
            </p>
          </div>

          {section === 'meta' ? (
            <Card role="region" aria-label={t('metaTitle')}>
              <CardContent className="flex flex-col gap-4">
                {meta.status === 'connected' ? (
                  <>
                    <dl className="grid gap-4 sm:grid-cols-2">
                      <DetailField label={t('adAccount')}>{meta.adAccountName}</DetailField>
                      <DetailField label={t('adAccountId')}>{meta.adAccountId}</DetailField>
                      <DetailField label={t('page')}>{meta.pageName}</DetailField>
                      <DetailField label={t('connectedAt')}>
                        {format.dateTime(new Date(meta.connectedAt), { dateStyle: 'medium' })}
                      </DetailField>
                    </dl>
                    <div>
                      <Dialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
                        <DialogTrigger asChild>
                          <Button type="button" variant="outline" size="sm">
                            {t('disconnect')}
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>{t('disconnectTitle')}</DialogTitle>
                            <DialogDescription>{t('disconnectDescription')}</DialogDescription>
                          </DialogHeader>
                          <DialogFooter>
                            <DialogClose asChild>
                              <Button type="button" variant="outline">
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
                  </>
                ) : (
                  <ConnectMetaDialog
                    key={organisation.id}
                    organisationId={organisation.id}
                    accounts={accounts}
                  />
                )}
              </CardContent>
            </Card>
          ) : null}

          {section === 'business' ? (
            <BusinessDetailsCard key={organisation.id} organisation={organisation} />
          ) : null}

          {section === 'appearance' ? <AppearanceSection /> : null}

          {section === 'profile' ? (
            <ProfileSection
              key={`${persona.id}-${persona.name}-${persona.email}`}
              persona={persona}
              organisationName={organisation.name}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function BusinessDetailsCard({
  organisation,
}: {
  organisation: { id: string; name: string; city: string; industry: string };
}) {
  const t = useTranslations('clientSettings');
  const [name, setName] = useState(organisation.name);
  const [city, setCity] = useState(organisation.city);
  const [industry, setIndustry] = useState(organisation.industry);
  const [saving, setSaving] = useState(false);

  const dirty =
    name.trim() !== organisation.name ||
    city.trim() !== organisation.city ||
    industry.trim() !== organisation.industry;
  const valid = name.trim() !== '' && city.trim() !== '' && industry.trim() !== '';

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || !valid || saving) return;
    setSaving(true);
    try {
      await updateOrganisation({
        organisationId: organisation.id,
        name,
        city,
        industry,
      });
      toast.success(t('businessSaved'));
    } catch {
      toast.error(t('businessSaveError'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card role="region" aria-label={t('businessTitle')}>
      <CardContent>
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="business-name">{t('businessName')}</Label>
              <Input
                id="business-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="business-city">{t('businessCity')}</Label>
              <Input
                id="business-city"
                value={city}
                onChange={(event) => setCity(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="business-industry">{t('businessIndustry')}</Label>
              <Input
                id="business-industry"
                value={industry}
                onChange={(event) => setIndustry(event.target.value)}
              />
            </div>
          </div>
          <div>
            <Button type="submit" loading={saving} disabled={!dirty || !valid}>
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
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-border pb-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-8 rounded-full bg-foreground/80" />
          <span className="h-2 w-10 rounded-full bg-muted-foreground/30" />
        </div>
        <span className="size-3.5 rounded-full bg-muted" />
      </div>
      {/* Body with mini sidebar + cards */}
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
  persona,
  organisationName,
}: {
  persona: Persona;
  organisationName: string;
}) {
  const t = useTranslations('clientSettings');
  const [name, setName] = useState(persona.name);
  const [email, setEmail] = useState(persona.email);
  const [phone, setPhone] = useState('+880 1711-000123');
  const [jobTitle, setJobTitle] = useState('Founder & Owner');
  const [location, setLocation] = useState('Dhaka, Bangladesh');
  const [bio, setBio] = useState(`Managing Meta ad campaigns for ${organisationName}.`);
  const [notifyReview, setNotifyReview] = useState(true);
  const [notifyWeekly, setNotifyWeekly] = useState(true);
  const [saving, setSaving] = useState(false);

  const [savedExtras, setSavedExtras] = useState({
    phone: '+880 1711-000123',
    jobTitle: 'Founder & Owner',
    location: 'Dhaka, Bangladesh',
    bio: `Managing Meta ad campaigns for ${organisationName}.`,
    notifyReview: true,
    notifyWeekly: true,
  });

  const dirty =
    name.trim() !== persona.name ||
    email.trim() !== persona.email ||
    phone.trim() !== savedExtras.phone ||
    jobTitle.trim() !== savedExtras.jobTitle ||
    location.trim() !== savedExtras.location ||
    bio.trim() !== savedExtras.bio ||
    notifyReview !== savedExtras.notifyReview ||
    notifyWeekly !== savedExtras.notifyWeekly;

  const valid = name.trim() !== '' && email.trim() !== '';

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || !valid || saving) return;
    setSaving(true);
    try {
      await updateProfile({ name, email });
      setSavedExtras({
        phone: phone.trim(),
        jobTitle: jobTitle.trim(),
        location: location.trim(),
        bio: bio.trim(),
        notifyReview,
        notifyWeekly,
      });
      toast.success(t('profile.saved'));
    } catch {
      toast.error(t('profile.saveError'));
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setName(persona.name);
    setEmail(persona.email);
    setPhone(savedExtras.phone);
    setJobTitle(savedExtras.jobTitle);
    setLocation(savedExtras.location);
    setBio(savedExtras.bio);
    setNotifyReview(savedExtras.notifyReview);
    setNotifyWeekly(savedExtras.notifyWeekly);
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-6">
      <Card role="region" aria-label={t('profileTitle')}>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar size="lg" aria-hidden="true">
              <AvatarFallback>{initialsOf(name.trim() || persona.name)}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-card-foreground">{name.trim() || persona.name}</p>
                <Badge variant="neutral">{t('profile.roleBadge')}</Badge>
              </div>
              <p className="text-sm text-muted-foreground break-all">
                {email.trim() || persona.email}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('profile.workspacesCount', { count: persona.organisationIds.length })}
              </p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-name">{t('name')}</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-email">{t('email')}</Label>
              <Input
                id="profile-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-phone">{t('profile.phone')}</Label>
              <Input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-job-title">{t('profile.jobTitle')}</Label>
              <Input
                id="profile-job-title"
                value={jobTitle}
                onChange={(event) => setJobTitle(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-location">{t('profile.location')}</Label>
              <Input
                id="profile-location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-timezone">{t('profile.timezone')}</Label>
              <Input id="profile-timezone" value={t('profile.timezoneValue')} disabled />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="profile-bio">{t('profile.bio')}</Label>
              <Textarea
                id="profile-bio"
                rows={3}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card role="region" aria-labelledby="notifications-title">
        <CardHeader>
          <CardTitle>
            <h2 id="notifications-title">{t('profile.notificationsTitle')}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="notify-review" className="font-normal">
              {t('profile.notifyReview')}
            </Label>
            <Switch id="notify-review" checked={notifyReview} onCheckedChange={setNotifyReview} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="notify-weekly" className="font-normal">
              {t('profile.notifyWeekly')}
            </Label>
            <Switch id="notify-weekly" checked={notifyWeekly} onCheckedChange={setNotifyWeekly} />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={saving} disabled={!dirty || !valid}>
          {t('profile.save')}
        </Button>
        {dirty ? (
          <Button type="button" variant="outline" onClick={handleReset}>
            {t('profile.reset')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
