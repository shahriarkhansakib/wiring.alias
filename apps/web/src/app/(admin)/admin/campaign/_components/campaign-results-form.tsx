'use client';

import {
  type ApiCampaignMetricsResponse,
  CAMPAIGN_RESULT_NUMBER_MAX,
  RESULTS_CHANGED_BY_OTHERS,
  RESULTS_PERIOD_OVERLAPS,
  type RecordCampaignResultsRequest,
} from '@alias/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PublishingApiError } from '@/lib/publishing-api';

type ResultsFields = {
  periodFrom: string;
  periodTo: string;
  spendBdt: string;
  impressions: string;
  clicks: string;
  messages: string;
};

const EMPTY_FIELDS: ResultsFields = {
  periodFrom: '',
  periodTo: '',
  spendBdt: '',
  impressions: '',
  clicks: '',
  messages: '',
};

function fieldsOf(result: ApiCampaignMetricsResponse): ResultsFields {
  return {
    periodFrom: result.periodFrom.slice(0, 10),
    periodTo: result.periodTo.slice(0, 10),
    spendBdt: String(result.spendPoisha / 100),
    impressions: String(result.impressions),
    clicks: String(result.clicks),
    messages: String(result.messages),
  };
}

function isWholeNumber(value: string): boolean {
  return value.trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= 0;
}

/**
 * The numbers of one reporting period. Used to record a new period and, with `result`, to correct a
 * saved one. `onSave` throws a `PublishingApiError` when the API refuses the numbers.
 */
export function CampaignResultsForm({
  result,
  disabled,
  submitLabel,
  onSave,
  onCancel,
}: {
  result?: ApiCampaignMetricsResponse;
  disabled: boolean;
  submitLabel: string;
  onSave: (input: RecordCampaignResultsRequest) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations('campaignLive');
  const formId = useId();
  const [fields, setFields] = useState<ResultsFields>(result ? fieldsOf(result) : EMPTY_FIELDS);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function messageFor(caught: unknown): string {
    if (!(caught instanceof PublishingApiError)) return t('results.saveError');
    if (caught.hasDetail(RESULTS_PERIOD_OVERLAPS)) return t('results.overlapError');
    if (caught.hasDetail(RESULTS_CHANGED_BY_OTHERS)) return t('results.changedError');
    return caught.message;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError(null);

    const from = Date.parse(fields.periodFrom);
    const to = Date.parse(fields.periodTo);
    if (Number.isNaN(from) || Number.isNaN(to) || to < from) {
      setError(t('results.invalidPeriod'));
      return;
    }
    const spend = Number(fields.spendBdt);
    if (
      fields.spendBdt.trim() === '' ||
      !Number.isFinite(spend) ||
      spend < 0 ||
      !isWholeNumber(fields.impressions) ||
      !isWholeNumber(fields.clicks) ||
      !isWholeNumber(fields.messages)
    ) {
      setError(t('results.invalidNumbers'));
      return;
    }
    const spendPoisha = Math.round(spend * 100);
    const numbers = [
      spendPoisha,
      ...[fields.impressions, fields.clicks, fields.messages].map(Number),
    ];
    if (numbers.some((value) => value > CAMPAIGN_RESULT_NUMBER_MAX)) {
      setError(t('results.numberTooLarge'));
      return;
    }
    if (Number(fields.clicks) > Number(fields.impressions)) {
      setError(t('results.clicksGtImpressions'));
      return;
    }

    setSaving(true);
    try {
      await onSave({
        periodFrom: new Date(from).toISOString(),
        periodTo: new Date(to).toISOString(),
        spendPoisha,
        impressions: Number(fields.impressions),
        clicks: Number(fields.clicks),
        messages: Number(fields.messages),
      });
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setSaving(false);
    }
  }

  function renderField(
    name: keyof ResultsFields,
    label: string,
    inputProps: { type: 'date' } | { type: 'number'; min: string; step: string },
  ) {
    const id = `${formId}-${name}`;
    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          {...inputProps}
          value={fields[name]}
          onChange={(event) => setFields((prev) => ({ ...prev, [name]: event.target.value }))}
        />
      </div>
    );
  }

  const wholeNumber = { type: 'number', min: '0', step: '1' } as const;
  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {renderField('periodFrom', t('results.periodFrom'), { type: 'date' })}
        {renderField('periodTo', t('results.periodTo'), { type: 'date' })}
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {renderField('spendBdt', t('results.spendBdt'), { type: 'number', min: '0', step: '0.01' })}
        {renderField('impressions', t('results.impressions'), wholeNumber)}
        {renderField('clicks', t('results.clicks'), wholeNumber)}
        {renderField('messages', t('results.messages'), wholeNumber)}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={disabled || saving}>
          {saving ? t('results.submitting') : submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
            {t('controls.cancel')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
