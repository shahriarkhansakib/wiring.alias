'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isDemoError } from '@/lib/data/errors';
import { getSession, listDemoPersonas, signIn } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';
import { initialsOf } from '@/lib/initials';
import { homeFor } from '@/lib/persona-home';

/** Why the email couldn't sign in, shown under the field. */
type EmailProblem = 'empty' | 'unknown' | 'failed';

const PROBLEM_MESSAGE_KEYS = {
  empty: 'emptyEmail',
  unknown: 'unknownEmail',
  failed: 'failed',
} as const;

/**
 * Both ways in: an email and **Continue** (the one primary action), or a demo persona from the
 * list (outline buttons). Clients land on `/app`, staff and admins on `/admin`.
 */
export function SignInPanel() {
  const t = useTranslations('signIn');
  const router = useRouter();
  const emailId = useId();
  const problemId = useId();
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState<EmailProblem | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  /** The persona whose button was pressed, so a double click doesn't sign in twice. */
  const [pendingPersonaId, setPendingPersonaId] = useState<string | null>(null);
  const personas = useDemoQuery(listDemoPersonas, []);

  /** Signs in by email and goes to the persona's home; throws what `signIn` throws. */
  async function signInAndGoHome(address: string) {
    await signIn({ email: address });
    const { persona } = await getSession();
    router.push(homeFor(persona?.role ?? null));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim()) {
      setProblem('empty');
      return;
    }
    setSigningIn(true);
    try {
      await signInAndGoHome(email);
    } catch (error) {
      setProblem(isDemoError(error) && error.code === 'unknown_email' ? 'unknown' : 'failed');
      setSigningIn(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3">
        <Label htmlFor={emailId}>{t('emailLabel')}</Label>
        <Input
          id={emailId}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setProblem(null);
          }}
          aria-invalid={problem !== null}
          aria-describedby={problem ? problemId : undefined}
        />
        {problem && (
          <p id={problemId} className="text-sm text-destructive">
            {t(PROBLEM_MESSAGE_KEYS[problem])}
          </p>
        )}
        <Button type="submit" loading={signingIn} className="self-start">
          {t('continue')}
        </Button>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t('personasTitle')}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {personas.status === 'loading' && <LoadingState label={t('loadingPersonas')} />}
          {personas.status === 'error' && (
            <ErrorState message={t('personasLoadError')} onRetry={personas.retry} />
          )}
          {personas.status === 'success' && (
            <ul className="flex flex-col gap-2">
              {personas.data.map((persona) => (
                <li key={persona.id}>
                  <Button
                    variant="outline"
                    className="h-auto w-full justify-start gap-3 py-2 text-left"
                    loading={pendingPersonaId === persona.id}
                    onClick={() => {
                      setPendingPersonaId(persona.id);
                      signInAndGoHome(persona.email).catch(() => {
                        setPendingPersonaId(null);
                        toast.error(t('failed'));
                      });
                    }}
                  >
                    {/* The initials repeat the name, so screen readers skip them. */}
                    <Avatar size="sm" aria-hidden="true">
                      <AvatarFallback>{initialsOf(persona.name)}</AvatarFallback>
                    </Avatar>
                    <span className="flex flex-col">
                      <span>{t('signInAs', { name: persona.name })}</span>
                      <span className="text-xs text-muted-foreground">
                        {t('role', { role: persona.role })}
                      </span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
