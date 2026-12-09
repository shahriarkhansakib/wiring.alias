import { Hourglass, MessagesSquare } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/empty-state';
import { buttonVariants } from '@/components/ui/button-variants';

/**
 * The waiting state (Q1), shared by the brief, plan and creatives screens: while the current
 * version is not yet in `client_review`, "The Alias team is preparing this", never the draft. The
 * screen renders any earlier version below it, read-only. `description` (translated) says what is
 * being prepared.
 */
export function WaitingState({ description }: { description: string }) {
  const t = useTranslations('clientRun');
  return (
    <EmptyState
      icon={Hourglass}
      title={t('waitingTitle')}
      description={description}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/app" className={buttonVariants({ variant: 'outline' })}>
            {t('backHome')}
          </Link>
          <Link href="/app/chat" className={buttonVariants({ variant: 'outline' })}>
            {t('askInChat')}
          </Link>
        </div>
      }
    />
  );
}

/**
 * The workspace has no run yet (Kanchan Catering in the demo): nothing to review, and the chat is
 * where a run starts, so its link is the view's one primary action.
 */
export function NoRunState({ description }: { description: string }) {
  const t = useTranslations('clientRun');
  return (
    <EmptyState
      icon={MessagesSquare}
      title={t('noRunTitle')}
      description={description}
      action={
        <Link href="/app/chat" className={buttonVariants()}>
          {t('goToChat')}
        </Link>
      }
    />
  );
}
