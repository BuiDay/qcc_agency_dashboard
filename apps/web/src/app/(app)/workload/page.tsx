'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/auth-provider';
import Link from 'next/link';
import { listWorkload, WorkloadItem } from '@/features/workload/api/workload-api';

export default function WorkloadPage() {
  const { member } = useAuth();
  const [items, setItems] = useState<WorkloadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const allowed =
    member !== null &&
    (
      member.role === 'admin' ||
      member.role === 'leader' ||
      member.role === 'staff' ||
      member.role === 'content' ||
      member.role === 'edit' ||
      member.role === 'design'
    );

  useEffect(() => {
    if (!allowed) return;
    setLoading(true);
    listWorkload().then(setItems).catch(() => setError('Không thể tải workload.')).finally(() => setLoading(false));
  }, [allowed]);

  if (!allowed) {
    return <main className="mytasks-main members-denied"><section><span>!</span><h1>Bạn không có quyền xem workload</h1><Link href="/my-tasks">Quay lại Việc của tôi</Link></section></main>;
  }

  return (
    <main className="mytasks-main">
      <header className="mytasks-topbar"><div className="breadcrumb"><span>Quản trị</span><strong>Workload</strong></div></header>
      <div className="mytasks-content">
        <div className="mytasks-heading"><div><p className="page-eyebrow">TẢI CÔNG VIỆC</p><h1>Workload<span className="heading-period">.</span></h1><p className="page-description">Tổng quan task đang xử lý theo từng thành viên.</p></div></div>
        {loading ? <div className="members-skeleton">{[0,1,2].map((item) => <span key={item} />)}</div> : error ? (
          <section className="mytasks-empty" role="alert"><h2>Không thể tải workload</h2><p>{error}</p></section>
        ) : items.length === 0 ? (
          <section className="mytasks-empty"><h2>Chưa có dữ liệu workload</h2><p>Hãy giao task để bắt đầu theo dõi tải công việc.</p></section>
        ) : (
          <div className="workload-list">
            {items.map((item) => (
              <article className="workload-card" key={item.userId}>
                <div className="workload-person"><span>{item.name.slice(0,1).toUpperCase()}</span><div><h2>{item.name}</h2><p>{item.email}</p></div></div>
                <div className="workload-metrics"><span><strong>{item.inProgress}</strong>Đang làm</span><span><strong>{item.pending}</strong>Chờ nhận</span><span><strong>{item.dueToday}</strong>Hôm nay</span><span className="metric-danger"><strong>{item.overdue}</strong>Quá hạn</span><span><strong>{item.done}</strong>Hoàn thành</span></div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
