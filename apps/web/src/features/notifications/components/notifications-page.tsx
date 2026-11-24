'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, FolderKanban, MessageSquareWarning, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAppShell } from '@/features/app-shell/components/app-shell';
import {
  ApiNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/notifications/api/notifications-api';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageTitle, PageTopbar } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** Biểu tượng theo loại thông báo */
function iconFor(type: string) {
  if (type.startsWith('project.')) return type.includes('member') ? UserPlus : FolderKanban;
  if (type.includes('review') || type.includes('declined')) return MessageSquareWarning;
  return Bell;
}

const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function isToday(value: string) {
  return new Date(value).toDateString() === new Date().toDateString();
}

export function NotificationsPage() {
  const router = useRouter();
  const { refreshUnread } = useAppShell();
  const [items, setItems] = useState<ApiNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setItems(await listNotifications());
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unread = items.filter((item) => !item.readAt).length;

  async function markAll() {
    try {
      await markAllNotificationsRead();
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
      refreshUnread();
    } catch (markError) {
      toast.error(getErrorMessage(markError));
    }
  }

  /** Bấm thông báo: đánh dấu đã đọc rồi mở dự án/task liên quan */
  async function openItem(item: ApiNotification) {
    if (!item.readAt) {
      setItems((current) => current.map((n) => (n._id === item._id ? { ...n, readAt: new Date().toISOString() } : n)));
      void markNotificationRead(item._id).then(refreshUnread).catch(() => undefined);
    }
    if (item.projectId) router.push(`/projects/${item.projectId}${item.taskId ? `?task=${item.taskId}` : ''}`);
  }

  const groups = [
    { label: 'Hôm nay', items: items.filter((item) => isToday(item.createdAt)) },
    { label: 'Trước đó', items: items.filter((item) => !isToday(item.createdAt)) },
  ].filter((group) => group.items.length);

  return (
    <>
      <PageTopbar
        crumbs={[{ label: 'Thông báo' }]}
        actions={unread ? <Button size="sm" variant="outline" onClick={() => void markAll()}><CheckCheck />Đánh dấu đã đọc</Button> : null}
      />
      <PageBody className="max-w-3xl">
        <PageTitle title="Thông báo" description={unread ? `${unread} thông báo chưa đọc` : 'Bạn đã đọc hết thông báo.'} />
        {loading ? (
          <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-16 w-full" />)}</div>
        ) : error ? (
          <EmptyState icon={Bell} title="Không tải được thông báo" description={error} action={<Button variant="outline" onClick={() => void load()}>Thử lại</Button>} />
        ) : !items.length ? (
          <EmptyState icon={Bell} title="Chưa có thông báo" description="Khi được giao việc, được duyệt hay bị trả về, bạn sẽ thấy ở đây." />
        ) : (
          groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{group.label}</h2>
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {group.items.map((item) => {
                  const Icon = iconFor(item.type);
                  return (
                    <li key={item._id}>
                      <button
                        type="button"
                        onClick={() => void openItem(item)}
                        className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40', !item.readAt && 'bg-accent/40')}
                      >
                        <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', item.readAt ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary')}>
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block text-sm', !item.readAt && 'font-semibold')}>{item.title}</span>
                          <span className="block text-sm text-muted-foreground">{item.body}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground tabular-nums">
                          {isToday(item.createdAt) ? timeFormat.format(new Date(item.createdAt)) : dateFormat.format(new Date(item.createdAt))}
                          {!item.readAt ? <span className="size-2 rounded-full bg-primary" aria-label="Chưa đọc" /> : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </PageBody>
    </>
  );
}
