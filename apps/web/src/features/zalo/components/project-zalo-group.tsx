'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MessagesSquare } from 'lucide-react';
import { toast } from 'sonner';
import {
  createProjectZaloCode,
  getProjectZalo,
  unlinkProjectZalo,
  ZaloLinkCode,
  ZaloProjectStatus,
} from '@/features/zalo/api/zalo-api';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import { ZaloCodeBox } from './zalo-code-box';

/** Nhóm Zalo của dự án: nhận tin việc mới, bài đã air, khách duyệt, nghiệm thu. Leader/Admin kết nối. */
export function ProjectZaloGroup({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const [status, setStatus] = useState<ZaloProjectStatus | null>(null);
  const [code, setCode] = useState<ZaloLinkCode | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getProjectZalo(projectId).then(setStatus).catch(() => setStatus(null)), [projectId]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!code || status?.linked) return;
    const timer = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(timer);
  }, [code, status?.linked, load]);
  useEffect(() => {
    if (status?.linked && code) {
      setCode(null);
      toast.success('Đã kết nối nhóm Zalo');
    }
  }, [status?.linked, code]);

  // Bot chưa cấu hình, hoặc chưa kết nối mà không có quyền → ẩn
  if (!status?.enabled || (!status.linked && !canManage)) return null;

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Nhóm Zalo dự án" className="rounded-2xl border bg-card px-5 py-3 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-8 place-items-center rounded-lg bg-sky-500 text-white"><MessagesSquare className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Nhóm Zalo dự án</p>
          <p className="text-xs text-muted-foreground">
            {status.linked ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><CheckCircle2 className="size-3.5" />Đã kết nối{status.displayName ? ` · ${status.displayName}` : ''}</span>
            ) : (
              'Nhóm nhận tin: việc mới, bài đã air, khách duyệt, nghiệm thu đợt (không gửi thông tin KPI cá nhân).'
            )}
          </p>
        </div>
        {canManage ? (
          status.linked ? (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await unlinkProjectZalo(projectId); await load(); toast.success('Đã ngắt nhóm Zalo'); })}>
              Ngắt kết nối
            </Button>
          ) : (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => setCode(await createProjectZaloCode(projectId)))}>
              {busy ? <Loader2 className="animate-spin" /> : <MessagesSquare />}{code ? 'Tạo mã mới' : 'Kết nối nhóm Zalo'}
            </Button>
          )
        ) : null}
      </div>
      {code && !status.linked ? <div className="mt-3"><ZaloCodeBox code={code} group /></div> : null}
    </section>
  );
}
