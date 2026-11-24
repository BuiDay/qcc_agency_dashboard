'use client';

import { ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '../auth-provider';

export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { status, retrySessionRestore } = useAuth();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
    }
  }, [router, status]);

  if (status === 'authenticated') return children;

  if (status === 'error') {
    return (
      <main className="grid min-h-svh place-items-center bg-sidebar p-6">
        <section role="alert" className="w-full max-w-sm space-y-3 rounded-xl border bg-card p-6 text-center shadow-xs">
          <span className="mx-auto grid size-10 place-items-center rounded-full bg-danger/10 text-danger">
            <WifiOff className="size-5" />
          </span>
          <h1 className="font-semibold">Chưa kiểm tra được phiên đăng nhập</h1>
          <p className="text-sm text-muted-foreground">
            Máy chủ có thể đang tạm thời không kết nối được. Thử lại; nếu phiên đã hết hạn, bạn sẽ được chuyển tới trang đăng nhập.
          </p>
          <Button className="w-full" onClick={retrySessionRestore}>Thử lại</Button>
        </section>
      </main>
    );
  }

  return (
    <main aria-live="polite" className="grid min-h-svh place-items-center bg-sidebar">
      <div role="status" className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {status === 'unauthenticated' ? 'Đang chuyển tới đăng nhập…' : 'Đang tải…'}
      </div>
    </main>
  );
}
