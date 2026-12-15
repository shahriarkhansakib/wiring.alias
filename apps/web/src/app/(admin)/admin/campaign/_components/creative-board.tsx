'use client';

import {
  type BoardAsset,
  type BoardAssetKind,
  type BoardAssetTag,
  BoardAssetTagSchema,
  type BoardFolder,
  type BoardProject,
  type BoardTextFile,
  type CreativeBoardState,
  type CreativeSet,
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
  addBoardAsset,
  addBoardProject,
  BOARD_ASSET_PRESETS,
  createBoardFolder,
  deleteBoardAsset,
  deleteBoardFolder,
  deleteBoardProject,
  getCreativeBoard,
  renameBoardFolder,
  reorderBoardFolders,
  reorderBoardProjects,
  saveBoardFolderContents,
  selectFinalProject,
  updateBoardProject,
} from '@/lib/data/creative-board';
import { cn } from '@/lib/utils';

const VISIBLE_ROW_LIMIT = 3;

function nextLocalId(prefix: string, items: readonly { id: string }[]): string {
  const taken = new Set(items.map((item) => item.id));
  let n = items.length + 1;
  while (taken.has(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}

type CreativeBoardProps = {
  organisationId: string;
  creativeSet: CreativeSet | null;
};

function AddAssetDialog({
  kind,
  onAdd,
}: {
  kind: BoardAssetKind;
  onAdd: (input: { label: string; imageSrc: string; tag: BoardAssetTag }) => void;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [imageSrc, setImageSrc] = useState(
    BOARD_ASSET_PRESETS[0]?.imageSrc ?? '/demo/board/cake-product.jpg',
  );
  const [tag, setTag] = useState<BoardAssetTag>('added_by_us');
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setLabel('');
      setImageSrc(BOARD_ASSET_PRESETS[0]?.imageSrc ?? '/demo/board/cake-product.jpg');
      setTag('added_by_us');
      setError(null);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!label.trim()) {
      setError(t('assetBlankError'));
      return;
    }
    onAdd({ label, imageSrc, tag });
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {kind === 'product' ? t('addProductTitle') : t('addBackgroundTitle')}
          </DialogTitle>
          <DialogDescription>{t('addAssetDescription')}</DialogDescription>
        </DialogHeader>
        <form id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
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
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-image`}>{t('assetImageLabel')}</Label>
            <Select value={imageSrc} onValueChange={setImageSrc}>
              <SelectTrigger id={`${formId}-image`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BOARD_ASSET_PRESETS.map((preset) => (
                  <SelectItem key={preset.imageSrc} value={preset.imageSrc}>
                    {preset.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
            <Button type="button" variant="outline">
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form={formId}>
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProjectFormDialog({
  mode,
  project,
  products,
  backgrounds,
  trigger,
  onSave,
}: {
  mode: 'add' | 'edit';
  project?: BoardProject;
  products: readonly BoardAsset[];
  backgrounds: readonly BoardAsset[];
  trigger: React.ReactNode;
  onSave: (input: {
    name: string;
    productId: string;
    backgroundId: string;
    description: string;
  }) => void;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(project?.name ?? '');
  const [productId, setProductId] = useState(project?.productId ?? products[0]?.id ?? '');
  const [backgroundId, setBackgroundId] = useState(
    project?.backgroundId ?? backgrounds[0]?.id ?? '',
  );
  const [description, setDescription] = useState(project?.description ?? '');
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setName(project?.name ?? '');
      setProductId(project?.productId ?? products[0]?.id ?? '');
      setBackgroundId(project?.backgroundId ?? backgrounds[0]?.id ?? '');
      setDescription(project?.description ?? '');
      setError(null);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t('projectBlankError'));
      return;
    }
    onSave({ name, productId, backgroundId, description });
    setOpen(false);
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
        <form id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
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
            <Select value={productId} onValueChange={setProductId}>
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
            <Select value={backgroundId} onValueChange={setBackgroundId}>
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
            <Button type="button" variant="outline">
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form={formId}>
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
  folder?: BoardFolder;
  trigger: React.ReactNode;
  onSave: (name: string) => void;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(folder?.name ?? '');
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setName(folder?.name ?? '');
      setError(null);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t('folderBlankError'));
      return;
    }
    onSave(name);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'add' ? t('addFolderTitle') : t('renameFolderTitle')}</DialogTitle>
          <DialogDescription>{t('addFolderDescription')}</DialogDescription>
        </DialogHeader>
        <form id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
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
            <Button type="button" variant="outline">
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="submit" form={formId}>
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
  asset: BoardAsset | null;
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
  kind,
  onAddMany,
}: {
  kind: BoardAssetKind;
  onAddMany: (items: { label: string; imageSrc: string; tag: BoardAssetTag }[]) => void;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const [open, setOpen] = useState(false);
  const [selectedSrcs, setSelectedSrcs] = useState<string[]>([]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setSelectedSrcs([]);
    }
  }

  function toggleImage(imageSrc: string) {
    setSelectedSrcs((prev) =>
      prev.includes(imageSrc) ? prev.filter((src) => src !== imageSrc) : [...prev, imageSrc],
    );
  }

  function handleAddSelected() {
    const picked = BOARD_ASSET_PRESETS.filter((preset) =>
      selectedSrcs.includes(preset.imageSrc),
    ).map((preset) => ({
      label: preset.label,
      imageSrc: preset.imageSrc,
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
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {BOARD_ASSET_PRESETS.map((preset) => {
            const isSelected = selectedSrcs.includes(preset.imageSrc);
            return (
              <button
                key={preset.imageSrc}
                type="button"
                aria-pressed={isSelected}
                aria-label={t('selectImage', { name: preset.label })}
                onClick={() => toggleImage(preset.imageSrc)}
                className={cn(
                  'group relative flex flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors',
                  isSelected
                    ? 'border-primary bg-muted/40'
                    : 'border-border bg-muted/10 hover:bg-muted/30',
                )}
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-md bg-muted">
                  <Image
                    src={preset.imageSrc}
                    alt={preset.label}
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
                <span className="truncate text-xs font-medium">{preset.label}</span>
              </button>
            );
          })}
        </div>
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

function FolderWindowDialog({
  folder,
  open,
  onOpenChange,
  onPreview,
  onSave,
}: {
  folder: BoardFolder | null;
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onPreview: (asset: BoardAsset) => void;
  onSave: (input: {
    folderId: string;
    products: BoardAsset[];
    backgrounds: BoardAsset[];
    textFiles: BoardTextFile[];
  }) => void;
}) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const formId = useId();
  const [prevFolderKey, setPrevFolderKey] = useState<string | null>(null);
  const [products, setProducts] = useState<BoardAsset[]>([]);
  const [backgrounds, setBackgrounds] = useState<BoardAsset[]>([]);
  const [textFiles, setTextFiles] = useState<BoardTextFile[]>([]);
  const [textName, setTextName] = useState('');
  const [textContent, setTextContent] = useState('');
  const [textError, setTextError] = useState<string | null>(null);

  const currentKey = open && folder ? folder.id : null;
  if (currentKey !== prevFolderKey) {
    setPrevFolderKey(currentKey);
    if (open && folder) {
      setProducts(folder.products);
      setBackgrounds(folder.backgrounds);
      setTextFiles(folder.textFiles);
      setTextName('');
      setTextContent('');
      setTextError(null);
    }
  }

  if (!folder) return null;

  function handleAddFolderAssets(
    kind: BoardAssetKind,
    items: { label: string; imageSrc: string; tag: BoardAssetTag }[],
  ) {
    if (kind === 'product') {
      setProducts((prev) => {
        const next = [...prev];
        for (const item of items) {
          next.push({ id: nextLocalId('folder-product', next), kind, ...item });
        }
        return next;
      });
      return;
    }
    setBackgrounds((prev) => {
      const next = [...prev];
      for (const item of items) {
        next.push({ id: nextLocalId('folder-bg', next), kind, ...item });
      }
      return next;
    });
  }

  function handleAddTextFile() {
    if (!textName.trim()) {
      setTextError(t('textFileBlankError'));
      return;
    }
    setTextFiles((prev) => [
      ...prev,
      {
        id: nextLocalId('folder-text', prev),
        name: textName.trim(),
        content: textContent,
      },
    ]);
    setTextName('');
    setTextContent('');
    setTextError(null);
  }

  function handleSaveFolder() {
    if (!folder) return;
    onSave({
      folderId: folder.id,
      products,
      backgrounds,
      textFiles,
    });
    onOpenChange(false);
  }

  function renderFolderAssets(kind: BoardAssetKind, title: string, items: readonly BoardAsset[]) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">{title}</h4>
          <FolderAssetPickerDialog
            kind={kind}
            onAddMany={(picked) => handleAddFolderAssets(kind, picked)}
          />
        </div>
        {items.length > 0 ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {items.map((item) => (
              <li
                key={item.id}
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
                        ? setProducts((prev) => prev.filter((p) => p.id !== item.id))
                        : setBackgrounds((prev) => prev.filter((b) => b.id !== item.id))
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
                    key={file.id}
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
                        setTextFiles((prev) => prev.filter((item) => item.id !== file.id))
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
            <Button type="button" variant="outline">
              {t('cancel')}
            </Button>
          </DialogClose>
          <Button type="button" onClick={handleSaveFolder}>
            {t('saveProject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Campaign Creatives board shown right below **Campaign progress** under step 4 (`Creatives`):
 * three side-by-side boxes (**Product**, **Background**, **Final Ad**), folder-style **Ad projects**,
 * and saved **Ad ideas** with click-to-select **Final Ad**, **Edit**, **Delete**, and **Show more**.
 */
export function CreativeBoard({ organisationId, creativeSet }: CreativeBoardProps) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const [board, setBoard] = useState<CreativeBoardState>(() => getCreativeBoard(organisationId));
  const [prevOrg, setPrevOrg] = useState(organisationId);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [draggedFolderId, setDraggedFolderId] = useState<string | null>(null);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<BoardAsset | null>(null);
  const [showAllFolders, setShowAllFolders] = useState(false);
  const [showAllIdeas, setShowAllIdeas] = useState(false);

  if (organisationId !== prevOrg) {
    setPrevOrg(organisationId);
    setBoard(getCreativeBoard(organisationId));
    setOpenFolderId(null);
  }

  const openFolder = board.folders.find((folder) => folder.id === openFolderId) ?? null;
  const visibleFolders = showAllFolders ? board.folders : board.folders.slice(0, VISIBLE_ROW_LIMIT);
  const hiddenFoldersCount = Math.max(0, board.folders.length - VISIBLE_ROW_LIMIT);
  const visibleIdeas = showAllIdeas ? board.projects : board.projects.slice(0, VISIBLE_ROW_LIMIT);
  const hiddenIdeasCount = Math.max(0, board.projects.length - VISIBLE_ROW_LIMIT);

  const selectedProject =
    board.projects.find((project) => project.id === board.selectedProjectId) ?? null;
  const selectedProduct = selectedProject
    ? (board.products.find((p) => p.id === selectedProject.productId) ?? null)
    : null;
  const selectedBackground = selectedProject
    ? (board.backgrounds.find((b) => b.id === selectedProject.backgroundId) ?? null)
    : null;
  const fallbackAd = creativeSet?.creatives[0] ?? null;

  function handleAddAsset(
    kind: BoardAssetKind,
    input: { label: string; imageSrc: string; tag: BoardAssetTag },
  ) {
    setBoard(addBoardAsset(organisationId, { kind, ...input }));
  }

  function handleDeleteAsset(kind: BoardAssetKind, assetId: string) {
    setBoard(deleteBoardAsset(organisationId, kind, assetId));
  }

  function handleAddProject(input: {
    name: string;
    productId: string;
    backgroundId: string;
    description: string;
  }) {
    setBoard(addBoardProject(organisationId, input));
  }

  function handleUpdateProject(
    projectId: string,
    input: { name: string; productId: string; backgroundId: string; description: string },
  ) {
    setBoard(updateBoardProject(organisationId, { projectId, ...input }));
  }

  function handleDeleteProject(projectId: string) {
    setBoard(deleteBoardProject(organisationId, projectId));
  }

  function handleSelectProject(projectId: string) {
    setBoard(selectFinalProject(organisationId, projectId));
  }

  function handleDrop(targetProjectId: string) {
    if (!draggedId || draggedId === targetProjectId) {
      setDraggedId(null);
      return;
    }
    setBoard(reorderBoardProjects(organisationId, draggedId, targetProjectId));
    setDraggedId(null);
  }

  function handleCreateFolder(name: string) {
    setBoard(createBoardFolder(organisationId, name));
  }

  function handleRenameFolder(folderId: string, name: string) {
    setBoard(renameBoardFolder(organisationId, folderId, name));
  }

  function handleDeleteFolder(folderId: string) {
    setBoard(deleteBoardFolder(organisationId, folderId));
    if (openFolderId === folderId) {
      setOpenFolderId(null);
    }
  }

  function handleFolderDrop(targetFolderId: string) {
    if (!draggedFolderId || draggedFolderId === targetFolderId) {
      setDraggedFolderId(null);
      return;
    }
    setBoard(reorderBoardFolders(organisationId, draggedFolderId, targetFolderId));
    setDraggedFolderId(null);
  }

  function handleSaveFolderContents(input: {
    folderId: string;
    products: BoardAsset[];
    backgrounds: BoardAsset[];
    textFiles: BoardTextFile[];
  }) {
    setBoard(saveBoardFolderContents(organisationId, input));
  }

  function renderAssetBox(kind: BoardAssetKind, title: string, items: readonly BoardAsset[]) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="text-base">
            <h3>{title}</h3>
          </CardTitle>
          <AddAssetDialog kind={kind} onAdd={(input) => handleAddAsset(kind, input)} />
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
                      onClick={() => handleDeleteAsset(kind, item.id)}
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

  function renderFinalAdContent() {
    if (selectedProject && selectedBackground && selectedProduct) {
      return (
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
                  {selectedProject.name}
                </p>
                {selectedProject.description ? (
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {selectedProject.description}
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
      );
    }

    if (fallbackAd) {
      return <CreativePreview creative={fallbackAd} />;
    }

    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
        <ImageIcon aria-hidden="true" className="size-6" />
        <p className="text-xs">{t('finalAdEmpty')}</p>
      </div>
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
          <CardContent>{renderFinalAdContent()}</CardContent>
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
              onDrop={() => handleFolderDrop(folder.id)}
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
                    onSave={(name) => handleRenameFolder(folder.id, name)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t('deleteFolder', { name: folder.name })}
                    onClick={() => handleDeleteFolder(folder.id)}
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
            onSave={handleCreateFolder}
          />
        </div>
      </section>

      <FolderWindowDialog
        folder={openFolder}
        open={openFolder !== null}
        onOpenChange={(next) => {
          if (!next) setOpenFolderId(null);
        }}
        onPreview={setPreviewAsset}
        onSave={handleSaveFolderContents}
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
          {board.projects.length > VISIBLE_ROW_LIMIT ? (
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
          {visibleIdeas.map((project) => {
            const product = board.products.find((p) => p.id === project.productId);
            const background = board.backgrounds.find((b) => b.id === project.backgroundId);
            const isSelected = board.selectedProjectId === project.id;
            return (
              <Card
                key={project.id}
                size="sm"
                draggable
                data-project-id={project.id}
                onDragStart={() => setDraggedId(project.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => handleDrop(project.id)}
                onDragEnd={() => setDraggedId(null)}
                className={cn(
                  'w-64 shrink-0 cursor-grab transition-colors active:cursor-grabbing',
                  isSelected && 'border-primary bg-muted/40',
                  draggedId === project.id && 'opacity-60',
                )}
              >
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={t('selectFinalAd', { name: project.name })}
                    onClick={() => handleSelectProject(project.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <GripVertical
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span className="truncate text-sm font-semibold">{project.name}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <ProjectFormDialog
                      mode="edit"
                      project={project}
                      products={board.products}
                      backgrounds={board.backgrounds}
                      trigger={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={t('editProject', { name: project.name })}
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                        </Button>
                      }
                      onSave={(input) => handleUpdateProject(project.id, input)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={t('deleteProject', { name: project.name })}
                      onClick={() => handleDeleteProject(project.id)}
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
                  {project.description ? (
                    <p className="line-clamp-2 text-foreground">{project.description}</p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
          <ProjectFormDialog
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
            onSave={handleAddProject}
          />
        </div>
      </section>
    </div>
  );
}
