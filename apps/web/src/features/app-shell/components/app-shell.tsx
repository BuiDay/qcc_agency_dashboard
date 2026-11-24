'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useAuth } from '@/features/auth/auth-provider';
import { listNotifications } from '@/features/notifications/api/notifications-api';
import { AppNavigation } from './app-navigation';

interface AppShellContextValue {
  setTaskCount: (count: number) => void;
  /** Gọi lại sau khi đánh dấu đã đọc để cập nhật số trên menu */
  refreshUnread: () => void;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

/** Tải lại số thông báo chưa đọc sau mỗi khoảng này (chưa có realtime) */
const UNREAD_REFRESH_MS = 60_000;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { logout } = useAuth();
  const [taskCount, setTaskCountState] = useState<number>();
  const [unreadCount, setUnreadCount] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  const setTaskCount = useCallback((count: number) => setTaskCountState(count), []);

  const refreshUnread = useCallback(() => {
    listNotifications()
      .then((items) => setUnreadCount(items.filter((item) => !item.readAt).length))
      .catch(() => undefined); // Lỗi đếm thông báo không chặn việc dùng app
  }, []);

  // Cập nhật số chưa đọc khi đổi trang và định kỳ
  useEffect(() => {
    refreshUnread();
    const timer = window.setInterval(refreshUnread, UNREAD_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [pathname, refreshUnread]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      toast.error('Chưa thể đăng xuất. Kiểm tra kết nối rồi thử lại.');
      setLoggingOut(false);
    }
  }

  return (
    <AppShellContext.Provider value={{ setTaskCount, refreshUnread }}>
      <TooltipProvider delayDuration={300}>
        {/* Sidebar trắng bên trái, nội dung trên nền xám lavender */}
        <div className="flex min-h-svh flex-col bg-background md:flex-row">
          <AppNavigation
            taskCount={taskCount}
            unreadCount={unreadCount}
            onLogout={() => void handleLogout()}
            loggingOut={loggingOut}
          />
          <div className="relative isolate flex min-w-0 flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
            {/* Mảng màu loang trang trí phía sau nội dung */}
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
              <div className="absolute -top-40 right-[-10rem] size-[34rem] rounded-full bg-lime-200/40 blur-3xl" />
              <div className="absolute top-1/3 -left-40 size-[30rem] rounded-full bg-indigo-200/40 blur-3xl md:left-40" />
              <div className="absolute -bottom-40 right-1/4 size-[30rem] rounded-full bg-pink-200/40 blur-3xl" />
            </div>
            {children}
          </div>
        </div>
        <Toaster position="top-center" richColors closeButton />
      </TooltipProvider>
    </AppShellContext.Provider>
  );
}

export function useAppShell() {
  const context = useContext(AppShellContext);
  if (!context) {
    throw new Error('useAppShell phải được dùng bên trong AppShell.');
  }
  return context;
}
