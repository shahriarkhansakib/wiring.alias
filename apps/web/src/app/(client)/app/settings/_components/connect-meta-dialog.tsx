'use client';

import type { ApiMetaConnectionResponse } from '@alias/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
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
import { connectMetaApi, PublishingApiError } from '@/lib/publishing-api';

const AD_ACCOUNT_NAME_MAX_LENGTH = 160;
const AD_ACCOUNT_ID_MAX_LENGTH = 80;
const PAGE_NAME_MAX_LENGTH = 160;

/**
 * **Connect Meta**, simulated (D9): opens a two-step `Dialog`. Step 1 is simulated Meta consent;
 * step 2 collects the user's ad account name, ad account ID, and Facebook Page name and saves
 * them via `POST /api/v1/organisations/{id}/meta-connection/connect`. Keyed by organisation in
 * `ClientSettings` so switching workspaces resets local form state.
 */
export function ConnectMetaDialog({
  organisationId,
  disabled = false,
  onConnected,
}: {
  organisationId: string;
  disabled?: boolean;
  onConnected: (connection: ApiMetaConnectionResponse) => void;
}) {
  const t = useTranslations('clientSettings.connect');
  const adAccountNameId = useId();
  const adAccountIdInputId = useId();
  const pageNameId = useId();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'consent' | 'account'>('consent');
  const [adAccountName, setAdAccountName] = useState('');
  const [adAccountId, setAdAccountId] = useState('');
  const [pageName, setPageName] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setStep('consent');
      setSubmitError(null);
    }
  }

  async function submitConnection() {
    const trimmedName = adAccountName.trim();
    const trimmedId = adAccountId.trim();
    const trimmedPage = pageName.trim();
    if (!trimmedName || !trimmedId || !trimmedPage) {
      setSubmitError(t('fieldsRequired'));
      return;
    }

    setConnecting(true);
    setSubmitError(null);
    try {
      const connection = await connectMetaApi(organisationId, {
        adAccountName: trimmedName,
        adAccountId: trimmedId,
        pageName: trimmedPage,
      });
      onConnected(connection);
      setOpen(false);
      setAdAccountName('');
      setAdAccountId('');
      setPageName('');
      setStep('consent');
      toast.success(t('connected'));
    } catch (error) {
      if (error instanceof PublishingApiError && error.status === 403) {
        setSubmitError(t('forbidden'));
      } else {
        setSubmitError(t('error'));
      }
    } finally {
      setConnecting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (connecting) return;
    void submitConnection();
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" disabled={disabled}>
          {t('open')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {step === 'consent' ? (
          <>
            <DialogHeader>
              <DialogTitle>{t('consentTitle')}</DialogTitle>
              <DialogDescription>{t('consentDescription')}</DialogDescription>
            </DialogHeader>
            <ul className="list-disc pl-5 text-sm">
              <li>{t('consentManage')}</li>
              <li>{t('consentOwn')}</li>
              <li>{t('consentSimulated')}</li>
            </ul>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {t('cancel')}
                </Button>
              </DialogClose>
              <Button type="button" onClick={() => setStep('account')}>
                {t('continue')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <DialogHeader>
              <DialogTitle>{t('accountTitle')}</DialogTitle>
              <DialogDescription>{t('accountDescription')}</DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={adAccountNameId}>{t('adAccountNameLabel')}</Label>
                <Input
                  id={adAccountNameId}
                  value={adAccountName}
                  onChange={(event) => {
                    setAdAccountName(event.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder={t('adAccountNamePlaceholder')}
                  maxLength={AD_ACCOUNT_NAME_MAX_LENGTH}
                  autoFocus
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={adAccountIdInputId}>{t('adAccountIdLabel')}</Label>
                <Input
                  id={adAccountIdInputId}
                  value={adAccountId}
                  onChange={(event) => {
                    setAdAccountId(event.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder={t('adAccountIdPlaceholder')}
                  maxLength={AD_ACCOUNT_ID_MAX_LENGTH}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={pageNameId}>{t('pageNameLabel')}</Label>
                <Input
                  id={pageNameId}
                  value={pageName}
                  onChange={(event) => {
                    setPageName(event.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder={t('pageNamePlaceholder')}
                  maxLength={PAGE_NAME_MAX_LENGTH}
                />
              </div>
            </div>

            {submitError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <span>{submitError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={connecting}
                  onClick={() => void submitConnection()}
                >
                  {t('retry')}
                </Button>
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={connecting}
                onClick={() => {
                  setStep('consent');
                  setSubmitError(null);
                }}
              >
                {t('back')}
              </Button>
              <Button type="submit" loading={connecting}>
                {t('confirm')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
