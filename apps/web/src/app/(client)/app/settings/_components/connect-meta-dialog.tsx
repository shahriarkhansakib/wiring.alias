'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { connectMeta, type MetaAdAccount } from '@/lib/data/meta';

/**
 * **Connect Meta**, simulated (D9): the view's primary button opens a two-step `Dialog`. Step 1 is
 * Meta's consent ("Alias will manage ads on your ad account"); step 2 picks the ad account (the
 * demo offers one, already selected) and connects the picked one. Nothing leaves the browser.
 * Keyed by the organisation in `ClientSettings`, so switching workspace starts it afresh.
 */
export function ConnectMetaDialog({
  organisationId,
  accounts,
}: {
  organisationId: string;
  accounts: MetaAdAccount[];
}) {
  const t = useTranslations('clientSettings.connect');
  const selectId = useId();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'consent' | 'account'>('consent');
  const [accountId, setAccountId] = useState(accounts[0]?.adAccountId ?? '');
  const [connecting, setConnecting] = useState(false);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setStep('consent');
  }

  async function connect() {
    setConnecting(true);
    try {
      await connectMeta({ organisationId, adAccountId: accountId });
      setOpen(false);
      toast.success(t('connected'));
    } catch {
      toast.error(t('error'));
    } finally {
      setConnecting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button>{t('open')}</Button>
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
                <Button variant="outline">{t('cancel')}</Button>
              </DialogClose>
              <Button onClick={() => setStep('account')}>{t('continue')}</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('accountTitle')}</DialogTitle>
              <DialogDescription>{t('accountDescription')}</DialogDescription>
            </DialogHeader>
            {accounts.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('noAccounts')}</p>
            ) : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor={selectId}>{t('accountLabel')}</Label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger id={selectId} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.adAccountId} value={account.adAccountId}>
                      {t('accountOption', {
                        name: account.adAccountName,
                        page: account.pageName,
                      })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setStep('consent')}>
                {t('back')}
              </Button>
              <Button loading={connecting} disabled={accountId === ''} onClick={connect}>
                {t('confirm')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
