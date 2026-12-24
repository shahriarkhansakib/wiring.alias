'use client';

import {
  type CallToAction,
  CallToActionSchema,
  type CampaignDto,
  type CreativeBoardResponse,
  type CreativeItemDto,
  type CreativeSetDto,
  type CreativeTextAlign,
  CreativeTextAlignSchema,
  type Organisation,
} from '@alias/contracts';
import { Images } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { StaffReviewActions } from '@/app/(admin)/admin/_components/staff-review-actions';
import { ApprovalStatusBadge } from '@/components/approval-status-badge';
import { CreativePreview } from '@/components/creative-preview';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  answeredCreativeChangeRequest,
  approveCreativeSet,
  CreativesApiError,
  fetchCreativeBoard,
  fetchCreativeSets,
  generateCreativeSet,
  internalApproveCreativeSet,
  isCreativeSetInternallyApproved,
  latestCreativeSet,
  orderCreativeSetsNewestFirst,
  regenerateCreativeItem,
  updateCreativeItem,
} from '@/lib/creatives-api';
import { ApiCreativeBoard } from './api-creative-board';
import { CreativeImageUpload } from './creative-image-upload';

const APPROVED_PLAN_STAGES = new Set(['creatives', 'publishing', 'live', 'results']);

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; sets: CreativeSetDto[]; board: CreativeBoardResponse };

