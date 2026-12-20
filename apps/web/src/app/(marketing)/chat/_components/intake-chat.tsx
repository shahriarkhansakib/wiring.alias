'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { homeForPrincipal, SIGN_UP_PATH } from '@/lib/persona-home';
import {
  applyVisitorAnswer,
  createInitialPublicIntake,
  isValidIntakeEmail,
  loadPublicIntake,
  markIntakePendingSignup,
  PUBLIC_INTAKE_STORAGE_KEY,
  type PublicIntakeState,
  savePublicIntake,
} from '@/lib/public-intake';

/** Where a signed-in client continues the conversation (D7). */
const CLIENT_CHAT_PATH = '/app/chat';

/**
 * The free intake chat (`/chat`, no account). Keeps anonymous scripted intake conversation in
 * browser state until sign-up and workspace creation, then persists through authenticated APIs.
 */
export function IntakeChat() {
  const t = useTranslations('intakeChat');
  const router = useRouter();
  const session = useSession();

  const [intake, setIntake] = useState<PublicIntakeState | null>(null);
  const [replying, setReplying] = useState(false);
  const sendLockRef = useRef(false);
  const composerField = useRef<HTMLTextAreaElement>(null);

  const leaveTo =
    session.status === 'authenticated'
      ? session.access.principalType === 'user'
        ? CLIENT_CHAT_PATH
        : homeForPrincipal(session.access.principalType)
      : null;

  useEffect(() => {
    if (leaveTo) {
      router.replace(leaveTo);
    }
  }, [leaveTo, router]);

  useEffect(() => {
    if (session.status !== 'unauthenticated') return;
    const existing = loadPublicIntake();
    if (existing) {
      setIntake(existing);
      return;
    }
    const initial = createInitialPublicIntake();
    savePublicIntake(initial);
    setIntake(initial);
  }, [session.status]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    function handleStorage(event: StorageEvent) {
      if (event.key !== PUBLIC_INTAKE_STORAGE_KEY) return;
      const reloaded = loadPublicIntake();
      if (reloaded) {
        setIntake(reloaded);
      } else if (session.status === 'unauthenticated') {
        const fresh = createInitialPublicIntake();
        savePublicIntake(fresh);
        setIntake(fresh);
      }
    }
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [session.status]);

  if (session.status === 'error') {
    return <ErrorState message={t('loadError')} onRetry={session.retry} />;
  }
  if (leaveTo) {
    return <LoadingState label={t('redirecting')} />;
  }
  if (session.status === 'loading' || intake === null) {
    return <LoadingState />;
  }

  const lastMessage = intake.messages.at(-1);
  const quickReplies =
    intake.status === 'asking' && !replying && lastMessage?.author === 'ai'
      ? lastMessage.quickReplies
      : [];

  async function send(rawText: string) {
    const trimmed = rawText.trim();
    if (trimmed.length === 0 || sendLockRef.current || !intake || intake.status !== 'asking') {
      return;
    }
    sendLockRef.current = true;
    setReplying(true);
    try {
      const next = applyVisitorAnswer(intake, trimmed);
      savePublicIntake(next);
      setIntake(next);
    } finally {
      sendLockRef.current = false;
      setReplying(false);
    }
  }

  function sendQuickReply(reply: string) {
    composerField.current?.focus();
    void send(reply);
  }

  return (
    <div className="flex flex-col gap-6">
      <ConversationLog
        messages={intake.messages}
        label={t('logLabel')}
        names={{
          client: t('you'),
          ai: t('alias'),
          staff: () => t('staffFallback'),
        }}
        typing={replying}
      />

      {intake.status === 'brief_ready' || intake.status === 'pending_signup' ? (
        <EmailStep
          initialEmail={intake.email ?? ''}
          onComplete={(email) => {
            const updated = markIntakePendingSignup(intake, email);
            savePublicIntake(updated);
            setIntake(updated);
            const targetEmail = encodeURIComponent(updated.email ?? email.trim());
            const targetNext = encodeURIComponent('/app');
            router.push(`${SIGN_UP_PATH}?email=${targetEmail}&next=${targetNext}`);
          }}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {quickReplies.length > 0 ? (
            <ul aria-label={t('quickRepliesLabel')} className="flex flex-wrap gap-2">
              {quickReplies.map((reply) => (
                <li key={reply}>
                  <Button
                    variant="outline"
                    disabled={replying}
                    className="h-auto min-h-9 text-left whitespace-normal"
                    onClick={() => sendQuickReply(reply)}
                  >
                    {reply}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          <ChatComposer
            label={t('composerLabel')}
            placeholder={t('composerPlaceholder')}
            onSend={send}
            fieldRef={composerField}
          />
        </div>
      )}
    </div>
  );
}

/**
 * The email step: keeps the visitor's intake answers in browser storage and sends them into
 * real account creation (`/sign-up?email=...&next=/app`) so onboarding persists the conversation
 * and initial campaign once authenticated.
 */
function EmailStep({
  initialEmail,
  onComplete,
}: {
  initialEmail: string;
  onComplete: (email: string) => void;
}) {
  const t = useTranslations('intakeChat');
  const emailId = useId();
  const privacyId = useId();
  const [email, setEmail] = useState(initialEmail);
  const [completing, setCompleting] = useState(false);
  const submitLockRef = useRef(false);
  const emailField = useRef<HTMLInputElement>(null);

  const emailValid = isValidIntakeEmail(email);

  useEffect(() => {
    emailField.current?.focus();
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!emailValid || submitLockRef.current) return;
    submitLockRef.current = true;
    setCompleting(true);
    try {
      onComplete(email);
    } catch {
      submitLockRef.current = false;
      setCompleting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-xl border p-4">
      <Label htmlFor={emailId}>{t('emailLabel')}</Label>
      <Input
        ref={emailField}
        id={emailId}
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        aria-describedby={privacyId}
      />
      <p id={privacyId} className="text-sm text-muted-foreground">
        {t('emailPrivacy')}
      </p>
      <Button
        type="submit"
        disabled={!emailValid || completing}
        loading={completing}
        className="self-start"
      >
        {t('continue')}
      </Button>
    </form>
  );
}
