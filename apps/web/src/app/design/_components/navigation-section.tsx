import { MoreHorizontal } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DesignSection } from './design-section';

const TABS = ['briefs', 'budgets', 'creatives'] as const;
/** In-page links for the sample Sheet: some sections of this page (id and message key). */
const SHEET_LINKS = [
  { id: 'form-controls', key: 'formControls' },
  { id: 'navigation', key: 'navigation' },
  { id: 'overlays', key: 'overlays' },
  { id: 'data-display', key: 'dataDisplay' },
  { id: 'chat', key: 'chat' },
] as const;

/** Tabs, a DropdownMenu of row actions and a Sheet with in-page navigation. */
export async function NavigationSection() {
  const t = await getTranslations('design.navigation');
  const titles = await getTranslations('design');

  return (
    <DesignSection id="navigation" title={t('title')} howToUse={t('howToUse')}>
      <Tabs defaultValue="briefs">
        <TabsList>
          {TABS.map((tab) => (
            <TabsTrigger key={tab} value={tab}>
              {t(`tabs.${tab}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((tab) => (
          <TabsContent key={tab} value={tab} className="text-muted-foreground">
            {t(`tabContent.${tab}`)}
          </TabsContent>
        ))}
      </Tabs>
      <div className="flex flex-wrap items-center gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label={t('menuTrigger')}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>{t('menuLabel')}</DropdownMenuLabel>
            <DropdownMenuItem>{t('menuItems.view')}</DropdownMenuItem>
            <DropdownMenuItem>{t('menuItems.duplicate')}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>{t('menuItems.archive')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">{t('sheetTrigger')}</Button>
          </SheetTrigger>
          <SheetContent side="left">
            <SheetHeader>
              <SheetTitle>{t('sheetTitle')}</SheetTitle>
              <SheetDescription>{t('sheetDescription')}</SheetDescription>
            </SheetHeader>
            <nav className="flex flex-col gap-1 px-4">
              {SHEET_LINKS.map(({ id, key }) => (
                <a key={id} href={`#${id}`} className="rounded-md px-2 py-1.5 hover:bg-accent">
                  {titles(`${key}.title`)}
                </a>
              ))}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </DesignSection>
  );
}
