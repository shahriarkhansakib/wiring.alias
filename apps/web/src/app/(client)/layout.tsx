import type { ReactNode } from 'react';
import { ClientShell } from '@/components/shell/client-shell';
import { RoleGuard } from '@/components/shell/role-guard';
import { FloatingChat } from './app/_components/floating-chat';

/** The client area (`/app/*`): client personas only; anyone else goes to `/sign-in`. */
export default function ClientLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <RoleGuard allow={['client']} whenDenied="sign-in" standalone>
      <ClientShell>{children}</ClientShell>
      <FloatingChat />
    </RoleGuard>
  );
}
