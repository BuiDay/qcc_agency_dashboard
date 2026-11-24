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
        {/* Sidebar trên nền xám; nội dung là tấm nền trắng bo góc, cuộn riêng (máy tính) */}
        <div className="flex min-h-svh bg-sidebar">
          <AppNavigation
            taskCount={taskCount}
            unreadCount={unreadCount}
            onLogout={() => void handleLogout()}
            loggingOut={loggingOut}
          />
          <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
            <div className="flex min-w-0 flex-1 flex-col bg-background pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:h-[calc(100svh-1rem)] md:overflow-y-auto md:rounded-xl md:border md:pb-0 md:shadow-xs">
              {children}
            </div>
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
