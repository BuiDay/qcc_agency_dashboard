'use client';

import { useEffect, useRef } from 'react';
import { TaskPanel, useTaskPanel } from '@/features/projects/components/detail/task-panel';
import { useProjectDetail } from '@/features/projects/components/detail/use-project-detail';

interface CalendarTaskPanelProps {
  projectId: string;
  /** Đợt chứa task (để tải đúng danh sách task của đợt đó) */
  cycleId?: string;
  taskId: string;
  onClose: () => void;
}

/**
 * Mở chi tiết task ngay trên Lịch tổng (khung bên phải giống bảng Kanban), không chuyển trang.
 * Tải dữ liệu dự án của task rồi dùng lại đúng khung chi tiết/sửa task của trang dự án.
 */
export function CalendarTaskPanel({ projectId, cycleId, taskId, onClose }: CalendarTaskPanelProps) {
  const detail = useProjectDetail(projectId);
  const panel = useTaskPanel(detail);
  const opened = useRef(false);
  const { cycles, selectedCycle, setSelectedCycleId } = detail;

  // Task thuộc đợt khác đợt đang chọn mặc định → chuyển sang đúng đợt
  useEffect(() => {
    if (cycleId && selectedCycle && selectedCycle._id !== cycleId && cycles.some((cycle) => cycle._id === cycleId)) {
      setSelectedCycleId(cycleId);
    }
  }, [cycleId, cycles, selectedCycle, setSelectedCycleId]);

  // Mở khung ngay (hiện "Đang tải…" cho tới khi có dữ liệu)
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    panel.openTask(taskId);
  }, [panel, taskId]);

  return <TaskPanel detail={detail} state={panel} onClose={onClose} />;
}
