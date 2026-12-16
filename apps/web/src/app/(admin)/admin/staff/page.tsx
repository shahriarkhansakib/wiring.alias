import { getTranslations } from 'next-intl/server';
import { RoleGuard } from '@/components/shell/role-guard';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { StaffInvites } from './_components/staff-invites';
import { StaffList } from './_components/staff-list';

export const generateMetadata = () => screenMetadata('adminStaff');

/** Admins only (Q2): an operator is signed in to the right area, so they see "no access". */
export default async function AdminStaffPage() {
  const t = await getTranslations('adminStaff');
  return (
    <RoleGuard allow={['admin']} whenDenied="admins-only">
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <StaffList />
        <StaffInvites />
      </div>
    </RoleGuard>
  );
}
