import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface Crumb {
  label: string;
  href?: string;
}

/**
 * Thanh tiêu đề cố định trên cùng của mỗi trang: đường dẫn (breadcrumb) + nút thao tác.
 * Mục cuối của breadcrumb là tên trang.
 */
export function PageTopbar({ crumbs, actions }: { crumbs: Crumb[]; actions?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur md:px-6">
      <nav aria-label="Đường dẫn" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <span key={`${crumb.label}-${index}`} className={cn('flex min-w-0 items-center gap-1.5', !last && 'hidden sm:flex')}>
              {crumb.href && !last ? (
                <Link href={crumb.href} className="truncate text-muted-foreground hover:text-foreground">{crumb.label}</Link>
              ) : (
                <span className={cn('truncate', last ? 'font-medium' : 'text-muted-foreground')}>{crumb.label}</span>
              )}
              {!last ? <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" /> : null}
            </span>
          );
        })}
      </nav>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Vùng nội dung trang với lề chuẩn */
export function PageBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('flex w-full min-w-0 flex-1 flex-col gap-5 px-4 py-5 md:px-6 md:py-6', className)}>{children}</div>;
}

/** Tiêu đề lớn trong thân trang (khi cần mô tả thêm) */
export function PageTitle({ title, description, children }: { title: string; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}
