'use client';

import { useState } from 'react';
import { CONTENT_TYPE_LABELS, ContentType, CycleKpiStatus, MAX_CYCLE_KPI_TARGET, ProjectCycleStatus } from '@qcc/shared';
import { BadgeCheck, Clapperboard, Image as ImageIcon, Pencil, ShieldCheck, Target } from 'lucide-react';
import type { ApiCycleKpiItem, ApiCycleKpiTarget, ApiProjectCycle } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { ProjectDetail } from './use-project-detail';

export const CONTENT_TYPE_ICONS: Record<ContentType, typeof ImageIcon> = {
  [ContentType.Post]: ImageIcon,
  [ContentType.Video]: Clapperboard,
};

/** Ô nhập mục tiêu KPI cho từng loại nội dung (0 / trống = không đặt) */
export function KpiTargetInputs({ value, onChange }: { value: Record<ContentType, string>; onChange: (next: Record<ContentType, string>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {Object.values(ContentType).map((type) => {
        const Icon = CONTENT_TYPE_ICONS[type];
        return (
          <div key={type} className="space-y-1.5">
            <Label htmlFor={`kpi-${type}`} className="flex items-center gap-1.5"><Icon className="size-3.5" />Số {CONTENT_TYPE_LABELS[type].toLowerCase()} cần air</Label>
            <Input
              id={`kpi-${type}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_CYCLE_KPI_TARGET}
              value={value[type]}
              placeholder="0"
              onChange={(event) => onChange({ ...value, [type]: event.target.value })}
            />
          </div>
        );
      })}
    </div>
  );
}

export const emptyKpiInput = (): Record<ContentType, string> =>
  Object.fromEntries(Object.values(ContentType).map((type) => [type, ''])) as Record<ContentType, string>;

export const kpiInputFrom = (targets: ApiCycleKpiTarget[] = []) => {
  const value = emptyKpiInput();
  for (const item of targets) value[item.contentType] = String(item.target);
  return value;
};

export const kpiTargetsFrom = (value: Record<ContentType, string>): ApiCycleKpiTarget[] =>
  Object.values(ContentType)
    .map((contentType) => ({ contentType, target: Math.min(MAX_CYCLE_KPI_TARGET, Math.max(0, Math.floor(Number(value[contentType]) || 0))) }))
    .filter((item) => item.target > 0);

/** Các loại chưa đạt (để cảnh báo trước khi nghiệm thu) */
export const kpiShortfall = (items: ApiCycleKpiItem[] = []) => items.filter((item) => item.aired < item.target);

const summary = (items: ApiCycleKpiItem[]) =>
  items.map((item) => `${item.aired}/${item.target} ${CONTENT_TYPE_LABELS[item.contentType].toLowerCase()}`).join(', ');

/** KPI của đợt đang xem: tiến độ (đợt đang chạy) hoặc kết quả chốt (đã nghiệm thu) + chốt KPI của người giám sát */
export function CycleKpi({ cycle, detail }: { cycle: ApiProjectCycle; detail: ProjectDetail }) {
  const [editing, setEditing] = useState(false);
  const [targets, setTargets] = useState(emptyKpiInput);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState('');
  const active = cycle.status === ProjectCycleStatus.Active;
  const items = active ? cycle.kpiProgress ?? [] : cycle.kpiResult?.items ?? [];
  const canEdit = active && detail.canManageTasks;
  const result = cycle.kpiResult;
  const awaiting = result?.status === CycleKpiStatus.AwaitingConfirm;

  if (!items.length && !canEdit) return null;

  return (
    <div className="border-t px-5 py-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold"><Target className="size-4 text-primary" />KPI đợt</h3>
        <span className="text-xs text-muted-foreground">tính theo bài đã xác nhận air</span>
        {result ? (
          <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', result.achieved ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-danger')}>
            {result.achieved ? 'Đạt KPI' : 'Chưa đạt KPI'}
          </span>
        ) : null}
        {result ? (
          awaiting ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
              <ShieldCheck className="size-3" />Chờ người giám sát chốt
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
              <BadgeCheck className="size-3.5" />Đã ghi nhận
              {result.confirmedBy ? ` · ${detail.memberName(result.confirmedBy)}` : ''}
              {result.confirmedAt ? ` · ${formatDateTime(result.confirmedAt)}` : ''}
            </span>
          )
        ) : null}
        <div className="ml-auto flex gap-2">
          {canEdit ? (
            <Button size="sm" variant="outline" onClick={() => { setTargets(kpiInputFrom(cycle.kpiTargets)); setEditing(true); }}>
              <Pencil />{items.length ? 'Sửa KPI' : 'Đặt KPI'}
            </Button>
          ) : null}
          {awaiting && detail.isSupervisor ? (
            <Button size="sm" onClick={() => setConfirming(true)}><ShieldCheck />Chốt KPI</Button>
          ) : null}
        </div>
      </div>

      {items.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => {
            const Icon = CONTENT_TYPE_ICONS[item.contentType];
            const percent = Math.min(100, Math.round((item.aired / Math.max(1, item.target)) * 100));
            const reached = item.aired >= item.target;
            return (
              <div key={item.contentType} className="rounded-xl border p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-semibold"><Icon className="size-4 text-muted-foreground" />{CONTENT_TYPE_LABELS[item.contentType]}</span>
                  <span className="text-sm tabular-nums">
                    <b className={cn('text-lg', reached ? 'text-emerald-600' : 'text-foreground')}>{item.aired}</b>
                    <span className="text-muted-foreground"> / {item.target} đã air</span>
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <span className={cn('block h-full rounded-full', reached ? 'bg-emerald-500' : 'bg-primary')} style={{ width: `${percent}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Đã lên lịch {item.planned}
                  {item.planned < item.target ? <span className="font-semibold text-amber-600"> · thiếu {item.target - item.planned} bài chưa lên lịch</span> : null}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa đặt KPI cho đợt này (VD: 12 post, 4 video).</p>
      )}
      {result?.confirmNote ? <p className="mt-2 text-xs text-muted-foreground">Ghi chú chốt: “{result.confirmNote}”</p> : null}

      {/* Sửa KPI */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>KPI đợt {cycle.name}</DialogTitle>
            <DialogDescription>Số nội dung cần air trong đợt. Chỉ bài lịch lên bài được xác nhận “Đã air” mới được tính.</DialogDescription>
          </DialogHeader>
          <KpiTargetInputs value={targets} onChange={setTargets} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(false)}>Hủy</Button>
            <Button disabled={detail.cycleSaving} onClick={() => void detail.updateKpiTargets(kpiTargetsFrom(targets)).then((ok) => ok && setEditing(false))}>
              Lưu KPI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Người giám sát chốt KPI */}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Chốt KPI đợt {cycle.name}</DialogTitle>
            <DialogDescription>
              Kết quả: {summary(items)} – {result?.achieved ? 'đạt KPI' : 'chưa đạt KPI'}. Sau khi chốt, KPI được ghi nhận chính thức và không đổi.
            </DialogDescription>
          </DialogHeader>
          <Textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Nhận xét (không bắt buộc)…" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>Hủy</Button>
            <Button disabled={detail.cycleSaving} onClick={() => void detail.confirmKpi(note.trim()).then((ok) => ok && setConfirming(false))}>
              Chốt KPI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
