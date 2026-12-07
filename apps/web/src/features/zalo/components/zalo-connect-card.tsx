'use client';

import { useCallback, useEffect, useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import { CheckCircle2, Loader2, MessageCircle, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/auth-provider';
import {
  createMyZaloCode,
  getMyZalo,
  getZaloAdminStatus,
  setupZaloWebhook,
  unlinkMyZalo,
  ZaloAdminStatus,
  ZaloLinkCode,
  ZaloMyStatus,
} from '@/features/zalo/api/zalo-api';
import { UserAvatar } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import { ZaloCodeBox } from './zalo-code-box';

/** "Nhận thông báo qua Zalo": kết nối tài khoản cá nhân với bot; Admin kiểm tra bot + đăng ký webhook */
export function ZaloConnectCard() {
  const { member } = useAuth();
  const [status, setStatus] = useState<ZaloMyStatus | null>(null);
  const [code, setCode] = useState<ZaloLinkCode | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getMyZalo().then(setStatus).catch(() => setStatus(null)), []);
  useEffect(() => void load(), [load]);

  // Đang chờ người dùng gửi mã cho bot → kiểm tra lại mỗi 4 giây
  useEffect(() => {
    if (!code || status?.linked) return;
    const timer = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(timer);
  }, [code, status?.linked, load]);
  useEffect(() => {
    if (status?.linked && code) {
      setCode(null);
      toast.success('Đã kết nối Zalo');
    }
  }, [status?.linked, code]);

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

  if (!status) return null;

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-500 text-white"><MessageCircle className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold tracking-tight">Nhận thông báo qua Zalo</h2>
          <p className="text-sm text-muted-foreground">Việc được giao, bài cần duyệt, bị trả về, xin dời deadline… gửi thẳng vào Zalo để không bỏ sót.</p>
        </div>
        {status.linked ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="size-4" />Đã kết nối{status.displayName ? ` · ${status.displayName}` : ''}
            </span>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await unlinkMyZalo(); await load(); toast.success('Đã ngắt kết nối Zalo'); })}>
              Ngắt kết nối
            </Button>
          </div>
        ) : status.enabled ? (
          <Button size="sm" disabled={busy} onClick={() => void run(async () => setCode(await createMyZaloCode()))}>
            {busy ? <Loader2 className="animate-spin" /> : <MessageCircle />}{code ? 'Tạo mã mới' : 'Kết nối Zalo'}
          </Button>
        ) : (
          <span className="text-sm text-muted-foreground">Admin chưa cấu hình Zalo Bot</span>
        )}
      </div>
      {code && !status.linked ? <div className="mt-4"><ZaloCodeBox code={code} /></div> : null}
      {member?.role === WorkspaceRole.Admin ? <ZaloAdminPanel /> : null}
    </section>
  );
}

/** Admin: kiểm tra token bot (getMe) và đăng ký webhook với Zalo */
function ZaloAdminPanel() {
  const [info, setInfo] = useState<ZaloAdminStatus | null>(null);
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true);
    try {
      setInfo(await getZaloAdminStatus());
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function webhook() {
    setBusy(true);
    try {
      const result = await setupZaloWebhook();
      if (result.ok) toast.success(`Đã đăng ký webhook: ${result.url}`);
      else toast.error(result.error || 'Đăng ký webhook thất bại');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2 border-t pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase"><Settings2 className="size-3.5" />Quản trị bot</span>
        <span className="flex-1" />
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void check()}>Kiểm tra kết nối bot</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void webhook()}>Đăng ký webhook</Button>
      </div>
      {info ? (
        <p className={info.ok ? 'text-sm text-emerald-700' : 'text-sm text-danger'}>
          {info.ok
            ? `Bot hoạt động: ${info.bot?.display_name ?? info.bot?.account_name ?? info.bot?.id ?? 'OK'} · ${info.linkedUsers} người, ${info.linkedGroups} nhóm đã kết nối`
            : `Bot chưa hoạt động: ${info.enabled ? info.error || 'không rõ lỗi' : 'chưa đặt ZALO_BOT_TOKEN trong .env của API'}`}
        </p>
      ) : null}
      {info?.unlinkedMembers?.length ? (
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-amber-800">{info.unlinkedMembers.length} người chưa kết nối Zalo – sẽ không nhận được tin, hãy nhắc họ:</p>
          <div className="flex flex-wrap gap-1.5">
            {info.unlinkedMembers.map((person) => (
              <span key={person.userId} className="inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pr-2.5 pl-0.5 text-xs">
                <UserAvatar name={person.name} role={person.role} size="xs" />
                {person.name}
              </span>
            ))}
          </div>
        </div>
      ) : info?.ok ? (
        <p className="text-sm text-emerald-700">Mọi nhân sự đã kết nối Zalo.</p>
      ) : null}
    </div>
  );
}
