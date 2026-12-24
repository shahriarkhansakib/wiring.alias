'use client';

import {
  type BoardAssetDto,
  type BoardAssetKind,
  type BoardAssetTag,
  BoardAssetTagSchema,
  type BoardFolderDto,
  type BoardIdeaDto,
  type CreativeBoardResponse,
  type CreativeItemDto,
  type FolderAssetInput,
  type FolderTextFileInput,
} from '@alias/contracts';
import {
  Check,
  FileText,
  Folder,
  GripVertical,
  ImageIcon,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { CreativePreview } from '@/components/creative-preview';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import {
  createBoardAsset,
  createBoardFolder,
  createBoardIdea,
  deleteBoardAsset,
  deleteBoardFolder,
  deleteBoardIdea,
  renameBoardFolder,
  reorderBoardFolders,
  reorderBoardIdeas,
  saveBoardFolderContents,
  selectFinalIdea,
  updateBoardIdea,
} from '@/lib/creatives-api';
import { cn } from '@/lib/utils';
import { CreativeImageUpload, type UploadedCreativeAsset } from './creative-image-upload';

const VISIBLE_ROW_LIMIT = 3;

function reorderIds(ids: readonly string[], fromId: string, toId: string): string[] {
  const fromIndex = ids.indexOf(fromId);
  const toIndex = ids.indexOf(toId);
  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) next.splice(toIndex, 0, moved);
  return next;
}

