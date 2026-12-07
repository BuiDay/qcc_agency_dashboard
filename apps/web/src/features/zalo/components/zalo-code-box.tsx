'use client';

import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatTime } from '@/lib/dates';
import type { ZaloLinkCode } from '@/features/zalo/api/zalo-api';

/** Hiện mã 6 số + hướng dẫn gửi cho bot (cá nhân hoặc trong nhóm) */
export function ZaloCodeBox({ code, group }: { code: ZaloLinkCode; group?: boolean }) {
  return (
    <div className="space-y-3 rounded-xl border border-primary/20 bg-accent/40 p-4">
      <p className="text-center text-3xl font-extrabold tracking-[0.3em] text-primary tabular-nums">{code.code}</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        {group ? (
          <>
            <li>Thêm bot QCC vào nhóm Zalo của dự án (nếu chưa có).</li>
            <li>Gửi mã <b>{code.code}</b> vào nhóm.</li>
          </>
        ) : (
          <>
            <li>Mở chat với bot QCC trên Zalo.</li>
            <li>Gửi mã <b>{code.code}</b> cho bot.</li>
          </>
        )}
        <li>Bot trả lời “Đã kết nối” là xong – trang này tự cập nhật.</li>
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">Mã hết hạn lúc {formatTime(code.expiresAt)}</span>
        {code.botUrl && !group ? (
          <Button size="sm" asChild>
            <a href={code.botUrl} target="_blank" rel="noopener noreferrer"><ExternalLink />Mở bot trên Zalo</a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
