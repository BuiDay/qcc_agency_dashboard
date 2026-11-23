'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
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

type ModalState =
  | { kind: 'create' }
  | { kind: 'edit'; project: ApiProject }
  | { kind: 'members'; project: ApiProject }
  | null;

export default function ProjectsPage() {
  const { member: currentMember, user: currentUser } = useAuth();
  const isAdmin = currentMember?.role === 'admin';
  const [projects, setProjects] = useState<ApiProject[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [modal, setModal] = useState<ModalState>(null);
  const [name, setName] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [leaderIds, setLeaderIds] = useState<string[]>([]);
  const [memberIds, setMemberIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projectList, memberList] = await Promise.all([
        listProjects(true),
        isAdmin ? listMembers() : Promise.resolve([]),
      ]);
      setProjects(projectList);
      setMembers(memberList.filter((item) => item.active));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải dự án.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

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
    setModal({ kind: 'create' });
  }

  function openEdit(project: ApiProject) {
    setName(project.name);
    setServiceType(project.serviceType ?? '');
    setLeaderIds(project.leaderIds);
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
        });
        setNotice('Đã tạo dự án');
      } else if (modal.kind === 'edit') {
        await updateProject(modal.project._id, {
          name: name.trim(),
          serviceType: serviceType.trim() || undefined,
          leaderIds,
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

  const visibleProjects = projects.filter((project) => tab === 'archived' ? project.archived : !project.archived);

  return (
    <>
      <main className="mytasks-main">
        <header className="mytasks-topbar">
          <div className="breadcrumb"><span>Công việc</span><strong>Dự án</strong></div>
        </header>
        <div className="mytasks-content">
          <div className="mytasks-heading">
            <div>
              <p className="page-eyebrow">QUẢN LÝ CÔNG VIỆC</p>
              <h1>Dự án<span className="heading-period">.</span></h1>
              <p className="page-description">Tạo và theo dõi dự án của agency.</p>
            </div>
            {isAdmin ? <button type="button" className="members-primary-button" onClick={openCreate}>＋ Tạo dự án</button> : null}
          </div>

          <div className="project-tabs">
            <button type="button" className={tab === 'active' ? 'active' : ''} onClick={() => setTab('active')}>
              Đang hoạt động <span>{projects.filter((item) => !item.archived).length}</span>
            </button>
            {isAdmin ? (
              <button type="button" className={tab === 'archived' ? 'active' : ''} onClick={() => setTab('archived')}>
                Đã lưu trữ <span>{projects.filter((item) => item.archived).length}</span>
              </button>
            ) : null}
          </div>

          {loading ? (
            <div className="members-skeleton" aria-busy="true">{[0, 1, 2].map((item) => <span key={item} />)}</div>
          ) : error ? (
            <section className="mytasks-empty" role="alert"><h2>Không thể tải dự án</h2><p>{error}</p><button className="empty-action" type="button" onClick={() => void load()}>Thử lại</button></section>
          ) : visibleProjects.length === 0 ? (
            <section className="mytasks-empty"><h2>{tab === 'active' ? 'Chưa có dự án nào' : 'Chưa có dự án lưu trữ'}</h2><p>{tab === 'active' ? 'Tạo dự án đầu tiên để bắt đầu phân công công việc.' : 'Dự án đã lưu trữ sẽ xuất hiện tại đây.'}</p></section>
          ) : (
            <div className="project-grid">
              {visibleProjects.map((project) => {
                const isProjectLeader = project.leaderIds.includes(currentUser?.id ?? '');
                const canManageMembers = isAdmin || isProjectLeader;
                return (
                  <article className="project-card" key={project._id}>
                    <span className="project-card-mark">{project.name.slice(0, 1).toUpperCase()}</span>
                    <div className="project-card-copy">
                      <p>{project.serviceType || 'Dự án agency'}</p>
                      <h2>{project.name}</h2>
                      <span>{project.memberIds.length} thành viên · {project.leaderIds.length} Leader</span>
                      <div className="project-card-actions">
                        {isAdmin ? (
                          <>
                            <button type="button" onClick={() => openEdit(project)} disabled={busy}>Sửa</button>
                            {project.archived
                              ? <button type="button" onClick={() => void handleRestore(project)} disabled={busy}>Khôi phục</button>
                              : <button type="button" className="project-danger" onClick={() => void handleArchive(project)} disabled={busy}>Lưu trữ</button>}
                          </>
                        ) : null}
                        {canManageMembers && !project.archived ? (
                          <button type="button" onClick={() => openMembers(project)} disabled={busy}>Thêm thành viên</button>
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
          <form className="project-modal" role="dialog" aria-modal="true" onSubmit={handleSubmit}>
            <button type="button" className="modal-close" onClick={() => setModal(null)} disabled={busy}>×</button>
            <p className="modal-eyebrow">THÔNG TIN DỰ ÁN</p>
            <h2>{modal.kind === 'create' ? 'Tạo dự án mới' : modal.kind === 'edit' ? 'Sửa dự án' : 'Thêm thành viên'}</h2>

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
              <button type="button" className="modal-cancel" onClick={() => setModal(null)} disabled={busy}>Hủy</button>
              <button type="submit" className="modal-submit" disabled={busy || (modal.kind !== 'members' ? !name.trim() || !leaderIds.length : !memberIds.length)}>
                {busy ? 'Đang lưu...' : modal.kind === 'create' ? 'Tạo dự án' : modal.kind === 'edit' ? 'Lưu thay đổi' : 'Thêm thành viên'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
