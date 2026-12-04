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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DesignSection } from './design-section';
import { SheetNavDemo } from './sheet-nav-demo';

const TABS = ['briefs', 'budgets', 'creatives'] as const;
/** Tabs, a DropdownMenu of row actions and a Sheet with in-page navigation. */
export async function NavigationSection() {
  const t = await getTranslations('design.navigation');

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
        <SheetNavDemo />
      </div>
    </DesignSection>
  );
}
