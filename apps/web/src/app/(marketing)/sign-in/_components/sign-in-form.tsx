'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import {
  mapOAuthQueryError,
  mapSignInError,
  mapTwoFactorError,
  type SignInErrorKey,
  type TwoFactorErrorKey,
} from '@/lib/auth-errors';
import { homeForPrincipal, SIGN_UP_PATH } from '@/lib/persona-home';
import { sanitizeNextPath, withNextParam } from '@/lib/safe-redirect';

type SignInFormProps = {
  initialError?: string;
  nextPath?: string | null;
};

export function SignInForm({ initialError, nextPath }: SignInFormProps) {
  const t = useTranslations('signIn');
  const router = useRouter();
  const session = useSession();

  const emailId = useId();
  const passwordId = useId();
  const codeId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();
  const formErrorId = useId();
  const twoFactorErrorId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<'emptyEmail' | null>(null);
  const [passwordError, setPasswordError] = useState<'emptyPassword' | null>(null);
  const [formError, setFormError] = useState<
    SignInErrorKey | 'accountNotLinked' | 'oauthFailed' | null
  >(() => mapOAuthQueryError(initialError));
  const [submitting, setSubmitting] = useState(false);

  const [step, setStep] = useState<'credentials' | 'twoFactor'>('credentials');
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [code, setCode] = useState('');
  const [twoFactorError, setTwoFactorError] = useState<TwoFactorErrorKey | 'emptyCode' | null>(
    null,
  );

  const safeNextPath = sanitizeNextPath(nextPath);

  useEffect(() => {
    if (session.status === 'authenticated') {
      router.replace(safeNextPath ?? homeForPrincipal(session.access.principalType));
    }
  }, [session.status, session.access, safeNextPath, router]);

  async function completeSignIn() {
    const access = await session.refresh();
    router.push(safeNextPath ?? homeForPrincipal(access?.principalType ?? null));
  }

  async function handleCredentialsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const hasEmail = trimmedEmail.length > 0;
    const hasPassword = password.length > 0;

    setEmailError(hasEmail ? null : 'emptyEmail');
    setPasswordError(hasPassword ? null : 'emptyPassword');
    setFormError(null);

    if (!hasEmail || !hasPassword) return;

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });

      if (result.error) {
        setFormError(mapSignInError(result.error));
        return;
      }

      if (
        result.data &&
        typeof result.data === 'object' &&
        'twoFactorRedirect' in result.data &&
        result.data.twoFactorRedirect
      ) {
        setStep('twoFactor');
        setCode('');
        setTwoFactorError(null);
        return;
      }

      await completeSignIn();
    } catch {
      setFormError('genericError');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTwoFactorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setTwoFactorError('emptyCode');
      return;
    }

    setTwoFactorError(null);
    setSubmitting(true);
    try {
      const result = useBackupCode
        ? await authClient.twoFactor.verifyBackupCode({ code: trimmedCode })
        : await authClient.twoFactor.verifyTotp({ code: trimmedCode });

      if (result.error) {
        setTwoFactorError(mapTwoFactorError(result.error));
        return;
      }

      await completeSignIn();
    } catch {
      setTwoFactorError('genericError');
    } finally {
      setSubmitting(false);
    }
  }

  if (step === 'twoFactor') {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t('twoFactorTitle')}</CardTitle>
          <CardDescription>
            {useBackupCode ? t('twoFactorBackupDescription') : t('twoFactorDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleTwoFactorSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={codeId}>
                {useBackupCode ? t('backupCodeLabel') : t('codeLabel')}
              </Label>
              <Input
                id={codeId}
                type="text"
                inputMode={useBackupCode ? 'text' : 'numeric'}
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setTwoFactorError(null);
                }}
                aria-invalid={twoFactorError !== null}
                aria-describedby={twoFactorError ? twoFactorErrorId : undefined}
              />
              {twoFactorError ? (
                <p id={twoFactorErrorId} role="alert" className="text-sm text-destructive">
                  {t(twoFactorError)}
                </p>
              ) : null}
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              {t('verify')}
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <button
                type="button"
                onClick={() => {
                  setUseBackupCode((prev) => !prev);
                  setCode('');
                  setTwoFactorError(null);
                }}
                className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {useBackupCode ? t('useAuthenticatorCode') : t('useBackupCode')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('credentials');
                  setCode('');
                  setTwoFactorError(null);
                }}
                className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t('backToSignIn')}
              </button>
            </div>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <form noValidate onSubmit={handleCredentialsSubmit} className="flex flex-col gap-4">
          {formError ? (
            <p id={formErrorId} role="alert" className="text-sm text-destructive">
              {t(formError)}
            </p>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={emailId}>{t('emailLabel')}</Label>
            <Input
              id={emailId}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setEmailError(null);
                setFormError(null);
              }}
              aria-invalid={emailError !== null}
              aria-describedby={emailError ? emailErrorId : undefined}
            />
            {emailError ? (
              <p id={emailErrorId} className="text-sm text-destructive">
                {t(emailError)}
              </p>
            ) : null}
          </div>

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
                setFormError(null);
              }}
              aria-invalid={passwordError !== null}
              aria-describedby={passwordError ? passwordErrorId : undefined}
            />
            {passwordError ? (
              <p id={passwordErrorId} className="text-sm text-destructive">
                {t(passwordError)}
              </p>
            ) : null}
          </div>

          <Button type="submit" loading={submitting} className="w-full">
            {t('submit')}
          </Button>

          <p className="text-xs text-muted-foreground">{t('lockedOutHint')}</p>

          <p className="text-sm text-muted-foreground">
            {t('noAccountPrompt')}{' '}
            <Link
              href={withNextParam(SIGN_UP_PATH, safeNextPath)}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {t('createAccount')}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
