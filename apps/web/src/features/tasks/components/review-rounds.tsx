'use client';

import { TaskReviewResult } from '@qcc/shared';
import { CheckCircle2, Send, Undo2, UserRound } from 'lucide-react';
import type { ApiTask, ApiTaskReview } from '@/features/tasks/api/tasks-api';
import { formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';

type RoundEvent =
  | { kind: 'submit'; by: string; note: string; at: string }
  | ({ kind: 'review' } & ApiTaskReview);

interface Round {
  index: number;
  events: RoundEvent[];
}

/** Gom lịch sử nộp + duyệt thành các vòng: mỗi lần nộp mở 1 vòng mới, các lần duyệt sau đó thuộc vòng đó */
export function buildReviewRounds(task: Pick<ApiTask, 'reviewHistory' | 'submissionHistory'>): Round[] {
  const events: RoundEvent[] = [
    ...(task.submissionHistory ?? []).map((item) => ({ kind: 'submit' as const, ...item })),
    ...(task.reviewHistory ?? []).map((item) => ({ kind: 'review' as const, ...item })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const rounds: Round[] = [];
  for (const event of events) {
    if (event.kind === 'submit' || !rounds.length) rounds.push({ index: rounds.length + 1, events: [] });
    rounds.at(-1)!.events.push(event);
  }
  return rounds;
}

/** Góp ý "trả về chỉnh sửa" mới nhất (hiện ngay ở bước nộp lại) */
export function latestRevisionFeedback(task: Pick<ApiTask, 'reviewHistory'>) {
  return [...(task.reviewHistory ?? [])].reverse().find((item) => item.result === TaskReviewResult.RevisionRequired);
}

const reviewLabel = (event: ApiTaskReview) =>
  event.source === 'client'
    ? event.result === TaskReviewResult.Approved ? 'Khách đã duyệt' : 'Khách yêu cầu sửa'
    : event.result === TaskReviewResult.Approved ? 'Duyệt nội bộ: Đạt' : 'Duyệt nội bộ: Trả về chỉnh sửa';

/** Các vòng duyệt & góp ý của task (vòng mới nhất trên cùng) */
export function ReviewRounds({ task, nameOf }: { task: ApiTask; nameOf: (userId: string) => string }) {
  const rounds = buildReviewRounds(task);
  if (!rounds.length) return null;
  return (
    <section className="space-y-2" aria-label="Các vòng duyệt và góp ý">
      <h4 className="text-xs font-semibold text-muted-foreground">Các vòng duyệt & góp ý ({rounds.length} vòng)</h4>
      <ol className="space-y-2.5">
        {[...rounds].reverse().map((round, position) => (
          <li key={round.index} className={cn('rounded-xl border p-3', position === 0 ? 'bg-card shadow-card' : 'bg-muted/30')}>
            <p className="mb-2 text-xs font-bold tracking-wide text-primary uppercase">Vòng {round.index}{position === 0 ? ' · mới nhất' : ''}</p>
            <ul className="space-y-2">
              {round.events.map((event) => {
                const returned = event.kind === 'review' && event.result === TaskReviewResult.RevisionRequired;
                const approved = event.kind === 'review' && event.result === TaskReviewResult.Approved;
                const Icon = event.kind === 'submit' ? Send : returned ? Undo2 : approved ? CheckCircle2 : UserRound;
                return (
                  <li key={`${event.kind}-${event.at}`} className="flex gap-2.5 text-sm">
                    <span
                      className={cn(
                        'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
                        event.kind === 'submit' ? 'bg-indigo-100 text-primary' : returned ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700',
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {event.kind === 'submit' ? 'Nộp duyệt' : reviewLabel(event)}
                        <span className="font-normal text-muted-foreground">
                          {' · '}{nameOf(event.by)}{event.kind === 'review' && event.source === 'client' ? ' ghi nhận' : ''} · {formatDateTime(event.at)}
                        </span>
                      </p>
                      {event.note ? (
                        <p className={cn('mt-1 rounded-lg px-3 py-2 break-words whitespace-pre-line', returned ? 'bg-amber-50 text-amber-950' : 'bg-muted')}>
                          {event.note}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
