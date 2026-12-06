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
import { homeFor } from '@/lib/persona-home';

/** Where a signed-in client continues the conversation (D7). */
const CLIENT_CHAT_PATH = '/app/chat';

/**
 * One snapshot of the page's data: is someone signed in, and the visitor's intake (the
 * conversation, how far it is, the staff who joined it). One query, so the two never disagree:
 * right after the email step, separate queries could briefly show "signed out, no intake" and
 * start a new intake.
 */
async function readIntakePage() {
  const { persona } = await getSession();
  // A signed-in persona leaves: a client to their conversation (D7), staff to their home.
  const leaveTo = persona
    ? persona.role === 'client'
      ? CLIENT_CHAT_PATH
      : homeFor(persona.role)
    : null;
  const conversation = persona ? null : await getIntakeConversation();
  if (!conversation) return { leaveTo, intake: null };
  const [messages, status, staff] = await Promise.all([
    getMessages(conversation.id),
    getIntakeStatus(),
    getConversationStaff(conversation.id),
  ]);
  return { leaveTo: null, intake: { conversation, messages, status, staff } };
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
  // Sends waiting for the AI's answer. A count, not a flag: a quick reply and a typed message can
  // overlap, and the typing indicator must stay until the last one is answered.
  const [pendingSends, setPendingSends] = useState(0);
  const [startFailed, setStartFailed] = useState(false);
  // Starts the intake at most once while none is open, also under StrictMode's doubled effects.
  const startRequested = useRef(false);
  const composerField = useRef<HTMLTextAreaElement>(null);

  const leaveTo = page.status === 'success' ? page.data.leaveTo : null;
  const hasIntake = page.status === 'success' && page.data.intake !== null;
  const needsIntake = page.status === 'success' && leaveTo === null && !hasIntake;
  const replying = pendingSends > 0;

  // D7: a signed-in client (also the visitor right after the email step) chats in /app/chat.
  useEffect(() => {
    if (leaveTo) router.replace(leaveTo);
  }, [leaveTo, router]);

  useEffect(() => {
    // An open intake re-arms the start, so one that disappears later (Reset demo to `start` in
    // this or another tab) is started again instead of loading forever.
    if (hasIntake) {
      startRequested.current = false;
      return;
    }
    // `startFailed` is a dependency so that "Try again" (which clears it) runs this again.
    if (!needsIntake || startFailed || startRequested.current) return;
    startRequested.current = true;
    startIntake().catch(() => setStartFailed(true));
  }, [hasIntake, needsIntake, startFailed]);

  if (leaveTo) return <LoadingState label={t('redirecting')} />;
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
    setPendingSends((count) => count + 1);
    try {
      await sendMessage({ conversationId: conversation.id, text });
    } catch (error) {
      toast.error(t('sendError'));
      throw error;
    } finally {
      setPendingSends((count) => count - 1);
    }
  }

  function sendQuickReply(reply: string) {
    // The quick replies disappear while Alias answers, taking keyboard focus with them: move it
    // to the message field, the next place to act.
    composerField.current?.focus();
    send(reply).catch(() => {});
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
 * The email step: any email the browser accepts as an email creates the account (the map: this is
 * sign-up, so every email is welcome). The page then follows the new session to `/app/chat`.
 */
function EmailStep() {
  const t = useTranslations('intakeChat');
  const emailId = useId();
  const privacyId = useId();
  const [email, setEmail] = useState('');
  const [completing, setCompleting] = useState(false);
  const emailField = useRef<HTMLInputElement>(null);

  // The step replaces the composer the visitor just used (so focus would be lost) and is often
  // below the fold: focus the email field, which also scrolls it into view.
  useEffect(() => {
    emailField.current?.focus();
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
      <Button type="submit" loading={completing} className="self-start">
        {t('continue')}
      </Button>
    </form>
  );
}
