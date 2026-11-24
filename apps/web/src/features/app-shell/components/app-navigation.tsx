'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import {
  Bell,
  ChartNoAxesColumn,
  ChevronsUpDown,
  FolderKanban,
  ListTodo,
  LogOut,
  Menu,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/features/auth/auth-provider';
import { WORKSPACE_ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
  { href: '/my-tasks', label: 'Việc của tôi', icon: ListTodo, mobile: true },
  { href: '/projects', label: 'Dự án', icon: FolderKanban, mobile: true },
  { href: '/notifications', label: 'Thông báo', icon: Bell, mobile: true },
  { href: '/workload', label: 'Workload', icon: ChartNoAxesColumn },
  { href: '/team', label: 'Nhân sự', icon: UsersRound, adminOnly: true },
];

interface AppNavigationProps {
  /** Số việc cần làm, hiện cạnh "Việc của tôi" */
  taskCount?: number;
  unreadCount: number;
  onLogout: () => void;
  loggingOut: boolean;
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name?: string) {
  return (name ?? '?').trim().split(/\s+/).slice(-1)[0]?.slice(0, 1).toUpperCase() ?? '?';
}

/** Số nhỏ cạnh mục menu */
function CountBadge({ value, tone = 'muted' }: { value?: number; tone?: 'muted' | 'primary' }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        'ml-auto min-w-5 rounded-full px-1.5 text-center text-[11px] font-medium tabular-nums leading-5',
        tone === 'primary' ? 'bg-primary text-primary-foreground' : 'bg-sidebar-accent text-muted-foreground',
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

  const countFor = (href: string) =>
    href === '/my-tasks' ? <CountBadge value={taskCount} /> : href === '/notifications' ? <CountBadge value={unreadCount} tone="primary" /> : null;

  return (
    <>
      {/* Sidebar máy tính */}
      <aside
        aria-label="Điều hướng chính"
        className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex"
      >
        <Link href="/my-tasks" className="flex h-14 items-center gap-2.5 px-4" aria-label="QCC Agency – Việc của tôi">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-[13px] font-semibold text-primary-foreground">
            Q
          </span>
          <span className="text-sm font-semibold tracking-tight">QCC Agency</span>
        </Link>

        <nav className="flex flex-1 flex-col gap-0.5 px-2 py-2">
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-sidebar-foreground transition-colors',
                  'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  active && 'bg-sidebar-accent text-sidebar-accent-foreground',
                )}
              >
                <item.icon className={cn('size-4', active ? 'text-primary' : 'text-muted-foreground')} />
                {item.label}
                {countFor(item.href)}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-sidebar-border p-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-sidebar-accent"
              >
                <Avatar className="size-7">
                  <AvatarFallback className="bg-accent text-xs font-medium text-accent-foreground">
                    {initials(user?.name)}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{user?.name ?? 'Bạn'}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {member ? WORKSPACE_ROLE_LABELS[member.role] : ''}
                  </span>
                </span>
                <ChevronsUpDown className="size-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <p className="text-sm font-medium">{user?.name}</p>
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
      </aside>

      {/* Thanh điều hướng điện thoại */}
      <nav
        aria-label="Điều hướng"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {items.filter((item) => item.mobile).map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <item.icon className="size-5" />
              {item.label}
              {item.href === '/notifications' && unreadCount > 0 ? (
                <span className="absolute top-2 left-1/2 ml-2 size-2 rounded-full bg-primary" aria-label={`${unreadCount} thông báo chưa đọc`} />
              ) : null}
            </Link>
          );
        })}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className={cn(
                'flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                items.some((item) => !item.mobile && isActive(pathname, item.href)) ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Menu className="size-5" />
              Thêm
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <SheetHeader>
              <SheetTitle className="text-left">{user?.name ?? 'Tài khoản'}</SheetTitle>
              <p className="text-left text-xs text-muted-foreground">{user?.email}</p>
            </SheetHeader>
            <div className="flex flex-col gap-1 px-4">
              {items.filter((item) => !item.mobile).map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-muted"
                >
                  <item.icon className="size-5 text-muted-foreground" />
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={onLogout}
                disabled={loggingOut}
                className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-destructive hover:bg-muted"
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
