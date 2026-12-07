'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, ClipboardCheck, FolderKanban, MessageCircle, MessageSquareWarning, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAppShell } from '@/features/app-shell/components/app-shell';
import {
  ApiNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/notifications/api/notifications-api';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader, SectionTitle } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusDot } from '@/features/tasks/components/task-status';
import { projectColor, UserAvatar } from '@/components/app/user-avatar';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { ZaloConnectCard } from '@/features/zalo/components/zalo-connect-card';

/** Biểu tượng + màu theo loại thông báo */
function iconFor(type: string) {
  if (type.startsWith('project.')) {
    return type.includes('member')
      ? { icon: UserPlus, tone: 'bg-emerald-100 text-emerald-700' }
      : { icon: FolderKanban, tone: 'bg-sky-100 text-sky-700' };
  }
  if (type === 'task.review_requested') return { icon: ClipboardCheck, tone: 'bg-orange-100 text-orange-700' };
  if (type === 'task.commented') return { icon: MessageCircle, tone: 'bg-sky-100 text-sky-700' };
  if (type.includes('review') || type.includes('declined')) return { icon: MessageSquareWarning, tone: 'bg-amber-100 text-amber-700' };
  if (type.includes('cycle') || type.includes('delay')) return { icon: Bell, tone: 'bg-violet-100 text-violet-700' };
  return { icon: Bell, tone: 'bg-indigo-100 text-primary' };
}

const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Dòng ngữ cảnh: dự án · đợt · task (trạng thái hiện tại) · người thực hiện */
function NotificationContext({ item }: { item: ApiNotification }) {
  if (!item.projectName && !item.taskTitle && !item.actorName) return null;
  return (
    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
      {item.projectName ? (
        <span className="inline-flex max-w-full items-center gap-1.5 font-semibold text-foreground/80">
          <span className={cn('grid size-4 shrink-0 place-items-center rounded text-[9px] font-extrabold', projectColor(item.projectName).tile)}>
            {item.projectName.trim().charAt(0).toLocaleUpperCase('vi')}
          </span>
          <span className="truncate">{item.projectName}</span>
        </span>
      ) : null}
      {item.cycleName ? <span className="text-muted-foreground">Đợt {item.cycleName}</span> : null}
      {item.taskTitle ? (
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-foreground/80">
          {item.taskStatusType ? <StatusDot status={item.taskStatusType} /> : null}
          <span className="truncate">{item.taskTitle}</span>
          {item.taskStatusType ? <span className="text-muted-foreground">· {TASK_STATUS_LABELS[item.taskStatusType]}</span> : null}
        </span>
      ) : null}
      {item.actorName ? (
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <UserAvatar name={item.actorName} size="xs" />
          bởi {item.actorName}
        </span>
      ) : null}
    </span>
  );
}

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
    if (item.leadId) router.push(`/leads?lead=${item.leadId}`);
    else if (item.projectId) router.push(`/projects/${item.projectId}${item.taskId ? `?task=${item.taskId}` : ''}`);
  }

  const groups = [
    { label: 'Hôm nay', items: items.filter((item) => isToday(item.createdAt)) },
    { label: 'Trước đó', items: items.filter((item) => !isToday(item.createdAt)) },
  ].filter((group) => group.items.length);

  return (
      <PageBody className="max-w-4xl">
        <PageHeader
          eyebrow="Cập nhật gần đây"
          title="Thông báo"
          description={unread ? `Bạn có ${unread} thông báo chưa đọc.` : 'Bạn đã đọc hết thông báo.'}
          actions={unread ? <Button variant="outline" onClick={() => void markAll()}><CheckCheck />Đánh dấu tất cả đã đọc</Button> : null}
        />
        <ZaloConnectCard />
        {loading ? (
          <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-16 w-full" />)}</div>
        ) : error ? (
          <EmptyState icon={Bell} title="Không tải được thông báo" description={error} action={<Button variant="outline" onClick={() => void load()}>Thử lại</Button>} />
        ) : !items.length ? (
          <EmptyState icon={Bell} title="Chưa có thông báo" description="Khi được giao việc, được duyệt hay bị trả về, bạn sẽ thấy ở đây." />
        ) : (
          groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <SectionTitle count={group.items.length}>{group.label}</SectionTitle>
              <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
                {group.items.map((item) => {
                  const { icon: Icon, tone } = iconFor(item.type);
                  return (
                    <li key={item._id}>
                      <button
                        type="button"
                        onClick={() => void openItem(item)}
                        className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40', !item.readAt && 'bg-accent/40')}
                      >
                        <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl', item.readAt ? 'bg-muted text-muted-foreground' : tone)}>
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block text-sm', !item.readAt && 'font-semibold')}>{item.title}</span>
                          <span className="block text-sm text-muted-foreground">{item.body}</span>
                          <NotificationContext item={item} />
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
  );
}
