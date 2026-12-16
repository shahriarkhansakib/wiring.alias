'use client';

import { Copy, LogOut, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { mapTwoFactorError } from '@/lib/auth-errors';
import { SIGN_IN_PATH } from '@/lib/persona-home';

function extractSecretFromTotpUri(totpUri: string): string {
  try {
    const parsed = new URL(totpUri);
    return parsed.searchParams.get('secret') ?? totpUri;
  } catch {
    return totpUri;
  }
}

/**
 * Shown on `/admin/*` when the platform-wide 2FA policy is on and the signed-in admin has not yet
 * enrolled TOTP (`access.mfaRequired === true`). Blocks admin navigation and features until
 * enrollment completes.
 */
export function MfaSetupGate() {
  const t = useTranslations('mfaSetup');
  const router = useRouter();
  const session = useSession();

  const passwordId = useId();
  const passwordErrorId = useId();
  const codeId = useId();
  const codeErrorId = useId();

  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [setupData, setSetupData] = useState<{
    secret: string;
    backupCodes: string[];
  } | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleEnableSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password) {
      setPasswordError(t('emptyPassword'));
      return;
    }

    setPasswordError(null);
    setSubmitting(true);
    try {
      const result = await authClient.twoFactor.enable({ password });
      if (result.error || !result.data || !('totpURI' in result.data)) {
        setPasswordError(t('enableError'));
        return;
      }
      setSetupData({
        secret: extractSecretFromTotpUri(result.data.totpURI),
        backupCodes: result.data.backupCodes ?? [],
      });
    } catch {
      setPasswordError(t('enableError'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setCodeError(t('emptyCode'));
      return;
    }

    setCodeError(null);
    setSubmitting(true);
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: trimmed });
      if (result.error) {
        const mapped = mapTwoFactorError(result.error);
        setCodeError(mapped === 'invalidTwoFactorCode' ? t('verifyError') : t('verifyError'));
        return;
      }
      await session.refresh();
    } catch {
      setCodeError(t('verifyError'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopySecret() {
    if (!setupData) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      toast.success(t('keyCopied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-8">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-foreground">
            <ShieldCheck aria-hidden="true" className="size-5 shrink-0" />
            <CardTitle>{t('title')}</CardTitle>
          </div>
          <CardDescription>{t('description')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {!setupData ? (
            <form noValidate onSubmit={handleEnableSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={passwordId}>{t('passwordLabel')}</Label>
                <Input
                  id={passwordId}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setPasswordError(null);
                  }}
                  aria-invalid={passwordError !== null}
                  aria-describedby={passwordError ? passwordErrorId : undefined}
                />
                {passwordError ? (
                  <p id={passwordErrorId} role="alert" className="text-sm text-destructive">
                    {passwordError}
                  </p>
                ) : null}
              </div>

              <Button type="submit" loading={submitting} className="w-full">
                {t('continue')}
              </Button>
            </form>
          ) : (
            <form noValidate onSubmit={handleVerifySubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted p-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {t('setupKeyLabel')}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <code className="break-all font-mono text-sm text-foreground">
                    {setupData.secret}
                  </code>
                  <Button type="button" variant="outline" size="sm" onClick={handleCopySecret}>
                    <Copy aria-hidden="true" className="size-3.5" />
                    {t('copyKey')}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">{t('setupKeyHint')}</p>
              </div>

              {setupData.backupCodes.length > 0 ? (
                <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted p-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t('backupCodesTitle')}
                  </span>
                  <p className="text-xs text-muted-foreground">{t('backupCodesHint')}</p>
                  <div className="grid grid-cols-2 gap-1 font-mono text-xs text-foreground">
                    {setupData.backupCodes.map((backupCode) => (
                      <span key={backupCode}>{backupCode}</span>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={codeId}>{t('codeLabel')}</Label>
                <Input
                  id={codeId}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value);
                    setCodeError(null);
                  }}
                  aria-invalid={codeError !== null}
                  aria-describedby={codeError ? codeErrorId : undefined}
                />
                {codeError ? (
                  <p id={codeErrorId} role="alert" className="text-sm text-destructive">
                    {codeError}
                  </p>
                ) : null}
              </div>

              <Button type="submit" loading={submitting} className="w-full">
                {t('verify')}
              </Button>
            </form>
          )}

          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                session
                  .signOut()
                  .then(() => router.push(SIGN_IN_PATH))
                  .catch(() => undefined);
              }}
            >
              <LogOut aria-hidden="true" className="size-4" />
              {t('signOut')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
