import type { WorkspaceRole } from '@qcc/shared';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ROLE_STYLES } from './role';
import { cn } from '@/lib/utils';

// Bảng màu avatar: mỗi người 1 màu cố định (băm theo tên) để dễ nhận ra trên bảng
const PALETTE = [
  'bg-indigo-500 text-white',
  'bg-emerald-500 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white',
  'bg-sky-500 text-white',
  'bg-violet-500 text-white',
  'bg-teal-500 text-white',
  'bg-orange-500 text-white',
  'bg-pink-500 text-white',
  'bg-lime-400 text-lime-950',
];

/** Màu cố định theo chuỗi (tên người, tên dự án) */
export function colorFor(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

/** Chữ cái đầu của tên (tên Việt: lấy chữ cuối) */
export function initials(name: string) {
  return name.trim().split(/\s+/).at(-1)?.slice(0, 1).toLocaleUpperCase('vi') || '?';
}

const SIZES = { xs: 'size-5 text-[10px]', sm: 'size-6 text-[11px]', md: 'size-8 text-xs', lg: 'size-10 text-sm' };

/** Avatar: có vai trò thì tô màu vai trò, không có thì màu cố định theo tên */
export function UserAvatar({
  name,
  role,
  size = 'sm',
  className,
}: {
  name: string;
  role?: WorkspaceRole | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <Avatar className={cn(SIZES[size], className)} title={name}>
      <AvatarFallback className={cn('font-semibold', SIZES[size], role ? ROLE_STYLES[role].avatar : colorFor(name))}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export interface AvatarPerson {
  name: string;
  role?: WorkspaceRole | null;
}

/** Chồng avatar (màu theo vai trò), quá `max` người thì hiện +N */
export function AvatarStack({ people, max = 4, size = 'sm' }: { people: AvatarPerson[]; max?: number; size?: keyof typeof SIZES }) {
  if (!people.length) return <span className="text-xs text-muted-foreground">—</span>;
  const shown = people.slice(0, max);
  return (
    <div className="flex items-center -space-x-1.5" title={people.map((person) => person.name).join(', ')}>
      {shown.map((person, index) => (
        <UserAvatar key={`${person.name}-${index}`} name={person.name} role={person.role} size={size} className="ring-2 ring-background" />
      ))}
      {people.length > max ? (
        <span className={cn('grid place-items-center rounded-full bg-muted font-medium text-muted-foreground ring-2 ring-background', SIZES[size])}>
          +{people.length - max}
        </span>
      ) : null}
    </div>
  );
}

/** Màu riêng của mỗi dự án: ô chữ đậm + dải gradient đầu thẻ (cố định theo tên) */
const PROJECT_COLORS = [
  { tile: 'bg-highlight text-highlight-foreground', band: 'from-lime-200/70' },
  { tile: 'bg-primary text-white', band: 'from-indigo-200/70' },
  { tile: 'bg-pink-500 text-white', band: 'from-pink-200/70' },
  { tile: 'bg-orange-500 text-white', band: 'from-orange-200/70' },
  { tile: 'bg-sky-500 text-white', band: 'from-sky-200/70' },
  { tile: 'bg-emerald-500 text-white', band: 'from-emerald-200/70' },
  { tile: 'bg-violet-500 text-white', band: 'from-violet-200/70' },
];

export function projectColor(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return PROJECT_COLORS[Math.abs(hash) % PROJECT_COLORS.length];
}
