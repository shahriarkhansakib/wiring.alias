'use client';

import { CREATIVE_MEDIA_MAX_BYTES } from '@alias/contracts';
import { RefreshCw, Upload } from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CreativesApiError, uploadCreativeMedia } from '@/lib/creatives-api';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function labelFromFilename(filename: string, fallback: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '').trim();
  return withoutExt.length > 0 ? withoutExt.slice(0, 120) : fallback;
}

export interface UploadedCreativeAsset {
  url: string;
  label: string;
}

/**
 * Reusable image upload control for creative sets and the staff creative board.
 * Checks MIME type and 4 MiB limit before uploading (server re-checks magic bytes and size),
 * shows real byte progress via XMLHttpRequest, displays a preview and optional alt text input,
 * and surfaces inline errors with a Retry button.
 */
export function CreativeImageUpload({
  organisationId,
  value,
  onChange,
  altText,
  onAltTextChange,
  showAltInput = false,
  multiple = false,
  onUploadedMany,
  onUploadingChange,
}: {
  organisationId: string;
  value?: string;
  onChange?: (url: string) => void;
  altText?: string;
  onAltTextChange?: (value: string) => void;
  showAltInput?: boolean;
  multiple?: boolean;
  onUploadedMany?: (assets: UploadedCreativeAsset[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const t = useTranslations('creativeUpload');
  const inputId = useId();
  const altId = useId();
  const errorId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [failedFiles, setFailedFiles] = useState<File[] | null>(null);

  function messageForError(err: unknown): string {
    if (err instanceof CreativesApiError) {
      if (err.status === 413 || err.code === 'PAYLOAD_TOO_LARGE') return t('tooLargeError');
      if (err.status === 503 || err.code === 'SERVICE_UNAVAILABLE') {
        return t('storageUnavailableError');
      }
      if (err.status === 400 && err.message) return err.message;
    }
    return t('uploadError');
  }

  async function uploadFiles(files: File[]) {
    if (files.length === 0) return;

    for (const file of files) {
      if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
        setError(t('invalidTypeError'));
        setFailedFiles(null);
        return;
      }
      if (file.size > CREATIVE_MEDIA_MAX_BYTES) {
        setError(t('tooLargeError'));
        setFailedFiles(null);
        return;
      }
    }

    setUploading(true);
    onUploadingChange?.(true);
    setProgress(0);
    setError(null);
    setFailedFiles(null);

    let nextIndex = 0;
    try {
      for (let i = 0; i < files.length; i += 1) {
        nextIndex = i;
        const file = files[i];
        if (!file) continue;
        const res = await uploadCreativeMedia(organisationId, file, (filePercent) => {
          const overall = Math.round(((i + filePercent / 100) / files.length) * 100);
          setProgress(Math.min(100, Math.max(0, overall)));
        });
        const asset: UploadedCreativeAsset = {
          url: res.media.url,
          label: labelFromFilename(file.name, t('defaultLabel')),
        };
        if (multiple) {
          onUploadedMany?.([asset]);
        } else {
          onChange?.(asset.url);
        }
      }
      setProgress(100);
    } catch (err) {
      setError(messageForError(err));
      // Keep only files that have not succeeded yet so Retry never duplicates finished uploads.
      setFailedFiles(files.slice(nextIndex));
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    if (selected.length === 0) return;
    void uploadFiles(multiple ? selected : selected.slice(0, 1));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={inputId}>{multiple ? t('multipleLabel') : t('label')}</Label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={inputId}
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple={multiple}
            disabled={uploading}
            aria-describedby={error ? errorId : undefined}
            onChange={handleFileChange}
            className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted/80"
          />
        </div>
        <p className="text-xs text-muted-foreground">{t('helper')}</p>
      </div>

      {uploading ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Upload aria-hidden="true" className="size-3.5 animate-pulse" />
            <span>{t('uploading', { percent: progress })}</span>
          </div>
          <div
            role="progressbar"
            aria-label={t('uploading', { percent: progress })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <div
          id={errorId}
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <span>{error}</span>
          {failedFiles ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => void uploadFiles(failedFiles)}
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              {t('retry')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {!multiple && value ? (
        <div className="relative h-32 w-32 overflow-hidden rounded-lg border border-border bg-muted">
          <Image
            src={value}
            alt={altText?.trim() || t('previewAlt')}
            fill
            unoptimized
            className="object-cover"
          />
        </div>
      ) : null}

      {showAltInput ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={altId}>{t('altLabel')}</Label>
          <Input
            id={altId}
            value={altText ?? ''}
            placeholder={t('altPlaceholder')}
            onChange={(event) => onAltTextChange?.(event.target.value)}
          />
        </div>
      ) : null}
    </div>
  );
}
