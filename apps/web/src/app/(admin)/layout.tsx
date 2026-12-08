import type { ReactNode } from 'react';
import { AdminShell } from '@/components/shell/admin-shell';
import { RoleGuard } from '@/components/shell/role-guard';
import { AdminFloatingChat } from './admin/_components/admin-floating-chat';

/** The admin panel (`/admin/*`): operators and admins only; anyone else goes to `/sign-in`. */
export default function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <RoleGuard allow={['operator', 'admin']} whenDenied="sign-in" standalone>
      <AdminShell>{children}</AdminShell>
      <AdminFloatingChat />
    </RoleGuard>
  );
}
