'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { CalendarRange, CheckCircle2, Clock, FileBarChart, Plus } from 'lucide-react';
import { CONTENT_TYPE_LABELS, CycleDelayStatus, ProjectCycleStatus } from '@qcc/shared';
import type { ApiProjectCycle } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { TaskChip } from '@/features/tasks/components/task-status';
import { formatDate, nextMonthEndKey, todayKey } from '@/lib/dates';
import type { ProjectDetail } from './use-project-detail';
import { CycleDelayRequests } from './cycle-delay-requests';
import { CycleKpi, emptyKpiInput, KpiTargetInputs, kpiShortfall, kpiTargetsFrom } from './cycle-kpi';

type DialogKind = 'create' | 'delay' | 'accept' | null;

interface CyclePanelProps {
  detail: ProjectDetail;
  projectId: string;
  /** Đổi đợt đang xem (trang đóng panel task trước khi đổi) */
  onSelectCycle: (cycleId: string) => void;
}

/** Thanh đợt dự án: chọn đợt, thời hạn, gia hạn, nghiệm thu, tạo đợt mới */
export function CyclePanel({ detail, projectId, onSelectCycle }: CyclePanelProps) {
  const {
    cycles, selectedCycle, activeCycle, hasActiveCycle, incompleteCount,
    isAdmin, isProjectLeader, canManageTasks, cycleSaving,
  } = detail;
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(todayKey);
  const [dueDate, setDueDate] = useState(nextMonthEndKey);
  const [delayReason, setDelayReason] = useState('');
  const [acceptNote, setAcceptNote] = useState('');
  const [kpiInput, setKpiInput] = useState(emptyKpiInput);
  const shortfall = kpiShortfall(activeCycle?.kpiProgress);

  const lastDelay = selectedCycle?.delayRequests.at(-1);
  const delayInProgress =
    lastDelay?.status === CycleDelayStatus.Pending || lastDelay?.status === CycleDelayStatus.Approved;
  const delayDue = Boolean(activeCycle && Date.now() >= new Date(activeCycle.acceptanceDueDate).getTime());
  const canRequestDelay = Boolean(activeCycle && isProjectLeader && delayDue && incompleteCount > 0 && !delayInProgress);
  const runningCycle = cycles.find((cycle) => cycle.status === ProjectCycleStatus.Active);

  async function closeOnSuccess(result: Promise<boolean>, reset?: () => void) {
    if (await result) {
      reset?.();
      setDialog(null);
    }
  }

  function submitCreate(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    void closeOnSuccess(
      detail.createCycle({ name: name.trim(), startDate, acceptanceDueDate: dueDate, kpiTargets: kpiTargetsFrom(kpiInput) }),
      () => { setName(''); setKpiInput(emptyKpiInput()); },
    );
  }

  return (
    <section aria-label="Đợt dự án" className="rounded-2xl border bg-card shadow-card">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
        <p className="eyebrow w-full">Chu kỳ dịch vụ</p>
        {cycles.length ? (
          <Select value={selectedCycle?._id ?? ''} onValueChange={onSelectCycle}>
            <SelectTrigger className="h-9 w-full sm:w-auto sm:min-w-72" aria-label="Chọn đợt">
              <SelectValue placeholder="Chọn đợt" />
            </SelectTrigger>
            <SelectContent>
              {cycles.map((cycle) => (
                <SelectItem key={cycle._id} value={cycle._id}>
                  <CycleLabel cycle={cycle} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div>
            <p className="text-base font-bold">Dự án chưa có đợt</p>
            <p className="text-xs text-muted-foreground">Tạo đợt (VD: tháng) để bắt đầu giao task.</p>
          </div>
        )}

        {selectedCycle ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarRange className="size-3.5" />
              {formatDate(selectedCycle.startDate)} – {formatDate(selectedCycle.acceptanceDueDate)}
            </span>
            {selectedCycle.status === ProjectCycleStatus.Accepted && selectedCycle.acceptedAt ? (
              <span className="inline-flex items-center gap-1.5 text-status-done">
                <CheckCircle2 className="size-3.5" />
                Nghiệm thu {formatDate(selectedCycle.acceptedAt)}
              </span>
            ) : delayDue && incompleteCount > 0 ? (
              <TaskChip tone="danger">Đã đến hạn nghiệm thu · còn {incompleteCount} task</TaskChip>
            ) : null}
          </div>
        ) : null}

        <div className="ml-auto flex flex-wrap gap-2">
          {hasActiveCycle && !activeCycle && runningCycle && canManageTasks ? (
            <Button variant="outline" size="sm" onClick={() => onSelectCycle(runningCycle._id)}>
              Mở đợt đang thực hiện
            </Button>
          ) : null}
          {isAdmin && selectedCycle?.status === ProjectCycleStatus.Accepted ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/projects/${projectId}/reports`}>
                <FileBarChart />
                Báo cáo nghiệm thu
              </Link>
            </Button>
          ) : null}
          {canRequestDelay ? (
            <Button variant="outline" size="sm" onClick={() => setDialog('delay')}>
              <Clock />
              Xin gia hạn
            </Button>
          ) : null}
          {activeCycle && canManageTasks ? (
            <Button size="sm" variant="outline" onClick={() => setDialog('accept')}>
              <CheckCircle2 />
              Nghiệm thu đợt
            </Button>
          ) : null}
          {!hasActiveCycle && canManageTasks ? (
            <Button size="sm" onClick={() => setDialog('create')}>
              <Plus />
              Tạo đợt mới
            </Button>
          ) : null}
        </div>
      </div>

      {selectedCycle ? <CycleKpi key={selectedCycle._id} cycle={selectedCycle} detail={detail} /> : null}

      {selectedCycle ? (
        <CycleDelayRequests
          requests={selectedCycle.delayRequests}
          canReview={isAdmin}
          canSetDate={isProjectLeader && Boolean(activeCycle)}
          saving={cycleSaving}
          onReview={detail.reviewDelay}
          onSetDate={detail.setDelayDate}
        />
      ) : null}

      {/* Tạo đợt */}
      <Dialog open={dialog === 'create'} onOpenChange={(open) => setDialog(open ? 'create' : null)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submitCreate} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Tạo đợt mới</DialogTitle>
              <DialogDescription>Hệ thống tự giao task báo cáo thứ Hai và báo cáo tổng kết cho Leader.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="cycle-name">Tên đợt</Label>
              <Input id="cycle-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Tháng 12/2026" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cycle-start">Ngày bắt đầu</Label>
                <Input id="cycle-start" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cycle-due">Hạn nghiệm thu</Label>
                <Input id="cycle-due" type="date" required min={startDate} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
            </div>
            <fieldset className="space-y-2 rounded-xl border p-3">
              <legend className="px-1 text-sm font-semibold">KPI đợt</legend>
              <p className="text-xs text-muted-foreground">Số nội dung cần air. Nghiệm thu sẽ đối chiếu với số bài được xác nhận “Đã air”. Có thể sửa sau.</p>
              <KpiTargetInputs value={kpiInput} onChange={setKpiInput} />
            </fieldset>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>Hủy</Button>
              <Button type="submit" disabled={cycleSaving || !name.trim()}>{cycleSaving ? 'Đang tạo…' : 'Tạo đợt'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Xin gia hạn */}
      <Dialog open={dialog === 'delay'} onOpenChange={(open) => setDialog(open ? 'delay' : null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xin gia hạn nghiệm thu</DialogTitle>
            <DialogDescription>
              Còn {incompleteCount} task chưa hoàn thành. Admin sẽ nhận thông báo và duyệt; sau đó bạn chọn hạn mới.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            value={delayReason}
            onChange={(e) => setDelayReason(e.target.value)}
            placeholder="Nguyên nhân, phần việc bị ảnh hưởng và kế hoạch xử lý…"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>Hủy</Button>
            <Button
              disabled={cycleSaving || !delayReason.trim()}
              onClick={() => void closeOnSuccess(detail.requestDelay(delayReason.trim()), () => setDelayReason(''))}
            >
              Gửi yêu cầu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nghiệm thu */}
      <Dialog open={dialog === 'accept'} onOpenChange={(open) => setDialog(open ? 'accept' : null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nghiệm thu {activeCycle?.name}</DialogTitle>
            <DialogDescription>
              {incompleteCount
                ? `Còn ${incompleteCount} task chưa hoàn thành. Cần hoàn thành hết (hoặc xin gia hạn) trước khi nghiệm thu.`
                : 'Đợt sẽ đóng lại và lưu báo cáo. Sau đó có thể tạo đợt mới.'}
            </DialogDescription>
          </DialogHeader>
          {shortfall.length ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <b>Chưa đạt KPI:</b>{' '}
              {shortfall.map((item) => `${item.aired}/${item.target} ${CONTENT_TYPE_LABELS[item.contentType].toLowerCase()}`).join(', ')} đã air.
              Vẫn nghiệm thu được; KPI ghi nhận theo số thực tế{detail.hasSupervisors ? ' sau khi người giám sát chốt' : ''}.
            </p>
          ) : activeCycle?.kpiProgress?.length ? (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Đã đạt KPI đợt.{detail.hasSupervisors ? ' Người giám sát sẽ chốt KPI sau khi nghiệm thu.' : ''}</p>
          ) : null}
          <Input
            value={acceptNote}
            maxLength={2000}
            onChange={(e) => setAcceptNote(e.target.value)}
            placeholder="Ghi chú tổng kết (không bắt buộc)"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>Hủy</Button>
            <Button
              disabled={cycleSaving || incompleteCount > 0 || delayInProgress}
              onClick={() => void closeOnSuccess(detail.acceptCycle(acceptNote.trim()), () => setAcceptNote(''))}
            >
              Nghiệm thu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function CycleLabel({ cycle }: { cycle: ApiProjectCycle }) {
  const active = cycle.status === ProjectCycleStatus.Active;
  return (
    <span className="flex items-center gap-2">
      <span className={active ? 'size-2 rounded-full bg-status-in-progress' : 'size-2 rounded-full bg-status-done'} />
      Đợt {cycle.sequence} · {cycle.name}
      <span className="text-xs text-muted-foreground">{active ? 'Đang thực hiện' : 'Đã nghiệm thu'}</span>
    </span>
  );
}
