import { WorkspaceRole } from '@qcc/shared';
import { WORKSPACE_ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

/**
 * Mỗi vai trò 1 màu, dùng thống nhất cho nhãn vai trò và avatar ở mọi nơi.
 * Class viết đầy đủ để Tailwind quét được.
 */
export const ROLE_STYLES: Record<WorkspaceRole, { badge: string; avatar: string; dot: string }> = {
  [WorkspaceRole.Admin]: { badge: 'bg-gradient-to-r from-primary to-violet-500 text-white', avatar: 'bg-gradient-to-br from-primary to-violet-500 text-white', dot: 'bg-primary' },
  [WorkspaceRole.Leader]: { badge: 'bg-amber-400 text-amber-950', avatar: 'bg-amber-400 text-amber-950', dot: 'bg-amber-400' },
  [WorkspaceRole.Designer]: { badge: 'bg-pink-500 text-white', avatar: 'bg-pink-500 text-white', dot: 'bg-pink-500' },
  [WorkspaceRole.Editor]: { badge: 'bg-sky-500 text-white', avatar: 'bg-sky-500 text-white', dot: 'bg-sky-500' },
  [WorkspaceRole.ContentWriter]: { badge: 'bg-emerald-500 text-white', avatar: 'bg-emerald-500 text-white', dot: 'bg-emerald-500' },
  [WorkspaceRole.Client]: { badge: 'bg-slate-500 text-white', avatar: 'bg-slate-500 text-white', dot: 'bg-slate-500' },
};

/** Nhãn vai trò màu theo vai trò */
export function RoleBadge({ role, size = 'md', className }: { role: WorkspaceRole; size?: 'sm' | 'md'; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full font-bold whitespace-nowrap',
        size === 'sm' ? 'h-5 px-2 text-[10px]' : 'h-6 px-2.5 text-xs',
        ROLE_STYLES[role].badge,
        className,
      )}
    >
      {WORKSPACE_ROLE_LABELS[role]}
    </span>
  );
}

/** Chú thích màu vai trò (dùng ở trang có nhiều avatar) */
export function RoleLegend({ roles, className }: { roles: WorkspaceRole[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {roles.map((role) => (
        <span key={role} className="inline-flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-full', ROLE_STYLES[role].dot)} />
          {WORKSPACE_ROLE_LABELS[role]}
        </span>
      ))}
    </div>
  );
}
