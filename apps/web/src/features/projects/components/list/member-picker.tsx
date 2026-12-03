'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import type { WorkspaceMember } from '@/features/members/api/members-api';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { RoleBadge } from '@/components/app/role';
import { UserAvatar } from '@/components/app/user-avatar';

interface MemberPickerProps {
  people: WorkspaceMember[];
  selected: string[];
  onChange: (userIds: string[]) => void;
  /** Hiện email thay cho vai trò (dùng cho danh sách Admin) */
  showEmail?: boolean;
  emptyText?: string;
}

/** Danh sách checkbox chọn người, có ô tìm khi danh sách dài */
export function MemberPicker({ people, selected, onChange, showEmail, emptyText = 'Chưa có nhân sự phù hợp.' }: MemberPickerProps) {
  const [query, setQuery] = useState('');
  const keyword = query.trim().toLocaleLowerCase('vi');
  const shown = people.filter((person) => `${person.name} ${person.email}`.toLocaleLowerCase('vi').includes(keyword));

  if (!people.length) return <p className="text-xs text-muted-foreground">{emptyText}</p>;

  return (
    <div className="rounded-md border">
      {people.length > 6 ? (
        <div className="relative border-b">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm người…"
            className="h-8 rounded-none border-0 pl-8 shadow-none focus-visible:ring-0"
          />
        </div>
      ) : null}
      <div className="max-h-48 overflow-y-auto p-1">
        {shown.map((person) => (
          <label key={person.userId} className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-muted">
            <Checkbox
              checked={selected.includes(person.userId)}
              onCheckedChange={(checked) =>
                onChange(checked ? [...selected, person.userId] : selected.filter((id) => id !== person.userId))
              }
            />
            <UserAvatar name={person.name} role={person.role} size="xs" />
            <span className="min-w-0 flex-1 truncate">{person.name}</span>
            {showEmail ? (
              <span className="truncate text-xs text-muted-foreground">{person.email}</span>
            ) : (
              <RoleBadge role={person.role} size="sm" />
            )}
          </label>
        ))}
        {!shown.length ? <p className="px-2 py-3 text-xs text-muted-foreground">Không tìm thấy.</p> : null}
      </div>
    </div>
  );
}
