'use client';

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { MAX_COMMENT_LENGTH, WorkspaceRole } from '@qcc/shared';
import { Loader2, MessageCircle, RefreshCw, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { addComment, ApiComment, listComments, removeComment } from '@/features/tasks/api/tasks-api';
import { UserAvatar } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage } from '@/lib/errors';

interface TaskCommentsProps {
  taskId: string;
  currentUserId?: string;
  currentUserName?: string;
  isAdmin: boolean;
  /** Người duyệt của task (để gắn nhãn "Người duyệt" cạnh tên) */
  reviewerId?: string;
  /** Vai trò của người viết (tô màu avatar) */
  roleOf: (userId: string) => WorkspaceRole | null;
  onCountChange?: (count: number) => void;
}

const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });

/** Trao đổi qua lại trong task (VD người duyệt góp ý cho người làm) */
export function TaskComments({ taskId, currentUserId, currentUserName, isAdmin, reviewerId, roleOf, onCountChange }: TaskCommentsProps) {
  const [items, setItems] = useState<ApiComment[] | null>(null);
  const [error, setError] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    setError('');
    listComments(taskId)
      .then(setItems)
      .catch((loadError) => setError(getErrorMessage(loadError)));
  }, [taskId]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  const visibleCount = (list: ApiComment[]) => list.filter((item) => !item.deleted).length;

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const created = await addComment(taskId, text);
      const next = [...(items ?? []), created];
      setItems(next);
      onCountChange?.(visibleCount(next));
      setBody('');
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    } catch (sendError) {
      toast.error(getErrorMessage(sendError));
    } finally {
      setSending(false);
    }
  }

  /** Ctrl/⌘ + Enter để gửi */
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void send();
  }

  async function remove(comment: ApiComment) {
    setRemovingId(comment._id);
    try {
      await removeComment(taskId, comment._id);
      const next = (items ?? []).map((item) => (item._id === comment._id ? { ...item, deleted: true, body: '' } : item));
      setItems(next);
      onCountChange?.(visibleCount(next));
    } catch (removeError) {
      toast.error(getErrorMessage(removeError));
    } finally {
      setRemovingId('');
    }
  }

  return (
    <section className="space-y-3" aria-label="Bình luận">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <MessageCircle className="size-3.5" />
          Bình luận {items ? <span className="tabular-nums">({visibleCount(items)})</span> : null}
        </h4>
        <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label="Tải lại bình luận" onClick={load}>
          <RefreshCw className="size-3.5" />
        </Button>
      </div>

      {error ? (
        <p className="text-sm text-danger">Không tải được bình luận: {error}</p>
      ) : items === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Đang tải…</p>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">
          Chưa có bình luận. Trao đổi về task ngay tại đây thay vì nhắn riêng.
        </p>
      ) : (
        <ol className="space-y-3">
          {items.map((item) => {
            const mine = item.authorId === currentUserId;
            return (
              <li key={item._id} className="group flex gap-2.5">
                <UserAvatar name={item.authorName} role={roleOf(item.authorId)} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-bold">{mine ? 'Bạn' : item.authorName}</span>
                    {item.authorId === reviewerId ? (
                      <span className="rounded-full bg-amber-100 px-2 text-[10px] font-bold text-amber-800">Người duyệt</span>
                    ) : null}
                    <time className="text-xs text-muted-foreground" dateTime={item.createdAt}>{timeFormat.format(new Date(item.createdAt))}</time>
                    {!item.deleted && (mine || isAdmin) ? (
                      <button
                        type="button"
                        className="ml-auto text-muted-foreground opacity-100 hover:text-danger md:opacity-0 md:group-hover:opacity-100"
                        aria-label="Xoá bình luận"
                        disabled={removingId === item._id}
                        onClick={() => void remove(item)}
                      >
                        {removingId === item._id ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                      </button>
                    ) : null}
                  </div>
                  {item.deleted ? (
                    <p className="mt-1 text-sm text-muted-foreground italic">Bình luận đã bị xoá</p>
                  ) : (
                    <p className="mt-1 w-fit max-w-full rounded-2xl rounded-tl-sm bg-muted px-3 py-2 text-sm break-words whitespace-pre-line">
                      {item.body}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
          <div ref={endRef} />
        </ol>
      )}

      <form onSubmit={send} className="flex items-end gap-2">
        <UserAvatar name={currentUserName ?? '?'} role={currentUserId ? roleOf(currentUserId) : null} size="md" />
        <div className="min-w-0 flex-1 space-y-1">
          <Textarea
            rows={2}
            value={body}
            maxLength={MAX_COMMENT_LENGTH}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Viết bình luận… (Ctrl/⌘ + Enter để gửi)"
            className="min-h-11 bg-card"
          />
        </div>
        <Button type="submit" size="icon" className="size-10" disabled={sending || !body.trim()} aria-label="Gửi bình luận">
          {sending ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </form>
    </section>
  );
}
