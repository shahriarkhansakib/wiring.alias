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
import { mapSignUpError, type SignUpErrorKey } from '@/lib/auth-errors';
import { homeForPrincipal, SIGN_IN_PATH } from '@/lib/persona-home';
import { sanitizeNextPath, withNextParam } from '@/lib/safe-redirect';

const MIN_PASSWORD_LENGTH = 8;

type SignUpFormProps = {
  nextPath?: string | null;
  initialEmail?: string;
};

export function SignUpForm({ nextPath, initialEmail = '' }: SignUpFormProps) {
  const t = useTranslations('signUp');
  const router = useRouter();
  const session = useSession();

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const nameErrorId = useId();
  const emailErrorId = useId();
  const passwordHintId = useId();
  const passwordErrorId = useId();
  const formErrorId = useId();

  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [nameError, setNameError] = useState<'emptyName' | null>(null);
  const [emailError, setEmailError] = useState<'emptyEmail' | 'invalidEmail' | null>(null);
  const [passwordError, setPasswordError] = useState<'invalidPassword' | null>(null);
  const [formError, setFormError] = useState<SignUpErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verificationSentTo, setVerificationSentTo] = useState<string | null>(null);

  const safeNextPath = sanitizeNextPath(nextPath);

  useEffect(() => {
    if (session.status === 'authenticated') {
      router.replace(safeNextPath ?? homeForPrincipal(session.access.principalType));
    }
  }, [session.status, session.access, safeNextPath, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    const nextNameError = trimmedName.length > 0 ? null : 'emptyName';
    const nextEmailError =
      trimmedEmail.length === 0
        ? 'emptyEmail'
        : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
          ? null
          : 'invalidEmail';
    const nextPasswordError = password.length >= MIN_PASSWORD_LENGTH ? null : 'invalidPassword';

    setNameError(nextNameError);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setFormError(null);

    if (nextNameError || nextEmailError || nextPasswordError) return;

    setSubmitting(true);
    try {
      const result = await authClient.signUp.email({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });

      if (result.error) {
        setFormError(mapSignUpError(result.error));
        return;
      }

      const access = await session.refresh();
      if (access) {
        router.push(safeNextPath ?? homeForPrincipal(access.principalType));
      } else {
        setVerificationSentTo(trimmedEmail);
      }
    } catch {
      setFormError('genericError');
    } finally {
      setSubmitting(false);
    }
  }

  if (verificationSentTo) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t('checkEmailTitle')}</CardTitle>
          <CardDescription>
            {t('checkEmailDescription', { email: verificationSentTo })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href={withNextParam(SIGN_IN_PATH, safeNextPath)}
            className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
          >
            {t('signInLink')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
          {formError ? (
            <p id={formErrorId} role="alert" className="text-sm text-destructive">
              {t(formError)}
            </p>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>{t('nameLabel')}</Label>
            <Input
              id={nameId}
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(null);
                setFormError(null);
              }}
              aria-invalid={nameError !== null}
              aria-describedby={nameError ? nameErrorId : undefined}
            />
            {nameError ? (
              <p id={nameErrorId} className="text-sm text-destructive">
                {t(nameError)}
              </p>
            ) : null}
          </div>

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
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setPasswordError(null);
                setFormError(null);
              }}
              aria-invalid={passwordError !== null}
              aria-describedby={
                passwordError ? `${passwordHintId} ${passwordErrorId}` : passwordHintId
              }
            />
            <p id={passwordHintId} className="text-xs text-muted-foreground">
              {t('passwordHint')}
            </p>
            {passwordError ? (
              <p id={passwordErrorId} className="text-sm text-destructive">
                {t(passwordError)}
              </p>
            ) : null}
          </div>

          <Button type="submit" loading={submitting} className="w-full">
            {t('submit')}
          </Button>

          <p className="text-sm text-muted-foreground">
            {t('haveAccountPrompt')}{' '}
            <Link
              href={withNextParam(SIGN_IN_PATH, safeNextPath)}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {t('signInLink')}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
