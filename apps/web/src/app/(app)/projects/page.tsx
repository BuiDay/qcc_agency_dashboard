'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/features/auth/auth-provider';
import { listMembers, WorkspaceMember } from '@/features/members/api/members-api';
import {
  ApiProject,
  addProjectMembers,
  archiveProject,
  createProject,
  listProjects,
  restoreProject,
  updateProject,
} from '@/features/projects/api/projects-api';
import { listMyTasks } from '@/features/tasks/api/tasks-api';

type ModalState =
  | { kind: 'create' }
  | { kind: 'edit'; project: ApiProject }
  | { kind: 'members'; project: ApiProject }
  | null;

export default function ProjectsPage() {
  const { member: currentMember, user: currentUser } = useAuth();
  const isAdmin = currentMember?.role === 'admin';
  const currentUserId = currentUser?.id;
  const [projects, setProjects] = useState<ApiProject[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<ModalState>(null);
  const [name, setName] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [leaderIds, setLeaderIds] = useState<string[]>([]);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [supervisorIds, setSupervisorIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    if (!isAdmin && !currentUserId) return;
    setLoading(true);
    setError('');
    try {
      const myTasksRequest = isAdmin
        ? Promise.resolve([])
        : currentUserId
          ? listMyTasks(currentUserId)
          : Promise.resolve([]);
      const [projectList, memberList, myTasks] = await Promise.all([
        listProjects(isAdmin),
        isAdmin ? listMembers() : Promise.resolve([]),
        myTasksRequest,
      ]);
      if (isAdmin) {
        setProjects(projectList);
      } else {
        const assignedProjectIds = new Set(myTasks.map((task) => task.projectId));
        setProjects(projectList.filter((project) =>
          project.leaderIds.includes(currentUserId ?? '') ||
          assignedProjectIds.has(project._id),
        ));
      }
      setMembers(memberList.filter((item) => item.active));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải dự án.');
    } finally {
      setLoading(false);
    }
  }, [currentUserId, isAdmin]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function openCreate() {
    setName('');
    setServiceType('');
    setLeaderIds([]);
    setMemberIds([]);
    setSupervisorIds([]);
    setModal({ kind: 'create' });
  }

  function openEdit(project: ApiProject) {
    setName(project.name);
    setServiceType(project.serviceType ?? '');
    setLeaderIds(project.leaderIds);
    setSupervisorIds(project.supervisorIds ?? []);
    setModal({ kind: 'edit', project });
  }

  function openMembers(project: ApiProject) {
    setMemberIds([]);
    setError('');
    setModal({ kind: 'members', project });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal) return;
    setBusy(true);
    setError('');
    try {
      if (modal.kind === 'create') {
        await createProject({
          name: name.trim(),
          serviceType: serviceType.trim() || undefined,
          leaderIds,
          memberIds,
          supervisorIds,
        });
        setNotice('Đã tạo dự án');
      } else if (modal.kind === 'edit') {
        await updateProject(modal.project._id, {
          name: name.trim(),
          serviceType: serviceType.trim() || undefined,
          leaderIds,
          supervisorIds,
        });
        setNotice('Đã cập nhật dự án');
      } else {
        if (!memberIds.length) throw new Error('VALIDATION_FAILED');
        await addProjectMembers(modal.project._id, memberIds);
        setNotice('Đã thêm thành viên');
      }
      setModal(null);
      await load();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Không thể lưu dự án.');
    } finally {
      setBusy(false);
    }
  }

  async function handleArchive(project: ApiProject) {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await archiveProject(project._id);
      setNotice('Đã lưu trữ dự án');
      await load();
    } catch {
      setNotice('Không thể lưu trữ dự án');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(project: ApiProject) {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await restoreProject(project._id);
      setNotice('Đã khôi phục dự án');
      await load();
    } catch {
      setNotice('Không thể khôi phục dự án');
    } finally {
      setBusy(false);
    }
  }

  function toggleSelection(value: string, selected: string[], setter: (value: string[]) => void) {
    setter(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  const activeProjects = projects.filter((project) => !project.archived);
  const archivedProjects = projects.filter((project) => project.archived);
  const searchTerm = search.trim().toLocaleLowerCase('vi');
  const hasSearch = searchTerm.length > 0;
  const visibleProjects = projects.filter((project) => {
    const matchesTab = tab === 'archived' ? project.archived : !project.archived;
    const searchText = `${project.name} ${project.serviceType ?? ''}`.toLocaleLowerCase('vi');
    return matchesTab && searchText.includes(searchTerm);
  });

  return (
    <>
      <main className="mytasks-main">
        <header className="mytasks-topbar">
          <div className="breadcrumb"><span>Công việc</span><strong>Dự án</strong></div>
        </header>
        <div className="mytasks-content">
          <div className="mytasks-heading projects-heading">
            <div>
              <p className="page-eyebrow">KHÔNG GIAN LÀM VIỆC</p>
              <h1>Dự án<span className="heading-period">.</span></h1>
              <p className="page-description">Quản lý dự án, đội ngũ và trạng thái triển khai.</p>
            </div>
            {isAdmin ? (
              <button type="button" className="projects-create-button" onClick={openCreate}>
                <span aria-hidden="true">＋</span>
                Tạo dự án
              </button>
            ) : null}
          </div>

          <section className="projects-summary" aria-label="Tổng quan dự án" aria-busy={loading}>
            <article>
              <span className="projects-summary-icon projects-summary-icon-total" aria-hidden="true">▦</span>
              <div><small>Tổng dự án</small><strong>{loading ? '—' : projects.length}</strong></div>
            </article>
            <article>
              <span className="projects-summary-icon projects-summary-icon-active" aria-hidden="true">↗</span>
              <div><small>Đang hoạt động</small><strong>{loading ? '—' : activeProjects.length}</strong></div>
            </article>
            <article>
              <span className="projects-summary-icon projects-summary-icon-archived" aria-hidden="true">✓</span>
              <div><small>Đã lưu trữ</small><strong>{loading ? '—' : archivedProjects.length}</strong></div>
            </article>
          </section>

          <div className="projects-toolbar">
            <div className="project-tabs" role="group" aria-label="Lọc dự án">
              <button
                type="button"
                aria-pressed={tab === 'active'}
                className={tab === 'active' ? 'active' : ''}
                onClick={() => setTab('active')}
              >
                Đang hoạt động <span>{activeProjects.length}</span>
              </button>
              {isAdmin ? (
                <button
                  type="button"
                  aria-pressed={tab === 'archived'}
                  className={tab === 'archived' ? 'active' : ''}
                  onClick={() => setTab('archived')}
                >
                  Đã lưu trữ <span>{archivedProjects.length}</span>
                </button>
              ) : null}
            </div>
            <label className="projects-search">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <circle cx="10.8" cy="10.8" r="6.8" />
                <path d="m16 16 4.5 4.5" />
              </svg>
              <span className="sr-only">Tìm dự án</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm theo tên hoặc dịch vụ"
              />
            </label>
          </div>

          {loading ? (
            <div className="projects-skeleton" aria-busy="true" aria-label="Đang tải dự án">
              {[0, 1, 2].map((item) => (
                <div className="projects-skeleton-card" key={item}>
                  <span />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          ) : error ? (
            <section className="mytasks-empty" role="alert"><h2>Không thể tải dự án</h2><p>{error}</p><button className="empty-action" type="button" onClick={() => void load()}>Thử lại</button></section>
          ) : visibleProjects.length === 0 ? (
            <section className="projects-empty">
              <span aria-hidden="true">{hasSearch ? '⌕' : '▦'}</span>
              <h2>
                {hasSearch
                  ? 'Không tìm thấy dự án phù hợp'
                  : !isAdmin
                    ? 'Chưa có dự án có task được giao cho bạn'
                    : tab === 'active'
                      ? 'Chưa có dự án nào'
                      : 'Chưa có dự án lưu trữ'}
              </h2>
              <p>
                {hasSearch
                  ? 'Thử từ khóa khác hoặc xóa nội dung tìm kiếm.'
                  : !isAdmin
                    ? 'Dự án sẽ xuất hiện tại đây khi có task được giao cho bạn.'
                    : tab === 'active'
                      ? 'Tạo dự án đầu tiên để bắt đầu phân công công việc.'
                      : 'Dự án đã lưu trữ sẽ xuất hiện tại đây.'}
              </p>
              {hasSearch ? (
                <button type="button" className="projects-secondary-button" onClick={() => setSearch('')}>Xóa tìm kiếm</button>
              ) : isAdmin && tab === 'active' ? (
                <button type="button" className="projects-create-button" onClick={openCreate}>
                  <span aria-hidden="true">＋</span>
                  Tạo dự án
                </button>
              ) : null}
            </section>
          ) : (
            <div className="project-grid">
              {visibleProjects.map((project) => {
                const isProjectLeader = project.leaderIds.includes(currentUser?.id ?? '');
                const canManageMembers = isAdmin || isProjectLeader;
                return (
                  <article className="project-card" key={project._id}>
                    <div className="project-card-heading">
                      <span className="project-card-mark">{project.name.slice(0, 1).toUpperCase()}</span>
                      <span className={`project-status ${project.archived ? 'is-archived' : 'is-active'}`}>
                        <span aria-hidden="true" />
                        {project.archived ? 'Đã lưu trữ' : 'Đang hoạt động'}
                      </span>
                    </div>
                    <div className="project-card-copy">
                      <p className="project-service">{project.serviceType || 'Chưa phân loại'}</p>
                      <h2>{project.name}</h2>
                      <div className="project-card-meta">
                        <span><strong>{project.memberIds.length}</strong> thành viên</span>
                        <span className="project-meta-divider" aria-hidden="true" />
                        <span><strong>{project.leaderIds.length}</strong> Leader</span>
                      </div>
                      <div className="project-card-actions">
                        {!project.archived ? (
                          <Link className="project-action-open" href={`/projects/${project._id}`}>
                            Mở dự án
                          </Link>
                        ) : null}
                        {isAdmin ? (
                          <>
                            <button type="button" className="project-action-secondary" onClick={() => openEdit(project)} disabled={busy}>Chỉnh sửa</button>
                            {project.archived
                              ? <button type="button" className="project-action-primary" onClick={() => void handleRestore(project)} disabled={busy}>Khôi phục</button>
                              : <button type="button" className="project-action-danger" onClick={() => void handleArchive(project)} disabled={busy}>Lưu trữ</button>}
                          </>
                        ) : null}
                        {canManageMembers && !project.archived ? (
                          <button type="button" className={isAdmin ? 'project-action-secondary' : 'project-action-primary'} onClick={() => openMembers(project)} disabled={busy}>Thêm thành viên</button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {notice ? <div className="task-toast" role="status">{notice}</div> : null}

      {modal ? (
        <div className="task-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setModal(null);
        }}>
          <form className="project-modal" role="dialog" aria-modal="true" aria-labelledby="project-modal-title" onSubmit={handleSubmit}>
            <button type="button" className="modal-close" aria-label="Đóng" onClick={() => setModal(null)} disabled={busy}>×</button>
            <p className="modal-eyebrow">THÔNG TIN DỰ ÁN</p>
            <h2 id="project-modal-title">{modal.kind === 'create' ? 'Tạo dự án mới' : modal.kind === 'edit' ? 'Sửa dự án' : 'Thêm thành viên'}</h2>

            {modal.kind !== 'members' ? (
              <>
                <label>Tên dự án *
                  <input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} />
                </label>
                <label>Loại dịch vụ
                  <input maxLength={100} value={serviceType} onChange={(event) => setServiceType(event.target.value)} placeholder="Content, Social, Production..." />
                </label>
                <fieldset>
                  <legend>Leader dự án *</legend>
                  <div className="project-member-list">
                    {members.filter((item) => item.role !== 'admin' && item.role !== 'client').map((item) => (
                      <label key={item.userId}>
                        <input
                          type="checkbox"
                          checked={leaderIds.includes(item.userId)}
                          onChange={() => toggleSelection(item.userId, leaderIds, setLeaderIds)}
                        />
                        <span><strong>{item.name}</strong><small>{item.role}</small></span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                {modal.kind === 'create' ? (
                  <fieldset>
                    <legend>Thành viên</legend>
                    <div className="project-member-list">
                      {members.filter((item) => item.role !== 'admin' && item.role !== 'client').map((item) => (
                        <label key={item.userId}>
                          <input
                            type="checkbox"
                            checked={memberIds.includes(item.userId)}
                            onChange={() => toggleSelection(item.userId, memberIds, setMemberIds)}
                          />
                          <span><strong>{item.name}</strong><small>{item.role}</small></span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : null}
                <fieldset>
                  <legend>Người giám sát (Admin)</legend>
                  <div className="project-member-list">
                    {members.filter((item) => item.role === 'admin').map((item) => (
                      <label key={item.userId}>
                        <input
                          type="checkbox"
                          checked={supervisorIds.includes(item.userId)}
                          onChange={() => toggleSelection(
                            item.userId,
                            supervisorIds,
                            setSupervisorIds,
                          )}
                        />
                        <span><strong>{item.name}</strong><small>{item.email}</small></span>
                      </label>
                    ))}
                  </div>
                  <small>Admin được chọn sẽ được ghi nhận là người giám sát; quyền Admin không thay đổi.</small>
                </fieldset>
              </>
            ) : (
              <fieldset>
                <legend>Chọn thành viên để thêm</legend>
                <div className="project-member-list">
                  {members.filter((item) =>
                    item.role !== 'admin' &&
                    item.role !== 'client' &&
                    !modal.project.leaderIds.includes(item.userId) &&
                    !modal.project.memberIds.includes(item.userId),
                  ).map((item) => (
                    <label key={item.userId}>
                      <input
                        type="checkbox"
                        checked={memberIds.includes(item.userId)}
                        onChange={() => toggleSelection(item.userId, memberIds, setMemberIds)}
                      />
                      <span><strong>{item.name}</strong><small>{item.role}</small></span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {error ? <p className="members-form-error" role="alert">{error}</p> : null}
            <div className="modal-actions">
              <button type="button" className="projects-secondary-button" onClick={() => setModal(null)} disabled={busy}>Hủy</button>
              <button type="submit" className="projects-create-button" disabled={busy || (modal.kind !== 'members' ? !name.trim() || !leaderIds.length : !memberIds.length)}>
                {busy ? 'Đang lưu...' : modal.kind === 'create' ? 'Tạo dự án' : modal.kind === 'edit' ? 'Lưu thay đổi' : 'Thêm thành viên'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
