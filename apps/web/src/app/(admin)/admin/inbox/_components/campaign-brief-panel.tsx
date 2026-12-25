'use client';

import { type ClientFacts, formatBdt } from '@alias/contracts';
import { AlertCircle, Check, CheckCircle2, MessagesSquare, Pencil, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  type ClientFactUpdateInput,
  coreRequirementsOf,
  type InboxBriefFieldKey,
  inboxBriefFieldKind,
  inboxBriefOf,
  isClientFactProvided,
  type ListFactFieldKey,
  type TextFactFieldKey,
} from '@/lib/client-facts-helpers';

type CampaignBriefPanelProps = {
  clientFacts: ClientFacts | null;
  canAsk: boolean;
  askDisabledLabel: string | null;
  askDisabledReason: string | null;
  onAskClient: (fieldLabel: string, question: string) => void;
  onUpdateFact: (input: ClientFactUpdateInput) => Promise<void>;
};

/** The saved value as the edit box expects it: a comma-separated list, or an amount in BDT. */
function editableValueOf(value: ClientFacts[InboxBriefFieldKey]): string {
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'number') return String(value / 100);
  return value ?? '';
}

/**
 * Campaign brief tab in the Inbox right panel: client-facts completion summary,
 * 6 core brief requirements, and all 20 structured fields across 9 sections with per-field
 * **Ask client** prefill actions for missing fields and inline pencil editing for every field.
 */
