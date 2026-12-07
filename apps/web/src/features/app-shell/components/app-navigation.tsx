'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import {
  Bell,
  CalendarDays,
  ChartNoAxesColumn,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  ScrollText,
  Sparkles,
  UserRoundSearch,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/features/auth/auth-provider';
import { WORKSPACE_ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { UserAvatar } from '@/components/app/user-avatar';
import { BrandLogo } from '@/components/app/brand-logo';
import logoMark from '@/assets/logo-mark.png';
import Image from 'next/image';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Chỉ Admin thấy */
  adminOnly?: boolean;
  /** Hiện ở thanh dưới trên điện thoại; còn lại nằm trong "Thêm" */
  mobile?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/overview', label: 'Tổng quan', icon: LayoutDashboard, adminOnly: true },
  { href: '/my-tasks', label: 'Việc của tôi', icon: Home, mobile: true },
  { href: '/projects', label: 'Dự án', icon: FolderKanban, mobile: true },
  { href: '/calendar', label: 'Lịch tổng', icon: CalendarDays, adminOnly: true },
  { href: '/notifications', label: 'Thông báo', icon: Bell, mobile: true },
  { href: '/workload', label: 'Workload', icon: ChartNoAxesColumn },
  { href: '/leads', label: 'Khách hàng', icon: UserRoundSearch, adminOnly: true },
  { href: '/team', label: 'Nhân sự', icon: UsersRound, adminOnly: true },
  { href: '/rules', label: 'Quy định', icon: ScrollText },
];

interface AppNavigationProps {
  /** Số việc đang mở, hiện cạnh "Việc của tôi" */
  taskCount?: number;
  unreadCount: number;
  onLogout: () => void;
  loggingOut: boolean;
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Logo QCC Mastery Agency, bấm về Việc của tôi. tone="white" cho sidebar nền tối */
export function BrandMark({ className, tone = 'color' }: { className?: string; tone?: 'color' | 'white' }) {
  return (
    <Link href="/my-tasks" aria-label="QCC Mastery Agency – Việc của tôi" className={cn('flex items-center', className)}>
      <BrandLogo tone={tone} priority className="h-10" />
    </Link>
  );
}

function Count({ value, tone = 'muted' }: { value?: number; tone?: 'muted' | 'danger' }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        'ml-auto grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-[11px] font-bold tabular-nums',
        tone === 'danger' ? 'bg-pink-500 text-white' : 'bg-white/20 text-white',
      )}
    >
      {value > 99 ? '99+' : value}
    </span>
  );
}

export function AppNavigation({ taskCount, unreadCount, onLogout, loggingOut }: AppNavigationProps) {
  const pathname = usePathname();
  const { user, member } = useAuth();
  const isAdmin = member?.role === WorkspaceRole.Admin;
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const [moreOpen, setMoreOpen] = useState(false);
  const roleLabel = member ? WORKSPACE_ROLE_LABELS[member.role] : '';

  const countFor = (href: string) =>
    href === '/my-tasks' ? <Count value={taskCount} /> : href === '/notifications' ? <Count value={unreadCount} tone="danger" /> : null;

  return (
    <>
      {/* Sidebar máy tính */}
      <aside
        aria-label="Điều hướng chính"
        className="sticky top-0 hidden h-svh w-[248px] shrink-0 flex-col bg-gradient-to-b from-[#2d27a8] via-primary to-[#7b4ff0] px-4 pt-7 pb-4 text-white md:flex"
      >
        <BrandMark className="px-1" tone="white" />

        <div className="mt-7 flex items-center gap-3 rounded-xl bg-white/10 p-2.5 ring-1 ring-white/15">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white p-1.5">
            <Image src={logoMark} alt="" className="size-full" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">QCC Mastery Agency</span>
            <span className="block truncate text-xs text-white/70">Workspace nội bộ</span>
          </span>
        </div>

        <p className="mt-8 mb-2 px-2.5 text-[11px] font-bold tracking-[0.14em] text-white/60">KHÔNG GIAN LÀM VIỆC</p>
        <nav className="flex flex-col gap-1">
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white',
                  active && 'bg-highlight font-bold text-highlight-foreground shadow-lg shadow-black/10 hover:bg-highlight hover:text-highlight-foreground',
                )}
              >
                <item.icon className="size-[18px]" strokeWidth={active ? 2.2 : 1.8} />
                {item.label}
                {active && item.href === '/my-tasks' && taskCount ? (
                  <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-md bg-highlight-foreground px-1.5 text-[11px] font-bold text-highlight tabular-nums">{taskCount}</span>
                ) : (
                  countFor(item.href)
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3">
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
            <span className="grid size-8 place-items-center rounded-lg bg-highlight text-highlight-foreground">
              <Sparkles className="size-4" />
            </span>
            <p className="mt-2.5 text-sm font-bold text-white">Tập trung từng việc</p>
            <p className="mt-1 text-xs leading-relaxed text-white/70">Xử lý việc quá hạn và hạn hôm nay trước, rồi mới tới việc sắp tới.</p>
          </div>
          <div className="border-t border-white/15 pt-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-white/10">
                  <UserAvatar name={user?.name ?? '?'} role={member?.role} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{user?.name ?? 'Bạn'}</span>
                    <span className="block truncate text-xs text-white/70">{roleLabel}</span>
                  </span>
                  <MoreHorizontal className="size-4 text-white/70" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-semibold">{user?.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onLogout} disabled={loggingOut}>
                  <LogOut />
                  {loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </aside>

      {/* Thanh trên cùng (điện thoại) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur md:hidden">
        <BrandMark />
        <UserAvatar name={user?.name ?? '?'} role={member?.role} size="md" />
      </header>

      {/* Thanh điều hướng dưới (điện thoại) */}
      <nav
        aria-label="Điều hướng"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {items.filter((item) => item.mobile).map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold', active ? 'text-primary' : 'text-muted-foreground')}
            >
              <item.icon className="size-5" strokeWidth={active ? 2.2 : 1.8} />
              {item.label}
              {item.href === '/notifications' && unreadCount > 0 ? (
                <span className="absolute top-2.5 left-1/2 ml-2 size-2 rounded-full bg-danger" aria-label={`${unreadCount} thông báo chưa đọc`} />
              ) : null}
            </Link>
          );
        })}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className={cn(
                'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold',
                items.some((item) => !item.mobile && isActive(pathname, item.href)) ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Menu className="size-5" />
              Thêm
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <SheetHeader className="flex-row items-center gap-3">
              <UserAvatar name={user?.name ?? '?'} role={member?.role} size="lg" />
              <div className="text-left">
                <SheetTitle>{user?.name ?? 'Tài khoản'}</SheetTitle>
                <p className="text-xs text-muted-foreground">{user?.email} · {roleLabel}</p>
              </div>
            </SheetHeader>
            <div className="flex flex-col gap-1 px-4">
              {items.filter((item) => !item.mobile).map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className="flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold hover:bg-muted"
                >
                  <item.icon className="size-5 text-muted-foreground" />
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={onLogout}
                disabled={loggingOut}
                className="flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-muted"
              >
                <LogOut className="size-5" />
                {loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
              </button>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </>
  );
}
