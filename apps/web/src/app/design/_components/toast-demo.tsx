'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/** A button that shows a sample toast (toasts need a click handler, so this is a client part). */
export function ToastDemo() {
  const t = useTranslations('design.overlays');
  return (
    <Button variant="outline" onClick={() => toast.success(t('toastMessage'))}>
      {t('toastTrigger')}
    </Button>
  );
}
