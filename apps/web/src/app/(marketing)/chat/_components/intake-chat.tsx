'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConversationLog } from '@/app/_components/conversation-log';
import { ChatComposer } from '@/components/chat-composer';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  completeIntake,
  getConversationStaff,
  getIntakeConversation,
  getIntakeStatus,
  getMessages,
  sendMessage,
  startIntake,
} from '@/lib/data/conversations';
import { getSession } from '@/lib/data/session';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/** Where a signed-in persona continues the conversation (D7). */
const CLIENT_CHAT_PATH = '/app/chat';

/**
 * One snapshot of the page's data: is someone signed in, and the visitor's intake (the
 * conversation, how far it is, the staff who joined it). One query, so the two never disagree:
 * right after the email step, separate queries could briefly show "signed out, no intake" and
 * start a new intake.
 */
async function readIntakePage() {
  const { persona } = await getSession();
  const conversation = persona ? null : await getIntakeConversation();
  if (!conversation) return { signedIn: persona !== null, intake: null };
  const [messages, status, staff] = await Promise.all([
    getMessages(conversation.id),
    getIntakeStatus(),
    getConversationStaff(conversation.id),
  ]);
  return { signedIn: false, intake: { conversation, messages, status, staff } };
}

/**
 * The free intake chat (`/chat`, no account). The visitor answers the AI's scripted questions with
 * a quick reply or in their own words; when the brief is ready, the email step signs them in and
 * the conversation continues in `/app/chat` (D7). One primary action per state: Send while
 * asking, Continue at the email step.
 */
export function IntakeChat() {
  const t = useTranslations('intakeChat');
  const router = useRouter();
  const page = useDemoQuery(readIntakePage, []);
  const [replying, setReplying] = useState(false);
  const [startFailed, setStartFailed] = useState(false);
  // Starts the intake at most once per page, also under StrictMode's doubled effects.
  const startRequested = useRef(false);

  const signedIn = page.status === 'success' && page.data.signedIn;
  const needsIntake = page.status === 'success' && !page.data.signedIn && page.data.intake === null;

  // D7: a signed-in persona (also the visitor right after the email step) chats in /app/chat.
  useEffect(() => {
    if (signedIn) router.replace(CLIENT_CHAT_PATH);
  }, [signedIn, router]);

  useEffect(() => {
    // `startFailed` is a dependency so that "Try again" (which clears it) runs this again.
    if (!needsIntake || startFailed || startRequested.current) return;
    startRequested.current = true;
    startIntake().catch(() => setStartFailed(true));
  }, [needsIntake, startFailed]);

  if (signedIn) return <LoadingState label={t('redirecting')} />;
  if (page.status === 'error' || startFailed) {
    return (
      <ErrorState
        message={t('loadError')}
        onRetry={() => {
          startRequested.current = false;
          setStartFailed(false);
          page.retry();
        }}
      />
    );
  }
  if (page.status !== 'success' || page.data.intake === null) return <LoadingState />;

  const { conversation, messages, status, staff } = page.data.intake;
  const lastMessage = messages.at(-1);
  const aiIsAnswering = conversation.state === 'ai_handling';
  const quickReplies =
    status === 'asking' && !replying && lastMessage?.author === 'ai'
      ? lastMessage.quickReplies
      : [];

  async function send(text: string) {
    setReplying(true);
    try {
      await sendMessage({ conversationId: conversation.id, text });
    } catch (error) {
      toast.error(t('sendError'));
      throw error;
    } finally {
      setReplying(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ConversationLog
        messages={messages}
        label={t('logLabel')}
        names={{
          client: t('you'),
          ai: t('alias'),
          staff: (id) => staff.find((member) => member.id === id)?.name ?? t('staffFallback'),
        }}
        typing={replying && aiIsAnswering}
      />

      {status === 'brief_ready' ? (
        <EmailStep />
      ) : (
        <div className="flex flex-col gap-4">
          {quickReplies.length > 0 ? (
            <ul aria-label={t('quickRepliesLabel')} className="flex flex-wrap gap-2">
              {quickReplies.map((reply) => (
                <li key={reply}>
                  <Button
                    variant="outline"
                    className="h-auto min-h-9 text-left whitespace-normal"
                    onClick={() => send(reply).catch(() => {})}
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
          />
        </div>
      )}
    </div>
  );
}

/**
 * The email step: any email the browser accepts as an email creates the account (the map: this is
 * sign-up, so every email is welcome). The page then follows the new session to `/app/chat`.
 */
function EmailStep() {
  const t = useTranslations('intakeChat');
  const emailId = useId();
  const privacyId = useId();
  const [email, setEmail] = useState('');
  const [completing, setCompleting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // The step appears under the conversation, often below the fold: bring it into view once.
  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCompleting(true);
    try {
      await completeIntake({ email });
    } catch {
      toast.error(t('completeError'));
      setCompleting(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border p-4"
    >
      <Label htmlFor={emailId}>{t('emailLabel')}</Label>
      <Input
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
      <Button type="submit" loading={completing} className="self-start">
        {t('continue')}
      </Button>
    </form>
  );
}
