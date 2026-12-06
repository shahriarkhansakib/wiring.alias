import { RoleGuard } from '@/components/shell/role-guard';
import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('adminStaff');

/** Admins only (Q2): an operator is signed in to the right area, so they see "no access". */
export default function AdminStaffPage() {
  return (
    <RoleGuard allow={['admin']} whenDenied="admins-only">
      <ScreenPlaceholder screen="adminStaff" />
    </RoleGuard>
  );
}
