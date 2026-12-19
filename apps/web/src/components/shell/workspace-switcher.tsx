'use client';

import { ORGANISATION_NAME_MAX_LENGTH } from '@alias/contracts';
import { ChevronsUpDown, Plus } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspaces } from '@/components/workspace-provider';
import { OrganisationsApiError } from '@/lib/organisations-api';

/**
 * The client's workspace switcher (D17): lists the signed-in user's real organisations from
 * `GET /api/v1/organisations`, switches the selected organisation, and offers "Create workspace"
 * up to `MAX_ORGANISATIONS_PER_USER` (5), after which it shows a clear limit message.
 */
export function WorkspaceSwitcher() {
  const t = useTranslations('workspaceSwitcher');
  const pathname = usePathname();
  const router = useRouter();
  const {
    status,
    organisations,
    selectedOrganisationId,
    selectedOrganisation,
    canCreateMore,
    maxOrganisations,
    selectOrganisation,
    createWorkspace,
    retry,
  } = useWorkspaces();

  const [createOpen, setCreateOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nameInputId = useId();

  function openCreateDialog() {
    setWorkspaceName('');
    setFormError(null);
    setCreateOpen(true);
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = workspaceName.trim();
    if (!trimmed) {
      setFormError(t('nameRequired'));
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const created = await createWorkspace(trimmed);
      setCreateOpen(false);
      setWorkspaceName('');
      toast.success(t('created', { name: created.name }));
      if (pathname.startsWith('/app/campaigns/')) {
        router.push('/app');
      }
    } catch (error) {
      if (
        error instanceof OrganisationsApiError &&
        (error.status === 409 || error.code === 'ORGANISATION_LIMIT_REACHED')
      ) {
        setFormError(t('limitReachedMessage', { max: maxOrganisations }));
      } else {
        setFormError(t('createError'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (status === 'error') {
    return (
      <Button variant="ghost" size="sm" onClick={retry} className="w-full justify-start">
        {t('loadError')}
      </Button>
    );
  }

  if (status === 'loading') {
    return (
      <div role="status" className="flex h-8 items-center px-2">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-4 w-32" />
      </div>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="w-full min-w-0 justify-between gap-2 px-2 font-medium"
          >
            <span className="sr-only">
              {selectedOrganisation
                ? t('current', { name: selectedOrganisation.name })
                : t('emptyCurrent')}
            </span>
            <span aria-hidden="true" className="truncate">
              {selectedOrganisation?.name ?? t('emptyLabel')}
            </span>
            <ChevronsUpDown
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64 max-w-[calc(100vw-2rem)]">
          <DropdownMenuLabel className="flex items-center justify-between gap-2">
            <span>{t('label')}</span>
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {t('count', { count: organisations.length, max: maxOrganisations })}
            </span>
          </DropdownMenuLabel>

          {organisations.length > 0 ? (
            <DropdownMenuRadioGroup
              value={selectedOrganisationId ?? undefined}
              onValueChange={(organisationId) => {
                const target = organisations.find((org) => org.id === organisationId);
                selectOrganisation(organisationId);
                if (target) toast.success(t('switched', { name: target.name }));
                if (pathname.startsWith('/app/campaigns/')) {
                  router.push('/app');
                }
              }}
            >
              {organisations.map((organisation) => (
                <DropdownMenuRadioItem
                  key={organisation.id}
                  value={organisation.id}
                  className="min-w-0"
                >
                  <span className="truncate">{organisation.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          ) : (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">{t('noWorkspacesYet')}</p>
          )}

          <DropdownMenuSeparator />

          {canCreateMore ? (
            <DropdownMenuItem onSelect={() => openCreateDialog()}>
              <Plus aria-hidden="true" className="size-4" />
              <span>{t('createWorkspace')}</span>
            </DropdownMenuItem>
          ) : (
            <div className="px-2 py-1.5 text-xs text-muted-foreground" role="note">
              {t('limitReachedMessage', { max: maxOrganisations })}
            </div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('createTitle')}</DialogTitle>
            <DialogDescription>{t('createDescription')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={nameInputId}>{t('nameLabel')}</Label>
              <Input
                id={nameInputId}
                value={workspaceName}
                onChange={(event) => {
                  setWorkspaceName(event.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={t('namePlaceholder')}
                maxLength={ORGANISATION_NAME_MAX_LENGTH}
                autoFocus
                aria-invalid={formError ? true : undefined}
              />
              {formError ? (
                <p role="alert" className="text-xs text-destructive">
                  {formError}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={submitting}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? t('creating') : t('createSubmit')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
