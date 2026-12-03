'use client';

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

export type PanelMode = 'detail' | 'create' | 'edit';

const TITLES: Record<PanelMode, string> = {
  detail: 'Chi tiết task',
  create: 'Tạo task mới',
  edit: 'Chỉnh sửa task',
};

interface TaskSheetProps {
  mode: PanelMode | null;
  projectName: string;
  /** Không cho đóng khi đang lưu */
  locked: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

/** Panel bên phải (máy tính) / toàn màn hình (điện thoại) chứa form hoặc chi tiết task */
export function TaskSheet({ mode, projectName, locked, onClose, children }: TaskSheetProps) {
  return (
    <Sheet open={Boolean(mode)} onOpenChange={(open) => !open && !locked && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        <SheetHeader className="border-b px-5 py-3.5">
          <SheetDescription className="text-xs">{projectName}</SheetDescription>
          <SheetTitle>{mode ? TITLES[mode] : ''}</SheetTitle>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}
