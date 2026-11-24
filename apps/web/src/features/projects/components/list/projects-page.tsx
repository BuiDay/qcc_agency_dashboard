'use client';

import { useState } from 'react';
import { FolderKanban, Plus, Search } from 'lucide-react';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AddMembersDialog, ProjectFormDialog } from './project-dialogs';
import { ProjectTable } from './project-table';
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

  return (
    <main className="flex w-full min-w-0 flex-col gap-4 px-4 py-5 md:px-8 md:py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Dự án</h1>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? 'Toàn bộ dự án của agency.' : 'Dự án bạn phụ trách hoặc có task được giao.'}
          </p>
        </div>
        {isAdmin ? (
          <Button onClick={() => setDialog({ kind: 'create' })}><Plus />Tạo dự án</Button>
        ) : null}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
          <TabsList>
            <TabsTrigger value="active">Đang hoạt động <Count value={active.length} /></TabsTrigger>
            {isAdmin ? <TabsTrigger value="archived">Lưu trữ <Count value={archived.length} /></TabsTrigger> : null}
          </TabsList>
        </Tabs>
        <div className="relative min-w-48 flex-1 sm:max-w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Tìm dự án" placeholder="Tìm theo tên hoặc dịch vụ…" className="h-9 pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-14 w-full" />)}
        </div>
      ) : error ? (
        <Empty title="Không thể tải dự án" description={error} action={<Button variant="outline" onClick={() => void state.load()}>Thử lại</Button>} />
      ) : shown.length === 0 ? (
        keyword ? (
          <Empty title="Không tìm thấy dự án phù hợp" description="Thử từ khoá khác." action={<Button variant="outline" onClick={() => setSearch('')}>Xoá tìm kiếm</Button>} />
        ) : tab === 'archived' ? (
          <Empty title="Chưa có dự án lưu trữ" description="Dự án đã lưu trữ sẽ hiện ở đây." />
        ) : isAdmin ? (
          <Empty
            title="Chưa có dự án nào"
            description="Tạo dự án đầu tiên, gán Leader để bắt đầu phân công công việc."
            action={<Button onClick={() => setDialog({ kind: 'create' })}><Plus />Tạo dự án</Button>}
          />
        ) : (
          <Empty title="Chưa có dự án nào" description="Dự án sẽ hiện ở đây khi bạn được giao làm Leader hoặc được giao task." />
        )
      ) : (
        <ProjectTable
          projects={shown}
          members={members}
          isAdmin={isAdmin}
          userId={state.userId}
          busy={busy}
          onEdit={(project) => setDialog({ kind: 'edit', project })}
          onAddMembers={(project) => setDialog({ kind: 'members', project })}
          onArchive={(project) => void state.archive(project)}
          onRestore={(project) => void state.restore(project)}
        />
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
    </main>
  );
}

function Count({ value }: { value: number }) {
  return <span className="text-xs text-muted-foreground tabular-nums">{value}</span>;
}

function Empty({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <section className="grid place-items-center gap-2 rounded-lg border border-dashed px-4 py-16 text-center">
      <FolderKanban className="size-8 text-muted-foreground/60" />
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </section>
  );
}
