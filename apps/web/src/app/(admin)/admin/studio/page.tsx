import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { CreativeStudio } from './_components/creative-studio';

export const generateMetadata = () => screenMetadata('adminStudio');

/** The creative studio (docs/screen-map.md, `/admin/studio`). The selected run is `?run=`. */
export default async function AdminStudioPage({ searchParams }: PageProps<'/admin/studio'>) {
  const t = await getTranslations('adminStudio');
  const { run } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <CreativeStudio selectedRunId={typeof run === 'string' ? run : null} />
    </div>
  );
}
