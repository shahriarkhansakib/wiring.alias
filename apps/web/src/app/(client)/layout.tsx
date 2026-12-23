import type { ReactNode } from 'react';
import { ClientShell } from '@/components/shell/client-shell';
import { RoleGuard } from '@/components/shell/role-guard';
import { WorkspaceProvider } from '@/components/workspace-provider';
import { FloatingChat } from './app/_components/floating-chat';

/** The client area (`/app/*`): client personas only; anyone else goes to `/sign-in`. */
export default function ClientLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <RoleGuard allow={['client']} whenDenied="sign-in" standalone>
      <WorkspaceProvider>
        <ClientShell>{children}</ClientShell>
        <FloatingChat />
      </WorkspaceProvider>
    </RoleGuard>
  );
}
