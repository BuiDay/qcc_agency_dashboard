'use client';

import { useMemo, useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import { MoreHorizontal, Pencil, Plus, Power, Search, ShieldAlert, UsersRound } from 'lucide-react';
import type { WorkspaceMember } from '@/features/members/api/members-api';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { UserAvatar } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WORKSPACE_ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { ASSIGNABLE_ROLES, MemberFormDialog, MemberStatusDialog } from './member-dialogs';
import { useMembers } from './use-members';

type Dialog = { kind: 'create' } | { kind: 'edit' | 'status'; member: WorkspaceMember } | null;

const ROLE_TONE: Partial<Record<WorkspaceRole, string>> = {
  [WorkspaceRole.Admin]: 'bg-gradient-to-r from-primary to-violet-500 text-white',
  [WorkspaceRole.Leader]: 'bg-amber-400 text-amber-950',
  [WorkspaceRole.Designer]: 'bg-pink-500 text-white',
  [WorkspaceRole.Editor]: 'bg-sky-500 text-white',
  [WorkspaceRole.ContentWriter]: 'bg-emerald-500 text-white',
};

/** Trang Nhân sự (chỉ Admin): tạo tài khoản, đổi vai trò, tạm ngưng */
export function MembersPage() {
  const state = useMembers();
  const { members, isAdmin, currentUserId } = state;
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<'all' | WorkspaceRole>('all');
  const [status, setStatus] = useState<'active' | 'disabled' | 'all'>('active');
  const [dialog, setDialog] = useState<Dialog>(null);

  const shown = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('vi');
    return members.filter(
      (item) =>
        `${item.name} ${item.email}`.toLocaleLowerCase('vi').includes(keyword) &&
        (role === 'all' || item.role === role) &&
        (status === 'all' || (status === 'active' ? item.active : !item.active)),
    );
  }, [members, role, search, status]);

  if (!isAdmin) {
    return (
      <PageBody>
        <EmptyState icon={ShieldAlert} title="Bạn không có quyền quản lý nhân sự" description="Chỉ Admin workspace truy cập được khu vực này." />
      </PageBody>
    );
  }

  const activeCount = members.filter((item) => item.active).length;

  return (
    <>
      <PageBody>
        <PageHeader
          eyebrow="Quản trị workspace"
          title="Nhân sự"
          description={`${activeCount} người đang hoạt động · ${members.length - activeCount} tạm ngưng`}
          actions={<Button onClick={() => setDialog({ kind: 'create' })}><Plus />Thêm nhân sự</Button>}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={status} onValueChange={(value) => setStatus(value as typeof status)}>
            <TabsList>
              <TabsTrigger value="active">Đang hoạt động</TabsTrigger>
              <TabsTrigger value="disabled">Tạm ngưng</TabsTrigger>
              <TabsTrigger value="all">Tất cả</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="relative min-w-48 flex-1 sm:max-w-72">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Tìm nhân sự" placeholder="Tìm tên hoặc email…" className="h-9 pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={role} onValueChange={(value) => setRole(value as typeof role)}>
            <SelectTrigger className="h-9 w-44" aria-label="Lọc vai trò"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi vai trò</SelectItem>
              {ASSIGNABLE_ROLES.map((item) => <SelectItem key={item} value={item}>{WORKSPACE_ROLE_LABELS[item]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {state.loading ? (
          <div className="space-y-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-14 w-full" />)}</div>
        ) : state.error ? (
          <EmptyState icon={UsersRound} title="Không tải được nhân sự" description={state.error} action={<Button variant="outline" onClick={() => void state.load()}>Thử lại</Button>} />
        ) : !shown.length ? (
          <EmptyState icon={UsersRound} title="Không có nhân sự phù hợp" description="Thử đổi bộ lọc hoặc từ khoá." />
        ) : (
          <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
            <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem] gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
              <span>Thành viên</span><span>Vai trò</span><span>Trạng thái</span><span />
            </div>
            <ul className="divide-y">
              {shown.map((item) => {
                const isSelf = item.userId === currentUserId;
                return (
                  <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto_2.5rem] items-center gap-4 px-4 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem]">
                    <div className={cn('flex min-w-0 items-center gap-3', !item.active && 'opacity-60')}>
                      <UserAvatar name={item.name} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.name}{isSelf ? <span className="font-normal text-muted-foreground"> (bạn)</span> : null}</p>
                        <p className="truncate text-xs text-muted-foreground">{item.email}</p>
                      </div>
                    </div>
                    <span>
                      <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', ROLE_TONE[item.role] ?? 'bg-muted text-muted-foreground')}>
                        {WORKSPACE_ROLE_LABELS[item.role]}
                      </span>
                    </span>
                    <span className="hidden items-center gap-1.5 text-sm md:flex">
                      <span className={cn('size-2 rounded-full', item.active ? 'bg-success' : 'bg-muted-foreground/40')} />
                      {item.active ? 'Đang hoạt động' : 'Tạm ngưng'}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={`Thao tác với ${item.name}`}><MoreHorizontal /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem onSelect={() => setDialog({ kind: 'edit', member: item })}><Pencil />Sửa thông tin</DropdownMenuItem>
                        {!isSelf ? (
                          <DropdownMenuItem
                            variant={item.active ? 'destructive' : 'default'}
                            onSelect={() => setDialog({ kind: 'status', member: item })}
                          >
                            <Power />{item.active ? 'Tạm ngưng' : 'Kích hoạt lại'}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </PageBody>

      {dialog?.kind === 'create' || dialog?.kind === 'edit' ? (
        <MemberFormDialog
          member={dialog.kind === 'edit' ? dialog.member : null}
          isSelf={dialog.kind === 'edit' && dialog.member.userId === currentUserId}
          busy={state.busy}
          onClose={() => setDialog(null)}
          onSubmit={(input) => (dialog.kind === 'edit' ? state.update(dialog.member, input) : state.create(input))}
        />
      ) : null}
      {dialog?.kind === 'status' ? (
        <MemberStatusDialog
          member={dialog.member}
          busy={state.busy}
          onClose={() => setDialog(null)}
          onConfirm={() => state.setActive(dialog.member, !dialog.member.active)}
        />
      ) : null}
    </>
  );
}
