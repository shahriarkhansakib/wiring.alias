import { screenMetadata } from '@/components/shell/screen-metadata';
import { StaffBriefReview } from './_components/staff-brief-review';

export const generateMetadata = () => screenMetadata('adminBrief');

/**
 * Brief (staff review), docs/screen-map.md `/admin/briefs/[id]`: backed directly by the real
 * Briefs API (`StaffBriefReview`), with optional `?organisation=` narrowing.
 */
export default async function AdminBriefPage({
  params,
  searchParams,
}: PageProps<'/admin/briefs/[id]'>) {
  const [{ id }, { organisation }] = await Promise.all([params, searchParams]);
  const organisationId =
    typeof organisation === 'string' && organisation.length > 0 ? organisation : null;
  return <StaffBriefReview briefId={id} organisationId={organisationId} />;
}