function AddAssetDialog({
  organisationId,
  kind,
  onAdd,
}: {
  organisationId: string;
  kind: BoardAssetKind;
  onAdd: (input: { label: string; imageSrc: string; tag: BoardAssetTag }) => Promise<void>;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [imageSrc, setImageSrc] = useState('');
  const [tag, setTag] = useState<BoardAssetTag>('added_by_us');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setLabel('');
      setImageSrc('');
      setTag('added_by_us');
      setError(null);
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (uploading) return;
    if (!label.trim()) {
      setError(t('assetBlankError'));
      return;
    }
    if (!imageSrc) {
      setError(t('assetImageRequired'));
      return;
    }
    setSaving(true);
    try {
      await onAdd({ label: label.trim(), imageSrc, tag });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Plus className="size-3.5" />
          {t('addAsset')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {kind === 'product' ? t('addProductTitle') : t('addBackgroundTitle')}
          </DialogTitle>
          <DialogDescription>{t('addAssetDescription')}</DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-label`}>{t('assetLabel')}</Label>
            <Input
              id={`${formId}-label`}
              placeholder={t('assetLabelPlaceholder')}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              aria-invalid={error ? 'true' : undefined}
            />
          </div>
          <CreativeImageUpload
            organisationId={organisationId}
            value={imageSrc}
            onChange={(url) => {
              setImageSrc(url);
              setError(null);
            }}
            onUploadingChange={setUploading}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-tag`}>{t('assetTagLabel')}</Label>
            <Select value={tag} onValueChange={(v) => setTag(v as BoardAssetTag)}>
              <SelectTrigger id={`${formId}-tag`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BoardAssetTagSchema.options.map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(`tags.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={saving || uploading}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form={formId} loading={saving} disabled={uploading}>
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImagePreviewDialog({
  asset,
  open,
  onOpenChange,
}: {
  asset: { label: string; imageSrc: string; tag: BoardAssetTag } | null;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  if (!asset) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{asset.label}</DialogTitle>
          <DialogDescription>
            <Badge variant="neutral">{t(`tags.${asset.tag}`)}</Badge>
          </DialogDescription>
        </DialogHeader>
        <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-border bg-muted">
          <Image src={asset.imageSrc} alt={asset.label} fill unoptimized className="object-cover" />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t('close')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FolderAssetPickerDialog({
  organisationId,
  kind,
  onAddMany,
}: {
  organisationId: string;
  kind: BoardAssetKind;
  onAddMany: (items: FolderAssetInput[]) => void;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const [open, setOpen] = useState(false);
  const [uploaded, setUploaded] = useState<UploadedCreativeAsset[]>([]);
  const [selectedSrcs, setSelectedSrcs] = useState<string[]>([]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setUploaded([]);
      setSelectedSrcs([]);
    }
  }

  function toggleImage(imageSrc: string) {
    setSelectedSrcs((prev) =>
      prev.includes(imageSrc) ? prev.filter((src) => src !== imageSrc) : [...prev, imageSrc],
    );
  }

  function handleUploadedMany(assets: UploadedCreativeAsset[]) {
    setUploaded((prev) => [...prev, ...assets]);
    setSelectedSrcs((prev) => [...prev, ...assets.map((item) => item.url)]);
  }

  function handleAddSelected() {
    const picked = uploaded
      .filter((asset) => selectedSrcs.includes(asset.url))
      .map((asset) => ({
        label: asset.label,
        imageSrc: asset.url,
        tag: 'added_by_us' as const,
      }));
    if (picked.length === 0) return;
    onAddMany(picked);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Plus className="size-3.5" />
          {t('addAsset')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {kind === 'product' ? t('pickProductTitle') : t('pickBackgroundTitle')}
          </DialogTitle>
          <DialogDescription>{t('pickImagesDescription')}</DialogDescription>
        </DialogHeader>
        <CreativeImageUpload
          organisationId={organisationId}
          multiple
          onUploadedMany={handleUploadedMany}
        />
        {uploaded.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {uploaded.map((asset) => {
              const isSelected = selectedSrcs.includes(asset.url);
              return (
                <button
                  key={asset.url}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={t('selectImage', { name: asset.label })}
                  onClick={() => toggleImage(asset.url)}
                  className={cn(
                    'group relative flex flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors',
                    isSelected
                      ? 'border-primary bg-muted/40'
                      : 'border-border bg-muted/10 hover:bg-muted/30',
                  )}
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-md bg-muted">
                    <Image
                      src={asset.url}
                      alt={asset.label}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                    {isSelected ? (
                      <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                        <Check aria-hidden="true" className="size-3" />
                      </span>
                    ) : null}
                  </div>
                  <span className="truncate text-xs font-medium">{asset.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="button" disabled={selectedSrcs.length === 0} onClick={handleAddSelected}>
            {t('addSelectedImages', { count: selectedSrcs.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IdeaFormDialog({
  mode,
  idea,
  products,
  backgrounds,
  trigger,
  onSave,
}: {
  mode: 'add' | 'edit';
  idea?: BoardIdeaDto;
  products: readonly BoardAssetDto[];
  backgrounds: readonly BoardAssetDto[];
  trigger: React.ReactNode;
  onSave: (input: {
    name: string;
    productAssetId: string;
    backgroundAssetId: string;
    description: string;
  }) => Promise<void>;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(idea?.name ?? '');
  const [productAssetId, setProductAssetId] = useState(
    idea?.productAssetId ?? products[0]?.id ?? '',
  );
  const [backgroundAssetId, setBackgroundAssetId] = useState(
    idea?.backgroundAssetId ?? backgrounds[0]?.id ?? '',
  );
  const [description, setDescription] = useState(idea?.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setName(idea?.name ?? '');
      setProductAssetId(idea?.productAssetId ?? products[0]?.id ?? '');
      setBackgroundAssetId(idea?.backgroundAssetId ?? backgrounds[0]?.id ?? '');
      setDescription(idea?.description ?? '');
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t('projectBlankError'));
      return;
    }
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        productAssetId,
        backgroundAssetId,
        description: description.trim(),
      });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'add' ? t('addProjectTitle') : t('editProjectTitle')}</DialogTitle>
          <DialogDescription>
            {mode === 'add' ? t('addProjectDescription') : t('editProjectDescription')}
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-name`}>{t('projectNameLabel')}</Label>
            <Input
              id={`${formId}-name`}
              placeholder={t('projectNamePlaceholder')}
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={error ? 'true' : undefined}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-product`}>{t('projectProductLabel')}</Label>
            <Select value={productAssetId} onValueChange={setProductAssetId}>
              <SelectTrigger id={`${formId}-product`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {products.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-background`}>{t('projectBackgroundLabel')}</Label>
            <Select value={backgroundAssetId} onValueChange={setBackgroundAssetId}>
              <SelectTrigger id={`${formId}-background`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {backgrounds.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-description`}>{t('projectDescriptionLabel')}</Label>
            <Textarea
              id={`${formId}-description`}
              rows={3}
              placeholder={t('projectDescriptionPlaceholder')}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={saving}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form={formId} loading={saving}>
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FolderFormDialog({
  mode,
  folder,
  trigger,
  onSave,
}: {
  mode: 'add' | 'rename';
  folder?: BoardFolderDto;
  trigger: React.ReactNode;
  onSave: (name: string) => Promise<void>;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(folder?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setName(folder?.name ?? '');
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t('folderBlankError'));
      return;
    }
    setSaving(true);
    try {
      await onSave(name.trim());
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'add' ? t('addFolderTitle') : t('renameFolderTitle')}</DialogTitle>
          <DialogDescription>{t('addFolderDescription')}</DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-folder-name`}>{t('folderNameLabel')}</Label>
            <Input
              id={`${formId}-folder-name`}
              placeholder={t('folderNamePlaceholder')}
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={error ? 'true' : undefined}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={saving}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form={formId} loading={saving}>
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type DraftFolderAsset = FolderAssetInput & { key: string };
type DraftTextFile = FolderTextFileInput & { key: string };

let draftKeySeq = 0;
function nextDraftKey(prefix: string): string {
  draftKeySeq += 1;
  return `${prefix}-${draftKeySeq}`;
}

function FolderWindowDialog({
  organisationId,
  folder,
  open,
  onOpenChange,
  onPreview,
  onSave,
}: {
  organisationId: string;
  folder: BoardFolderDto | null;
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onPreview: (asset: { label: string; imageSrc: string; tag: BoardAssetTag }) => void;
  onSave: (input: {
    folderId: string;
    products: FolderAssetInput[];
    backgrounds: FolderAssetInput[];
    textFiles: FolderTextFileInput[];
  }) => Promise<void>;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [prevFolderKey, setPrevFolderKey] = useState<string | null>(null);
  const [products, setProducts] = useState<DraftFolderAsset[]>([]);
  const [backgrounds, setBackgrounds] = useState<DraftFolderAsset[]>([]);
  const [textFiles, setTextFiles] = useState<DraftTextFile[]>([]);
  const [textName, setTextName] = useState('');
  const [textContent, setTextContent] = useState('');
  const [textError, setTextError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const currentKey = open && folder ? folder.id : null;
  if (currentKey !== prevFolderKey) {
    setPrevFolderKey(currentKey);
    if (open && folder) {
      setProducts(
        folder.products.map(({ id, label, imageSrc, tag }) => ({ key: id, label, imageSrc, tag })),
      );
      setBackgrounds(
        folder.backgrounds.map(({ id, label, imageSrc, tag }) => ({
          key: id,
          label,
          imageSrc,
          tag,
        })),
      );
      setTextFiles(folder.textFiles.map(({ id, name, content }) => ({ key: id, name, content })));
      setTextName('');
      setTextContent('');
      setTextError(null);
    }
  }

  if (!folder) return null;

  function handleAddTextFile() {
    if (!textName.trim()) {
      setTextError(t('textFileBlankError'));
      return;
    }
    setTextFiles((prev) => [
      ...prev,
      { key: nextDraftKey('txt'), name: textName.trim(), content: textContent },
    ]);
    setTextName('');
    setTextContent('');
    setTextError(null);
  }

  async function handleSaveFolder() {
    if (!folder) return;
    setSaving(true);
    try {
      await onSave({
        folderId: folder.id,
        products: products.map(({ label, imageSrc, tag }) => ({ label, imageSrc, tag })),
        backgrounds: backgrounds.map(({ label, imageSrc, tag }) => ({ label, imageSrc, tag })),
        textFiles: textFiles.map(({ name, content }) => ({ name, content })),
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  function renderFolderAssets(
    kind: BoardAssetKind,
    title: string,
    items: readonly DraftFolderAsset[],
  ) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">{title}</h4>
          <FolderAssetPickerDialog
            organisationId={organisationId}
            kind={kind}
            onAddMany={(picked) => {
              const stamped = picked.map((item) => ({ ...item, key: nextDraftKey(kind) }));
              if (kind === 'product') {
                setProducts((prev) => [...prev, ...stamped]);
              } else {
                setBackgrounds((prev) => [...prev, ...stamped]);
              }
            }}
          />
        </div>
        {items.length > 0 ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {items.map((item) => (
              <li
                key={item.key}
                className="flex flex-col gap-1.5 rounded-md border border-border bg-muted/20 p-2"
              >
                <button
                  type="button"
                  aria-label={t('previewImage', { name: item.label })}
                  onClick={() => onPreview(item)}
                  className="relative aspect-square w-full cursor-zoom-in overflow-hidden rounded bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Image
                    src={item.imageSrc}
                    alt={item.label}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </button>
                <div className="flex items-center justify-between gap-1">
                  <p className="min-w-0 truncate text-xs font-medium">{item.label}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 shrink-0"
                    aria-label={t('deleteAsset', { name: item.label })}
                    onClick={() =>
                      kind === 'product'
                        ? setProducts((prev) => prev.filter((entry) => entry.key !== item.key))
                        : setBackgrounds((prev) => prev.filter((entry) => entry.key !== item.key))
                    }
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </Button>
                </div>
                <Badge variant="neutral" className="max-w-full truncate">
                  {t(`tags.${item.tag}`)}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t('emptyAssets')}</p>
        )}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Folder aria-hidden="true" className="size-4 text-primary" />
            {folder.name}
          </DialogTitle>
          <DialogDescription>{t('folderWindowDescription')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {renderFolderAssets('product', t('productTitle'), products)}
          {renderFolderAssets('background', t('backgroundTitle'), backgrounds)}
          <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
            <h4 className="text-sm font-semibold">{t('textFilesTitle')}</h4>
            {textFiles.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {textFiles.map((file) => (
                  <li
                    key={file.key}
                    className="flex items-start justify-between gap-2 rounded-md border border-border bg-muted/20 p-2.5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <FileText
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">{file.name}</p>
                        {file.content ? (
                          <p className="mt-0.5 whitespace-pre-wrap text-xs text-muted-foreground">
                            {file.content}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0"
                      aria-label={t('deleteTextFile', { name: file.name })}
                      onClick={() =>
                        setTextFiles((prev) => prev.filter((entry) => entry.key !== file.key))
                      }
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">{t('emptyTextFiles')}</p>
            )}
            <div className="flex flex-col gap-2 rounded-md border border-dashed border-border p-2.5">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`${formId}-text-name`} className="text-xs">
                  {t('textFileNameLabel')}
                </Label>
                <Input
                  id={`${formId}-text-name`}
                  placeholder={t('textFileNamePlaceholder')}
                  value={textName}
                  onChange={(event) => setTextName(event.target.value)}
                  aria-invalid={textError ? 'true' : undefined}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`${formId}-text-content`} className="text-xs">
                  {t('textFileContentLabel')}
                </Label>
                <Textarea
                  id={`${formId}-text-content`}
                  rows={2}
                  placeholder={t('textFileContentPlaceholder')}
                  value={textContent}
                  onChange={(event) => setTextContent(event.target.value)}
                />
              </div>
              {textError ? (
                <p role="alert" className="text-xs text-destructive">
                  {textError}
                </p>
              ) : null}
              <div className="flex justify-end">
                <Button type="button" variant="outline" size="sm" onClick={handleAddTextFile}>
                  <Plus className="size-3.5" />
                  {t('addTextFile')}
                </Button>
              </div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={saving}>
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="button" loading={saving} onClick={() => void handleSaveFolder()}>
            {t('saveProject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Real API-backed CreativeBoard for `/admin/campaign` step `Creatives`.
 * Starts completely blank on fresh organisations and persists every mutation via `/api/v1/organisations/{id}/creative-board*`.
 */
export function ApiCreativeBoard({
  organisationId,
  board,
  onBoardChange,
  fallbackCreative,
}: {
  organisationId: string;
  board: CreativeBoardResponse;
  onBoardChange: (next: CreativeBoardResponse) => void;
  fallbackCreative: CreativeItemDto | null;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const [draggedIdeaId, setDraggedIdeaId] = useState<string | null>(null);
  const [draggedFolderId, setDraggedFolderId] = useState<string | null>(null);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<{
    label: string;
    imageSrc: string;
    tag: BoardAssetTag;
  } | null>(null);
  const [showAllFolders, setShowAllFolders] = useState(false);
  const [showAllIdeas, setShowAllIdeas] = useState(false);

  const openFolder = board.folders.find((folder) => folder.id === openFolderId) ?? null;
  const selectedIdea = board.ideas.find((idea) => idea.id === board.selectedIdeaId) ?? null;
  const selectedProduct = selectedIdea
    ? (board.products.find((p) => p.id === selectedIdea.productAssetId) ?? null)
    : null;
  const selectedBackground = selectedIdea
    ? (board.backgrounds.find((b) => b.id === selectedIdea.backgroundAssetId) ?? null)
    : null;

  const visibleFolders = showAllFolders ? board.folders : board.folders.slice(0, VISIBLE_ROW_LIMIT);
  const hiddenFoldersCount = Math.max(0, board.folders.length - VISIBLE_ROW_LIMIT);
  const visibleIdeas = showAllIdeas ? board.ideas : board.ideas.slice(0, VISIBLE_ROW_LIMIT);
  const hiddenIdeasCount = Math.max(0, board.ideas.length - VISIBLE_ROW_LIMIT);

  async function runBoardAction(action: () => Promise<CreativeBoardResponse>) {
    try {
      onBoardChange(await action());
    } catch {
      toast.error(t('saveError'));
    }
  }

  function renderAssetBox(kind: BoardAssetKind, title: string, items: readonly BoardAssetDto[]) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="text-base">
            <h3>{title}</h3>
          </CardTitle>
          <AddAssetDialog
            organisationId={organisationId}
            kind={kind}
            onAdd={(input) =>
              runBoardAction(() => createBoardAsset(organisationId, { kind, ...input }))
            }
          />
        </CardHeader>
        <CardContent>
          {items.length > 0 ? (
            <ul className="grid grid-cols-2 gap-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-2"
                >
                  <button
                    type="button"
                    aria-label={t('previewImage', { name: item.label })}
                    onClick={() => setPreviewAsset(item)}
                    className="relative aspect-square w-full cursor-zoom-in overflow-hidden rounded-md bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Image
                      src={item.imageSrc}
                      alt={item.label}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </button>
                  <div className="flex items-center justify-between gap-1">
                    <p className="min-w-0 truncate text-xs font-medium">{item.label}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0"
                      aria-label={t('deleteAsset', { name: item.label })}
                      onClick={() =>
                        void runBoardAction(() => deleteBoardAsset(organisationId, item.id))
                      }
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </Button>
                  </div>
                  <Badge variant="neutral" className="max-w-full truncate">
                    {t(`tags.${item.tag}`)}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">{t('emptyAssets')}</p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-label={t('boxesLabel')} className="grid gap-4 lg:grid-cols-3">
        {renderAssetBox('product', t('productTitle'), board.products)}
        {renderAssetBox('background', t('backgroundTitle'), board.backgrounds)}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              <h3>{t('finalAdTitle')}</h3>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {selectedIdea && selectedProduct && selectedBackground ? (
              <div className="flex flex-col gap-3">
                <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-border bg-muted">
                  <Image
                    src={selectedBackground.imageSrc}
                    alt={selectedBackground.label}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-background/85 via-background/20 to-transparent" />
                  <div className="absolute inset-x-3 bottom-3 flex items-end gap-3">
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-md border border-border bg-card shadow-sm">
                      <Image
                        src={selectedProduct.imageSrc}
                        alt={selectedProduct.label}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {selectedIdea.name}
                      </p>
                      {selectedIdea.description ? (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {selectedIdea.description}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('productTitle')}: {selectedProduct.label} · {t('backgroundTitle')}:{' '}
                  {selectedBackground.label}
                </p>
              </div>
            ) : fallbackCreative ? (
              <CreativePreview creative={fallbackCreative} />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
                <ImageIcon aria-hidden="true" className="size-6" />
                <p className="text-xs">{t('finalAdEmpty')}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section aria-label={t('foldersTitle')} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold">{t('foldersTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('foldersHint')}</p>
          </div>
          {board.folders.length > VISIBLE_ROW_LIMIT ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAllFolders((prev) => !prev)}
            >
              {showAllFolders ? t('showLess') : t('showMore', { count: hiddenFoldersCount })}
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-stretch gap-3">
          {visibleFolders.map((folder) => (
            <Card
              key={folder.id}
              size="sm"
              draggable
              data-folder-id={folder.id}
              onDragStart={() => setDraggedFolderId(folder.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (draggedFolderId && draggedFolderId !== folder.id) {
                  const ordered = reorderIds(
                    board.folders.map((f) => f.id),
                    draggedFolderId,
                    folder.id,
                  );
                  void runBoardAction(() => reorderBoardFolders(organisationId, ordered));
                }
                setDraggedFolderId(null);
              }}
              onDragEnd={() => setDraggedFolderId(null)}
              className={cn(
                'w-64 shrink-0 cursor-grab transition-colors active:cursor-grabbing',
                draggedFolderId === folder.id && 'opacity-60',
              )}
            >
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                <button
                  type="button"
                  aria-label={t('openFolder', { name: folder.name })}
                  onClick={() => setOpenFolderId(folder.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <GripVertical
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                  <Folder aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <span className="truncate text-sm font-semibold">{folder.name}</span>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <FolderFormDialog
                    mode="rename"
                    folder={folder}
                    trigger={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label={t('renameFolder', { name: folder.name })}
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                      </Button>
                    }
                    onSave={(name) =>
                      runBoardAction(() => renameBoardFolder(organisationId, folder.id, name))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t('deleteFolder', { name: folder.name })}
                    onClick={() => {
                      if (openFolderId === folder.id) setOpenFolderId(null);
                      void runBoardAction(() => deleteBoardFolder(organisationId, folder.id));
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setOpenFolderId(folder.id)}
                  className="w-full text-left hover:text-foreground"
                >
                  {t('folderStats', {
                    products: folder.products.length,
                    backgrounds: folder.backgrounds.length,
                    texts: folder.textFiles.length,
                  })}
                </button>
              </CardContent>
            </Card>
          ))}
          <FolderFormDialog
            mode="add"
            trigger={
              <Button type="button" variant="outline" className="h-auto min-h-24 shrink-0 px-5">
                <Plus className="size-4" />
                {t('addFolder')}
              </Button>
            }
            onSave={(name) => runBoardAction(() => createBoardFolder(organisationId, name))}
          />
        </div>
      </section>

      <FolderWindowDialog
        organisationId={organisationId}
        folder={openFolder}
        open={openFolder !== null}
        onOpenChange={(next) => {
          if (!next) setOpenFolderId(null);
        }}
        onPreview={setPreviewAsset}
        onSave={({ folderId, products, backgrounds, textFiles }) =>
          runBoardAction(() =>
            saveBoardFolderContents(organisationId, folderId, {
              products,
              backgrounds,
              textFiles,
            }),
          )
        }
      />

      <ImagePreviewDialog
        asset={previewAsset}
        open={previewAsset !== null}
        onOpenChange={(next) => {
          if (!next) setPreviewAsset(null);
        }}
      />

      <section aria-label={t('projectsTitle')} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold">{t('projectsTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('dragHint')}</p>
          </div>
          {board.ideas.length > VISIBLE_ROW_LIMIT ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAllIdeas((prev) => !prev)}
            >
              {showAllIdeas ? t('showLess') : t('showMore', { count: hiddenIdeasCount })}
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-stretch gap-3">
          {visibleIdeas.map((idea) => {
            const product = board.products.find((p) => p.id === idea.productAssetId);
            const background = board.backgrounds.find((b) => b.id === idea.backgroundAssetId);
            const isSelected = board.selectedIdeaId === idea.id;
            return (
              <Card
                key={idea.id}
                size="sm"
                draggable
                data-project-id={idea.id}
                onDragStart={() => setDraggedIdeaId(idea.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (draggedIdeaId && draggedIdeaId !== idea.id) {
                    const ordered = reorderIds(
                      board.ideas.map((i) => i.id),
                      draggedIdeaId,
                      idea.id,
                    );
                    void runBoardAction(() => reorderBoardIdeas(organisationId, ordered));
                  }
                  setDraggedIdeaId(null);
                }}
                onDragEnd={() => setDraggedIdeaId(null)}
                className={cn(
                  'w-64 shrink-0 cursor-grab transition-colors active:cursor-grabbing',
                  isSelected && 'border-primary bg-muted/40',
                  draggedIdeaId === idea.id && 'opacity-60',
                )}
              >
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={t('selectFinalAd', { name: idea.name })}
                    onClick={() =>
                      void runBoardAction(() => selectFinalIdea(organisationId, idea.id))
                    }
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <GripVertical
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span className="truncate text-sm font-semibold">{idea.name}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <IdeaFormDialog
                      mode="edit"
                      idea={idea}
                      products={board.products}
                      backgrounds={board.backgrounds}
                      trigger={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={t('editProject', { name: idea.name })}
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                        </Button>
                      }
                      onSave={(input) =>
                        runBoardAction(() => updateBoardIdea(organisationId, idea.id, input))
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={t('deleteProject', { name: idea.name })}
                      onClick={() =>
                        void runBoardAction(() => deleteBoardIdea(organisationId, idea.id))
                      }
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-xs text-muted-foreground">
                  {isSelected ? <Badge variant="primary">{t('selectedFinalBadge')}</Badge> : null}
                  {product ? (
                    <p className="truncate">
                      {t('productTitle')}: {product.label}
                    </p>
                  ) : null}
                  {background ? (
                    <p className="truncate">
                      {t('backgroundTitle')}: {background.label}
                    </p>
                  ) : null}
                  {idea.description ? (
                    <p className="line-clamp-2 text-foreground">{idea.description}</p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
          <IdeaFormDialog
            mode="add"
            products={board.products}
            backgrounds={board.backgrounds}
            trigger={
              <Button
                type="button"
                variant="outline"
                disabled={board.products.length === 0 || board.backgrounds.length === 0}
                className="h-auto min-h-28 shrink-0 px-5"
              >
                <Plus className="size-4" />
                {t('addProject')}
              </Button>
            }
            onSave={(input) => runBoardAction(() => createBoardIdea(organisationId, input))}
          />
        </div>
      </section>
    </div>
  );
}
