'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { ApproveDialog } from '@/app/_components/approve-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type StaffReviewActionsProps = {
  /** Whether a staff member has already signed off internally while still in `staff_review`. */
  internallyApproved: boolean;
  /** Confirmation dialog title for **Send to client**. */
  sendTitle: string;
  /** Confirmation dialog description for **Send to client**. */
  sendDescription: string;
  /** Toast shown after sending to the client. */
  sentMessage: string;
  /** Error toast if sending fails. */
  sendErrorMessage: string;
  /** Records internal staff approval (keeps `staff_review`). */
  onInternalApprove: () => Promise<void>;
  /** Transitions `staff_review → client_review` so the client can review it. */
  onSendToClient: () => Promise<void>;
};

/**
 * Two-button staff review bar:
 * 1. **Approve** — internal staff sign-off (records staff approval without releasing to the client yet).
 * 2. **Send to client** — releases the version directly to `client_review` (primary amber CTA).
 */
export function StaffReviewActions({
  internallyApproved,
  sendTitle,
  sendDescription,
  sentMessage,
  sendErrorMessage,
  onInternalApprove,
  onSendToClient,
}: StaffReviewActionsProps) {
  const t = useTranslations('staffReviewActions');
  const [approving, setApproving] = useState(false);

  async function handleInternalApprove() {
    if (approving || internallyApproved) return;
    setApproving(true);
    try {
      await onInternalApprove();
      toast.success(t('approvedToast'));
    } catch {
      toast.error(t('approveError'));
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {internallyApproved ? (
        <Badge variant="success" className="h-9 px-3 text-sm">
          <Check aria-hidden="true" className="size-4" />
          {t('approvedLabel')}
        </Badge>
      ) : (
        <Button
          type="button"
          variant="outline"
          loading={approving}
          onClick={() => void handleInternalApprove()}
        >
          <Check aria-hidden="true" className="size-4" />
          {t('approve')}
        </Button>
      )}
      <ApproveDialog
        label={t('sendToClient')}
        title={sendTitle}
        description={sendDescription}
        confirmLabel={t('sendConfirm')}
        doneMessage={sentMessage}
        errorMessage={sendErrorMessage}
        onApprove={onSendToClient}
      />
    </div>
  );
}
