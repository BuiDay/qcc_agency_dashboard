import { ReactNode, Suspense } from 'react';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { AppShell } from '@/features/app-shell/components/app-shell';
import { ZaloOpenTracker } from '@/features/zalo/components/zalo-open-tracker';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <AppShell>{children}</AppShell>
      {/* Mở từ link tin Zalo (?z=) → ghi "đã mở" */}
      <Suspense fallback={null}>
        <ZaloOpenTracker />
      </Suspense>
    </AuthGuard>
  );
}
