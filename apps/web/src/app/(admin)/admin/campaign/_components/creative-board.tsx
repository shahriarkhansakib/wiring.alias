'use client';

import {
  type BoardAsset,
  type BoardAssetKind,
  type BoardAssetTag,
  BoardAssetTagSchema,
  type CreativeBoardState,
  type CreativeSet,
} from '@alias/contracts';
import { ImageIcon, Plus, Trash2 } from 'lucide-react';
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
  deleteBoardProject,
  getCreativeBoard,
} from '@/lib/data/creative-board';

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
    BOARD_ASSET_PRESETS[0]?.imageSrc ?? '/demo/kanchan-custom-cake-feed.svg',
  );
  const [tag, setTag] = useState<BoardAssetTag>('added_by_us');
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setLabel('');
      setImageSrc(BOARD_ASSET_PRESETS[0]?.imageSrc ?? '/demo/kanchan-custom-cake-feed.svg');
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

function AddProjectDialog({
  products,
  backgrounds,
  onSave,
}: {
  products: readonly BoardAsset[];
  backgrounds: readonly BoardAsset[];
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
  const [name, setName] = useState('');
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [backgroundId, setBackgroundId] = useState(backgrounds[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setName('');
      setProductId(products[0]?.id ?? '');
      setBackgroundId(backgrounds[0]?.id ?? '');
      setDescription('');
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
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-auto min-h-28 shrink-0 px-5">
          <Plus className="size-4" />
          {t('addProject')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('addProjectTitle')}</DialogTitle>
          <DialogDescription>{t('addProjectDescription')}</DialogDescription>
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

/**
 * Campaign Creatives board shown right below **Campaign progress** under step 4 (`Creatives`):
 * three side-by-side boxes (**Product**, **Background**, **Final Ad**) plus a serial row of
 * saved ad projects with **`+ Add project`** always rightmost.
 */
export function CreativeBoard({ organisationId, creativeSet }: CreativeBoardProps) {
  const t = useTranslations('adminCampaignWorkspace.board');
  const [board, setBoard] = useState<CreativeBoardState>(() => getCreativeBoard(organisationId));
  const [prevOrg, setPrevOrg] = useState(organisationId);

  if (organisationId !== prevOrg) {
    setPrevOrg(organisationId);
    setBoard(getCreativeBoard(organisationId));
  }

  const finalAd = creativeSet?.creatives[0] ?? null;

  function handleAddAsset(
    kind: BoardAssetKind,
    input: { label: string; imageSrc: string; tag: BoardAssetTag },
  ) {
    setBoard(addBoardAsset(organisationId, { kind, ...input }));
  }

  function handleAddProject(input: {
    name: string;
    productId: string;
    backgroundId: string;
    description: string;
  }) {
    setBoard(addBoardProject(organisationId, input));
  }

  function handleDeleteProject(projectId: string) {
    setBoard(deleteBoardProject(organisationId, projectId));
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
          <ul className="grid grid-cols-2 gap-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-2"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-md bg-muted">
                  <Image
                    src={item.imageSrc}
                    alt={item.label}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <p className="truncate text-xs font-medium">{item.label}</p>
                <Badge variant="neutral" className="max-w-full truncate">
                  {t(`tags.${item.tag}`)}
                </Badge>
              </li>
            ))}
          </ul>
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
            {finalAd ? (
              <CreativePreview creative={finalAd} />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
                <ImageIcon aria-hidden="true" className="size-6" />
                <p className="text-xs">{t('finalAdEmpty')}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section aria-label={t('projectsTitle')} className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold">{t('projectsTitle')}</h3>
          <p className="text-xs text-muted-foreground">{t('projectsEmpty')}</p>
        </div>
        <div className="flex flex-wrap items-stretch gap-3">
          {board.projects.map((project) => {
            const product = board.products.find((p) => p.id === project.productId);
            const background = board.backgrounds.find((b) => b.id === project.backgroundId);
            return (
              <Card key={project.id} size="sm" className="w-60 shrink-0">
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <CardTitle className="truncate text-sm">{project.name}</CardTitle>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0"
                    aria-label={t('deleteProject', { name: project.name })}
                    onClick={() => handleDeleteProject(project.id)}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </Button>
                </CardHeader>
                <CardContent className="flex flex-col gap-1.5 text-xs text-muted-foreground">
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
          <AddProjectDialog
            products={board.products}
            backgrounds={board.backgrounds}
            onSave={handleAddProject}
          />
        </div>
      </section>
    </div>
  );
}
