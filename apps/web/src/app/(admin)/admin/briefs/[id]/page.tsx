import { getTranslations } from 'next-intl/server';
import { RecordAccess } from '@/components/shell/record-access';
import { screenMetadata } from '@/components/shell/screen-placeholder';
import { StaffBriefReview } from './_components/staff-brief-review';

export const generateMetadata = () => screenMetadata('adminBrief');

/** Brief (staff review), docs/screen-map.md `/admin/briefs/[id]`. */
export default async function AdminBriefPage({ params }: PageProps<'/admin/briefs/[id]'>) {
  const { id } = await params;
  const t = await getTranslations('adminBrief');
  return (
    <RecordAccess area="admin" kind="brief" id={id}>
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <StaffBriefReview briefId={id} />
      </div>
    </RecordAccess>
  );
}