function EditApiCreativeDialog({
  organisationId,
  campaignId,
  setId,
  creative,
  onUpdated,
}: {
  organisationId: string;
  campaignId: string;
  setId: string;
  creative: CreativeItemDto;
  onUpdated: (updated: CreativeSetDto) => void;
}) {
  const t = useTranslations('adminStudio');
  const uploadT = useTranslations('creativeUpload');
  const tPreview = useTranslations('creativePreview');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [headline, setHeadline] = useState(creative.headline);
  const [primaryText, setPrimaryText] = useState(creative.primaryText);
  const [callToAction, setCallToAction] = useState<CallToAction>(creative.callToAction);
  const [textAlign, setTextAlign] = useState<CreativeTextAlign>(creative.textAlign);
  const [scrim, setScrim] = useState(creative.scrim);
  const [imageSrc, setImageSrc] = useState(creative.imageSrc);
  const [imageAlt, setImageAlt] = useState(creative.imageAlt);
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setHeadline(creative.headline);
      setPrimaryText(creative.primaryText);
      setCallToAction(creative.callToAction);
      setTextAlign(creative.textAlign);
      setScrim(creative.scrim);
      setImageSrc(creative.imageSrc);
      setImageAlt(creative.imageAlt);
      setUploadingImage(false);
      setValidationError(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (uploadingImage) return;
    if (!headline.trim() || !primaryText.trim()) {
      setValidationError(t('blankError'));
      return;
    }
    if (!imageAlt.trim()) {
      setValidationError(uploadT('altRequiredError'));
      return;
    }
    setSaving(true);
    setValidationError(null);
    try {
      const res = await updateCreativeItem(organisationId, campaignId, setId, creative.id, {
        headline: headline.trim(),
        primaryText: primaryText.trim(),
        callToAction,
        textAlign,
        scrim,
        imageSrc,
        imageAlt: imageAlt.trim(),
      });
      onUpdated(res.creativeSet);
      toast.success(t('saved'));
      setOpen(false);
    } catch {
      toast.error(t('saveError'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {t('editButton')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('editTitle')}</DialogTitle>
          <DialogDescription>
            {t('editDescription', { placement: creative.placement })}
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4"
        >
          <CreativeImageUpload
            organisationId={organisationId}
            value={imageSrc}
            onChange={(nextUrl) => {
              setImageSrc(nextUrl);
              // Clear old alt text when a new image is uploaded so it must describe the new image.
              if (nextUrl !== imageSrc) {
                setImageAlt('');
              }
              setValidationError(null);
            }}
            onUploadingChange={setUploadingImage}
            altText={imageAlt}
            onAltTextChange={(nextAlt) => {
              setImageAlt(nextAlt);
              if (nextAlt.trim()) setValidationError(null);
            }}
            showAltInput
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-headline`}>{t('headlineLabel')}</Label>
            <Input
              id={`${formId}-headline`}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-primary`}>{t('primaryTextLabel')}</Label>
            <Textarea
              id={`${formId}-primary`}
              rows={3}
              value={primaryText}
              onChange={(e) => setPrimaryText(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-cta`}>{t('callToActionLabel')}</Label>
              <Select
                value={callToAction}
                onValueChange={(v) => setCallToAction(v as CallToAction)}
              >
                <SelectTrigger id={`${formId}-cta`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CallToActionSchema.options.map((option) => (
                    <SelectItem key={option} value={option}>
                      {tPreview('callToAction', { action: option })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-align`}>{t('textAlignLabel')}</Label>
              <Select value={textAlign} onValueChange={(v) => setTextAlign(v as CreativeTextAlign)}>
                <SelectTrigger id={`${formId}-align`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CreativeTextAlignSchema.options.map((option) => (
                    <SelectItem key={option} value={option}>
                      {t(`textAlign.${option}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div className="flex flex-col gap-0.5">
              <Label htmlFor={`${formId}-scrim`}>{t('scrimLabel')}</Label>
              <p className="text-xs text-muted-foreground">{t('scrimDescription')}</p>
            </div>
            <Switch id={`${formId}-scrim`} checked={scrim} onCheckedChange={setScrim} />
          </div>
          {validationError ? (
            <p role="alert" className="text-sm text-destructive">
              {validationError}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={saving || uploadingImage}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form={formId} loading={saving} disabled={uploadingImage}>
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Real API-backed Creatives step inside `/admin/campaign` 4-step workspace:
 * renders the staff creative board (Product, Background, Final Ad, Ad projects, Ad ideas) plus
 * versioned creative sets with generate, edit copy & style, regenerate, internal approval, and
 * send-to-client actions. Zero demo data or `localStorage`.
 */
export function AdminCampaignCreativesStep({
  organisation,
  campaign,
  onApproved,
}: {
  organisation: Organisation;
  campaign: CampaignDto;
  onApproved?: () => Promise<void> | void;
}) {
  const t = useTranslations('adminCampaignWorkspace');
  const studioT = useTranslations('adminStudio');
  const blockedReasonId = useId();
  const canGenerate = APPROVED_PLAN_STAGES.has(campaign.stage);

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [generating, setGenerating] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const reqRef = useRef(0);

  const loadAll = useCallback(
    async (silent = false) => {
      const reqId = ++reqRef.current;
      if (!silent) setState({ status: 'loading' });
      try {
        const [setsRes, board] = await Promise.all([
          fetchCreativeSets(organisation.id, campaign.id),
          fetchCreativeBoard(organisation.id),
        ]);
        if (reqId !== reqRef.current) return;
        setState({ status: 'ready', sets: setsRes.items, board });
      } catch {
        if (reqId !== reqRef.current) return;
        setState({ status: 'error' });
      }
    },
    [organisation.id, campaign.id],
  );

  useEffect(() => {
    void loadAll(false);
    return () => {
      reqRef.current += 1;
    };
  }, [loadAll]);

  function replaceSet(updated: CreativeSetDto) {
    setState((prev) => {
      if (prev.status !== 'ready') return prev;
      const exists = prev.sets.some((item) => item.id === updated.id);
      const nextSets = exists
        ? prev.sets.map((item) => (item.id === updated.id ? updated : item))
        : [...prev.sets, updated];
      return { ...prev, sets: nextSets };
    });
  }

  async function handleGenerate() {
    if (generating || !canGenerate) return;
    setGenerating(true);
    try {
      const res = await generateCreativeSet(organisation.id, campaign.id);
      replaceSet(res.creativeSet);
      toast.success(studioT('generated', { version: res.creativeSet.version }));
    } catch (error) {
      if (error instanceof CreativesApiError && error.status === 409) {
        toast.error(t('workspace.creatives.generateConflict'));
        await loadAll(true);
      } else {
        toast.error(studioT('generateError'));
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleRegenerate(setId: string, creativeId: string) {
    setRegeneratingId(creativeId);
    try {
      const res = await regenerateCreativeItem(organisation.id, campaign.id, setId, creativeId);
      replaceSet(res.creativeSet);
      toast.success(studioT('regenerated'));
    } catch {
      toast.error(studioT('regenerateError'));
    } finally {
      setRegeneratingId(null);
    }
  }

  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'error') {
    return <ErrorState message={studioT('loadError')} onRetry={() => void loadAll(false)} />;
  }

  const latest = latestCreativeSet(state.sets);
  const olderSets = orderCreativeSetsNewestFirst(state.sets).slice(1);
  const answeredComment = latest ? answeredCreativeChangeRequest(state.sets, latest) : null;

  return (
    <div className="flex flex-col gap-6">
      <ApiCreativeBoard
        organisationId={organisation.id}
        board={state.board}
        onBoardChange={(next) =>
          setState((prev) => (prev.status === 'ready' ? { ...prev, board: next } : prev))
        }
        fallbackCreative={latest?.creatives[0] ?? null}
      />

      {latest ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle>
                <h2>{studioT('setTitle', { version: latest.version })}</h2>
              </CardTitle>
              <ApprovalStatusBadge status={latest.status} />
            </div>
            <CardDescription>
              {answeredComment
                ? t('workspace.creativesAnswering', { comment: answeredComment })
                : organisation.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <ul
              aria-label={studioT('creativesLabel', { version: latest.version })}
              className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
              {latest.creatives.map((creative) => (
                <li key={creative.id} className="flex flex-col gap-2">
                  <CreativePreview creative={creative} />
                  {latest.status === 'staff_review' ? (
                    <div className="flex flex-col gap-2">
                      <EditApiCreativeDialog
                        organisationId={organisation.id}
                        campaignId={campaign.id}
                        setId={latest.id}
                        creative={creative}
                        onUpdated={replaceSet}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={regeneratingId === creative.id}
                        onClick={() => void handleRegenerate(latest.id, creative.id)}
                      >
                        {regeneratingId === creative.id
                          ? studioT('regenerating')
                          : studioT('regenerateButton')}
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>

            {latest.status === 'staff_review' ? (
              <StaffReviewActions
                internallyApproved={isCreativeSetInternallyApproved(latest)}
                sendTitle={studioT('approveTitle')}
                sendDescription={studioT('approveDescription', {
                  client: organisation.name,
                  version: latest.version,
                })}
                sentMessage={studioT('approved')}
                sendErrorMessage={studioT('approveError')}
                onInternalApprove={async () => {
                  const res = await internalApproveCreativeSet(
                    organisation.id,
                    campaign.id,
                    latest.id,
                  );
                  replaceSet(res.creativeSet);
                }}
                onSendToClient={async () => {
                  const res = await approveCreativeSet(organisation.id, campaign.id, latest.id);
                  replaceSet(res.creativeSet);
                  await onApproved?.();
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {latest.status === 'client_review'
                  ? studioT('waitingClient')
                  : t('creativesApproved')}
              </p>
            )}

            {olderSets.length > 0 ? (
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {t('workspace.previousVersions')}
                </h3>
                <ul className="flex flex-col gap-2 text-sm">
                  {olderSets.map((set) => {
                    const comment = set.approvals.find(
                      (entry) => entry.decision === 'changes_requested',
                    )?.comment;
                    return (
                      <li
                        key={set.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {studioT('setTitle', { version: set.version })}
                          </span>
                          <ApprovalStatusBadge status={set.status} />
                        </div>
                        {comment ? (
                          <span className="text-xs text-muted-foreground">{comment}</span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          icon={Images}
          title={t('noCreativesTitle')}
          description={
            canGenerate
              ? t('workspace.creatives.emptyReadyDescription')
              : t('workspace.creatives.emptyBlockedDescription')
          }
          descriptionId={canGenerate ? undefined : blockedReasonId}
          action={
            canGenerate ? (
              <Button type="button" loading={generating} onClick={() => void handleGenerate()}>
                {generating ? studioT('generating') : studioT('generate')}
              </Button>
            ) : (
              <Button type="button" disabled aria-describedby={blockedReasonId}>
                {studioT('generate')}
              </Button>
            )
          }
        />
      )}
    </div>
  );
}
