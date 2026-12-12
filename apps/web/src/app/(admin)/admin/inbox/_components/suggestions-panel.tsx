'use client';

import type { ConversationState, Message } from '@alias/contracts';
import { Briefcase, Clock, FileText, MessageSquareText, Smile, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { inboxSuggestionsOf } from '@/lib/data/conversations';

type SuggestionsPanelProps = {
  conversationState: ConversationState;
  messages: readonly Message[];
  brandName: string | null;
  canReply: boolean;
  replyDisabledNote: string | null;
  onUseSuggestion: (text: string) => void;
};

const REPLY_OPTIONS = [
  { key: 'professional', icon: Briefcase },
  { key: 'friendly', icon: Smile },
  { key: 'detailed', icon: FileText },
] as const;

const FOLLOW_UP_OPTIONS = [
  { key: 'followUpProfessional', icon: Briefcase },
  { key: 'followUpFriendly', icon: Smile },
  { key: 'followUpDetailed', icon: FileText },
] as const;

/**
 * Transparent scripted reply suggestions for the staff Inbox right panel, clearly labeled as
 * `Demo suggestions` and derived in strict `a -> d` priority order without AI calls.
 */
export function SuggestionsPanel({
  conversationState,
  messages,
  brandName,
  canReply,
  replyDisabledNote,
  onUseSuggestion,
}: SuggestionsPanelProps) {
  const t = useTranslations('adminInbox.suggestions');
  const noteId = useId();
  const brand = brandName?.trim() ? brandName : t('defaultBrand');
  const view = inboxSuggestionsOf({ conversationState, messages });

  function renderOptionList(
    heading: string,
    sublabel: string | null,
    options: readonly {
      key: (typeof REPLY_OPTIONS)[number]['key'] | (typeof FOLLOW_UP_OPTIONS)[number]['key'];
      icon: typeof Briefcase;
    }[],
  ) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {heading}
          </h4>
          {sublabel ? <span className="text-xs text-muted-foreground">{sublabel}</span> : null}
        </div>
        {!canReply && replyDisabledNote ? (
          <p id={noteId} className="text-xs text-muted-foreground">
            {replyDisabledNote}
          </p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {options.map(({ key, icon: Icon }) => {
            const templateText = t(`templates.${key}`, { brand });
            return (
              <li key={key}>
                <Card size="sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                      <span>{t(`tones.${key}`)}</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col items-start gap-3">
                    <p className="text-xs leading-relaxed text-muted-foreground">{templateText}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canReply}
                      aria-describedby={!canReply && replyDisabledNote ? noteId : undefined}
                      onClick={() => onUseSuggestion(templateText)}
                    >
                      {t('useInReply')}
                    </Button>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  let content: React.ReactNode;
  if (view.kind === 'empty') {
    content = (
      <EmptyState icon={MessageSquareText} title={t('empty')} description={t('emptyDescription')} />
    );
  } else if (view.kind === 'awaiting_client') {
    content = (
      <div className="flex flex-col gap-4">
        <Card size="sm">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Clock aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span>{t('awaitingTitle')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{t('awaitingDescription')}</p>
            <p className="line-clamp-2 rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs text-foreground">
              {view.lastStaffMessage.text}
            </p>
          </CardContent>
        </Card>
        {renderOptionList(t('followUpHeading'), t('optionalNudge'), FOLLOW_UP_OPTIONS)}
      </div>
    );
  } else if (view.kind === 'ai_answering') {
    content = (
      <div className="flex flex-col gap-4">
        <Card size="sm">
          <CardContent className="flex items-start gap-2.5 pt-3">
            <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <p className="text-xs leading-relaxed text-muted-foreground">{t('aiAnswering')}</p>
          </CardContent>
        </Card>
        {renderOptionList(t('followUpHeading'), t('optionalNudge'), FOLLOW_UP_OPTIONS)}
      </div>
    );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        <p className="line-clamp-2 text-xs text-muted-foreground">
          {t('respondingTo', { message: view.latestClient.text })}
        </p>
        {renderOptionList(t('suggestedHeading'), null, REPLY_OPTIONS)}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{t('title')}</h3>
          <Badge variant="neutral">{t('demoBadge')}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">{t('disclaimer')}</p>
      </div>
      {content}
    </div>
  );
}
