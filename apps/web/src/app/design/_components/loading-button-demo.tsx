'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

/**
 * A loading Button with a click counter: focus it and press Enter or click, and the count stays
 * at 0, because a loading button ignores clicks but keeps focus.
 */
export function LoadingButtonDemo() {
  const t = useTranslations('design.buttons.focusDemo');
  const [clicks, setClicks] = useState(0);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xs text-muted-foreground">{t('label')}</span>
      <Button loading onClick={() => setClicks((count) => count + 1)}>
        {t('button')}
      </Button>
      <span className="text-xs text-muted-foreground" data-testid="loading-button-clicks">
        {t('clicks', { count: clicks })}
      </span>
    </div>
  );
}
