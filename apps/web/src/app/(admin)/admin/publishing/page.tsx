import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { PublishingWorkspace } from './_components/publishing-workspace';

export const generateMetadata = () => screenMetadata('adminPublishing');

/** The publishing queue (docs/screen-map.md, `/admin/publishing`). The selected run is `?run=`. */
export default async function AdminPublishingPage({
  searchParams,
}: PageProps<'/admin/publishing'>) {
  const t = await getTranslations('adminPublishing');
  const { run } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <PublishingWorkspace selectedRunId={typeof run === 'string' ? run : null} />
    </div>
  );
}
