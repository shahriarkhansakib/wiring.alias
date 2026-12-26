'use client';

import { useEffect, useRef } from 'react';
import { startChatRefresh } from '@/lib/chat-refresh';

/** Keeps an open chat up to date with `refresh` while `enabled` and the tab is visible. */
export function useChatRefresh(refresh: () => Promise<void>, enabled: boolean): void {
  // Always call the latest `refresh`, without restarting the timer on every render.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    if (!enabled) return;
    return startChatRefresh(() => refreshRef.current());
  }, [enabled]);
}
