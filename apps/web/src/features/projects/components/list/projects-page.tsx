'use client';

import { useEffect, useState } from 'react';
import { Archive, FolderKanban, LayoutGrid, List, Plus, Search, TrendingUp } from 'lucide-react';
import { StatTile } from '@/components/app/stat-tile';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { AddMembersDialog, ProjectFormDialog } from './project-dialogs';
import { ProjectGrid, ProjectList } from './project-views';
import { useProjects } from './use-projects';

type Dialog = { kind: 'create' } | { kind: 'edit' | 'members'; project: ApiProject } | null;

export function ProjectsPage() {
  const state = useProjects();
  const { projects, members, loading, error, busy, isAdmin } = state;
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  // Kiểu xem: danh sách (mặc định) hoặc lưới; nhớ theo trình duyệt
  const [view, setView] = useState<'list' | 'grid'>('list');
  useEffect(() => {
    const saved = window.localStorage.getItem('qcc.projects.view');
    if (saved === 'grid' || saved === 'list') setView(saved);
  }, []);
  const changeView = (next: 'list' | 'grid') => {
    setView(next);
    window.localStorage.setItem('qcc.projects.view', next);
  };

  const active = projects.filter((project) => !project.archived);
  const archived = projects.filter((project) => project.archived);
  const keyword = search.trim().toLocaleLowerCase('vi');
  const shown = (tab === 'archived' ? archived : active).filter((project) =>
    `${project.name} ${project.serviceType ?? ''}`.toLocaleLowerCase('vi').includes(keyword),
  );
  const close = () => setDialog(null);
  const memberOf = new Map(members.map((person) => [person.userId, person]));
  const actions = {
    isAdmin,
    userId: state.userId,
    busy,
    onEdit: (project: ApiProject) => setDialog({ kind: 'edit', project }),
    onAddMembers: (project: ApiProject) => setDialog({ kind: 'members', project }),
    onArchive: (project: ApiProject) => void state.archive(project),
    onRestore: (project: ApiProject) => void state.restore(project),
  };

  return (
    <PageBody>
      <PageHeader
        eyebrow="Không gian làm việc"
        title="Dự án"
        description={isAdmin ? 'Quản lý dự án, đội ngũ và trạng thái triển khai.' : 'Dự án bạn phụ trách hoặc có task được giao.'}
        actions={isAdmin ? <Button size="lg" onClick={() => setDialog({ kind: 'create' })}><Plus />Tạo dự án</Button> : null}
      />

      <section aria-label="Tổng quan" className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Tổng dự án" value={loading ? '–' : projects.length} icon={LayoutGrid} tone="indigo" muteWhenZero={false} />
        <StatTile label="Đang hoạt động" value={loading ? '–' : active.length} icon={TrendingUp} tone="lime" muteWhenZero={false} />
        <StatTile label="Đã lưu trữ" value={loading ? '–' : archived.length} icon={Archive} tone="slate" muteWhenZero={false} />
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)} className="min-w-0 flex-1">
          <TabsList variant="line">
            <TabsTrigger value="active">Đang hoạt động <Count value={active.length} /></TabsTrigger>
            {isAdmin ? <TabsTrigger value="archived">Đã lưu trữ <Count value={archived.length} /></TabsTrigger> : null}
          </TabsList>
        </Tabs>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Tìm dự án" placeholder="Tìm theo tên hoặc dịch vụ" className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Tabs value={view} onValueChange={(value) => changeView(value as 'list' | 'grid')}>
            <TabsList className="h-10" aria-label="Kiểu xem">
              <TabsTrigger value="list" aria-label="Danh sách" title="Danh sách"><List /></TabsTrigger>
              <TabsTrigger value="grid" aria-label="Lưới" title="Lưới"><LayoutGrid /></TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-16 w-full rounded-2xl" />)}
        </div>
      ) : error ? (
        <EmptyState icon={FolderKanban} title="Không thể tải dự án" description={error} action={<Button variant="outline" onClick={() => void state.load()}>Thử lại</Button>} />
      ) : shown.length === 0 ? (
        keyword ? (
          <EmptyState icon={FolderKanban} title="Không tìm thấy dự án phù hợp" description="Thử từ khoá khác." action={<Button variant="outline" onClick={() => setSearch('')}>Xoá tìm kiếm</Button>} />
        ) : tab === 'archived' ? (
          <EmptyState icon={FolderKanban} title="Chưa có dự án lưu trữ" description="Dự án đã lưu trữ sẽ hiện ở đây." />
        ) : isAdmin ? (
          <EmptyState
            icon={FolderKanban}
            title="Chưa có dự án nào"
            description="Tạo dự án đầu tiên, gán Leader để bắt đầu phân công công việc."
            action={<Button onClick={() => setDialog({ kind: 'create' })}><Plus />Tạo dự án</Button>}
          />
        ) : (
          <EmptyState icon={FolderKanban} title="Chưa có dự án nào" description="Dự án sẽ hiện ở đây khi bạn được giao làm Leader hoặc được giao task." />
        )
      ) : (
        view === 'grid' ? (
          <ProjectGrid projects={shown} memberOf={memberOf} actions={actions} />
        ) : (
          <ProjectList projects={shown} memberOf={memberOf} actions={actions} />
        )
      )}

      {dialog?.kind === 'create' || dialog?.kind === 'edit' ? (
        <ProjectFormDialog
          key={dialog.kind === 'edit' ? dialog.project._id : 'create'}
          open
          project={dialog.kind === 'edit' ? dialog.project : null}
          members={members}
          busy={busy}
          onOpenChange={(open) => !open && close()}
          onSubmit={(input) => (dialog.kind === 'edit' ? state.update(dialog.project._id, input) : state.create(input))}
        />
      ) : null}
      {dialog?.kind === 'members' ? (
        <AddMembersDialog
          open
          project={dialog.project}
          busy={busy}
          onOpenChange={(open) => !open && close()}
          onSubmit={(ids) => state.addMembers(dialog.project._id, ids)}
        />
      ) : null}
    </PageBody>
  );
}

function Count({ value }: { value: number }) {
  return <span className="rounded-md bg-muted px-1.5 text-[11px] font-bold text-muted-foreground tabular-nums">{value}</span>;
}

