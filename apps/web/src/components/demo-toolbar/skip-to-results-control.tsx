'use client';

import { FastForward } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { countCampaignsAwaitingResults, skipToResults } from '@/lib/data/campaigns';
import { useDemoQuery } from '@/lib/data/use-demo-query';

/**
 * **Skip to results**: simulated time jumps 14 days, so every live campaign still waiting reports
 * its results and the insights come in. A demo tool, not product (D10): no screen can make two
 * weeks pass. Disabled while no live campaign is waiting.
 */
export function SkipToResultsControl() {
  const t = useTranslations('demoToolbar');
  const hintId = useId();
  const waiting = useDemoQuery(countCampaignsAwaitingResults, []);
  const [skipping, setSkipping] = useState(false);
  const canSkip = waiting.status === 'success' && waiting.data > 0;

  async function skip() {
    setSkipping(true);
    try {
      await skipToResults();
      toast.success(t('skipDone'));
    } catch {
      toast.error(t('skipFailed'));
    } finally {
      setSkipping(false);
    }
  }

  return (
    <div className="flex items-center">
      <Button
        variant="outline"
        size="sm"
        className="bg-background"
        disabled={!canSkip}
        loading={skipping}
        aria-describedby={hintId}
        onClick={skip}
      >
        <FastForward aria-hidden="true" />
        {t('skip')}
      </Button>
      <span id={hintId} className="sr-only">
        {t('skipHint')}
      </span>
    </div>
  );
}
