import { CalendarDays, KanbanSquare, Search } from 'lucide-react';
import type { ApiProjectTeamMember } from '@/features/projects/api/projects-api';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export type ViewMode = 'board' | 'calendar';
export type { CalendarFilter } from '@/features/tasks/lib/calendar-grid';
import type { CalendarFilter } from '@/features/tasks/lib/calendar-grid';

interface TaskToolbarProps {
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  search: string;
  onSearchChange: (value: string) => void;
  /** undefined = không hiện bộ lọc người phụ trách (nhân viên chỉ thấy task của mình) */
  owners?: ApiProjectTeamMember[];
  ownerFilter: string;
  onOwnerFilterChange: (value: string) => void;
  calendarFilter: CalendarFilter;
  onCalendarFilterChange: (value: CalendarFilter) => void;
}

export function TaskToolbar(props: TaskToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs value={props.view} onValueChange={(value) => props.onViewChange(value as ViewMode)}>
        <TabsList>
          <TabsTrigger value="board"><KanbanSquare />Bảng</TabsTrigger>
          <TabsTrigger value="calendar"><CalendarDays />Lịch</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="relative min-w-48 flex-1 sm:max-w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Tìm task"
          placeholder="Tìm task…"
          className="h-9 pl-8"
          value={props.search}
          onChange={(event) => props.onSearchChange(event.target.value)}
        />
      </div>
      {props.owners ? (
        <Select value={props.ownerFilter} onValueChange={props.onOwnerFilterChange}>
          <SelectTrigger className="h-9 w-44" aria-label="Lọc theo người phụ trách">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi người</SelectItem>
            {props.owners.map((person) => (
              <SelectItem key={person.userId} value={person.userId}>{person.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {props.view === 'calendar' ? (
        <Select value={props.calendarFilter} onValueChange={(value) => props.onCalendarFilterChange(value as CalendarFilter)}>
          <SelectTrigger className="h-9 w-40" aria-label="Loại lịch">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Hạn + lịch air</SelectItem>
            <SelectItem value="due">Hạn công việc</SelectItem>
            <SelectItem value="air">Lịch air</SelectItem>
          </SelectContent>
        </Select>
      ) : null}
    </div>
  );
}
