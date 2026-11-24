'use client';

import { useState } from 'react';
import { Archive, FolderKanban, LayoutGrid, Plus, Search, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { AddMembersDialog, ProjectFormDialog } from './project-dialogs';
import { ProjectCard } from './project-card';
import { useProjects } from './use-projects';

type Dialog = { kind: 'create' } | { kind: 'edit' | 'members'; project: ApiProject } | null;

export function ProjectsPage() {
  const state = useProjects();
  const { projects, members, loading, error, busy, isAdmin } = state;
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);

  const active = projects.filter((project) => !project.archived);
  const archived = projects.filter((project) => project.archived);
  const keyword = search.trim().toLocaleLowerCase('vi');
  const shown = (tab === 'archived' ? archived : active).filter((project) =>
    `${project.name} ${project.serviceType ?? ''}`.toLocaleLowerCase('vi').includes(keyword),
  );
  const close = () => setDialog(null);
  const nameOf = new Map(members.map((person) => [person.userId, person.name]));

  return (
    <PageBody>
      <PageHeader
        eyebrow="Không gian làm việc"
        title="Dự án"
        description={isAdmin ? 'Quản lý dự án, đội ngũ và trạng thái triển khai.' : 'Dự án bạn phụ trách hoặc có task được giao.'}
        actions={isAdmin ? <Button size="lg" onClick={() => setDialog({ kind: 'create' })}><Plus />Tạo dự án</Button> : null}
      />

      <section aria-label="Tổng quan" className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Tổng dự án', value: projects.length, icon: LayoutGrid, tone: 'bg-accent text-primary' },
          { label: 'Đang hoạt động', value: active.length, icon: TrendingUp, tone: 'bg-highlight text-highlight-foreground' },
          { label: 'Đã lưu trữ', value: archived.length, icon: Archive, tone: 'bg-muted text-muted-foreground' },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-card">
            <span className={cn('grid size-11 place-items-center rounded-xl', item.tone)}><item.icon className="size-5" /></span>
            <div>
              <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
              <p className="text-2xl font-extrabold tracking-tight tabular-nums">{loading ? '–' : item.value}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)} className="min-w-0 flex-1">
          <TabsList variant="line">
            <TabsTrigger value="active">Đang hoạt động <Count value={active.length} /></TabsTrigger>
            {isAdmin ? <TabsTrigger value="archived">Đã lưu trữ <Count value={archived.length} /></TabsTrigger> : null}
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Tìm dự án" placeholder="Tìm theo tên hoặc dịch vụ" className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-52 w-full rounded-2xl" />)}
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((project) => (
            <ProjectCard
              key={project._id}
              project={project}
              nameOf={nameOf}
              isAdmin={isAdmin}
              userId={state.userId}
              busy={busy}
              onEdit={() => setDialog({ kind: 'edit', project })}
              onAddMembers={() => setDialog({ kind: 'members', project })}
              onArchive={() => void state.archive(project)}
              onRestore={() => void state.restore(project)}
            />
          ))}
        </div>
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

