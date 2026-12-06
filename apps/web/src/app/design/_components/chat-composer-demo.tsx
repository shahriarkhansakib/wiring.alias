'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChatComposer } from '@/components/chat-composer';

/** Waits a moment, as a real send would, so the loading state on Send can be seen. */
function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** The composer's states (sending needs a handler, so this is a client part). */
export function ChatComposerDemo() {
  const t = useTranslations('design.chatComposer');

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t('defaultTitle')}</p>
        <ChatComposer
          label={t('label')}
          placeholder={t('placeholder')}
          onSend={async (text) => {
            await wait(800);
            toast.success(t('sent', { text }));
          }}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t('longTitle')}</p>
        <ChatComposer
          label={t('label')}
          placeholder={t('placeholder')}
          defaultValue={t('longDraft')}
          onSend={async (text) => {
            await wait(800);
            toast.success(t('sent', { text }));
          }}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t('disabledTitle')}</p>
        <ChatComposer
          label={t('label')}
          placeholder={t('placeholder')}
          onSend={() => {}}
          disabledReason={t('disabledReason')}
        />
      </div>
    </div>
  );
}
