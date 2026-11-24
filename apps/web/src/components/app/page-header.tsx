import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  /** Nhãn nhỏ in hoa phía trên tiêu đề */
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  /** Liên kết quay lại trang cha (VD: danh sách dự án) */
  back?: { href: string; label: string };
  /** Nút bên phải tiêu đề */
  actions?: React.ReactNode;
  /** Phần tử đứng trước tiêu đề (VD: ô chữ cái của dự án) */
  leading?: React.ReactNode;
}

/** Đầu trang kiểu QCC: nhãn in hoa xanh, tiêu đề rất đậm có chấm xanh cuối */
export function PageHeader({ eyebrow, title, description, back, actions, leading }: PageHeaderProps) {
  return (
    <header className="space-y-3">
      {back ? (
        <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary">
          <ArrowLeft className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 items-center gap-4">
          {leading}
          <div className="min-w-0">
            {eyebrow ? (
              <p className="eyebrow mb-3 inline-flex rounded-full bg-gradient-to-r from-indigo-100 via-violet-100 to-pink-100 px-3 py-1">{eyebrow}</p>
            ) : null}
            <h1 className="page-title bg-gradient-to-r from-[#171721] via-[#2f2a8f] to-primary bg-clip-text pb-1 text-3xl break-words text-transparent md:text-[40px]">
              {title}
              <span className="text-lime-500">.</span>
            </h1>
            {description ? <div className="mt-2 text-sm text-muted-foreground">{description}</div> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

/** Vùng nội dung trang. wide: dùng hết chiều ngang (bảng Kanban) */
export function PageBody({ className, wide, children }: { className?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <main
      className={cn(
        'mx-auto flex w-full min-w-0 flex-col gap-6 px-4 py-6 sm:px-6 md:px-10 md:py-10',
        !wide && 'max-w-6xl',
        className,
      )}
    >
      {children}
    </main>
  );
}

/** Tiêu đề phần nhỏ trong trang (VD: "Quá hạn 1") */
export function SectionTitle({ children, count, tone, className }: { children: React.ReactNode; count?: number; tone?: string; className?: string }) {
  return (
    <h2 className={cn('mb-3 flex items-center gap-2 text-xs font-bold tracking-[0.12em] text-foreground/80 uppercase', tone, className)}>
      {children}
      {count !== undefined ? (
        <span className="rounded-md bg-muted px-1.5 text-[11px] font-semibold tracking-normal text-muted-foreground tabular-nums">{count}</span>
      ) : null}
    </h2>
  );
}
