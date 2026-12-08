'use client';

import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { FloatingChatDrawer } from '@/components/shell/floating-chat-drawer';
import { ClientChatThread } from './client-chat-thread';

/**
 * Movable floating chat trigger and mini chat dialog for the client area (`/app/*`).
 * Hidden on `/app/chat` where the full conversation is already open.
 */
export function FloatingChat() {
  const t = useTranslations('floatingChat');
  const composerFieldRef = useRef<HTMLTextAreaElement>(null);

  return (
    <FloatingChatDrawer
      hideOnPath="/app/chat"
      title={t('title')}
      openLabel={t('open')}
      closeLabel={t('close')}
      expandHref="/app/chat"
      expandLabel={t('expand')}
      moveLeftLabel={t('moveLeft')}
      moveRightLabel={t('moveRight')}
      focusTargetRef={composerFieldRef}
    >
      <ClientChatThread
        className="min-h-0 flex-1 gap-4"
        logClassName="min-h-0 flex-1 overflow-y-auto pr-1"
        fieldRef={composerFieldRef}
      />
    </FloatingChatDrawer>
  );
}