export function CampaignBriefPanel({
  clientFacts,
  canAsk,
  askDisabledLabel,
  askDisabledReason,
  onAskClient,
  onUpdateFact,
}: CampaignBriefPanelProps) {
  const t = useTranslations('adminInbox.brief');
  const inputId = useId();
  const errorId = useId();
  const [editingField, setEditingField] = useState<InboxBriefFieldKey | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const editInputRef = useRef<HTMLInputElement>(null);
  const editButtonRefs = useRef<Partial<Record<InboxBriefFieldKey, HTMLButtonElement | null>>>({});
  const capturedValueRefs = useRef<Partial<Record<InboxBriefFieldKey, HTMLElement | null>>>({});
  const pendingFocusSavedRef = useRef<InboxBriefFieldKey | null>(null);

  useEffect(() => {
    if (editingField) {
      editInputRef.current?.focus();
    }
  }, [editingField]);

  useEffect(() => {
    const savedField = pendingFocusSavedRef.current;
    if (!savedField || !clientFacts) return;
    if (isClientFactProvided(clientFacts[savedField])) {
      pendingFocusSavedRef.current = null;
      capturedValueRefs.current[savedField]?.focus();
    }
  }, [clientFacts]);

  if (!clientFacts) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title={t('visitorEmptyTitle')}
        description={t('visitorEmptyDescription')}
      />
    );
  }

  function startEdit(field: InboxBriefFieldKey) {
    setEditingField(field);
    setDraftValue(editableValueOf(clientFacts?.[field] ?? null));
    setValidationError(null);
  }

  function cancelEdit(field: InboxBriefFieldKey) {
    setEditingField(null);
    setDraftValue('');
    setValidationError(null);
    requestAnimationFrame(() => editButtonRefs.current[field]?.focus());
  }

  async function handleSave(event: FormEvent<HTMLFormElement>, field: InboxBriefFieldKey) {
    event.preventDefault();
    if (!clientFacts || saving) return;

    const kind = inboxBriefFieldKind(field);
    let input: ClientFactUpdateInput;

    if (kind === 'text') {
      const trimmed = draftValue.trim();
      if (trimmed.length === 0) {
        setValidationError(t('edit.errors.blankText'));
        return;
      }
      input = {
        organisationId: clientFacts.organisationId,
        kind: 'text',
        field: field as TextFactFieldKey,
        value: trimmed,
      };
    } else if (kind === 'list') {
      const items = draftValue
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      if (items.length === 0) {
        setValidationError(t('edit.errors.emptyList'));
        return;
      }
      input = {
        organisationId: clientFacts.organisationId,
        kind: 'list',
        field: field as ListFactFieldKey,
        value: items,
      };
    } else {
      const trimmed = draftValue.trim();
      if (!/^\d+(\.\d+)?$/.test(trimmed)) {
        setValidationError(t('edit.errors.invalidMoney'));
        return;
      }
      const poisha = Math.round(Number(trimmed) * 100);
      if (!Number.isFinite(poisha) || poisha < 0 || !Number.isSafeInteger(poisha)) {
        setValidationError(t('edit.errors.invalidMoney'));
        return;
      }
      input = {
        organisationId: clientFacts.organisationId,
        kind: 'money',
        field: 'totalBudget',
        value: poisha,
      };
    }

    setValidationError(null);
    setSaving(true);
    try {
      pendingFocusSavedRef.current = field;
      await onUpdateFact(input);
      setEditingField(null);
      setDraftValue('');
    } catch {
      pendingFocusSavedRef.current = null;
      setValidationError(t('edit.errors.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  const brief = inboxBriefOf(clientFacts);
  const core = coreRequirementsOf(clientFacts);

  return (
    <div className="flex flex-col gap-4">
      <Card size="sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            <h3>{t('headerEyebrow')}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {t('countProgress', { provided: brief.provided, total: brief.total })}
            </p>
            <Badge variant="neutral">{t('percent', { percent: brief.percent })}</Badge>
          </div>
          <div
            role="progressbar"
            aria-label={t('headerEyebrow')}
            aria-valuemin={0}
            aria-valuemax={brief.total}
            aria-valuenow={brief.provided}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-success transition-all"
              style={{ width: `${brief.percent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            <h3>{t('coreTitle')}</h3>
          </CardTitle>
          <Badge variant={core.missing.length === 0 ? 'success' : 'neutral'}>
            {t('coreCount', { captured: core.captured, total: core.total })}
          </Badge>
        </CardHeader>
        <CardContent>
          {core.missing.length === 0 ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0 text-success" />
              <span>{t('coreReady')}</span>
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-muted-foreground">{t('stillNeededLabel')}</p>
              <ul className="flex flex-wrap gap-1.5">
                {core.missing.map((req) => (
                  <li key={req}>
                    <Badge variant="neutral">{t(`coreRequirements.${req}`)}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {brief.sections.map((section) => (
        <Card key={section.id} size="sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              <h3>{t(`sections.${section.id}`)}</h3>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              {section.fields.map((field) => {
                const fieldLabel = t(`fields.${field.key}`);
                const editButton = (
                  <Button
                    ref={(node) => {
                      editButtonRefs.current[field.key] = node;
                    }}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('edit.editField', { field: fieldLabel })}
                    onClick={() => startEdit(field.key)}
                  >
                    <Pencil aria-hidden="true" className="size-3.5" />
                  </Button>
                );
                return (
                  <div
                    key={field.key}
                    className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0"
                  >
                    <dt className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>{fieldLabel}</span>
                      {field.captured ? (
                        <Badge variant="success">
                          <CheckCircle2 aria-hidden="true" className="size-3" />
                          <span>{t('statusCaptured')}</span>
                        </Badge>
                      ) : (
                        <Badge variant="warning">
                          <AlertCircle aria-hidden="true" className="size-3" />
                          <span>{t('statusNeedsInfo')}</span>
                        </Badge>
                      )}
                    </dt>
                    <dd
                      ref={(node) => {
                        capturedValueRefs.current[field.key] = node;
                      }}
                      tabIndex={field.captured ? -1 : undefined}
                      className="rounded-sm text-xs"
                    >
                      {editingField === field.key ? (
                        <form
                          onSubmit={(event) => void handleSave(event, field.key)}
                          className="flex flex-col gap-2"
                        >
                          <Label htmlFor={inputId} className="sr-only">
                            {t('edit.inputLabel', { field: fieldLabel })}
                          </Label>
                          <Input
                            ref={editInputRef}
                            id={inputId}
                            value={draftValue}
                            disabled={saving}
                            inputMode={
                              inboxBriefFieldKind(field.key) === 'money' ? 'decimal' : undefined
                            }
                            placeholder={t(`edit.placeholders.${inboxBriefFieldKind(field.key)}`, {
                              field: fieldLabel,
                            })}
                            aria-invalid={validationError !== null}
                            aria-describedby={validationError ? errorId : undefined}
                            onChange={(event) => {
                              setDraftValue(event.target.value);
                              if (validationError) setValidationError(null);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Escape') {
                                event.preventDefault();
                                cancelEdit(field.key);
                              }
                            }}
                            className="h-8 text-xs"
                          />
                          {validationError ? (
                            <p id={errorId} role="alert" className="text-xs text-destructive">
                              {validationError}
                            </p>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-2">
                            <Button type="submit" variant="secondary" size="sm" loading={saving}>
                              <Check aria-hidden="true" className="size-3.5" />
                              <span>{t('edit.save')}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={saving}
                              onClick={() => cancelEdit(field.key)}
                            >
                              <X aria-hidden="true" className="size-3.5" />
                              <span>{t('edit.cancel')}</span>
                            </Button>
                          </div>
                        </form>
                      ) : field.captured ? (
                        <div className="flex items-start justify-between gap-2">
                          {Array.isArray(field.value) ? (
                            <ul className="flex flex-wrap gap-1">
                              {field.value.map((item) => (
                                <li key={item}>
                                  <Badge variant="neutral">{item}</Badge>
                                </li>
                              ))}
                            </ul>
                          ) : field.key === 'totalBudget' && typeof field.value === 'number' ? (
                            <span className="font-medium text-foreground">
                              {formatBdt(field.value)}
                            </span>
                          ) : (
                            <span className="min-w-0 font-medium break-words text-foreground">
                              {field.value}
                            </span>
                          )}
                          {editButton}
                        </div>
                      ) : (
                        <div className="flex flex-col items-start gap-2">
                          <p className="italic text-muted-foreground">{t('missingHint')}</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!canAsk}
                              aria-label={
                                canAsk ? t('askClientAbout', { field: fieldLabel }) : undefined
                              }
                              title={askDisabledReason ?? undefined}
                              onClick={() => onAskClient(fieldLabel, t(`questions.${field.key}`))}
                            >
                              {canAsk ? t('askClient') : (askDisabledLabel ?? t('takeOverToAsk'))}
                            </Button>
                            {editButton}
                          </div>
                        </div>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
