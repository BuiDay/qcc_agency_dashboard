'use client';

import { useEffect, useState } from 'react';
import { ApiNotification, listNotifications, markAllNotificationsRead, markNotificationRead } from '@/features/notifications/api/notifications-api';

export default function NotificationsPage() {
  const [items, setItems] = useState<ApiNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try { setItems(await listNotifications()); }
    catch { setError('Không thể tải thông báo.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  return (
    <main className="mytasks-main">
      <header className="mytasks-topbar"><div className="breadcrumb"><span>Công việc</span><strong>Thông báo</strong></div></header>
      <div className="mytasks-content">
        <div className="mytasks-heading"><div><p className="page-eyebrow">CẬP NHẬT GẦN ĐÂY</p><h1>Thông báo<span className="heading-period">.</span></h1></div><button type="button" className="members-primary-button" onClick={async () => { await markAllNotificationsRead(); await load(); }}>Đánh dấu tất cả đã đọc</button></div>
        {loading ? <div className="members-skeleton">{[0,1,2].map((item) => <span key={item} />)}</div> : error ? (
          <section className="mytasks-empty" role="alert"><h2>Không thể tải thông báo</h2><p>{error}</p><button className="empty-action" type="button" onClick={() => void load()}>Thử lại</button></section>
        ) : items.length === 0 ? (
          <section className="mytasks-empty"><h2>Chưa có thông báo</h2><p>Các cập nhật liên quan đến công việc của bạn sẽ xuất hiện tại đây.</p></section>
        ) : (
          <div className="notification-list">
            {items.map((item) => (
              <article className={`notification-card ${item.readAt ? '' : 'is-unread'}`} key={item._id}>
                <span className="notification-dot" />
                <div><h2>{item.title}</h2><p>{item.body}</p><small>{new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.createdAt))}</small></div>
                {!item.readAt ? <button type="button" onClick={async () => { await markNotificationRead(item._id); await load(); }}>Đã đọc</button> : null}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
